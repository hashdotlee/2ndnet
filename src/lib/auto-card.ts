import { formatVnd } from './links';
import {
  DEFAULT_WATERMARK_CONFIG,
  type WatermarkBlendMode,
  type WatermarkConfig,
} from '@/hooks/useWatermarkSetting';

interface AutoCardInput {
  imageUrl: string;
  extraImageUrls?: string[];
  title: string;
  conditionPercent: number | null;
  listedPrice: number | null;
  shopName?: string;
  watermarkLink?: string;
  locationProvince?: string | null;
  dimensionsLabel?: string | null;
  publicSpecs?: Array<{ label: string; value: string }>;
  isCover?: boolean;
  fileName?: string;
  watermark?: Partial<WatermarkConfig>;
}

function toCompositeOp(mode: WatermarkBlendMode): GlobalCompositeOperation {
  if (mode === 'overlay') return 'overlay';
  if (mode === 'soft-light') return 'soft-light';
  return 'source-over';
}

function drawSubtleCornerWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  primaryText: string,
  secondaryText: string,
  metaText: string,
  config: WatermarkConfig
) {
  const pad = Math.round(Math.min(width, height) * 0.04);
  const primarySize = Math.max(16, Math.round(width * 0.032));
  const secondarySize = Math.max(13, Math.round(width * 0.023));
  const lineGap = Math.round(secondarySize * 0.45);

  const lines: Array<{ text: string; font: string; size: number }> = [];
  if (primaryText) {
    lines.push({ text: primaryText, font: `700 ${primarySize}px sans-serif`, size: primarySize });
  }
  if (secondaryText && secondaryText !== primaryText) {
    lines.push({
      text: secondaryText,
      font: `600 ${secondarySize}px sans-serif`,
      size: secondarySize,
    });
  }
  if (metaText) {
    lines.push({
      text: metaText,
      font: `600 ${secondarySize}px sans-serif`,
      size: secondarySize,
    });
  }

  if (lines.length === 0) return;

  const totalHeight =
    lines.reduce((acc, l) => acc + l.size, 0) + lineGap * Math.max(0, lines.length - 1);

  const isRight = config.position === 'top-right' || config.position === 'bottom-right';
  const isCenter = config.position === 'center';
  const isBottom = config.position === 'bottom-left' || config.position === 'bottom-right';

  const anchorX = isCenter ? width / 2 : isRight ? width - pad : pad;
  let startY = pad;
  if (isCenter) {
    startY = (height - totalHeight) / 2;
  } else if (isBottom) {
    startY = height - pad - totalHeight;
  }

  ctx.save();
  ctx.globalAlpha = config.opacity;
  ctx.globalCompositeOperation = toCompositeOp(config.blendMode);
  ctx.textAlign = isCenter ? 'center' : isRight ? 'right' : 'left';
  ctx.textBaseline = 'top';

  // Soft shadow keeps text legible on both light & dark photos without blocking details
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = Math.max(4, Math.round(width * 0.008));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#FFFFFF';

  let currentY = startY;
  for (const line of lines) {
    ctx.font = line.font;
    ctx.fillText(line.text, anchorX, currentY);
    currentY += line.size + lineGap;
  }

  ctx.restore();
}

function drawDiagonalBlendWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tileText: string,
  metaText: string,
  config: WatermarkConfig
) {
  if (!tileText) return;

  const fontSize = Math.max(16, Math.round(width * 0.032));
  ctx.save();
  ctx.globalAlpha = config.opacity;
  ctx.globalCompositeOperation = toCompositeOp(config.blendMode);
  ctx.font = `700 ${fontSize}px sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
  ctx.shadowBlur = Math.max(3, Math.round(width * 0.005));

  const textWidth = ctx.measureText(tileText).width;
  const stepX = Math.max(textWidth + Math.round(width * 0.18), Math.round(width * 0.35));
  const stepY = Math.max(fontSize * 5.2, Math.round(height * 0.22));
  const diag = Math.hypot(width, height);

  ctx.translate(width / 2, height / 2);
  ctx.rotate((-26 * Math.PI) / 180);

  let row = 0;
  for (let y = -diag / 2; y < diag / 2; y += stepY) {
    const offsetX = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = -diag / 2 - stepX; x < diag / 2 + stepX; x += stepX) {
      ctx.fillText(tileText, x + offsetX, y);
    }
    row += 1;
  }
  ctx.restore();

  if (metaText) {
    const pad = Math.round(Math.min(width, height) * 0.035);
    const metaSize = Math.max(13, Math.round(width * 0.024));
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, config.opacity + 0.15);
    ctx.globalCompositeOperation = 'source-over';
    ctx.font = `600 ${metaSize}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(metaText, width - pad, height - pad);
    ctx.restore();
  }
}

function drawMinimalBarWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  shopLabel: string,
  cleanLink: string,
  metaText: string,
  config: WatermarkConfig
) {
  const pad = Math.round(width * 0.04);

  ctx.save();
  ctx.globalAlpha = config.opacity;

  if (shopLabel) {
    const badgeFontSize = Math.max(16, Math.round(width * 0.03));
    ctx.font = `700 ${badgeFontSize}px sans-serif`;
    const textWidth = ctx.measureText(shopLabel).width;
    const pillPadX = Math.round(badgeFontSize * 0.65);
    const pillH = Math.round(badgeFontSize * 1.65);
    const pillW = textWidth + pillPadX * 2;
    const radius = Math.round(pillH / 2);

    ctx.fillStyle = 'rgba(15, 15, 18, 0.55)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, pillW, pillH, radius);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(shopLabel, pad + pillPadX, pad + pillH / 2);
    ctx.textBaseline = 'alphabetic';
  }

  const barHeight = Math.round(height * 0.15);
  const yStart = height - barHeight;

  const grad = ctx.createLinearGradient(0, yStart - pad, 0, height);
  grad.addColorStop(0, 'rgba(15, 15, 18, 0)');
  grad.addColorStop(0.55, 'rgba(15, 15, 18, 0.45)');
  grad.addColorStop(1, 'rgba(15, 15, 18, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart - pad, width, barHeight + pad);

  const titleSize = Math.max(18, Math.round(width * 0.036));
  const metaSize = Math.max(14, Math.round(width * 0.029));
  const linkSize = Math.max(13, Math.round(width * 0.024));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleSize}px sans-serif`;
  ctx.fillText(
    title.slice(0, 42),
    pad,
    height - pad - (metaText ? metaSize + 8 : 0) - linkSize - 8
  );

  if (metaText) {
    ctx.fillStyle = '#34D399';
    ctx.font = `700 ${metaSize}px sans-serif`;
    ctx.fillText(metaText, pad, height - pad - linkSize - 6);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = `600 ${linkSize}px sans-serif`;
  ctx.fillText(cleanLink.slice(0, 56), pad, height - pad);

  ctx.restore();
}

function drawCoverInfoOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  shopLabel: string,
  linkWithLocation: string,
  listedPrice: number | null,
  conditionPercent: number | null,
  dimensionsLabel: string | null | undefined,
  publicSpecs: Array<{ label: string; value: string }>
) {
  const pad = Math.round(Math.min(width, height) * 0.04);
  const titleSize = Math.max(20, Math.round(width * 0.039));
  const priceSize = Math.max(17, Math.round(width * 0.033));
  const chipSize = Math.max(12, Math.round(width * 0.022));
  const badgeSize = Math.max(13, Math.round(width * 0.024));

  ctx.save();

  // 1. Subtle top & bottom editorial vignette so pills & card pop cleanly
  const topGrad = ctx.createLinearGradient(0, 0, 0, Math.round(height * 0.18));
  topGrad.addColorStop(0, 'rgba(10, 10, 14, 0.48)');
  topGrad.addColorStop(1, 'rgba(10, 10, 14, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, Math.round(height * 0.18));

  const botGrad = ctx.createLinearGradient(0, Math.round(height * 0.58), 0, height);
  botGrad.addColorStop(0, 'rgba(10, 10, 14, 0)');
  botGrad.addColorStop(1, 'rgba(10, 10, 14, 0.72)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, Math.round(height * 0.58), width, height - Math.round(height * 0.58));

  // 2. Top-left Frosted Brand + Location Pill
  if (shopLabel || linkWithLocation) {
    const topText = shopLabel || linkWithLocation;
    ctx.font = `700 ${badgeSize}px sans-serif`;
    const dotR = Math.max(4, Math.round(badgeSize * 0.24));
    const pillPadX = Math.round(badgeSize * 0.7);
    const pillH = Math.round(badgeSize * 1.9);
    const textW = ctx.measureText(topText.slice(0, 26)).width;
    const pillW = textW + pillPadX * 2 + dotR * 2 + 8;

    ctx.fillStyle = 'rgba(15, 15, 20, 0.72)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = Math.max(1.5, Math.round(width * 0.002));
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(pad + pillPadX + dotR, pad + pillH / 2, dotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(topText.slice(0, 26), pad + pillPadX + dotR * 2 + 8, pad + pillH / 2);
  }

  // 3. Top-right Condition Trust Badge
  if (conditionPercent !== null) {
    const condText = `Độ mới ${conditionPercent}%`;
    ctx.font = `700 ${badgeSize}px sans-serif`;
    const pillPadX = Math.round(badgeSize * 0.7);
    const pillH = Math.round(badgeSize * 1.9);
    const textW = ctx.measureText(condText).width;
    const pillW = textW + pillPadX * 2;
    const rx = width - pad - pillW;

    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.beginPath();
    ctx.roundRect(rx, pad, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
    ctx.lineWidth = Math.max(1.5, Math.round(width * 0.002));
    ctx.stroke();

    ctx.fillStyle = '#ECFDF5';
    ctx.textBaseline = 'middle';
    ctx.fillText(condText, rx + pillPadX, pad + pillH / 2);
  }

  // 4. Bottom Floating Glassmorphic Info Card
  const cardPadX = Math.round(width * 0.036);
  const cardPadY = Math.round(width * 0.03);
  const cardW = width - pad * 2;
  const pricePillH = Math.round(priceSize * 1.65);
  const chipH = Math.round(chipSize * 1.85);
  const chipsToShow = publicSpecs.slice(0, 4);
  const hasChips = chipsToShow.length > 0;

  const cardH =
    cardPadY * 2 +
    titleSize +
    12 +
    pricePillH +
    (hasChips ? 12 + chipH : 0) +
    10 +
    chipSize;
  const cardX = pad;
  const cardY = height - pad - cardH;
  const cardRadius = Math.max(16, Math.round(width * 0.03));

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = Math.max(14, Math.round(width * 0.025));
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(16, 16, 22, 0.80)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = Math.max(1.5, Math.round(width * 0.002));
  ctx.stroke();

  // Subtle emerald accent bar at top of card
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(
    cardX + cardPadX,
    cardY + Math.round(cardPadY * 0.4),
    Math.round(cardW * 0.14),
    Math.max(3, Math.round(width * 0.005)),
    99
  );
  ctx.fill();

  let curY = cardY + cardPadY + Math.round(titleSize * 0.15);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${titleSize}px sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText(title.slice(0, 40), cardX + cardPadX, curY);
  curY += titleSize + 12;

  // Eye-catching Price Gradient Pill + optional Dimensions Pill
  const priceText = formatVnd(listedPrice);
  ctx.font = `800 ${priceSize}px sans-serif`;
  const pricePadX = Math.round(priceSize * 0.75);
  const priceW = ctx.measureText(priceText).width + pricePadX * 2;
  const priceGrad = ctx.createLinearGradient(cardX + cardPadX, curY, cardX + cardPadX + priceW, curY);
  priceGrad.addColorStop(0, '#10B981');
  priceGrad.addColorStop(1, '#059669');
  ctx.fillStyle = priceGrad;
  ctx.beginPath();
  ctx.roundRect(cardX + cardPadX, curY, priceW, pricePillH, pricePillH / 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(priceText, cardX + cardPadX + pricePadX, curY + pricePillH / 2);

  if (dimensionsLabel?.trim()) {
    const dimText = `📐 ${dimensionsLabel.trim()}`;
    ctx.font = `600 ${chipSize}px sans-serif`;
    const dimPadX = Math.round(chipSize * 0.7);
    const dimW = ctx.measureText(dimText).width + dimPadX * 2;
    const dimX = cardX + cardPadX + priceW + 10;
    if (dimX + dimW <= cardX + cardW - cardPadX) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.roundRect(dimX, curY + (pricePillH - chipH) / 2, dimW, chipH, chipH / 2);
      ctx.fill();
      ctx.fillStyle = '#F4F4F5';
      ctx.fillText(dimText, dimX + dimPadX, curY + pricePillH / 2);
    }
  }

  curY += pricePillH + 12;

  // Public Vietnamese Spec Chips
  if (hasChips) {
    ctx.font = `600 ${chipSize}px sans-serif`;
    let chipX = cardX + cardPadX;
    const maxChipRight = cardX + cardW - cardPadX;
    const chipPadX = Math.round(chipSize * 0.65);

    for (const spec of chipsToShow) {
      const label = `${spec.label}: ${spec.value}`.slice(0, 26);
      const cw = ctx.measureText(label).width + chipPadX * 2;
      if (chipX + cw > maxChipRight) break;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.beginPath();
      ctx.roundRect(chipX, curY, cw, chipH, chipH / 2);
      ctx.fill();

      ctx.fillStyle = '#E4E4E7';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, chipX + chipPadX, curY + chipH / 2);
      chipX += cw + 8;
    }
    curY += chipH + 10;
  }

  // Footer link + province
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.font = `600 ${chipSize}px sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText(linkWithLocation.slice(0, 62), cardX + cardPadX, curY);

  ctx.restore();
}

export async function downloadAutoCardImage({
  imageUrl,
  extraImageUrls = [],
  title,
  conditionPercent,
  listedPrice,
  shopName,
  watermarkLink,
  locationProvince,
  dimensionsLabel,
  publicSpecs,
  isCover = false,
  fileName,
  watermark,
}: AutoCardInput): Promise<void> {
  const config: WatermarkConfig = {
    ...DEFAULT_WATERMARK_CONFIG,
    ...watermark,
  };

  let blob: Blob;
  try {
    const res = await fetch(imageUrl);
    if (!res.ok) throw new Error('direct_fetch_failed');
    blob = await res.blob();
  } catch {
    const proxyRes = await fetch(`/api/media/proxy?url=${encodeURIComponent(imageUrl)}`);
    if (!proxyRes.ok) throw new Error('Không tải được ảnh sản phẩm.');
    blob = await proxyRes.blob();
  }

  // If cover image has no watermark/overlay enabled, download the untouched original file directly
  if (isCover && config.style === 'off') {
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
    const directUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = directUrl;
    a.download = fileName ?? `2handnet-bia-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(directUrl);
    return;
  }

  const bitmap = await createImageBitmap(blob);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Không khởi tạo được Canvas.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const cleanLink = watermarkLink
    ? watermarkLink.replace(/^https?:\/\//, '')
    : '2handnet.shop';
  const customLabel = config.customText.trim();
  const shopLabel = customLabel || shopName?.trim().slice(0, 28) || '';
  const provinceLabel = locationProvince?.trim() || '';
  const linkWithLocation = [cleanLink, provinceLabel].filter(Boolean).join(' · ');

  if (isCover && config.style !== 'off') {
    // Editorial Widescreen Product Banner (1600 x 900, 16:9):
    // - Full-bleed product photo across the ENTIRE background (shifted slightly right)
    // - Smooth translucent warm-white left fade overlaid on top of the background photo
    // - Crisp typography on top + real scannable QR code card at bottom-right
    const W = 1600;
    const H = 900;
    canvas.width = W;
    canvas.height = H;

    // 1. Draw product photo as FULL-BLEED background (cover, anchored toward the right)
    const coverScale = Math.max(W / bitmap.width, H / bitmap.height);
    const drawW = bitmap.width * coverScale;
    const drawH = bitmap.height * coverScale;
    // Shift slightly right so the main subject sits cleanly in the right ~55% while background spans full width
    const drawX = (W - drawW) * 0.75 + (drawW <= W ? 120 : 0);
    const drawY = (H - drawH) / 2;

    ctx.fillStyle = '#F6F4F0';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);
    bitmap.close();

    // 2. Tighter translucent warm-white gradient so the product photo owns ~60%+ of the canvas
    const fadeGrad = ctx.createLinearGradient(0, 0, W * 0.58, 0);
    fadeGrad.addColorStop(0, 'rgba(246, 244, 240, 0.97)');
    fadeGrad.addColorStop(0.55, 'rgba(246, 244, 240, 0.92)');
    fadeGrad.addColorStop(0.80, 'rgba(246, 244, 240, 0.50)');
    fadeGrad.addColorStop(1, 'rgba(246, 244, 240, 0)');
    ctx.fillStyle = fadeGrad;
    ctx.fillRect(0, 0, W * 0.60, H);

    // Helper: wrap Vietnamese text cleanly by pixel width without chopping words mid-sentence
    const wrapLines = (text: string, maxWidth: number, maxLines: number): string[] => {
      const words = text.trim().split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth || !current) {
          current = candidate;
        } else {
          lines.push(current);
          current = word;
          if (lines.length === maxLines - 1) break;
        }
      }
      if (current && lines.length < maxLines) {
        const usedWordCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
        const remainder = words.slice(usedWordCount).join(' ');
        let lastLine = remainder || current;
        while (ctx.measureText(lastLine).width > maxWidth && lastLine.length > 6) {
          lastLine = `${lastLine.slice(0, -2).trim()}…`;
        }
        lines.push(lastLine);
      }
      return lines;
    };

    const padX = 52;
    const maxTextW = 560;
    let curY = 44;

    // 4. Top Brand Header (App Logo + Shop Name)
    const brandText = (shopLabel || '2HANDNET').toUpperCase();
    try {
      const logoRes = await fetch('/icons/logo.png');
      if (logoRes.ok) {
        const logoBmp = await createImageBitmap(await logoRes.blob());
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(padX, curY, 38, 38, 8);
        ctx.clip();
        ctx.drawImage(logoBmp, padX, curY, 38, 38);
        ctx.restore();
        logoBmp.close();
      }
    } catch {
      // optional logo icon
    }

    ctx.fillStyle = '#14181F';
    ctx.font = '800 22px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText.slice(0, 34), padX + 50, curY + 19);
    curY += 74;

    // 5. Warm Terracotta Pill Badge (Condition / 2nd-hand status)
    const pillText =
      conditionPercent !== null
        ? `ĐỒ 2ND TUYỂN CHỌN · ĐỘ MỚI ${conditionPercent}%`
        : 'ĐỒ 2ND TUYỂN CHỌN · SẴN HÀNG';
    ctx.font = '700 20px sans-serif';
    const pillPadX = 22;
    const pillH = 42;
    const pillW = ctx.measureText(pillText).width + pillPadX * 2;
    ctx.fillStyle = '#C9785D';
    ctx.beginPath();
    ctx.roundRect(padX, curY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, padX + pillPadX, curY + pillH / 2);
    curY += pillH + 26;

    // 6. Full-info Auto-Wrapped Editorial Product Title (never arbitrarily sliced!)
    const cleanTitle = title.trim().toUpperCase();
    const titleFontSize = cleanTitle.length > 36 ? 38 : 44;
    ctx.textBaseline = 'top';
    ctx.font = `900 ${titleFontSize}px sans-serif`;
    const titleLines = wrapLines(cleanTitle, maxTextW, 3);

    titleLines.forEach((tLine, idx) => {
      ctx.fillStyle = idx === 0 ? '#14181F' : '#1B324B';
      ctx.fillText(tLine, padX, curY);
      curY += titleFontSize + 10;
    });
    curY += 12;

    // 7. Bullet Highlights (auto-wrapped cleanly so full details are readable)
    const bullets = (publicSpecs ?? []).slice(0, 4).map((s) => `${s.label}: ${s.value}`);
    if (bullets.length === 0) {
      if (conditionPercent !== null) bullets.push(`Tình trạng ngoại hình mới ${conditionPercent}%`);
      if (provinceLabel) bullets.push(`Giao dịch nhanh tại ${provinceLabel}`);
      bullets.push('Ảnh thật sản phẩm, kiểm tra thoải mái');
    }

    ctx.fillStyle = '#1F2937';
    ctx.font = '600 21px sans-serif';
    const maxBulletBottom = H - 305;
    for (const item of bullets.slice(0, 4)) {
      const wrapped = wrapLines(item, maxTextW - 24, 2);
      if (curY + wrapped.length * 29 > maxBulletBottom) break;
      wrapped.forEach((bLine, i) => {
        ctx.fillText(i === 0 ? `•  ${bLine}` : `    ${bLine}`, padX, curY);
        curY += 29;
      });
      curY += 4;
    }
    curY += 12;

    // 8. Framed Price Box
    const priceBoxW = 430;
    const priceBoxH = 114;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.roundRect(padX, curY, priceBoxW, priceBoxH, 18);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = '700 21px sans-serif';
    ctx.fillText('GIÁ BÁN:', padX + 24, curY + 18);

    ctx.fillStyle = '#1B324B';
    ctx.font = '900 50px sans-serif';
    ctx.fillText(formatVnd(listedPrice), padX + 24, curY + 52);
    curY += priceBoxH + 26;

    // 9. Navy CTA Pill ("MUA NGAY >")
    const ctaW = 240;
    const ctaH = 56;
    ctx.fillStyle = '#1B324B';
    ctx.beginPath();
    ctx.roundRect(padX, curY, ctaW, ctaH, ctaH / 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('MUA NGAY', padX + 34, curY + ctaH / 2);

    // White circle with navy arrow
    const arrowCx = padX + ctaW - 34;
    const arrowCy = curY + ctaH / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(arrowCx, arrowCy, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1B324B';
    ctx.font = '900 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('›', arrowCx + 1, arrowCy - 1);
    ctx.textAlign = 'left';

    // 10. Bottom Contact Line
    ctx.fillStyle = '#334155';
    ctx.font = '600 21px sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(linkWithLocation.slice(0, 56), padX, H - 36);

    // 11. Optional extra photos strip neatly stacked on the top-right (when product has >1 photo)
    const extrasToShow = extraImageUrls.slice(0, 3);
    if (extrasToShow.length > 0) {
      const thumbSize = 152;
      const thumbGap = 16;
      const thumbX = W - thumbSize - 32;
      let thumbY = 32;

      const loadedExtras = await Promise.all(
        extrasToShow.map(async (url) => {
          try {
            const res = await fetch(url);
            if (!res.ok) throw new Error('direct_fail');
            return await createImageBitmap(await res.blob());
          } catch {
            try {
              const pRes = await fetch(`/api/media/proxy?url=${encodeURIComponent(url)}`);
              if (!pRes.ok) return null;
              return await createImageBitmap(await pRes.blob());
            } catch {
              return null;
            }
          }
        })
      );

      for (let idx = 0; idx < loadedExtras.length; idx += 1) {
        const extraBmp = loadedExtras[idx];
        if (!extraBmp) continue;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 5;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(thumbX - 4, thumbY - 4, thumbSize + 8, thumbSize + 8, 20);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(thumbX, thumbY, thumbSize, thumbSize, 16);
        ctx.clip();
        const s = Math.max(thumbSize / extraBmp.width, thumbSize / extraBmp.height);
        const tw = extraBmp.width * s;
        const th = extraBmp.height * s;
        ctx.drawImage(extraBmp, thumbX + (thumbSize - tw) / 2, thumbY + (thumbSize - th) / 2, tw, th);

        // If more than 3 extra photos exist, show "+N" overlay on the 3rd thumbnail
        const remaining = extraImageUrls.length - 3;
        if (idx === 2 && remaining > 0) {
          ctx.fillStyle = 'rgba(9, 9, 11, 0.62)';
          ctx.fillRect(thumbX, thumbY, thumbSize, thumbSize);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 32px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`+${remaining}`, thumbX + thumbSize / 2, thumbY + thumbSize / 2);
          ctx.textAlign = 'left';
        }
        ctx.restore();
        extraBmp.close();

        thumbY += thumbSize + thumbGap;
      }
    }

    // 12. Bottom-right floating white QR card ("QUÉT MÃ ĐẶT HÀNG" + real scannable QR code)
    const qrSize = 112;
    const badgeW = 296;
    const badgeH = 136;
    const badgeX = W - badgeW - 32;
    const badgeY = H - badgeH - 32;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 18);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1B324B';
    ctx.font = '800 20px sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('QUÉT MÃ', badgeX + 20, badgeY + 34);
    ctx.fillText('XEM SHOP', badgeX + 20, badgeY + 62);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(cleanLink.slice(0, 20), badgeX + 20, badgeY + 94);

    // Fetch and draw real scannable QR code inside the right half of the white card
    const qrTargetUrl = `https://${cleanLink}`;
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=4&data=${encodeURIComponent(qrTargetUrl)}`;
    try {
      const qrRes = await fetch(qrApiUrl);
      if (qrRes.ok) {
        const qrBmp = await createImageBitmap(await qrRes.blob());
        ctx.drawImage(qrBmp, badgeX + badgeW - qrSize - 12, badgeY + 12, qrSize, qrSize);
        qrBmp.close();
      }
    } catch {
      // Fallback subtle border if offline
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(badgeX + badgeW - qrSize - 12, badgeY + 12, qrSize, qrSize);
    }
  } else {
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();

    if (config.style !== 'off') {
      const metaParts = [
        config.showPriceInfo && listedPrice !== null ? formatVnd(listedPrice) : null,
        config.showPriceInfo && conditionPercent !== null ? `Độ mới ${conditionPercent}%` : null,
        config.showDimensions && dimensionsLabel?.trim() ? `KT ${dimensionsLabel.trim()}` : null,
      ].filter(Boolean);
      const metaText = metaParts.join(' · ');

      if (config.style === 'subtle-corner') {
        drawSubtleCornerWatermark(
          ctx,
          canvas.width,
          canvas.height,
          shopLabel || linkWithLocation,
          shopLabel ? linkWithLocation : '',
          metaText,
          config
        );
      } else if (config.style === 'diagonal-blend') {
        const tileText =
          customLabel || [shopLabel, provinceLabel || cleanLink].filter(Boolean).join(' · ');
        const diagonalMeta = [metaText, provinceLabel].filter(Boolean).join(' · ');
        drawDiagonalBlendWatermark(
          ctx,
          canvas.width,
          canvas.height,
          tileText,
          diagonalMeta,
          config
        );
      } else if (config.style === 'minimal-bar') {
        drawMinimalBarWatermark(
          ctx,
          canvas.width,
          canvas.height,
          title,
          shopLabel,
          linkWithLocation,
          metaText,
          config
        );
      }
    }
  }

  // Cover image uses lossless PNG (no compression) so photos & overlay text stay razor-sharp on social media
  const mimeType = isCover ? 'image/png' : 'image/webp';
  const quality = isCover ? undefined : 0.9;
  const outBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mimeType, quality)
  );
  if (!outBlob) throw new Error('Tạo ảnh Auto-Card thất bại.');

  const url = URL.createObjectURL(outBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName ?? (isCover ? `2handnet-bia-${Date.now()}.png` : `2handnet-card-${Date.now()}.webp`);
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadAllWatermarkedImages(
  images: Array<{ url: string }>,
  meta: Omit<AutoCardInput, 'imageUrl' | 'fileName'>
): Promise<void> {
  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    if (!img) continue;
    await downloadAutoCardImage({
      ...meta,
      imageUrl: img.url,
      extraImageUrls: i === 0 ? images.slice(1).map((item) => item.url) : [],
      isCover: i === 0,
      fileName: i === 0 ? `2handnet-bia-${Date.now()}.png` : `2handnet-${i + 1}-${Date.now()}.webp`,
    });
  }
}
