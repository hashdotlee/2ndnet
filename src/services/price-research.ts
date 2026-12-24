import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';

const pricePointSchema = z.object({
  label: z.string().min(1),
  price: z.coerce.number().int().nonnegative(),
});

const priceSourceSchema = z.object({
  platform: z.string().min(1),
  title: z.string().min(1),
  price: z.coerce.number().int().nonnegative(),
  url: z.string().optional(),
});

export const marketPriceResultSchema = z.object({
  suggested_price: z.coerce.number().int().nonnegative().catch(0),
  price_history: z.array(pricePointSchema).catch([]),
  top_sources: z.array(priceSourceSchema).catch([]),
});

export type MarketPriceResult = z.infer<typeof marketPriceResultSchema>;

function extractJsonObject(raw: string): string {
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

export async function researchMarketPrice(input: {
  title: string;
  brand?: string;
  conditionPercent?: number | null;
}): Promise<MarketPriceResult> {
  const keyword = [input.brand && input.brand !== 'Không rõ' ? input.brand : '', input.title]
    .filter(Boolean)
    .join(' ')
    .trim();

  const prompt = [
    `Tìm giá bán đồ cũ (2nd) tại Việt Nam cho "${keyword}" (độ mới ~${input.conditionPercent ?? 90}%) trên các trang facebook.com, shopee.vn, instagram.com, threads.net.`,
    'Chỉ trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thừa):',
    '{"suggested_price": 0, "price_history": [{"label": "T9", "price": 0}, {"label": "T10", "price": 0}, {"label": "T11", "price": 0}, {"label": "Hiện tại", "price": 0}], "top_sources": [{"platform": "Shopee|Facebook|Instagram|Threads", "title": "...", "price": 0, "url": "https://..."}]}',
    'Yêu cầu: price_history gồm 4 mốc thời gian gần nhất (VNĐ), top_sources tối đa 3 bài/sản phẩm tiêu biểu nhất.',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      tools: [{ googleSearch: {} }],
      maxOutputTokens: APP_CONFIG.ai.maxPriceResearchOutputTokens,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Không tìm thấy dữ liệu giá thị trường.');
  }

  return marketPriceResultSchema.parse(JSON.parse(extractJsonObject(rawText)));
}
