'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Crown, Download, LogOut, ShieldCheck } from 'lucide-react';
import {
  ActionButton,
  BottomNav,
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
} from '@/components/ui';
import { PLANS, type PlanId } from '@/config/plans.config';
import { formatVnd } from '@/lib/links';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  buildFinanceCsv,
  type DailyRevenuePoint,
  type FinanceProductRow,
  type FinanceSummary,
} from '@/services/finance';
import { DailyRevenueChart } from './DailyRevenueChart';
import { ShopSettingsCard } from './ShopSettingsCard';
import { WatermarkSettingsSection } from '@/components/features/settings/WatermarkSettingsSection';
import { PostingStrategySettingsSection } from '@/components/features/settings/PostingStrategySettingsSection';
import {
  BatchPriceBalancerSettingsSection,
  type BalancerProductRow,
} from '@/components/features/settings/BatchPriceBalancerSettingsSection';

interface FinanceDashboardProps {
  displayName: string;
  isAdmin?: boolean;
  planId?: PlanId;
  username: string;
  zaloPhone: string;
  messengerLink: string;
  summary: FinanceSummary;
  dailySeries: DailyRevenuePoint[];
  nextDayForecastVnd: number;
  rows: Array<FinanceProductRow & Partial<BalancerProductRow>>;
}

/**
 * Unified Tab 3: "Shop & Doanh thu"
 * Combines compact revenue stats + shop profile + 1-toggle Watermark + 3-chip AI Tone + Early Access Pro.
 */
export function FinanceDashboard({
  displayName,
  isAdmin = false,
  planId = 'free',
  username,
  zaloPhone,
  messengerLink,
  summary,
  dailySeries,
  nextDayForecastVnd,
  rows,
}: FinanceDashboardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  function handleExportCsv() {
    const csv = buildFinanceCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2handnet-bao-cao-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <PullToRefresh>
      <div className="flex min-h-[100dvh] flex-col pb-24">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 py-3 backdrop-blur-xl">
          <div className="min-w-0">
            <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight text-white">
              Shop &amp; Doanh thu
            </h1>
            <p className="truncate text-[12px] text-[var(--text-secondary)]">
              {displayName} · Gói {PLANS[planId].name}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-semibold text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin</span>
              </Link>
            )}
            <InfoTrigger
              title="Lưu ý ước tính thuế"
              content={
                <div className="space-y-2 text-[var(--text-sm)] leading-relaxed">
                  <p>
                    Công thức tham khảo hộ/cá nhân kinh doanh thương mại:{' '}
                    <strong>1% GTGT + 0.5% TNCN = 1.5% doanh thu</strong> khi doanh thu năm vượt
                    ngưỡng <strong>{formatVnd(summary.taxThresholdVnd)}</strong>.
                  </p>
                  <LegalComplianceInfo />
                </div>
              }
            />
          </div>
        </header>

        <section className="space-y-4 p-4">
          {/* Revenue Summary */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[12px] text-[var(--text-secondary)]">Doanh thu năm nay</p>
              <p className="mt-1 text-[var(--text-2xl)] font-bold text-white">
                {formatVnd(summary.annualRevenueVnd)}
              </p>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                Tháng này:{' '}
                <strong className="text-white">{formatVnd(summary.monthlyRevenueVnd)}</strong>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 md:col-span-3">
              {[
                { label: 'Đã bán', value: summary.soldCount, amount: summary.soldTotalVnd },
                { label: 'Đang bán', value: summary.availableCount, amount: summary.availableTotalVnd },
                { label: 'Giữ hàng', value: summary.reservedCount, amount: summary.reservedTotalVnd },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="flex flex-col justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-center"
                >
                  <p className="text-[var(--text-xl)] font-bold text-white">{stat.value}</p>
                  <p className="text-[12px] text-[var(--text-secondary)]">{stat.label}</p>
                  <p className="mt-1 truncate text-[11px] font-semibold text-emerald-400">
                    {formatVnd(stat.amount)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <DailyRevenueChart series={dailySeries} nextDayForecastVnd={nextDayForecastVnd} />

          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-white">
                Thuế dự kiến: {formatVnd(summary.estimatedTaxVnd)}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Xuất toàn bộ lịch sử bán hàng ra file CSV
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-3.5 text-[12px] font-semibold text-white active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>

          {/* Early Access Pro Card */}
          <Link
            href="/pricing"
            className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-white/15 bg-gradient-to-r from-zinc-900 to-zinc-800 p-4 transition-transform active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black">
                <Crown className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-white">
                  {planId === 'pro' ? 'Đang dùng Shop Pro (Early Access)' : 'Mở khóa Shop Pro (Early Access)'}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {planId === 'pro'
                    ? 'Không giới hạn kệ hàng · Tra giá AI · Ẩn nhãn 2handnet'
                    : 'Nhập mã mời hoặc đăng ký dùng thử miễn phí'}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-black">
              {planId === 'pro' ? 'Xem gói' : 'Mở khóa'}
            </span>
          </Link>

          {/* Compact Presets */}
          <WatermarkSettingsSection username={username} />
          <PostingStrategySettingsSection />
          <BatchPriceBalancerSettingsSection products={rows as BalancerProductRow[]} />

          {/* Shop Profile Settings */}
          <ShopSettingsCard
            initialUsername={username}
            initialZaloPhone={zaloPhone}
            initialMessengerLink={messengerLink}
          />

          <ActionButton
            variant="surface"
            fullWidth
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
          </ActionButton>
        </section>

        <BottomNav isAuthenticated />
      </div>
    </PullToRefresh>
  );
}
