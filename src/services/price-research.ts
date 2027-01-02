import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';
import { safeParseAiJson } from '@/lib/ai-json';
import { upstashGetJson, upstashSetJson } from '@/lib/upstash';
import {
  filterAndAnalyzePriceSources,
  lookupInternalMarketComps,
  normalizeProductKey,
  recordMarketPricePoint,
  resolveConditionBucket,
  type PriceConfidence,
} from '@/lib/market-price-engine';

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
  p25: z.number().int().nonnegative().optional(),
  median: z.number().int().nonnegative().optional(),
  p75: z.number().int().nonnegative().optional(),
  confidence: z.enum(['high', 'medium', 'low']).optional(),
  internal_sample_count: z.number().int().nonnegative().optional(),
  normalized_key: z.string().optional(),
});

export type MarketPriceResult = z.infer<typeof marketPriceResultSchema>;

export async function researchMarketPrice(input: {
  title: string;
  brand?: string;
  categorySlug?: string | null;
  conditionPercent?: number | null;
}): Promise<MarketPriceResult> {
  const keyword = [input.brand && input.brand !== 'Không rõ' ? input.brand : '', input.title]
    .filter(Boolean)
    .join(' ')
    .trim();

  const normalizedKey = normalizeProductKey({ brand: input.brand, title: input.title });
  const conditionBucket = resolveConditionBucket(input.conditionPercent);

  // 48-hour Upstash Redis Semantic Price Cache (saves ~60-80% Google Search Grounding costs & <15ms latency)
  const condBucket = Math.round((input.conditionPercent ?? 90) / 10) * 10;
  const cacheKey = `cache:v2:price:${normalizedKey}:${condBucket}`;
  const cached = await upstashGetJson<MarketPriceResult>(cacheKey);
  if (cached && cached.suggested_price > 0) {
    return cached;
  }

  // Parallel: lookup internal historical comps while querying Gemini Web Search
  const internalCompsPromise = lookupInternalMarketComps({
    normalizedKey,
    conditionBucket,
  });

  const prompt = [
    `Tìm giá bán đồ cũ (2nd) cho "${keyword}" (độ mới ~${input.conditionPercent ?? 90}%) CHỈ từ các nguồn: facebook.com, threads.net, instagram.com, và thêm jp.mercari.com, auctions.yahoo.co.jp nếu có.`,
    'TUYỆT ĐỐI KHÔNG lấy nguồn từ Shopee (shopee.vn), Lazada, Tiki hay sàn TMĐT khác.',
    'TUYỆT ĐỐI KHÔNG lấy giá phụ kiện (ốp lưng, dây sạc, hộp rỗng, xác máy) nếu sản phẩm chính là máy/sản phẩm hoàn chỉnh.',
    'Nếu nguồn từ Mercari hoặc Yahoo Auctions (Nhật), hãy quy đổi giá sang VNĐ.',
    'Chỉ trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thừa):',
    '{"suggested_price": 0, "price_history": [{"label": "T9", "price": 0}, {"label": "T10", "price": 0}, {"label": "T11", "price": 0}, {"label": "Hiện tại", "price": 0}], "top_sources": [{"platform": "Facebook|Threads|Instagram|Mercari|Yahoo Auctions", "title": "...", "price": 0, "url": "https://..."}]}',
    'Yêu cầu: price_history gồm 4 mốc thời gian gần nhất (VNĐ); top_sources gồm từ 5 đến 10 nguồn tham khảo tốt nhất, sát với sản phẩm nhất.',
  ].join('\n');

  const ai = createGeminiClient();
  const [response, internalComps] = await Promise.all([
    ai.models.generateContent({
      model: APP_CONFIG.ai.model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        tools: [{ googleSearch: {} }],
        maxOutputTokens: APP_CONFIG.ai.maxPriceResearchOutputTokens,
      },
    }),
    internalCompsPromise,
  ]);

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Không tìm thấy dữ liệu giá thị trường.');
  }

  const parsed = marketPriceResultSchema.parse(safeParseAiJson(rawText));
  const nonEcommerceSources = parsed.top_sources
    .filter((src) => {
      const p = src.platform.toLowerCase();
      const u = (src.url ?? '').toLowerCase();
      return !p.includes('shopee') && !u.includes('shopee.');
    })
    .slice(0, 10);

  // Layer 2: Statistical outlier & accessory filtering (P25 / Median / P75)
  const webStats = filterAndAnalyzePriceSources(nonEcommerceSources, keyword);
  const webMedian = webStats.median > 0 ? webStats.median : parsed.suggested_price;

  // Layer 4: Blend internal sold/listed comps with cleaned web median
  let blendedPrice = webMedian;
  let blendedP25 = webStats.p25 || Math.round(webMedian * 0.85);
  let blendedP75 = webStats.p75 || Math.round(webMedian * 1.15);
  let confidence: PriceConfidence = webStats.confidence;

  if (internalComps && internalComps.median > 0) {
    // Weight shifts toward internal data as real sold samples accumulate (up to 75%)
    const internalWeight =
      internalComps.soldCount > 0
        ? Math.min(0.75, internalComps.soldCount / (internalComps.soldCount + 3))
        : Math.min(0.35, internalComps.sampleCount / (internalComps.sampleCount + 5));

    if (webMedian > 0) {
      blendedPrice = Math.round(
        internalWeight * internalComps.median + (1 - internalWeight) * webMedian
      );
      blendedP25 = Math.round(
        internalWeight * internalComps.p25 + (1 - internalWeight) * blendedP25
      );
      blendedP75 = Math.round(
        internalWeight * internalComps.p75 + (1 - internalWeight) * blendedP75
      );
    } else {
      blendedPrice = internalComps.median;
      blendedP25 = internalComps.p25;
      blendedP75 = internalComps.p75;
    }

    if (internalComps.soldCount >= 3 || internalComps.sampleCount + webStats.sampleCount >= 5) {
      confidence = 'high';
    } else if (confidence === 'low' && internalComps.sampleCount >= 1) {
      confidence = 'medium';
    }
  }

  const finalResult: MarketPriceResult = {
    ...parsed,
    suggested_price: blendedPrice,
    top_sources: webStats.cleanedSources.length > 0 ? webStats.cleanedSources : nonEcommerceSources,
    p25: blendedP25,
    median: blendedPrice,
    p75: blendedP75,
    confidence,
    internal_sample_count: internalComps?.sampleCount ?? 0,
    normalized_key: normalizedKey,
  };

  if (finalResult.suggested_price > 0) {
    await Promise.all([
      upstashSetJson(cacheKey, finalResult, 48 * 3600),
      // Record cleaned web comp into internal price history DB
      recordMarketPricePoint({
        categorySlug: input.categorySlug,
        brand: input.brand,
        title: input.title,
        conditionPercent: input.conditionPercent,
        listedPrice: webMedian,
        source: 'web_comp',
      }),
    ]);
  }

  return finalResult;
}
