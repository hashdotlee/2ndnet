import { formatVnd } from './links';
import {
  DEFAULT_WATERMARK_CONFIG,
  type WatermarkBlendMode,
  type WatermarkConfig,
} from '@/hooks/useWatermarkSetting';

interface AutoCardInput {
  imageUrl: string;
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
  priceAndCond: string,
  specsLine: string
) {
  const pad = Math.round(width * 0.04);
  const titleSize = Math.max(20, Math.round(width * 0.038));
  const priceSize = Math.max(16, Math.round(width * 0.031));
  const specSize = Math.max(13, Math.round(width * 0.024));
  const linkSize = Math.max(12, Math.round(width * 0.022));

  const barHeight = Math.round(height * (specsLine ? 0.24 : 0.19));
  const yStart = height - barHeight;

  ctx.save();
  const grad = ctx.createLinearGradient(0, yStart - pad, 0, height);
  grad.addColorStop(0, 'rgba(15, 15, 18, 0)');
  grad.addColorStop(0.45, 'rgba(15, 15, 18, 0.72)');
  grad.addColorStop(1, 'rgba(15, 15, 18, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart - pad, width, barHeight + pad);

  let cursorY = height - pad;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.font = `600 ${linkSize}px sans-serif`;
  ctx.fillText(
    [shopLabel, linkWithLocation].filter(Boolean).join(' · ').slice(0, 64),
    pad,
    cursorY
  );
  cursorY -= linkSize + 10;

  if (specsLine) {
    ctx.fillStyle = 'rgba(244, 244, 245, 0.92)';
    ctx.font = `600 ${specSize}px sans-serif`;
    ctx.fillText(specsLine.slice(0, 68), pad, cursorY);
    cursorY -= specSize + 10;
  }

  if (priceAndCond) {
    ctx.fillStyle = '#34D399';
    ctx.font = `700 ${priceSize}px sans-serif`;
    ctx.fillText(priceAndCond, pad, cursorY);
    cursorY -= priceSize + 10;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleSize}px sans-serif`;
  ctx.fillText(title.slice(0, 44), pad, cursorY);
  ctx.restore();
}

export async function downloadAutoCardImage({
  imageUrl,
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

  const res = await fetch(imageUrl);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);

  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Không khởi tạo được Canvas.');
  }

  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  if (config.style !== 'off') {
    const cleanLink = watermarkLink
      ? watermarkLink.replace(/^https?:\/\//, '')
      : '2handnet.shop';
    const customLabel = config.customText.trim();
    const shopLabel = customLabel || shopName?.trim().slice(0, 28) || '';
    const provinceLabel = locationProvince?.trim() || '';
    const linkWithLocation = [cleanLink, provinceLabel].filter(Boolean).join(' · ');

    const metaParts = [
      config.showPriceInfo && listedPrice !== null ? formatVnd(listedPrice) : null,
      config.showPriceInfo && conditionPercent !== null ? `Độ mới ${conditionPercent}%` : null,
      config.showDimensions && dimensionsLabel?.trim() ? `KT ${dimensionsLabel.trim()}` : null,
    ].filter(Boolean);
    const metaText = metaParts.join(' · ');

    const specsLine = (publicSpecs ?? [])
      .slice(0, 4)
      .map((s) => `${s.label}: ${s.value}`)
      .join(' · ');

    if (isCover) {
      const coverPriceAndCond = [
        listedPrice !== null ? formatVnd(listedPrice) : null,
        conditionPercent !== null ? `Độ mới ${conditionPercent}%` : null,
        dimensionsLabel?.trim() ? `KT ${dimensionsLabel.trim()}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      drawCoverInfoOverlay(
        ctx,
        canvas.width,
        canvas.height,
        title,
        shopLabel,
        linkWithLocation,
        coverPriceAndCond,
        specsLine
      );
    } else if (config.style === 'subtle-corner') {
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

  const outBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.9)
  );
  if (!outBlob) throw new Error('Tạo ảnh Auto-Card thất bại.');

  const url = URL.createObjectURL(outBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName ?? `2handnet-card-${Date.now()}.webp`;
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
      isCover: i === 0,
      fileName: i === 0 ? `2handnet-bia-${Date.now()}.webp` : `2handnet-${i + 1}-${Date.now()}.webp`,
    });
  }
}
