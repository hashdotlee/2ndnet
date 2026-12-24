import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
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

function mergeDefinitions(
  base: AttributeDefinition[],
  incoming: AttributeDefinition[]
): AttributeDefinition[] {
  const seen = new Set(base.map((d) => d.key));
  const extra = incoming.filter((d) => !seen.has(d.key));
  return [...base, ...extra];
}

function inferMissingDefinitions(
  attributes: Record<string, unknown>,
  known: AttributeDefinition[]
): AttributeDefinition[] {
  const knownKeys = new Set(known.map((d) => d.key));
  return Object.keys(attributes)
    .filter((key) => /^[a-z0-9_]+$/.test(key) && !knownKeys.has(key))
    .map((key) => ({
      key,
      label: key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
      type: 'text' as const,
      priority: 5,
    }));
}

async function upsertSellerCustomDefinitions(
  sellerId: string,
  categorySlug: string,
  newDefs: AttributeDefinition[]
): Promise<AttributeDefinition[]> {
  try {
    const supabase = createSupabaseAdminClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('custom_attribute_definitions')
      .eq('id', sellerId)
      .single();

    const map =
      (profile as { custom_attribute_definitions?: Record<string, AttributeDefinition[]> } | null)
        ?.custom_attribute_definitions ?? {};
    const existingForCat = Array.isArray(map[categorySlug]) ? map[categorySlug] : [];
    const merged = mergeDefinitions(existingForCat, newDefs);

    if (merged.length > existingForCat.length) {
      await supabase
        .from('profiles')
        .update({ custom_attribute_definitions: { ...map, [categorySlug]: merged } })
        .eq('id', sellerId);
    }
    return merged;
  } catch {
    return newDefs;
  }
}

async function finalizeAnalysis(
  rawText: string | undefined,
  schemas: CategorySchema[],
  options: { scope: 'global' | 'seller'; sellerId?: string; fallbackText?: string }
): Promise<AnalysisWithSchema> {
  if (!rawText) {
    throw new Error('Gemini không trả về dữ liệu phân tích.');
  }

  const parsed = aiEnvelopeSchema.parse(safeParseAiJson(rawText));
  const existing = schemas.find((s) => s.slug === parsed.category_slug);

  let definitions: AttributeDefinition[] = existing?.attribute_definitions ?? [];
  const inferred = inferMissingDefinitions(
    parsed.attributes,
    mergeDefinitions(definitions, parsed.new_attribute_definitions)
  );
  const discoveredDefs = mergeDefinitions(parsed.new_attribute_definitions, inferred);

  if (options.scope === 'global') {
    if (
      !existing ||
      discoveredDefs.length > 0 ||
      parsed.new_recommended_shots.length > 0
    ) {
      const supabase = createSupabaseAdminClient();
      const { data: upserted } = await supabase.rpc('upsert_category_schema', {
        p_slug: parsed.category_slug,
        p_display_name: parsed.category_display_name,
        p_new_attributes: discoveredDefs,
        p_new_shots: parsed.new_recommended_shots,
      });
      const row = upserted as { attribute_definitions?: AttributeDefinition[] } | null;
      if (row?.attribute_definitions) {
        definitions = row.attribute_definitions;
      } else {
        definitions = mergeDefinitions(definitions, discoveredDefs);
      }
    }
  } else if (options.sellerId) {
    const personalDefs = await upsertSellerCustomDefinitions(
      options.sellerId,
      parsed.category_slug,
      discoveredDefs
    );
    definitions = mergeDefinitions(definitions, personalDefs);
  }

  const knownShots = new Map(
    [...(existing?.recommended_shots ?? []), ...parsed.new_recommended_shots].map((s) => [
      s.id.toLowerCase(),
      s,
    ])
  );

  const normalizedResult = productAnalysisResultSchema.parse(parsed);
  if (normalizedResult.title === 'Sản phẩm 2nd' && options.fallbackText) {
    normalizedResult.title = options.fallbackText.slice(0, 80);
  }
  if (!normalizedResult.ai_caption && options.fallbackText) {
    normalizedResult.ai_caption = options.fallbackText;
  }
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
  images: ImageInput[],
  enableWebSearch = false
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const prompt = [
    'Bạn là chuyên gia định giá & phân tích đồ cũ (2nd) tại thị trường Việt Nam.',
    enableWebSearch
      ? 'Hãy dùng Google Search để xác thực đúng tên model, thông số kỹ thuật chính hãng mới nhất và giá đồ cũ hiện tại tại Việt Nam.'
      : '',
    'Phân tích toàn bộ ảnh sản phẩm được gửi kèm và trả về DUY NHẤT một JSON hợp lệ bằng tiếng Việt UTF-8 trực tiếp (không markdown, không dùng mã \\uXXXX).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    'Quy tắc bắt buộc:',
    '1. Nếu sản phẩm khớp danh mục đã có, dùng chính xác slug đó và điền các key thuộc tính chuẩn vào "attributes".',
    '2. Nếu là loại đồ hoàn toàn mới, tạo slug tiếng Anh kebab-case và cung cấp bộ thuộc tính chuẩn trong "new_attribute_definitions" cùng "new_recommended_shots".',
    '3. Đánh giá độ mới (0-100), ghi ngắn gọn vết trầy xước quan sát được.',
    '4. Kiểm tra các góc ảnh quan trọng còn thiếu so với recommended_shots để liệt kê vào "missing_shots" dạng object tiếng Việt: [{"id":"...","label":"Nhãn tiếng Việt","reason":"Lý do tiếng Việt"}].',
    '5. Ước tính khoảng giá đồ cũ tại Việt Nam (VNĐ): suggested_price_min và suggested_price_max.',
    '6. Viết "ai_caption" tiếng Việt ngắn gọn, tự nhiên để đăng bán Facebook/Zalo.',
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots }.',
  ]
    .filter(Boolean)
    .join('\n');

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
    config: enableWebSearch
      ? {
          tools: [{ googleSearch: {} }],
          maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
        }
      : {
          responseMimeType: 'application/json',
          maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
        },
  });

  return finalizeAnalysis(response.text?.trim(), schemas, { scope: 'global' });
}

export async function analyzeProductImages(
  images: ImageInput[]
): Promise<ProductAnalysisResult> {
  const { analysis } = await analyzeProductImagesWithSchema(images);
  return analysis;
}

export interface ExistingDraftContext {
  category_slug?: string | null;
  title?: string;
  brand?: string;
  condition_percent?: number | null;
  listed_price?: number | null;
  ai_caption?: string;
  attributes?: Record<string, unknown>;
}

export async function parseNaturalLanguageProduct(
  rawInput: string,
  sellerId?: string,
  existingDraft?: ExistingDraftContext | null
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const hasExisting = Boolean(existingDraft && (existingDraft.title || existingDraft.ai_caption));
  const prompt = [
    hasExisting
      ? 'Bạn là trợ lý CẬP NHẬT BỔ SUNG thông tin sản phẩm đồ cũ dựa trên dữ liệu AI đã phân tích sẵn.'
      : 'Bạn là trợ lý chuyển đổi mô tả bán đồ cũ bằng ngôn ngữ tự nhiên tiếng Việt thành dữ liệu có cấu trúc.',
    'Trả về DUY NHẤT một JSON hợp lệ (không markdown).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    hasExisting
      ? `Dữ liệu sản phẩm hiện tại (GIỮ NGUYÊN những trường không bị người dùng yêu cầu sửa): ${JSON.stringify(existingDraft)}`
      : '',
    'Quy tắc:',
    hasExisting
      ? '1. Giữ nguyên category_slug, title, brand, attributes, giá và mô tả cũ; CHỈ chỉnh sửa hoặc nối thêm các thông tin/thuộc tính mới mà người dùng vừa bổ sung.'
      : '1. Khớp danh mục phù hợp nhất (hoặc tạo mới nếu chưa có) và trích xuất toàn bộ thông số vào "attributes" theo đúng key chuẩn.',
    '2. Trích xuất tên sản phẩm (title), hãng (brand), độ mới (condition_percent), ghi chú tình trạng, giá bán dự kiến (suggested_price_min/max).',
    '3. Cập nhật "ai_caption" mượt mà bao gồm cả thông tin cũ lẫn chi tiết mới bổ sung.',
    '4. Để "missing_shots" là mảng rỗng [].',
    `Nội dung người dùng vừa nhập: "${rawInput}"`,
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots }.',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: APP_CONFIG.ai.maxAnalyzeOutputTokens,
    },
  });

  return finalizeAnalysis(response.text?.trim(), schemas, {
    scope: 'seller',
    sellerId,
    fallbackText: existingDraft?.title || rawInput,
  });
}
