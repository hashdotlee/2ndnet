'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Folder,
  Loader2,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  calculateBatchPriceBalance,
  MARGIN_PRESETS,
  type BalanceableItem,
} from '@/lib/batch-price-balancer';
import { groupProductsIntoBatches, type BatchableProduct } from '@/lib/product-batches';
import { evictCachedProductDetail } from '@/lib/client-product-cache';
import { formatVnd } from '@/lib/links';

export type BalancerProductRow = BalanceableItem & BatchableProduct;

interface BatchPriceBalancerSettingsSectionProps {
  products: BalancerProductRow[];
}

function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function BatchPriceBalancerSettingsSection({
  products,
}: BatchPriceBalancerSettingsSectionProps) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [costInput, setCostInput] = useState('');
  const [marginPercent, setMarginPercent] = useState<number>(35);
  const [lossLeaderIds, setLossLeaderIds] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const unsoldProducts = useMemo(
    () => products.filter((p) => p.sale_status !== 'sold'),
    [products]
  );

  const batches = useMemo(() => groupProductsIntoBatches(unsoldProducts), [unsoldProducts]);

  // Effective selected batches (default to newest batch when user opens panel and hasn't toggled)
  const activeBatchIds = useMemo(() => {
    const valid = selectedBatchIds.filter((id) => batches.some((b) => b.id === id));
    if (valid.length > 0) return valid;
    return batches[0] ? [batches[0].id] : [];
  }, [selectedBatchIds, batches]);

  const selectedItems = useMemo(() => {
    const idSet = new Set<string>();
    for (const batch of batches) {
      if (activeBatchIds.includes(batch.id)) {
        batch.itemIds.forEach((id) => idSet.add(id));
      }
    }
    return unsoldProducts.filter((p) => idSet.has(p.id));
  }, [batches, activeBatchIds, unsoldProducts]);

  const batchCostVnd = useMemo(() => parseDigits(costInput), [costInput]);

  const lossLeaderSet = useMemo(() => new Set(lossLeaderIds), [lossLeaderIds]);

  const baseBalance = useMemo(
    () => calculateBatchPriceBalance(selectedItems, batchCostVnd, marginPercent, lossLeaderSet),
    [selectedItems, batchCostVnd, marginPercent, lossLeaderSet]
  );

  const effectiveItems = useMemo(() => {
    return baseBalance.items.map((item) => {
      const price = overrides[item.id] ?? item.suggestedPriceVnd;
      const profitVnd = price - item.allocatedCostVnd;
      const discountVsMarketPercent =
        item.marketPriceVnd > 0
          ? Math.round(((item.marketPriceVnd - price) / item.marketPriceVnd) * 100)
          : 0;
      return {
        ...item,
        suggestedPriceVnd: price,
        profitVnd,
        discountVsMarketPercent,
      };
    });
  }, [baseBalance.items, overrides]);

  const totals = useMemo(() => {
    const totalRevenue = effectiveItems.reduce((acc, item) => acc + item.suggestedPriceVnd, 0);
    const totalProfit = totalRevenue - batchCostVnd;
    const actualMargin = batchCostVnd > 0 ? Math.round((totalProfit / batchCostVnd) * 100) : 0;
    const avgDiscount =
      baseBalance.totalMarketValueVnd > 0
        ? Math.round(
            ((baseBalance.totalMarketValueVnd - totalRevenue) / baseBalance.totalMarketValueVnd) *
              100
          )
        : 0;
    return {
      totalRevenue,
      totalProfit,
      actualMargin,
      avgDiscount,
      exceedsMarket:
        baseBalance.totalMarketValueVnd > 0 && totalRevenue > baseBalance.totalMarketValueVnd,
    };
  }, [effectiveItems, batchCostVnd, baseBalance.totalMarketValueVnd]);

  function toggleBatch(batchId: string) {
    setOverrides({});
    setFeedback(null);
    setSelectedBatchIds((prev) => {
      const base = prev.length > 0 ? prev : activeBatchIds;
      if (base.includes(batchId)) {
        const next = base.filter((id) => id !== batchId);
        return next.length > 0 ? next : base;
      }
      return [...base, batchId];
    });
  }

  async function handleApply() {
    if (effectiveItems.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);

    const updates = effectiveItems.map((item) => ({
      id: item.id,
      listed_price: Math.max(0, Math.round(item.suggestedPriceVnd)),
    }));

    try {
      const res = await fetch('/api/products/batch-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      const json = (await res.json()) as { ok?: boolean; updatedCount?: number; message?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', text: json.message ?? 'Không thể cập nhật giá lô hàng.' });
        return;
      }
      updates.forEach((u) => evictCachedProductDetail(u.id));
      setFeedback({
        type: 'ok',
        text: `Đã cân bằng giá cho ${json.updatedCount ?? updates.length} món thành công.`,
      });
      setOverrides({});
      router.refresh();
    } catch {
      setFeedback({ type: 'err', text: 'Lỗi kết nối, vui lòng thử lại.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 p-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <Scale className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-white">Cân bằng giá bán theo lô</p>
            <p className="truncate text-[12px] text-[var(--text-secondary)]">
              Tùy chọn · Tự tính giá theo giá nhập lô, giá thị trường &amp; biên lợi nhuận
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        )}
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] p-4">
          {batches.length === 0 ? (
            <p className="text-[13px] text-[var(--text-secondary)]">
              Chưa có lô hàng chưa bán nào để cân bằng giá.
            </p>
          ) : (
            <>
              {/* 1. Batch checklist */}
              <div className="space-y-2">
                <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  1. Chọn lô hàng áp dụng ({activeBatchIds.length}/{batches.length} lô)
                </p>
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                  {batches.map((batch) => {
                    const checked = activeBatchIds.includes(batch.id);
                    return (
                      <button
                        key={batch.id}
                        type="button"
                        onClick={() => toggleBatch(batch.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-[12px] border px-3 py-2 text-left transition-colors ${
                          checked
                            ? 'border-white/35 bg-white/10 text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border ${
                              checked
                                ? 'border-white bg-white text-black'
                                : 'border-white/25 bg-transparent'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span className="truncate text-[13px] font-semibold">
                            Lô {batch.label} ({batch.monthLabel})
                          </span>
                        </div>
                        <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                          {batch.count} món ·{' '}
                          <strong className="text-emerald-400">
                            {batch.totalValueVnd > 0 ? formatVnd(batch.totalValueVnd) : '—'}
                          </strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Batch cost + Desired profit margin */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="shop-batch-cost"
                    className="block text-[12px] font-semibold text-[var(--text-secondary)]"
                  >
                    2. Giá nhập cả lô ({selectedItems.length} món)
                  </label>
                  <div className="relative">
                    <input
                      id="shop-batch-cost"
                      type="text"
                      inputMode="numeric"
                      value={batchCostVnd > 0 ? batchCostVnd.toLocaleString('vi-VN') : ''}
                      onChange={(e) => {
                        setCostInput(e.target.value);
                        setOverrides({});
                      }}
                      placeholder="VD: 1.500.000"
                      className="h-10 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pr-11 pl-3 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-white/30 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] font-semibold text-[var(--text-muted)]">
                      VNĐ
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="shop-desired-margin"
                    className="block text-[12px] font-semibold text-[var(--text-secondary)]"
                  >
                    3. Biên lợi nhuận mong muốn
                  </label>
                  <div className="relative">
                    <input
                      id="shop-desired-margin"
                      type="number"
                      min={0}
                      max={500}
                      value={marginPercent}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setMarginPercent(Number.isFinite(val) ? Math.max(0, Math.min(500, val)) : 0);
                        setOverrides({});
                      }}
                      className="h-10 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pr-9 pl-3 text-[14px] font-semibold text-white focus:border-white/30 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] font-semibold text-[var(--text-muted)]">
                      %
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--text-muted)]">Gợi ý biên lãi:</span>
                {MARGIN_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      setMarginPercent(pct);
                      setOverrides({});
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      marginPercent === pct
                        ? 'bg-white text-black'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-white'
                    }`}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>

              {/* Live Summary */}
              <div className="grid grid-cols-3 gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Tổng thu dự kiến</p>
                  <p className="mt-0.5 text-[13px] font-bold text-white">
                    {formatVnd(totals.totalRevenue)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Lợi nhuận {batchCostVnd > 0 ? `(${totals.actualMargin}%)` : ''}
                  </p>
                  <p
                    className={`mt-0.5 text-[13px] font-bold ${
                      totals.totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {batchCostVnd > 0
                      ? `${totals.totalProfit >= 0 ? '+' : ''}${formatVnd(totals.totalProfit)}`
                      : 'Nhập giá lô'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">So với thị trường</p>
                  <p
                    className={`mt-0.5 text-[13px] font-bold ${
                      totals.avgDiscount >= 0 ? 'text-sky-400' : 'text-amber-400'
                    }`}
                  >
                    {totals.avgDiscount >= 0
                      ? `Rẻ hơn ${totals.avgDiscount}%`
                      : `Cao hơn ${Math.abs(totals.avgDiscount)}%`}
                  </p>
                </div>
              </div>

              {totals.exceedsMarket && (
                <div className="flex items-start gap-2 rounded-[12px] border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Với giá nhập và biên lợi nhuận này, tổng giá bán đang cao hơn giá thị trường.
                    Bạn có thể giảm biên lợi nhuận để giá vẫn hấp dẫn hơn thị trường.
                  </span>
                </div>
              )}

              {/* Itemized preview */}
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                {effectiveItems.map((item) => {
                  const confidenceDot =
                    item.confidence === 'high'
                      ? 'bg-emerald-400'
                      : item.confidence === 'medium'
                        ? 'bg-amber-400'
                        : 'bg-zinc-500';
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            title={
                              item.confidence === 'high'
                                ? 'Giá thị trường độ tin cậy cao'
                                : item.confidence === 'medium'
                                  ? 'Giá thị trường tham khảo'
                                  : 'Chưa có giá thị trường — ước lượng'
                            }
                            className={`h-2 w-2 shrink-0 rounded-full ${confidenceDot}`}
                          />
                          <p className="truncate text-[12px] font-semibold text-white">
                            {item.title}
                          </p>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <span>
                            TT: ~{formatVnd(item.marketPriceVnd)}{' '}
                            {item.discountVsMarketPercent >= 0 ? (
                              <span className="font-semibold text-sky-400">
                                (-{item.discountVsMarketPercent}%)
                              </span>
                            ) : (
                              <span className="font-semibold text-amber-400">
                                (+{Math.abs(item.discountVsMarketPercent)}%)
                              </span>
                            )}
                          </span>
                          {effectiveItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOverrides({});
                                setLossLeaderIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((id) => id !== item.id)
                                    : [...prev, item.id]
                                );
                              }}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                item.isLossLeader
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-white/5 text-[var(--text-muted)] hover:text-white'
                              }`}
                            >
                              {item.isLossLeader ? '★ Món mồi' : '+ Món mồi'}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="relative w-[104px] shrink-0">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Giá bán mới cho ${item.title}`}
                          value={
                            item.suggestedPriceVnd > 0
                              ? item.suggestedPriceVnd.toLocaleString('vi-VN')
                              : ''
                          }
                          onChange={(e) => {
                            const next = parseDigits(e.target.value);
                            setOverrides((prev) => ({ ...prev, [item.id]: next }));
                          }}
                          className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-5 pl-2 text-right text-[12px] font-bold text-white focus:border-white/35 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[10px] text-[var(--text-muted)]">
                          đ
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {feedback && (
                <p
                  className={`text-center text-[12px] font-medium ${
                    feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <button
                type="button"
                disabled={saving || effectiveItems.length === 0}
                onClick={() => void handleApply()}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-white text-[13px] font-bold text-black active:scale-[0.99] disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang áp dụng...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Áp dụng giá cho {effectiveItems.length} món đã chọn</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
