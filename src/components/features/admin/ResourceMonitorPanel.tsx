'use client';

import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Layers,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type { AdminResourceTelemetry } from '@/services/admin-telemetry';

interface ResourceMonitorPanelProps {
  initialTelemetry: AdminResourceTelemetry;
}

export function ResourceMonitorPanel({ initialTelemetry }: ResourceMonitorPanelProps) {
  const [telemetry, setTelemetry] = useState<AdminResourceTelemetry>(initialTelemetry);
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/telemetry');
      const json = (await res.json()) as { ok?: boolean; telemetry?: AdminResourceTelemetry };
      if (res.ok && json.ok && json.telemetry) {
        setTelemetry(json.telemetry);
      }
    } finally {
      setRefreshing(false);
    }
  }

  const hasCritical = telemetry.anomalies.some((a) => a.level === 'critical');

  return (
    <section className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-[var(--accent-primary)]" />
          <div>
            <h2 className="text-[15px] font-bold text-white">
              Giám sát tài nguyên &amp; Cảnh báo bất thường
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Cập nhật lúc {new Date(telemetry.generatedAt).toLocaleTimeString('vi-VN')}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-white hover:border-[var(--accent-primary)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Đang quét...' : 'Quét lại'}
        </button>
      </div>

      {/* Anomaly Alerts Banner */}
      {telemetry.anomalies.length === 0 ? (
        <div className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-emerald-500/12 px-3 py-2.5 text-[12.5px] font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Hệ thống hoạt động ổn định — không phát hiện bất thường về AI, Queue, R2 hay Redis.
        </div>
      ) : (
        <div className="space-y-2">
          {telemetry.anomalies.map((a, idx) => (
            <div
              key={`${a.resource}-${idx}`}
              className={`flex items-start gap-2.5 rounded-[var(--radius-sm)] border px-3 py-2.5 text-[12.5px] ${
                a.level === 'critical'
                  ? 'border-red-500/40 bg-red-500/12 text-red-200'
                  : 'border-amber-500/40 bg-amber-500/12 text-amber-200'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">{a.title}</p>
                <p className="text-[11.5px] opacity-85">{a.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 5 Resource Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* 1. AI / Gemini */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Gemini AI (Hôm nay)
          </div>
          <p className="mt-1 text-[20px] font-bold text-white">
            {telemetry.ai.callsToday.toLocaleString('vi-VN')}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            7 ngày: {telemetry.ai.callsLast7d} · TB: {telemetry.ai.avgDaily7d}/ngày
          </p>
        </div>

        {/* 2. Background Queue */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            Hàng đợi (Inngest)
          </div>
          <p className="mt-1 text-[20px] font-bold text-white">
            {telemetry.queue.queued + telemetry.queue.processing}{' '}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">đang chạy</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Xong: {telemetry.queue.ready} · Lỗi:{' '}
            <span className={telemetry.queue.failed > 0 ? 'font-bold text-red-400' : ''}>
              {telemetry.queue.failed}
            </span>
            {telemetry.queue.stuckCount > 0 ? ` · Treo: ${telemetry.queue.stuckCount}` : ''}
          </p>
        </div>

        {/* 3. Storage (R2 / Supabase) */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <HardDrive className="h-3.5 w-3.5 text-amber-400" />
            {telemetry.storage.provider}
          </div>
          <p className="mt-1 text-[20px] font-bold text-white">
            ~{telemetry.storage.estimatedSizeMb} MB
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {telemetry.storage.totalImages} ảnh (R2: {telemetry.storage.r2ImagesCount} · SB:{' '}
            {telemetry.storage.supabaseImagesCount})
          </p>
        </div>

        {/* 4. Cache (Upstash Redis) */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <Zap className="h-3.5 w-3.5 text-purple-400" />
            {telemetry.cache.provider}
          </div>
          <p className="mt-1 text-[20px] font-bold text-white">
            {telemetry.cache.healthy ? `${telemetry.cache.latencyMs}ms` : 'Offline'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Trạng thái:{' '}
            <span className={telemetry.cache.healthy ? 'text-emerald-400' : 'text-red-400'}>
              {telemetry.cache.healthy ? 'Ổn định' : 'Mất kết nối'}
            </span>
          </p>
        </div>

        {/* 5. Database (Supabase) */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            Supabase DB
          </div>
          <p className="mt-1 text-[20px] font-bold text-white">
            {telemetry.database.totalProducts.toLocaleString('vi-VN')}{' '}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">SP</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {telemetry.database.totalUsers} user · +
            {telemetry.database.productsLast24h} SP (24h)
          </p>
        </div>
      </div>

      {/* Top AI Users Today */}
      {telemetry.ai.topUsersToday.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
            Top tài khoản gọi AI nhiều nhất hôm nay {hasCritical ? '⚠️' : ''}
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
            {telemetry.ai.topUsersToday.map((u) => (
              <div
                key={u.userId}
                className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px]"
              >
                <span className="truncate font-medium text-white">
                  @{u.username ?? u.userId.slice(0, 8)}
                </span>
                <span
                  className={`shrink-0 font-bold ${
                    u.count >= 40 ? 'text-amber-400' : 'text-[var(--accent-primary)]'
                  }`}
                >
                  {u.count} lượt
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
