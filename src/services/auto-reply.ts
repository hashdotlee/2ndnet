import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { formatVnd } from '@/lib/links';

export interface MessengerMessageEvent {
  pageId: string;
  senderId: string;
  text: string;
}

interface InventoryItem {
  id: string;
  title: string | null;
  brand: string | null;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  sale_status: 'available' | 'reserved' | 'sold';
  attributes: Record<string, unknown>;
}

export async function generateInventoryReply(
  customerMessage: string,
  inventory: InventoryItem[]
): Promise<string> {
  const catalog = inventory.slice(0, 25).map((item) => ({
    title: item.title,
    brand: item.brand,
    price: formatVnd(item.listed_price),
    condition: item.condition_percent ? `${item.condition_percent}%` : 'Không rõ',
    notes: item.condition_notes,
    status:
      item.sale_status === 'available'
        ? 'Còn hàng'
        : item.sale_status === 'reserved'
          ? 'Đang có khách giữ hàng'
          : 'Đã bán',
    attributes: item.attributes,
  }));

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: [
              'Bạn là trợ lý trả lời tin nhắn bán đồ cũ (2nd) cực kỳ ngắn gọn, lịch sự, tự nhiên bằng tiếng Việt (tối đa 3 câu).',
              'Chỉ trả lời dựa trên danh sách kho hàng thực tế dưới đây. Nếu món khách hỏi đã bán, báo rõ đã bán và gợi ý xem món tương tự nếu có.',
              `Kho hàng hiện tại: ${JSON.stringify(catalog)}`,
              `Tin nhắn khách hàng: "${customerMessage}"`,
            ].join('\n'),
          },
        ],
      },
    ],
    config: {
      maxOutputTokens: APP_CONFIG.ai.maxReplyOutputTokens,
    },
  });

  return (
    response.text?.trim() ||
    'Chào bạn, cảm ơn bạn đã nhắn tin! Chủ shop sẽ kiểm tra và phản hồi bạn ngay ạ.'
  );
}

export async function handleIncomingMessengerEvent(
  event: MessengerMessageEvent
): Promise<{ ok: boolean; replied: boolean }> {
  const supabase = createSupabaseAdminClient();
  const { data: connection } = await supabase
    .from('fanpage_connections')
    .select('seller_id, access_token_encrypted, auto_reply_enabled')
    .eq('page_id', event.pageId)
    .single();

  if (!connection || !connection.auto_reply_enabled) {
    return { ok: true, replied: false };
  }

  const { data: products } = await supabase
    .from('products')
    .select('id, title, brand, condition_percent, condition_notes, listed_price, sale_status, attributes')
    .eq('seller_id', connection.seller_id)
    .eq('queue_status', 'ready')
    .order('created_at', { ascending: false })
    .limit(30);

  const replyText = await generateInventoryReply(
    event.text,
    (products ?? []) as InventoryItem[]
  );

  const graphRes = await fetch(
    `https://graph.facebook.com/v22.0/me/messages?access_token=${encodeURIComponent(
      connection.access_token_encrypted
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: event.senderId },
        message: { text: replyText },
      }),
    }
  );

  return { ok: graphRes.ok, replied: graphRes.ok };
}
