import { formatVnd } from './links';

interface AutoCardInput {
  imageUrl: string;
  title: string;
  conditionPercent: number | null;
  listedPrice: number | null;
}

export async function downloadAutoCardImage({
  imageUrl,
  title,
  conditionPercent,
  listedPrice,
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
  const barHeight = Math.round(canvas.height * 0.16);
  const yStart = canvas.height - barHeight;

  const grad = ctx.createLinearGradient(0, yStart - pad, 0, canvas.height);
  grad.addColorStop(0, 'rgba(15, 15, 18, 0)');
  grad.addColorStop(0.45, 'rgba(15, 15, 18, 0.82)');
  grad.addColorStop(1, 'rgba(15, 15, 18, 0.94)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart - pad, canvas.width, barHeight + pad);

  const titleSize = Math.max(22, Math.round(canvas.width * 0.042));
  const metaSize = Math.max(18, Math.round(canvas.width * 0.036));

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 ${titleSize}px sans-serif`;
  ctx.fillText(title.slice(0, 42), pad, canvas.height - pad - metaSize - 8);

  const metaParts = [
    formatVnd(listedPrice),
    conditionPercent !== null ? `Độ mới ${conditionPercent}%` : null,
    '2handnet',
  ].filter(Boolean);

  ctx.fillStyle = '#10B981';
  ctx.font = `700 ${metaSize}px sans-serif`;
  ctx.fillText(metaParts.join('  ·  '), pad, canvas.height - pad);

  const outBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.9)
  );
  if (!outBlob) throw new Error('Tạo ảnh Auto-Card thất bại.');

  const url = URL.createObjectURL(outBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `2handnet-card-${Date.now()}.webp`;
  a.click();
  URL.revokeObjectURL(url);
}
