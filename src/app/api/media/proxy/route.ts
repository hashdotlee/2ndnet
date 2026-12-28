import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/env';

/**
 * Same-origin media proxy strictly restricted to our own R2 / Supabase Storage origins.
 * Allows browser Canvas (Catalog flyer & Auto-Card cover exports) to read pixels without R2 CORS errors.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get('url')?.trim() ?? '';
  if (!targetUrl) {
    return NextResponse.json({ ok: false, message: 'Thiếu URL ảnh.' }, { status: 400 });
  }

  const env = getServerEnv();
  const allowedPrefixes = [
    env.R2_PUBLIC_URL?.replace(/\/$/, ''),
    env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, ''),
  ].filter((p): p is string => Boolean(p));

  const isAllowed = allowedPrefixes.some((prefix) => targetUrl.startsWith(prefix));
  if (!isAllowed) {
    return NextResponse.json({ ok: false, message: 'Nguồn ảnh không được phép.' }, { status: 403 });
  }

  try {
    const upstream = await fetch(targetUrl, { cache: 'force-cache' });
    if (!upstream.ok) {
      return NextResponse.json({ ok: false, message: 'Không tải được ảnh gốc.' }, { status: 502 });
    }
    const contentType = upstream.headers.get('content-type') || 'image/webp';
    const buf = await upstream.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    });
  } catch {
    return NextResponse.json({ ok: false, message: 'Lỗi proxy ảnh.' }, { status: 502 });
  }
}
