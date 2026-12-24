import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';

const strategyItemSchema = z.object({
  category: z.string().min(1),
  reason: z.string().min(1),
});

const strategySourceSchema = z.object({
  site: z.string().min(1),
  title: z.string().min(1),
  url: z.string().optional(),
});

export const salesStrategySchema = z.object({
  occasion: z.string().min(1),
  summary: z.string().min(1),
  recommended_items: z.array(strategyItemSchema).catch([]),
  sources: z.array(strategySourceSchema).catch([]),
});

export type SalesStrategyResult = z.infer<typeof salesStrategySchema>;

function extractJson(raw: string): string {
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
}

export async function generateSeasonalSalesStrategy(
  inventoryCategories: string[]
): Promise<SalesStrategyResult> {
  const today = new Date().toLocaleDateString('vi-VN');
  const stockHint =
    inventoryCategories.length > 0
      ? `Kho hiện có các danh mục: ${inventoryCategories.join(', ')}.`
      : 'Người bán bán đa dạng đồ cũ (2nd).';

  const prompt = [
    `Hôm nay là ${today}. Tìm xu hướng mua sắm và các dịp lễ/sự kiện sắp tới tại Việt Nam trên các trang báo hàng đầu (vnexpress.net, cafef.vn, tuoitre.vn, thanhnien.vn).`,
    stockHint,
    'Đưa ra gợi ý chiến lược bán đồ cũ (2nd) ngắn gọn, thực tế: nên đẩy mạnh bán mặt hàng nào để thu hút nhiều khách nhất ngay lúc này.',
    'Chỉ trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thừa):',
    '{"occasion": "Tên dịp/mùa sắp tới", "summary": "1-2 câu chiến lược trọng tâm", "recommended_items": [{"category": "Tên nhóm đồ", "reason": "Lý do ngắn gọn"}], "sources": [{"site": "VnExpress|CafeF|Tuổi Trẻ", "title": "Tiêu đề bài báo", "url": "https://..."}]}',
    'Giới hạn: tối đa 3 recommended_items và 2 sources.',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      tools: [{ googleSearch: {} }],
      maxOutputTokens: APP_CONFIG.ai.maxStrategyOutputTokens,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Không tạo được gợi ý chiến lược lúc này.');
  }

  return salesStrategySchema.parse(JSON.parse(extractJson(rawText)));
}
