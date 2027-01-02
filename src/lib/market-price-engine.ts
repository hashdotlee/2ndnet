import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export type ConditionBucket = '95-100' | '85-94' | 'under-85';
export type PriceConfidence = 'high' | 'medium' | 'low';
export type MarketPriceSourceType = 'sold_internal' | 'listed_internal' | 'web_comp';

export interface RawPriceSource {
  platform: string;
  title: string;
  price: number;
  url?: string;
}

export interface PriceDistributionStats {
  sampleCount: number;
  p25: number;
  median: number;
  p75: number;
  confidence: PriceConfidence;
  cleanedSources: RawPriceSource[];
}

export interface InternalMarketComps {
  sampleCount: number;
  soldCount: number;
  p25: number;
  median: number;
  p75: number;
  avgDaysToSell: number | null;
}

const ACCESSORY_KEYWORDS = [
  'ốp lưng',
  'op lung',
  'cường lực',
  'cuong luc',
  'dây sạc',
  'day sac',
  'cáp sạc',
  'cap sac',
  'củ sạc',
  'cu sac',
  'hộp rỗng',
  'hop rong',
  'vỏ hộp',
  'vo hop',
  'xác máy',
  'xac may',
  'lỗi main',
  'loi main',
  'linh kiện',
  'linh kien',
  'dây đeo',
  'day deo',
  'phụ kiện',
  'phu kien',
];

const FILLER_PHRASES = [
  'pass nhanh',
  'pass gap',
  'thanh ly',
  'sieu moi',
  'nhu moi',
  'likenew',
  'like new',
  'fullbox',
  'full box',
  'gia re',
  'chinh hang',
  'hang hieu',
  'do cu',
  '2nd',
  'secondhand',
  'used',
];

function stripDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Builds a deterministic, normalized product fingerprint key for comp lookups.
 * Strips Vietnamese sales filler phrases so "Pass nhanh Sony WH-1000XM4 siêu mới"
 * maps cleanly to "sony-wh-1000xm4".
 */
export function normalizeProductKey(input: {
  brand?: string | null;
  title?: string | null;
  modelCode?: string | null;
}): string {
  const brand =
    input.brand && input.brand.trim().toLowerCase() !== 'không rõ' ? input.brand.trim() : '';
  const raw = [brand, input.modelCode ?? '', input.title ?? ''].filter(Boolean).join(' ');
  let clean = stripDiacritics(raw).toLowerCase();

  for (const phrase of FILLER_PHRASES) {
    clean = clean.replace(new RegExp(`\\b${phrase}\\b`, 'g'), ' ');
  }

  const tokens = clean
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  // Deduplicate consecutive/repeated tokens (e.g. brand already inside title)
  const deduped: string[] = [];
  for (const token of tokens) {
    if (!deduped.includes(token)) {
      deduped.push(token);
    }
  }

  return deduped.slice(0, 6).join('-') || 'unknown-item';
}

export function resolveConditionBucket(conditionPercent?: number | null): ConditionBucket {
  const cond = conditionPercent ?? 90;
  if (cond >= 95) return '95-100';
  if (cond >= 85) return '85-94';
  return 'under-85';
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  const lowerVal = sorted[lower] ?? 0;
  const upperVal = sorted[upper] ?? lowerVal;
  if (lower === upper) return Math.round(lowerVal);
  return Math.round(lowerVal + (upperVal - lowerVal) * (idx - lower));
}

/**
 * Filters out accessory/junk listings and extreme price outliers, then computes
 * P25 / Median / P75 and a confidence score.
 */
export function filterAndAnalyzePriceSources(
  sources: RawPriceSource[],
  targetTitle: string
): PriceDistributionStats {
  const normalizedTarget = stripDiacritics(targetTitle).toLowerCase();

  // 1. Remove zero prices & accessory mismatches (unless target itself is an accessory)
  const relevant = sources.filter((src) => {
    if (!src.price || src.price <= 0) return false;
    const normTitle = stripDiacritics(src.title).toLowerCase();
    for (const kw of ACCESSORY_KEYWORDS) {
      const normKw = stripDiacritics(kw).toLowerCase();
      if (normTitle.includes(normKw) && !normalizedTarget.includes(normKw)) {
        return false;
      }
    }
    return true;
  });

  if (relevant.length === 0) {
    return {
      sampleCount: 0,
      p25: 0,
      median: 0,
      p75: 0,
      confidence: 'low',
      cleanedSources: [],
    };
  }

  // 2. First-pass median to reject extreme outliers (<30% or >250% of median)
  const initialSorted = relevant.map((s) => s.price).sort((a, b) => a - b);
  const roughMedian = percentile(initialSorted, 0.5);

  const cleanedSources =
    relevant.length >= 3 && roughMedian > 0
      ? relevant.filter((s) => s.price >= roughMedian * 0.3 && s.price <= roughMedian * 2.5)
      : relevant;

  const finalSources = cleanedSources.length > 0 ? cleanedSources : relevant;
  const sortedPrices = finalSources.map((s) => s.price).sort((a, b) => a - b);

  const p25 = percentile(sortedPrices, 0.25);
  const median = percentile(sortedPrices, 0.5);
  const p75 = percentile(sortedPrices, 0.75);

  const confidence: PriceConfidence =
    finalSources.length >= 5 ? 'high' : finalSources.length >= 2 ? 'medium' : 'low';

  return {
    sampleCount: finalSources.length,
    p25,
    median,
    p75,
    confidence,
    cleanedSources: finalSources,
  };
}

/**
 * Looks up recent (90-day) anonymous internal market comps from `market_price_points`.
 */
export async function lookupInternalMarketComps(input: {
  normalizedKey: string;
  conditionBucket: ConditionBucket;
}): Promise<InternalMarketComps | null> {
  try {
    const supabase = createSupabaseAdminClient();
    const sinceIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('market_price_points')
      .select('listed_price, sold_price, days_to_sell, source')
      .eq('normalized_key', input.normalizedKey)
      .gte('observed_at', sinceIso)
      .order('observed_at', { ascending: false })
      .limit(50);

    if (error || !data || data.length === 0) return null;

    const prices: number[] = [];
    let soldCount = 0;
    const daysList: number[] = [];

    for (const row of data as Array<{
      listed_price: number | null;
      sold_price: number | null;
      days_to_sell: number | null;
      source: MarketPriceSourceType;
    }>) {
      if (row.sold_price && row.sold_price > 0) {
        // Weight sold prices 2x by adding twice into the empirical distribution
        prices.push(row.sold_price, row.sold_price);
        soldCount += 1;
        if (typeof row.days_to_sell === 'number' && row.days_to_sell >= 0) {
          daysList.push(row.days_to_sell);
        }
      } else if (row.listed_price && row.listed_price > 0) {
        prices.push(row.listed_price);
      }
    }

    if (prices.length === 0) return null;

    prices.sort((a, b) => a - b);
    const avgDaysToSell =
      daysList.length > 0
        ? Math.round(daysList.reduce((acc, d) => acc + d, 0) / daysList.length)
        : null;

    return {
      sampleCount: data.length,
      soldCount,
      p25: percentile(prices, 0.25),
      median: percentile(prices, 0.5),
      p75: percentile(prices, 0.75),
      avgDaysToSell,
    };
  } catch {
    return null;
  }
}

/**
 * Records an anonymous market price observation (best-effort, never blocks user flow).
 */
export async function recordMarketPricePoint(input: {
  categorySlug?: string | null;
  brand?: string | null;
  title?: string | null;
  conditionPercent?: number | null;
  listedPrice?: number | null;
  soldPrice?: number | null;
  daysToSell?: number | null;
  source: MarketPriceSourceType;
}): Promise<void> {
  try {
    const normalizedKey = normalizeProductKey({
      brand: input.brand,
      title: input.title,
    });
    if (normalizedKey === 'unknown-item') return;

    const supabase = createSupabaseAdminClient();
    await supabase.from('market_price_points').insert({
      category_slug: input.categorySlug || 'other',
      brand: input.brand && input.brand !== 'Không rõ' ? input.brand : null,
      normalized_key: normalizedKey,
      condition_bucket: resolveConditionBucket(input.conditionPercent),
      listed_price: input.listedPrice && input.listedPrice > 0 ? Math.round(input.listedPrice) : null,
      sold_price: input.soldPrice && input.soldPrice > 0 ? Math.round(input.soldPrice) : null,
      days_to_sell:
        typeof input.daysToSell === 'number' && input.daysToSell >= 0
          ? Math.round(input.daysToSell)
          : null,
      source: input.source,
    });
  } catch {
    // Non-fatal: table may not be migrated yet in local dev
  }
}
