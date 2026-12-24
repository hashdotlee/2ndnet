import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';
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

interface ImageInput {
  base64: string;
  mimeType: string;
}

export interface AnalysisWithSchema {
  analysis: ProductAnalysisResult;
  definitions: AttributeDefinition[];
}

async function loadSchemaCatalog() {
  const supabase = createSupabaseAdminClient();
  const { data: existingSchemas } = await supabase
    .from('category_schemas')
    .select('slug, display_name, attribute_definitions, recommended_shots, version');
  return (existingSchemas ?? []) as CategorySchema[];
}

async function finalizeAnalysis(
  rawText: string | undefined,
  schemas: CategorySchema[]
): Promise<AnalysisWithSchema> {
  if (!rawText) {
    throw new Error('Gemini không trả về dữ liệu phân tích.');
  }

  const parsed = aiEnvelopeSchema.parse(JSON.parse(rawText));
  const existing = schemas.find((s) => s.slug === parsed.category_slug);

  let definitions: AttributeDefinition[] = existing?.attribute_definitions ?? [];

  if (
    !existing ||
    parsed.new_attribute_definitions.length > 0 ||
    parsed.new_recommended_shots.length > 0
  ) {
    const supabase = createSupabaseAdminClient();
    const { data: upserted } = await supabase.rpc('upsert_category_schema', {
      p_slug: parsed.category_slug,
      p_display_name: parsed.category_display_name,
      p_new_attributes: parsed.new_attribute_definitions,
      p_new_shots: parsed.new_recommended_shots,
    });
    const row = upserted as { attribute_definitions?: AttributeDefinition[] } | null;
    if (row?.attribute_definitions) {
      definitions = row.attribute_definitions;
    } else if (parsed.new_attribute_definitions.length > 0) {
      definitions = [...definitions, ...parsed.new_attribute_definitions];
    }
  }

  const knownShots = new Map(
    [...(existing?.recommended_shots ?? []), ...parsed.new_recommended_shots].map((s) => [
      s.id.toLowerCase(),
      s,
    ])
  );

  const normalizedResult = productAnalysisResultSchema.parse(parsed);
  normalizedResult.missing_shots = normalizedResult.missing_shots.map((shot) => {
    const matched =
      knownShots.get(shot.id.toLowerCase()) ??
      knownShots.get(shot.label.trim().toLowerCase());
    return matched ?? shot;
  });

  return {
    analysis: normalizedResult,
    definitions,
  };
}

function buildCatalogPrompt(schemas: CategorySchema[]): string {
  const catalog = schemas.map((s) => ({
    slug: s.slug,
    display_name: s.display_name,
    attributes: s.attribute_definitions.map((a) => `${a.key} (${a.label})`),
    recommended_shots: s.recommended_shots.map((r) => `${r.id}: ${r.label}`),
  }));
  return JSON.stringify(catalog);
}

export async function analyzeProductImagesWithSchema(
  images: ImageInput[]
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const prompt = [
    'Bạn là chuyên gia định giá & phân tích đồ cũ (2nd) tại thị trường Việt Nam.',
    'Phân tích toàn bộ ảnh sản phẩm được gửi kèm và trả về DUY NHẤT một JSON hợp lệ (không markdown).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    'Quy tắc bắt buộc:',
    '1. Nếu sản phẩm khớp danh mục đã có, dùng chính xác slug đó và điền các key thuộc tính chuẩn vào "attributes".',
    '2. Nếu là loại đồ hoàn toàn mới, tạo slug tiếng Anh kebab-case và cung cấp bộ thuộc tính chuẩn trong "new_attribute_definitions" cùng "new_recommended_shots".',
    '3. Đánh giá độ mới (0-100), ghi ngắn gọn vết trầy xước quan sát được.',
    '4. Kiểm tra các góc ảnh quan trọng còn thiếu so với recommended_shots để liệt kê vào "missing_shots" dạng object tiếng Việt: [{"id":"...","label":"Nhãn tiếng Việt","reason":"Lý do tiếng Việt"}].',
    '5. Ước tính khoảng giá đồ cũ tại Việt Nam (VNĐ): suggested_price_min và suggested_price_max.',
    '6. Viết "ai_caption" tiếng Việt ngắn gọn, tự nhiên để đăng bán Facebook/Zalo.',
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
      maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
    },
  });

  return finalizeAnalysis(response.text?.trim(), schemas);
}

export async function analyzeProductImages(
  images: ImageInput[]
): Promise<ProductAnalysisResult> {
  const { analysis } = await analyzeProductImagesWithSchema(images);
  return analysis;
}

export async function parseNaturalLanguageProduct(
  rawInput: string
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const prompt = [
    'Bạn là trợ lý chuyển đổi mô tả bán đồ cũ bằng ngôn ngữ tự nhiên tiếng Việt thành dữ liệu có cấu trúc.',
    'Trả về DUY NHẤT một JSON hợp lệ (không markdown).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    'Quy tắc:',
    '1. Khớp danh mục phù hợp nhất (hoặc tạo mới nếu chưa có) và trích xuất toàn bộ thông số vào "attributes" theo đúng key chuẩn.',
    '2. Trích xuất tên sản phẩm (title), hãng (brand), độ mới (condition_percent, mặc định 90 nếu không nêu), ghi chú tình trạng, giá bán dự kiến (suggested_price_min/max theo giá người dùng nêu hoặc ước tính thị trường VNĐ).',
    '3. Viết lại "ai_caption" gọn đẹp, hấp dẫn để đăng bán.',
    '4. Để "missing_shots" là mảng rỗng [].',
    `Mô tả tự nhiên của người dùng: "${rawInput}"`,
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots }.',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
    },
  });

  return finalizeAnalysis(response.text?.trim(), schemas);
}
