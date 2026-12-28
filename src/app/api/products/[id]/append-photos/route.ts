import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { uploadPublicObject } from '@/lib/storage';
import { upstashDel } from '@/lib/upstash';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import {
  executeQueuedProductAnalysis,
  markQueuedProductFailed,
} from '@/inngest/functions/analyze-product';
import { UI_CONFIG } from '@/config/ui.config';
import type { ProductImage } from '@/schemas/product.schema';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { data: existing, error: fetchError } = await supabase
    .from('products')
    .select('images')
    .eq('id', id)
    .eq('seller_id', user.id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ ok: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 });
  }

  const currentImages = Array.isArray(existing.images) ? (existing.images as ProductImage[]) : [];
  const remaining = Math.max(0, UI_CONFIG.camera.maxPhotosPerProduct - currentImages.length);
  const formData = await request.formData();
  const shotId = String(formData.get('shotId') ?? '') || undefined;
  const files = formData
    .getAll('images')
    .filter((entry): entry is File => entry instanceof File)
    .slice(0, remaining);

  if (files.length === 0) {
    return NextResponse.json(
      { ok: false, message: 'Không có ảnh mới hoặc đã đủ tối đa ảnh.' },
      { status: 400 }
    );
  }

  const appended = await Promise.all(
    files.map(async (file, idx) => {
      const seq = currentImages.length + idx + 1;
      const buffer = Buffer.from(await file.arrayBuffer());
      const check = validateUploadedImageBuffer(buffer, file.type);
      if (!check.ok) throw new Error(check.message);
      const path = `${user.id}/${id}/${seq}-${Date.now()}.webp`;
      const url = await uploadPublicObject({
        path,
        buffer,
        contentType: check.mimeType,
        supabaseFallback: supabase,
      });
      return {
        id: `img_${seq}`,
        path,
        url,
        ...(shotId ? { shot_id: shotId } : {}),
      };
    })
  );

  const { error: updateError } = await supabase
    .from('products')
    .update({
      images: [...currentImages, ...appended],
      queue_status: 'queued',
    })
    .eq('id', id)
    .eq('seller_id', user.id);

  if (updateError) {
    return NextResponse.json({ ok: false, message: updateError.message }, { status: 500 });
  }

  await Promise.all([
    upstashDel(`cache:v1:product_detail:${user.id}:${id}`),
    invalidateSellerStorefrontCache(supabase, user.id),
  ]);

  after(async () => {
    try {
      const hasInngestCloud =
        Boolean(process.env.INNGEST_EVENT_KEY) && process.env.INNGEST_EVENT_KEY !== 'local';
      if (hasInngestCloud) {
        await inngest.send({
          name: 'product/analyze.requested',
          data: { productId: id, sellerId: user.id },
        });
      } else {
        await executeQueuedProductAnalysis(id);
      }
    } catch (err) {
      await markQueuedProductFailed(
        id,
        err instanceof Error ? err.message : 'Lỗi phân tích ảnh bổ sung.'
      );
    }
  });

  return NextResponse.json({ ok: true, appendedCount: appended.length, status: 'queued' }, { status: 202 });
}
