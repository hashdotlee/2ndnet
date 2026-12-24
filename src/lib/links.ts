export interface ShareableProduct {
  id: string;
  title: string | null;
  listed_price: number | null;
  condition_percent: number | null;
  ai_caption: string | null;
}

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return 'Thương lượng';
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function buildProductShareUrl(origin: string, username: string | null, productId: string): string {
  return username ? `${origin}/${username}?item=${productId}` : `${origin}/?item=${productId}`;
}

export function buildSharePayload(
  product: ShareableProduct,
  origin: string,
  username: string | null
): string {
  const url = buildProductShareUrl(origin, username, product.id);
  const title = product.title ?? 'Đồ 2nd chất lượng';
  const price = formatVnd(product.listed_price);
  const condition = product.condition_percent ? ` · Độ mới ${product.condition_percent}%` : '';
  const body = product.ai_caption?.trim() || `${title} (${price}${condition})`;
  return `${body}\n\nXem chi tiết & ảnh góc độ tại: ${url}`;
}

export function buildZaloDeepLink(phone: string, product: ShareableProduct, shareUrl: string): string {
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
