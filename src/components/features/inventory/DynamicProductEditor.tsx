'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Download, Printer, Trash2 } from 'lucide-react';
import { ActionButton, BottomDrawer, InfoTrigger } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { compressImageToWebP } from '@/lib/image-compressor';
import { buildSharePayload } from '@/lib/links';
import { downloadAllWatermarkedImages } from '@/lib/auto-card';
import { getProductProvince, getSavedProvince } from '@/lib/location';
import { formatDimensionNumbers, getProductDimensions } from '@/lib/dimensions';
import { extractPublicVietnameseSpecs } from '@/lib/public-specs';
import {
  evictCachedProductDetail,
  fetchAndCacheProductDetail,
  getCachedProductDetail,
  isProductCacheStale,
  setCachedProductDetail,
} from '@/lib/client-product-cache';
import { GROUP_ITEMS_KEY, isGroupPost, parseGroupItems, serializeGroupItems } from '@/lib/group-items';
import { GroupItemsEditor } from '@/components/features/camera/GroupItemsEditor';
import { PriceTrendMiniChart } from '@/components/features/camera/PriceTrendMiniChart';
import { DimensionEditorFields } from './DimensionEditorFields';
import { openPrintablePriceTag } from '@/lib/print-tag';
import { useIncludeLinkSetting } from '@/hooks/useIncludeLinkSetting';
import { useWatermarkSetting } from '@/hooks/useWatermarkSetting';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import type { AttributeDefinition, RecommendedShot } from '@/schemas/category.schema';
import type { ProductImage } from '@/schemas/product.schema';
import { DynamicAttributeFields } from './DynamicAttributeFields';

interface EditableProduct {
  id: string;
  title: string | null;
  brand?: string | null;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  purchase_price?: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  quantity?: number;
  sale_status: 'available' | 'reserved' | 'sold';
  inventory_status?: 'in_vault' | 'listed' | 'reserved' | 'sold';
  sold_price: number | null;
  ai_caption: string | null;
  images: ProductImage[];
  attributes: Record<string, string | number | string[]>;
  missing_shots: RecommendedShot[];
}

interface DynamicProductEditorProps {
  productId: string | null;
  username: string | null;
  shopName?: string | null;
  onClose: () => void;
  onSaved: (updated: EditableProduct) => void;
  onDeleted: (deletedId: string) => void;
}

export function DynamicProductEditor({
  productId,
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
  const [appending, setAppending] = useState(false);
  const { includeLinkOnCopy } = useIncludeLinkSetting();
  const { watermarkConfig } = useWatermarkSetting();
  const { strategyConfig } = usePostingStrategySetting();

  useEffect(() => {
    setConfirmDelete(false);
    if (!productId) {
      setProduct(null);
      return;
    }

    // 1. Instant 0ms render from Client Memory Cache if already viewed/prefetched!
    const cached = getCachedProductDetail<EditableProduct>(productId);
    if (cached) {
      setProduct(cached.product);
      setDefinitions(cached.definitions);
      if (!isProductCacheStale(cached)) {
        return;
      }
    } else {
      setProduct(null);
    }

    // 2. Fetch (or silently revalidate in background if stale)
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

  async function handleSave() {
    if (!product) return;
    setSaving(true);
    setSaveError(null);
    try {
      const effectiveInvStatus =
        product.inventory_status ??
        (product.attributes?.inventory_status === 'in_vault'
          ? 'in_vault'
          : product.sale_status === 'sold'
            ? 'sold'
            : product.sale_status === 'reserved'
              ? 'reserved'
              : 'listed');

      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: product.title ?? undefined,
          brand: product.brand ?? undefined,
          listed_price: product.listed_price,
          purchase_price: product.purchase_price ?? null,
          quantity: product.quantity ?? 1,
          sale_status: product.sale_status,
          inventory_status: effectiveInvStatus,
          sold_price:
            product.sale_status === 'sold'
              ? (product.sold_price ?? product.listed_price)
              : null,
          condition_percent: product.condition_percent ?? undefined,
          condition_notes: product.condition_notes ?? undefined,
          ai_caption: product.ai_caption ?? undefined,
          attributes: {
            ...product.attributes,
            inventory_status: effectiveInvStatus,
          },
        }),
      });
      const json = (await res.json()) as { ok: boolean; product?: EditableProduct; message?: string };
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

  async function handleDelete() {
    if (!product) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { ok: boolean };
      if (json.ok) {
        evictCachedProductDetail(product.id);
        onDeleted(product.id);
        onClose();
      }
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  async function handleCopyShare(downloadImages = true) {
    if (!product) return;
    const attributeLabels: Record<string, string> = {};
    definitions.forEach((d) => {
      attributeLabels[d.key] = d.label;
    });

    const province = getProductProvince(product.attributes) ?? getSavedProvince();

    const payload = buildSharePayload(product, window.location.origin, username, {
      includeLink: includeLinkOnCopy,
      attributeLabels,
      province,
      strategy: strategyConfig,
    });
    await navigator.clipboard.writeText(payload);

    if (downloadImages && product.images.length > 0) {
      const watermarkUrl = username
        ? `${APP_CONFIG.domain}/${username}`
        : APP_CONFIG.domain;
      const dims = getProductDimensions(product.attributes);
      const publicSpecs = extractPublicVietnameseSpecs(product.attributes, definitions);
      await downloadAllWatermarkedImages(product.images, {
        title: product.title ?? 'Sản phẩm 2nd',
        conditionPercent: product.condition_percent,
        listedPrice: product.listed_price,
        shopName: shopName ?? (username ? `@${username}` : APP_CONFIG.name),
        watermarkLink: watermarkUrl,
        locationProvince: province,
        dimensionsLabel: dims ? formatDimensionNumbers(dims, true) : null,
        publicSpecs,
        watermark: watermarkConfig,
      });
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handlePrintTag() {
    if (!product) return;
    const attributeLabels: Record<string, string> = {};
    definitions.forEach((d) => {
      attributeLabels[d.key] = d.label;
    });
    openPrintablePriceTag({
      id: product.id,
      title: product.title,
      listed_price: product.listed_price,
      condition_percent: product.condition_percent,
      condition_notes: product.condition_notes,
      attributes: product.attributes,
      attributeLabels,
      shopName: shopName ?? (username ? `@${username}` : APP_CONFIG.name),
    });
  }

  return (
    <BottomDrawer open={Boolean(productId)} onClose={onClose} title={product?.title ?? 'Đang tải...'}>
      {product && (
        <div className="max-h-[72dvh] space-y-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
            <ActionButton
              variant="surface"
              className="w-full min-w-0"
              onClick={() => void handleCopyShare(true)}
            >
              {copied ? <Check className="h-4 w-4 text-[var(--accent-primary)]" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy & tải ảnh' : `Copy + ${product.images.length} ảnh`}
            </ActionButton>
            <ActionButton
              variant="surface"
              onClick={handlePrintTag}
              aria-label="In phiếu tem giá kèm mã QR"
            >
              <Printer className="h-4 w-4" />
            </ActionButton>
            {product.images.length > 0 && (
              <ActionButton
                variant="surface"
                onClick={() => void handleCopyShare(false)}
                aria-label="Chỉ copy nội dung bài viết"
              >
                <Download className="h-4 w-4" />
              </ActionButton>
            )}
          </div>

          {product.missing_shots.length > 0 && (
            <div className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2">
              <div className="flex items-center gap-1">
                <span className="text-[var(--text-sm)] font-medium text-[var(--text-primary)]">
                  Gợi ý thêm {product.missing_shots.length} góc ảnh
                </span>
                <InfoTrigger
                  title="Góc chụp nên bổ sung"
                  content={
                    <ul className="space-y-2 text-[var(--text-sm)]">
                      {product.missing_shots.map((s) => (
                        <li key={s.id}>
                          <strong className="text-[var(--text-primary)]">{s.label}:</strong> {s.reason}
                        </li>
                      ))}
                    </ul>
                  }
                />
              </div>
              <button
                type="button"
                disabled={appending}
                onClick={() => {
                  setActiveShotId(product.missing_shots[0]?.id ?? null);
                  fileRef.current?.click();
                }}
                className="inline-flex h-[var(--touch-target)] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-white"
              >
                <Camera className="h-4 w-4" />
                {appending ? 'Đang gửi' : 'Chụp bù'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAppendShot(file);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          <div className="space-y-2">
            {(() => {
              const currentMode =
                (product.inventory_status ?? product.attributes?.inventory_status) === 'in_vault'
                  ? 'in_vault'
                  : product.sale_status;
              return (
                <div className="grid grid-cols-4 gap-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-1">
                  {(
                    [
                      { id: 'in_vault', label: 'Private' },
                      { id: 'available', label: 'Public' },
                      { id: 'reserved', label: 'Giữ hàng' },
                      { id: 'sold', label: 'Đã bán' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (tab.id === 'in_vault') {
                          setProduct({
                            ...product,
                            inventory_status: 'in_vault',
                            sale_status: 'available',
                            attributes: { ...product.attributes, inventory_status: 'in_vault' },
                          });
                        } else {
                          const nextInv =
                            tab.id === 'available'
                              ? 'listed'
                              : tab.id === 'reserved'
                                ? 'reserved'
                                : 'sold';
                          setProduct({
                            ...product,
                            inventory_status: nextInv,
                            sale_status: tab.id,
                            listed_price:
                              product.listed_price ?? product.suggested_price_min ?? null,
                            sold_price:
                              tab.id === 'sold'
                                ? (product.sold_price ??
                                  product.listed_price ??
                                  product.suggested_price_min ??
                                  null)
                                : product.sold_price,
                            attributes: { ...product.attributes, inventory_status: nextInv },
                          });
                        }
                      }}
                      className={`min-h-[38px] rounded-[8px] text-[12px] font-semibold transition-colors ${
                        currentMode === tab.id
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              );
            })()}

            {product.sale_status === 'sold' && (
              <label className="block space-y-1">
                <span className="text-[var(--text-sm)] text-[var(--text-secondary)]">
                  Giá chốt thực tế (VNĐ)
                </span>
                <input
                  type="number"
                  value={product.sold_price ?? ''}
                  placeholder={
                    product.listed_price !== null ? String(product.listed_price) : 'Nhập giá chốt'
                  }
                  onChange={(e) =>
                    setProduct({
                      ...product,
                      sold_price: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--accent-primary)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </label>
            )}
          </div>

          {((product.suggested_price_min ?? 0) > 0 || (product.title?.trim().length ?? 0) >= 3) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px]">
              <span className="text-[var(--text-secondary)]">
                {(product.suggested_price_min ?? 0) > 0 ? (
                  <>
                    Giá tham khảo AI:{' '}
                    <strong className="text-white">
                      {product.suggested_price_min?.toLocaleString('vi-VN')}đ
                      {product.suggested_price_max &&
                      product.suggested_price_max !== product.suggested_price_min
                        ? ` – ${product.suggested_price_max.toLocaleString('vi-VN')}đ`
                        : ''}
                    </strong>
                  </>
                ) : (
                  'Gợi ý giá thị trường'
                )}
              </span>
              <div className="flex items-center gap-1.5">
                {product.title && product.title.trim().length >= 3 && (
                  <PriceTrendMiniChart
                    title={product.title}
                    brand={
                      typeof product.attributes?.brand === 'string'
                        ? product.attributes.brand
                        : undefined
                    }
                    conditionPercent={product.condition_percent}
                    currentPrice={product.listed_price}
                    variant="pill"
                    lazy
                    onApplySuggestedPrice={(price) =>
                      setProduct({
                        ...product,
                        listed_price: price,
                        attributes: { ...product.attributes, market_price: price },
                      })
                    }
                  />
                )}
                {(product.suggested_price_min ?? 0) > 0 && !product.listed_price && (
                  <button
                    type="button"
                    onClick={() =>
                      setProduct({ ...product, listed_price: product.suggested_price_min ?? null })
                    }
                    className="rounded-full bg-[var(--accent-primary)]/20 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)]"
                  >
                    Áp dụng
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                Tên sản phẩm
              </span>
              <input
                type="text"
                value={product.title ?? ''}
                onChange={(e) => setProduct({ ...product, title: e.target.value })}
                placeholder="Nhập tên sản phẩm"
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  Thương hiệu / Hãng
                </span>
                <input
                  type="text"
                  value={product.brand ?? ''}
                  onChange={(e) => setProduct({ ...product, brand: e.target.value })}
                  placeholder="VD: Sony, Casio..."
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  Ghi chú tình trạng
                </span>
                <input
                  type="text"
                  value={product.condition_notes ?? ''}
                  onChange={(e) => setProduct({ ...product, condition_notes: e.target.value })}
                  placeholder="Trầy xước, phụ kiện..."
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                Mô tả bài viết
              </span>
              <textarea
                rows={3}
                value={product.ai_caption ?? ''}
                onChange={(e) => setProduct({ ...product, ai_caption: e.target.value })}
                placeholder="Mô tả ngắn gọn về sản phẩm..."
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[var(--text-sm)] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Giá bán (VNĐ)</span>
              <input
                type="number"
                value={product.listed_price ?? ''}
                onChange={(e) =>
                  setProduct({ ...product, listed_price: e.target.value ? Number(e.target.value) : null })
                }
                placeholder="Nhập giá bán"
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Giá vốn (VNĐ)</span>
              <input
                type="number"
                value={
                  product.purchase_price ??
                  (typeof product.attributes?.purchase_price === 'number'
                    ? product.attributes.purchase_price
                    : '')
                }
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  setProduct({
                    ...product,
                    purchase_price: val,
                    attributes:
                      val !== null
                        ? { ...product.attributes, purchase_price: val }
                        : (() => {
                            const next = { ...product.attributes };
                            delete next.purchase_price;
                            return next;
                          })(),
                  });
                }}
                placeholder="Nhập giá nhập"
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Độ mới (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={product.condition_percent ?? ''}
                onChange={(e) =>
                  setProduct({ ...product, condition_percent: e.target.value ? Number(e.target.value) : null })
                }
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Số lượng</span>
              <input
                type="number"
                min={0}
                value={product.quantity ?? 1}
                onChange={(e) =>
                  setProduct({ ...product, quantity: Math.max(0, Number(e.target.value) || 0) })
                }
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-base)] text-[var(--text-primary)]"
              />
            </label>
          </div>

          {isGroupPost(product.attributes) ? (
            <GroupItemsEditor
              items={parseGroupItems(product.attributes)}
              onChange={(nextItems) =>
                setProduct({
                  ...product,
                  quantity: Math.max(1, nextItems.length),
                  attributes: {
                    ...product.attributes,
                    [GROUP_ITEMS_KEY]: serializeGroupItems(nextItems),
                  },
                })
              }
            />
          ) : (
            <>
              <DimensionEditorFields
                attributes={product.attributes ?? {}}
                onChange={(attributes) => setProduct({ ...product, attributes })}
              />
              <DynamicAttributeFields
                definitions={definitions}
                values={product.attributes ?? {}}
                onChange={(attributes) => setProduct({ ...product, attributes })}
              />
            </>
          )}

          {saveError && (
            <p className="rounded-[var(--radius-sm)] bg-[var(--status-sold)]/15 px-3 py-2 text-[12px] font-medium text-[var(--status-sold)]">
              {saveError}
            </p>
          )}

          <div className="grid grid-cols-[1fr_auto] items-center gap-2 pt-1">
            <ActionButton
              onClick={() => void handleSave()}
              disabled={saving || deleting}
              className="w-full min-w-0"
            >
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </ActionButton>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting || saving}
              aria-label="Xóa bài đăng"
              className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] px-3.5 text-[14px] font-semibold transition-colors active:scale-95 disabled:opacity-50 ${
                confirmDelete
                  ? 'bg-[var(--status-sold)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--status-sold)]'
              }`}
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? 'Đang xóa' : confirmDelete ? 'Xác nhận?' : 'Xóa'}
            </button>
          </div>
        </div>
      )}
    </BottomDrawer>
  );
}
