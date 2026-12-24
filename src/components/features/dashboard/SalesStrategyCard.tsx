'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2, Lock, Sparkles } from 'lucide-react';
import { ActionButton } from '@/components/ui';
import type { SalesStrategyResult } from '@/services/sales-strategy';

const CACHE_KEY = `2ndnet-strategy-${new Date().toISOString().slice(0, 10)}`;

export function SalesStrategyCard({ canUseStrategy = true }: { canUseStrategy?: boolean }) {
  const [strategy, setStrategy] = useState<SalesStrategyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) setStrategy(JSON.parse(cached) as SalesStrategyResult);
    } catch {
      // ignore storage errors
    }
  }, []);

  async function fetchStrategy() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/sales-strategy', { method: 'POST' });
      const raw = await res.text();
      const json = raw
        ? (JSON.parse(raw) as { ok?: boolean; data?: SalesStrategyResult; message?: string })
        : null;
      if (!res.ok || !json?.ok || !json.data) {
        throw new Error(json?.message ?? 'Không tải được gợi ý chiến lược.');
      }
      setStrategy(json.data);
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(json.data));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
          <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
          Chiến lược bán theo dịp
        </span>
        {strategy && (
          <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[var(--text-xs)] font-semibold text-[var(--accent-primary)]">
            {strategy.occasion}
          </span>
        )}
      </div>

      {!canUseStrategy ? (
        <Link
          href="/pricing"
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[14px] font-semibold text-white opacity-80"
        >
          <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
          Mở khóa với gói Shop Pro
        </Link>
      ) : (
        !strategy &&
        !loading && (
          <ActionButton variant="surface" fullWidth onClick={() => void fetchStrategy()}>
            <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
            Gợi ý mặt hàng bán chạy hôm nay
          </ActionButton>
        )
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-4 text-[var(--text-sm)] text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Đang tổng hợp xu hướng từ báo chí...
        </div>
      )}

      {error && (
        <p className="text-[var(--text-xs)] text-[var(--status-sold)]">{error}</p>
      )}

      {strategy && !loading && (
        <div className="space-y-2.5">
          <p className="text-[var(--text-sm)] leading-relaxed text-[var(--text-secondary)]">
            {strategy.summary}
          </p>

          <div className="space-y-1.5">
            {strategy.recommended_items.map((item) => (
              <div
                key={item.category}
                className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2"
              >
                <p className="text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
                  {item.category}
                </p>
                <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  {item.reason}
                </p>
              </div>
            ))}
          </div>

          {strategy.sources.length > 0 && (
            <div className="space-y-1 pt-1">
              {strategy.sources.map((src, i) => (
                <div
                  key={`${src.site}-${i}`}
                  className="flex items-center justify-between gap-2 text-[var(--text-xs)] text-[var(--text-secondary)]"
                >
                  <span className="truncate">
                    <strong className="text-[var(--text-primary)]">{src.site}:</strong> {src.title}
                  </span>
                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Đọc bài trên ${src.site}`}
                      className="shrink-0 text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
