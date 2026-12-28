'use client';

import { memo, useState } from 'react';
import { SlideshowEngine, type SlideshowImage } from './SlideshowEngine';
import { StatusPill } from './StatusPill';

type CardImage = SlideshowImage & { thumb_url?: string };

interface ProductGridCardProps {
  id: string;
  title: string | null;
  fallbackTitle?: string;
  priceText: string;
  originalPriceText?: string | null;
  discountPercent?: number | null;
  conditionPercent: number | null;
  status: 'draft' | 'queued' | 'processing' | 'failed' | 'available' | 'reserved' | 'sold';
  images: CardImage[];
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
}

export const ProductGridCard = memo(function ProductGridCard({
  id,
  title,
  fallbackTitle = 'Sản phẩm 2nd',
  priceText,
  originalPriceText = null,
  discountPercent = null,
  conditionPercent,
  status,
  images,
  onSelect,
  onPrefetch,
}: ProductGridCardProps) {
  const [hovered, setHovered] = useState(false);

  const first = images[0];
  const idleImages: SlideshowImage[] =
    !hovered && first
      ? [{ ...first, url: first.thumb_url ?? first.url }]
      : images;

  return (
    <article
      onClick={() => onSelect(id)}
      onMouseEnter={() => {
        setHovered(true);
        onPrefetch?.(id);
      }}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={() => {
        setHovered(true);
        onPrefetch?.(id);
      }}
      onTouchEnd={() => setHovered(false)}
      className="relative aspect-[3/4] cursor-pointer overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-transform duration-150 active:scale-[0.98]"
    >
      <SlideshowEngine images={idleImages} mode="card" active={hovered} />

      <div className="pointer-events-none absolute top-2 left-2 z-10">
        <StatusPill status={status} />
      </div>

      {discountPercent && discountPercent > 0 && (
        <div className="pointer-events-none absolute top-2 right-2 z-10 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-md">
          -{discountPercent}%
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2.5 pt-10">
        <p className="truncate text-[var(--text-sm)] font-semibold text-white">
          {title ?? fallbackTitle}
        </p>
        <div className="mt-0.5 flex items-baseline justify-between gap-1">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-[var(--text-base)] font-bold text-white">
              {priceText}
            </span>
            {originalPriceText && (
              <span className="truncate text-[11px] text-white/50 line-through">
                {originalPriceText}
              </span>
            )}
          </div>
          {conditionPercent !== null && (
            <span className="shrink-0 text-[12px] font-medium text-white/75">
              {conditionPercent}%
            </span>
          )}
        </div>
      </div>
    </article>
  );
});
