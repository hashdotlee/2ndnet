import { DIMENSION_ATTRIBUTE_KEYS } from './dimensions';
import { GROUP_ITEMS_KEY, GROUP_POST_KEY } from './group-items';
import { CAPTURE_PROVINCE_KEY } from './location';
import type { AttributeDefinition } from '@/schemas/category.schema';

export const INTERNAL_MANAGEMENT_KEYS = new Set<string>([
  ...DIMENSION_ATTRIBUTE_KEYS,
  CAPTURE_PROVINCE_KEY,
  GROUP_POST_KEY,
  GROUP_ITEMS_KEY,
  'inventory_status',
  'short_code',
  'zone_code',
  'is_precious',
  'item_family',
  'cost_price',
  'receipt_id',
  'thumb_url',
]);

const FALLBACK_VI_LABELS: Record<string, string> = {
  brand: 'Hãng',
  color: 'Màu sắc',
  size: 'Kích cỡ',
  material: 'Chất liệu',
  origin: 'Xuất xứ',
  storage: 'Dung lượng',
  ram: 'RAM',
  battery: 'Pin',
  warranty: 'Bảo hành',
  weight: 'Trọng lượng',
  style: 'Phong cách',
  year: 'Năm SX',
};

export interface PublicSpecItem {
  key: string;
  label: string;
  value: string;
}

/**
 * Extracts only public-facing, Vietnamese-labeled product specifications,
 * strictly excluding internal warehouse/management attributes (zone, cost, short_code, etc.).
 */
export function extractPublicVietnameseSpecs(
  attributes: Record<string, string | number | string[]> | null | undefined,
  definitions: AttributeDefinition[] = []
): PublicSpecItem[] {
  if (!attributes) return [];
  const labelMap = new Map<string, { label: string; priority: number }>();
  definitions.forEach((d) => {
    labelMap.set(d.key, { label: d.label, priority: d.priority });
  });

  const result: Array<PublicSpecItem & { priority: number }> = [];

  for (const [key, raw] of Object.entries(attributes)) {
    if (INTERNAL_MANAGEMENT_KEYS.has(key)) continue;
    const val = Array.isArray(raw) ? raw.join(', ').trim() : String(raw ?? '').trim();
    if (!val) continue;

    const def = labelMap.get(key);
    const label = def?.label ?? FALLBACK_VI_LABELS[key.toLowerCase()];
    // Only include specs with a clean Vietnamese label
    if (!label) continue;

    result.push({
      key,
      label,
      value: val,
      priority: def?.priority ?? 50,
    });
  }

  return result
    .sort((a, b) => a.priority - b.priority)
    .map(({ key, label, value }) => ({ key, label, value }));
}
