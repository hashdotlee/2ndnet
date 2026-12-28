import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isR2Configured } from '@/config/env';
import { UI_CONFIG } from '@/config/ui.config';
import { createR2PresignedPutUrl } from '@/lib/storage';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const presignSchema = z.object({
  productId: z.string().uuid(),
  count: z.number().int().min(1).max(UI_CONFIG.camera.maxPhotosPerProduct),
  includeThumb: z.boolean().optional(),
});

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const parsed = presignSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Yêu cầu tải ảnh không hợp lệ.' }, { status: 400 });
  }

  if (!isR2Configured()) {
    return NextResponse.json({ ok: true, mode: 'server' as const });
  }

  const { productId, count, includeThumb } = parsed.data;
  const uploads: Array<{ id: string; path: string; uploadUrl: string; publicUrl: string }> = [];

  for (let i = 0; i < count; i += 1) {
    const id = `img_${i + 1}`;
    const path = `${user.id}/${productId}/${i + 1}.webp`;
    const signed = createR2PresignedPutUrl({ path, expiresInSeconds: 300 });
    if (!signed) {
      return NextResponse.json({ ok: true, mode: 'server' as const });
    }
    uploads.push({ id, path, uploadUrl: signed.uploadUrl, publicUrl: signed.publicUrl });
  }

  let thumb: { path: string; uploadUrl: string; publicUrl: string } | null = null;
  if (includeThumb) {
    const thumbPath = `${user.id}/${productId}/thumb.webp`;
    const signedThumb = createR2PresignedPutUrl({ path: thumbPath, expiresInSeconds: 300 });
    if (signedThumb) {
      thumb = {
        path: thumbPath,
        uploadUrl: signedThumb.uploadUrl,
        publicUrl: signedThumb.publicUrl,
      };
    }
  }

  return NextResponse.json({
    ok: true,
    mode: 'r2' as const,
    uploads,
    thumb,
  });
}
