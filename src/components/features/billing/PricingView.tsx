'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Crown, Ticket } from 'lucide-react';
import { ActionButton } from '@/components/ui';
import { PLAN_LIST, type PlanId } from '@/config/plans.config';
import { formatVnd } from '@/lib/links';

interface PricingViewProps {
  currentPlanId: PlanId;
  expiresAt: string | null;
  isAuthenticated: boolean;
}

export function PricingView({
  currentPlanId: initialPlanId,
  expiresAt: initialExpiresAt,
  isAuthenticated,
}: PricingViewProps) {
  const [planId, setPlanId] = useState<PlanId>(initialPlanId);
  const [expiresAt, setExpiresAt] = useState<string | null>(initialExpiresAt);
  const [couponCode, setCouponCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleRedeem() {
    if (!couponCode.trim() || redeeming) return;
    setRedeeming(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/billing/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponCode.trim() }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        planId?: PlanId;
        planName?: string;
        expiresAt?: string;
        message?: string;
      };
      if (!res.ok || !json.ok || !json.planId) {
        throw new Error(json.message ?? 'Không thể áp dụng mã.');
      }
      setPlanId(json.planId);
      setExpiresAt(json.expiresAt ?? null);
      setCouponCode('');
      setFeedback({ ok: true, text: `Đã kích hoạt gói ${json.planName} thành công!` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Lỗi kết nối.' });
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <div className="min-h-[100dvh] space-y-4 p-4 pb-10">
      <header className="flex items-center gap-2">
        <Link
          href="/"
          aria-label="Quay lại"
          className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-[var(--text-lg)] font-bold text-white">Gói dịch vụ &amp; Coupon</h1>
          {expiresAt && planId !== 'free' && (
            <p className="text-[12px] text-[var(--accent-primary)]">
              Hết hạn: {new Date(expiresAt).toLocaleDateString('vi-VN')}
            </p>
          )}
        </div>
      </header>

      <section className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
          <Ticket className="h-4 w-4 text-[var(--accent-primary)]" />
          Nhập mã Coupon dùng thử miễn phí
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="VD: 2HANDNETPRO30"
            className="min-h-[44px] min-w-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[15px] font-semibold uppercase text-white placeholder:text-[var(--text-muted)]"
          />
          <ActionButton
            onClick={() => void handleRedeem()}
            disabled={!isAuthenticated || !couponCode.trim() || redeeming}
          >
            {redeeming ? 'Đang xử lý' : 'Áp dụng'}
          </ActionButton>
        </div>
        {feedback && (
          <p
            className={`text-[13px] font-medium ${
              feedback.ok ? 'text-[var(--accent-primary)]' : 'text-[var(--status-sold)]'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </section>

      <section className="space-y-3">
        {PLAN_LIST.map((plan) => {
          const isCurrent = plan.id === planId;
          return (
            <article
              key={plan.id}
              className={`space-y-3 rounded-[var(--radius-md)] border p-4 ${
                plan.highlight
                  ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {plan.highlight && <Crown className="h-4 w-4 text-[var(--accent-primary)]" />}
                  <h2 className="text-[17px] font-bold text-white">{plan.name}</h2>
                </div>
                <span className="text-[18px] font-bold text-[var(--accent-primary)]">
                  {plan.priceVnd === 0 ? '0đ' : `${formatVnd(plan.priceVnd)}/th`}
                </span>
              </div>

              <ul className="space-y-1.5 text-[14px] text-[var(--text-secondary)]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <div className="flex min-h-[42px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[14px] font-semibold text-[var(--accent-primary)]">
                  Đang sử dụng
                </div>
              ) : plan.priceVnd > 0 ? (
                <a
                  href={`mailto:hashdotlee@gmail.com?subject=${encodeURIComponent(
                    `[2handnet] Đăng ký gói ${plan.name}`
                  )}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary)] px-4 text-[14px] font-semibold text-white"
                >
                  Đăng ký gói {plan.name}
                </a>
              ) : null}
            </article>
          );
        })}
      </section>
    </div>
  );
}
