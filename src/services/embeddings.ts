import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
import { createGeminiClient } from '@/lib/gemini';

export async function generateTextEmbedding768(text: string): Promise<number[] | null> {
  const cleaned = text.trim();
  if (!cleaned) return null;

  try {
    const ai = createGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: cleaned,
      config: {
        outputDimensionality: 768,
      },
    });
    const values = res.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length === 768) {
      return values;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildProductEmbeddingDocument(input: {
  title?: string | null;
  brand?: string | null;
  categorySlug?: string | null;
  itemFamily?: string | null;
  visualFingerprint?: string | null;
  conditionNotes?: string | null;
  attributes?: Record<string, unknown> | null;
}): string {
  const attrPairs = Object.entries(input.attributes ?? {})
    .filter(([k]) => !k.startsWith('dim_') && k !== 'group_items' && k !== 'is_group_post')
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v ?? '')}`)
    .join('; ');

  return [
    input.title ? `Tên: ${input.title}` : '',
    input.itemFamily ? `Nhóm: ${input.itemFamily}` : '',
    input.brand ? `Hãng: ${input.brand}` : '',
    input.categorySlug ? `Danh mục: ${input.categorySlug}` : '',
    input.visualFingerprint ? `Đặc điểm thị giác: ${input.visualFingerprint}` : '',
    attrPairs ? `Thuộc tính: ${attrPairs}` : '',
    input.conditionNotes ? `Tình trạng: ${input.conditionNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export interface VisualSearchMatch {
  id: string;
  short_code: string | null;
  title: string | null;
  zone_code: string | null;
  inventory_status: string;
  listed_price: number | null;
  inbound_at: string | null;
  image_url: string | null;
  confidence: number;
  match_reason: string;
}

/**
 * 2-Phase Visual Search:
 * Phase 1: Extract rich visual fingerprint from query image -> pgvector HNSW similarity recall (with lexical/fingerprint fallback).
 * Phase 2: Gemini Vision verifies & ranks top candidates so even look-alike ceramics/paintings are distinguished accurately.
 */
export async function searchInventoryByImage(
  supabase: SupabaseClient,
  sellerId: string,
  queryImage: { base64: string; mimeType: string }
): Promise<{ queryDescription: string; matches: VisualSearchMatch[] }> {
  const ai = createGeminiClient();

  // Phase 1A: Extract structured visual fingerprint of query photo
  const fpRes = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { data: queryImage.base64, mimeType: queryImage.mimeType } },
          {
            text: 'Mô tả ngắn gọn nhưng chi tiết đặc điểm nhận dạng thị giác của vật thể trong ảnh bằng tiếng Việt (loại đồ, hình dáng, màu sắc, chất liệu, hoa văn, chữ/logo, vết đặc trưng) trong 2-3 câu để tìm kiếm đối chiếu trong kho.',
          },
        ],
      },
    ],
    config: { maxOutputTokens: 256 },
  });

  const queryDescription = fpRes.text?.trim() || 'Vật thể trong ảnh truy vấn';
  const queryEmbedding = await generateTextEmbedding768(queryDescription);

  // Load seller inventory items
  const { data: allRows } = await supabase
    .from('products')
    .select('*')
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false })
    .limit(150);

  const items = (allRows ?? []) as Array<Record<string, unknown>>;
  if (items.length === 0) {
    return { queryDescription, matches: [] };
  }

  const candidateIds: Map<string, number> = new Map();

  // Phase 1B: pgvector RPC recall if available
  if (queryEmbedding) {
    const { data: vecMatches } = await supabase.rpc('match_seller_products_by_embedding', {
      p_seller_id: sellerId,
      p_query_embedding: JSON.stringify(queryEmbedding),
      p_match_count: 8,
    });
    if (Array.isArray(vecMatches) && vecMatches.length > 0) {
      vecMatches.forEach((m: { id: string; similarity: number }) => {
        candidateIds.set(m.id, m.similarity);
      });
    }
  }

  // Fallback keyword overlap if older items don't have embeddings yet
  if (candidateIds.size < 6) {
    const tokens = queryDescription
      .toLowerCase()
      .split(/[\s,.;:()/-]+/)
      .filter((t) => t.length >= 3);

    const scored = items.map((row) => {
      const hay = [
        row.title,
        row.brand,
        row.category_slug,
        row.item_family,
        row.visual_fingerprint,
        JSON.stringify(row.attributes ?? {}),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      let hits = 0;
      tokens.forEach((tk) => {
        if (hay.includes(tk)) hits += 1;
      });
      return { id: String(row.id), score: tokens.length > 0 ? hits / tokens.length : 0 };
    });

    scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .forEach((s) => {
        if (!candidateIds.has(s.id)) candidateIds.set(s.id, s.score);
      });
  }

  const candidates = items
    .filter((r) => candidateIds.has(String(r.id)))
    .slice(0, 8);

  // Phase 2: Gemini Vision verification against candidate metadata & visual fingerprints
  const candidateCatalog = candidates.map((c) => ({
    id: String(c.id),
    short_code: (c.short_code as string | null) ?? null,
    title: (c.title as string | null) ?? 'Sản phẩm',
    zone_code: (c.zone_code as string | null) ?? null,
    visual_fingerprint: (c.visual_fingerprint as string | null) ?? '',
    attributes: c.attributes ?? {},
  }));

  const verifyPrompt = [
    'Đối chiếu bức ảnh người dùng vừa gửi với danh sách các sản phẩm ứng viên trong kho dưới đây.',
    `Danh sách ứng viên: ${JSON.stringify(candidateCatalog)}`,
    'Chọn ra tối đa 4 sản phẩm khớp nhất với bức ảnh (chỉ lấy sản phẩm thực sự giống hoặc cùng món đồ đó).',
    'Trả về DUY NHẤT 1 JSON hợp lệ (không markdown):',
    '{"matches": [{"id": "...", "confidence": 92, "match_reason": "Trùng kiểu dáng bình gốm men rạn và họa tiết cổ bình"}]}',
  ].join('\n');

  let ranked: Array<{ id: string; confidence: number; match_reason: string }> = [];
  try {
    const verifyRes = await ai.models.generateContent({
      model: APP_CONFIG.ai.model,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: queryImage.base64, mimeType: queryImage.mimeType } },
            { text: verifyPrompt },
          ],
        },
      ],
      config: { responseMimeType: 'application/json', maxOutputTokens: 512 },
    });
    const parsed = safeParseAiJson(verifyRes.text?.trim() || '{}') as {
      matches?: Array<{ id?: string; confidence?: number; match_reason?: string }>;
    };
    if (Array.isArray(parsed.matches)) {
      ranked = parsed.matches
        .filter((m): m is { id: string; confidence?: number; match_reason?: string } =>
          Boolean(m?.id)
        )
        .map((m) => ({
          id: m.id,
          confidence: Math.min(100, Math.max(1, Math.round(Number(m.confidence) || 75))),
          match_reason: m.match_reason || 'Tương đồng đặc điểm thị giác',
        }));
    }
  } catch {
    ranked = candidates.slice(0, 3).map((c) => ({
      id: String(c.id),
      confidence: Math.round((candidateIds.get(String(c.id)) ?? 0.7) * 100),
      match_reason: 'Khớp tương đồng Vector',
    }));
  }

  const byId = new Map(items.map((r) => [String(r.id), r]));
  const matches: VisualSearchMatch[] = [];
  for (const rk of ranked) {
    const row = byId.get(rk.id);
    if (!row) continue;
    const imgs = Array.isArray(row.images)
      ? (row.images as Array<{ url?: string }>)
      : [];
    matches.push({
      id: rk.id,
      short_code: (row.short_code as string | null) ?? null,
      title: (row.title as string | null) ?? 'Sản phẩm',
      zone_code: (row.zone_code as string | null) ?? null,
      inventory_status:
        (row.inventory_status as string | null) ??
        ((row.sale_status as string | null) === 'available' ? 'listed' : 'in_vault'),
      listed_price: typeof row.listed_price === 'number' ? row.listed_price : null,
      inbound_at: (row.inbound_at as string | null) ?? (row.created_at as string | null) ?? null,
      image_url: imgs[0]?.url ?? null,
      confidence: rk.confidence,
      match_reason: rk.match_reason,
    });
  }

  return { queryDescription, matches };
}
