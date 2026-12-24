'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Printer, Share2, Check } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import type { PlanId } from '@/config/plans.config';
import { openPrintableBatchTags } from '@/lib/print-tag';
import {
  BottomNav,
  InfoTrigger,
  LegalComplianceInfo,
  PullToRefresh,
  SlideshowEngine,
  StatusPill,
  type SlideshowImage,
} from '@/components/ui';
import { useQueueRealtime } from '@/hooks/useQueueRealtime';
import { QueueNotificationToast } from '@/components/features/camera/QueueNotificationToast';
import { DynamicProductEditor } from '@/components/features/inventory/DynamicProductEditor';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';

export interface HomeProductCard {
  id: string;
  title: string | null;
  listed_price: number | null;
  condition_percent: number | null;
  queue_status: 'queued' | 'processing' | 'ready' | 'failed';
  sale_status: 'available' | 'reserved' | 'sold';
  images: SlideshowImage[];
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

function formatVnd(amount: number | null): string {
  if (!amount) return 'Đang định giá';
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function SellerHomeFeed({
  userId,
  isAdmin = false,
  planId = 'free',
  username,
  displayName,
  products: initialProducts,
  initialEditId = null,
}: SellerHomeFeedProps) {
  const [products, setProducts] = useState<HomeProductCard[]>(initialProducts);
  const [selectedId, setSelectedId] = useState<string | null>(initialEditId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copiedShop, setCopiedShop] = useState(false);
  const { pendingCount, latestReady, dismissReady } = useQueueRealtime(userId, username);

  async function handleShareShop() {
    if (!username) return;
    await navigator.clipboard.writeText(`${window.location.origin}/${username}`);
    setCopiedShop(true);
    window.setTimeout(() => setCopiedShop(false), 1800);
  }

  function handleBatchPrint() {
    const available = products.filter(
      (p) => p.queue_status === 'ready' && p.sale_status === 'available'
    );
    if (available.length === 0) return;
    openPrintableBatchTags(
      available.map((p) => ({
        id: p.id,
        title: p.title,
        listed_price: p.listed_price,
        condition_percent: p.condition_percent,
        shopName: displayName ?? (username ? `@${username}` : APP_CONFIG.name),
      }))
    );
  }

  return (
    <PullToRefresh>
    <div className="flex min-h-[100dvh] flex-col pb-20">
      <QueueNotificationToast notification={latestReady} onDismiss={dismissReady} />

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4 py-3 backdrop-blur-md">
        <div className="min-w-0">
          <h1 className="truncate text-[var(--text-lg)] font-bold tracking-tight">
            {displayName ?? APP_CONFIG.name}
          </h1>
          {products.some((p) => p.queue_status === 'ready' && p.sale_status === 'available') && (
            <button
              type="button"
              onClick={handleBatchPrint}
              aria-label="In hàng loạt phiếu tem cho các sản phẩm đang bán"
              className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-white active:scale-95"
            >
              <Printer className="h-4 w-4" />
            </button>
          )}
          {username && (
            <p className="truncate text-[var(--text-xs)] text-[var(--text-secondary)]">
              @{username}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1">
          {pendingCount > 0 && <StatusPill status="processing" />}
          {products.some((p) => p.queue_status === 'ready' && p.sale_status === 'available') && (
            <button
              type="button"
              onClick={handleBatchPrint}
              aria-label="In hàng loạt phiếu tem cho các sản phẩm đang bán"
              className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-white active:scale-95"
            >
              <Printer className="h-4 w-4" />
            </button>
          )}
          {username && (
            <button
              type="button"
              onClick={() => void handleShareShop()}
              aria-label="Chia sẻ link gian hàng"
              className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] active:scale-95"
            >
              {copiedShop ? <Check className="h-4 w-4 text-[var(--accent-primary)]" /> : <Share2 className="h-4 w-4" />}
            </button>
          )}
          <SettingsMenuButton
            isAuthenticated={Boolean(userId)}
            isAdmin={isAdmin}
            planId={planId}
            username={username}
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
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {products.map((item) => (
              <article
                key={item.id}
                onClick={() => setSelectedId(item.id)}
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
                  <StatusPill
                    status={item.queue_status === 'ready' ? item.sale_status : item.queue_status}
                  />
                </div>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2.5 pt-8">
                  <p className="truncate text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
                    {item.title ?? 'Đang phân tích...'}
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

      <BottomNav isAuthenticated={Boolean(userId)} />
    </div>
    </PullToRefresh>
  );
}
