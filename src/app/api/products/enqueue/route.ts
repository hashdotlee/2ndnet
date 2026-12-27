import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import { isUpstashConfigured } from '@/config/env';
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
import type { CaptionStyle, PricingScenario } from '@/lib/posting-strategy';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { upstashSetJson } from '@/lib/upstash';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import {
  executeQueuedProductAnalysis,
  getStagedUploadRedisKey,
  markQueuedProductFailed,
  uploadStagedMediaToR2,
  type QueuedAnalysisOptions,
  type StagedMediaPayload,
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

    // Validate buffers in memory (<1ms) — NO synchronous R2 network wait!
    const productId = crypto.randomUUID();
    const thumbEntry = formData.get('thumbnail');
    let stagedThumb: StagedMediaPayload['thumb'] = null;
    let instantPreviewImages: Array<{ id: string; path: string; url: string }> = [];

    if (thumbEntry instanceof File) {
      const thumbBuf = Buffer.from(await thumbEntry.arrayBuffer());
      const thumbCheck = validateUploadedImageBuffer(thumbBuf, thumbEntry.type);
      if (thumbCheck.ok) {
        const thumbBase64 = thumbBuf.toString('base64');
        stagedThumb = {
          path: `${user.id}/${productId}/thumb.webp`,
          base64: thumbBase64,
          mimeType: thumbCheck.mimeType,
        };
        if (thumbBuf.byteLength <= 45_000) {
          instantPreviewImages = [
            {
              id: 'img_preview',
              path: stagedThumb.path,
              url: `data:${thumbCheck.mimeType};base64,${thumbBase64}`,
            },
          ];
        }
      }
    }

    const stagedFiles = await Promise.all(
      files.map(async (file, idx) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        const check = validateUploadedImageBuffer(buffer, file.type);
        if (!check.ok) throw new Error(check.message);
        return {
          id: `img_${idx + 1}`,
          path: `${user.id}/${productId}/${idx + 1}.webp`,
          base64: buffer.toString('base64'),
          mimeType: check.mimeType,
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
      title: 'Đang xử lý...',
      queue_status: 'queued',
      sale_status: 'available',
      images: instantPreviewImages,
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

    const stagedPayload: StagedMediaPayload = {
      sellerId: user.id,
      thumb: stagedThumb,
      files: stagedFiles,
    };

    const analysisOptions: QueuedAnalysisOptions = {
      mode,
      webSearch: enableWebSearch,
      pricingScenario,
      captionStyle,
    };

    // Push BOTH R2 upload + AI analysis into background Queue!
    if (isUpstashConfigured()) {
      await upstashSetJson(getStagedUploadRedisKey(productId), stagedPayload, 900);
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
            const inlineImgs = await uploadStagedMediaToR2(productId, stagedPayload);
            await executeQueuedProductAnalysis(productId, analysisOptions, inlineImgs);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh R2 / phân tích AI.';
            await markQueuedProductFailed(productId, msg);
          }
        });
      }
    } else {
      // Zero-wait background execution via Next.js after() when Upstash staging isn't configured locally
      after(async () => {
        try {
          const inlineImgs = await uploadStagedMediaToR2(productId, stagedPayload);
          await executeQueuedProductAnalysis(productId, analysisOptions, inlineImgs);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh R2 / phân tích AI.';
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
