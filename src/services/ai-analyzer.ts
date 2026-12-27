import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
import {
  applyDimensionsToAttributes,
  computeDimensionsFromBoxes,
  DIMENSION_ATTRIBUTE_KEYS,
  isDecorOrArtCategory,
  REFERENCE_OBJECTS,
  type DimensionSource,
  type ReferenceObjectType,
} from '@/lib/dimensions';
import { GROUP_ITEMS_KEY, GROUP_POST_KEY } from '@/lib/group-items';
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
import {
  buildStrategyPromptBlock,
  type CaptionStyle,
  type PricingScenario,
} from '@/lib/posting-strategy';
import { createGeminiClient } from '@/lib/gemini';
import {
  invalidateSchemaCatalogCache,
  SCHEMA_UPSTASH_KEY,
} from '@/lib/cache-tags';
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

const box2dSchema = z
  .tuple([
    z.coerce.number().min(0).max(1000),
    z.coerce.number().min(0).max(1000),
    z.coerce.number().min(0).max(1000),
    z.coerce.number().min(0).max(1000),
  ])
  .nullable()
  .catch(null);

const dimensionAnalysisSchema = z
  .object({
    source: z
      .enum(['label_ocr', 'web_spec', 'reference_object', 'context_estimate', 'none'])
      .catch('none'),
    width_cm: z.coerce.number().positive().nullable().catch(null),
    height_cm: z.coerce.number().positive().nullable().catch(null),
    depth_cm: z.coerce.number().positive().nullable().catch(null),
    reference_type: z
      .enum([
        'a4_paper',
        'id_card',
        'ballpoint_pen',
        'aa_battery',
        'aaa_battery',
        'hand_span',
        'soda_can',
        'wall_outlet',
        'floor_tile_60',
        'floor_tile_40',
      ])
      .nullable()
      .catch(null),
    reference_box: box2dSchema,
    target_box: box2dSchema,
  })
  .nullable()
  .catch(null);

const aiEnvelopeSchema = productAnalysisResultSchema.extend({
  new_attribute_definitions: z.array(attributeDefinitionSchema).catch([]),
  new_recommended_shots: z.array(recommendedShotSchema).catch([]),
  dimension_analysis: dimensionAnalysisSchema,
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

const INTERNAL_ATTR_KEYS = new Set<string>([
  ...DIMENSION_ATTRIBUTE_KEYS,
  CAPTURE_PROVINCE_KEY,
  GROUP_POST_KEY,
  GROUP_ITEMS_KEY,
]);

function inferMissingDefinitions(
  attributes: Record<string, unknown>,
  known: AttributeDefinition[]
): AttributeDefinition[] {
  const knownKeys = new Set(known.map((d) => d.key));
  return Object.keys(attributes)
    .filter((key) => /^[a-z0-9_]+$/.test(key) && !knownKeys.has(key) && !INTERNAL_ATTR_KEYS.has(key))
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
      await invalidateSchemaCatalogCache();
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

  // Apply 4-tier dimension resolution
  const dim = parsed.dimension_analysis;
  if (dim && dim.source !== 'none') {
    let resolvedWidth = dim.width_cm;
    let resolvedHeight = dim.height_cm;
    const resolvedDepth = dim.depth_cm;
    let resolvedSource: DimensionSource = dim.source;
    let refLabel: string | undefined;

    if (
      dim.reference_type &&
      dim.reference_box &&
      dim.target_box
    ) {
      const computed = computeDimensionsFromBoxes(
        dim.reference_type as ReferenceObjectType,
        dim.reference_box,
        dim.target_box
      );
      if (computed) {
        resolvedWidth = computed.widthCm;
        resolvedHeight = computed.heightCm;
        resolvedSource = 'reference_object';
        refLabel = computed.refLabel;
      } else if (REFERENCE_OBJECTS[dim.reference_type]) {
        refLabel = REFERENCE_OBJECTS[dim.reference_type].label;
      }
    }

    if (resolvedWidth || resolvedHeight || resolvedDepth) {
      normalizedResult.attributes = applyDimensionsToAttributes(normalizedResult.attributes, {
        widthCm: resolvedWidth,
        heightCm: resolvedHeight,
        depthCm: resolvedDepth,
        source: resolvedSource,
        refLabel,
      });
    }
  }

  // Suggest reference-object shot for paintings/decor when dimensions lack exact/reference calibration
  const needsExactScale =
    !dim || dim.source === 'none' || dim.source === 'context_estimate';
  if (
    needsExactScale &&
    isDecorOrArtCategory(normalizedResult.category_slug, normalizedResult.title) &&
    !normalizedResult.missing_shots.some((s) => s.id === 'reference_scale_shot')
  ) {
    normalizedResult.missing_shots.push({
      id: 'reference_scale_shot',
      label: 'Chụp kèm vật chuẩn đo kích thước',
      reason:
        'Đặt tờ A4, thẻ cứng, bút bi, viên pin hoặc gang tay sát cạnh tranh/đồ trang trí để đo chuẩn kích thước thật.',
    });
  }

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

export interface StrategyPromptOptions {
  pricingScenario?: PricingScenario;
  captionStyle?: CaptionStyle;
}

export async function analyzeProductImagesWithSchema(
  images: ImageInput[],
  enableWebSearch = false,
  strategy?: StrategyPromptOptions
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const strategyBlock = buildStrategyPromptBlock(
    strategy?.pricingScenario ?? 'standard',
    strategy?.captionStyle ?? 'standard'
  );
  const prompt = [
    'Bạn là chuyên gia định giá & phân tích đồ cũ (2nd) tại thị trường Việt Nam.',
    enableWebSearch
      ? 'Hãy dùng Google Search để xác thực đúng tên model, thông số kỹ thuật chính hãng mới nhất và giá đồ cũ hiện tại tại Việt Nam.'
      : '',
    strategyBlock,
    'Phân tích toàn bộ ảnh sản phẩm được gửi kèm và trả về DUY NHẤT một JSON hợp lệ bằng tiếng Việt UTF-8 trực tiếp (không markdown, không dùng mã \\uXXXX).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    'Quy tắc bắt buộc:',
    '1. Nếu sản phẩm khớp danh mục đã có, dùng chính xác slug đó và điền các key thuộc tính chuẩn vào "attributes".',
    '2. Nếu là loại đồ hoàn toàn mới, tạo slug tiếng Anh kebab-case và cung cấp bộ thuộc tính chuẩn trong "new_attribute_definitions" cùng "new_recommended_shots".',
    '3. Đánh giá độ mới (0-100), ghi ngắn gọn vết trầy xước quan sát được.',
    '4. Kiểm tra các góc ảnh quan trọng còn thiếu so với recommended_shots để liệt kê vào "missing_shots" dạng object tiếng Việt: [{"id":"...","label":"Nhãn tiếng Việt","reason":"Lý do tiếng Việt"}].',
    '5. KHÔNG tự ý tra cứu hay ước tính giá bán trong bước này: luôn đặt suggested_price_min: 0 và suggested_price_max: 0 (người dùng sẽ tự bấm tra giá sau nếu cần).',
    '6. Viết "ai_caption" tiếng Việt ngắn gọn, tự nhiên để đăng bán Facebook/Zalo.',
    '7. Xác định KÍCH THƯỚC VẬT LÝ (cm) sát thực tế nhất trong "dimension_analysis" theo thứ tự ưu tiên từ cao xuống thấp:',
    '   - "label_ocr": đọc kích thước ghi trên tem, mặt sau khung tranh, hộp hoặc thước dây có trong ảnh.',
    '   - "web_spec": nếu biết rõ hãng & model chuẩn, lấy kích thước niêm yết chính hãng (width_cm = chiều ngang/rộng, height_cm = chiều cao/dọc, depth_cm = độ dày/sâu).',
    '   - "reference_object": nếu trong ảnh có vật chuẩn tham chiếu (a4_paper: tờ A4, id_card: thẻ ATM/CCCD/thẻ xe, ballpoint_pen: bút bi, aa_battery: pin AA, aaa_battery: pin AAA, hand_span: gang tay/bàn tay mở, soda_can: lon 330ml, wall_outlet: ổ điện tường, floor_tile_60: gạch 60x60, floor_tile_40: gạch 40x40), hãy trả về reference_type cùng tọa độ bounding box chuẩn hóa 0..1000 [ymin, xmin, ymax, xmax] cho cả "reference_box" (vật chuẩn) và "target_box" (sản phẩm chính).',
    '   - "context_estimate": nếu không có cả 3 nguồn trên, ước lượng tương đối width_cm, height_cm, depth_cm theo bối cảnh (đặc biệt quan trọng cho tranh treo tường, khung ảnh, gương, tượng, lọ hoa, đồ trang trí).',
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots, dimension_analysis: { source, width_cm, height_cm, depth_cm, reference_type, reference_box, target_box } }.',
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
  existingDraft?: ExistingDraftContext | null,
  strategy?: StrategyPromptOptions
): Promise<AnalysisWithSchema> {
  const schemas = await loadSchemaCatalog();
  const hasExisting = Boolean(existingDraft && (existingDraft.title || existingDraft.ai_caption));
  const strategyBlock = buildStrategyPromptBlock(
    strategy?.pricingScenario ?? 'standard',
    strategy?.captionStyle ?? 'standard'
  );
  const prompt = [
    hasExisting
      ? 'Bạn là trợ lý CẬP NHẬT BỔ SUNG thông tin sản phẩm đồ cũ dựa trên dữ liệu AI đã phân tích sẵn.'
      : 'Bạn là trợ lý chuyển đổi mô tả bán đồ cũ bằng ngôn ngữ tự nhiên tiếng Việt thành dữ liệu có cấu trúc.',
    strategyBlock,
    'Trả về DUY NHẤT một JSON hợp lệ (không markdown).',
    `Danh mục chuẩn hiện có: ${buildCatalogPrompt(schemas)}`,
    hasExisting
      ? `Dữ liệu sản phẩm hiện tại (GIỮ NGUYÊN những trường không bị người dùng yêu cầu sửa): ${JSON.stringify(existingDraft)}`
      : '',
    'Quy tắc:',
    hasExisting
      ? '1. Giữ nguyên category_slug, title, brand, attributes, giá và mô tả cũ; CHỈ chỉnh sửa hoặc nối thêm các thông tin/thuộc tính mới mà người dùng vừa bổ sung.'
      : '1. Khớp danh mục phù hợp nhất (hoặc tạo mới nếu chưa có) và trích xuất toàn bộ thông số vào "attributes" theo đúng key chuẩn.',
    '2. Trích xuất tên sản phẩm (title), hãng (brand), độ mới (condition_percent), ghi chú tình trạng. KHÔNG tự ước tính giá (chỉ điền suggested_price_min/max nếu người dùng ghi rõ giá, còn lại đặt 0).',
    '3. Cập nhật "ai_caption" mượt mà bao gồm cả thông tin cũ lẫn chi tiết mới bổ sung.',
    '4. Nếu người dùng có nhắc tới kích thước (VD "ngang 50 cao 70", "to cỡ tờ A4", "dài 2 gang tay"), trích xuất sang cm vào "dimension_analysis" (source: "label_ocr").',
    '5. Để "missing_shots" là mảng rỗng [].',
    `Nội dung người dùng vừa nhập: "${rawInput}"`,
    'JSON: { category_slug, category_display_name, title, brand, condition_percent, condition_notes, attributes, missing_shots, suggested_price_min, suggested_price_max, ai_caption, new_attribute_definitions, new_recommended_shots, dimension_analysis: { source, width_cm, height_cm, depth_cm, reference_type: null, reference_box: null, target_box: null } }.',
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
