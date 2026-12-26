'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  Loader2,
  Lock,
  MapPin,
  MessageSquareText,
  Network,
  Package,
} from 'lucide-react';
import { BottomDrawer, BottomNav } from '@/components/ui';
import { VisualScaleCard } from '@/components/ui/VisualScaleCard';
import { getProductDimensions } from '@/lib/dimensions';
import {
  computeInventoryStats,
  type InventoryItemRecord,
  type StorageZone,
} from '@/lib/inventory-types';
import { formatVnd } from '@/lib/links';
import type { SecurityGuardrailConfig } from '@/services/inventory-security';

type GraphMode = 'zone' | 'category' | 'status';
type HighlightFilter = 'none' | 'missing_cost' | 'missing_zone' | 'precious';

interface ClusterGroup {
  key: string;
  label: string;
  items: InventoryItemRecord[];
  totalValue: number;
  missingCount: number;
}

const STATUS_LABELS: Record<string, string> = {
  in_vault: 'Trong kho riêng',
  listed: 'Đang lên kệ',
  reserved: 'Đang giữ hàng',
  sold: 'Đã xuất / bán',
  archived: 'Lưu trữ',
};

function getNodeStroke(item: InventoryItemRecord): string {
  if (item.is_precious) return '#A855F7'; // Purple: Precious locked
  if (item.cost_price === null && item.inventory_status !== 'sold') return '#F59E0B'; // Amber: Missing cost
  if (item.inventory_status === 'listed') return '#10B981'; // Emerald: Listed
  if (item.inventory_status === 'sold') return '#71717A'; // Muted: Sold
  return '#38BDF8'; // Sky: In vault
}

export function InventoryKnowledgeGraph() {
  const [loading, setLoading] = useState(true);
  const [zones, setZones] = useState<StorageZone[]>([]);
  const [items, setItems] = useState<InventoryItemRecord[]>([]);
  const [security, setSecurity] = useState<SecurityGuardrailConfig | null>(null);

  const [mode, setMode] = useState<GraphMode>('zone');
  const [highlight, setHighlight] = useState<HighlightFilter>('none');
  const [activeClusterKey, setActiveClusterKey] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<InventoryItemRecord | null>(null);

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

  const clusters = useMemo<ClusterGroup[]>(() => {
    const map = new Map<string, ClusterGroup>();

    for (const item of items) {
      let key = 'unassigned';
      let label = 'Chưa phân khu';

      if (mode === 'zone') {
        key = item.zone_code ?? 'unassigned';
        label = item.zone_code
          ? `Khu ${item.zone_code}${zoneNameMap.get(item.zone_code) ? ` · ${zoneNameMap.get(item.zone_code)}` : ''}`
          : 'Chưa gán khu';
      } else if (mode === 'category') {
        key = item.item_family || item.category_slug || 'other';
        label = item.item_family || item.category_slug || 'Đồ khác';
      } else {
        key = item.is_precious ? 'precious' : item.inventory_status;
        label = item.is_precious
          ? 'Đồ quý giữ lại 🔒'
          : (STATUS_LABELS[item.inventory_status] ?? item.inventory_status);
      }

      const existing = map.get(key) ?? {
        key,
        label,
        items: [],
        totalValue: 0,
        missingCount: 0,
      };
      existing.items.push(item);
      existing.totalValue += (item.listed_price ?? 0) * Math.max(1, item.quantity);
      if (item.cost_price === null && item.inventory_status !== 'sold') {
        existing.missingCount += 1;
      }
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
  }, [items, mode, zoneNameMap]);

  const activeCluster = useMemo(
    () => clusters.find((c) => c.key === activeClusterKey) ?? null,
    [clusters, activeClusterKey]
  );

  const scopedItems = activeCluster ? activeCluster.items : items;
  const stats = useMemo(() => computeInventoryStats(scopedItems), [scopedItems]);

  function isHighlightedItem(item: InventoryItemRecord): boolean {
    if (highlight === 'none') return true;
    if (highlight === 'missing_cost') {
      return item.cost_price === null && item.inventory_status !== 'sold';
    }
    if (highlight === 'missing_zone') return !item.zone_code;
    if (highlight === 'precious') return item.is_precious;
    return true;
  }

  // Compute radial SVG coordinates for either top-level clusters OR items inside activeCluster
  const svgW = 360;
  const svgH = 340;
  const cx = svgW / 2;
  const cy = svgH / 2;

  const radialNodes = useMemo(() => {
    if (!activeCluster) {
      const list = clusters.slice(0, 10);
      const count = Math.max(1, list.length);
      const radius = count <= 4 ? 105 : 118;
      return list.map((c, idx) => {
        const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
        return {
          kind: 'cluster' as const,
          data: c,
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          r: Math.min(34, Math.max(22, 18 + c.items.length * 1.8)),
        };
      });
    }

    const list = activeCluster.items.slice(0, 16);
    const count = Math.max(1, list.length);
    const radius = count <= 6 ? 102 : 122;
    return list.map((item, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      return {
        kind: 'item' as const,
        data: item,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        r: 22,
      };
    });
  }, [activeCluster, clusters, cx, cy]);

  const maskCost = Boolean(security?.maskCostOnGraph);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] pb-20">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 text-[clamp(16px,4.5vw,18px)] font-bold tracking-tight text-white">
              <Network className="h-4 w-4 text-[var(--accent-primary)]" />
              Đồ thị Tri thức Kho
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Lần theo vị trí &amp; đặc điểm để xem chi tiết từng món
            </p>
          </div>
          <Link
            href="/chat"
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white active:scale-95"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Chat Kho
          </Link>
        </div>

        {/* Live Inventory Stats HUD */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <p className="text-[10px] text-[var(--text-muted)]">
              {activeCluster ? 'Trong nhánh' : 'Tổng tồn kho'}
            </p>
            <p className="text-[14px] font-bold text-white">{stats.totalItems} món</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              Kho: {stats.inVaultCount} · Bán: {stats.listedCount}
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <p className="text-[10px] text-[var(--text-muted)]">Tổng giá vốn</p>
            <p className="truncate text-[14px] font-bold text-amber-300">
              {maskCost ? '••••••' : formatVnd(stats.totalCostVnd)}
            </p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              Đồ quý: {stats.preciousCount} 🔒
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <p className="text-[10px] text-[var(--text-muted)]">Giá trị niêm yết</p>
            <p className="truncate text-[14px] font-bold text-[var(--accent-primary)]">
              {formatVnd(stats.totalListedValueVnd)}
            </p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              +{stats.inboundThisMonth} / -{stats.outboundThisMonth} tháng
            </p>
          </div>
        </div>

        {/* Perspective Switcher + Highlight Pills */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-full bg-[var(--bg-elevated)] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: 'zone', label: 'Khu vực' },
                { id: 'category', label: 'Chủng loại' },
                { id: 'status', label: 'Trạng thái' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setActiveClusterKey(null);
                }}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  mode === tab.id
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex gap-1 overflow-x-auto">
            {stats.missingCostCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setHighlight((h) => (h === 'missing_cost' ? 'none' : 'missing_cost'))
                }
                className={`rounded-full px-2 py-1 text-[10px] font-semibold transition-colors ${
                  highlight === 'missing_cost'
                    ? 'bg-amber-500 text-black'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                Thiếu vốn ({stats.missingCostCount})
              </button>
            )}
            {stats.preciousCount > 0 && (
              <button
                type="button"
                onClick={() => setHighlight((h) => (h === 'precious' ? 'none' : 'precious'))}
                className={`rounded-full px-2 py-1 text-[10px] font-semibold transition-colors ${
                  highlight === 'precious'
                    ? 'bg-purple-500 text-white'
                    : 'bg-purple-500/15 text-purple-300'
                }`}
              >
                🔒 {stats.preciousCount}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Read-Only Interactive Knowledge Graph Canvas */}
      <main className="flex flex-1 flex-col gap-3 px-3 pt-3">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-[var(--text-secondary)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
            <span className="text-[13px]">Đang dựng đồ thị kho...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
            <Package className="h-10 w-10 text-[var(--text-muted)]" />
            <p className="text-[14px] font-semibold text-white">Kho chưa có sản phẩm nào</p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Chụp ảnh thêm món đồ mới hoặc khai báo khu vực trong Trợ lý Chat để bắt đầu.
            </p>
          </div>
        ) : (
          <>
            {/* Breadcrumb when drilled into a cluster */}
            {activeCluster && (
              <button
                type="button"
                onClick={() => setActiveClusterKey(null)}
                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Quay lại Toàn Kho · Đang xem: {activeCluster.label}
              </button>
            )}

            {/* Organic Radial SVG Knowledge Graph */}
            <div className="relative overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.08)_0%,rgba(15,15,18,0.95)_70%)] p-2">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-[340px] w-full select-none">
                <defs>
                  {radialNodes.map((n) =>
                    n.kind === 'item' && n.data.image_url ? (
                      <clipPath key={`clip-${n.data.id}`} id={`clip-${n.data.id}`}>
                        <circle cx={n.x} cy={n.y} r={n.r - 2} />
                      </clipPath>
                    ) : null
                  )}
                </defs>

                {/* Curved organic links from center hub */}
                {radialNodes.map((n, idx) => {
                  const midX = (cx + n.x) / 2 + (idx % 2 === 0 ? 10 : -10);
                  const midY = (cy + n.y) / 2 + (idx % 2 === 0 ? -8 : 8);
                  const dimmed =
                    n.kind === 'item' && !isHighlightedItem(n.data);
                  return (
                    <path
                      key={`edge-${idx}`}
                      d={`M ${cx} ${cy} Q ${midX} ${midY} ${n.x} ${n.y}`}
                      fill="none"
                      stroke={dimmed ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.22)'}
                      strokeWidth={dimmed ? 1 : 1.6}
                    />
                  );
                })}

                {/* Center Hub Node */}
                <g
                  onClick={() => setActiveClusterKey(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={34}
                    fill="#18181D"
                    stroke="#10B981"
                    strokeWidth={2.5}
                  />
                  <text
                    x={cx}
                    y={cy - 4}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {activeCluster ? activeCluster.label.slice(0, 12) : 'KHO TỔNG'}
                  </text>
                  <text
                    x={cx}
                    y={cy + 12}
                    textAnchor="middle"
                    fill="#10B981"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {stats.totalItems} món
                  </text>
                </g>

                {/* Outer Nodes (Clusters or Individual Items) */}
                {radialNodes.map((n) => {
                  if (n.kind === 'cluster') {
                    const c = n.data;
                    const hasHighlight =
                      highlight === 'none' || c.items.some((i) => isHighlightedItem(i));
                    return (
                      <g
                        key={c.key}
                        onClick={() => setActiveClusterKey(c.key)}
                        className="cursor-pointer"
                        opacity={hasHighlight ? 1 : 0.25}
                      >
                        <circle
                          cx={n.x}
                          cy={n.y}
                          r={n.r}
                          fill="#18181D"
                          stroke={c.missingCount > 0 ? '#F59E0B' : '#10B981'}
                          strokeWidth={2}
                        />
                        <text
                          x={n.x}
                          y={n.y - 2}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {c.label.slice(0, 11)}
                        </text>
                        <text
                          x={n.x}
                          y={n.y + 11}
                          textAnchor="middle"
                          fill="rgba(255,255,255,0.75)"
                          fontSize="9"
                        >
                          {c.items.length} món
                        </text>
                      </g>
                    );
                  }

                  const item = n.data;
                  const active = isHighlightedItem(item);
                  return (
                    <g
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className="cursor-pointer"
                      opacity={active ? 1 : 0.2}
                    >
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={n.r}
                        fill="#18181D"
                        stroke={getNodeStroke(item)}
                        strokeWidth={2.5}
                      />
                      {item.image_url ? (
                        <image
                          href={item.image_url}
                          x={n.x - (n.r - 2)}
                          y={n.y - (n.r - 2)}
                          width={(n.r - 2) * 2}
                          height={(n.r - 2) * 2}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#clip-${item.id})`}
                        />
                      ) : (
                        <text
                          x={n.x}
                          y={n.y + 3}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="9"
                          fontWeight="700"
                        >
                          {item.short_code.slice(0, 6)}
                        </text>
                      )}
                      <text
                        x={n.x}
                        y={n.y + n.r + 12}
                        textAnchor="middle"
                        fill="#E4E4E7"
                        fontSize="9"
                        fontWeight="600"
                      >
                        #{item.short_code}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Color legend */}
              <div className="flex flex-wrap items-center justify-center gap-3 pb-1 text-[10px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Đang bán
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Trong kho
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> Thiếu giá vốn
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-purple-500" /> Đồ quý 🔒
                </span>
              </div>
            </div>

            {/* Compact read-only list below graph for effortless memory browsing */}
            <div className="space-y-1.5">
              <p className="px-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                {activeCluster
                  ? `Các món trong "${activeCluster.label}" (${activeCluster.items.length})`
                  : `Các cụm trong kho (${clusters.length}) · Chạm để mở sâu`}
              </p>
              {!activeCluster ? (
                <div className="grid grid-cols-2 gap-2">
                  {clusters.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setActiveClusterKey(c.key)}
                      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left active:scale-[0.98]"
                    >
                      <p className="truncate text-[13px] font-bold text-white">{c.label}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--accent-primary)]">
                        {c.items.length} món · {formatVnd(c.totalValue)}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeCluster.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="flex w-full items-center gap-2.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-left active:scale-[0.99]"
                    >
                      {item.image_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className="h-11 w-11 shrink-0 rounded-[10px] object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-white/5 text-[11px] font-bold text-[var(--text-muted)]">
                          {item.short_code}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[var(--accent-primary)]">
                            #{item.short_code}
                          </span>
                          {item.is_precious && <Lock className="h-3 w-3 text-purple-400" />}
                        </div>
                        <p className="truncate text-[13px] font-semibold text-white">{item.title}</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Bán: {formatVnd(item.listed_price)} · Vốn:{' '}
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
              )}
            </div>
          </>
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
            {selectedItem.images.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {selectedItem.images.map((img) => (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={img.id}
                    src={img.url}
                    alt={selectedItem.title}
                    className="h-36 w-36 shrink-0 rounded-[14px] object-cover"
                  />
                ))}
              </div>
            )}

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
