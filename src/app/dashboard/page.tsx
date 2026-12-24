import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  buildDailyRevenueSeries,
  calculateFinanceSummary,
  type FinanceProductRow,
} from '@/services/finance';
import { FinanceDashboard } from '@/components/features/dashboard/FinanceDashboard';

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  if (!supabase || !user) {
    redirect('/login');
  }

  const [{ data: profile }, { data: products }] = await Promise.all([
    supabase
      .from('profiles')
      .select('display_name, tax_threshold_vnd')
      .eq('id', user.id)
      .single(),
    supabase
      .from('products')
      .select('id, title, category_slug, sale_status, listed_price, sold_price, sold_at')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  const rows = (products ?? []) as FinanceProductRow[];
  const threshold =
    (profile as { tax_threshold_vnd?: number } | null)?.tax_threshold_vnd ??
    APP_CONFIG.tax.annualExemptThresholdVnd;
  const displayName =
    (profile as { display_name?: string } | null)?.display_name ?? APP_CONFIG.name;

  const summary = calculateFinanceSummary(rows, threshold);
  const { series: dailySeries, nextDayForecastVnd } = buildDailyRevenueSeries(rows, 7);

  return (
    <AppViewport>
      <FinanceDashboard
        displayName={displayName}
        summary={summary}
        dailySeries={dailySeries}
        nextDayForecastVnd={nextDayForecastVnd}
        rows={rows}
      />
    </AppViewport>
  );
}
