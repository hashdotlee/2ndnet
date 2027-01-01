import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APP_CONFIG } from '@/config/app.config';
import { getStorefrontUpstashKey } from '@/lib/cache-tags';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { upstashGetJson, upstashSetJson } from '@/lib/upstash';
import { formatVnd } from '@/lib/links';
import { buildStorefrontJsonLd } from '@/lib/jsonld';
import { resolveEffectivePlan } from '@/services/plans';
import { StorefrontGallery } from '@/components/features/storefront/StorefrontGallery';
import type {
  PublicProduct,
  PublicSeller,
} from '@/components/features/storefront/ShortsReelsFeed';
import type { AttributeDefinition } from '@/schemas/category.schema';

interface PageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ item?: string }>;
}

interface StorefrontDataPayload {
  seller: PublicSeller;
  products: PublicProduct[];
  categoryNames: Record<string, string>;
  schemaLabels: Record<string, AttributeDefinition[]>;
}

const loadStorefront = cache(async (username: string): Promise<StorefrontDataPayload | null> => {
  const redisKey = getStorefrontUpstashKey(username);
  const cached = await upstashGetJson<StorefrontDataPayload>(redisKey);
  if (cached) return cached;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: sellerRow } = await supabase
    .from('profiles')
    .select(
      'id, username, display_name, zalo_phone, messenger_link, accent_color, banner_url, plan_id, plan_expires_at'
    )
    .eq('username', username)
    .single();

  if (!sellerRow) return null;

  const effectivePlan = resolveEffectivePlan(
    (sellerRow as { plan_id?: string | null }).plan_id,
    (sellerRow as { plan_expires_at?: string | null }).plan_expires_at
  );

  const seller: PublicSeller = {
    username: sellerRow.username,
    display_name: sellerRow.display_name,
    zalo_phone: sellerRow.zalo_phone,
    messenger_link: sellerRow.messenger_link,
    accent_color: sellerRow.accent_color,
    banner_url: sellerRow.banner_url,
    is_pro: effectivePlan.id === 'pro',
  };

  const [{ data: products }, { data: schemas }] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, category_slug, title, brand, condition_percent, condition_notes, listed_price, suggested_price_min, suggested_price_max, sale_status, ai_caption, images, attributes, created_at'
      )
      .eq('seller_id', sellerRow.id)
      .eq('queue_status', 'ready')
      .neq('sale_status', 'draft')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('category_schemas').select('slug, display_name, attribute_definitions'),
  ]);

  const publicProducts = (products ?? []) as PublicProduct[];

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

  const payload: StorefrontDataPayload = {
    seller,
    products: publicProducts,
    categoryNames,
    schemaLabels,
  };
  await upstashSetJson(redisKey, payload, 600);
  return payload;
});

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const { item } = await searchParams;
  const data = await loadStorefront(username);

  if (!data) {
    return { title: `Không tìm thấy gian hàng · ${APP_CONFIG.name}` };
  }

  const featured = item ? data.products.find((p) => p.id === item) : undefined;
  const title = featured?.title
    ? `${featured.title} (${formatVnd(featured.listed_price)}) · ${data.seller.display_name}`
    : `${data.seller.display_name} · ${APP_CONFIG.name}`;
  const description =
    featured?.ai_caption?.slice(0, 150) ??
    `Gian hàng đồ 2nd của ${data.seller.display_name} (${data.products.length} sản phẩm) trên ${APP_CONFIG.name}`;
  const image =
    featured?.images?.[0]?.url ?? data.seller.banner_url ?? data.products[0]?.images?.[0]?.url;

  const canonicalUrl = featured
    ? `${APP_CONFIG.url}/${username}?item=${featured.id}`
    : `${APP_CONFIG.url}/${username}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      images: image ? [{ url: image }] : undefined,
    },
  };
}

export default async function PublicStorefrontPage({ params, searchParams }: PageProps) {
  const { username } = await params;
  const { item } = await searchParams;
  const data = await loadStorefront(username);

  if (!data) notFound();

  const jsonLd = buildStorefrontJsonLd(
    data.seller,
    data.products,
    data.schemaLabels,
    item ?? null
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <StorefrontGallery
        seller={data.seller}
        products={data.products}
        categoryNames={data.categoryNames}
        schemaLabels={data.schemaLabels}
        initialItemId={item ?? null}
      />
    </>
  );
}
