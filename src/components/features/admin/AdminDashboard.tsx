'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, ShieldCheck } from 'lucide-react';
import { ActionButton } from '@/components/ui';
import { formatVnd } from '@/lib/links';
import type { AdminResourceTelemetry } from '@/services/admin-telemetry';
import { ResourceMonitorPanel } from './ResourceMonitorPanel';

export interface AdminSubscriber {
  id: string;
  username: string;
  display_name: string;
  plan_id: string;
  plan_expires_at: string | null;
}

export interface AdminCoupon {
  code: string;
  plan_id: string;
  duration_days: number;
  discount_percent: number;
  used_count: number;
  max_uses: number;
}

interface AdminDashboardProps {
  totalRevenueVnd: number;
  subscribers: AdminSubscriber[];
  coupons: AdminCoupon[];
  telemetry: AdminResourceTelemetry;
}

export function AdminDashboard({
  totalRevenueVnd,
  subscribers,
  coupons: initialCoupons,
  telemetry,
}: AdminDashboardProps) {
  const [coupons, setCoupons] = useState<AdminCoupon[]>(initialCoupons);
  const [code, setCode] = useState('');
  const [planId, setPlanId] = useState<'personal' | 'pro'>('pro');
  const [days, setDays] = useState(30);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const paidCount = subscribers.filter((s) => s.plan_id !== 'free').length;

  async function handleCreateCoupon() {
    if (!code.trim() || creating) return;
    setCreating(true);
    setErr(null);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          plan_id: planId,
          duration_days: days,
          discount_percent: 100,
          max_uses: 100,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        coupon?: AdminCoupon;
        message?: string;
      };
      if (!res.ok || !json.ok || !json.coupon) {
        throw new Error(json.message ?? 'Tạo Coupon thất bại.');
      }
      setCoupons((prev) => [json.coupon!, ...prev]);
      setCode('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi kết nối.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto min-h-[100dvh] max-w-[1100px] space-y-4 p-4 pb-10">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Quay lại"
            className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="flex items-center gap-1.5 text-[var(--text-lg)] font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
            Admin · 2handnet
          </h1>
        </div>
      </header>

      <section className="grid grid-cols-3 gap-2">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[12px] text-[var(--text-secondary)]">Doanh thu gói</p>
          <p className="mt-1 text-[18px] font-bold text-[var(--accent-primary)]">
            {formatVnd(totalRevenueVnd)}
          </p>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[12px] text-[var(--text-secondary)]">Subscribers</p>
          <p className="mt-1 text-[18px] font-bold text-white">{paidCount}</p>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[12px] text-[var(--text-secondary)]">Tổng User</p>
          <p className="mt-1 text-[18px] font-bold text-white">{subscribers.length}</p>
        </div>
      </section>

      <ResourceMonitorPanel initialTelemetry={telemetry} />

      <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-[15px] font-semibold text-white">Tạo Coupon dùng thử</h2>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="MÃ COUPON"
            className="min-h-[42px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] uppercase text-white"
          />
          <select
            value={planId}
            onChange={(e) => setPlanId(e.target.value as 'personal' | 'pro')}
            className="min-h-[42px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[14px] text-white"
          >
            <option value="pro">Shop Pro</option>
            <option value="personal">Cá nhân</option>
          </select>
          <input
            type="number"
            min={1}
            value={days}
            onChange={(e) => setDays(Number(e.target.value) || 30)}
            className="min-h-[42px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-white"
          />
        </div>
        {err && <p className="text-[12px] text-[var(--status-sold)]">{err}</p>}
        <ActionButton fullWidth onClick={() => void handleCreateCoupon()} disabled={creating}>
          <Plus className="h-4 w-4" />
          {creating ? 'Đang tạo...' : 'Tạo Coupon 100% Free'}
        </ActionButton>

        <div className="space-y-1.5 pt-1">
          {coupons.map((c) => (
            <div
              key={c.code}
              className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[13px]"
            >
              <span className="font-mono font-bold text-[var(--accent-primary)]">{c.code}</span>
              <span className="text-[var(--text-secondary)]">
                {c.plan_id.toUpperCase()} · {c.duration_days} ngày · {c.used_count}/{c.max_uses} lượt
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-[15px] font-semibold text-white">Danh sách Subscribers</h2>
        <div className="space-y-1.5">
          {subscribers.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[13px]"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{s.display_name}</p>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">@{s.username}</p>
              </div>
              <div className="shrink-0 text-right">
                <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[12px] font-semibold uppercase text-[var(--accent-primary)]">
                  {s.plan_id}
                </span>
                {s.plan_expires_at && (
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Hết: {new Date(s.plan_expires_at).toLocaleDateString('vi-VN')}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
