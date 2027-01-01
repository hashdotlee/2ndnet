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
  desiredMarginPercent: number;
  totalMarketValueVnd: number;
  totalSuggestedRevenueVnd: number;
  totalProfitVnd: number;
  actualMarginPercent: number;
  avgDiscountVsMarketPercent: number;
  exceedsMarket: boolean;
  items: BalancedItemResult[];
}

export const MARGIN_PRESETS = [20, 35, 50, 80] as const;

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
 * Balances selling prices for items in selected batches based on:
 * 1. Total batch purchase cost (`batchCostVnd`)
 * 2. Each item's market reference price (weighted proportionally)
 * 3. Desired profit margin (`desiredMarginPercent`, e.g., 35 = +35% over batch cost)
 */
export function calculateBatchPriceBalance(
  items: BalanceableItem[],
  batchCostVnd: number,
  desiredMarginPercent: number
): BatchBalanceSummary {
  const safeCost = Math.max(0, Math.round(batchCostVnd));
  const safeMargin = Math.max(0, Math.min(500, Math.round(desiredMarginPercent)));

  if (items.length === 0) {
    return {
      batchCostVnd: safeCost,
      desiredMarginPercent: safeMargin,
      totalMarketValueVnd: 0,
      totalSuggestedRevenueVnd: 0,
      totalProfitVnd: -safeCost,
      actualMarginPercent: 0,
      avgDiscountVsMarketPercent: 0,
      exceedsMarket: false,
      items: [],
    };
  }

  const rawPrices = items.map((item) => estimateRawMarketPrice(item));
  const knownPrices = rawPrices.filter((p): p is number => p !== null && p > 0);
  const fallbackBase =
    knownPrices.length > 0
      ? Math.round(knownPrices.reduce((acc, v) => acc + v, 0) / knownPrices.length)
      : safeCost > 0
        ? Math.round((safeCost / items.length) * (1 + safeMargin / 100))
        : 100_000;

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

  // Target revenue = batchCost * (1 + desiredMargin%), or 80% of market if batchCost is not entered yet
  const targetRevenue =
    safeCost > 0
      ? Math.round(safeCost * (1 + safeMargin / 100))
      : Math.round(totalMarketValueVnd * 0.8);

  const results: BalancedItemResult[] = resolvedItems.map(({ item, marketPriceVnd, hasRef }) => {
    const weight =
      totalMarketValueVnd > 0 ? marketPriceVnd / totalMarketValueVnd : 1 / items.length;
    const allocatedCostVnd = Math.round(safeCost * weight);
    const suggestedPriceVnd = roundNiceVnd(targetRevenue * weight);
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
  const actualMarginPercent = safeCost > 0 ? Math.round((totalProfitVnd / safeCost) * 100) : 0;
  const avgDiscountVsMarketPercent =
    totalMarketValueVnd > 0
      ? Math.round(((totalMarketValueVnd - totalSuggestedRevenueVnd) / totalMarketValueVnd) * 100)
      : 0;

  return {
    batchCostVnd: safeCost,
    desiredMarginPercent: safeMargin,
    totalMarketValueVnd,
    totalSuggestedRevenueVnd,
    totalProfitVnd,
    actualMarginPercent,
    avgDiscountVsMarketPercent,
    exceedsMarket: totalMarketValueVnd > 0 && totalSuggestedRevenueVnd > totalMarketValueVnd,
    items: results,
  };
}
