'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2, Lock, RefreshCw, Search, TrendingUp } from 'lucide-react';
import { BottomDrawer } from '@/components/ui';
import { formatVnd } from '@/lib/links';
import {
  applyScenarioToMarketBaseline,
  PRICING_SCENARIO_META,
  type PricingScenario,
} from '@/lib/posting-strategy';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import type { MarketPriceResult } from '@/services/price-research';

interface PriceTrendMiniChartProps {
  title: string;
  brand?: string;
  conditionPercent: number | null;
  currentPrice: number | null;
  canUsePriceChart?: boolean;
  pricingScenario?: PricingScenario;
  variant?: 'mini' | 'pill';
  lazy?: boolean;
  onApplySuggestedPrice: (price: number) => void;
}

interface ChartPoint {
  x: number;
  y: number;
  label: string;
  price: number;
}

function buildSmoothPath(pts: ChartPoint[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`;

  let d = `M ${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function SmoothCurveSvg({
  series,
  width,
  height,
  gradientId,
}: {
  series: Array<{ label: string; price: number }>;
  width: number;
  height: number;
  gradientId: string;
}) {
  const padX = 6;
  const padY = 6;
  const values = series.map((p) => p.price);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(1, maxVal - minVal);

  const coords: ChartPoint[] = series.map((p, idx) => ({
    ...p,
    x: padX + (idx / Math.max(1, series.length - 1)) * (width - padX * 2),
    y: height - padY - ((p.price - minVal) / range) * (height - padY * 2),
  }));

  const linePath = buildSmoothPath(coords);
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full overflow-visible">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="var(--accent-primary)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle
        cx={last.x}
        cy={last.y}
        r="3.5"
        fill="#ffffff"
        stroke="var(--accent-primary)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function PriceTrendMiniChart({
  title,
  brand,
  conditionPercent,
  currentPrice,
  canUsePriceChart = true,
  pricingScenario,
  variant = 'mini',
  lazy = true,
  onApplySuggestedPrice,
}: PriceTrendMiniChartProps) {
  const { strategyConfig } = usePostingStrategySetting();
  const activeScenario = pricingScenario ?? strategyConfig.pricingScenario;
  const [data, setData] = useState<MarketPriceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; isUpgrade?: boolean } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const fetchPriceData = useCallback(async () => {
    if (!canUsePriceChart || title.trim().length < 3) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/price-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          brand,
          condition_percent: conditionPercent,
        }),
      });
      const raw = await res.text();
      const json = raw
        ? (JSON.parse(raw) as { ok?: boolean; data?: MarketPriceResult; message?: string })
        : null;
      if (res.ok && json?.ok && json.data) {
        setData(json.data);
      } else {
        setError({
          message: json?.message || 'Không thể tra cứu nguồn giá lúc này.',
          isUpgrade: res.status === 403,
        });
      }
    } catch {
      setError({ message: 'Lỗi kết nối khi tra cứu nguồn giá.' });
    } finally {
      setLoading(false);
    }
  }, [canUsePriceChart, title, brand, conditionPercent]);

  useEffect(() => {
    setData(null);
    setError(null);
    if (!lazy) {
      void fetchPriceData();
    }
  }, [lazy, fetchPriceData]);

  function handleOpenDrawer() {
    setDrawerOpen(true);
    if (!data && !loading) {
      void fetchPriceData();
    }
  }

  const history = data?.price_history ?? [];
  const scenarioSuggestedPrice =
    data && data.suggested_price > 0
      ? applyScenarioToMarketBaseline(data.suggested_price, activeScenario)
      : 0;
  const activePrice = currentPrice ?? scenarioSuggestedPrice;

  // Ensure the current/suggested price is always the final point ON the smooth curve
  const series =
    history.length > 0
      ? activePrice > 0
        ? [...history.slice(0, -1), { label: 'Hiện tại', price: activePrice }]
        : history
      : [];

  if (!canUsePriceChart) {
    if (variant === 'pill') {
      return (
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/15"
        >
          <Lock className="h-3 w-3" />
          Xem nguồn
        </Link>
      );
    }
    return (
      <Link
        href="/pricing"
        aria-label="Nâng cấp gói để xem biểu đồ giá thị trường"
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)] opacity-75"
      >
        <Lock className="h-4 w-4" />
      </Link>
    );
  }

  let triggerNode: React.ReactNode;
  if (variant === 'pill') {
    triggerNode = (
      <button
        type="button"
        onClick={handleOpenDrawer}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/90 transition-colors hover:border-[var(--accent-primary)] hover:text-white"
      >
        <Search className="h-3 w-3 text-[var(--accent-primary)]" />
        {data ? `Xem ${data.top_sources.length} nguồn` : 'Tra giá & Xem nguồn'}
      </button>
    );
  } else if (loading) {
    triggerNode = (
      <div className="flex h-[44px] w-[112px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
      </div>
    );
  } else if (series.length < 2) {
    triggerNode = (
      <button
        type="button"
        onClick={handleOpenDrawer}
        aria-label="Xem xu hướng giá và nguồn tham khảo"
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-white hover:border-[var(--accent-primary)]"
      >
        <TrendingUp className="h-4 w-4" />
      </button>
    );
  } else {
    triggerNode = (
      <button
        type="button"
        onClick={handleOpenDrawer}
        aria-label="Xem chi tiết biểu đồ giá thị trường"
        className="flex h-[44px] w-[112px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 hover:border-[var(--accent-primary)]"
      >
        <div className="h-9 w-full">
          <SmoothCurveSvg series={series} width={104} height={36} gradientId="miniPriceGrad" />
        </div>
      </button>
    );
  }

  return (
    <>
      {triggerNode}

      <BottomDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Chi tiết giá & Nguồn tham khảo"
      >
        <div className="space-y-4">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-4 py-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Đang tra cứu 5–10 nguồn giá tốt nhất...
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Facebook · Threads · Instagram · Mercari · Yahoo
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="space-y-3 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-4 text-center">
              <p className="text-[13px] text-[var(--text-secondary)]">{error.message}</p>
              {error.isUpgrade ? (
                <Link
                  href="/pricing"
                  className="inline-flex min-h-[38px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-[var(--accent-foreground)]"
                >
                  Xem gói nâng cấp
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void fetchPriceData()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-white/10 px-4 text-[13px] font-semibold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              )}
            </div>
          )}

          {!loading && !error && series.length >= 2 && (
            <div className="h-28 w-full rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
              <SmoothCurveSvg series={series} width={320} height={88} gradientId="fullPriceGrad" />
            </div>
          )}

          {!loading && !error && data && scenarioSuggestedPrice > 0 && (
            <div className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
              <div>
                <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  Giá gợi ý ({PRICING_SCENARIO_META[activeScenario].label})
                </p>
                <p className="text-[var(--text-lg)] font-bold text-[var(--accent-primary)]">
                  {formatVnd(scenarioSuggestedPrice)}
                </p>
                {activeScenario !== 'standard' && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Giá chợ chuẩn: {formatVnd(data.suggested_price)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onApplySuggestedPrice(scenarioSuggestedPrice);
                  setDrawerOpen(false);
                }}
                className="min-h-[40px] whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-[var(--accent-foreground)]"
              >
                Áp dụng giá này
              </button>
            </div>
          )}

          {!loading && !error && series.length > 0 && (
            <div className="grid grid-cols-4 gap-1.5">
              {series.map((p) => (
                <div
                  key={p.label}
                  className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-2 text-center"
                >
                  <p className="text-[var(--text-xs)] text-[var(--text-muted)]">{p.label}</p>
                  <p className="mt-0.5 text-[var(--text-xs)] font-semibold text-[var(--text-primary)]">
                    {formatVnd(p.price)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {!loading && !error && data && data.top_sources.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[var(--text-xs)] font-semibold text-[var(--text-secondary)]">
                Nguồn tham khảo ({data.top_sources.length}) · Facebook · Threads · Instagram · Mercari · Yahoo
              </p>
              <div className="max-h-[36dvh] space-y-1.5 overflow-y-auto pr-1">
                {data.top_sources.map((src, i) => (
                  <div
                    key={`${src.platform}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[var(--text-xs)]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-[var(--accent-primary)]">
                        {src.platform}
                      </span>
                      <p className="truncate text-[var(--text-primary)]">{src.title}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-bold text-[var(--text-primary)]">
                        {formatVnd(src.price)}
                      </span>
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Mở nguồn ${src.platform}`}
                          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && data && data.top_sources.length === 0 && (
            <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-4 text-center text-[12px] text-[var(--text-secondary)]">
              Chưa tìm thấy bài đăng tương đương trên Facebook, Threads, Instagram, Mercari hay Yahoo.
            </div>
          )}
        </div>
      </BottomDrawer>
    </>
  );
}
