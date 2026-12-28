import { formatVnd } from './links';
import { isPromoActive } from './break-even-discount';

export type CatalogTemplateId = 'supermarket-red' | 'minimal-luxury' | 'flash-cyber';

export interface CatalogTemplateMeta {
  id: CatalogTemplateId;
  name: string;
  subtitle: string;
  previewBg: string;
  accent: string;
}

export const CATALOG_TEMPLATES: CatalogTemplateMeta[] = [
  {
    id: 'supermarket-red',
    name: 'Siêu thị Sale Đỏ',
    subtitle: 'Nổi bật kiểu tờ rơi siêu thị, tem giá vàng-đỏ bắt mắt',
    previewBg: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
    accent: '#FACC15',
  },
  {
    id: 'flash-cyber',
    name: 'Flash Sale Nổi Bật',
    subtitle: 'Gradient rực rỡ chuẩn quảng cáo Facebook / Threads',
    previewBg: 'linear-gradient(135deg, #EC4899 0%, #7C3AED 100%)',
    accent: '#FDE047',
  },
  {
    id: 'minimal-luxury',
    name: 'Boutique Sang Trọng',
    subtitle: 'Tối giản, nền tối tinh tế, tôn sản phẩm sắc nét',
    previewBg: 'linear-gradient(135deg, #18181B 0%, #09090B 100%)',
    accent: '#10B981',
  },
];

export interface CatalogProductItem {
  id: string;
  title: string | null;
  listed_price: number | null;
  condition_percent: number | null;
  images: Array<{ url: string; thumb_url?: string }>;
  attributes?: Record<string, unknown> | null;
}

export interface PromoCatalogOptions {
  shopName: string;
  shopUrl: string;
  template: CatalogTemplateId;
  headline?: string;
  contactNote?: string;
}

function getPromoInfo(item: CatalogProductItem): {
  active: boolean;
  discountPercent: number;
  originalPrice: number;
  expiresAt: string | null;
} {
  const attrs = item.attributes ?? {};
  const active = isPromoActive(attrs);
  const discountPercent =
    active && typeof attrs.promo_discount_percent === 'number'
      ? Math.round(attrs.promo_discount_percent)
      : 0;
  const originalPrice =
    active && typeof attrs.promo_original_price === 'number' ? attrs.promo_original_price : 0;
  const expiresAt =
    active && typeof attrs.promo_expires_at === 'string' ? attrs.promo_expires_at : null;
  return { active: active && discountPercent > 0, discountPercent, originalPrice, expiresAt };
}

async function loadImageBitmapSafe(url: string): Promise<ImageBitmap | null> {
  const tryFetch = async (target: string): Promise<ImageBitmap | null> => {
    try {
      const res = await fetch(target);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await createImageBitmap(blob);
    } catch {
      return null;
    }
  };

  if (url.startsWith('data:') || url.startsWith('/')) {
    return tryFetch(url);
  }

  // Try direct fetch first; fall back to same-origin media proxy if R2 CORS blocks browser fetch
  const direct = await tryFetch(url);
  if (direct) return direct;
  return tryFetch(`/api/media/proxy?url=${encodeURIComponent(url)}`);
}

function drawCoverBitmap(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / bmp.width, h / bmp.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (bmp.width - sw) / 2;
  const sy = (bmp.height - sh) / 2;
  ctx.drawImage(bmp, sx, sy, sw, sh, x, y, w, h);
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

async function renderCatalogPage(
  pageItems: CatalogProductItem[],
  pageIndex: number,
  totalPages: number,
  maxDiscount: number,
  expiresLabel: string | null,
  options: PromoCatalogOptions
): Promise<Blob> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không khởi tạo được Canvas tạo Catalog.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const isRed = options.template === 'supermarket-red';
  const isCyber = options.template === 'flash-cyber';

  // 1. Background
  if (isRed) {
    ctx.fillStyle = '#FFF7ED';
    ctx.fillRect(0, 0, W, H);
  } else if (isCyber) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#140B2D');
    bg.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#0D0D11';
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Header Banner
  const headerH = 220;
  const headerGrad = ctx.createLinearGradient(0, 0, W, headerH);
  if (isRed) {
    headerGrad.addColorStop(0, '#DC2626');
    headerGrad.addColorStop(1, '#991B1B');
  } else if (isCyber) {
    headerGrad.addColorStop(0, '#EC4899');
    headerGrad.addColorStop(1, '#7C3AED');
  } else {
    headerGrad.addColorStop(0, '#18181F');
    headerGrad.addColorStop(1, '#101015');
  }
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, headerH);

  // Subtle bottom accent line on header
  ctx.fillStyle = isRed ? '#FACC15' : isCyber ? '#FDE047' : '#10B981';
  ctx.fillRect(0, headerH - 6, W, 6);

  // Shop name & headline
  const padX = 48;
  ctx.fillStyle = isRed ? '#FEF08A' : isCyber ? '#FDE047' : '#34D399';
  ctx.font = '800 26px sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(options.shopName.toUpperCase().slice(0, 34), padX, 34);

  const defaultHeadline =
    maxDiscount > 0 ? `SIÊU SALE GIẢM ĐẾN -${maxDiscount}%` : 'BẢNG GIÁ GIAN HÀNG';
  const headline = (options.headline?.trim() || defaultHeadline).slice(0, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 50px sans-serif';
  ctx.fillText(headline, padX, 74);

  // Subtitle / Promo expiry pill
  const subText = expiresLabel
    ? `Ưu đãi áp dụng đến ${expiresLabel} · Số lượng có hạn`
    : `Tuyển chọn đồ chất lượng · Cập nhật mới nhất`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(subText, padX, 148);

  // Starburst discount seal on top-right when promo is active
  if (maxDiscount > 0) {
    const cx = W - 120;
    const cy = 108;
    ctx.save();
    drawStarburst(ctx, cx, cy, 76, 62, 14);
    ctx.fillStyle = isRed || isCyber ? '#FACC15' : '#10B981';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.fillStyle = isRed || isCyber ? '#991B1B' : '#052E16';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 20px sans-serif';
    ctx.fillText('GIẢM ĐẾN', cx, cy - 20);
    ctx.font = '900 38px sans-serif';
    ctx.fillText(`-${maxDiscount}%`, cx, cy + 16);
    ctx.restore();
  }

  // 3. 3x3 Product Grid (up to 9 items per page)
  const cols = 3;
  const rows = 3;
  const gridTop = headerH + 28;
  const footerH = 104;
  const gridBottom = H - footerH - 24;
  const gap = 22;
  const cardW = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols);
  const cardH = Math.floor((gridBottom - gridTop - gap * (rows - 1)) / rows);

  // Preload all thumbnails/images in parallel
  const bitmaps = await Promise.all(
    pageItems.map((item) => {
      const url = item.images?.[0]?.url || item.images?.[0]?.thumb_url;
      return url ? loadImageBitmapSafe(url) : Promise.resolve(null);
    })
  );

  for (let i = 0; i < pageItems.length; i += 1) {
    const item = pageItems[i]!;
    const bmp = bitmaps[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (cardW + gap);
    const y = gridTop + row * (cardH + gap);

    // Card shell
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 20);
    ctx.fillStyle = isRed ? '#FFFFFF' : isCyber ? 'rgba(255,255,255,0.08)' : '#17171F';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isRed
      ? '#FED7AA'
      : isCyber
        ? 'rgba(255,255,255,0.18)'
        : 'rgba(255,255,255,0.12)';
    ctx.stroke();

    // Product image area
    const imgH = Math.round(cardH * 0.64);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 8, cardW - 16, imgH - 8, 14);
    ctx.clip();
    if (bmp) {
      drawCoverBitmap(ctx, bmp, x + 8, y + 8, cardW - 16, imgH - 8);
      bmp.close();
    } else {
      ctx.fillStyle = '#27272A';
      ctx.fillRect(x + 8, y + 8, cardW - 16, imgH - 8);
    }
    ctx.restore();

    const promo = getPromoInfo(item);

    // Discount ribbon badge on top-right of image
    if (promo.active) {
      const badgeW = 86;
      const badgeH = 34;
      const bx = x + cardW - badgeW - 14;
      const by = y + 14;
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 10);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`-${promo.discountPercent}%`, bx + badgeW / 2, by + badgeH / 2 + 1);
      ctx.textAlign = 'left';
    }

    // Condition pill on top-left of image
    if (item.condition_percent !== null) {
      const condText = `${item.condition_percent}%`;
      ctx.fillStyle = 'rgba(10, 10, 14, 0.72)';
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 14, 58, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(condText, x + 43, y + 29);
      ctx.textAlign = 'left';
    }

    // Title
    const textX = x + 14;
    const maxTextW = cardW - 28;
    ctx.fillStyle = isRed ? '#18181B' : '#FFFFFF';
    ctx.font = '700 21px sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(
      truncateText(ctx, item.title?.trim() || 'Sản phẩm 2nd', maxTextW),
      textX,
      y + imgH + 10
    );

    // Price row
    const priceY = y + imgH + 44;
    const priceText = item.listed_price ? formatVnd(item.listed_price) : 'Liên hệ';
    ctx.fillStyle = isRed ? '#DC2626' : isCyber ? '#FDE047' : '#34D399';
    ctx.font = '900 28px sans-serif';
    ctx.fillText(priceText, textX, priceY);

    if (promo.active && promo.originalPrice > (item.listed_price ?? 0)) {
      const origText = formatVnd(promo.originalPrice);
      ctx.fillStyle = isRed ? '#9CA3AF' : 'rgba(255,255,255,0.5)';
      ctx.font = '600 18px sans-serif';
      const origY = priceY + 34;
      ctx.fillText(origText, textX, origY);
      const origW = ctx.measureText(origText).width;
      ctx.strokeStyle = isRed ? '#9CA3AF' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(textX, origY + 10);
      ctx.lineTo(textX + origW, origY + 10);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 4. Footer Bar
  const footerY = H - footerH;
  ctx.fillStyle = isRed ? '#991B1B' : isCyber ? 'rgba(0,0,0,0.45)' : '#14141B';
  ctx.fillRect(0, footerY, W, footerH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Xem toàn bộ gian hàng: ${options.shopUrl.replace(/^https?:\/\//, '')}`, padX, footerY + 38);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 20px sans-serif';
  const contactText = options.contactNote?.trim() || 'Nhắn tin trực tiếp để chốt đơn nhanh';
  ctx.fillText(contactText, padX, footerY + 72);

  if (totalPages > 1) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(`Trang ${pageIndex + 1}/${totalPages}`, W - padX, footerY + 52);
    ctx.textAlign = 'left';
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Xuất ảnh Catalog thất bại.');
  return blob;
}

export async function downloadPromoCatalogImages(
  items: CatalogProductItem[],
  options: PromoCatalogOptions
): Promise<number> {
  if (items.length === 0) return 0;

  let maxDiscount = 0;
  let earliestExpiryMs = Infinity;
  for (const item of items) {
    const p = getPromoInfo(item);
    if (p.active) {
      if (p.discountPercent > maxDiscount) maxDiscount = p.discountPercent;
      if (p.expiresAt) {
        const ms = Date.parse(p.expiresAt);
        if (Number.isFinite(ms) && ms < earliestExpiryMs) earliestExpiryMs = ms;
      }
    }
  }

  const expiresLabel = Number.isFinite(earliestExpiryMs)
    ? new Date(earliestExpiryMs).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
      })
    : null;

  const perPage = 9;
  const totalPages = Math.ceil(items.length / perPage);

  for (let p = 0; p < totalPages; p += 1) {
    const slice = items.slice(p * perPage, (p + 1) * perPage);
    const blob = await renderCatalogPage(slice, p, totalPages, maxDiscount, expiresLabel, options);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalog-${options.template}-p${p + 1}-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return totalPages;
}
