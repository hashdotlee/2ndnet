import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEffectiveUserPlan } from '@/services/plans';
import { generateSeasonalSalesStrategy } from '@/services/sales-strategy';

export async function POST() {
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
    if (!plan.salesStrategy) {
      return NextResponse.json(
        { ok: false, message: 'Chiến lược bán theo dịp dành cho gói Shop 2nd Pro.' },
        { status: 403 }
      );
    }

    const { data: rows } = await supabase
      .from('products')
      .select('category_slug')
      .eq('seller_id', user.id)
      .eq('sale_status', 'available')
      .limit(50);

    const categories = Array.from(
      new Set(
        (rows ?? [])
          .map((r) => (r as { category_slug?: string | null }).category_slug)
          .filter((s): s is string => Boolean(s))
      )
    );

    const strategy = await generateSeasonalSalesStrategy(categories);
    return NextResponse.json({ ok: true, data: strategy });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải gợi ý chiến lược.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
