export interface DiscountCandidate {
  id: string;
  title: string | null;
  listed_price: number | null;
  purchase_price?: number | null;
  condition_percent?: number | null;
  quantity?: number | null;
  created_at?: string | null;
  attributes?: Record<string, unknown> | null;
}

export interface DiscountAllocation {
  id: string;
  title: string;
  quantity: number;
  originalPrice: number;
  newPrice: number;
  discountPercent: number;
  purchasePrice: number;
  usedEstimatedCost: boolean;
  weightReason: string;
}

export interface BreakEvenPlan {
  targetCostPercent: number;
  totalCostVnd: number;
  estimatedCostCount: number;
  targetRevenueVnd: number;
  currentProjectedRevenueVnd: number;
  plannedRevenueVnd: number;
  totalSavingsVnd: number;
  avgDiscountPercent: number;
  alreadyBelowTarget: boolean;
  items: DiscountAllocation[];
}

export interface BreakEvenOptions {
  targetCostPercent: number; // e.g. 80 for 80% of cost, 100 for break-even
  minDiscountPercent?: number; // default 5
  maxDiscountPercent?: number; // default 60
  nowMs?: number;
}

export function isPromoActive(attributes?: Record<string, unknown> | null, nowMs = Date.now()): boolean {
  if (!attributes) return false;
  const expiresAt = typeof attributes.promo_expires_at === 'string' ? attributes.promo_expires_at : null;
  const orig = typeof attributes.promo_original_price === 'number' ? attributes.promo_original_price : null;
  if (!expiresAt || !orig || orig <= 0) return false;
  const expMs = Date.parse(expiresAt);
  return Number.isFinite(expMs) && expMs > nowMs;
}

export function getBaseOriginalPrice(item: DiscountCandidate): number {
  const attrs = item.attributes ?? {};
  if (typeof attrs.promo_original_price === 'number' && attrs.promo_original_price > 0) {
    return attrs.promo_original_price;
  }
  return item.listed_price ?? 0;
}

function roundToVndStep(price: number): number {
  if (price <= 0) return 0;
  const step = price >= 500_000 ? 5_000 : 1_000;
  return Math.max(step, Math.round(price / step) * step);
}

/**
 * Computes differentiated per-item discounts so total projected revenue
 * matches `targetCostPercent`% of total inventory cost basis.
 */
export function computeBreakEvenDiscounts(
  candidates: DiscountCandidate[],
  options: BreakEvenOptions
): BreakEvenPlan {
  const nowMs = options.nowMs ?? Date.now();
  const targetCostPercent = Math.max(20, Math.min(200, Math.round(options.targetCostPercent)));
  const minPct = Math.max(0, options.minDiscountPercent ?? 5);
  const maxPct = Math.min(80, options.maxDiscountPercent ?? 60);

  const eligible = candidates
    .map((c) => {
      const originalPrice = getBaseOriginalPrice(c);
      const qty = Math.max(1, c.quantity ?? 1);
      const rawCost =
        typeof c.purchase_price === 'number' && c.purchase_price > 0
          ? c.purchase_price
          : typeof c.attributes?.purchase_price === 'number' &&
              (c.attributes.purchase_price as number) > 0
            ? (c.attributes.purchase_price as number)
            : 0;
      const usedEstimatedCost = rawCost <= 0;
      const purchasePrice = usedEstimatedCost ? Math.round(originalPrice * 0.65) : rawCost;

      const createdMs = c.created_at ? Date.parse(c.created_at) : NaN;
      const daysInStock = Number.isFinite(createdMs)
        ? Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000))
        : 0;

      return {
        id: c.id,
        title: c.title?.trim() || 'Sản phẩm chưa đặt tên',
        originalPrice,
        qty,
        purchasePrice,
        usedEstimatedCost,
        condition: c.condition_percent ?? 90,
        daysInStock,
      };
    })
    .filter((item) => item.originalPrice > 0);

  const totalCostVnd = eligible.reduce((s, i) => s + i.purchasePrice * i.qty, 0);
  const estimatedCostCount = eligible.filter((i) => i.usedEstimatedCost).length;
  const currentProjectedRevenueVnd = eligible.reduce((s, i) => s + i.originalPrice * i.qty, 0);
  const targetRevenueVnd = Math.round(totalCostVnd * (targetCostPercent / 100));

  if (eligible.length === 0 || currentProjectedRevenueVnd <= targetRevenueVnd) {
    return {
      targetCostPercent,
      totalCostVnd,
      estimatedCostCount,
      targetRevenueVnd,
      currentProjectedRevenueVnd,
      plannedRevenueVnd: currentProjectedRevenueVnd,
      totalSavingsVnd: 0,
      avgDiscountPercent: 0,
      alreadyBelowTarget: eligible.length > 0,
      items: eligible.map((i) => ({
        id: i.id,
        title: i.title,
        quantity: i.qty,
        originalPrice: i.originalPrice,
        newPrice: i.originalPrice,
        discountPercent: 0,
        purchasePrice: i.purchasePrice,
        usedEstimatedCost: i.usedEstimatedCost,
        weightReason: 'Đã đạt mục tiêu',
      })),
    };
  }

  // Assign differentiated weights per item
  const weighted = eligible.map((item) => {
    const reasons: string[] = [];
    let weight = 1.0;

    // 1. Inventory age: older items get higher discount weight
    if (item.daysInStock >= 30) {
      weight += 0.45;
      reasons.push(`Tồn ${item.daysInStock} ngày`);
    } else if (item.daysInStock >= 14) {
      weight += 0.25;
      reasons.push(`Tồn ${item.daysInStock} ngày`);
    }

    // 2. Condition: lower condition gets higher discount weight
    if (item.condition < 85) {
      weight += 0.25;
      reasons.push(`Độ mới ${item.condition}%`);
    }

    // 3. Margin headroom: higher markup absorbs deeper discount, near-cost gets gentler discount
    const marginRatio = (item.originalPrice - item.purchasePrice) / item.originalPrice;
    if (marginRatio >= 0.4) {
      weight += 0.35;
      reasons.push('Biên lợi nhuận cao');
    } else if (marginRatio <= 0.1) {
      weight *= 0.55;
      reasons.push('Sát giá vốn');
    }

    if (reasons.length === 0) {
      reasons.push('Cân bằng chuẩn');
    }

    return {
      ...item,
      weight,
      weightReason: reasons.slice(0, 2).join(' · '),
    };
  });

  // Binary search for scale factor k so total planned revenue ≈ targetRevenueVnd
  const evalRevenue = (k: number) =>
    weighted.reduce((sum, item) => {
      const pct = Math.max(minPct, Math.min(maxPct, k * item.weight));
      const discounted = roundToVndStep(item.originalPrice * (1 - pct / 100));
      return sum + discounted * item.qty;
    }, 0);

  let lo = 0;
  let hi = 120;
  for (let iter = 0; iter < 28; iter += 1) {
    const mid = (lo + hi) / 2;
    const rev = evalRevenue(mid);
    if (rev > targetRevenueVnd) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const bestK = (lo + hi) / 2;

  const items: DiscountAllocation[] = weighted.map((item) => {
    const rawPct = Math.max(minPct, Math.min(maxPct, bestK * item.weight));
    const newPrice = Math.min(
      item.originalPrice,
      roundToVndStep(item.originalPrice * (1 - rawPct / 100))
    );
    const actualPct = Math.round(((item.originalPrice - newPrice) / item.originalPrice) * 100);
    return {
      id: item.id,
      title: item.title,
      quantity: item.qty,
      originalPrice: item.originalPrice,
      newPrice,
      discountPercent: Math.max(0, actualPct),
      purchasePrice: item.purchasePrice,
      usedEstimatedCost: item.usedEstimatedCost,
      weightReason: item.weightReason,
    };
  });

  const plannedRevenueVnd = items.reduce((s, i) => s + i.newPrice * i.quantity, 0);
  const totalSavingsVnd = Math.max(0, currentProjectedRevenueVnd - plannedRevenueVnd);
  const avgDiscountPercent =
    currentProjectedRevenueVnd > 0
      ? Math.round((totalSavingsVnd / currentProjectedRevenueVnd) * 100)
      : 0;

  return {
    targetCostPercent,
    totalCostVnd,
    estimatedCostCount,
    targetRevenueVnd,
    currentProjectedRevenueVnd,
    plannedRevenueVnd,
    totalSavingsVnd,
    avgDiscountPercent,
    alreadyBelowTarget: false,
    items,
  };
}
