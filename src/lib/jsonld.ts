import { APP_CONFIG } from '@/config/app.config';
import type {
  PublicProduct,
  PublicSeller,
} from '@/components/features/storefront/ShortsReelsFeed';
import type { AttributeDefinition } from '@/schemas/category.schema';

function buildProductNode(
  seller: PublicSeller,
  product: PublicProduct,
  schemaLabels: Record<string, AttributeDefinition[]>
) {
  const defs = product.category_slug ? (schemaLabels[product.category_slug] ?? []) : [];
  const labelMap = new Map(defs.map((d) => [d.key, d.label]));
  const productUrl = `${APP_CONFIG.url}/${seller.username}?item=${product.id}`;

  const additionalProperty = Object.entries(product.attributes ?? {})
    .map(([key, val]) => ({
      '@type': 'PropertyValue',
      name: labelMap.get(key) ?? key,
      value: Array.isArray(val) ? val.join(', ') : String(val),
    }))
    .filter((prop) => prop.value.trim().length > 0);

  if (product.condition_percent !== null) {
    additionalProperty.unshift({
      '@type': 'PropertyValue',
      name: 'Độ mới',
      value: `${product.condition_percent}%`,
    });
  }

  return {
    '@type': 'Product',
    name: product.title ?? 'Sản phẩm đồ cũ',
    description:
      product.ai_caption ??
      product.condition_notes ??
      `Sản phẩm 2nd của ${seller.display_name} trên ${APP_CONFIG.name}`,
    image: product.images.map((img) => img.url),
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    itemCondition: 'https://schema.org/UsedCondition',
    additionalProperty,
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'VND',
      price: product.listed_price ?? 0,
      availability:
        product.sale_status === 'available'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/UsedCondition',
      seller: {
        '@type': 'Person',
        name: seller.display_name,
        url: `${APP_CONFIG.url}/${seller.username}`,
      },
    },
  };
}

export function buildStorefrontJsonLd(
  seller: PublicSeller,
  products: PublicProduct[],
  schemaLabels: Record<string, AttributeDefinition[]>,
  featuredItemId?: string | null
) {
  const featured = featuredItemId
    ? products.find((p) => p.id === featuredItemId)
    : null;

  if (featured) {
    return {
      '@context': 'https://schema.org',
      ...buildProductNode(seller, featured, schemaLabels),
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${seller.display_name} · ${APP_CONFIG.name}`,
    url: `${APP_CONFIG.url}/${seller.username}`,
    numberOfItems: products.length,
    itemListElement: products.slice(0, 30).map((product, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: buildProductNode(seller, product, schemaLabels),
    })),
  };
}
