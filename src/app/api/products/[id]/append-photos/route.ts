import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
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

  const { data: { user } } = await supabase.auth.getUser();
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
    return NextResponse.json({ ok: false, message: 'Không có ảnh mới hoặc đã đủ tối đa ảnh.' }, { status: 400 });
  }

  const uploaded: ProductImage[] = await Promise.all(
    files.map(async (file, idx) => {
      const seq = currentImages.length + idx + 1;
      const path = `${user.id}/${id}/${seq}-${Date.now()}.webp`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { error } = await supabase.storage
        .from('product-images')
        .upload(path, buffer, { contentType: file.type || 'image/webp', upsert: true });
      if (error) throw new Error(error.message);
      const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
      return { id: `img_${seq}`, path, url: pub.publicUrl, shot_id: shotId };
    })
  );

  const nextImages = [...currentImages, ...uploaded];
  const { error: updateError } = await supabase
    .from('products')
    .update({ images: nextImages, queue_status: 'queued' })
    .eq('id', id)
    .eq('seller_id', user.id);

  if (updateError) {
    return NextResponse.json({ ok: false, message: updateError.message }, { status: 500 });
  }

  await inngest.send({ name: 'product/analyze.requested', data: { productId: id } });
  return NextResponse.json({ ok: true, images: nextImages }, { status: 202 });
}
