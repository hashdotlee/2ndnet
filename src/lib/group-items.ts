export const GROUP_POST_KEY = 'is_group_post';
export const GROUP_ITEMS_KEY = 'group_items';

export interface GroupItem {
  id: string;
  name: string;
  position_hint: string;
  condition_percent: number | null;
  listed_price: number | null;
  needs_closeup: boolean;
  closeup_reason?: string;
}

export function isGroupPost(
  attributes?: Record<string, string | number | string[]> | null
): boolean {
  return attributes?.[GROUP_POST_KEY] === 'true';
}

export function parseGroupItems(
  attributes?: Record<string, string | number | string[]> | null
): GroupItem[] {
  const raw = attributes?.[GROUP_ITEMS_KEY];
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `item_${idx + 1}`,
        name: typeof item.name === 'string' ? item.name : `Món #${idx + 1}`,
        position_hint: typeof item.position_hint === 'string' ? item.position_hint : '',
        condition_percent:
          typeof item.condition_percent === 'number' && !Number.isNaN(item.condition_percent)
            ? Math.min(100, Math.max(0, Math.round(item.condition_percent)))
            : null,
        listed_price:
          typeof item.listed_price === 'number' && !Number.isNaN(item.listed_price)
            ? Math.max(0, Math.round(item.listed_price))
            : null,
        needs_closeup: Boolean(item.needs_closeup),
        closeup_reason:
          typeof item.closeup_reason === 'string' && item.closeup_reason.trim()
            ? item.closeup_reason.trim()
            : undefined,
      }));
  } catch {
    return [];
  }
}

export function serializeGroupItems(items: GroupItem[]): string {
  return JSON.stringify(items);
}
