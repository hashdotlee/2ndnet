import { z } from 'zod';
import { inngest } from '@/lib/inngest';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { productImageSchema } from '@/schemas/product.schema';
import {
  analyzeProductImagesWithSchema,
  type QuickCaptionTone,
} from '@/services/ai-analyzer';

const imageListSchema = z.array(productImageSchema);

export interface QueuedAnalysisOptions {
  captionTone?: QuickCaptionTone;
}

export async function markQueuedProductFailed(productId: string, reason: string) {
  const supabase = createSupabaseAdminClient();
  await supabase
    .from('products')
    .update({
      queue_status: 'failed',
      condition_notes: reason.slice(0, 500),
    })
    .eq('id', productId);
}

export async function executeQueuedProductAnalysis(
  productId: string,
  options: QueuedAnalysisOptions = {}
) {
  const supabase = createSupabaseAdminClient();
  const { data: existingRow, error: loadErr } = await supabase
    .from('products')
    .update({ queue_status: 'processing', condition_notes: null })
    .eq('id', productId)
    .select('seller_id, images, attributes, listed_price')
    .single();

  if (loadErr || !existingRow) {
    throw new Error(`Không tìm thấy sản phẩm ${productId}`);
  }

  const sellerId = String(existingRow.seller_id);
  const existingAttrs =
    (existingRow.attributes as Record<string, string | number | string[]> | null) ?? {};

  const inlineImages = await Promise.all(
    imageListSchema.parse(existingRow.images).map(async (img) => {
      const res = await fetch(img.url);
      if (!res.ok) throw new Error(`Tải ảnh thất bại: ${img.url}`);
      const buffer = Buffer.from(await res.arrayBuffer());
      return {
        base64: buffer.toString('base64'),
        mimeType: res.headers.get('content-type') ?? 'image/webp',
      };
    })
  );

  const { analysis } = await analyzeProductImagesWithSchema(
    inlineImages,
    options.captionTone ?? 'standard'
  );

  const suggestedMin = analysis.suggested_price_min > 0 ? analysis.suggested_price_min : null;
  const suggestedMax = analysis.suggested_price_max > 0 ? analysis.suggested_price_max : null;
  const autoListedPrice =
    existingRow.listed_price && existingRow.listed_price > 0
      ? existingRow.listed_price
      : suggestedMin;

  const { error: updateErr } = await supabase
    .from('products')
    .update({
      queue_status: 'ready',
      category_slug: analysis.category_slug,
      title: analysis.title,
      brand: analysis.brand,
      condition_percent: analysis.condition_percent,
      condition_notes: analysis.condition_notes,
      attributes: {
        ...existingAttrs,
        ...analysis.attributes,
      },
      missing_shots: analysis.missing_shots,
      suggested_price_min: suggestedMin,
      suggested_price_max: suggestedMax,
      listed_price: autoListedPrice,
      ai_caption: analysis.ai_caption,
    })
    .eq('id', productId);

  if (updateErr) {
    throw new Error(updateErr.message);
  }

  await invalidateSellerStorefrontCache(supabase, sellerId);

  return {
    productId,
    title: analysis.title,
    categorySlug: analysis.category_slug,
  };
}

export const analyzeProductJob = inngest.createFunction(
  {
    id: 'analyze-secondhand-product',
    triggers: [{ event: 'product/analyze.requested' }],
    retries: 2,
    concurrency: [
      { limit: 10 },
      { key: 'event.data.sellerId', limit: 3 },
    ],
  },
  async ({ event, step }) => {
    const productId = String(event.data.productId ?? '');
    if (!productId) return { ok: false };

    const captionTone =
      event.data.captionTone === 'concise' || event.data.captionTone === 'storytelling'
        ? event.data.captionTone
        : 'standard';

    try {
      const result = await step.run('analyze-vision-fast', async () =>
        executeQueuedProductAnalysis(productId, { captionTone })
      );
      return { ok: true, ...result };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi phân tích AI không xác định.';
      await markQueuedProductFailed(productId, message);
      throw err;
    }
  }
);
