import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
import { createGeminiClient } from '@/lib/gemini';
import {
  GROUP_ITEMS_KEY,
  GROUP_POST_KEY,
  serializeGroupItems,
  type GroupItem,
} from '@/lib/group-items';
import {
  applyScenarioToMarketBaseline,
  buildStrategyPromptBlock,
  type CaptionStyle,
  type PricingScenario,
} from '@/lib/posting-strategy';
import type { ProductAnalysisResult } from '@/schemas/product.schema';

const rawGroupItemSchema = z.object({
  name: z.string().trim().min(1).default('Món đồ chưa rõ tên'),
  position_hint: z.string().trim().default(''),
  condition_percent: z.coerce.number().int().min(0).max(100).nullable().catch(85),
  listed_price: z.coerce.number().int().nonnegative().nullable().catch(null),
  needs_closeup: z.boolean().catch(false),
  closeup_reason: z.string().trim().optional().default(''),
});

const rawGroupAnalysisSchema = z.object({
  title: z.string().trim().min(1).default('Thanh lý nhóm đồ 2nd'),
  ai_caption: z.string().trim().default(''),
  condition_notes: z.string().trim().default(''),
  items: z.array(rawGroupItemSchema).catch([]),
});

interface ImageInput {
  base64: string;
  mimeType: string;
}

export async function analyzeGroupImages(
  images: ImageInput[],
  enableWebSearch = false,
  strategy?: { pricingScenario?: PricingScenario; captionStyle?: CaptionStyle }
): Promise<ProductAnalysisResult> {
  const scenario = strategy?.pricingScenario ?? 'standard';
  const style = strategy?.captionStyle ?? 'standard';
  const prompt = [
    'Bạn là trợ lý bán đồ cũ (2nd-hand) tại Việt Nam.',
    'Ảnh chụp một NHÓM nhiều món đồ cần pass chung trong 1 bài viết.',
    buildStrategyPromptBlock(scenario, style),
    'Hãy nhận diện TẤT CẢ các món đồ riêng biệt có trong ảnh.',
    'Nếu có món nào bị mờ, che khuất, quá nhỏ hoặc không thể nhận diện chắc chắn là gì, hãy đặt needs_closeup = true và ghi rõ closeup_reason (gợi ý chụp lại hoặc chụp cận cảnh).',
    'Chỉ trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thừa):',
    '{',
    '  "title": "Thanh lý nhóm X món ... (ngắn gọn, rõ ràng)",',
    '  "ai_caption": "Đoạn mô tả ngắn thân thiện cho bài pass nhóm nhiều món (tiếng Việt)",',
    '  "condition_notes": "Nhận xét nhanh tình trạng chung của cả nhóm đồ",',
    '  "items": [',
    '    {',
    '      "name": "Tên món đồ cụ thể (hoặc Vật thể chưa rõ nếu không nhận diện được)",',
    '      "position_hint": "Vị trí trong ảnh, VD: Trên trái, Giữa, Dưới phải",',
    '      "condition_percent": 90,',
    '      "listed_price": 250000,',
    '      "needs_closeup": false,',
    '      "closeup_reason": ""',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [
      {
        role: 'user',
        parts: [
          ...images.map((img) => ({
            inlineData: { data: img.base64, mimeType: img.mimeType },
          })),
          { text: prompt },
        ],
      },
    ],
    config: {
      ...(enableWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
      maxOutputTokens: 1536,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini không trả về kết quả nhận diện nhóm đồ.');
  }

  const parsed = rawGroupAnalysisSchema.parse(safeParseAiJson(rawText));
  const items: GroupItem[] = parsed.items.map((item, idx) => ({
    id: `item_${idx + 1}`,
    name: item.name,
    position_hint: item.position_hint,
    condition_percent: item.condition_percent,
    listed_price:
      item.listed_price !== null && item.listed_price > 0
        ? applyScenarioToMarketBaseline(item.listed_price, scenario)
        : item.listed_price,
    needs_closeup: item.needs_closeup,
    closeup_reason: item.closeup_reason || undefined,
  }));

  const pricedItems = items
    .map((i) => i.listed_price)
    .filter((p): p is number => typeof p === 'number' && p > 0);
  const minPrice = pricedItems.length > 0 ? Math.min(...pricedItems) : 0;
  const totalPrice = pricedItems.reduce((sum, p) => sum + p, 0);

  const avgCondition =
    items.length > 0
      ? Math.round(
          items.reduce((sum, i) => sum + (i.condition_percent ?? 85), 0) / items.length
        )
      : 85;

  const missingShots = items
    .filter((i) => i.needs_closeup)
    .map((i) => ({
      id: `closeup_${i.id}`,
      label: `Chụp cận: ${i.name}${i.position_hint ? ` (${i.position_hint})` : ''}`,
      reason: i.closeup_reason || 'Chưa nhận diện rõ, nên chụp lại cận cảnh để khách dễ xem.',
    }));

  return {
    category_slug: 'nhom-san-pham',
    category_display_name: 'Nhóm sản phẩm',
    title: parsed.title,
    brand: 'Nhiều hãng',
    condition_percent: avgCondition,
    condition_notes: parsed.condition_notes,
    attributes: {
      [GROUP_POST_KEY]: 'true',
      [GROUP_ITEMS_KEY]: serializeGroupItems(items),
    },
    missing_shots: missingShots,
    suggested_price_min: minPrice,
    suggested_price_max: totalPrice,
    ai_caption: parsed.ai_caption,
  };
}
