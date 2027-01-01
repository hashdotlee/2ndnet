export interface BatchableProduct {
  id: string;
  created_at?: string | null;
}

export interface ProductBatch {
  id: string;
  label: string;
  count: number;
  newestAt: number;
  oldestAt: number;
  itemIds: Set<string>;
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

  const dated: Array<{ id: string; ts: number }> = [];
  for (const item of products) {
    if (!item.created_at) continue;
    const ts = Date.parse(item.created_at);
    if (Number.isNaN(ts)) continue;
    dated.push({ id: item.id, ts });
  }

  if (dated.length === 0) return [];

  dated.sort((a, b) => b.ts - a.ts);

  const rawBatches: Array<{
    newestAt: number;
    oldestAt: number;
    itemIds: Set<string>;
    dayKey: string;
  }> = [];

  for (const entry of dated) {
    const current = rawBatches[rawBatches.length - 1];
    if (current && current.oldestAt - entry.ts <= gapMs) {
      current.oldestAt = entry.ts;
      current.itemIds.add(entry.id);
    } else {
      rawBatches.push({
        newestAt: entry.ts,
        oldestAt: entry.ts,
        itemIds: new Set([entry.id]),
        dayKey: getLocalDayKey(new Date(entry.ts)),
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
      count: batch.itemIds.size,
      newestAt: batch.newestAt,
      oldestAt: batch.oldestAt,
      itemIds: batch.itemIds,
    };
  });
}
