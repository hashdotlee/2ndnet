import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { inngest } from '@/lib/inngest';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { uploadPublicObject } from '@/lib/storage';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import { analyzeProductImages } from '@/services/ai-analyzer';
import { UI_CONFIG } from '@/config/ui.config';

async function runFallbackAnalysis(
  productId: string,
  inlineImages: Array<{ base64: string; mimeType: string }>
) {
  const admin = createSupabaseAdminClient();
  try {
    await admin.from('products').update({ queue_status: 'processing' }).eq('id', productId);
    const analysis = await analyzeProductImages(inlineImages);
    await admin
      .from('products')
      .update({
        queue_status: 'ready',
        category_slug: analysis.category_slug,
        title: analysis.title,
        brand: analysis.brand,
        condition_percent: analysis.condition_percent,
        condition_notes: analysis.condition_notes,
        attributes: analysis.attributes,
        missing_shots: analysis.missing_shots,
        suggested_price_min: analysis.suggested_price_min,
        suggested_price_max: analysis.suggested_price_max,
        listed_price: analysis.suggested_price_min,
        ai_caption: analysis.ai_caption,
      })
      .eq('id', productId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi phân tích AI.';
    await admin
      .from('products')
      .update({ queue_status: 'failed', condition_notes: message.slice(0, 500) })
      .eq('id', productId);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập trước.' }, { status: 401 });
    }

    const quota = await checkDailyAiQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, message: `Bạn đã dùng hết ${quota.limit} lượt phân tích AI hôm nay.` },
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

    const productId = crypto.randomUUID();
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
        return { id: `img_${idx + 1}`, path, url };
      })
    );

    const { error: insertError } = await supabase.from('products').insert({
      id: productId,
      seller_id: user.id,
      queue_status: 'queued',
      images: uploaded,
    });

    if (insertError) {
      return NextResponse.json({ ok: false, message: insertError.message }, { status: 500 });
    }

    try {
      await inngest.send({
        name: 'product/analyze.requested',
        data: { productId, sellerId: user.id },
      });
    } catch {
      after(async () => {
        await runFallbackAnalysis(productId, inlineImages);
      });
    }

    return NextResponse.json({ ok: true, productId }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi máy chủ khi gửi ảnh.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
