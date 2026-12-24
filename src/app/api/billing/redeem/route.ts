import { NextResponse } from 'next/server';
import { z } from 'zod';
import { PLANS, type PlanId } from '@/config/plans.config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const redeemSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(32),
});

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

    const parsed = redeemSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, message: 'Mã Coupon không hợp lệ.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: coupon } = await admin
      .from('coupons')
      .select('*')
      .eq('code', parsed.data.code)
      .eq('is_active', true)
      .single();

    if (!coupon) {
      return NextResponse.json({ ok: false, message: 'Mã Coupon không tồn tại hoặc đã khóa.' }, { status: 404 });
    }

    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ ok: false, message: 'Mã Coupon đã hết hạn.' }, { status: 400 });
    }

    if (coupon.used_count >= coupon.max_uses) {
      return NextResponse.json({ ok: false, message: 'Mã Coupon đã hết lượt sử dụng.' }, { status: 400 });
    }

    const planId = coupon.plan_id as Exclude<PlanId, 'free'>;
    const planDef = PLANS[planId];
    const now = new Date();
    const endsAt = new Date(now.getTime() + coupon.duration_days * 24 * 60 * 60 * 1000);
    const paidAmount = Math.round(
      planDef.priceVnd * ((100 - coupon.discount_percent) / 100)
    );

    const { error: profileErr } = await admin
      .from('profiles')
      .update({
        plan_id: planId,
        plan_expires_at: endsAt.toISOString(),
      })
      .eq('id', user.id);

    if (profileErr) {
      return NextResponse.json({ ok: false, message: profileErr.message }, { status: 500 });
    }

    await Promise.all([
      admin
        .from('coupons')
        .update({ used_count: coupon.used_count + 1 })
        .eq('code', coupon.code),
      admin.from('subscription_orders').insert({
        user_id: user.id,
        plan_id: planId,
        coupon_code: coupon.code,
        original_amount_vnd: planDef.priceVnd,
        paid_amount_vnd: paidAmount,
        status: 'active',
        starts_at: now.toISOString(),
        ends_at: endsAt.toISOString(),
      }),
    ]);

    return NextResponse.json({
      ok: true,
      planId,
      planName: planDef.name,
      expiresAt: endsAt.toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể áp dụng mã Coupon.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
