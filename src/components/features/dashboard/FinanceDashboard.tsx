'use client';

import { Download } from 'lucide-react';
import {
  ActionButton,
  BottomNav,
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
} from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { PLANS, type PlanId } from '@/config/plans.config';
import { formatVnd } from '@/lib/links';
import {
  buildFinanceCsv,
  type DailyRevenuePoint,
  type FinanceProductRow,
  type FinanceSummary,
} from '@/services/finance';
import { DailyRevenueChart } from './DailyRevenueChart';
import { SalesStrategyCard } from './SalesStrategyCard';
import { BreakEvenDiscountCard } from './BreakEvenDiscountCard';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';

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
  rows: FinanceProductRow[];
}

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

  return (
    <PullToRefresh>
    <div className="flex min-h-[100dvh] flex-col pb-20">
      <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight">
          Thống kê · {displayName}
        </h1>
        <div className="flex items-center gap-1">
          <SettingsMenuButton
            isAuthenticated
            isAdmin={isAdmin}
            planId={planId}
            username={username}
            zaloPhone={zaloPhone}
            messengerLink={messengerLink}
          />
          <InfoTrigger
          title="Lưu ý ước tính thuế"
          content={
            <div className="space-y-2 text-[var(--text-sm)] leading-relaxed">
              <p>
                Công thức tham khảo hộ/cá nhân kinh doanh thương mại:{' '}
                <strong>1% GTGT + 0.5% TNCN = 1.5% doanh thu</strong> khi doanh thu năm vượt ngưỡng{' '}
                <strong>{formatVnd(summary.taxThresholdVnd)}</strong>.
              </p>
              <p className="text-[var(--text-muted)]">
                Số liệu ước tính tham khảo hỗ trợ quản lý cá nhân, không phải tờ khai hay tư vấn
                thuế chính thức.
              </p>
              <LegalComplianceInfo />
            </div>
          }
        />
        </div>
      </header>

      <section className="space-y-3 p-4">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-[var(--text-sm)] text-[var(--text-secondary)]">Doanh thu năm nay</p>
          <p className="mt-1 text-[var(--text-2xl)] font-bold text-[var(--accent-primary)]">
            {formatVnd(summary.annualRevenueVnd)}
          </p>
          <p className="mt-1 text-[var(--text-sm)] text-[var(--text-secondary)]">
            Tháng này:{' '}
            <strong className="text-[var(--text-primary)]">
              {formatVnd(summary.monthlyRevenueVnd)}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Đã bán', value: summary.soldCount, amount: summary.soldTotalVnd },
            { label: 'Đang bán', value: summary.availableCount, amount: summary.availableTotalVnd },
            { label: 'Giữ hàng', value: summary.reservedCount, amount: summary.reservedTotalVnd },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-center"
            >
              <p className="text-[var(--text-xl)] font-bold text-[var(--text-primary)]">
                {stat.value}
              </p>
              <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">{stat.label}</p>
              <p className="mt-1 truncate text-[11px] font-semibold text-[var(--accent-primary)]">
                {formatVnd(stat.amount)}
              </p>
            </div>
          ))}
        </div>

        <DailyRevenueChart
          series={dailySeries}
          nextDayForecastVnd={nextDayForecastVnd}
        />

        <SalesStrategyCard canUseStrategy={PLANS[planId].salesStrategy} />

        <BreakEvenDiscountCard />

        <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-[var(--text-sm)]">
            <span className="text-[var(--text-secondary)]">Hạn mức miễn thuế năm</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {summary.thresholdPercent}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${summary.thresholdPercent}%`,
                backgroundColor: summary.exceedsThreshold
                  ? 'var(--status-reserved)'
                  : 'var(--accent-primary)',
              }}
            />
          </div>
          <div className="flex items-center justify-between pt-1 text-[var(--text-sm)]">
            <span className="text-[var(--text-secondary)]">
              Thuế dự kiến ({APP_CONFIG.tax.combinedRate * 100}%)
            </span>
            <span className="font-bold text-[var(--text-primary)]">
              {formatVnd(summary.estimatedTaxVnd)}
            </span>
          </div>
        </div>

        <ActionButton variant="surface" fullWidth onClick={handleExportCsv}>
          <Download className="h-5 w-5" />
          Xuất báo cáo CSV
        </ActionButton>
      </section>

      <BottomNav isAuthenticated />
    </div>
    </PullToRefresh>
  );
}
