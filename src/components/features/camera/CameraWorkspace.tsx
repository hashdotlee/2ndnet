'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, LogIn, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { PLANS, type PlanId } from '@/config/plans.config';
import { ActionButton } from '@/components/ui';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';
import { useWebSearchSetting } from '@/hooks/useWebSearchSetting';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import { createThumbnailWebP } from '@/lib/image-compressor';
import { detectCurrentProvince, getSavedProvince } from '@/lib/location';
import { LocketCamera } from './LocketCamera';

interface CameraWorkspaceProps {
  userId: string | null;
  isAdmin?: boolean;
  planId?: PlanId;
  username: string | null;
  supabaseConfigured: boolean;
}

export function CameraWorkspace({ userId, isAdmin = false, planId = 'free' }: CameraWorkspaceProps) {
  const canWebSearch = PLANS[planId].webSearchAi;
  const { webSearchEnabled } = useWebSearchSetting();
  const { strategyConfig } = usePostingStrategySetting();
  const [captureMode, setCaptureMode] = useState<'single' | 'group'>('single');
  const [captureProvince, setCaptureProvince] = useState<string | null>(null);
  const [inflightCount, setInflightCount] = useState(0);
  const [queuedCount, setQueuedCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = getSavedProvince();
    if (cached) setCaptureProvince(cached);
    void detectCurrentProvince().then((prov) => {
      if (!cancelled && prov) setCaptureProvince(prov);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Fire-and-forget: the shot is handed to the background pipeline
   * (R2 upload + VLM analysis run server-side in the queue) while the camera
   * stays ready for the next item immediately.
   */
  function enqueueShot(files: File[]) {
    if (files.length === 0) return;
    setErrorMessage(null);
    setInflightCount((c) => c + 1);

    void (async () => {
      try {
        const province = captureProvince ?? (await detectCurrentProvince());
        const fd = new FormData();
        fd.append('webSearch', String(canWebSearch && webSearchEnabled));
        fd.append('mode', captureMode);
        fd.append('pricingScenario', strategyConfig.pricingScenario);
        fd.append('captionStyle', strategyConfig.captionStyle);
        if (province) fd.append('captureProvince', province);
        files.forEach((f) => fd.append('images', f));

        const firstFile = files[0];
        if (firstFile) {
          try {
            fd.append('thumbnail', await createThumbnailWebP(firstFile));
          } catch {
            // thumbnail is optional
          }
        }

        const res = await fetch('/api/products/enqueue', { method: 'POST', body: fd });
        const raw = await res.text();
        const json = raw ? (JSON.parse(raw) as { ok?: boolean; message?: string }) : null;
        if (!res.ok || !json?.ok) {
          throw new Error(json?.message ?? `Không đẩy được vào hàng đợi (HTTP ${res.status}).`);
        }
        setQueuedCount((c) => c + 1);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Lỗi kết nối khi đẩy hàng đợi.');
      } finally {
        setInflightCount((c) => Math.max(0, c - 1));
      }
    })();
  }

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Quay lại trang chính"
            className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </Link>
          <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full bg-[var(--bg-elevated)] p-0.5 text-[11px] font-semibold">
            {(['single', 'group'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCaptureMode(mode)}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  captureMode === mode
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {mode === 'single' ? '1 món' : 'Nhóm'}
              </button>
            ))}
          </div>
          <SettingsMenuButton isAuthenticated={Boolean(userId)} isAdmin={isAdmin} planId={planId} />
        </div>
      </header>

      {/* Live queue status strip */}
      {(inflightCount > 0 || queuedCount > 0 || errorMessage) && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px]">
          {errorMessage ? (
            <span className="flex min-w-0 items-center gap-1.5 text-[var(--status-sold)]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{errorMessage}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              {inflightCount > 0 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              {inflightCount > 0 ? `Đang gửi ${inflightCount} món...` : 'Đã gửi vào hàng đợi xử lý'}
            </span>
          )}
          <Link href="/" className="shrink-0 font-semibold text-[var(--accent-primary)]">
            {queuedCount > 0 ? `Xem ${queuedCount} món` : 'Xem kho'}
          </Link>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        <LocketCamera onAnalyze={enqueueShot} disabled={!userId} />
      </div>

      {!userId && (
        <Link href="/login" className="w-full shrink-0">
          <ActionButton variant="surface" fullWidth>
            <LogIn className="h-5 w-5" />
            Đăng nhập để nhập kho
          </ActionButton>
        </Link>
      )}
    </div>
  );
}
