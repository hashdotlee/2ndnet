import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
import type { CaptionStyle, PricingScenario } from '@/lib/posting-strategy';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { uploadPublicObject } from '@/lib/storage';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import {
  executeQueuedProductAnalysis,
  markQueuedProductFailed,
  type QueuedAnalysisOptions,
} from '@/inngest/functions/analyze-product';
import { checkMonthlyPostQuota, getEffectiveUserPlan } from '@/services/plans';
import { UI_CONFIG } from '@/config/ui.config';

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập trước.' }, { status: 401 });
    }

    const [postQuota, aiQuota, plan] = await Promise.all([
      checkMonthlyPostQuota(supabase, user.id),
      checkDailyAiQuota(supabase, user.id),
      getEffectiveUserPlan(supabase, user.id),
    ]);

    if (!postQuota.allowed) {
      return NextResponse.json(
        {
          ok: false,
          message: `Bạn đã đạt giới hạn ${postQuota.limit} món/tháng của gói ${postQuota.plan.name}.`,
        },
        { status: 403 }
      );
    }

    if (!aiQuota.allowed) {
      return NextResponse.json(
        { ok: false, message: `Bạn đã dùng hết ${aiQuota.limit} lượt phân tích AI hôm nay.` },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const files = formData
      .getAll('images')
      .filter((entry): entry is File => entry instanceof File)
      .slice(0, UI_CONFIG.camera.maxPhotosPerProduct);

    if (files.length === 0) {
      return NextResponse.json({ ok: false, message: 'Cần ít nhất 1 ảnh sản phẩm.' }, { status: 400 });
    }

    const mode = formData.get('mode') === 'group' ? 'group' : 'single';
    const enableWebSearch = plan.webSearchAi && formData.get('webSearch') === 'true';
    const rawScenario = formData.get('pricingScenario');
    const pricingScenario: PricingScenario =
      rawScenario === 'clearance' ||
      rawScenario === 'quick_pass' ||
      rawScenario === 'standard' ||
      rawScenario === 'collectible'
        ? rawScenario
        : 'standard';
    const rawStyle = formData.get('captionStyle');
    const captionStyle: CaptionStyle =
      rawStyle === 'concise' ||
      rawStyle === 'standard' ||
      rawStyle === 'detailed' ||
      rawStyle === 'storytelling'
        ? rawStyle
        : 'standard';
    const captureProvince = String(formData.get('captureProvince') ?? '').trim();

    const productId = crypto.randomUUID();
    const thumbEntry = formData.get('thumbnail');
    let thumbPublicUrl: string | null = null;
    if (thumbEntry instanceof File) {
      const thumbPath = `${user.id}/${productId}/thumb.webp`;
      const thumbBuf = Buffer.from(await thumbEntry.arrayBuffer());
      const thumbCheck = validateUploadedImageBuffer(thumbBuf, thumbEntry.type);
      if (thumbCheck.ok) {
        try {
          thumbPublicUrl = await uploadPublicObject({
            path: thumbPath,
            buffer: thumbBuf,
            contentType: thumbCheck.mimeType,
            supabaseFallback: supabase,
          });
        } catch {
          thumbPublicUrl = null;
        }
      }
    }

    const inlineImages: Array<{ base64: string; mimeType: string }> = [];
    const uploaded = await Promise.all(
      files.map(async (file, idx) => {
        const path = `${user.id}/${productId}/${idx + 1}.webp`;
        const buffer = Buffer.from(await file.arrayBuffer());
        const check = validateUploadedImageBuffer(buffer, file.type);
        if (!check.ok) throw new Error(check.message);
        inlineImages.push({ base64: buffer.toString('base64'), mimeType: check.mimeType });

        const url = await uploadPublicObject({
          path,
          buffer,
          contentType: check.mimeType,
          supabaseFallback: supabase,
        });
        return {
          id: `img_${idx + 1}`,
          path,
          url,
          ...(idx === 0 && thumbPublicUrl ? { thumb_url: thumbPublicUrl } : {}),
        };
      })
    );

    const { count: existingCount } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('seller_id', user.id);
    const shortCode = `KHO-${String((existingCount ?? 0) + 1).padStart(3, '0')}`;

    const initialAttributes: Record<string, string> = {
      inventory_status: 'in_vault',
      short_code: shortCode,
      ...(captureProvince ? { [CAPTURE_PROVINCE_KEY]: captureProvince } : {}),
    };

    const baseRow = {
      id: productId,
      seller_id: user.id,
      title: 'Đang phân tích ảnh...',
      queue_status: 'queued',
      sale_status: 'available',
      images: uploaded,
      attributes: initialAttributes,
    };

    let { error: insertError } = await supabase.from('products').insert({
      ...baseRow,
      short_code: shortCode,
      inventory_status: 'in_vault',
      inbound_at: new Date().toISOString(),
    });

    if (insertError && insertError.message.toLowerCase().includes('column')) {
      const retry = await supabase.from('products').insert(baseRow);
      insertError = retry.error;
    }

    if (insertError) {
      return NextResponse.json({ ok: false, message: insertError.message }, { status: 500 });
    }

    const analysisOptions: QueuedAnalysisOptions = {
      mode,
      webSearch: enableWebSearch,
      pricingScenario,
      captionStyle,
    };

    try {
      await inngest.send({
        name: 'product/analyze.requested',
        data: {
          productId,
          sellerId: user.id,
          ...analysisOptions,
        },
      });
    } catch {
      after(async () => {
        try {
          await executeQueuedProductAnalysis(productId, analysisOptions, inlineImages);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi phân tích AI.';
          await markQueuedProductFailed(productId, msg);
        }
      });
    }

    return NextResponse.json({ ok: true, productId, shortCode }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi máy chủ khi đẩy vào hàng đợi.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
