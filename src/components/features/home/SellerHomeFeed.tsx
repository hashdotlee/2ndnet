'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, BookImage, Folder, Link2, Plus, Printer, Share2, Check } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import type { PlanId } from '@/config/plans.config';
import { isPromoActive } from '@/lib/break-even-discount';
import { openPrintableBatchTags } from '@/lib/print-tag';
import {
  ActionButton,
  BottomDrawer,
  BottomNav,
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
  StatusPill,
  type SlideshowImage,
} from '@/components/ui';
import { ProductGridCard } from '@/components/ui/ProductGridCard';
import {
  evictCachedProductDetail,
  prefetchProductDetail,
} from '@/lib/client-product-cache';
import { useQueueRealtime } from '@/hooks/useQueueRealtime';
import { QueueNotificationToast } from '@/components/features/camera/QueueNotificationToast';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';

const DynamicProductEditor = dynamic(
  () =>
    import('@/components/features/inventory/DynamicProductEditor').then(
      (m) => m.DynamicProductEditor
    ),
  { ssr: false }
);

const PromoCatalogModal = dynamic(
  () =>
    import('@/components/features/share/PromoCatalogModal').then(
      (m) => m.PromoCatalogModal
    ),
  { ssr: false }
);

export interface HomeProductCard {
  id: string;
  title: string | null;
  category_slug?: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  condition_percent: number | null;
  queue_status: 'queued' | 'processing' | 'ready' | 'failed';
  sale_status: 'available' | 'reserved' | 'sold';
  inventory_status?: string | null;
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
  initialViewMode?: 'list' | 'folder';
}

function formatVnd(amount: number | null): string {
  if (!amount) return 'Chờ định giá';
  return `${amount.toLocaleString('vi-VN')}đ`;
}

function resolveCardStatus(
  item: HomeProductCard
): 'in_vault' | 'available' | 'reserved' | 'sold' | 'queued' | 'processing' | 'failed' {
  if (item.queue_status !== 'ready') return item.queue_status;
  const inv = item.inventory_status ?? item.attributes?.inventory_status;
  if (inv === 'in_vault') return 'in_vault';
  return item.sale_status;
}

function formatCardPrice(item: HomeProductCard): string {
  if (item.queue_status === 'queued' || item.queue_status === 'processing') {
    return 'Đang xử lý...';
  }
  if (item.listed_price && item.listed_price > 0) {
    return `${item.listed_price.toLocaleString('vi-VN')}đ`;
  }
  if (item.suggested_price_min && item.suggested_price_min > 0) {
    return `TK: ${item.suggested_price_min.toLocaleString('vi-VN')}đ`;
  }
  return 'Chờ định giá';
}

export function SellerHomeFeed({
  userId,
  isAdmin = false,
  planId = 'free',
  username,
  displayName,
  products: initialProducts,
  initialEditId = null,
  initialViewMode = 'list',
}: SellerHomeFeedProps) {
  const [products, setProducts] = useState<HomeProductCard[]>(initialProducts);
  const [viewMode, setViewMode] = useState<'list' | 'folder'>(initialViewMode);
  const [folderBy, setFolderBy] = useState<'zone' | 'category' | 'lot'>('zone');
  const [activeFolderKey, setActiveFolderKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialEditId);

  // Sync local list whenever server props refresh (e.g. PullToRefresh / router.refresh / navigating back from /capture)
  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  useEffect(() => {
    function handleToggleView() {
      setViewMode((prev) => (prev === 'list' ? 'folder' : 'list'));
      setActiveFolderKey(null);
    }
    window.addEventListener('2handnet-toggle-home-view', handleToggleView);
    return () => {
      window.removeEventListener('2handnet-toggle-home-view', handleToggleView);
    };
  }, []);

  const folders = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; items: HomeProductCard[]; totalValue: number }
    >();
    for (const item of products) {
      const zone =
        typeof item.attributes?.zone_code === 'string' && item.attributes.zone_code
          ? item.attributes.zone_code
          : null;
      const explicitLot =
        typeof item.attributes?.lot_code === 'string' && item.attributes.lot_code
          ? item.attributes.lot_code
          : typeof item.attributes?.batch_code === 'string' && item.attributes.batch_code
            ? item.attributes.batch_code
            : null;

      let key: string;
      let label: string;
      if (folderBy === 'zone') {
        key = zone ?? 'unassigned';
        label = zone ? `Khu ${zone}` : 'Chưa gán khu';
      } else if (folderBy === 'category') {
        key = item.category_slug ?? 'other';
        label = item.category_slug ?? 'Đồ khác';
      } else {
        if (explicitLot) {
          key = `lot:${explicitLot}`;
          label = `Lô ${explicitLot}`;
        } else if (item.created_at) {
          const d = new Date(item.created_at);
          if (Number.isFinite(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            key = `date:${yyyy}-${mm}-${dd}`;
            label = `Lô ${dd}/${mm}/${yyyy}`;
          } else {
            key = 'lot:unknown';
            label = 'Lô chưa phân ngày';
          }
        } else {
          key = 'lot:unknown';
          label = 'Lô chưa phân ngày';
        }
      }

      const existing = map.get(key) ?? { key, label, items: [], totalValue: 0 };
      existing.items.push(item);
      existing.totalValue += item.listed_price ?? 0;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) =>
      folderBy === 'lot' ? b.key.localeCompare(a.key) : b.items.length - a.items.length
    );
  }, [products, folderBy]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.key === activeFolderKey) ?? null,
    [folders, activeFolderKey]
  );

  const visibleProducts =
    viewMode === 'folder' && activeFolder ? activeFolder.items : products;
  const [copiedShop, setCopiedShop] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const handleSelectCard = useCallback((id: string) => {
    setSelectedId(id);
  }, []);
  const [printDrawerOpen, setPrintDrawerOpen] = useState(false);
  const [selectedPrintIds, setSelectedPrintIds] = useState<string[]>([]);
  const { pendingCount, latestReady, dismissReady } = useQueueRealtime(userId, username);

  // Live transition from "Đang xử lý" -> "Mới nhập · Private" when queue worker finishes!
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

  const printableProducts = products.filter((p) => p.queue_status === 'ready');

  function openPrintPicker() {
    setSelectedPrintIds(
      printableProducts.filter((p) => p.sale_status === 'available').map((p) => p.id)
    );
    setPrintDrawerOpen(true);
  }

  function togglePrintId(id: string) {
    setSelectedPrintIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleConfirmBatchPrint() {
    const chosen = printableProducts.filter((p) => selectedPrintIds.includes(p.id));
    if (chosen.length === 0) return;
    setPrintDrawerOpen(false);
    openPrintableBatchTags(
      chosen.map((p) => ({
        id: p.id,
        title: p.title,
        listed_price: p.listed_price,
        condition_percent: p.condition_percent,
        shopName: displayName ?? (username ? `@${username}` : APP_CONFIG.name),
      }))
    );
  }

  async function handleShareShop() {
    if (!username) return;
    await navigator.clipboard.writeText(`${window.location.origin}/${username}`);
    setCopiedShop(true);
    window.setTimeout(() => setCopiedShop(false), 1800);
  }

  return (
    <PullToRefresh>
    <div className="flex min-h-[100dvh] flex-col pb-20">
      <QueueNotificationToast notification={latestReady} onDismiss={dismissReady} />

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3 backdrop-blur-md md:mt-3 md:rounded-2xl md:border md:px-6 md:py-3.5">
        <div className="min-w-0">
          <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight">
            {displayName ?? APP_CONFIG.name}
          </h1>
          {username && (
            <p className="truncate text-[var(--text-xs)] text-[var(--text-secondary)]">
              @{username}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1">
          {pendingCount > 0 && <StatusPill status="processing" />}
          {username && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShareMenuOpen((v) => !v)}
                aria-label="Chia sẻ gian hàng"
                className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] active:scale-95"
              >
                {copiedShop ? (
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
                        void handleShareShop();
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
          )}
          <SettingsMenuButton
            isAuthenticated={Boolean(userId)}
            isAdmin={isAdmin}
            planId={planId}
            username={username}
            onBatchPrint={printableProducts.length > 0 ? openPrintPicker : undefined}
          />
          <InfoTrigger
            title="Thông tin & Pháp lý"
            content={
              <div className="text-[14px] leading-relaxed">
                <p>
                  Bấm nút <strong className="text-white">+</strong> ở thanh dưới cùng để chụp hoặc
                  chọn ảnh sản phẩm mới.
                </p>
                <LegalComplianceInfo />
              </div>
            }
          />
        </div>
      </header>

      <section className="flex-1 p-2">
        {products.length === 0 ? (
          <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-6 text-center">
            <Link
              href="/capture"
              aria-label="Đăng món đồ đầu tiên"
              className="flex h-16 w-16 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--bg-surface)] text-[var(--accent-primary)] border border-[var(--border-subtle)] active:scale-95"
            >
              <Plus className="h-8 w-8" />
            </Link>
            <p className="text-[var(--text-base)] font-medium text-[var(--text-secondary)]">
              Chưa có món đồ nào trên kệ
            </p>
          </div>
        ) : viewMode === 'folder' && !activeFolder ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="inline-flex rounded-full bg-[var(--bg-elevated)] p-0.5 text-[12px] font-semibold">
                <button
                  type="button"
                  onClick={() => setFolderBy('zone')}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    folderBy === 'zone'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Theo Khu vực
                </button>
                <button
                  type="button"
                  onClick={() => setFolderBy('category')}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    folderBy === 'category'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Theo Loại đồ
                </button>
                <button
                  type="button"
                  onClick={() => setFolderBy('lot')}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    folderBy === 'lot'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Theo Lô hàng
                </button>
              </div>
              <span className="text-[12px] text-[var(--text-secondary)]">
                {folders.length} thư mục
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 md:gap-4">
              {folders.map((folder) => {
                const thumbs = folder.items
                  .map((i) => i.images?.[0]?.url)
                  .filter((u): u is string => Boolean(u))
                  .slice(0, 4);
                return (
                  <button
                    key={folder.key}
                    type="button"
                    onClick={() => setActiveFolderKey(folder.key)}
                    className="flex flex-col overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left active:scale-[0.98]"
                  >
                    <div className="relative grid h-28 w-full grid-cols-2 grid-rows-2 gap-0.5 bg-[var(--bg-elevated)]">
                      {[0, 1, 2, 3].map((slot) =>
                        thumbs[slot] ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            key={slot}
                            src={thumbs[slot]}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div key={slot} className="bg-white/[0.03]" />
                        )
                      )}
                      <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                        {folder.items.length} món
                      </span>
                    </div>
                    <div className="p-2.5">
                      <p className="flex items-center gap-1.5 truncate text-[13.5px] font-bold text-white">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                        <span className="truncate">{folder.label}</span>
                      </p>
                      <p className="mt-0.5 text-[11.5px] font-semibold text-[var(--accent-primary)]">
                        {formatVnd(folder.totalValue)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {viewMode === 'folder' && activeFolder && (
              <button
                type="button"
                onClick={() => setActiveFolderKey(null)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Tất cả thư mục · {activeFolder.label} ({activeFolder.items.length})
              </button>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 md:gap-4">
              {visibleProducts.map((item) => {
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
                    fallbackTitle="Đang xử lý..."
                    priceText={formatCardPrice(item)}
                    originalPriceText={
                      origPrice && origPrice > (item.listed_price ?? 0)
                        ? `${origPrice.toLocaleString('vi-VN')}đ`
                        : null
                    }
                    discountPercent={discountPct}
                    conditionPercent={item.condition_percent}
                    status={resolveCardStatus(item)}
                    images={item.images}
                    onSelect={handleSelectCard}
                    onPrefetch={prefetchProductDetail}
                  />
                );
              })}
            </div>
          </div>
        )}
      </section>

      <DynamicProductEditor
        productId={selectedId}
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
                    sale_status: updated.sale_status,
                    inventory_status: updated.inventory_status,
                    attributes: updated.attributes,
                    condition_percent: updated.condition_percent,
                  }
                : p
            )
          );
        }}
        onDeleted={(deletedId) => {
          setProducts((prev) => prev.filter((p) => p.id !== deletedId));
        }}
      />

      <BottomDrawer
        open={printDrawerOpen}
        onClose={() => setPrintDrawerOpen(false)}
        title="Chọn sản phẩm cần in"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[var(--text-secondary)]">
              Đã chọn <strong className="text-white">{selectedPrintIds.length}</strong> /{' '}
              {printableProducts.length} món
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedPrintIds(
                  selectedPrintIds.length === printableProducts.length
                    ? []
                    : printableProducts.map((p) => p.id)
                )
              }
              className="font-semibold text-[var(--accent-primary)]"
            >
              {selectedPrintIds.length === printableProducts.length ? 'Bỏ chọn hết' : 'Chọn tất cả'}
            </button>
          </div>

          <div className="max-h-[48dvh] space-y-1.5 overflow-y-auto pr-1">
            {printableProducts.map((item) => {
              const checked = selectedPrintIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => togglePrintId(item.id)}
                  className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] border p-2 text-left transition-colors ${
                    checked
                      ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border ${
                      checked
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-white/30'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  {item.images[0] && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.images[0].url}
                      alt={item.title ?? ''}
                      className="h-10 w-10 shrink-0 rounded-[6px] object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-white">
                      {item.title ?? 'Sản phẩm 2nd'}
                    </p>
                    <p className="text-[12px] text-[var(--accent-primary)]">
                      {formatVnd(item.listed_price)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <ActionButton
            fullWidth
            onClick={handleConfirmBatchPrint}
            disabled={selectedPrintIds.length === 0}
          >
            <Printer className="h-4 w-4" />
            In {selectedPrintIds.length} phiếu tem
          </ActionButton>
        </div>
      </BottomDrawer>

      <PromoCatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        shopName={displayName ?? (username ? `@${username}` : APP_CONFIG.name)}
        shopUrl={username ? `${APP_CONFIG.domain}/${username}` : APP_CONFIG.domain}
        items={products.filter((p) => p.queue_status === 'ready' && p.sale_status !== 'sold')}
      />

      <BottomNav isAuthenticated={Boolean(userId)} />
    </div>
    </PullToRefresh>
  );
}
