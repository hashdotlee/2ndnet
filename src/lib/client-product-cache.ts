import type { AttributeDefinition } from '@/schemas/category.schema';

export interface CachedProductDetail<TProduct = Record<string, unknown>> {
  product: TProduct;
  definitions: AttributeDefinition[];
  cachedAt: number;
}

const memoryStore = new Map<string, CachedProductDetail>();
const inflightRequests = new Map<string, Promise<CachedProductDetail | null>>();
const STALE_AFTER_MS = 90_000; // 90s fresh window before silent background refresh
const MAX_ENTRIES = 120;

function pruneStore() {
  if (memoryStore.size <= MAX_ENTRIES) return;
  const oldestKey = memoryStore.keys().next().value;
  if (oldestKey) memoryStore.delete(oldestKey);
}

export function getCachedProductDetail<TProduct = Record<string, unknown>>(
  productId: string
): CachedProductDetail<TProduct> | null {
  const entry = memoryStore.get(productId);
  return (entry as CachedProductDetail<TProduct> | undefined) ?? null;
}

export function isProductCacheStale(entry: { cachedAt: number }): boolean {
  return Date.now() - entry.cachedAt > STALE_AFTER_MS;
}

export function setCachedProductDetail<TProduct = Record<string, unknown>>(
  productId: string,
  product: TProduct,
  definitions?: AttributeDefinition[]
): void {
  const prev = memoryStore.get(productId);
  pruneStore();
  memoryStore.set(productId, {
    product: product as Record<string, unknown>,
    definitions: definitions ?? prev?.definitions ?? [],
    cachedAt: Date.now(),
  });
}

export function evictCachedProductDetail(productId?: string): void {
  if (!productId) {
    memoryStore.clear();
    return;
  }
  memoryStore.delete(productId);
}

export async function fetchAndCacheProductDetail<TProduct = Record<string, unknown>>(
  productId: string
): Promise<CachedProductDetail<TProduct> | null> {
  const existingInflight = inflightRequests.get(productId);
  if (existingInflight) {
    return (await existingInflight) as CachedProductDetail<TProduct> | null;
  }

  const req = fetch(`/api/products/${productId}`)
    .then((r) => r.json())
    .then(
      (json: {
        ok?: boolean;
        product?: Record<string, unknown>;
        schema?: { attribute_definitions?: AttributeDefinition[] } | null;
      }) => {
        if (!json.ok || !json.product) return null;
        const defs = json.schema?.attribute_definitions ?? [];
        setCachedProductDetail(productId, json.product, defs);
        return memoryStore.get(productId) ?? null;
      }
    )
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(productId);
    });

  inflightRequests.set(productId, req);
  return (await req) as CachedProductDetail<TProduct> | null;
}

export function prefetchProductDetail(productId: string): void {
  const cached = memoryStore.get(productId);
  if (cached && !isProductCacheStale(cached)) return;
  void fetchAndCacheProductDetail(productId);
}
