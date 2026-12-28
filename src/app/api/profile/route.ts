import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1, 'Tên hiển thị không được để trống').max(60).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, 'ID shop dài 3-30 ký tự, chỉ gồm chữ thường, số, ., _, -'),
  zalo_phone: z.string().trim().max(20).nullable().optional(),
  messenger_link: z.string().trim().max(80).nullable().optional(),
  accent_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Mã màu phải có dạng #RRGGBB')
    .optional(),
  banner_url: z.string().trim().url('Link ảnh nền không hợp lệ').max(500).nullable().optional(),
});

export async function GET() {
  try {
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

    const { data, error } = await supabase
      .from('profiles')
      .select('display_name, username, zalo_phone, messenger_link, accent_color, banner_url')
      .eq('id', user.id)
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, profile: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải hồ sơ.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
    }

    const parsed = updateProfileSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({
        ...(parsed.data.display_name ? { display_name: parsed.data.display_name } : {}),
        username: parsed.data.username,
        zalo_phone: parsed.data.zalo_phone || null,
        messenger_link: parsed.data.messenger_link || null,
        ...(parsed.data.accent_color ? { accent_color: parsed.data.accent_color } : {}),
        ...(parsed.data.banner_url !== undefined ? { banner_url: parsed.data.banner_url || null } : {}),
      })
      .eq('id', user.id)
      .select('display_name, username, zalo_phone, messenger_link, accent_color, banner_url')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { ok: false, message: 'ID gian hàng này đã có người sử dụng.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }

    await invalidateSellerStorefrontCache(supabase, user.id);
    return NextResponse.json({ ok: true, profile: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
