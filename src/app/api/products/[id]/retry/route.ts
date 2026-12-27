import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { inngest } from '@/lib/inngest';
import { analyzeProductImages } from '@/services/ai-analyzer';
import type { ProductImage } from '@/schemas/product.schema';

async function runFallbackRetry(productId: string, images: ProductImage[]) {
  const admin = createSupabaseAdminClient();
  try {
    await admin
      .from('products')
      .update({ queue_status: 'processing', condition_notes: null })
      .eq('id', productId);

    const inlineImages = await Promise.all(
      images.map(async (img) => {
        const res = await fetch(img.url);
        if (!res.ok) throw new Error(`Tải ảnh thất bại: ${img.url}`);
        const buffer = Buffer.from(await res.arrayBuffer());
        return {
          base64: buffer.toString('base64'),
          mimeType: res.headers.get('content-type') ?? 'image/webp',
        };
      })
    );

    const analysis = await analyzeProductImages(inlineImages);
    await admin
      .from('products')
      .update({
        queue_status: 'ready',
        inventory_status: 'in_vault',
        category_slug: analysis.category_slug,
        title: analysis.title,
        brand: analysis.brand,
        condition_percent: analysis.condition_percent,
        condition_notes: analysis.condition_notes,
        attributes: {
          ...analysis.attributes,
          inventory_status: 'in_vault',
        },
        missing_shots: analysis.missing_shots,
        suggested_price_min: null,
        suggested_price_max: null,
        listed_price: null,
        ai_caption: analysis.ai_caption,
      })
      .eq('id', productId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Thử lại phân tích thất bại.';
    await admin
      .from('products')
      .update({ queue_status: 'failed', condition_notes: message.slice(0, 500) })
      .eq('id', productId);
  }
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
    }

    const { data: existing } = await supabase
      .from('products')
      .select('images')
      .eq('id', id)
      .eq('seller_id', user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ ok: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 });
    }

    await supabase
      .from('products')
      .update({ queue_status: 'queued', condition_notes: null })
      .eq('id', id)
      .eq('seller_id', user.id);

    const images = Array.isArray(existing.images) ? (existing.images as ProductImage[]) : [];

    try {
      await inngest.send({ name: 'product/analyze.requested', data: { productId: id } });
    } catch {
      after(async () => {
        await runFallbackRetry(id, images);
      });
    }

    return NextResponse.json({ ok: true, productId: id }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể thử lại lúc này.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
