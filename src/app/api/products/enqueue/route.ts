import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { UI_CONFIG } from '@/config/ui.config';

export async function POST(request: Request) {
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
  const uploaded = await Promise.all(
    files.map(async (file, idx) => {
      const path = `${user.id}/${productId}/${idx + 1}.webp`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { error } = await supabase.storage
        .from('product-images')
        .upload(path, buffer, { contentType: file.type || 'image/webp', upsert: true });
      if (error) throw new Error(error.message);
      const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
      return { id: `img_${idx + 1}`, path, url: pub.publicUrl };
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

  await inngest.send({ name: 'product/analyze.requested', data: { productId } });
  return NextResponse.json({ ok: true, productId }, { status: 202 });
}
