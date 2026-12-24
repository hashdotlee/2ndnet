import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/env';
import { handleIncomingMessengerEvent } from '@/services/auto-reply';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');
  const { FB_VERIFY_TOKEN } = getServerEnv();

  if (mode === 'subscribe' && FB_VERIFY_TOKEN && token === FB_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return NextResponse.json({ ok: false }, { status: 403 });
}

interface WebhookBody {
  object?: string;
  entry?: Array<{
    id: string;
    messaging?: Array<{
      sender?: { id?: string };
      message?: { text?: string; is_echo?: boolean };
    }>;
  }>;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const { FB_APP_SECRET } = getServerEnv();

  if (FB_APP_SECRET) {
    const signature = request.headers.get('x-hub-signature-256') ?? '';
    const expected =
      'sha256=' + crypto.createHmac('sha256', FB_APP_SECRET).update(rawBody).digest('hex');
    if (signature !== expected) {
      return NextResponse.json({ ok: false, message: 'Invalid signature' }, { status: 403 });
    }
  }

  const body = JSON.parse(rawBody) as WebhookBody;
  if (body.object !== 'page') {
    return NextResponse.json({ ok: true });
  }

  for (const entry of body.entry ?? []) {
    for (const msg of entry.messaging ?? []) {
      const senderId = msg.sender?.id;
      const text = msg.message?.text?.trim();
      if (senderId && text && !msg.message?.is_echo) {
        await handleIncomingMessengerEvent({ pageId: entry.id, senderId, text });
      }
    }
  }

  return NextResponse.json({ ok: true });
}
