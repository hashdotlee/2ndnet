import { getProductProvince } from './location';
import {
  NEGOTIATION_NOTE_META,
  PRICING_SCENARIO_META,
  type PostingStrategyConfig,
} from './posting-strategy';

export interface ShareableProduct {
  id: string;
  title: string | null;
  listed_price: number | null;
  condition_percent: number | null;
  condition_notes?: string | null;
  ai_caption: string | null;
  attributes?: Record<string, string | number | string[]>;
}

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return 'Thương lượng';
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function buildProductShareUrl(
  origin: string,
  username: string | null,
  productId: string
): string {
  return username ? `${origin}/${username}?item=${productId}` : `${origin}/?item=${productId}`;
}

export function buildSharePayload(
  product: ShareableProduct,
  origin: string,
  username: string | null,
  options?: {
    includeLink?: boolean;
    attributeLabels?: Record<string, string>;
    province?: string | null;
    strategy?: Partial<PostingStrategyConfig>;
  }
): string {
  const rawTitle = product.title ?? 'Đồ 2nd chất lượng';
  const scenario = options?.strategy?.pricingScenario ?? 'standard';
  const captionStyle = options?.strategy?.captionStyle ?? 'standard';
  const prefix = PRICING_SCENARIO_META[scenario].headerPrefix;
  const title =
    prefix && !rawTitle.trim().startsWith('[') ? `${prefix}${rawTitle}` : rawTitle;
  const price = formatVnd(product.listed_price);
  const condition = product.condition_percent ? ` · Độ mới ${product.condition_percent}%` : '';
  const province = getProductProvince(product.attributes) ?? options?.province?.trim() ?? null;

  const lines: string[] = [`${title} — ${price}${condition}`];

  if (province) {
    lines.push(`📍 Khu vực: ${province}`);
  }

  if (product.ai_caption?.trim()) {
    lines.push('', product.ai_caption.trim());
  }

  if (product.condition_notes?.trim() && captionStyle === 'detailed') {
    lines.push('', `Tình trạng: ${product.condition_notes.trim()}`);
  }

  const negKey = options?.strategy?.negotiationNote ?? 'none';
  const negText = NEGOTIATION_NOTE_META[negKey]?.lineText ?? '';
  const customFooter = options?.strategy?.customFooterNote?.trim() ?? '';
  if (negText || customFooter) {
    lines.push('');
    if (negText) lines.push(negText);
    if (customFooter) lines.push(`📌 ${customFooter}`);
  }

  if (options?.includeLink) {
    const url = buildProductShareUrl(origin, username, product.id);
    lines.push('', `Xem chi tiết tại: ${url}`);
  }

  return lines.join('\n');
}

export function buildZaloDeepLink(
  phone: string,
  product: ShareableProduct,
  shareUrl: string
): string {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const text = encodeURIComponent(
    `Chào bạn, mình quan tâm món "${product.title ?? 'sản phẩm'}" (${formatVnd(product.listed_price)}) tại ${shareUrl}`
  );
  return `https://zalo.me/${cleanPhone}?text=${text}`;
}

export function buildMessengerLink(messengerUsername: string): string {
  const clean = messengerUsername.replace(/^@/, '').trim();
  return `https://m.me/${clean}`;
}
