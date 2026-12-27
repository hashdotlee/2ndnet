const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB hard server cap per image

export function validateUploadedImageBuffer(
  buffer: Buffer,
  declaredMime?: string
): { ok: true; mimeType: string } | { ok: false; message: string } {
  if (buffer.byteLength === 0) {
    return { ok: false, message: 'Tệp ảnh rỗng.' };
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, message: 'Ảnh vượt quá giới hạn dung lượng 6MB.' };
  }
  if (buffer.byteLength < 12) {
    return { ok: false, message: 'Định dạng ảnh không hợp lệ.' };
  }

  // Magic-byte binary inspection (prevents spoofed Content-Type uploads)
  const isWebP =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (isWebP) return { ok: true, mimeType: 'image/webp' };

  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (isJpeg) return { ok: true, mimeType: 'image/jpeg' };

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  if (isPng) return { ok: true, mimeType: 'image/png' };

  const isGif = buffer.subarray(0, 3).toString('ascii') === 'GIF';
  if (isGif) return { ok: true, mimeType: 'image/gif' };

  const ftyp = buffer.subarray(4, 12).toString('ascii');
  if (ftyp.startsWith('ftypheic') || ftyp.startsWith('ftypavif') || ftyp.startsWith('ftypmif1')) {
    return { ok: true, mimeType: declaredMime?.startsWith('image/') ? declaredMime : 'image/heic' };
  }

  return {
    ok: false,
    message: 'Tệp tải lên không phải là định dạng ảnh hợp lệ (WebP, JPEG, PNG, HEIC).',
  };
}
