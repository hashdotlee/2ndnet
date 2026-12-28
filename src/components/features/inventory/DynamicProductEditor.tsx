'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ActionButton, BottomDrawer } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { PLANS, type PlanId } from '@/config/plans.config';
import { compressImageToWebP } from '@/lib/image-compressor';
import { buildSharePayload, formatVnd } from '@/lib/links';
import { downloadAllWatermarkedImages } from '@/lib/auto-card';
import { getProductProvince, getSavedProvince } from '@/lib/location';
import { extractPublicVietnameseSpecs } from '@/lib/public-specs';
import {
  evictCachedProductDetail,
  fetchAndCacheProductDetail,
  getCachedProductDetail,
  isProductCacheStale,
  setCachedProductDetail,
} from '@/lib/client-product-cache';
import { PriceTrendMiniChart } from '@/components/features/camera/PriceTrendMiniChart';
import { useIncludeLinkSetting } from '@/hooks/useIncludeLinkSetting';
import { useWatermarkSetting } from '@/hooks/useWatermarkSetting';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import type { AttributeDefinition, RecommendedShot } from '@/schemas/category.schema';
import type { ProductImage, SaleStatus } from '@/schemas/product.schema';
import { DynamicAttributeFields } from './DynamicAttributeFields';

interface EditableProduct {
  id: string;
  title: string | null;
  brand?: string | null;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  queue_status?: 'queued' | 'processing' | 'ready' | 'failed';
  sale_status: SaleStatus;
  sold_price: number | null;
  ai_caption: string | null;
  images: ProductImage[];
  attributes: Record<string, string | number | string[]>;
  missing_shots: RecommendedShot[];
}

interface DynamicProductEditorProps {
  productId: string | null;
  planId?: PlanId;
  username: string | null;
  shopName?: string | null;
  onClose: () => void;
  onSaved: (updated: EditableProduct) => void;
  onDeleted: (deletedId: string) => void;
}

const STATUS_OPTIONS: Array<{ id: SaleStatus; label: string }> = [
  { id: 'available', label: 'Đang bán' },
  { id: 'reserved', label: 'Giữ hàng' },
  { id: 'sold', label: 'Đã bán' },
  { id: 'draft', label: 'Nháp' },
];

/**
 * 1-Screen Optimistic Quick Sheet for Sellers:
 * - Instant Copy Post & Link + Download images
 * - 0ms Optimistic status switch (available / reserved / sold / draft)
 * - Fast inline Title, Price (+ Pro Deep Price Check), Caption
 * - Collapsible "Chi tiết thêm" for brand, condition, dynamic specs & missing shots
 */
export function DynamicProductEditor({
  productId,
  planId = 'free',
  username,
  shopName,
  onClose,
  onSaved,
  onDeleted,
}: DynamicProductEditorProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [activeShotId, setActiveShotId] = useState<string | null>(null);
  const [product, setProduct] = useState<EditableProduct | null>(null);
  const [definitions, setDefinitions] = useState<AttributeDefinition[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [appending, setAppending] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const { includeLinkOnCopy } = useIncludeLinkSetting();
  const { watermarkConfig } = useWatermarkSetting();
  const { strategyConfig } = usePostingStrategySetting();

  useEffect(() => {
    setConfirmDelete(false);
    setShowMore(false);
    setSaveError(null);
    if (!productId) {
      setProduct(null);
      return;
    }

    const cached = getCachedProductDetail<EditableProduct>(productId);
    if (cached) {
      setProduct(cached.product);
      setDefinitions(cached.definitions);
      if (!isProductCacheStale(cached)) return;
    } else {
      setProduct(null);
    }

    let cancelled = false;
    void fetchAndCacheProductDetail<EditableProduct>(productId).then((fresh) => {
      if (!cancelled && fresh) {
        setProduct(fresh.product);
        setDefinitions(fresh.definitions);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  /**
   * 0ms Optimistic Status Switch: immediately updates local UI & parent grid,
   * then syncs to server in background.
   */
  async function handleQuickStatus(nextStatus: SaleStatus) {
    if (!product || product.sale_status === nextStatus) return;
    const prevProduct = product;
    const optimistic: EditableProduct = {
      ...product,
      sale_status: nextStatus,
      sold_price:
        nextStatus === 'sold' ? (product.sold_price ?? product.listed_price) : null,
    };
    setProduct(optimistic);
    setCachedProductDetail(product.id, optimistic, definitions);
    onSaved(optimistic);

    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sale_status: nextStatus,
          sold_price: optimistic.sold_price,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; product?: EditableProduct; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không thể đổi trạng thái.');
      }
      if (json.product) {
        setCachedProductDetail(product.id, json.product, definitions);
      }
    } catch (err) {
      setProduct(prevProduct);
      onSaved(prevProduct);
      setSaveError(err instanceof Error ? err.message : 'Lỗi đổi trạng thái.');
    }
  }

  async function handleSave() {
    if (!product) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: product.title ?? undefined,
          brand: product.brand ?? undefined,
          listed_price: product.listed_price,
          sale_status: product.sale_status,
          sold_price:
            product.sale_status === 'sold'
              ? (product.sold_price ?? product.listed_price)
              : null,
          condition_percent: product.condition_percent ?? undefined,
          condition_notes: product.condition_notes ?? undefined,
          ai_caption: product.ai_caption ?? undefined,
          attributes: product.attributes,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        product?: EditableProduct;
        message?: string;
      };
      if (json.ok && json.product) {
        setCachedProductDetail(product.id, json.product, definitions);
        onSaved(json.product);
        onClose();
      } else {
        setSaveError(json.message ?? 'Không thể lưu thay đổi.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPost() {
    if (!product) return;
    const province = getProductProvince(product.attributes) ?? getSavedProvince();
    const text = buildSharePayload(product, window.location.origin, username, {
      includeLink: includeLinkOnCopy,
      province,
      strategy: strategyConfig,
    });
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function handleDownloadImages() {
    if (!product || product.images.length === 0 || downloading) return;
    setDownloading(true);
    try {
      const province = getProductProvince(product.attributes) ?? getSavedProvince();
      const specs = extractPublicVietnameseSpecs(product.attributes, definitions);
      await downloadAllWatermarkedImages(product.images, {
        title: product.title ?? 'Sản phẩm 2nd',
        listedPrice: product.listed_price,
        conditionPercent: product.condition_percent,
        shopName: shopName ?? (username ? `@${username}` : APP_CONFIG.name),
        watermarkLink: username ? `${APP_CONFIG.domain}/${username}` : APP_CONFIG.domain,
        locationProvince: province,
        publicSpecs: specs,
        watermark: watermarkConfig,
      });
    } finally {
      setDownloading(false);
    }
  }

  async function handleDelete() {
    if (!product || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { ok?: boolean };
      if (json.ok) {
        evictCachedProductDetail(product.id);
        onDeleted(product.id);
        onClose();
      }
    } finally {
      setDeleting(false);
    }
  }

  async function handleRetryAnalysis() {
    if (!product || retrying) return;
    setRetrying(true);
    try {
      await fetch(`/api/products/${product.id}/retry`, { method: 'POST' });
      evictCachedProductDetail(product.id);
      onClose();
    } finally {
      setRetrying(false);
    }
  }

  async function handleAppendShot(file: File) {
    if (!product) return;
    setAppending(true);
    try {
      const compressed = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('images', compressed);
      if (activeShotId) fd.append('shotId', activeShotId);
      await fetch(`/api/products/${product.id}/append-photos`, { method: 'POST', body: fd });
      evictCachedProductDetail(product.id);
      onClose();
    } finally {
      setAppending(false);
      setActiveShotId(null);
    }
  }

  return (
    <BottomDrawer
      open={Boolean(productId)}
      onClose={onClose}
      title={product?.title ?? 'Đang tải...'}
    >
      {!product ? (
        <div className="space-y-3 py-6">
          <div className="h-11 animate-pulse rounded-[12px] bg-[var(--bg-elevated)]" />
          <div className="h-11 animate-pulse rounded-[12px] bg-[var(--bg-elevated)]" />
          <div className="h-24 animate-pulse rounded-[12px] bg-[var(--bg-elevated)]" />
        </div>
      ) : (
        <div className="max-h-[78dvh] space-y-3.5 overflow-y-auto pr-1">
          {product.queue_status === 'failed' && (
            <div className="flex items-center justify-between gap-2 rounded-[12px] border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[13px] text-red-200">
              <span className="truncate">{product.condition_notes || 'Phân tích AI thất bại.'}</span>
              <button
                type="button"
                onClick={() => void handleRetryAnalysis()}
                disabled={retrying}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-black"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                Thử lại
              </button>
            </div>
          )}

          {/* 1. Primary Seller Actions: Copy Post + Download Images */}
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <ActionButton fullWidth onClick={() => void handleCopyPost()}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Đã copy bài & link!' : 'Copy bài & Link'}</span>
            </ActionButton>
            <button
              type="button"
              onClick={() => void handleDownloadImages()}
              disabled={downloading || product.images.length === 0}
              aria-label="Tải bộ ảnh"
              className="inline-flex h-12 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-[13px] font-semibold text-white active:scale-95 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{downloading ? '...' : 'Ảnh'}</span>
            </button>
          </div>

          {/* 2. 0ms Optimistic Status Segmented Control */}
          <div className="grid grid-cols-4 gap-1 rounded-[12px] bg-[var(--bg-elevated)] p-1">
            {STATUS_OPTIONS.map((opt) => {
              const active = product.sale_status === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleQuickStatus(opt.id)}
                  className={`min-h-[36px] rounded-[9px] text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* 3. Fast Inline Fields: Title, Price, Caption */}
          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                Tên sản phẩm
              </label>
              <input
                type="text"
                value={product.title ?? ''}
                onChange={(e) => setProduct({ ...product, title: e.target.value })}
                className="h-11 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[15px] font-medium text-white focus:border-white/30 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Giá bán (VNĐ)
                </label>
                {product.suggested_price_min && product.suggested_price_min > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setProduct({ ...product, listed_price: product.suggested_price_min ?? null })
                    }
                    className="text-[11px] font-semibold text-emerald-400 hover:underline"
                  >
                    AI gợi ý: {formatVnd(product.suggested_price_min)}
                    {product.suggested_price_max && product.suggested_price_max > product.suggested_price_min
                      ? ` – ${formatVnd(product.suggested_price_max)}`
                      : ''}
                  </button>
                ) : null}
              </div>
              <input
                type="number"
                inputMode="numeric"
                value={product.listed_price ?? ''}
                onChange={(e) =>
                  setProduct({
                    ...product,
                    listed_price: e.target.value ? Number(e.target.value) : null,
                  })
                }
                placeholder="VD: 350000"
                className="h-11 w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[16px] font-bold text-white focus:border-white/30 focus:outline-none"
              />
            </div>

            {/* On-demand Phase 2 Deep Market Price Check (Pro) */}
            {product.title && (
              <PriceTrendMiniChart
                title={product.title}
                brand={product.brand ?? undefined}
                conditionPercent={product.condition_percent}
                currentPrice={product.listed_price}
                canUsePriceChart={PLANS[planId].webSearchPriceCheck}
                lazy
                onApplySuggestedPrice={(price) => setProduct({ ...product, listed_price: price })}
              />
            )}

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                Bài viết bán hàng
              </label>
              <textarea
                rows={3}
                value={product.ai_caption ?? ''}
                onChange={(e) => setProduct({ ...product, ai_caption: e.target.value })}
                className="w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[14px] leading-relaxed text-white focus:border-white/30 focus:outline-none"
              />
            </div>
          </div>

          {/* 4. Collapsible Extra Details */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-white"
            >
              <span>Chi tiết thêm (Độ mới, Thông số, Chụp bù)</span>
              {showMore ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showMore && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] p-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                      Thương hiệu
                    </label>
                    <input
                      type="text"
                      value={product.brand ?? ''}
                      onChange={(e) => setProduct({ ...product, brand: e.target.value })}
                      className="h-10 w-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                      Độ mới (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={product.condition_percent ?? ''}
                      onChange={(e) =>
                        setProduct({
                          ...product,
                          condition_percent: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="h-10 w-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                    Ghi chú tình trạng
                  </label>
                  <input
                    type="text"
                    value={product.condition_notes ?? ''}
                    onChange={(e) => setProduct({ ...product, condition_notes: e.target.value })}
                    className="h-10 w-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-white"
                  />
                </div>

                {definitions.length > 0 && (
                  <DynamicAttributeFields
                    definitions={definitions}
                    values={product.attributes}
                    onChange={(nextAttrs) => setProduct({ ...product, attributes: nextAttrs })}
                  />
                )}

                {product.missing_shots?.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                      Gợi ý chụp bù góc ảnh
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {product.missing_shots.map((shot) => (
                        <button
                          key={shot.id}
                          type="button"
                          disabled={appending}
                          onClick={() => {
                            setActiveShotId(shot.id);
                            fileRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-[12px] font-medium text-white"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>+ {shot.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAppendShot(f);
                    e.target.value = '';
                  }}
                />
              </div>
            )}
          </div>

          {saveError && (
            <p className="text-[13px] font-medium text-[var(--status-sold)]">{saveError}</p>
          )}

          {/* 5. Footer Save & Delete */}
          <div className="flex w-full items-center gap-2 pt-1">
            {confirmDelete ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                className="h-11 shrink-0 whitespace-nowrap rounded-[12px] bg-red-600 px-3.5 text-[13px] font-bold text-white active:scale-95 disabled:opacity-60"
              >
                {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Xóa sản phẩm"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-red-400 active:scale-95"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <ActionButton
              className="min-w-0 flex-1 whitespace-nowrap"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </ActionButton>
          </div>
        </div>
      )}
    </BottomDrawer>
  );
}
