'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, LogIn, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import type { PlanId } from '@/config/plans.config';
import { ActionButton } from '@/components/ui';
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

interface PresignResponse {
  ok: boolean;
  mode?: 'r2' | 'server';
  uploads?: Array<{ id: string; path: string; uploadUrl: string; publicUrl: string }>;
  thumb?: { path: string; uploadUrl: string; publicUrl: string } | null;
  message?: string;
}

export function CameraWorkspace({ userId }: CameraWorkspaceProps) {
  const { strategyConfig } = usePostingStrategySetting();
  const [saveAsDraft, setSaveAsDraft] = useState(false);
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
   * Direct-to-R2 Presigned PUT upload -> lightweight JSON /api/products/enqueue (<1KB).
   * Falls back seamlessly to FormData if R2 is not configured locally.
   */
  function enqueueShot(files: File[]) {
    if (files.length === 0) return;
    setErrorMessage(null);
    setInflightCount((c) => c + 1);
    const isDraftSnapshot = saveAsDraft;
    const captionTone =
      strategyConfig.captionStyle === 'concise' || strategyConfig.captionStyle === 'storytelling'
        ? strategyConfig.captionStyle
        : 'standard';

    void (async () => {
      try {
        const province = captureProvince ?? (await detectCurrentProvince());
        const productId = crypto.randomUUID();

        const firstFile = files[0];
        let thumbFile: File | null = null;
        if (firstFile) {
          try {
            thumbFile = await createThumbnailWebP(firstFile);
          } catch {
            thumbFile = null;
          }
        }

        let directUploaded = false;

        // 1. Try Direct-to-R2 Presigned PUT upload first (fast, bypasses 4.5MB serverless limit)
        try {
          const presignRes = await fetch('/api/media/presign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productId,
              count: files.length,
              includeThumb: Boolean(thumbFile),
            }),
          });
          const presignJson = (await presignRes.json()) as PresignResponse;

          if (presignRes.ok && presignJson.ok && presignJson.mode === 'r2' && presignJson.uploads) {
            await Promise.all([
              ...presignJson.uploads.map(async (slot, idx) => {
                const file = files[idx];
                if (!file) return;
                const putRes = await fetch(slot.uploadUrl, {
                  method: 'PUT',
                  body: file,
                });
                if (!putRes.ok) {
                  throw new Error(`R2 PUT HTTP ${putRes.status}`);
                }
              }),
              ...(thumbFile && presignJson.thumb
                ? [
                    fetch(presignJson.thumb.uploadUrl, {
                      method: 'PUT',
                      body: thumbFile,
                    }).catch(() => undefined),
                  ]
                : []),
            ]);

            const imagesPayload = presignJson.uploads.map((slot, idx) => ({
              id: slot.id,
              path: slot.path,
              url: slot.publicUrl,
              ...(idx === 0 && presignJson.thumb ? { thumb_url: presignJson.thumb.publicUrl } : {}),
            }));

            const enqueueRes = await fetch('/api/products/enqueue', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                productId,
                isDraft: isDraftSnapshot,
                captionTone,
                captureProvince: province ?? undefined,
                images: imagesPayload,
              }),
            });
            const enqueueJson = (await enqueueRes.json()) as { ok?: boolean; message?: string };
            if (!enqueueRes.ok || !enqueueJson.ok) {
              throw new Error(
                enqueueJson.message ?? `Không đẩy được vào hàng đợi (HTTP ${enqueueRes.status}).`
              );
            }
            directUploaded = true;
          }
        } catch {
          // Graceful fallback to same-origin FormData upload (e.g. when R2 CORS isn't configured yet)
          directUploaded = false;
        }

        if (!directUploaded) {
          const fd = new FormData();
          fd.append('isDraft', String(isDraftSnapshot));
          fd.append('captionTone', captionTone);
          if (province) fd.append('captureProvince', province);
          files.forEach((f) => fd.append('images', f));

          const res = await fetch('/api/products/enqueue', { method: 'POST', body: fd });
          const raw = await res.text();
          const json = raw ? (JSON.parse(raw) as { ok?: boolean; message?: string }) : null;
          if (!res.ok || !json?.ok) {
            throw new Error(json?.message ?? `Không đẩy được vào hàng đợi (HTTP ${res.status}).`);
          }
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
    <div className="flex h-full flex-col gap-2 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Quay lại kệ hàng"
            className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] active:scale-95"
          >
            <X className="h-5 w-5" />
          </Link>
          <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        </div>

        <button
          type="button"
          onClick={() => setSaveAsDraft((v) => !v)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors ${
            saveAsDraft
              ? 'border-white/20 bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              : 'border-white/15 bg-white text-black'
          }`}
        >
          {saveAsDraft ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{saveAsDraft ? 'Lưu nháp' : 'Lên kệ ngay'}</span>
        </button>
      </header>

      {(inflightCount > 0 || queuedCount > 0 || errorMessage) && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px]">
          {errorMessage ? (
            <span className="flex min-w-0 items-center gap-1.5 text-[var(--status-sold)]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{errorMessage}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              {inflightCount > 0 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-available)]" />
              )}
              {inflightCount > 0
                ? `Đang tải lên ${inflightCount} món...`
                : 'Đã gửi vào hàng đợi AI (<3 giây)'}
            </span>
          )}
          <Link href="/" className="shrink-0 font-semibold text-white underline-offset-2 hover:underline">
            {queuedCount > 0 ? `Xem ${queuedCount} món` : 'Kệ hàng'}
          </Link>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        <LocketCamera onAnalyze={enqueueShot} disabled={!userId} />
      </div>

      {!userId && (
        <Link href="/login" className="w-full shrink-0">
          <ActionButton variant="primary" fullWidth>
            <LogIn className="h-5 w-5" />
            Đăng nhập để đăng bán
          </ActionButton>
        </Link>
      )}
    </div>
  );
}
