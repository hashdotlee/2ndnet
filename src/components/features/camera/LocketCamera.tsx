'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, Ruler, Send, X } from 'lucide-react';
import { UI_CONFIG } from '@/config/ui.config';
import { useCameraCapture } from '@/hooks/useCameraCapture';
import { ActionButton } from '@/components/ui';

interface LocketCameraProps {
  /** Called with ALL shots of one item once the user presses Send. */
  onAnalyze: (files: File[]) => void;
  disabled?: boolean;
}

export function LocketCamera({ onAnalyze, disabled = false }: LocketCameraProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showScaleTip, setShowScaleTip] = useState(false);
  const [flashActive, setFlashActive] = useState(false);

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

  const trayFull = photos.length >= UI_CONFIG.camera.maxPhotosPerProduct;

  async function handleShutterPress() {
    if (!cameraReady || disabled || trayFull) return;
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 95);
    await captureFrame();
  }

  function handleSend() {
    if (photos.length === 0 || compressing || disabled) return;
    const batch = photos.map((p) => p.file);
    // Free the tray at once so the next item can be shot immediately.
    clearPhotos();
    onAnalyze(batch);
  }

  return (
    <div className="flex h-full flex-col justify-between gap-2 overflow-hidden">
      <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
        />

        {flashActive && (
          <div className="pointer-events-none absolute inset-0 z-20 bg-white/60" />
        )}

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
          onClick={() => setShowScaleTip((v) => !v)}
          aria-label="Mẹo đo kích thước bằng vật chuẩn"
          className={`absolute top-3 left-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold backdrop-blur-sm transition-colors ${
            showScaleTip
              ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
              : 'bg-[var(--bg-overlay)] text-[var(--text-primary)]'
          }`}
        >
          <Ruler className="h-4 w-4" />
          Đo kích thước
        </button>

        {showScaleTip && (
          <div className="absolute top-14 right-3 left-3 z-10 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-black/85 p-2.5 text-[12px] text-white/90 backdrop-blur-md">
            <p className="font-semibold text-[var(--accent-primary)]">
              Đặt 1 vật chuẩn sát cạnh tranh / đồ trang trí khi chụp:
            </p>
            <p className="mt-0.5 text-white/80">
              • Tờ giấy A4 &nbsp;• Thẻ cứng (ATM/thẻ xe) &nbsp;• Bút bi &nbsp;• Viên pin AA/AAA &nbsp;• Gang tay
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
              <div
                key={photo.id}
                className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)]"
              >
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

      <div className="grid shrink-0 grid-cols-3 items-center gap-2 pt-0.5 pb-1">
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
          disabled={compressing || trayFull || disabled}
          aria-label="Tải ảnh từ thư viện"
          className="flex h-14 w-14 items-center justify-center justify-self-start rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-white active:scale-95 disabled:opacity-40"
        >
          <ImagePlus className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => void handleShutterPress()}
          disabled={!cameraReady || compressing || trayFull || disabled}
          aria-label="Chụp ảnh"
          className="flex h-[72px] w-[72px] items-center justify-center justify-self-center rounded-full border-4 border-[var(--text-primary)] p-1 active:scale-90 disabled:opacity-40"
        >
          <span className="h-full w-full rounded-full bg-[var(--text-primary)]" />
        </button>

        <ActionButton
          onClick={handleSend}
          disabled={photos.length === 0 || compressing || disabled}
          className="justify-self-end rounded-full px-3 text-[clamp(12px,3.2vw,14px)]"
        >
          <Send className="h-4 w-4" />
          {photos.length > 0 ? `Gửi (${photos.length})` : 'Gửi'}
        </ActionButton>
      </div>
    </div>
  );
}
