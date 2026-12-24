import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/services/plans';

const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, 'Mã chỉ gồm chữ in hoa, số, _ hoặc -'),
  plan_id: z.enum(['personal', 'pro']),
  duration_days: z.coerce.number().int().min(1).max(365).default(30),
  discount_percent: z.coerce.number().int().min(1).max(100).default(100),
  max_uses: z.coerce.number().int().min(1).max(10000).default(100),
});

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

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (!isAdminUser(user.email, (profile as { is_admin?: boolean } | null)?.is_admin)) {
      return NextResponse.json({ ok: false, message: 'Không có quyền Admin.' }, { status: 403 });
    }

    const parsed = createCouponSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu Coupon không hợp lệ.' },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('coupons')
      .insert(parsed.data)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, coupon: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tạo Coupon.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
