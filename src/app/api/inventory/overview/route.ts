import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildProactiveAlerts, computeInventoryStats } from '@/lib/inventory-types';
import { loadSellerInventorySnapshot } from '@/services/inventory-agent';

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

    const { zones, items, security } = await loadSellerInventorySnapshot(supabase, user.id);
    const stats = computeInventoryStats(items);
    const alerts = buildProactiveAlerts(stats);

    const { data: recentChat } = await supabase
      .from('inventory_chat_messages')
      .select('id, role, content, created_at')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    return NextResponse.json({
      ok: true,
      zones,
      items,
      stats,
      alerts,
      security,
      recentChat: ((recentChat ?? []) as Array<{ id: string; role: string; content: string; created_at: string }>).reverse(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không tải được dữ liệu kho.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
