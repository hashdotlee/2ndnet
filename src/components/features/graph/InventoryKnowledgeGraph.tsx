'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  AlertCircle,
  Calendar,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Hash,
  Loader2,
  Lock,
  MapPin,
  MessageSquareText,
  Package,
  Receipt,
  Search,
  Store,
  X,
} from 'lucide-react';
import { ActionButton, BottomDrawer, BottomNav } from '@/components/ui';
import { VisualScaleCard } from '@/components/ui/VisualScaleCard';
import { APP_CONFIG } from '@/config/app.config';
import { useIncludeLinkSetting } from '@/hooks/useIncludeLinkSetting';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import { useWatermarkSetting } from '@/hooks/useWatermarkSetting';
import { downloadAllWatermarkedImages } from '@/lib/auto-card';
import {
  DIMENSION_ATTRIBUTE_KEYS,
  formatDimensionNumbers,
  getProductDimensions,
} from '@/lib/dimensions';
import { GROUP_ITEMS_KEY, GROUP_POST_KEY } from '@/lib/group-items';
import { CAPTURE_PROVINCE_KEY, getProductProvince, getSavedProvince } from '@/lib/location';
import { buildSharePayload, formatVnd } from '@/lib/links';
import { extractPublicVietnameseSpecs } from '@/lib/public-specs';
import {
  fetchAndCacheProductDetail,
  getCachedProductDetail,
  isProductCacheStale,
} from '@/lib/client-product-cache';
import type { AttributeDefinition } from '@/schemas/category.schema';
import {
  computeInventoryStats,
  computeWarehouseHealth,
  groupItemsIntoLots,
  type InventoryItemRecord,
  type StorageZone,
} from '@/lib/inventory-types';
import type { SecurityGuardrailConfig } from '@/services/inventory-security';

type ExploreLens = 'zone' | 'lot' | 'category' | 'storefront';

interface ExploreGroup {
  key: string;
  title: string;
  subtitle: string;
  items: InventoryItemRecord[];
  totalValue: number;
  missingCostCount: number;
  hasReceipt?: boolean;
}

export function InventoryKnowledgeGraph() {
  const [loading, setLoading] = useState(true);
  const [zones, setZones] = useState<StorageZone[]>([]);
  const [items, setItems] = useState<InventoryItemRecord[]>([]);
  const [security, setSecurity] = useState<SecurityGuardrailConfig | null>(null);

  const [lens, setLens] = useState<ExploreLens>('zone');
  const [query, setQuery] = useState('');
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<InventoryItemRecord | null>(null);
  const [detailImages, setDetailImages] = useState<Array<{ id: string; url: string }>>([]);
  const [detailDefinitions, setDetailDefinitions] = useState<AttributeDefinition[]>([]);
  const [detailCaption, setDetailCaption] = useState<string | null>(null);
  const [loadingDetailImages, setLoadingDetailImages] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const { includeLinkOnCopy } = useIncludeLinkSetting();
  const { watermarkConfig } = useWatermarkSetting();
  const { strategyConfig } = usePostingStrategySetting();

  useEffect(() => {
    if (!selectedItem) {
      setDetailImages([]);
      setDetailDefinitions([]);
      setDetailCaption(null);
      setCopiedShare(false);
      return;
    }

    const cached = getCachedProductDetail<{
      images?: Array<{ id: string; url: string }>;
      ai_caption?: string | null;
    }>(selectedItem.id);
    if (cached) {
      setDetailImages(cached.product.images ?? []);
      setDetailCaption(cached.product.ai_caption ?? null);
      setDetailDefinitions(cached.definitions);
      setLoadingDetailImages(false);
      if (!isProductCacheStale(cached)) return;
    } else {
      setLoadingDetailImages(true);
    }

    let cancelled = false;
    void fetchAndCacheProductDetail<{
      images?: Array<{ id: string; url: string }>;
      ai_caption?: string | null;
    }>(selectedItem.id).then((fresh) => {
      if (!cancelled) {
        if (fresh) {
          setDetailImages(fresh.product.images ?? []);
          setDetailCaption(fresh.product.ai_caption ?? null);
          setDetailDefinitions(fresh.definitions);
        }
        setLoadingDetailImages(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedItem]);

  async function handleCopyFromExplore(downloadImages: boolean) {
    if (!selectedItem) return;
    const province = getProductProvince(selectedItem.attributes) ?? getSavedProvince();
    const payload = buildSharePayload(
      {
        id: selectedItem.id,
        title: selectedItem.title,
        listed_price: selectedItem.listed_price,
        condition_percent: selectedItem.condition_percent,
        condition_notes: selectedItem.condition_notes,
        ai_caption: detailCaption,
        attributes: selectedItem.attributes,
      },
      window.location.origin,
      null,
      {
        includeLink: includeLinkOnCopy,
        province,
        strategy: strategyConfig,
      }
    );
    await navigator.clipboard.writeText(payload);

    if (downloadImages && detailImages.length > 0) {
      const dims = getProductDimensions(selectedItem.attributes);
      const publicSpecs = extractPublicVietnameseSpecs(selectedItem.attributes, detailDefinitions);
      await downloadAllWatermarkedImages(detailImages, {
        title: selectedItem.title,
        conditionPercent: selectedItem.condition_percent,
        listedPrice: selectedItem.listed_price,
        shopName: APP_CONFIG.name,
        watermarkLink: APP_CONFIG.domain,
        locationProvince: province,
        dimensionsLabel: dims ? formatDimensionNumbers(dims, true) : null,
        publicSpecs,
        watermark: watermarkConfig,
      });
    }

    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/inventory/overview');
        const json = (await res.json()) as {
          ok?: boolean;
          zones?: StorageZone[];
          items?: InventoryItemRecord[];
          security?: SecurityGuardrailConfig;
        };
        if (!cancelled && json.ok) {
          setZones(json.zones ?? []);
          setItems(json.items ?? []);
          setSecurity(json.security ?? null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const zoneNameMap = useMemo(() => {
    const map = new Map<string, string>();
    zones.forEach((z) => map.set(z.code, z.name));
    return map;
  }, [zones]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = [
        item.short_code,
        item.title,
        item.brand,
        item.zone_code ? `khu ${item.zone_code}` : '',
        item.item_family,
        item.category_slug,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  const groups = useMemo<ExploreGroup[]>(() => {
    if (lens === 'lot') {
      return groupItemsIntoLots(filteredItems).map((lot) => ({
        key: lot.id,
        title: lot.label,
        subtitle: `${lot.items.length} món · Vốn ${formatVnd(lot.totalCostVnd)}`,
        items: lot.items,
        totalValue: lot.totalListedVnd,
        missingCostCount: lot.items.filter(
          (i) => i.cost_price === null && i.inventory_status !== 'sold'
        ).length,
        hasReceipt: lot.hasReceipt,
      }));
    }

    const map = new Map<string, ExploreGroup>();
    for (const item of filteredItems) {
      const key =
        lens === 'zone'
          ? (item.zone_code ?? 'unassigned')
          : (item.item_family || item.category_slug || 'other');
      const title =
        lens === 'zone'
          ? item.zone_code
            ? `Khu ${item.zone_code}`
            : 'Chưa gán khu'
          : (item.item_family || item.category_slug || 'Đồ khác');
      const subtitle =
        lens === 'zone' && item.zone_code && zoneNameMap.get(item.zone_code)
          ? zoneNameMap.get(item.zone_code)!
          : '';

      const existing = map.get(key) ?? {
        key,
        title,
        subtitle,
        items: [],
        totalValue: 0,
        missingCostCount: 0,
      };
      existing.items.push(item);
      existing.totalValue += (item.listed_price ?? 0) * Math.max(1, item.quantity);
      if (item.cost_price === null && item.inventory_status !== 'sold') {
        existing.missingCostCount += 1;
      }
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
  }, [filteredItems, lens, zoneNameMap]);

  const storefrontItems = useMemo(
    () =>
      filteredItems.filter(
        (i) =>
          i.inventory_status === 'listed' ||
          i.inventory_status === 'reserved' ||
          i.inventory_status === 'sold'
      ),
    [filteredItems]
  );

  const activeGroup = useMemo(
    () => groups.find((g) => g.key === activeGroupKey) ?? null,
    [groups, activeGroupKey]
  );

  const scopedItems =
    lens === 'storefront' ? storefrontItems : activeGroup ? activeGroup.items : filteredItems;
  const stats = useMemo(() => computeInventoryStats(scopedItems), [scopedItems]);
  const health = useMemo(() => computeWarehouseHealth(scopedItems), [scopedItems]);
  const maskCost = Boolean(security?.maskCostOnGraph);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-transparent pb-20">
      {/* Minimalist Mobile-Native Header */}
      <header className="sticky top-0 z-20 space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 pt-3 pb-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-1.5 text-[clamp(17px,4.5vw,19px)] font-bold tracking-tight text-white">
              <Compass className="h-4.5 w-4.5 text-[var(--accent-primary)]" />
              Khám phá Kho
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Sức khỏe dữ liệu: <strong className="text-[var(--accent-primary)]">{health.scorePercent}%</strong> · {stats.totalItems} món
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-[var(--text-muted)]">Giá trị ước tính</p>
            <p className="text-[14px] font-bold text-white">{formatVnd(stats.totalListedValueVnd)}</p>
          </div>
        </div>

        {/* Compact Live KPI Strip */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-[12px] bg-[var(--bg-elevated)] px-2 py-1.5">
            <p className="text-[10px] text-[var(--text-muted)]">Kho / Bán</p>
            <p className="text-[12.5px] font-bold text-white">
              {stats.inVaultCount} / {stats.listedCount}
            </p>
          </div>
          <div className="rounded-[12px] bg-[var(--bg-elevated)] px-2 py-1.5">
            <p className="text-[10px] text-[var(--text-muted)]">Tổng vốn</p>
            <p className="truncate text-[12.5px] font-bold text-amber-300">
              {maskCost ? '••••••' : formatVnd(stats.totalCostVnd)}
            </p>
          </div>
          <div className="rounded-[12px] bg-[var(--bg-elevated)] px-2 py-1.5">
            <p className="text-[10px] text-[var(--text-muted)]">Đồ quý 🔒</p>
            <p className="text-[12.5px] font-bold text-purple-300">{stats.preciousCount} món</p>
          </div>
        </div>

        {/* Instant Memory Search + Lens Switcher */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nhanh #mã, tên, khu vực..."
              className="min-h-[38px] w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pr-8 pl-9 text-[13px] text-white placeholder:text-[var(--text-muted)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--text-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-full bg-[var(--bg-elevated)] p-1 text-[11.5px] font-semibold">
          {(
            [
              { id: 'zone', label: 'Khu vực' },
              { id: 'lot', label: 'Lô nhập' },
              { id: 'category', label: 'Loại đồ' },
              { id: 'storefront', label: 'Gian hàng' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setLens(tab.id);
                setActiveGroupKey(null);
              }}
              className={`min-h-[32px] rounded-full transition-colors ${
                lens === tab.id
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Concrete Visual Explorer */}
      <main className="flex-1 space-y-3 px-3.5 pt-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-[var(--text-secondary)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
            <span className="text-[13px]">Đang tải kho...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
            <Package className="h-9 w-9 text-[var(--text-muted)]" />
            <p className="text-[14px] font-semibold text-white">Không có sản phẩm phù hợp</p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Mở Trợ lý để chụp nhập hàng mới hoặc thử từ khóa khác.
            </p>
          </div>
        ) : lens === 'storefront' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-white">
                <Store className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>Đang hiển thị Public ({storefrontItems.length} món)</span>
              </div>
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)]/15 px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-primary)] active:scale-95"
              >
                Quản lý Kệ
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            {storefrontItems.length === 0 ? (
              <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-[12.5px] text-[var(--text-secondary)]">
                Chưa có sản phẩm nào đang Public trên Gian hàng. Gõ{' '}
                <span className="font-mono text-[var(--accent-primary)]">/public</span> trong Trợ lý để đưa hàng lên kệ.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {storefrontItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="flex flex-col overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left active:scale-[0.98]"
                  >
                    <div className="relative h-32 w-full bg-[var(--bg-elevated)]">
                      {item.image_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.image_url}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[12px] font-bold text-[var(--text-muted)]">
                          #{item.short_code}
                        </div>
                      )}
                      <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-sm">
                        #{item.short_code}
                      </span>
                      <span
                        className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                          item.inventory_status === 'sold'
                            ? 'bg-zinc-700/90 text-white'
                            : 'bg-emerald-500/90 text-white'
                        }`}
                      >
                        {item.inventory_status === 'sold' ? 'Đã bán' : 'Public'}
                      </span>
                    </div>
                    <div className="space-y-0.5 p-2.5">
                      <p className="truncate text-[13px] font-semibold text-white">{item.title}</p>
                      <p className="text-[12px] font-bold text-[var(--accent-primary)]">
                        {formatVnd(item.listed_price)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : !activeGroup ? (
          /* Concrete Visual Group Collage Cards */
          <div className="grid grid-cols-2 gap-2.5">
            {groups.map((grp) => {
              const thumbs = grp.items
                .map((i) => i.image_url)
                .filter((u): u is string => Boolean(u))
                .slice(0, 4);
              return (
                <button
                  key={grp.key}
                  type="button"
                  onClick={() => setActiveGroupKey(grp.key)}
                  className="flex flex-col overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left transition-transform active:scale-[0.98]"
                >
                  {/* 2x2 real thumbnail collage */}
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
                      {grp.items.length} món
                    </span>
                    {grp.hasReceipt && (
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/85 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        <Receipt className="h-2.5 w-2.5" /> Biên lai
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 p-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-[13.5px] font-bold text-white">{grp.title}</p>
                      {grp.missingCostCount > 0 && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
                          title={`${grp.missingCostCount} món thiếu giá vốn`}
                        />
                      )}
                    </div>
                    {grp.subtitle && (
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {grp.subtitle}
                      </p>
                    )}
                    <p className="text-[11.5px] font-semibold text-[var(--accent-primary)]">
                      {formatVnd(grp.totalValue)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Drill-down Concrete Item Photo Grid */
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setActiveGroupKey(null)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Tất cả · {activeGroup.title} ({activeGroup.items.length})
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              {activeGroup.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="flex flex-col overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left active:scale-[0.98]"
                >
                  <div className="relative h-32 w-full bg-[var(--bg-elevated)]">
                    {item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.image_url}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[12px] font-bold text-[var(--text-muted)]">
                        #{item.short_code}
                      </div>
                    )}
                    <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-sm">
                      #{item.short_code}
                    </span>
                    {item.is_precious && (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-purple-600/90 text-white">
                        <Lock className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 p-2.5">
                    <p className="truncate text-[13px] font-semibold text-white">{item.title}</p>
                    <p className="text-[12px] font-bold text-[var(--accent-primary)]">
                      {formatVnd(item.listed_price)}
                    </p>
                    <p className="text-[10.5px] text-[var(--text-secondary)]">
                      Vốn:{' '}
                      {maskCost
                        ? '•••'
                        : item.cost_price !== null
                          ? formatVnd(item.cost_price)
                          : 'Chưa có'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Read-Only Item Dossier Drawer */}
      <BottomDrawer
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem ? `#${selectedItem.short_code} · ${selectedItem.title}` : ''}
      >
        {selectedItem && (
          <div className="max-h-[72dvh] space-y-3 overflow-y-auto pr-1">
            <div className="grid grid-cols-[1fr_auto] items-center gap-2">
              <ActionButton
                variant="surface"
                className="w-full min-w-0"
                onClick={() => void handleCopyFromExplore(true)}
              >
                {copiedShare ? (
                  <Check className="h-4 w-4 text-[var(--accent-primary)]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedShare
                  ? 'Đã copy & tải ảnh'
                  : detailImages.length > 0
                    ? `Copy bài + ${detailImages.length} ảnh (1 bìa)`
                    : 'Copy bài đăng'}
              </ActionButton>
              {detailImages.length > 0 && (
                <ActionButton
                  variant="surface"
                  onClick={() => void handleCopyFromExplore(false)}
                  aria-label="Chỉ copy nội dung bài viết"
                >
                  <Download className="h-4 w-4" />
                </ActionButton>
              )}
            </div>

            {loadingDetailImages ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {selectedItem.image_url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={selectedItem.image_url}
                    alt={selectedItem.title}
                    className="h-36 w-36 shrink-0 rounded-[14px] object-cover opacity-70"
                  />
                )}
                <div className="flex h-36 w-28 shrink-0 items-center justify-center rounded-[14px] bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                </div>
              </div>
            ) : detailImages.length > 0 ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {detailImages.map((img) => (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={img.id}
                    src={img.url}
                    alt={selectedItem.title}
                    loading="lazy"
                    decoding="async"
                    className="h-36 w-36 shrink-0 rounded-[14px] object-cover"
                  />
                ))}
              </div>
            ) : selectedItem.image_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={selectedItem.image_url}
                alt={selectedItem.title}
                className="h-36 w-36 rounded-[14px] object-cover"
              />
            ) : null}

            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="flex items-center gap-1 text-[var(--text-muted)]">
                  <MapPin className="h-3.5 w-3.5" /> Vị trí kho
                </p>
                <p className="mt-0.5 font-semibold text-white">
                  {selectedItem.zone_code ? `Khu ${selectedItem.zone_code}` : 'Chưa gán khu'}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="flex items-center gap-1 text-[var(--text-muted)]">
                  <Calendar className="h-3.5 w-3.5" /> Ngày nhập / xuất
                </p>
                <p className="mt-0.5 font-semibold text-white">
                  {selectedItem.inbound_at.slice(0, 10)}
                  {selectedItem.outbound_at ? ` → ${selectedItem.outbound_at.slice(0, 10)}` : ''}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="flex items-center gap-1 text-[var(--text-muted)]">
                  <Hash className="h-3.5 w-3.5" /> Số lượng tồn
                </p>
                <p className="mt-0.5 text-[14px] font-bold text-white">
                  {selectedItem.quantity} món
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="text-[var(--text-muted)]">Độ mới</p>
                <p className="mt-0.5 text-[14px] font-bold text-white">
                  {selectedItem.condition_percent !== null
                    ? `${selectedItem.condition_percent}%`
                    : 'Chưa rõ'}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="text-[var(--text-muted)]">Giá bán niêm yết</p>
                <p className="mt-0.5 text-[14px] font-bold text-[var(--accent-primary)]">
                  {formatVnd(selectedItem.listed_price)}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5">
                <p className="text-[var(--text-muted)]">Giá vốn (Riêng tư)</p>
                <p className="mt-0.5 text-[14px] font-bold text-amber-300">
                  {maskCost
                    ? '••••••'
                    : selectedItem.cost_price !== null
                      ? formatVnd(selectedItem.cost_price)
                      : 'Chưa có'}
                </p>
              </div>
            </div>

            {getProductDimensions(selectedItem.attributes) && (
              <VisualScaleCard
                dimensions={getProductDimensions(selectedItem.attributes)!}
                productLabel={selectedItem.title}
              />
            )}

            {/* Category attributes checklist (highlight missing fields) */}
            {(() => {
              const hiddenKeys = new Set<string>([
                ...DIMENSION_ATTRIBUTE_KEYS,
                CAPTURE_PROVINCE_KEY,
                GROUP_POST_KEY,
                GROUP_ITEMS_KEY,
                'inventory_status',
                'short_code',
                'zone_code',
                'is_precious',
                'item_family',
              ]);

              const rows: Array<{ key: string; label: string; value: string | null }> = [];
              const seen = new Set<string>();

              [...detailDefinitions]
                .sort((a, b) => a.priority - b.priority)
                .forEach((def) => {
                  seen.add(def.key);
                  const raw = selectedItem.attributes?.[def.key];
                  const val = Array.isArray(raw)
                    ? raw.join(', ').trim()
                    : String(raw ?? '').trim();
                  rows.push({ key: def.key, label: def.label, value: val || null });
                });

              Object.entries(selectedItem.attributes ?? {}).forEach(([key, raw]) => {
                if (seen.has(key) || hiddenKeys.has(key)) return;
                const val = Array.isArray(raw)
                  ? raw.join(', ').trim()
                  : String(raw ?? '').trim();
                if (val) rows.push({ key, label: key, value: val });
              });

              if (rows.length === 0) return null;
              const missingLabels = rows.filter((r) => !r.value).map((r) => r.label);

              return (
                <div className="space-y-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-white">
                      Thuộc tính loại hàng
                    </span>
                    {missingLabels.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                        <AlertCircle className="h-3 w-3" />
                        Thiếu {missingLabels.length} mục
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 text-[12px]">
                    {rows.map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-2 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                      >
                        <span className="text-[var(--text-secondary)]">{row.label}</span>
                        {row.value ? (
                          <span className="text-right font-medium text-white">{row.value}</span>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                            Cần bổ sung
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {missingLabels.length > 0 && (
                    <Link
                      href={`/chat?prefill=${encodeURIComponent(
                        `Bổ sung thông tin cho #${selectedItem.short_code} (${missingLabels.join(', ')}): `
                      )}`}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent-primary)]/15 px-3 text-[12px] font-semibold text-[var(--accent-primary)] active:scale-[0.98]"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Bổ sung qua Trợ lý
                    </Link>
                  )}
                </div>
              );
            })()}

            {selectedItem.condition_notes && (
              <p className="rounded-[12px] bg-[var(--bg-elevated)] p-2.5 text-[12px] text-[var(--text-secondary)]">
                {selectedItem.condition_notes}
              </p>
            )}
          </div>
        )}
      </BottomDrawer>

      <BottomNav isAuthenticated />
    </div>
  );
}
