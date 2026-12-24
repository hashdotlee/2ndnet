import { formatVnd } from './links';

interface AutoCardInput {
  imageUrl: string;
  title: string;
  conditionPercent: number | null;
  listedPrice: number | null;
  watermarkLink?: string;
  fileName?: string;
}

export async function downloadAutoCardImage({
  imageUrl,
  title,
  conditionPercent,
  listedPrice,
  watermarkLink,
  fileName,
}: AutoCardInput): Promise<void> {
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

  const pad = Math.round(canvas.width * 0.04);
  const barHeight = Math.round(canvas.height * 0.18);
  const yStart = canvas.height - barHeight;

  const grad = ctx.createLinearGradient(0, yStart - pad, 0, canvas.height);
  grad.addColorStop(0, 'rgba(15, 15, 18, 0)');
  grad.addColorStop(0.45, 'rgba(15, 15, 18, 0.84)');
  grad.addColorStop(1, 'rgba(15, 15, 18, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart - pad, canvas.width, barHeight + pad);

  const titleSize = Math.max(20, Math.round(canvas.width * 0.04));
  const metaSize = Math.max(16, Math.round(canvas.width * 0.033));
  const linkSize = Math.max(14, Math.round(canvas.width * 0.026));

  const cleanLink = watermarkLink
    ? watermarkLink.replace(/^https?:\/\//, '')
    : '2handnet.shop';

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 ${titleSize}px sans-serif`;
  ctx.fillText(title.slice(0, 42), pad, canvas.height - pad - metaSize - linkSize - 14);

  const metaParts = [
    formatVnd(listedPrice),
    conditionPercent !== null ? `Độ mới ${conditionPercent}%` : null,
  ].filter(Boolean);

  ctx.fillStyle = '#10B981';
  ctx.font = `700 ${metaSize}px sans-serif`;
  ctx.fillText(metaParts.join('  ·  '), pad, canvas.height - pad - linkSize - 6);

  ctx.fillStyle = 'rgba(245, 245, 247, 0.85)';
  ctx.font = `600 ${linkSize}px sans-serif`;
  ctx.fillText(cleanLink.slice(0, 56), pad, canvas.height - pad);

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
      fileName: `2handnet-${i + 1}-${Date.now()}.webp`,
    });
  }
}
