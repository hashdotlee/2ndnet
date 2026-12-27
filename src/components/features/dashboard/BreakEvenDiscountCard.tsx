'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Loader2, Percent, RotateCcw, Sparkles } from 'lucide-react';
import { ActionButton, BottomDrawer } from '@/components/ui';
import { formatVnd } from '@/lib/links';
import {
  computeBreakEvenDiscounts,
  type DiscountCandidate,
} from '@/lib/break-even-discount';

interface ActiveCampaignInfo {
  count: number;
  expiresAt: string | null;
  targetCostPercent: number | null;
}

const TARGET_PRESETS = [
  { value: 80, label: '80% vốn' },
  { value: 90, label: '90% vốn' },
  { value: 100, label: '100% hòa vốn' },
  { value: 110, label: '110% lãi nhẹ' },
];

const DURATION_PRESETS = [
  { hours: 24, label: '24 giờ' },
  { hours: 72, label: '3 ngày' },
  { hours: 168, label: '7 ngày' },
  { hours: 336, label: '14 ngày' },
];

function formatRemaining(expiresAt: string | null): string {
  if (!expiresAt) return '';
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Đã hết hạn';
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) return `Còn ${Math.max(1, hours)} giờ`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `Còn ${days} ngày ${remHours} giờ` : `Còn ${days} ngày`;
}

export function BreakEvenDiscountCard() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [candidates, setCandidates] = useState<DiscountCandidate[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<ActiveCampaignInfo | null>(null);
  const [targetPercent, setTargetPercent] = useState<number>(80);
  const [durationHours, setDurationHours] = useState<number>(72);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCampaign = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/inventory/discount-campaign');
      const json = (await res.json()) as {
        ok?: boolean;
        items?: DiscountCandidate[];
        activeCampaign?: ActiveCampaignInfo | null;
      };
      if (res.ok && json.ok) {
        setCandidates(json.items ?? []);
        setActiveCampaign(json.activeCampaign ?? null);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);

  const plan = useMemo(
    () =>
      computeBreakEvenDiscounts(candidates, {
        targetCostPercent: targetPercent,
      }),
    [candidates, targetPercent]
  );

  async function handleApply() {
    if (plan.items.length === 0 || plan.alreadyBelowTarget) return;
    setApplying(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/inventory/discount-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply',
          targetCostPercent: targetPercent,
          durationHours,
          items: plan.items.map((i) => ({
            id: i.id,
            originalPrice: i.originalPrice,
            newPrice: i.newPrice,
            discountPercent: i.discountPercent,
          })),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; updatedCount?: number; message?: string };
      if (res.ok && json.ok) {
        setStatusMsg(`Đã áp dụng giảm giá cho ${json.updatedCount ?? plan.items.length} sản phẩm.`);
        await loadCampaign();
      } else {
        setStatusMsg(json.message ?? 'Không thể áp dụng giảm giá.');
      }
    } finally {
      setApplying(false);
    }
  }

  async function handleRevert() {
    setReverting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/inventory/discount-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revert' }),
      });
      const json = (await res.json()) as { ok?: boolean; revertedCount?: number; message?: string };
      if (res.ok && json.ok) {
        setStatusMsg(`Đã khôi phục giá gốc cho ${json.revertedCount ?? 0} sản phẩm.`);
        await loadCampaign();
      } else {
        setStatusMsg(json.message ?? 'Không thể khôi phục giá gốc.');
      }
    } finally {
      setReverting(false);
    }
  }

  return (
    <>
      <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Percent className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="text-[var(--text-base)] font-semibold text-[var(--text-primary)]">
                Giảm giá hoàn vốn thông minh
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Tự phân bổ mức giảm riêng từng món để tổng thu đạt 80%–100% giá vốn trong thời hạn cài
              đặt.
            </p>
          </div>
        </div>

        {activeCampaign && (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--accent-primary)]/12 px-3 py-2 text-[12px]">
            <div className="flex items-center gap-1.5 text-[var(--accent-primary)]">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>
                Đang giảm <strong>{activeCampaign.count} món</strong>
                {activeCampaign.targetCostPercent
                  ? ` (mục tiêu ${activeCampaign.targetCostPercent}% vốn)`
                  : ''}{' '}
                · {formatRemaining(activeCampaign.expiresAt)}
              </span>
            </div>
            <button
              type="button"
              disabled={reverting}
              onClick={() => void handleRevert()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              {reverting ? 'Đang hoàn...' : 'Giá gốc'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setStatusMsg(null);
            setOpen(true);
            if (candidates.length === 0 && !loading) void loadCampaign();
          }}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
        >
          <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
          {activeCampaign ? 'Điều chỉnh chiến dịch giảm giá' : 'Tính mức giảm hoàn vốn'}
        </button>
      </div>

      <BottomDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Tính giảm giá hoàn vốn"
      >
        <div className="max-h-[75dvh] space-y-4 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
              Đang tải dữ liệu tồn kho...
            </div>
          ) : (
            <>
              {/* Target % of cost */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Mục tiêu thu hồi so với giá vốn
                  </span>
                  <span className="font-bold text-[var(--accent-primary)]">{targetPercent}%</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setTargetPercent(p.value)}
                      className={`min-h-[36px] rounded-[var(--radius-sm)] text-[11px] font-semibold transition-colors ${
                        targetPercent === p.value
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={50}
                  max={130}
                  step={5}
                  value={targetPercent}
                  onChange={(e) => setTargetPercent(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              {/* Duration */}
              <div className="space-y-2">
                <span className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Thời gian áp dụng mức giảm
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {DURATION_PRESETS.map((d) => (
                    <button
                      key={d.hours}
                      type="button"
                      onClick={() => setDurationHours(d.hours)}
                      className={`min-h-[36px] rounded-[var(--radius-sm)] text-[11px] font-semibold transition-colors ${
                        durationHours === d.hours
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Tổng giá vốn ({plan.items.length} món)</p>
                  <p className="mt-0.5 text-[14px] font-bold text-white">
                    {formatVnd(plan.totalCostVnd)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Mục tiêu ({targetPercent}% vốn)
                  </p>
                  <p className="mt-0.5 text-[14px] font-bold text-[var(--accent-primary)]">
                    {formatVnd(plan.targetRevenueVnd)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Doanh thu dự kiến sau giảm</p>
                  <p className="mt-0.5 text-[14px] font-bold text-white">
                    {formatVnd(plan.plannedRevenueVnd)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Mức giảm trung bình</p>
                  <p className="mt-0.5 text-[14px] font-bold text-amber-400">
                    -{plan.avgDiscountPercent}% ({formatVnd(plan.totalSavingsVnd)})
                  </p>
                </div>
              </div>

              {plan.estimatedCostCount > 0 && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  * {plan.estimatedCostCount} món chưa nhập giá vốn đang tạm ước tính bằng 65% giá
                  niêm yết.
                </p>
              )}

              {plan.alreadyBelowTarget && (
                <div className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3 text-[12px] text-[var(--text-secondary)]">
                  Tổng giá niêm yết hiện tại ({formatVnd(plan.currentProjectedRevenueVnd)}) đã nhỏ
                  hơn hoặc bằng mục tiêu {targetPercent}% giá vốn, không cần giảm thêm.
                </div>
              )}

              {/* Per-item breakdown */}
              {plan.items.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    Phân bổ mức giảm theo từng món ({plan.items.length})
                  </p>
                  <div className="max-h-[30dvh] space-y-1.5 overflow-y-auto pr-1">
                    {plan.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-white">
                            {item.title}
                            {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {item.weightReason}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              -{item.discountPercent}%
                            </span>
                            <span className="font-bold text-[var(--accent-primary)]">
                              {formatVnd(item.newPrice)}
                            </span>
                          </div>
                          {item.discountPercent > 0 && (
                            <p className="text-[10px] text-[var(--text-muted)] line-through">
                              {formatVnd(item.originalPrice)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {statusMsg && (
                <p className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)]/15 px-3 py-2 text-[12px] font-medium text-[var(--accent-primary)]">
                  {statusMsg}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <ActionButton
                  fullWidth
                  disabled={applying || plan.items.length === 0 || plan.alreadyBelowTarget}
                  onClick={() => void handleApply()}
                >
                  {applying
                    ? 'Đang áp dụng...'
                    : `Áp dụng giảm giá (${DURATION_PRESETS.find((d) => d.hours === durationHours)?.label ?? `${durationHours}h`})`}
                </ActionButton>
                {activeCampaign && (
                  <button
                    type="button"
                    disabled={reverting}
                    onClick={() => void handleRevert()}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Hủy
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </BottomDrawer>
    </>
  );
}
