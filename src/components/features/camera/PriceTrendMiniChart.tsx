'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, TrendingUp } from 'lucide-react';
import { BottomDrawer } from '@/components/ui';
import { formatVnd } from '@/lib/links';
import type { MarketPriceResult } from '@/services/price-research';

interface PriceTrendMiniChartProps {
  title: string;
  brand?: string;
  conditionPercent: number | null;
  currentPrice: number | null;
  onApplySuggestedPrice: (price: number) => void;
}

export function PriceTrendMiniChart({
  title,
  brand,
  conditionPercent,
  currentPrice,
  onApplySuggestedPrice,
}: PriceTrendMiniChartProps) {
  const [data, setData] = useState<MarketPriceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (title.trim().length < 3) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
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
          ? (JSON.parse(raw) as { ok?: boolean; data?: MarketPriceResult })
          : null;
        if (!cancelled && res.ok && json?.ok && json.data) {
          setData(json.data);
        }
      } catch {
        // Non-blocking: ignore price check failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [title, brand, conditionPercent]);

  const points = data?.price_history ?? [];
  const activePrice = currentPrice ?? data?.suggested_price ?? 0;

  if (loading) {
    return (
      <div className="flex h-[44px] w-[112px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
      </div>
    );
  }

  if (points.length < 2) {
    return (
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label="Xem xu hướng giá"
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
      >
        <TrendingUp className="h-4 w-4" />
      </button>
    );
  }

  const allValues = [...points.map((p) => p.price), activePrice].filter((v) => v > 0);
  const minVal = Math.min(...allValues);
  const maxVal = Math.max(...allValues);
  const range = Math.max(1, maxVal - minVal);

  const w = 104;
  const h = 36;
  const pad = 5;

  const coords = points.map((p, idx) => {
    const x = pad + (idx / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p.price - minVal) / range) * (h - pad * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const currentY =
    activePrice > 0
      ? h - pad - ((activePrice - minVal) / range) * (h - pad * 2)
      : coords[coords.length - 1]!.y;
  const lastX = coords[coords.length - 1]!.x;

  return (
    <>
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label="Xem chi tiết biểu đồ giá thị trường"
        className="flex h-[44px] w-[112px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 hover:border-[var(--accent-primary)]"
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-full overflow-visible">
          <polyline
            fill="none"
            stroke="rgba(161, 161, 170, 0.7)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
          <circle
            cx={lastX}
            cy={currentY}
            r="3.5"
            fill="var(--accent-primary)"
            stroke="var(--bg-elevated)"
            strokeWidth="1.5"
          />
        </svg>
      </button>

      <BottomDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Biểu đồ giá thị trường"
      >
        <div className="space-y-4">
          {data && data.suggested_price > 0 && (
            <div className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
              <div>
                <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  Giá gợi ý hiện tại
                </p>
                <p className="text-[var(--text-lg)] font-bold text-[var(--accent-primary)]">
                  {formatVnd(data.suggested_price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onApplySuggestedPrice(data.suggested_price);
                  setDrawerOpen(false);
                }}
                className="min-h-[40px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 text-[var(--text-xs)] font-semibold text-[var(--accent-foreground)]"
              >
                Áp dụng giá này
              </button>
            </div>
          )}

          {points.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[var(--text-xs)] font-semibold text-[var(--text-secondary)]">
                Mốc giá theo thời gian
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {points.map((p) => (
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
            </div>
          )}

          {data && data.top_sources.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[var(--text-xs)] font-semibold text-[var(--text-secondary)]">
                Bài đăng tham khảo (Facebook · Shopee · Instagram · Threads)
              </p>
              <div className="space-y-1.5">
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
        </div>
      </BottomDrawer>
    </>
  );
}
