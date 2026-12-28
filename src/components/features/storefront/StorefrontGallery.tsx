'use client';

import { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { BookImage, Check, Link2, Search, Share2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import {
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
} from '@/components/ui';
import { ProductGridCard } from '@/components/ui/ProductGridCard';
import { ShopThemeBackdrop } from '@/components/ui/ShopThemeBackdrop';
import { isPromoActive } from '@/lib/break-even-discount';
import { formatVnd } from '@/lib/links';
import type { AttributeDefinition } from '@/schemas/category.schema';
import type { PublicProduct, PublicSeller } from './ShortsReelsFeed';

const ShortsReelsFeed = dynamic(
  () => import('./ShortsReelsFeed').then((m) => m.ShortsReelsFeed),
  { ssr: false }
);

const PromoCatalogModal = dynamic(
  () =>
    import('@/components/features/share/PromoCatalogModal').then(
      (m) => m.PromoCatalogModal
    ),
  { ssr: false }
);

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
  const [reelsProductId, setReelsProductId] = useState<string | null>(initialItemId);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);

  async function handleCopyStorefrontLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/${seller.username}`);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  const handleSelectReels = useCallback((id: string) => {
    setReelsProductId(id);
  }, []);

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
        <ShopThemeBackdrop
          initialAccentColor={seller.accent_color}
          initialBannerUrl={seller.banner_url}
          listenGlobalUpdates={false}
        />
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

      <header className="sticky top-0 z-20 space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-3 backdrop-blur-md md:mt-3 md:rounded-2xl md:border md:px-5 md:py-4">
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
            <div className="relative">
              <button
                type="button"
                onClick={() => setShareMenuOpen((v) => !v)}
                aria-label="Chia sẻ gian hàng"
                className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-white active:scale-95"
              >
                {copiedLink ? (
                  <Check className="h-4 w-4 text-[var(--accent-primary)]" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
              </button>
              {shareMenuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Đóng menu chia sẻ"
                    onClick={() => setShareMenuOpen(false)}
                    className="fixed inset-0 z-30"
                  />
                  <div className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-[14px] border border-white/15 bg-[var(--bg-surface)]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setShareMenuOpen(false);
                        void handleCopyStorefrontLink();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <Link2 className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                      <span>Chia sẻ link gian hàng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShareMenuOpen(false);
                        setCatalogOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <BookImage className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                      <span>Tải ảnh Catalog quảng cáo</span>
                    </button>
                  </div>
                </>
              )}
            </div>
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 md:gap-4">
            {filtered.map((item) => {
              const promoActive = isPromoActive(item.attributes);
              const discountPct =
                promoActive && typeof item.attributes?.promo_discount_percent === 'number'
                  ? item.attributes.promo_discount_percent
                  : null;
              const origPrice =
                promoActive && typeof item.attributes?.promo_original_price === 'number'
                  ? item.attributes.promo_original_price
                  : null;
              return (
                <ProductGridCard
                  key={item.id}
                  id={item.id}
                  title={item.title}
                  priceText={formatVnd(item.listed_price)}
                  originalPriceText={
                    origPrice && origPrice > (item.listed_price ?? 0)
                      ? formatVnd(origPrice)
                      : null
                  }
                  discountPercent={discountPct}
                  conditionPercent={item.condition_percent}
                  status={item.sale_status}
                  images={item.images}
                  onSelect={handleSelectReels}
                />
              );
            })}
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
      <PromoCatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        shopName={seller.display_name || `@${seller.username}`}
        shopUrl={`${APP_CONFIG.domain}/${seller.username}`}
        items={filtered.filter((p) => p.sale_status !== 'sold')}
        contactNote={seller.zalo_phone ? `Zalo: ${seller.zalo_phone}` : undefined}
      />
    </div>
    </PullToRefresh>
  );
}
