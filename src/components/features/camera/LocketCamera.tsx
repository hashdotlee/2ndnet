'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, Send, X } from 'lucide-react';
import { UI_CONFIG } from '@/config/ui.config';
import { useCameraCapture } from '@/hooks/useCameraCapture';
import { ActionButton } from '@/components/ui';

interface LocketCameraProps {
  onEnqueued?: (productId: string) => void;
  disabled?: boolean;
}

export function LocketCamera({ onEnqueued, disabled = false }: LocketCameraProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    videoRef,
    cameraReady,
    cameraError,
    photos,
    compressing,
    captureFrame,
    appendFiles,
    removePhoto,
    clearPhotos,
    toggleFacing,
  } = useCameraCapture();

  async function handleEnqueue() {
    if (photos.length === 0 || submitting || disabled) return;
    setSubmitError(null);
    setSubmitting(true);

    const formData = new FormData();
    photos.forEach((p) => formData.append('images', p.file));

    try {
      const res = await fetch('/api/products/enqueue', { method: 'POST', body: formData });
      const raw = await res.text();
      let payload: { ok?: boolean; productId?: string; message?: string } | null = null;
      if (raw) {
        try {
          payload = JSON.parse(raw) as { ok?: boolean; productId?: string; message?: string };
        } catch {
          payload = null;
        }
      }
      if (!res.ok || !payload?.ok || !payload.productId) {
        throw new Error(
          payload?.message ?? `Không thể đẩy vào hàng đợi (HTTP ${res.status}).`
        );
      }
      clearPhotos();
      onEnqueued?.(payload.productId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-full flex-col justify-between gap-2 overflow-hidden">
      <div className="relative min-h-0 flex-1 w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
        />

        {!cameraReady && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
            <Camera className="h-10 w-10 text-[var(--text-muted)]" />
            <p className="text-[var(--text-sm)] text-[var(--text-secondary)]">
              {cameraError ?? 'Đang mở camera...'}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={toggleFacing}
          aria-label="Đổi camera"
          className="absolute top-3 right-3 flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-overlay)] text-[var(--text-primary)] backdrop-blur-sm"
        >
          <RefreshCw className="h-5 w-5" />
        </button>

        {photos.length > 0 && (
          <div className="absolute right-3 bottom-3 left-3 flex gap-2 overflow-x-auto rounded-[var(--radius-md)] bg-[var(--bg-overlay)] p-2 backdrop-blur-sm">
            {photos.map((photo) => (
              <div key={photo.id} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.previewUrl} alt="Ảnh đã chụp" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(photo.id)}
                  aria-label="Xóa ảnh"
                  className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {submitError && (
        <p className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[var(--text-sm)] text-[var(--status-sold)]">
          {submitError}
        </p>
      )}

      <div className="flex shrink-0 items-center justify-between gap-3 pt-0.5 pb-1">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) void appendFiles(list);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={compressing || photos.length >= UI_CONFIG.camera.maxPhotosPerProduct}
          aria-label="Chọn hàng loạt ảnh từ thư viện"
          className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] active:scale-95 disabled:opacity-40"
        >
          <ImagePlus className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => void captureFrame()}
          disabled={!cameraReady || compressing || photos.length >= UI_CONFIG.camera.maxPhotosPerProduct}
          aria-label="Chụp ảnh"
          className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-[var(--text-primary)] p-1 active:scale-95 disabled:opacity-40"
        >
          <span className="h-full w-full rounded-full bg-[var(--text-primary)]" />
        </button>

        <ActionButton
          onClick={() => void handleEnqueue()}
          disabled={photos.length === 0 || submitting || compressing || disabled}
          className="min-w-[116px] rounded-full"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Đang gửi' : `Gửi (${photos.length})`}
        </ActionButton>
      </div>
    </div>
  );
}
