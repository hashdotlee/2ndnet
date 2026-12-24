import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { formatVnd } from '@/lib/links';
import { StorefrontGallery } from '@/components/features/storefront/StorefrontGallery';
import type {
  PublicProduct,
  PublicSeller,
} from '@/components/features/storefront/ShortsReelsFeed';
import type { AttributeDefinition } from '@/schemas/category.schema';

interface BundlePageProps {
  params: Promise<{ slug: string }>;
}

async function loadBundle(slug: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: bundle } = await supabase
    .from('bundles')
    .select('id, seller_id, title, bundle_price')
    .eq('slug', slug)
    .eq('is_active', true)
    .single();

  if (!bundle) return null;

  const [{ data: seller }, { data: products }, { data: schemas }] = await Promise.all([
    supabase
      .from('profiles')
      .select('username, display_name, zalo_phone, messenger_link')
      .eq('id', bundle.seller_id)
      .single(),
    supabase
      .from('products')
      .select(
        'id, category_slug, title, brand, condition_percent, condition_notes, listed_price, sale_status, ai_caption, images, attributes'
      )
      .eq('bundle_id', bundle.id)
      .eq('queue_status', 'ready')
      .order('created_at', { ascending: false }),
    supabase.from('category_schemas').select('slug, display_name, attribute_definitions'),
  ]);

  if (!seller) return null;

  const categoryNames: Record<string, string> = {};
  const schemaLabels: Record<string, AttributeDefinition[]> = {};
  (schemas ?? []).forEach((s) => {
    const row = s as {
      slug: string;
      display_name: string;
      attribute_definitions: AttributeDefinition[];
    };
    categoryNames[row.slug] = row.display_name;
    schemaLabels[row.slug] = row.attribute_definitions ?? [];
  });

  return {
    bundle: bundle as { title: string; bundle_price: number },
    seller: seller as PublicSeller,
    products: (products ?? []) as PublicProduct[],
    categoryNames,
    schemaLabels,
  };
}

export async function generateMetadata({ params }: BundlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadBundle(slug);
  if (!data) return { title: `Combo không tồn tại · ${APP_CONFIG.name}` };

  const title = `${data.bundle.title} (${formatVnd(data.bundle.bundle_price)}) · ${APP_CONFIG.name}`;
  return {
    title,
    openGraph: {
      title,
      images: data.products[0]?.images?.[0]?.url
        ? [{ url: data.products[0].images[0].url }]
        : undefined,
    },
  };
}

export default async function BundlePage({ params }: BundlePageProps) {
  const { slug } = await params;
  const data = await loadBundle(slug);
  if (!data) notFound();

  return (
    <StorefrontGallery
      seller={data.seller}
      products={data.products}
      categoryNames={data.categoryNames}
      schemaLabels={data.schemaLabels}
      subtitle={`Pass Combo: ${data.bundle.title} · ${formatVnd(data.bundle.bundle_price)}`}
    />
  );
}
