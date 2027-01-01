'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Home, MessageCircle, RotateCcw, Send, Share2, X } from 'lucide-react';
import {
  AttributeChips,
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
import { CAPTURE_PROVINCE_KEY } from '@/lib/location';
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
  created_at?: string | null;
}

export interface PublicSeller {
  username: string;
  display_name: string;
  zalo_phone: string | null;
  messenger_link: string | null;
  accent_color?: string | null;
  banner_url?: string | null;
  is_pro?: boolean;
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
  const [contactHint, setContactHint] = useState<string | null>(null);

  function showContactHint(msg: string) {
    setContactHint(msg);
    window.setTimeout(() => setContactHint(null), 2200);
  }

  useEffect(() => {
    const target = itemRefs.current.get(initialProductId);
    target?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  }, [initialProductId]);

  // Preload next 2 products' first image for 0ms swipe transitions on Zalo/Messenger WebView
  useEffect(() => {
    const idx = products.findIndex((p) => p.id === activeId);
    if (idx < 0) return;
    for (let offset = 1; offset <= UI_CONFIG.shorts.preloadNextPosts; offset += 1) {
      const nextUrl = products[idx + offset]?.images?.[0]?.url;
      if (nextUrl) {
        const img = new window.Image();
        img.src = nextUrl;
      }
    }
  }, [activeId, products]);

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
      .filter(([key]) => key !== CAPTURE_PROVINCE_KEY && key !== 'inventory_status')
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
        aria-label="Đóng trình xem toàn màn hình"
        className="fixed top-4 left-4 z-50 flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md active:scale-95"
      >
        <X className="h-5 w-5" />
      </button>

      {contactHint && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-black shadow-xl">
          {contactHint}
        </div>
      )}

      <div
        ref={containerRef}
        className="mx-auto h-[100dvh] w-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll scroll-smooth"
      >
        {products.map((product, idx) => {
          const attrs = mapAttributes(product);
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

              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />

              {/* Right Action Rail */}
              <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-3">
                {seller.zalo_phone ? (
                  <a
                    href={buildZaloDeepLink(seller.zalo_phone, product, shareUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn qua Zalo"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-lg active:scale-95"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => showContactHint('Chủ shop chưa cập nhật số Zalo.')}
                    aria-label="Nhắn qua Zalo"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white/60 backdrop-blur-md"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </button>
                )}

                {seller.messenger_link && (
                  <a
                    href={buildMessengerLink(seller.messenger_link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nhắn qua Messenger"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/20 backdrop-blur-md active:scale-95"
                  >
                    <Send className="h-5 w-5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void handleShare(product.id)}
                  aria-label="Chia sẻ món đồ"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/20 backdrop-blur-md active:scale-95"
                >
                  {copiedId === product.id ? (
                    <Check className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <Share2 className="h-5 w-5" />
                  )}
                </button>
              </div>

              {/* Bottom Product Info Overlay */}
              <div className="absolute right-18 bottom-6 left-4 z-20 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill status={product.sale_status} />
                  {product.condition_percent !== null && (
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-semibold text-white backdrop-blur-md">
                      Độ mới {product.condition_percent}%
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="line-clamp-2 text-[18px] font-bold leading-snug text-white">
                    {product.title ?? 'Sản phẩm 2nd'}
                  </h2>
                  <p className="mt-0.5 text-[22px] font-extrabold text-white">
                    {product.listed_price ? formatVnd(product.listed_price) : 'Liên hệ'}
                  </p>
                </div>

                {attrs.length > 0 && <AttributeChips items={attrs} maxVisible={4} />}

                {product.ai_caption && (
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : product.id)}
                    className="block text-left text-[13px] leading-relaxed text-white/85"
                  >
                    <span className={isExpanded ? '' : 'line-clamp-2'}>{product.ai_caption}</span>
                  </button>
                )}
              </div>
            </section>
          );
        })}

        {/* End of Feed Card */}
        <section
          ref={endCardRef}
          className="flex h-[100dvh] w-full snap-start flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-6 text-center"
        >
          <p className="text-[18px] font-bold text-white">Đã xem hết kệ hàng của {seller.display_name}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const first = products[0];
                if (first) itemRefs.current.get(first.id)?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-[13px] font-bold text-black"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Xem lại</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-[13px] font-semibold text-white"
            >
              <Home className="h-4 w-4" />
              <span>Về lưới hàng</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
