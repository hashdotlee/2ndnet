import { inngest } from '@/lib/inngest';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { analyzeProductImages } from '@/services/ai-analyzer';
import { productImageSchema } from '@/schemas/product.schema';
import { z } from 'zod';

const imageListSchema = z.array(productImageSchema);

async function markProductFailed(productId: string, reason: string) {
  const supabase = createSupabaseAdminClient();
  await supabase
    .from('products')
    .update({
      queue_status: 'failed',
      condition_notes: reason.slice(0, 500),
    })
    .eq('id', productId);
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
        await markProductFailed(
          productId,
          error?.message ?? 'Phân tích AI thất bại sau khi thử lại.'
        );
      }
    },
  },
  async ({ event, step }) => {
    const productId = String(event.data.productId);

    const images = await step.run('mark-processing-and-load', async () => {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('products')
        .update({ queue_status: 'processing', condition_notes: null })
        .eq('id', productId)
        .select('images')
        .single();

      if (error || !data) {
        throw new Error(`Không tìm thấy sản phẩm ${productId}`);
      }
      return imageListSchema.parse(data.images);
    });

    const analysis = await step.run('gemini-vision-analyze', async () => {
      try {
        const inlineImages = await Promise.all(
          images.map(async (img) => {
            const res = await fetch(img.url);
            if (!res.ok) throw new Error(`Tải ảnh thất bại: ${img.url}`);
            const buffer = Buffer.from(await res.arrayBuffer());
            return {
              base64: buffer.toString('base64'),
              mimeType: res.headers.get('content-type') ?? 'image/webp',
            };
          })
        );
        return await analyzeProductImages(inlineImages);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Lỗi gọi Gemini API.';
        await markProductFailed(productId, message);
        throw err;
      }
    });

    await step.run('save-ready-product', async () => {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase
        .from('products')
        .update({
          queue_status: 'ready',
          category_slug: analysis.category_slug,
          title: analysis.title,
          brand: analysis.brand,
          condition_percent: analysis.condition_percent,
          condition_notes: analysis.condition_notes,
          attributes: analysis.attributes,
          missing_shots: analysis.missing_shots,
          suggested_price_min: analysis.suggested_price_min,
          suggested_price_max: analysis.suggested_price_max,
          listed_price: analysis.suggested_price_min,
          ai_caption: analysis.ai_caption,
        })
        .eq('id', productId);

      if (error) throw new Error(error.message);
    });

    return { ok: true, productId };
  }
);
