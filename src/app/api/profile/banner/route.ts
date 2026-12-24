import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('banner');
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, message: 'Chưa chọn ảnh nền.' }, { status: 400 });
    }

    const path = `${user.id}/banner/cover-${Date.now()}.webp`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await supabase.storage
      .from('product-images')
      .upload(path, buffer, { contentType: file.type || 'image/webp', upsert: true });

    if (uploadErr) {
      return NextResponse.json({ ok: false, message: uploadErr.message }, { status: 500 });
    }

    const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
    const bannerUrl = pub.publicUrl;

    const { error: updateErr } = await supabase
      .from('profiles')
      .update({ banner_url: bannerUrl })
      .eq('id', user.id);

    if (updateErr) {
      return NextResponse.json({ ok: false, message: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, bannerUrl });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải ảnh nền lên.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
