import { APP_CONFIG } from '@/config/app.config';

export interface FinanceProductRow {
  id: string;
  title: string | null;
  category_slug: string | null;
  sale_status: 'available' | 'reserved' | 'sold';
  listed_price: number | null;
  sold_price: number | null;
  sold_at: string | null;
}

export interface FinanceSummary {
  annualRevenueVnd: number;
  monthlyRevenueVnd: number;
  soldCount: number;
  availableCount: number;
  reservedCount: number;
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
  let availableCount = 0;
  let reservedCount = 0;

  for (const row of rows) {
    if (row.sale_status === 'available') availableCount += 1;
    if (row.sale_status === 'reserved') reservedCount += 1;
    if (row.sale_status === 'sold') {
      soldCount += 1;
      const amount = row.sold_price ?? row.listed_price ?? 0;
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
    availableCount,
    reservedCount,
    taxThresholdVnd: safeThreshold,
    thresholdPercent,
    exceedsThreshold,
    estimatedTaxVnd,
  };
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
