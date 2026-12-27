import { z } from 'zod';
import { inngest } from '@/lib/inngest';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { CaptionStyle, PricingScenario } from '@/lib/posting-strategy';
import { productImageSchema } from '@/schemas/product.schema';
import { analyzeProductImagesWithSchema } from '@/services/ai-analyzer';
import { analyzeGroupImages } from '@/services/group-analyzer';
import {
  buildProductEmbeddingDocument,
  generateTextEmbedding768,
} from '@/services/embeddings';

const imageListSchema = z.array(productImageSchema);

export interface QueuedAnalysisOptions {
  mode?: 'single' | 'group';
  webSearch?: boolean;
  pricingScenario?: PricingScenario;
  captionStyle?: CaptionStyle;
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
  options: QueuedAnalysisOptions = {},
  preloadedInlineImages?: Array<{ base64: string; mimeType: string }>
) {
  const supabase = createSupabaseAdminClient();
  const { data: existingRow, error: loadErr } = await supabase
    .from('products')
    .update({ queue_status: 'processing', condition_notes: null })
    .eq('id', productId)
    .select('images, attributes')
    .single();

  if (loadErr || !existingRow) {
    throw new Error(`Không tìm thấy sản phẩm ${productId}`);
  }

  const existingAttrs =
    (existingRow.attributes as Record<string, string | number | string[]> | null) ?? {};

  const inlineImages =
    preloadedInlineImages && preloadedInlineImages.length > 0
      ? preloadedInlineImages
      : await Promise.all(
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

  const strategy = {
    pricingScenario: options.pricingScenario ?? 'standard',
    captionStyle: options.captionStyle ?? 'standard',
  };

  const analysis =
    options.mode === 'group'
      ? await analyzeGroupImages(inlineImages, Boolean(options.webSearch), strategy)
      : (await analyzeProductImagesWithSchema(inlineImages, Boolean(options.webSearch), strategy))
          .analysis;

  // Keep item strictly PRIVATE ('in_vault') after analysis, with reference price only!
  const mergedAttributes: Record<string, string | number | string[]> = {
    ...analysis.attributes,
    ...existingAttrs,
    inventory_status: 'in_vault',
  };

  const embeddingDoc = buildProductEmbeddingDocument({
    title: analysis.title,
    brand: analysis.brand,
    categorySlug: analysis.category_slug,
    conditionNotes: analysis.condition_notes,
    attributes: mergedAttributes,
  });
  const embeddingVec = await generateTextEmbedding768(embeddingDoc);

  const baseUpdate = {
    queue_status: 'ready',
    category_slug: analysis.category_slug,
    title: analysis.title,
    brand: analysis.brand,
    condition_percent: analysis.condition_percent,
    condition_notes: analysis.condition_notes,
    attributes: mergedAttributes,
    missing_shots: analysis.missing_shots,
    suggested_price_min: analysis.suggested_price_min,
    suggested_price_max: analysis.suggested_price_max,
    listed_price: null, // User will set final selling price before switching to Public
    ai_caption: analysis.ai_caption,
  };

  let { error: saveErr } = await supabase
    .from('products')
    .update({
      ...baseUpdate,
      inventory_status: 'in_vault',
      ...(embeddingVec ? { embedding: JSON.stringify(embeddingVec) } : {}),
    })
    .eq('id', productId);

  if (saveErr && saveErr.message.toLowerCase().includes('column')) {
    const retry = await supabase.from('products').update(baseUpdate).eq('id', productId);
    saveErr = retry.error;
  }

  if (saveErr) throw new Error(saveErr.message);
  return analysis;
}

export const analyzeProductJob = inngest.createFunction(
  {
    id: 'analyze-product-images',
    triggers: [{ event: 'product/analyze.requested' }],
    retries: 1,
    concurrency: [
      { limit: 8 },
      { key: 'event.data.sellerId', limit: 2 },
    ],
    onFailure: async ({ event, error }) => {
      const productId = String(event.data.event.data.productId ?? '');
      if (productId) {
        await markQueuedProductFailed(
          productId,
          error?.message ?? 'Phân tích AI thất bại sau khi thử lại.'
        );
      }
    },
  },
  async ({ event, step }) => {
    const productId = String(event.data.productId);
    const options: QueuedAnalysisOptions = {
      mode: event.data.mode === 'group' ? 'group' : 'single',
      webSearch: Boolean(event.data.webSearch),
      pricingScenario: event.data.pricingScenario,
      captionStyle: event.data.captionStyle,
    };

    await step.run('analyze-and-save-private-vault', async () => {
      try {
        await executeQueuedProductAnalysis(productId, options);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Lỗi gọi Gemini API.';
        await markQueuedProductFailed(productId, message);
        throw err;
      }
    });

    return { ok: true, productId };
  }
);
