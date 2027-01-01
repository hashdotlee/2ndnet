export interface BatchableProduct {
  id: string;
  created_at?: string | null;
  listed_price?: number | null;
  suggested_price_min?: number | null;
  images?: Array<{ url: string }>;
}

export interface ProductBatch {
  id: string;
  label: string;
  monthKey: string;
  monthLabel: string;
  count: number;
  totalValueVnd: number;
  previewUrls: string[];
  newestAt: number;
  oldestAt: number;
  itemIds: Set<string>;
}

export interface MonthBatchGroup {
  monthKey: string;
  monthLabel: string;
  batches: ProductBatch[];
  totalValueVnd: number;
  totalCount: number;
}

/**
 * Default maximum time gap between two consecutive posts in the same batch (2 hours).
 * Products posted within this window of each other are grouped into one "lô hàng".
 */
export const DEFAULT_BATCH_GAP_MS = 2 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getLocalDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getLocalMonthKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function formatMonthLabel(date: Date): string {
  return `Tháng ${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function formatDayLabel(date: Date, now: Date): string {
  const dayKey = getLocalDayKey(date);
  const todayKey = getLocalDayKey(now);
  if (dayKey === todayKey) return 'Hôm nay';

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey === getLocalDayKey(yesterday)) return 'Hôm qua';

  const dd = pad2(date.getDate());
  const mm = pad2(date.getMonth() + 1);
  if (date.getFullYear() !== now.getFullYear()) {
    return `${dd}/${mm}/${String(date.getFullYear()).slice(-2)}`;
  }
  return `${dd}/${mm}`;
}

function formatTimeLabel(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function resolveItemValue(item: BatchableProduct): number {
  if (item.listed_price && item.listed_price > 0) return item.listed_price;
  if (item.suggested_price_min && item.suggested_price_min > 0) return item.suggested_price_min;
  return 0;
}

/**
 * Groups products into batches ("lô hàng") based on their posting time (`created_at`).
 * Consecutive products (sorted newest first) whose timestamps are within `gapMs`
 * of each other belong to the same batch.
 */
export function groupProductsIntoBatches<T extends BatchableProduct>(
  products: T[],
  options?: { gapMs?: number; now?: Date }
): ProductBatch[] {
  const gapMs = options?.gapMs ?? DEFAULT_BATCH_GAP_MS;
  const now = options?.now ?? new Date();

  const dated: Array<{ item: T; ts: number }> = [];
  for (const item of products) {
    if (!item.created_at) continue;
    const ts = Date.parse(item.created_at);
    if (Number.isNaN(ts)) continue;
    dated.push({ item, ts });
  }

  if (dated.length === 0) return [];

  dated.sort((a, b) => b.ts - a.ts);

  const rawBatches: Array<{
    newestAt: number;
    oldestAt: number;
    itemIds: Set<string>;
    totalValueVnd: number;
    previewUrls: string[];
    dayKey: string;
  }> = [];

  for (const { item, ts } of dated) {
    const current = rawBatches[rawBatches.length - 1];
    const value = resolveItemValue(item);
    const thumb = item.images?.[0]?.url;

    if (current && current.oldestAt - ts <= gapMs) {
      current.oldestAt = ts;
      current.itemIds.add(item.id);
      current.totalValueVnd += value;
      if (thumb && current.previewUrls.length < 4) {
        current.previewUrls.push(thumb);
      }
    } else {
      rawBatches.push({
        newestAt: ts,
        oldestAt: ts,
        itemIds: new Set([item.id]),
        totalValueVnd: value,
        previewUrls: thumb ? [thumb] : [],
        dayKey: getLocalDayKey(new Date(ts)),
      });
    }
  }

  const dayCounts = new Map<string, number>();
  for (const batch of rawBatches) {
    dayCounts.set(batch.dayKey, (dayCounts.get(batch.dayKey) ?? 0) + 1);
  }

  return rawBatches.map((batch) => {
    const date = new Date(batch.newestAt);
    const dayLabel = formatDayLabel(date, now);
    const multipleOnSameDay = (dayCounts.get(batch.dayKey) ?? 0) > 1;
    const label = multipleOnSameDay ? `${dayLabel} · ${formatTimeLabel(date)}` : dayLabel;

    return {
      id: `batch-${batch.newestAt}`,
      label,
      monthKey: getLocalMonthKey(date),
      monthLabel: formatMonthLabel(date),
      count: batch.itemIds.size,
      totalValueVnd: batch.totalValueVnd,
      previewUrls: batch.previewUrls,
      newestAt: batch.newestAt,
      oldestAt: batch.oldestAt,
      itemIds: batch.itemIds,
    };
  });
}

/**
 * Groups batches into monthly sections (newest month first).
 */
export function groupBatchesByMonth(batches: ProductBatch[]): MonthBatchGroup[] {
  const map = new Map<string, MonthBatchGroup>();
  for (const batch of batches) {
    const existing = map.get(batch.monthKey);
    if (existing) {
      existing.batches.push(batch);
      existing.totalValueVnd += batch.totalValueVnd;
      existing.totalCount += batch.count;
    } else {
      map.set(batch.monthKey, {
        monthKey: batch.monthKey,
        monthLabel: batch.monthLabel,
        batches: [batch],
        totalValueVnd: batch.totalValueVnd,
        totalCount: batch.count,
      });
    }
  }
  return Array.from(map.values());
}
