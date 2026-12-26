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
  | 'upsert_zones'
  | 'assign_zone'
  | 'set_cost_prices'
  | 'allocate_receipt_cost'
  | 'update_prices'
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

export function buildProactiveAlerts(stats: InventoryStatsSummary): ProactiveAlert[] {
  const alerts: ProactiveAlert[] = [];
  if (stats.missingCostCount > 0) {
    alerts.push({
      id: 'missing_cost',
      kind: 'missing_cost',
      label: `${stats.missingCostCount} món thiếu giá vốn`,
      count: stats.missingCostCount,
      prompt: 'Liệt kê các món chưa có giá vốn kèm ngày nhập và chủng loại giúp tôi',
    });
  }
  if (stats.missingZoneCount > 0) {
    alerts.push({
      id: 'missing_zone',
      kind: 'missing_zone',
      label: `${stats.missingZoneCount} món chưa gán khu`,
      count: stats.missingZoneCount,
      prompt: 'Những món nào chưa được gán khu vực trong kho?',
    });
  }
  return alerts;
}
