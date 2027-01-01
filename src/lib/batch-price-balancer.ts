export type PricingStrategyId = 'fast_turn' | 'balanced' | 'max_profit';

export interface PricingStrategyPreset {
  id: PricingStrategyId;
  label: string;
  description: string;
  /** Target discount below market reference price (e.g., 0.20 = 20% cheaper than market). */
  marketDiscount: number;
}

export const PRICING_STRATEGIES: PricingStrategyPreset[] = [
  {
    id: 'fast_turn',
    label: 'Siêu rẻ (-30%)',
    description: 'Xả hàng cực nhanh, rẻ hơn ~30% thị trường',
    marketDiscount: 0.3,
  },
  {
    id: 'balanced',
    label: 'Tối ưu (-20%)',
    description: 'Lợi nhuận cao nhưng vẫn rất rẻ so với thị trường',
    marketDiscount: 0.2,
  },
  {
    id: 'max_profit',
    label: 'Lãi cao (-12%)',
    description: 'Tối đa biên lợi nhuận, vẫn thấp hơn giá thị trường',
    marketDiscount: 0.12,
  },
];

export interface BalanceableItem {
  id: string;
  title: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  condition_percent?: number | null;
  sale_status?: 'draft' | 'available' | 'reserved' | 'sold';
}

export interface BalancedItemResult {
  id: string;
  title: string;
  marketPriceVnd: number;
  currentPriceVnd: number;
  suggestedPriceVnd: number;
  allocatedCostVnd: number;
  profitVnd: number;
  discountVsMarketPercent: number;
  hasMarketReference: boolean;
}

export interface BatchBalanceSummary {
  batchCostVnd: number;
  totalMarketValueVnd: number;
  totalSuggestedRevenueVnd: number;
  totalProfitVnd: number;
  roiPercent: number;
  avgDiscountVsMarketPercent: number;
  isBelowCost: boolean;
  items: BalancedItemResult[];
}

/**
 * Rounds a VND price to a clean, buyer-friendly number.
 */
export function roundNiceVnd(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount < 50_000) {
    return Math.max(1_000, Math.round(amount / 1_000) * 1_000);
  }
  if (amount < 200_000) {
    return Math.round(amount / 5_000) * 5_000;
  }
  if (amount < 2_000_000) {
    return Math.round(amount / 10_000) * 10_000;
  }
  return Math.round(amount / 50_000) * 50_000;
}

function estimateRawMarketPrice(item: BalanceableItem): number | null {
  const min = item.suggested_price_min && item.suggested_price_min > 0 ? item.suggested_price_min : 0;
  const max = item.suggested_price_max && item.suggested_price_max > 0 ? item.suggested_price_max : 0;
  if (min > 0 && max >= min) {
    return Math.round((min + max) / 2);
  }
  if (min > 0) return min;
  if (max > 0) return max;
  if (item.listed_price && item.listed_price > 0) return item.listed_price;
  return null;
}

/**
 * Automatically balances selling prices for every item in a batch:
 * - Uses each item's AI market price reference (or fallback estimate) weighted by condition.
 * - Prices each item right at the competitive sweet spot below market (maximizing profit
 *   while remaining noticeably cheaper than market).
 * - Allocates the batch purchase cost proportionally by market value so per-item profit is clear.
 */
export function calculateBatchPriceBalance(
  items: BalanceableItem[],
  batchCostVnd: number,
  strategyId: PricingStrategyId = 'balanced'
): BatchBalanceSummary {
  const safeCost = Math.max(0, Math.round(batchCostVnd));
  if (items.length === 0) {
    return {
      batchCostVnd: safeCost,
      totalMarketValueVnd: 0,
      totalSuggestedRevenueVnd: 0,
      totalProfitVnd: -safeCost,
      roiPercent: 0,
      avgDiscountVsMarketPercent: 0,
      isBelowCost: safeCost > 0,
      items: [],
    };
  }

  const preset =
    PRICING_STRATEGIES.find((s) => s.id === strategyId) ?? {
      id: 'balanced' as const,
      label: 'Tối ưu (-20%)',
      description: 'Lợi nhuận cao nhưng vẫn rất rẻ so với thị trường',
      marketDiscount: 0.2,
    };

  const rawPrices = items.map((item) => estimateRawMarketPrice(item));
  const knownPrices = rawPrices.filter((p): p is number => p !== null && p > 0);
  const fallbackBase =
    knownPrices.length > 0
      ? Math.round(knownPrices.reduce((acc, v) => acc + v, 0) / knownPrices.length)
      : safeCost > 0
        ? Math.round((safeCost / items.length) * 1.6)
        : 100_000;

  // Resolve market price for every item (using condition-weighted fallback if missing)
  const resolvedItems = items.map((item, idx) => {
    const raw = rawPrices[idx] ?? null;
    if (raw !== null && raw > 0) {
      return { item, marketPriceVnd: raw, hasRef: true };
    }
    const cond = item.condition_percent ?? 85;
    const condFactor = Math.max(0.6, Math.min(1.15, cond / 85));
    return { item, marketPriceVnd: roundNiceVnd(fallbackBase * condFactor), hasRef: false };
  });

  const totalMarketValueVnd = resolvedItems.reduce((acc, r) => acc + r.marketPriceVnd, 0);

  // Target price = market * (1 - discount), adjusted slightly by condition if very worn
  const targetMultiplier = 1 - preset.marketDiscount;
  const results: BalancedItemResult[] = resolvedItems.map(({ item, marketPriceVnd, hasRef }) => {
    const cond = item.condition_percent ?? 90;
    // Slight extra discount (up to 5%) for lower condition (<80%), tiny boost (up to 2%) for like-new (>=95%)
    const condNudge = cond >= 95 ? 0.02 : cond < 80 ? -0.05 : 0;
    const effectiveMultiplier = Math.max(0.55, Math.min(0.92, targetMultiplier + condNudge));
    const suggestedPriceVnd = roundNiceVnd(marketPriceVnd * effectiveMultiplier);

    const weight =
      totalMarketValueVnd > 0 ? marketPriceVnd / totalMarketValueVnd : 1 / items.length;
    const allocatedCostVnd = Math.round(safeCost * weight);
    const profitVnd = suggestedPriceVnd - allocatedCostVnd;
    const discountVsMarketPercent =
      marketPriceVnd > 0
        ? Math.round(((marketPriceVnd - suggestedPriceVnd) / marketPriceVnd) * 100)
        : 0;

    return {
      id: item.id,
      title: item.title?.trim() || 'Sản phẩm chưa đặt tên',
      marketPriceVnd,
      currentPriceVnd: item.listed_price ?? 0,
      suggestedPriceVnd,
      allocatedCostVnd,
      profitVnd,
      discountVsMarketPercent,
      hasMarketReference: hasRef,
    };
  });

  const totalSuggestedRevenueVnd = results.reduce((acc, r) => acc + r.suggestedPriceVnd, 0);
  const totalProfitVnd = totalSuggestedRevenueVnd - safeCost;
  const roiPercent = safeCost > 0 ? Math.round((totalProfitVnd / safeCost) * 100) : 0;
  const avgDiscountVsMarketPercent =
    totalMarketValueVnd > 0
      ? Math.round(((totalMarketValueVnd - totalSuggestedRevenueVnd) / totalMarketValueVnd) * 100)
      : 0;

  return {
    batchCostVnd: safeCost,
    totalMarketValueVnd,
    totalSuggestedRevenueVnd,
    totalProfitVnd,
    roiPercent,
    avgDiscountVsMarketPercent,
    isBelowCost: safeCost > 0 && totalSuggestedRevenueVnd < safeCost,
    items: results,
  };
}
