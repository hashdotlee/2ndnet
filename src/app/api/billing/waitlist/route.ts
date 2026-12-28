import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: true, requested: false, status: null });
  }

  const { data } = await supabase
    .from('pro_waitlist')
    .select('status, created_at')
    .eq('user_id', user.id)
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    requested: Boolean(data),
    status: (data as { status?: string } | null)?.status ?? null,
  });
}

export async function POST() {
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

  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  const { error } = await supabase.from('pro_waitlist').upsert(
    {
      user_id: user.id,
      email: user.email ?? null,
      username: (profile as { username?: string } | null)?.username ?? null,
      status: 'pending',
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    status: 'pending',
    message: 'Đã ghi nhận đăng ký dùng thử Shop Pro! Admin sẽ duyệt sớm nhất.',
  });
}
