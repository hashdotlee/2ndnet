export type InventoryStatus = 'in_vault' | 'listed' | 'reserved' | 'sold' | 'archived';

export interface StorageZone {
  id: string;
  code: string;
  name: string;
  description?: string | null;
}

export interface InventoryItemRecord {
  id: string;
  short_code: string;
  title: string;
  brand: string | null;
  category_slug: string | null;
  item_family: string | null;
  zone_code: string | null;
  inventory_status: InventoryStatus;
  sale_status: 'available' | 'reserved' | 'sold';
  is_precious: boolean;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  sold_price: number | null;
  cost_price: number | null;
  cost_notes: string | null;
  quantity: number;
  inbound_at: string;
  outbound_at: string | null;
  image_url: string | null;
  images: Array<{ id: string; url: string }>;
  attributes: Record<string, string | number | string[]>;
}

export interface InventoryStatsSummary {
  totalItems: number;
  inVaultCount: number;
  listedCount: number;
  preciousCount: number;
  soldCount: number;
  totalCostVnd: number;
  totalListedValueVnd: number;
  missingCostCount: number;
  missingZoneCount: number;
  inboundThisMonth: number;
  outboundThisMonth: number;
}

export interface ProactiveAlert {
  id: string;
  kind: 'missing_cost' | 'missing_zone' | 'stale_stock';
  label: string;
  count: number;
  prompt: string;
}

export type InventoryCommandType =
  | 'create_quick_product'
  | 'upsert_zones'
  | 'assign_zone'
  | 'set_cost_prices'
  | 'allocate_receipt_cost'
  | 'update_prices'
  | 'set_price_by_margin'
  | 'set_inventory_status'
  | 'bulk_sell_except_precious'
  | 'toggle_precious'
  | 'update_item_fields'
  | 'delete_products'
  | 'reveal_cost_report';

export interface InventoryCommand {
  type: InventoryCommandType;
  summary: string;
  productIds?: string[];
  params?: Record<string, unknown>;
}

export type GuardrailLevel = 'auto' | 'confirm' | 'pin_required' | 'blocked';

export interface PendingCommandEnvelope {
  command: InventoryCommand;
  level: Exclude<GuardrailLevel, 'auto'>;
  affectedCount: number;
  reason: string;
}

export function normalizeInventoryStatus(row: {
  inventory_status?: string | null;
  sale_status?: string | null;
  attributes?: Record<string, unknown> | null;
}): InventoryStatus {
  const explicit = row.inventory_status ?? (row.attributes?.inventory_status as string | undefined);
  if (
    explicit === 'in_vault' ||
    explicit === 'listed' ||
    explicit === 'reserved' ||
    explicit === 'sold' ||
    explicit === 'archived'
  ) {
    return explicit;
  }
  if (row.sale_status === 'sold') return 'sold';
  if (row.sale_status === 'reserved') return 'reserved';
  return 'listed';
}

export function computeInventoryStats(
  items: InventoryItemRecord[],
  now: Date = new Date()
): InventoryStatsSummary {
  const curMonth = now.getMonth();
  const curYear = now.getFullYear();

  let inVaultCount = 0;
  let listedCount = 0;
  let preciousCount = 0;
  let soldCount = 0;
  let totalCostVnd = 0;
  let totalListedValueVnd = 0;
  let missingCostCount = 0;
  let missingZoneCount = 0;
  let inboundThisMonth = 0;
  let outboundThisMonth = 0;

  for (const item of items) {
    const qty = Math.max(1, item.quantity || 1);
    if (item.inventory_status === 'in_vault') inVaultCount += 1;
    if (item.inventory_status === 'listed' || item.inventory_status === 'reserved') listedCount += 1;
    if (item.inventory_status === 'sold') soldCount += 1;
    if (item.is_precious) preciousCount += 1;

    if (item.inventory_status !== 'sold' && item.inventory_status !== 'archived') {
      if (item.cost_price !== null && item.cost_price >= 0) {
        totalCostVnd += item.cost_price * qty;
      } else {
        missingCostCount += 1;
      }
      if (!item.zone_code) missingZoneCount += 1;
      if (item.listed_price && item.listed_price > 0) {
        totalListedValueVnd += item.listed_price * qty;
      }
    }

    const inDate = new Date(item.inbound_at);
    if (!Number.isNaN(inDate.getTime()) && inDate.getMonth() === curMonth && inDate.getFullYear() === curYear) {
      inboundThisMonth += 1;
    }
    if (item.outbound_at) {
      const outDate = new Date(item.outbound_at);
      if (!Number.isNaN(outDate.getTime()) && outDate.getMonth() === curMonth && outDate.getFullYear() === curYear) {
        outboundThisMonth += 1;
      }
    }
  }

  return {
    totalItems: items.length,
    inVaultCount,
    listedCount,
    preciousCount,
    soldCount,
    totalCostVnd,
    totalListedValueVnd,
    missingCostCount,
    missingZoneCount,
    inboundThisMonth,
    outboundThisMonth,
  };
}

export interface InboundLotGroup {
  id: string;
  label: string;
  startedAt: string;
  endedAt: string;
  items: InventoryItemRecord[];
  totalCostVnd: number;
  totalListedVnd: number;
  hasReceipt: boolean;
}

export interface WarehouseHealthReport {
  scorePercent: number;
  totalActive: number;
  missingCost: InventoryItemRecord[];
  missingZone: InventoryItemRecord[];
  missingPrice: InventoryItemRecord[];
  missingDimensions: InventoryItemRecord[];
}

/**
 * Automatically groups items whose inbound timestamps are close to each other
 * (within `windowMinutes`, default 120 min) into logical Inbound Lots (Lô hàng).
 */
export function groupItemsIntoLots(
  items: InventoryItemRecord[],
  windowMinutes = 120
): InboundLotGroup[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort(
    (a, b) => new Date(b.inbound_at).getTime() - new Date(a.inbound_at).getTime()
  );

  const windowMs = windowMinutes * 60 * 1000;
  const groups: InventoryItemRecord[][] = [];

  for (const item of sorted) {
    const t = new Date(item.inbound_at).getTime();
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup) {
      groups.push([item]);
      continue;
    }
    const prevTime = new Date(lastGroup[lastGroup.length - 1]!.inbound_at).getTime();
    if (Math.abs(prevTime - t) <= windowMs) {
      lastGroup.push(item);
    } else {
      groups.push([item]);
    }
  }

  return groups.map((grp, idx) => {
    const newest = grp[0]!.inbound_at;
    const oldest = grp[grp.length - 1]!.inbound_at;
    const d = new Date(newest);
    const dayStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return {
      id: `lot_${idx + 1}_${newest.slice(0, 13)}`,
      label: `Lô ${dayStr} · ${timeStr}`,
      startedAt: oldest,
      endedAt: newest,
      items: grp,
      totalCostVnd: grp.reduce((s, i) => s + (i.cost_price ?? 0) * Math.max(1, i.quantity), 0),
      totalListedVnd: grp.reduce((s, i) => s + (i.listed_price ?? 0) * Math.max(1, i.quantity), 0),
      hasReceipt: grp.some((i) => Boolean(i.cost_notes?.toLowerCase().includes('biên lai'))),
    };
  });
}

export function computeWarehouseHealth(items: InventoryItemRecord[]): WarehouseHealthReport {
  const active = items.filter(
    (i) => i.inventory_status !== 'sold' && i.inventory_status !== 'archived'
  );
  const missingCost = active.filter((i) => i.cost_price === null);
  const missingZone = active.filter((i) => !i.zone_code);
  const missingPrice = active.filter((i) => !i.listed_price || i.listed_price <= 0);
  const missingDimensions = active.filter(
    (i) => !i.attributes?.dim_width_cm && !i.attributes?.dim_height_cm
  );

  const totalChecks = Math.max(1, active.length * 3);
  const filledChecks =
    totalChecks - missingCost.length - missingZone.length - missingPrice.length;
  const scorePercent =
    active.length === 0 ? 100 : Math.max(0, Math.min(100, Math.round((filledChecks / totalChecks) * 100)));

  return {
    scorePercent,
    totalActive: active.length,
    missingCost,
    missingZone,
    missingPrice,
    missingDimensions,
  };
}

export function buildProactiveAlerts(stats: InventoryStatsSummary): ProactiveAlert[] {
  const alerts: ProactiveAlert[] = [];
  if (stats.missingCostCount > 0) {
    alerts.push({
      id: 'missing_cost',
      kind: 'missing_cost',
      label: `${stats.missingCostCount} món thiếu giá vốn`,
      count: stats.missingCostCount,
      prompt: '/suckhoe',
    });
  }
  if (stats.missingZoneCount > 0) {
    alerts.push({
      id: 'missing_zone',
      kind: 'missing_zone',
      label: `${stats.missingZoneCount} món chưa gán khu`,
      count: stats.missingZoneCount,
      prompt: '/suckhoe',
    });
  }
  return alerts;
}
