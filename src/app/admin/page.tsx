import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/services/plans';
import {
  AdminDashboard,
  type AdminCoupon,
  type AdminSubscriber,
} from '@/components/features/admin/AdminDashboard';

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!supabase || !user) redirect('/login');

  const { data: me } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (!isAdminUser(user.email, (me as { is_admin?: boolean } | null)?.is_admin)) {
    redirect('/');
  }

  const admin = createSupabaseAdminClient();
  const [{ data: profiles }, { data: orders }, { data: coupons }] = await Promise.all([
    admin
      .from('profiles')
      .select('id, username, display_name, plan_id, plan_expires_at')
      .order('created_at', { ascending: false })
      .limit(100),
    admin.from('subscription_orders').select('paid_amount_vnd'),
    admin.from('coupons').select('code, plan_id, duration_days, discount_percent, used_count, max_uses').order('created_at', { ascending: false }),
  ]);

  const totalRevenueVnd = (orders ?? []).reduce(
    (sum, o) => sum + Number((o as { paid_amount_vnd?: number }).paid_amount_vnd ?? 0),
    0
  );

  return (
    <AppViewport constrained={false}>
      <AdminDashboard
        totalRevenueVnd={totalRevenueVnd}
        subscribers={(profiles ?? []) as AdminSubscriber[]}
        coupons={(coupons ?? []) as AdminCoupon[]}
      />
    </AppViewport>
  );
}
