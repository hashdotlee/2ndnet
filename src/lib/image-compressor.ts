import { UI_CONFIG } from '@/config/ui.config';

async function resizeToWebP(
  file: Blob,
  maxDimensionPx: number,
  webpQuality: number,
  prefix: string
): Promise<File> {
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(1, maxDimensionPx / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Không khởi tạo được Canvas để nén ảnh.');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', webpQuality)
  );

  if (!blob) {
    throw new Error('Nén ảnh WebP thất bại.');
  }

  return new File([blob], `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.webp`, {
    type: 'image/webp',
  });
}

export async function compressImageToWebP(file: Blob): Promise<File> {
  const { maxDimensionPx, webpQuality } = UI_CONFIG.camera;
  return resizeToWebP(file, maxDimensionPx, webpQuality, 'photo');
}

export async function createThumbnailWebP(
  file: Blob,
  maxPx = 360,
  quality = 0.62
): Promise<File> {
  return resizeToWebP(file, maxPx, quality, 'thumb');
}
