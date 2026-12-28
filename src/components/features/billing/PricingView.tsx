'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Crown, Sparkles, Ticket } from 'lucide-react';
import { ActionButton, BottomNav } from '@/components/ui';
import { PLAN_LIST, type PlanId } from '@/config/plans.config';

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
  const [waitlistStatus, setWaitlistStatus] = useState<string | null>(null);
  const [requestingWaitlist, setRequestingWaitlist] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || planId === 'pro') return;
    let cancelled = false;
    void fetch('/api/billing/waitlist')
      .then((r) => r.json())
      .then((json: { ok?: boolean; status?: string | null }) => {
        if (!cancelled && json.ok && json.status) {
          setWaitlistStatus(json.status);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, planId]);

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

  async function handleRequestEarlyAccess() {
    if (!isAuthenticated || requestingWaitlist) return;
    setRequestingWaitlist(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/billing/waitlist', { method: 'POST' });
      const json = (await res.json()) as { ok?: boolean; status?: string; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không thể gửi đăng ký.');
      }
      setWaitlistStatus(json.status ?? 'pending');
      setFeedback({
        ok: true,
        text: json.message ?? 'Đã ghi nhận đăng ký dùng thử Shop Pro!',
      });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Lỗi kết nối.' });
    } finally {
      setRequestingWaitlist(false);
    }
  }

  return (
    <div className="min-h-[100dvh] space-y-4 p-4 pb-24">
      <header className="flex items-center gap-2.5">
        <Link
          href="/dashboard"
          aria-label="Quay lại"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-[var(--text-lg)] font-bold text-white">Gói Early Access</h1>
          {expiresAt && planId === 'pro' ? (
            <p className="text-[12px] text-emerald-400">
              Shop Pro hiệu lực đến {new Date(expiresAt).toLocaleDateString('vi-VN')}
            </p>
          ) : (
            <p className="text-[12px] text-[var(--text-secondary)]">
              Giai đoạn thử nghiệm miễn phí · Chưa mở thu phí trực tuyến
            </p>
          )}
        </div>
      </header>

      <section className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
          <Ticket className="h-4 w-4 text-[var(--text-secondary)]" />
          Nhập mã mời / Coupon mở khóa ngay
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
            {redeeming ? '...' : 'Áp dụng'}
          </ActionButton>
        </div>
        {feedback && (
          <p
            className={`text-[13px] font-medium ${
              feedback.ok ? 'text-emerald-400' : 'text-[var(--status-sold)]'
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
                  ? 'border-white/25 bg-[var(--bg-surface)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {plan.highlight && <Crown className="h-4 w-4 text-white" />}
                  <h2 className="text-[17px] font-bold text-white">{plan.name}</h2>
                </div>
                <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {plan.badge}
                </span>
              </div>

              <ul className="space-y-2 text-[14px] text-[var(--text-secondary)]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <div className="flex min-h-[42px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[14px] font-semibold text-white">
                  Đang sử dụng
                </div>
              ) : plan.id === 'pro' ? (
                waitlistStatus === 'pending' ? (
                  <div className="flex min-h-[44px] items-center justify-center rounded-[var(--radius-md)] border border-emerald-500/30 bg-emerald-500/10 px-4 text-[13px] font-semibold text-emerald-300">
                    Đã gửi yêu cầu dùng thử · Đang chờ Admin duyệt
                  </div>
                ) : (
                  <ActionButton
                    fullWidth
                    onClick={() => void handleRequestEarlyAccess()}
                    disabled={!isAuthenticated || requestingWaitlist}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {requestingWaitlist
                        ? 'Đang gửi yêu cầu...'
                        : 'Đăng ký nhận vé dùng thử Pro miễn phí'}
                    </span>
                  </ActionButton>
                )
              ) : null}
            </article>
          );
        })}
      </section>

      <BottomNav isAuthenticated={isAuthenticated} />
    </div>
  );
}
