import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
import { createGeminiClient } from '@/lib/gemini';
import { invalidateSchemaCatalogCache, SCHEMA_UPSTASH_KEY } from '@/lib/cache-tags';
import { upstashGetJson, upstashSetJson } from '@/lib/upstash';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  attributeDefinitionSchema,
  recommendedShotSchema,
  type AttributeDefinition,
  type CategorySchema,
} from '@/schemas/category.schema';
import {
  productAnalysisResultSchema,
  type ProductAnalysisResult,
} from '@/schemas/product.schema';

const aiEnvelopeSchema = productAnalysisResultSchema.extend({
  new_attribute_definitions: z.array(attributeDefinitionSchema).catch([]),
  new_recommended_shots: z.array(recommendedShotSchema).catch([]),
});

export interface ImageInput {
  base64: string;
  mimeType: string;
}

export interface AnalysisWithSchema {
  analysis: ProductAnalysisResult;
  definitions: AttributeDefinition[];
}

export type QuickCaptionTone = 'concise' | 'standard' | 'storytelling';

const TONE_INSTRUCTIONS: Record<QuickCaptionTone, string> = {
  concise:
    'Viết "ai_caption" siêu ngắn gọn kiểu pass nhanh (2-3 dòng, nêu thẳng tên, độ mới, điểm nổi bật, không rườm rà).',
  standard:
    'Viết "ai_caption" tiếng Việt tự nhiên, lịch sự, rõ thông số chính để đăng bán Facebook/Zalo/Threads.',
  storytelling:
    'Viết "ai_caption" thân thiện, có chút cảm xúc người dùng thật đang thanh lý đồ cá nhân giữ kỹ.',
};

async function loadSchemaCatalog(): Promise<CategorySchema[]> {
  const cached = await upstashGetJson<CategorySchema[]>(SCHEMA_UPSTASH_KEY);
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  const supabase = createSupabaseAdminClient();
  const { data: existingSchemas } = await supabase
    .from('category_schemas')
    .select('slug, display_name, attribute_definitions, recommended_shots, version');
  const list = (existingSchemas ?? []) as CategorySchema[];
  if (list.length > 0) {
    await upstashSetJson(SCHEMA_UPSTASH_KEY, list, 3600);
  }
  return list;
}

function mergeDefinitions(
  base: AttributeDefinition[],
  incoming: AttributeDefinition[]
): AttributeDefinition[] {
  const seen = new Set(base.map((d) => d.key));
  const extra = incoming.filter((d) => !seen.has(d.key));
  return [...base, ...extra];
}

function buildCatalogPrompt(schemas: CategorySchema[]): string {
  const catalog = schemas.map((s) => ({
    slug: s.slug,
    name: s.display_name,
    attrs: s.attribute_definitions.slice(0, 8).map((a) => `${a.key}(${a.label})`),
  }));
  return JSON.stringify(catalog);
}

/**
 * Phase 1 Fast Pure Vision Analysis (<3s, ~20 VND/call, no Web Search).
 * Returns title, brand, condition, instant rough market price range (VND),
 * key attributes, and a ready-to-post Vietnamese sales caption.
 */
export async function analyzeProductImagesWithSchema(
  images: ImageInput[],
  captionTone: QuickCaptionTone = 'standard'
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();

  const prompt = [
    'Bạn là chuyên gia định giá & phân tích đồ cũ (2nd) tại thị trường Việt Nam.',
    'Phân tích ảnh sản phẩm và trả về DUY NHẤT 1 JSON hợp lệ bằng tiếng Việt UTF-8 trực tiếp (không markdown).',
    `Danh mục hiện có: ${buildCatalogPrompt(schemas)}`,
    'Quy tắc:',
    '1. Khớp đúng category_slug trong danh mục (hoặc tạo slug tiếng Anh kebab-case mới nếu chưa có) và điền tối đa 5 thuộc tính quan trọng nhất vào "attributes" (nếu đọc được kích thước trên tem/hộp thì ghi gọn vào attributes.kich_thuoc).',
    '2. Đánh giá độ mới (0-100) và ghi ngắn gọn tình trạng ngoại hình vào "condition_notes".',
    '3. Ước lượng nhanh khoảng giá bán đồ cũ hợp lý tại Việt Nam (đơn vị VNĐ, bội số 10.000đ) vào "suggested_price_min" (giá pass nhanh) và "suggested_price_max" (giá thị trường). Luôn đưa ra con số hợp lý > 0.',
    `4. ${TONE_INSTRUCTIONS[captionTone]}`,
    '5. Nếu thiếu góc ảnh quan trọng (như tem size, mặt đáy, phụ kiện), liệt kê tối đa 2 mục vào "missing_shots": [{"id":"...","label":"...","reason":"..."}].',
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots }.',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          ...images.map((img) => ({
            inlineData: { data: img.base64, mimeType: img.mimeType },
          })),
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: 1024,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('AI không trả về dữ liệu phân tích.');
  }

  const parsed = aiEnvelopeSchema.parse(safeParseAiJson(rawText));
  const supabase = createSupabaseAdminClient();
  const existing = schemas.find((s) => s.slug === parsed.category_slug);

  let definitions: AttributeDefinition[] = existing?.attribute_definitions ?? [];

  if (!existing) {
    const newDefs = parsed.new_attribute_definitions;
    await supabase.from('category_schemas').upsert(
      {
        slug: parsed.category_slug,
        display_name: parsed.category_display_name,
        attribute_definitions: newDefs,
        recommended_shots: parsed.new_recommended_shots,
        version: 1,
      },
      { onConflict: 'slug' }
    );
    await invalidateSchemaCatalogCache();
    definitions = newDefs;
  } else if (parsed.new_attribute_definitions.length > 0) {
    const mergedDefs = mergeDefinitions(
      existing.attribute_definitions,
      parsed.new_attribute_definitions
    );
    if (mergedDefs.length > existing.attribute_definitions.length) {
      await supabase
        .from('category_schemas')
        .update({
          attribute_definitions: mergedDefs,
          version: existing.version + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('slug', existing.slug);
      await invalidateSchemaCatalogCache();
      definitions = mergedDefs;
    }
  }

  const normalized = productAnalysisResultSchema.parse(parsed);
  return { analysis: normalized, definitions };
}
