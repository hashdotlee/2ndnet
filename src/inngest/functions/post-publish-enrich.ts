import { inngest } from '@/lib/inngest';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  buildProductEmbeddingDocument,
  generateTextEmbedding768,
} from '@/services/embeddings';

export async function runPostPublishEnrichment(productId: string, sellerId: string) {
  const supabase = createSupabaseAdminClient();
  const { data: row } = await supabase
    .from('products')
    .select('title, brand, category_slug, item_family, condition_notes, attributes')
    .eq('id', productId)
    .maybeSingle();

  if (row) {
    const r = row as Record<string, unknown>;
    const doc = buildProductEmbeddingDocument({
      title: (r.title as string | null) ?? null,
      brand: (r.brand as string | null) ?? null,
      categorySlug: (r.category_slug as string | null) ?? null,
      itemFamily: (r.item_family as string | null) ?? null,
      conditionNotes: (r.condition_notes as string | null) ?? null,
      attributes: (r.attributes as Record<string, unknown> | null) ?? null,
    });
    const vec = await generateTextEmbedding768(doc);
    if (vec) {
      await supabase
        .from('products')
        .update({ embedding: JSON.stringify(vec) })
        .eq('id', productId)
        .then(() => undefined, () => undefined);
    }
  }

  await invalidateSellerStorefrontCache(supabase, sellerId);
}

export const postPublishEnrichJob = inngest.createFunction(
  {
    id: 'post-publish-enrich-product',
    triggers: [{ event: 'product/published' }],
    retries: 2,
    concurrency: [
      { limit: 12 },
      { key: 'event.data.sellerId', limit: 3 },
    ],
  },
  async ({ event, step }) => {
    const productId = String(event.data.productId ?? '');
    const sellerId = String(event.data.sellerId ?? '');
    if (!productId || !sellerId) return { ok: false };

    await step.run('generate-vector-and-invalidate-cache', async () => {
      await runPostPublishEnrichment(productId, sellerId);
    });

    return { ok: true, productId };
  }
);
