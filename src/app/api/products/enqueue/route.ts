import { after, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { uploadPublicObject } from '@/lib/storage';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import {
  executeQueuedProductAnalysis,
  markQueuedProductFailed,
} from '@/inngest/functions/analyze-product';
import type { QuickCaptionTone } from '@/services/ai-analyzer';
import { checkActiveShelfQuota } from '@/services/plans';
import { UI_CONFIG } from '@/config/ui.config';

const directEnqueueSchema = z.object({
  productId: z.string().uuid(),
  isDraft: z.boolean().optional(),
  captionTone: z.enum(['concise', 'standard', 'storytelling']).optional(),
  captureProvince: z.string().max(80).optional(),
  images: z
    .array(
      z.object({
        id: z.string().min(1),
        path: z.string().min(1),
        url: z.string().url(),
        thumb_url: z.string().url().optional(),
      })
    )
    .min(1)
    .max(UI_CONFIG.camera.maxPhotosPerProduct),
});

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

    const [shelfQuota, aiQuota] = await Promise.all([
      checkActiveShelfQuota(supabase, user.id),
      checkDailyAiQuota(supabase, user.id),
    ]);

    if (!aiQuota.allowed) {
      return NextResponse.json(
        { ok: false, message: `Bạn đã dùng hết ${aiQuota.limit} lượt phân tích AI hôm nay.` },
        { status: 429 }
      );
    }

    const contentType = request.headers.get('content-type') ?? '';
    let productId: string;
    let isDraft = false;
    let captionTone: QuickCaptionTone = 'standard';
    let captureProvince = '';
    let uploadedImages: Array<{ id: string; path: string; url: string; thumb_url?: string }> = [];

    if (contentType.includes('application/json')) {
      const parsed = directEnqueueSchema.safeParse(await request.json());
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu ảnh không hợp lệ.' },
          { status: 400 }
        );
      }
      productId = parsed.data.productId;
      isDraft = Boolean(parsed.data.isDraft);
      captionTone = parsed.data.captionTone ?? 'standard';
      captureProvince = (parsed.data.captureProvince ?? '').trim();
      uploadedImages = parsed.data.images;
    } else {
      // Fallback FormData upload (for local dev without R2 presign)
      const formData = await request.formData();
      const files = formData
        .getAll('images')
        .filter((entry): entry is File => entry instanceof File)
        .slice(0, UI_CONFIG.camera.maxPhotosPerProduct);

      if (files.length === 0) {
        return NextResponse.json(
          { ok: false, message: 'Cần ít nhất 1 ảnh sản phẩm.' },
          { status: 400 }
        );
      }

      productId = crypto.randomUUID();
      isDraft = formData.get('isDraft') === 'true';
      const rawTone = formData.get('captionTone');
      captionTone =
        rawTone === 'concise' || rawTone === 'storytelling' ? rawTone : 'standard';
      captureProvince = String(formData.get('captureProvince') ?? '').trim();

      uploadedImages = await Promise.all(
        files.map(async (file, idx) => {
          const buffer = Buffer.from(await file.arrayBuffer());
          const check = validateUploadedImageBuffer(buffer, file.type);
          if (!check.ok) throw new Error(check.message);
          const path = `${user.id}/${productId}/${idx + 1}.webp`;
          const url = await uploadPublicObject({
            path,
            buffer,
            contentType: check.mimeType,
            supabaseFallback: supabase,
          });
          return { id: `img_${idx + 1}`, path, url };
        })
      );
    }

    if (!isDraft && !shelfQuota.allowed) {
      return NextResponse.json(
        {
          ok: false,
          message: `Gói Free tối đa ${shelfQuota.limit} món đang bán trên kệ. Hãy lưu nháp, đánh dấu Đã bán món cũ, hoặc mở khóa Pro Early Access.`,
        },
        { status: 403 }
      );
    }

    const initialAttributes: Record<string, string> = {
      ...(captureProvince ? { [CAPTURE_PROVINCE_KEY]: captureProvince } : {}),
    };

    const { error: insertError } = await supabase.from('products').insert({
      id: productId,
      seller_id: user.id,
      title: 'Đang phân tích...',
      queue_status: 'queued',
      sale_status: isDraft ? 'draft' : 'available',
      images: uploadedImages,
      attributes: initialAttributes,
    });

    if (insertError) {
      return NextResponse.json({ ok: false, message: insertError.message }, { status: 500 });
    }

    await invalidateSellerStorefrontCache(supabase, user.id);

    const hasInngestCloud =
      Boolean(process.env.INNGEST_EVENT_KEY) && process.env.INNGEST_EVENT_KEY !== 'local';

    if (hasInngestCloud) {
      try {
        await inngest.send({
          name: 'product/analyze.requested',
          data: { productId, sellerId: user.id, captionTone },
        });
      } catch {
        after(async () => {
          try {
            await executeQueuedProductAnalysis(productId, { captionTone });
          } catch (err) {
            await markQueuedProductFailed(
              productId,
              err instanceof Error ? err.message : 'Lỗi phân tích AI.'
            );
          }
        });
      }
    } else {
      after(async () => {
        try {
          await executeQueuedProductAnalysis(productId, { captionTone });
        } catch (err) {
          await markQueuedProductFailed(
            productId,
            err instanceof Error ? err.message : 'Lỗi phân tích AI.'
          );
        }
      });
    }

    return NextResponse.json(
      { ok: true, productId, status: 'queued' },
      { status: 202 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể đẩy vào hàng đợi.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
