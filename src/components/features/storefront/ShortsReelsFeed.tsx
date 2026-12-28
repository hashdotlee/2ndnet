'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Flag, Home, MessageCircle, RotateCcw, Ruler, Send, Share2, X } from 'lucide-react';
import {
  ActionButton,
  AttributeChips,
  BottomDrawer,
  InfoTrigger,
  SlideshowEngine,
  StatusPill,
  type SlideshowImage,
} from '@/components/ui';
import {
  buildMessengerLink,
  buildProductShareUrl,
  buildZaloDeepLink,
  formatVnd,
} from '@/lib/links';
import { UI_CONFIG } from '@/config/ui.config';
import {
  DIMENSION_ATTRIBUTE_KEYS,
  formatDimensionNumbers,
  getProductDimensions,
} from '@/lib/dimensions';
import { GROUP_ITEMS_KEY, GROUP_POST_KEY } from '@/lib/group-items';
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
import { isPromoActive } from '@/lib/break-even-discount';
import { VisualScaleCard } from '@/components/ui/VisualScaleCard';
import type { AttributeDefinition } from '@/schemas/category.schema';

export interface PublicProduct {
  id: string;
  category_slug: string | null;
  title: string | null;
  brand: string | null;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  suggested_price_min?: number | null;
  suggested_price_max?: number | null;
  sale_status: 'available' | 'reserved' | 'sold';
  ai_caption: string | null;
  images: SlideshowImage[];
  attributes: Record<string, string | number | string[]>;
}

export interface PublicSeller {
  username: string;
  display_name: string;
  zalo_phone: string | null;
  messenger_link: string | null;
  accent_color?: string | null;
  banner_url?: string | null;
}

interface ShortsReelsFeedProps {
  seller: PublicSeller;
  products: PublicProduct[];
  schemaLabels: Record<string, AttributeDefinition[]>;
  initialProductId: string;
  onClose: () => void;
}

export function ShortsReelsFeed({
  seller,
  products,
  schemaLabels,
  initialProductId,
  onClose,
}: ShortsReelsFeedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());
  const endCardRef = useRef<HTMLElement | null>(null);
  const [activeId, setActiveId] = useState(initialProductId);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reportProductId, setReportProductId] = useState<string | null>(null);
  const [reportSent, setReportSent] = useState(false);
  const [scaleModalProduct, setScaleModalProduct] = useState<PublicProduct | null>(null);
  const [contactHint, setContactHint] = useState<string | null>(null);

  function showContactHint(msg: string) {
    setContactHint(msg);
    window.setTimeout(() => setContactHint(null), 2200);
  }

  useEffect(() => {
    const target = itemRefs.current.get(initialProductId);
    target?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  }, [initialProductId]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const id = entry.target.getAttribute('data-product-id');
            if (id) setActiveId(id);
          }
        });
      },
      { root, threshold: 0.65 }
    );

    itemRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [products]);

  function handleAutoAdvance(currentIndex: number) {
    if (!UI_CONFIG.shorts.autoAdvanceNextPost) return;
    const nextProduct = products[currentIndex + 1];
    if (nextProduct) {
      itemRefs.current.get(nextProduct.id)?.scrollIntoView({ behavior: 'smooth' });
    } else {
      endCardRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }

  async function handleShare(productId: string) {
    const url = buildProductShareUrl(window.location.origin, seller.username, productId);
    await navigator.clipboard.writeText(url);
    setCopiedId(productId);
    window.setTimeout(() => setCopiedId(null), 1600);
  }

  function mapAttributes(product: PublicProduct) {
    const defs = product.category_slug ? (schemaLabels[product.category_slug] ?? []) : [];
    const labelByKey = new Map(defs.map((d) => [d.key, d.label]));
    return Object.entries(product.attributes ?? {})
      .filter(
        ([key]) =>
          !DIMENSION_ATTRIBUTE_KEYS.has(key) &&
          key !== CAPTURE_PROVINCE_KEY &&
          key !== GROUP_POST_KEY &&
          key !== GROUP_ITEMS_KEY
      )
      .map(([key, value]) => ({
        label: labelByKey.get(key) ?? key,
        value: Array.isArray(value) ? value : String(value),
      }));
  }

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-canvas)]">
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng trình xem Shorts"
        className="fixed top-4 left-4 z-50 flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-overlay)] text-[var(--text-primary)] backdrop-blur-sm"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        ref={containerRef}
        className="mx-auto h-[100dvh] w-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll scroll-smooth"
      >
        {products.map((product, idx) => {
          const attrs = mapAttributes(product);
          const dims = getProductDimensions(product.attributes);
          const shareUrl =
            typeof window !== 'undefined'
              ? buildProductShareUrl(window.location.origin, seller.username, product.id)
              : '';
          const isExpanded = expandedId === product.id;

          return (
            <section
              key={product.id}
              data-product-id={product.id}
              ref={(el) => {
                if (el) itemRefs.current.set(product.id, el);
                else itemRefs.current.delete(product.id);
              }}
              className="relative h-[100dvh] w-full snap-start overflow-hidden bg-[var(--bg-canvas)]"
            >
              <SlideshowEngine
                images={product.images}
                mode="reels"
                active={activeId === product.id}
                onComplete={() => handleAutoAdvance(idx)}
              />

              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/90 via-black/55 to-transparent" />

              <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-3">
                {seller.zalo_phone ? (
                  <a
                    href={buildZaloDeepLink(seller.zalo_phone, product, shareUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn qua Zalo"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-foreground)] shadow-lg active:scale-95"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => showContactHint('Chủ shop chưa gắn số Zalo (Demo CTA)')}
                    aria-label="Nhắn qua Zalo"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-foreground)] shadow-lg active:scale-95"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </button>
                )}

                {seller.messenger_link ? (
                  <a
                    href={buildMessengerLink(seller.messenger_link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn qua Messenger"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-overlay)] text-[var(--text-primary)] backdrop-blur-sm active:scale-95"
                  >
                    <Send className="h-5 w-5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => showContactHint('Chủ shop chưa gắn link Messenger (Demo CTA)')}
                    aria-label="Nhắn qua Messenger"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-overlay)] text-[var(--text-primary)] backdrop-blur-sm active:scale-95"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleShare(product.id)}
                  aria-label="Sao chép link sản phẩm"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-overlay)] text-[var(--text-primary)] backdrop-blur-sm active:scale-95"
                >
                  {copiedId === product.id ? (
                    <Check className="h-5 w-5 text-[var(--accent-primary)]" />
                  ) : (
                    <Share2 className="h-5 w-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportSent(false);
                    setReportProductId(product.id);
                  }}
                  aria-label="Báo cáo bài đăng"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-overlay)] text-white backdrop-blur-sm hover:text-[var(--status-sold)] active:scale-95"
                >
                  <Flag className="h-5 w-5" />
                </button>

                <InfoTrigger
                  title="Thông số & Tình trạng"
                  ariaLabel="Xem toàn bộ thông số"
                  content={
                    <div className="space-y-3 text-[var(--text-sm)]">
                      {dims && (
                        <VisualScaleCard
                          dimensions={dims}
                          productLabel={product.title ?? 'Sản phẩm'}
                        />
                      )}
                      {product.condition_notes && (
                        <p className="text-[var(--text-primary)]">{product.condition_notes}</p>
                      )}
                      {attrs.length > 0 && (
                        <ul className="space-y-1.5">
                          {attrs.map((a) => (
                            <li key={a.label} className="flex justify-between gap-2">
                              <span className="text-[var(--text-secondary)]">{a.label}</span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {Array.isArray(a.value) ? a.value.join(', ') : a.value}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  }
                />
              </div>

              <div className="absolute right-16 bottom-6 left-4 z-20 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={product.sale_status} />
                  {product.condition_percent !== null && (
                    <span className="rounded-[var(--radius-full)] bg-[var(--bg-overlay)] px-2.5 py-1 text-[var(--text-xs)] font-semibold text-[var(--text-primary)]">
                      {product.condition_percent}%
                    </span>
                  )}
                  {dims && (
                    <button
                      type="button"
                      onClick={() => setScaleModalProduct(product)}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-full)] bg-[var(--bg-overlay)] px-2.5 py-1 text-[var(--text-xs)] font-semibold text-[var(--accent-primary)] backdrop-blur-sm hover:bg-white/15"
                    >
                      <Ruler className="h-3.5 w-3.5" />
                      {formatDimensionNumbers(dims, true)}
                    </button>
                  )}
                </div>

                <h2 className="text-[var(--text-lg)] font-bold leading-snug text-[var(--text-primary)]">
                  {product.title ?? 'Sản phẩm 2nd'}
                </h2>

                {(() => {
                  const promoActive = isPromoActive(product.attributes);
                  const origPrice =
                    promoActive && typeof product.attributes?.promo_original_price === 'number'
                      ? product.attributes.promo_original_price
                      : null;
                  const discountPct =
                    promoActive && typeof product.attributes?.promo_discount_percent === 'number'
                      ? product.attributes.promo_discount_percent
                      : null;

                  const attrMarket =
                    typeof product.attributes?.market_price === 'number' &&
                    product.attributes.market_price > 0
                      ? product.attributes.market_price
                      : null;
                  const marketMin = product.suggested_price_min ?? attrMarket;
                  const marketMax = product.suggested_price_max ?? null;
                  const marketBaseline =
                    marketMin && marketMax && marketMax > marketMin
                      ? Math.round((marketMin + marketMax) / 2)
                      : marketMin;
                  const cheaperPct =
                    marketBaseline &&
                    product.listed_price &&
                    product.listed_price > 0 &&
                    product.listed_price < marketBaseline
                      ? Math.round(((marketBaseline - product.listed_price) / marketBaseline) * 100)
                      : 0;

                  return (
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="text-[var(--text-xl)] font-bold text-[var(--accent-primary)]">
                          {formatVnd(product.listed_price)}
                        </p>
                        {origPrice && origPrice > (product.listed_price ?? 0) && (
                          <span className="text-[13px] text-white/55 line-through">
                            {formatVnd(origPrice)}
                          </span>
                        )}
                        {discountPct && discountPct > 0 && (
                          <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                            -{discountPct}%
                          </span>
                        )}
                      </div>

                      {marketMin && marketMin > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                          <span className="text-white/75">
                            Giá thị trường:{' '}
                            <strong className="text-white">
                              {formatVnd(marketMin)}
                              {marketMax && marketMax > marketMin
                                ? ` – ${formatVnd(marketMax)}`
                                : ''}
                            </strong>
                          </span>
                          {cheaperPct >= 5 && (
                            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300">
                              Rẻ hơn ~{cheaperPct}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <AttributeChips items={attrs} />

                {product.ai_caption && (
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : product.id)}
                    className="block text-left text-[var(--text-sm)] text-[var(--text-secondary)]"
                  >
                    <span className={isExpanded ? '' : 'line-clamp-2'}>{product.ai_caption}</span>
                  </button>
                )}
              </div>
            </section>
          );
        })}

        <section
          ref={endCardRef}
          data-product-id="__end__"
          className="flex h-[100dvh] w-full snap-start flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-8 text-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--accent-primary)] border border-[var(--border-subtle)]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[var(--text-xl)] font-bold text-white">Đã xem hết bài</h2>
            <p className="text-[var(--text-sm)] text-[var(--text-secondary)]">
              Bạn đã xem hết {products.length} sản phẩm của {seller.display_name}.
            </p>
          </div>
          <div className="mt-2 flex w-full max-w-[260px] flex-col gap-2">
            <ActionButton fullWidth onClick={onClose}>
              <Home className="h-4 w-4" />
              Quay về trang chủ shop
            </ActionButton>
            <ActionButton
              variant="surface"
              fullWidth
              onClick={() => {
                const first = products[0];
                if (first) {
                  itemRefs.current.get(first.id)?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Xem lại từ đầu
            </ActionButton>
          </div>
        </section>
      </div>

      {contactHint && (
        <div className="fixed top-16 right-4 left-4 z-[90] mx-auto max-w-[360px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-center text-[var(--text-sm)] text-[var(--text-primary)] shadow-lg">
          {contactHint}
        </div>
      )}

      <BottomDrawer
        open={Boolean(scaleModalProduct)}
        onClose={() => setScaleModalProduct(null)}
        title="Kích thước & Tỉ lệ thực tế"
      >
        {scaleModalProduct && getProductDimensions(scaleModalProduct.attributes) && (
          <VisualScaleCard
            dimensions={getProductDimensions(scaleModalProduct.attributes)!}
            productLabel={scaleModalProduct.title ?? 'Sản phẩm'}
          />
        )}
      </BottomDrawer>

      <BottomDrawer
        open={Boolean(reportProductId)}
        onClose={() => setReportProductId(null)}
        title="Báo cáo bài đăng"
      >
        {reportSent ? (
          <p className="py-2 text-[var(--text-base)] text-[var(--accent-primary)]">
            Đã ghi nhận báo cáo của bạn. Cảm ơn bạn đã giúp cộng đồng an toàn hơn!
          </p>
        ) : (
          <div className="space-y-2">
            {[
              'Hàng giả, hàng nhái hoặc vi phạm bản quyền',
              'Thông tin, hình ảnh sai lệch thực tế',
              'Mặt hàng cấm hoặc nội dung không phù hợp',
            ].map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setReportSent(true)}
                className="flex min-h-[44px] w-full items-center rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 text-left text-[var(--text-sm)] text-[var(--text-primary)] hover:bg-white/10"
              >
                {reason}
              </button>
            ))}
          </div>
        )}
      </BottomDrawer>
    </div>
  );
}
