'use client';

import { UI_CONFIG } from '@/config/ui.config';
import { useImagePlayback } from '@/hooks/useImagePlayback';

export interface SlideshowImage {
  id: string;
  url: string;
  alt?: string;
}

interface SlideshowEngineProps {
  images: SlideshowImage[];
  mode: 'card' | 'reels';
  active: boolean;
  onComplete?: () => void;
  className?: string;
}

export function SlideshowEngine({
  images,
  mode,
  active,
  onComplete,
  className = '',
}: SlideshowEngineProps) {
  const intervalMs =
    mode === 'card'
      ? UI_CONFIG.gallery.hoverCycleIntervalMs
      : UI_CONFIG.shorts.slideDurationMs;

  const { index, setPaused, next, prev } = useImagePlayback({
    total: images.length,
    intervalMs,
    active,
    loop: mode === 'card',
    onComplete: mode === 'reels' ? onComplete : undefined,
  });

  const current = images[index] ?? images[0];

  if (!current) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-[var(--bg-surface)] text-[var(--text-sm)] text-[var(--text-muted)] ${className}`}
      >
        Chưa có ảnh
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[var(--bg-canvas)] select-none ${className}`}
      onPointerDown={mode === 'reels' ? () => setPaused(true) : undefined}
      onPointerUp={mode === 'reels' ? () => setPaused(false) : undefined}
      onPointerLeave={mode === 'reels' ? () => setPaused(false) : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.url}
        alt={current.alt ?? 'Ảnh sản phẩm'}
        className="h-full w-full object-cover transition-opacity duration-300"
      />

      {images.length > 1 && (
        <div className="pointer-events-none absolute top-2 right-2 left-2 z-10 flex gap-1">
          {images.map((img, i) => (
            <span
              key={img.id}
              className="h-1 flex-1 rounded-full transition-colors duration-200"
              style={{
                backgroundColor:
                  i <= index ? 'var(--text-primary)' : 'rgba(255, 255, 255, 0.28)',
              }}
            />
          ))}
        </div>
      )}

      {mode === 'reels' && images.length > 1 && (
        <div className="absolute inset-0 z-10 flex">
          <button
            type="button"
            aria-label="Ảnh trước"
            onClick={prev}
            className="h-full w-1/3 bg-transparent"
          />
          <div className="h-full w-1/3" />
          <button
            type="button"
            aria-label="Ảnh tiếp theo"
            onClick={next}
            className="h-full w-1/3 bg-transparent"
          />
        </div>
      )}
    </div>
  );
}
