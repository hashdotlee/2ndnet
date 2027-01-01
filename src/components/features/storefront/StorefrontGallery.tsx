'use client';

import { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Check, Layers, MessageCircle, Search, Send, Share2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { InfoTrigger, LegalComplianceInfo, PullToRefresh } from '@/components/ui';
import { ProductGridCard } from '@/components/ui/ProductGridCard';
import { ShopThemeBackdrop } from '@/components/ui/ShopThemeBackdrop';
import { formatVnd } from '@/lib/links';
import { groupProductsIntoBatches } from '@/lib/product-batches';
import type { AttributeDefinition } from '@/schemas/category.schema';
import type { PublicProduct, PublicSeller } from './ShortsReelsFeed';

const ShortsReelsFeed = dynamic(
  () => import('./ShortsReelsFeed').then((m) => m.ShortsReelsFeed),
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
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [reelsProductId, setReelsProductId] = useState<string | null>(initialItemId);
  const [copiedLink, setCopiedLink] = useState(false);

  async function handleCopyStorefrontLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/${seller.username}`);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  const handleSelectReels = useCallback((id: string) => {
    setReelsProductId(id);
  }, []);

  const availableCount = useMemo(
    () => products.filter((p) => p.sale_status === 'available').length,
    [products]
  );

  const categories = useMemo(() => {
    const slugs = new Set(
      products.map((p) => p.category_slug).filter((s): s is string => Boolean(s))
    );
    return Array.from(slugs);
  }, [products]);

  const batches = useMemo(() => {
    const scope = onlyAvailable
      ? products.filter((p) => p.sale_status === 'available')
      : products;
    return groupProductsIntoBatches(scope);
  }, [products, onlyAvailable]);

  const activeBatch = useMemo(
    () => (selectedBatch === 'all' ? null : batches.find((b) => b.id === selectedBatch) ?? null),
    [batches, selectedBatch]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((item) => {
      if (onlyAvailable && item.sale_status !== 'available') return false;
      if (selectedCategory !== 'all' && item.category_slug !== selectedCategory) return false;
      if (activeBatch && !activeBatch.itemIds.has(item.id)) return false;
      if (!q) return true;
      return (
        (item.title ?? '').toLowerCase().includes(q) ||
        (item.brand ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, query, selectedCategory, activeBatch, onlyAvailable]);

  const themeStyle =
    seller.is_pro && seller.accent_color
      ? ({ '--accent-primary': seller.accent_color } as React.CSSProperties)
      : undefined;

  return (
    <PullToRefresh>
      <div
        style={themeStyle}
        className="relative mx-auto flex min-h-[100dvh] w-full max-w-[1080px] flex-col text-[var(--text-primary)]"
      >
        {seller.is_pro && seller.banner_url && (
          <ShopThemeBackdrop
            initialAccentColor={seller.accent_color}
            initialBannerUrl={seller.banner_url}
            listenGlobalUpdates={false}
          />
        )}

        <div className="relative z-10 flex flex-1 flex-col">
          <header className="sticky top-0 z-20 space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 py-3.5 backdrop-blur-xl md:mt-3 md:rounded-2xl md:border md:px-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight text-white">
                  {seller.display_name}
                </h1>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                  {subtitle ?? `@${seller.username} · ${availableCount} món đang bán`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {seller.zalo_phone && (
                  <a
                    href={`https://zalo.me/${seller.zalo_phone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn Zalo chủ shop"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black active:scale-95"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
                {seller.messenger_link && (
                  <a
                    href={
                      seller.messenger_link.startsWith('http')
                        ? seller.messenger_link
                        : `https://m.me/${seller.messenger_link.replace(/^@/, '')}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn Messenger chủ shop"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white active:scale-95"
                  >
                    <Send className="h-4 w-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyStorefrontLink()}
                  aria-label="Copy link gian hàng"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white active:scale-95"
                >
                  {copiedLink ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                </button>
                <InfoTrigger
                  title="Thông tin & Miễn trừ trách nhiệm"
                  ariaLabel="Xem thông tin pháp lý"
                  content={<LegalComplianceInfo />}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm món đồ trong shop..."
                  className="h-10 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-3 pl-9 text-[14px] text-white placeholder:text-[var(--text-muted)] focus:border-white/25 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`h-10 shrink-0 rounded-[12px] px-3 text-[12px] font-semibold transition-colors ${
                  onlyAvailable
                    ? 'bg-white text-black'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Còn hàng
              </button>
            </div>

            {categories.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${
                    selectedCategory === 'all'
                      ? 'bg-white text-black'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  Tất cả
                </button>
                {categories.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setSelectedCategory(slug)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${
                      selectedCategory === slug
                        ? 'bg-white text-black'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {categoryNames[slug] ?? slug}
                  </button>
                ))}
              </div>
            )}

            {batches.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="inline-flex shrink-0 items-center gap-1 pr-1 text-[11px] font-medium text-[var(--text-muted)]">
                  <Layers className="h-3.5 w-3.5" />
                  Lô hàng
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBatch('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                    !activeBatch
                      ? 'bg-white text-black'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Tất cả lô
                </button>
                {batches.map((batch) => {
                  const active = activeBatch?.id === batch.id;
                  return (
                    <button
                      key={batch.id}
                      type="button"
                      onClick={() => setSelectedBatch(batch.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-white text-black'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                      }`}
                    >
                      {batch.label} ({batch.count})
                    </button>
                  );
                })}
              </div>
            )}
          </header>

          <main className="flex-1 p-3">
            {filtered.length === 0 ? (
              <div className="flex min-h-[45dvh] items-center justify-center text-[14px] text-[var(--text-secondary)]">
                Không tìm thấy sản phẩm phù hợp
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 md:gap-3.5">
                {filtered.map((item) => {
                  const priceText = item.listed_price
                    ? formatVnd(item.listed_price)
                    : item.suggested_price_min
                      ? `~${formatVnd(item.suggested_price_min)}`
                      : 'Liên hệ';
                  return (
                    <ProductGridCard
                      key={item.id}
                      id={item.id}
                      title={item.title}
                      priceText={priceText}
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

          {/* Footer with MOIT legal links & optional viral badge (badge hidden for Shop Pro) */}
          <footer className="space-y-3 border-t border-[var(--border-subtle)] px-4 py-6 text-center">
            {!seller.is_pro && (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-white"
              >
                <span>Tạo gian hàng đồ 2nd miễn phí với</span>
                <strong className="font-bold text-white">{APP_CONFIG.name}</strong>
              </Link>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
              <Link href="/terms" className="hover:text-white">
                Điều khoản &amp; Quy chế
              </Link>
              <Link href="/privacy" className="hover:text-white">
                Bảo mật thông tin
              </Link>
              <Link href="/data-deletion" className="hover:text-white">
                Xóa dữ liệu
              </Link>
              <a href="mailto:hashdotlee@gmail.com" className="hover:text-white">
                Liên hệ: hashdotlee@gmail.com
              </a>
            </div>
          </footer>
        </div>

        {reelsProductId && (
          <ShortsReelsFeed
            seller={seller}
            products={filtered.length > 0 ? filtered : products}
            schemaLabels={schemaLabels}
            initialProductId={reelsProductId}
            onClose={() => setReelsProductId(null)}
          />
        )}
      </div>
    </PullToRefresh>
  );
}
