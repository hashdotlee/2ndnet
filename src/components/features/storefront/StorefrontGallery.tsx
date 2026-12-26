'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import {
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
  SlideshowEngine,
  StatusPill,
} from '@/components/ui';
import { formatVnd } from '@/lib/links';
import type { AttributeDefinition } from '@/schemas/category.schema';
import {
  ShortsReelsFeed,
  type PublicProduct,
  type PublicSeller,
} from './ShortsReelsFeed';

interface StorefrontGalleryProps {
  seller: PublicSeller;
  products: PublicProduct[];
  categoryNames: Record<string, string>;
  schemaLabels: Record<string, AttributeDefinition[]>;
  initialItemId?: string | null;
  subtitle?: string;
}

export function StorefrontGallery({
  seller,
  products,
  categoryNames,
  schemaLabels,
  initialItemId = null,
  subtitle,
}: StorefrontGalleryProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [reelsProductId, setReelsProductId] = useState<string | null>(initialItemId);

  const categories = useMemo(() => {
    const slugs = new Set(
      products.map((p) => p.category_slug).filter((s): s is string => Boolean(s))
    );
    return Array.from(slugs);
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((item) => {
      if (onlyAvailable && item.sale_status !== 'available') return false;
      if (selectedCategory !== 'all' && item.category_slug !== selectedCategory) return false;
      if (!q) return true;
      return (
        (item.title ?? '').toLowerCase().includes(q) ||
        (item.brand ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, query, selectedCategory, onlyAvailable]);

  const themeStyle = seller.accent_color
    ? ({ '--accent-primary': seller.accent_color } as React.CSSProperties)
    : undefined;

  return (
    <PullToRefresh>
    <div
      style={themeStyle}
      className="relative mx-auto min-h-[100dvh] w-full max-w-[1080px] text-[var(--text-primary)]"
    >
      {seller.banner_url && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={seller.banner_url}
            alt=""
            className="h-full w-full scale-105 object-cover opacity-20 blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0f0f12]/70 via-[#0f0f12]/80 to-[#0f0f12]/95" />
        </div>
      )}
      <div className="relative z-10">
      <Link
        href="/login"
        className="flex h-8 w-full items-center overflow-hidden bg-[var(--accent-primary)] text-[12px] font-semibold text-white"
      >
        <div
          className="flex w-max shrink-0 whitespace-nowrap"
          style={{ animation: 'marqueeScroll 22s linear infinite' }}
        >
          <span className="px-6">
            ✨ Mở gian hàng đồ 2nd miễn phí tại {APP_CONFIG.domain} · Đăng nhập nhận ngay 30 ngày
            gói Pro miễn phí →
          </span>
          <span className="px-6">
            ✨ Mở gian hàng đồ 2nd miễn phí tại {APP_CONFIG.domain} · Đăng nhập nhận ngay 30 ngày
            gói Pro miễn phí →
          </span>
        </div>
      </Link>

      <header className="sticky top-0 z-20 space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight">
              {seller.display_name}
            </h1>
            <p className="truncate text-[var(--text-xs)] text-[var(--text-secondary)]">
              {subtitle ?? `@${seller.username}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setOnlyAvailable((v) => !v)}
              className={`min-h-[36px] whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition-colors ${
                onlyAvailable
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-white'
              }`}
            >
              Còn hàng
            </button>
            <InfoTrigger
              title="Thông tin & Miễn trừ trách nhiệm"
              ariaLabel="Xem thông tin pháp lý và miễn trừ trách nhiệm"
              content={<LegalComplianceInfo />}
            />
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm món đồ..."
            className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-3 pl-9 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        {categories.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold ${
                selectedCategory === 'all'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-white'
              }`}
            >
              Tất cả
            </button>
            {categories.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => setSelectedCategory(slug)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold ${
                  selectedCategory === slug
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-elevated)] text-white'
                }`}
              >
                {categoryNames[slug] ?? slug}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="p-2">
        {filtered.length === 0 ? (
          <div className="flex min-h-[50dvh] items-center justify-center text-[var(--text-base)] text-[var(--text-secondary)]">
            Không tìm thấy sản phẩm phù hợp
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {filtered.map((item) => (
              <article
                key={item.id}
                onClick={() => setReelsProductId(item.id)}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onTouchStart={() => setHoveredId(item.id)}
                onTouchEnd={() => setHoveredId(null)}
                className="relative aspect-[3/4] cursor-pointer overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <SlideshowEngine
                  images={item.images}
                  mode="card"
                  active={hoveredId === item.id}
                />

                <div className="pointer-events-none absolute top-2 left-2 z-10">
                  <StatusPill status={item.sale_status} />
                </div>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2.5 pt-8">
                  <p className="truncate text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
                    {item.title ?? 'Sản phẩm 2nd'}
                  </p>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span className="text-[var(--text-base)] font-bold text-[var(--accent-primary)]">
                      {formatVnd(item.listed_price)}
                    </span>
                    {item.condition_percent !== null && (
                      <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">
                        {item.condition_percent}%
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      </div>

      {reelsProductId && filtered.length > 0 && (
        <ShortsReelsFeed
          seller={seller}
          products={filtered}
          schemaLabels={schemaLabels}
          initialProductId={reelsProductId}
          onClose={() => setReelsProductId(null)}
        />
      )}
    </div>
    </PullToRefresh>
  );
}
