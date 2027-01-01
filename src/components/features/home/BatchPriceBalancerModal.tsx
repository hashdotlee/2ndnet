'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Scale, Sparkles, X } from 'lucide-react';
import {
  calculateBatchPriceBalance,
  PRICING_STRATEGIES,
  type BalanceableItem,
  type PricingStrategyId,
} from '@/lib/batch-price-balancer';
import type { ProductBatch } from '@/lib/product-batches';
import { evictCachedProductDetail } from '@/lib/client-product-cache';

interface BatchPriceBalancerModalProps {
  open: boolean;
  batches: ProductBatch[];
  initialBatchId: string | null;
  products: BalanceableItem[];
  onClose: () => void;
  onApplied: (updates: Array<{ id: string; listed_price: number }>) => void;
}

function formatVndNumber(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')}đ`;
}

function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function BatchPriceBalancerModal({
  open,
  batches,
  initialBatchId,
  products,
  onClose,
  onApplied,
}: BatchPriceBalancerModalProps) {
  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    initialBatchId ?? batches[0]?.id ?? ''
  );
  const [costInput, setCostInput] = useState<string>('');
  const [strategyId, setStrategyId] = useState<PricingStrategyId>('balanced');
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const nextBatchId =
      initialBatchId && batches.some((b) => b.id === initialBatchId)
        ? initialBatchId
        : (batches[0]?.id ?? '');
    setSelectedBatchId(nextBatchId);
    setOverrides({});
    setErrorMsg(null);
  }, [open, initialBatchId, batches]);

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? batches[0] ?? null,
    [batches, selectedBatchId]
  );

  // Focus on unsold items in the selected batch
  const batchItems = useMemo(() => {
    if (!activeBatch) return [];
    return products.filter(
      (p) => activeBatch.itemIds.has(p.id) && p.sale_status !== 'sold'
    );
  }, [activeBatch, products]);

  const batchCostVnd = useMemo(() => parseDigits(costInput), [costInput]);

  const baseBalance = useMemo(
    () => calculateBatchPriceBalance(batchItems, batchCostVnd, strategyId),
    [batchItems, batchCostVnd, strategyId]
  );

  // Merge user manual overrides per item into live metrics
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
    const roiPercent = batchCostVnd > 0 ? Math.round((totalProfit / batchCostVnd) * 100) : 0;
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
      roiPercent,
      avgDiscount,
      isBelowCost: batchCostVnd > 0 && totalRevenue < batchCostVnd,
    };
  }, [effectiveItems, batchCostVnd, baseBalance.totalMarketValueVnd]);

  if (!open) return null;

  async function handleApply() {
    if (effectiveItems.length === 0 || saving) return;
    setSaving(true);
    setErrorMsg(null);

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
      const json = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.message ?? 'Không thể cập nhật giá lô hàng.');
        setSaving(false);
        return;
      }
      updates.forEach((u) => evictCachedProductDetail(u.id));
      onApplied(updates);
      onClose();
    } catch {
      setErrorMsg('Lỗi kết nối, vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cân bằng giá bán lô hàng"
    >
      <div className="flex max-h-[92dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-white shadow-2xl sm:rounded-[24px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold leading-tight">Cân bằng giá bán</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Tối đa lợi nhuận · Vẫn rẻ hơn thị trường
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Batch selector */}
          {batches.length > 1 && (
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Chọn lô hàng
              </label>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {batches.map((batch) => {
                  const active = batch.id === activeBatch?.id;
                  return (
                    <button
                      key={batch.id}
                      type="button"
                      onClick={() => {
                        setSelectedBatchId(batch.id);
                        setOverrides({});
                      }}
                      className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-white text-black'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                      }`}
                    >
                      {batch.label} ({batch.count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Batch cost input */}
          <div className="space-y-1.5">
            <label
              htmlFor="batch-cost-input"
              className="flex items-center justify-between text-[12px] font-semibold text-[var(--text-secondary)]"
            >
              <span>Giá nhập cả lô ({batchItems.length} món chưa bán)</span>
              {baseBalance.totalMarketValueVnd > 0 && (
                <span className="font-normal text-[var(--text-muted)]">
                  Thị trường: ~{formatVndNumber(baseBalance.totalMarketValueVnd)}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                id="batch-cost-input"
                type="text"
                inputMode="numeric"
                value={batchCostVnd > 0 ? batchCostVnd.toLocaleString('vi-VN') : ''}
                onChange={(e) => setCostInput(e.target.value)}
                placeholder="VD: 1.500.000"
                className="h-11 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-12 pl-3.5 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-white/30 focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[13px] font-semibold text-[var(--text-muted)]">
                VNĐ
              </span>
            </div>
          </div>

          {/* Strategy selector */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Chiến lược định giá
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {PRICING_STRATEGIES.map((preset) => {
                const active = preset.id === strategyId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setStrategyId(preset.id);
                      setOverrides({});
                    }}
                    className={`rounded-[12px] border px-2 py-2 text-center text-[12px] font-semibold transition-colors ${
                      active
                        ? 'border-white bg-white text-black'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Summary */}
          <div className="grid grid-cols-3 gap-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Tổng thu dự kiến</p>
              <p className="mt-0.5 text-[14px] font-bold text-white">
                {formatVndNumber(totals.totalRevenue)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Lợi nhuận {batchCostVnd > 0 ? `(${totals.roiPercent > 0 ? '+' : ''}${totals.roiPercent}%)` : ''}
              </p>
              <p
                className={`mt-0.5 text-[14px] font-bold ${
                  totals.totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {batchCostVnd > 0
                  ? `${totals.totalProfit >= 0 ? '+' : ''}${formatVndNumber(totals.totalProfit)}`
                  : 'Nhập giá lô'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">So với thị trường</p>
              <p className="mt-0.5 text-[14px] font-bold text-sky-400">
                {totals.avgDiscount >= 0 ? `Rẻ hơn ${totals.avgDiscount}%` : `Cao hơn ${Math.abs(totals.avgDiscount)}%`}
              </p>
            </div>
          </div>

          {totals.isBelowCost && (
            <div className="flex items-start gap-2 rounded-[12px] border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[12px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Giá nhập lô đang cao hơn tổng thu ở mức giá rẻ thị trường. Bạn có thể chuyển sang{' '}
                <strong>Lãi cao (-12%)</strong> hoặc chỉnh tay từng món bên dưới.
              </span>
            </div>
          )}

          {/* Itemized list */}
          {effectiveItems.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-[13px] text-[var(--text-secondary)]">
              Lô hàng này không còn món nào chưa bán để cân bằng giá.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--text-secondary)]">
                <span>Chi tiết từng món ({effectiveItems.length})</span>
                <span className="font-normal text-[var(--text-muted)]">Có thể bấm sửa giá</span>
              </div>
              <div className="space-y-2">
                {effectiveItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-white">{item.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>TT: ~{formatVndNumber(item.marketPriceVnd)}</span>
                        {item.discountVsMarketPercent > 0 && (
                          <span className="font-semibold text-sky-400">
                            -{item.discountVsMarketPercent}%
                          </span>
                        )}
                        {batchCostVnd > 0 && (
                          <span
                            className={
                              item.profitVnd >= 0
                                ? 'font-semibold text-emerald-400'
                                : 'font-semibold text-rose-400'
                            }
                          >
                            {item.profitVnd >= 0 ? '+' : ''}
                            {formatVndNumber(item.profitVnd)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="relative w-[112px] shrink-0">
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
                        className="h-9 w-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pr-6 pl-2.5 text-right text-[13px] font-bold text-white focus:border-white/35 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] text-[var(--text-muted)]">
                        đ
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-center text-[12px] font-medium text-rose-400">{errorMsg}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-semibold text-white active:scale-[0.99]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving || effectiveItems.length === 0}
            onClick={() => void handleApply()}
            className="inline-flex h-11 flex-[2] items-center justify-center gap-1.5 rounded-[12px] bg-white text-[13px] font-bold text-black active:scale-[0.99] disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang cập nhật...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Áp dụng giá mới ({effectiveItems.length} món)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
