import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEffectiveUserPlan, isAdminUser } from '@/services/plans';
import {
  buildDailyRevenueSeries,
  calculateFinanceSummary,
  type FinanceProductRow,
} from '@/services/finance';
import { FinanceDashboard } from '@/components/features/dashboard/FinanceDashboard';

export const metadata: Metadata = {
  title: 'Bảng điều khiển',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  if (!supabase || !user) {
    redirect('/login');
  }

  const [{ data: profile }, { data: products }, effectivePlan] = await Promise.all([
    supabase
      .from('profiles')
      .select('username, display_name, zalo_phone, messenger_link, tax_threshold_vnd')
      .eq('id', user.id)
      .single(),
    supabase
      .from('products')
      .select(
        'id, title, category_slug, sale_status, listed_price, suggested_price_min, suggested_price_max, condition_percent, sold_price, quantity, sold_at, created_at'
      )
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false }),
    getEffectiveUserPlan(supabase, user.id),
  ]);

  const rows = (products ?? []) as FinanceProductRow[];
  const prof = profile as {
    username?: string;
    display_name?: string;
    zalo_phone?: string | null;
    messenger_link?: string | null;
    tax_threshold_vnd?: number;
  } | null;

  const threshold = prof?.tax_threshold_vnd ?? APP_CONFIG.tax.annualExemptThresholdVnd;
  const displayName = prof?.display_name ?? APP_CONFIG.name;

  const summary = calculateFinanceSummary(rows, threshold);
  const { series: dailySeries, nextDayForecastVnd } = buildDailyRevenueSeries(rows, 7);

  return (
    <AppViewport>
      <FinanceDashboard
        displayName={displayName}
        isAdmin={isAdminUser(user.email)}
        planId={effectivePlan.id}
        username={prof?.username ?? ''}
        zaloPhone={prof?.zalo_phone ?? ''}
        messengerLink={prof?.messenger_link ?? ''}
        summary={summary}
        dailySeries={dailySeries}
        nextDayForecastVnd={nextDayForecastVnd}
        rows={rows}
      />
    </AppViewport>
  );
}
