'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Check, ExternalLink, Layers, Plus, Scale, Search, Share2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import type { PlanId } from '@/config/plans.config';
import {
  AppLogo,
  BottomNav,
  PullToRefresh,
  StatusPill,
  type SlideshowImage,
} from '@/components/ui';
import { ProductGridCard } from '@/components/ui/ProductGridCard';
import {
  evictCachedProductDetail,
  prefetchProductDetail,
} from '@/lib/client-product-cache';
import { groupProductsIntoBatches } from '@/lib/product-batches';
import { useQueueRealtime } from '@/hooks/useQueueRealtime';
import { QueueNotificationToast } from '@/components/features/camera/QueueNotificationToast';
import { BatchPriceBalancerModal } from './BatchPriceBalancerModal';

const DynamicProductEditor = dynamic(
  () =>
    import('@/components/features/inventory/DynamicProductEditor').then(
      (m) => m.DynamicProductEditor
    ),
  { ssr: false }
);

export interface HomeProductCard {
  id: string;
  title: string | null;
  category_slug?: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  condition_percent: number | null;
  queue_status: 'queued' | 'processing' | 'ready' | 'failed';
  sale_status: 'draft' | 'available' | 'reserved' | 'sold';
  images: SlideshowImage[];
  attributes?: Record<string, string | number | string[]> | null;
  created_at?: string | null;
}

interface SellerHomeFeedProps {
  userId: string | null;
  isAdmin?: boolean;
  planId?: PlanId;
  username: string | null;
  displayName: string | null;
  products: HomeProductCard[];
  initialEditId?: string | null;
}

type StatusFilter = 'all' | 'available' | 'reserved' | 'sold' | 'draft';

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'available', label: 'Đang bán' },
  { id: 'reserved', label: 'Giữ hàng' },
  { id: 'sold', label: 'Đã bán' },
  { id: 'draft', label: 'Nháp' },
];

function resolveCardStatus(
  item: HomeProductCard
): 'draft' | 'available' | 'reserved' | 'sold' | 'queued' | 'processing' | 'failed' {
  if (item.queue_status !== 'ready') return item.queue_status;
  return item.sale_status;
}

function formatCardPrice(item: HomeProductCard): string {
  if (item.queue_status === 'queued' || item.queue_status === 'processing') {
    return 'Đang phân tích...';
  }
  if (item.listed_price && item.listed_price > 0) {
    return `${item.listed_price.toLocaleString('vi-VN')}đ`;
  }
  if (item.suggested_price_min && item.suggested_price_min > 0) {
    return `~${item.suggested_price_min.toLocaleString('vi-VN')}đ`;
  }
  return 'Chờ nhập giá';
}

export function SellerHomeFeed({
  userId,
  planId = 'free',
  username,
  displayName,
  products: initialProducts,
  initialEditId = null,
}: SellerHomeFeedProps) {
  const [products, setProducts] = useState<HomeProductCard[]>(initialProducts);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [balancerOpen, setBalancerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialEditId);
  const [copiedShop, setCopiedShop] = useState(false);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const { pendingCount, latestReady, dismissReady } = useQueueRealtime(userId, username);

  // Live transition when AI finishes analyzing a queued product
  useEffect(() => {
    if (!latestReady) return;
    let cancelled = false;
    evictCachedProductDetail(latestReady.productId);
    void fetch(`/api/products/${latestReady.productId}`)
      .then((r) => r.json())
      .then((json: { ok?: boolean; product?: HomeProductCard }) => {
        if (!cancelled && json.ok && json.product) {
          const incoming = json.product;
          setProducts((prev) => {
            const exists = prev.some((p) => p.id === incoming.id);
            if (exists) {
              return prev.map((p) => (p.id === incoming.id ? { ...p, ...incoming } : p));
            }
            return [incoming, ...prev];
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [latestReady]);

  const handleSelectCard = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const batches = useMemo(() => {
    const scope =
      statusFilter === 'all'
        ? products
        : products.filter((item) => item.sale_status === statusFilter);
    return groupProductsIntoBatches(scope);
  }, [products, statusFilter]);

  const activeBatch = useMemo(
    () => (selectedBatch === 'all' ? null : batches.find((b) => b.id === selectedBatch) ?? null),
    [batches, selectedBatch]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((item) => {
      if (statusFilter !== 'all' && item.sale_status !== statusFilter) return false;
      if (activeBatch && !activeBatch.itemIds.has(item.id)) return false;
      if (!q) return true;
      return (
        (item.title ?? '').toLowerCase().includes(q) ||
        (item.category_slug ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, query, statusFilter, activeBatch]);

  async function handleShareShop() {
    if (!username) return;
    await navigator.clipboard.writeText(`${window.location.origin}/${username}`);
    setCopiedShop(true);
    window.setTimeout(() => setCopiedShop(false), 1800);
  }

  return (
    <PullToRefresh>
      <div className="flex min-h-[100dvh] flex-col pb-24">
        <QueueNotificationToast notification={latestReady} onDismiss={dismissReady} />

        <header className="sticky top-0 z-20 space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <AppLogo size="sm" showText={false} />
              <div className="min-w-0">
                <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight text-white">
                  {displayName ?? APP_CONFIG.name}
                </h1>
                {username && (
                  <p className="truncate text-[12px] text-[var(--text-secondary)]">
                    @{username} · {products.filter((p) => p.sale_status === 'available').length} đang bán
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {pendingCount > 0 && <StatusPill status="processing" />}
              {username && (
                <>
                  <Link
                    href={`/${username}`}
                    aria-label="Xem gian hàng công khai"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white active:scale-95"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleShareShop()}
                    aria-label="Copy link gian hàng"
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-bold text-black active:scale-95"
                  >
                    {copiedShop ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Đã copy</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Link shop</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          {products.length > 0 && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm nhanh món đồ trên kệ..."
                  className="h-10 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-3 pl-9 text-[14px] text-white placeholder:text-[var(--text-muted)] focus:border-white/25 focus:outline-none"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {STATUS_FILTERS.map((f) => {
                  const active = statusFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-white text-black'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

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
                  <button
                    type="button"
                    onClick={() => setBalancerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 active:scale-95"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>Cân bằng giá</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        <section className="flex-1 p-3">
          {products.length === 0 ? (
            <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-6 text-center">
              <Link
                href="/capture"
                aria-label="Đăng món đồ đầu tiên"
                className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-lg active:scale-95"
              >
                <Plus className="h-7 w-7 stroke-[2.5]" />
              </Link>
              <div className="space-y-1">
                <p className="text-[16px] font-bold text-white">Kệ hàng đang trống</p>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Bấm Đăng bán để chụp ảnh — AI tự viết bài &amp; tạo link trong 3 giây.
                </p>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex min-h-[40dvh] items-center justify-center text-[14px] text-[var(--text-secondary)]">
              Không tìm thấy món đồ phù hợp
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 md:gap-3.5">
              {filteredProducts.map((item) => (
                <ProductGridCard
                  key={item.id}
                  id={item.id}
                  title={item.title}
                  fallbackTitle="Đang phân tích..."
                  priceText={formatCardPrice(item)}
                  conditionPercent={item.condition_percent}
                  status={resolveCardStatus(item)}
                  images={item.images}
                  onSelect={handleSelectCard}
                  onPrefetch={prefetchProductDetail}
                />
              ))}
            </div>
          )}
        </section>

        <DynamicProductEditor
          productId={selectedId}
          planId={planId}
          username={username}
          shopName={displayName}
          onClose={() => setSelectedId(null)}
          onSaved={(updated) => {
            setProducts((prev) =>
              prev.map((p) =>
                p.id === updated.id
                  ? {
                      ...p,
                      title: updated.title,
                      listed_price: updated.listed_price,
                      condition_percent: updated.condition_percent,
                      sale_status: updated.sale_status,
                      attributes: updated.attributes,
                    }
                  : p
              )
            );
          }}
          onDeleted={(deletedId) => {
            setProducts((prev) => prev.filter((p) => p.id !== deletedId));
          }}
        />

        <BatchPriceBalancerModal
          open={balancerOpen}
          batches={batches}
          initialBatchId={activeBatch?.id ?? null}
          products={products}
          onClose={() => setBalancerOpen(false)}
          onApplied={(updates) => {
            const priceMap = new Map(updates.map((u) => [u.id, u.listed_price]));
            setProducts((prev) =>
              prev.map((p) =>
                priceMap.has(p.id) ? { ...p, listed_price: priceMap.get(p.id) ?? p.listed_price } : p
              )
            );
          }}
        />

        <BottomNav isAuthenticated={Boolean(userId)} />
      </div>
    </PullToRefresh>
  );
}
