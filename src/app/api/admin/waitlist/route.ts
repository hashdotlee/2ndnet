import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/services/plans';

const reviewSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(['approve', 'dismiss']),
  durationDays: z.number().int().min(1).max(365).optional(),
});

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdminUser(user.email)) {
    return NextResponse.json({ ok: false, message: 'Không có quyền truy cập.' }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from('pro_waitlist')
    .select('id, user_id, email, username, status, created_at, reviewed_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdminUser(user.email)) {
    return NextResponse.json({ ok: false, message: 'Không có quyền truy cập.' }, { status: 403 });
  }

  const parsed = reviewSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const { userId, action, durationDays = 30 } = parsed.data;
  const admin = createSupabaseAdminClient();

  if (action === 'approve') {
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const { error: profErr } = await admin
      .from('profiles')
      .update({ plan_id: 'pro', plan_expires_at: expiresAt })
      .eq('id', userId);
    if (profErr) {
      return NextResponse.json({ ok: false, message: profErr.message }, { status: 500 });
    }
  }

  const { error: wlErr } = await admin
    .from('pro_waitlist')
    .update({
      status: action === 'approve' ? 'approved' : 'dismissed',
      reviewed_at: new Date().toISOString(),
    })
    .eq('user_id', userId);

  if (wlErr) {
    return NextResponse.json({ ok: false, message: wlErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, action });
}
