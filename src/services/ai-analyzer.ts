import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  attributeDefinitionSchema,
  recommendedShotSchema,
  type CategorySchema,
} from '@/schemas/category.schema';
import {
  productAnalysisResultSchema,
  type ProductAnalysisResult,
} from '@/schemas/product.schema';

const aiEnvelopeSchema = productAnalysisResultSchema.extend({
  new_attribute_definitions: z.array(attributeDefinitionSchema).default([]),
  new_recommended_shots: z.array(recommendedShotSchema).default([]),
});

interface ImageInput {
  base64: string;
  mimeType: string;
}

export async function analyzeProductImages(
  images: ImageInput[]
): Promise<ProductAnalysisResult> {
  const supabase = createSupabaseAdminClient();
  const { data: existingSchemas } = await supabase
    .from('category_schemas')
    .select('slug, display_name, attribute_definitions, recommended_shots, version');

  const schemas = (existingSchemas ?? []) as CategorySchema[];
  const schemaCatalog = schemas.map((s) => ({
    slug: s.slug,
    display_name: s.display_name,
    attributes: s.attribute_definitions.map((a) => `${a.key} (${a.label})`),
    recommended_shots: s.recommended_shots.map((r) => `${r.id}: ${r.label}`),
  }));

  const prompt = [
    'Bạn là chuyên gia định giá & phân tích đồ cũ (2nd) tại thị trường Việt Nam.',
    'Phân tích toàn bộ ảnh sản phẩm được gửi kèm và trả về DUY NHẤT một JSON hợp lệ (không markdown).',
    `Danh mục chuẩn hiện có: ${JSON.stringify(schemaCatalog)}`,
    'Quy tắc bắt buộc:',
    '1. Nếu sản phẩm khớp danh mục đã có, dùng chính xác slug đó và điền các key thuộc tính chuẩn của danh mục đó vào "attributes".',
    '2. Nếu là loại đồ hoàn toàn mới chưa có trong danh mục, tạo slug tiếng Anh kebab-case và cung cấp bộ thuộc tính chuẩn trong "new_attribute_definitions" cùng "new_recommended_shots".',
    '3. Đánh giá độ mới (0-100), ghi ngắn gọn vết trầy xước quan sát được.',
    '4. Kiểm tra các góc ảnh quan trọng còn thiếu so với recommended_shots để liệt kê vào "missing_shots" (mảng rỗng nếu đã đủ).',
    '5. Ước tính khoảng giá bán đồ cũ tại Việt Nam (VNĐ): suggested_price_min (giá đi nhanh) và suggested_price_max (giá thị trường).',
    '6. Viết "ai_caption" tiếng Việt ngắn gọn, tự nhiên để đăng bán Facebook/Zalo.',
    'Cấu trúc JSON trả về: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots }.',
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
      maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini không trả về dữ liệu phân tích.');
  }

  const parsed = aiEnvelopeSchema.parse(JSON.parse(rawText));

  const isNewCategory = !schemas.some((s) => s.slug === parsed.category_slug);
  if (
    isNewCategory ||
    parsed.new_attribute_definitions.length > 0 ||
    parsed.new_recommended_shots.length > 0
  ) {
    await supabase.rpc('upsert_category_schema', {
      p_slug: parsed.category_slug,
      p_display_name: parsed.category_display_name,
      p_new_attributes: parsed.new_attribute_definitions,
      p_new_shots: parsed.new_recommended_shots,
    });
  }

  return productAnalysisResultSchema.parse(parsed);
}
