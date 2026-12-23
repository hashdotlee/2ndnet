import { inngest } from '@/lib/inngest';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { analyzeProductImages } from '@/services/ai-analyzer';
import { productImageSchema } from '@/schemas/product.schema';
import { z } from 'zod';

const imageListSchema = z.array(productImageSchema);

export const analyzeProductJob = inngest.createFunction(
  {
    id: 'analyze-product-images',
    triggers: [{ event: 'product/analyze.requested' }],
    retries: 2,
  },
  async ({ event, step }) => {
    const productId = String(event.data.productId);

    const images = await step.run('mark-processing-and-load', async () => {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase
        .from('products')
        .update({ queue_status: 'processing' })
        .eq('id', productId)
        .select('images')
        .single();

      if (error || !data) {
        throw new Error(`Không tìm thấy sản phẩm ${productId}`);
      }
      return imageListSchema.parse(data.images);
    });

    try {
      const analysis = await step.run('gemini-vision-analyze', async () => {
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
        return analyzeProductImages(inlineImages);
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
    } catch (err) {
      await step.run('mark-failed', async () => {
        const supabase = createSupabaseAdminClient();
        await supabase
          .from('products')
          .update({ queue_status: 'failed' })
          .eq('id', productId);
      });
      throw err;
    }
  }
);
