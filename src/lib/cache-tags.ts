import { revalidateTag } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { upstashDel } from './upstash';

export const SCHEMA_CACHE_TAG = 'schemas:all';
export const SCHEMA_UPSTASH_KEY = 'cache:v1:category_schemas';

export function getStorefrontTag(username: string): string {
  return `storefront:${username.toLowerCase()}`;
}

export function getStorefrontUpstashKey(username: string): string {
  return `cache:v1:storefront:${username.toLowerCase()}`;
}

export async function invalidateSchemaCatalogCache(): Promise<void> {
  await upstashDel(SCHEMA_UPSTASH_KEY);
  try {
    revalidateTag(SCHEMA_CACHE_TAG);
  } catch {
    // ignore outside Next request context
  }
}

export async function invalidateSellerStorefrontCache(
  supabase: SupabaseClient | null,
  sellerId: string,
  knownUsername?: string | null
): Promise<void> {
  let username = knownUsername ?? null;
  if (!username && supabase) {
    const { data } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', sellerId)
      .maybeSingle();
    username = (data as { username?: string } | null)?.username ?? null;
  }

  if (!username) return;
  await upstashDel(getStorefrontUpstashKey(username));
  try {
    revalidateTag(getStorefrontTag(username));
  } catch {
    // ignore outside Next request context
  }
}
