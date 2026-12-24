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

  const { index, paused, setPaused, next, prev } = useImagePlayback({
    total: images.length,
    intervalMs,
    active,
    loop: mode === 'card',
    autoCompleteSingle: mode === 'reels',
    onComplete: mode === 'reels' ? onComplete : undefined,
  });

  const current = images[index] ?? images[0];
  const showProgressBar = mode === 'reels' || images.length > 1;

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

      {showProgressBar && (
        <div className="pointer-events-none absolute top-2 right-2 left-2 z-20 flex gap-1">
          {images.map((img, i) => (
            <div
              key={img.id}
              className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
            >
              {i < index ? (
                <div className="h-full w-full bg-white" />
              ) : i === index && active ? (
                <div
                  key={`${img.id}-${index}-${active}`}
                  className="h-full w-full origin-left bg-white"
                  style={{
                    animationName: 'reelProgressFill',
                    animationDuration: `${intervalMs}ms`,
                    animationTimingFunction: 'linear',
                    animationFillMode: 'forwards',
                    animationPlayState: paused ? 'paused' : 'running',
                  }}
                />
              ) : null}
            </div>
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
