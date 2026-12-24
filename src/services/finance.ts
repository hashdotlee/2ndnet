import { APP_CONFIG } from '@/config/app.config';

export interface FinanceProductRow {
  id: string;
  title: string | null;
  category_slug: string | null;
  sale_status: 'available' | 'reserved' | 'sold';
  listed_price: number | null;
  sold_price: number | null;
  quantity?: number | null;
  sold_at: string | null;
}

export interface FinanceSummary {
  annualRevenueVnd: number;
  monthlyRevenueVnd: number;
  soldCount: number;
  soldTotalVnd: number;
  availableCount: number;
  availableTotalVnd: number;
  reservedCount: number;
  reservedTotalVnd: number;
  taxThresholdVnd: number;
  thresholdPercent: number;
  exceedsThreshold: boolean;
  estimatedTaxVnd: number;
}

export function calculateFinanceSummary(
  rows: FinanceProductRow[],
  taxThresholdVnd: number = APP_CONFIG.tax.annualExemptThresholdVnd,
  now: Date = new Date()
): FinanceSummary {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  let annualRevenueVnd = 0;
  let monthlyRevenueVnd = 0;
  let soldCount = 0;
  let soldTotalVnd = 0;
  let availableCount = 0;
  let availableTotalVnd = 0;
  let reservedCount = 0;
  let reservedTotalVnd = 0;

  for (const row of rows) {
    const qty = Math.max(1, row.quantity ?? 1);
    if (row.sale_status === 'available') {
      availableCount += 1;
      availableTotalVnd += (row.listed_price ?? 0) * qty;
    }
    if (row.sale_status === 'reserved') {
      reservedCount += 1;
      reservedTotalVnd += (row.listed_price ?? 0) * qty;
    }
    if (row.sale_status === 'sold') {
      soldCount += 1;
      const amount = row.sold_price ?? row.listed_price ?? 0;
      soldTotalVnd += amount;
      const soldDate = row.sold_at ? new Date(row.sold_at) : now;
      if (soldDate.getFullYear() === currentYear) {
        annualRevenueVnd += amount;
        if (soldDate.getMonth() === currentMonth) {
          monthlyRevenueVnd += amount;
        }
      }
    }
  }

  const safeThreshold = Math.max(1, taxThresholdVnd);
  const thresholdPercent = Math.min(100, Math.round((annualRevenueVnd / safeThreshold) * 100));
  const exceedsThreshold = annualRevenueVnd > safeThreshold;
  const estimatedTaxVnd = exceedsThreshold
    ? Math.round(annualRevenueVnd * APP_CONFIG.tax.combinedRate)
    : 0;

  return {
    annualRevenueVnd,
    monthlyRevenueVnd,
    soldCount,
    soldTotalVnd,
    availableCount,
    availableTotalVnd,
    reservedCount,
    reservedTotalVnd,
    taxThresholdVnd: safeThreshold,
    thresholdPercent,
    exceedsThreshold,
    estimatedTaxVnd,
  };
}

export interface DailyRevenuePoint {
  dateKey: string;
  label: string;
  revenueVnd: number;
  isForecast?: boolean;
}

export function buildDailyRevenueSeries(
  rows: FinanceProductRow[],
  days = 7,
  now: Date = new Date()
): { series: DailyRevenuePoint[]; nextDayForecastVnd: number } {
  const totalsByDay = new Map<string, number>();

  for (const row of rows) {
    if (row.sale_status !== 'sold' || !row.sold_at) continue;
    const d = new Date(row.sold_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const amount = row.sold_price ?? row.listed_price ?? 0;
    totalsByDay.set(key, (totalsByDay.get(key) ?? 0) + amount);
  }

  const history: DailyRevenuePoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    history.push({
      dateKey: key,
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      revenueVnd: totalsByDay.get(key) ?? 0,
    });
  }

  // Weighted moving average (recent days carry higher weight) for next-day forecast
  let weightedSum = 0;
  let weightTotal = 0;
  history.forEach((pt, idx) => {
    const w = idx + 1;
    weightedSum += pt.revenueVnd * w;
    weightTotal += w;
  });
  const nextDayForecastVnd = Math.max(0, Math.round(weightedSum / Math.max(1, weightTotal)));

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const series: DailyRevenuePoint[] = [
    ...history,
    {
      dateKey: 'forecast',
      label: 'Ngày mai',
      revenueVnd: nextDayForecastVnd,
      isForecast: true,
    },
  ];

  return { series, nextDayForecastVnd };
}

function escapeCsv(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFinanceCsv(rows: FinanceProductRow[]): string {
  const header = ['Ngày chốt', 'Tên sản phẩm', 'Danh mục', 'Trạng thái', 'Giá niêm yết (VNĐ)', 'Giá chốt thực tế (VNĐ)'];
  const lines = rows
    .filter((r) => r.sale_status === 'sold')
    .map((r) => [
      r.sold_at ? new Date(r.sold_at).toLocaleDateString('vi-VN') : '',
      r.title ?? '',
      r.category_slug ?? '',
      'Đã bán',
      r.listed_price ?? 0,
      r.sold_price ?? r.listed_price ?? 0,
    ]);

  // UTF-8 BOM ensures Excel opens Vietnamese characters cleanly
  return '\uFEFF' + [header, ...lines].map((cols) => cols.map(escapeCsv).join(',')).join('\n');
}
