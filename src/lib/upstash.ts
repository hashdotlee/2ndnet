import { getServerEnv, isUpstashConfigured } from '@/config/env';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

// Lightweight process-local fallback when UPSTASH_REDIS_REST_* is not yet configured in local dev
const localCache = new Map<string, MemoryEntry>();
const MAX_LOCAL_ENTRIES = 500;

function pruneLocalCache() {
  if (localCache.size <= MAX_LOCAL_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of localCache.entries()) {
    if (entry.expiresAt <= now) localCache.delete(k);
  }
  if (localCache.size > MAX_LOCAL_ENTRIES) {
    const firstKey = localCache.keys().next().value;
    if (firstKey) localCache.delete(firstKey);
  }
}

async function runUpstashPipeline(commands: Array<Array<string | number>>): Promise<unknown[] | null> {
  if (!isUpstashConfigured()) return null;
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getServerEnv();
  const baseUrl = UPSTASH_REDIS_REST_URL!.replace(/\/$/, '');

  try {
    const res = await fetch(`${baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN!}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    if (!Array.isArray(data)) return null;
    return data.map((item) => item.result ?? null);
  } catch {
    return null;
  }
}

export async function upstashGetJson<T>(key: string): Promise<T | null> {
  const results = await runUpstashPipeline([['GET', key]]);
  if (results) {
    const raw = results[0];
    if (typeof raw !== 'string' || !raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  const mem = localCache.get(key);
  if (!mem) return null;
  if (mem.expiresAt <= Date.now()) {
    localCache.delete(key);
    return null;
  }
  try {
    return JSON.parse(mem.value) as T;
  } catch {
    return null;
  }
}

export async function upstashSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  const results = await runUpstashPipeline([['SET', key, serialized, 'EX', Math.max(1, ttlSeconds)]]);
  if (results) return;

  pruneLocalCache();
  localCache.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function upstashDel(...keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const results = await runUpstashPipeline([['DEL', ...keys]]);
  if (!results) {
    keys.forEach((k) => localCache.delete(k));
  }
}

/**
 * Atomically increments a counter in Upstash Redis within a fixed TTL window (1 HTTP pipeline round-trip).
 * Returns the new count after increment.
 */
export async function upstashAtomicIncrement(
  key: string,
  windowSeconds: number
): Promise<number> {
  const results = await runUpstashPipeline([
    ['INCR', key],
    ['EXPIRE', key, Math.max(1, windowSeconds), 'NX'],
  ]);

  if (results && typeof results[0] === 'number') {
    return results[0];
  }

  const now = Date.now();
  const existing = localCache.get(key);
  if (!existing || existing.expiresAt <= now) {
    pruneLocalCache();
    localCache.set(key, { value: '1', expiresAt: now + windowSeconds * 1000 });
    return 1;
  }
  const nextVal = (Number(existing.value) || 0) + 1;
  existing.value = String(nextVal);
  return nextVal;
}
