import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { getEffectiveUserPlan } from '@/services/plans';
import { researchMarketPrice } from '@/services/price-research';

const requestSchema = z.object({
  title: z.string().trim().min(2).max(160),
  brand: z.string().max(80).optional(),
  condition_percent: z.number().int().min(0).max(100).nullable().optional(),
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

    const plan = await getEffectiveUserPlan(supabase, user.id);
    if (!plan.webSearchPriceCheck) {
      return NextResponse.json(
        { ok: false, message: 'Tính năng Tra giá thị trường sâu dành cho gói Shop Pro (Early Access).' },
        { status: 403 }
      );
    }

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, message: 'Thiếu tên sản phẩm để tra giá.' }, { status: 400 });
    }

    const quota = await checkDailyAiQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, message: `Bạn đã đạt giới hạn ${quota.limit} lượt AI hôm nay.` },
        { status: 429 }
      );
    }

    const result = await researchMarketPrice({
      title: parsed.data.title,
      brand: parsed.data.brand,
      conditionPercent: parsed.data.condition_percent,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tra cứu giá thị trường.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
