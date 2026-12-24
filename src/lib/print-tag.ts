import { APP_CONFIG } from '@/config/app.config';
import { formatVnd } from './links';

export interface PrintableTagInput {
  id: string;
  title: string | null;
  listed_price: number | null;
  condition_percent: number | null;
  condition_notes?: string | null;
  attributes?: Record<string, string | number | string[]>;
  attributeLabels?: Record<string, string>;
  shopName: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTagMarkup(input: PrintableTagInput): string {
  const editUrl = `${APP_CONFIG.url}/?edit=${encodeURIComponent(input.id)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=4&data=${encodeURIComponent(
    editUrl
  )}`;

  const attrsHtml = Object.entries(input.attributes ?? {})
    .slice(0, 4)
    .map(([key, val]) => {
      const label = input.attributeLabels?.[key] ?? key;
      const display = Array.isArray(val) ? val.join(', ') : String(val ?? '');
      if (!display.trim()) return '';
      return `<div><strong>${escapeHtml(label)}:</strong> ${escapeHtml(display)}</div>`;
    })
    .filter(Boolean)
    .join('');

  return `<div class="tag">
    <div class="shop">
      <span>${escapeHtml(input.shopName)}</span>
      <span>${APP_CONFIG.domain}</span>
    </div>
    <div class="title">${escapeHtml(input.title ?? 'Sản phẩm 2nd')}</div>
    <div class="price-row">
      <span class="price">${escapeHtml(formatVnd(input.listed_price))}</span>
      ${input.condition_percent !== null ? `<span class="cond">${input.condition_percent}%</span>` : ''}
    </div>
    ${attrsHtml ? `<div class="attrs">${attrsHtml}</div>` : ''}
    <div class="qr-box">
      <img src="${qrSrc}" alt="QR cập nhật trạng thái" />
      <div class="qr-note">Quét QR để cập nhật Đã bán / Sửa giá</div>
    </div>
  </div>`;
}

export function openPrintableBatchTags(items: PrintableTagInput[]): void {
  if (items.length === 0) return;
  const isSingle = items.length === 1;
  const tagsHtml = items.map(renderTagMarkup).join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>In ${items.length} phiếu tem · ${APP_CONFIG.name}</title>
  <style>
    @page { size: ${isSingle ? '60mm 85mm' : 'A4'}; margin: ${isSingle ? '3mm' : '8mm'}; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    body { margin: 0; padding: 0; background: #fff; color: #111; }
    .grid { display: flex; flex-wrap: wrap; gap: 6mm; justify-content: ${isSingle ? 'center' : 'flex-start'}; }
    .tag { width: 54mm; border: 1.5px solid #111; border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 6px; break-inside: avoid; page-break-inside: avoid; }
    .shop { display: flex; justify-content: space-between; align-items: center; font-size: 10px; font-weight: 700; border-bottom: 1px dashed #999; padding-bottom: 4px; }
    .title { font-size: 13px; font-weight: 800; line-height: 1.25; }
    .price-row { display: flex; justify-content: space-between; align-items: baseline; }
    .price { font-size: 18px; font-weight: 900; }
    .cond { font-size: 11px; font-weight: 700; border: 1px solid #111; border-radius: 99px; padding: 1px 6px; }
    .attrs { font-size: 10px; line-height: 1.35; color: #333; }
    .qr-box { display: flex; flex-direction: column; align-items: center; gap: 3px; border-top: 1px dashed #999; padding-top: 6px; }
    .qr-box img { width: 28mm; height: 28mm; display: block; }
    .qr-note { font-size: 9px; color: #555; text-align: center; }
  </style>
</head>
<body>
  <div class="grid">${tagsHtml}</div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 300);
    });
  </script>
</body>
</html>`;

  const win = window.open('', '_blank', isSingle ? 'width=360,height=520' : 'width=900,height=700');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function openPrintablePriceTag(input: PrintableTagInput): void {
  openPrintableBatchTags([input]);
}
