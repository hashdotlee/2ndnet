'use client';

import { useEffect, useRef, useState } from 'react';

interface ShopThemeBackdropProps {
  initialAccentColor?: string | null;
  initialBannerUrl?: string | null;
  listenGlobalUpdates?: boolean;
}

export function ShopThemeBackdrop({
  initialAccentColor = null,
  initialBannerUrl = null,
  listenGlobalUpdates = true,
}: ShopThemeBackdropProps) {
  const [accentColor, setAccentColor] = useState<string | null>(initialAccentColor);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialBannerUrl);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (accentColor && listenGlobalUpdates) {
      document.documentElement.style.setProperty('--accent-primary', accentColor);
    }
  }, [accentColor, listenGlobalUpdates]);

  useEffect(() => {
    if (!listenGlobalUpdates) return;
    function handleThemeUpdate(e: Event) {
      const detail = (e as CustomEvent<{ accentColor?: string; bannerUrl?: string | null }>)
        .detail;
      if (!detail) return;
      if (detail.accentColor) setAccentColor(detail.accentColor);
      if (detail.bannerUrl !== undefined) setBannerUrl(detail.bannerUrl || null);
    }

    window.addEventListener('2handnet-shop-theme-updated', handleThemeUpdate);
    return () => {
      window.removeEventListener('2handnet-shop-theme-updated', handleThemeUpdate);
    };
  }, [listenGlobalUpdates]);

  // Smooth GPU-accelerated parallax + subtle scale & opacity shift on scroll
  useEffect(() => {
    if (!bannerUrl) return;
    let rafId = 0;

    function updateParallax() {
      rafId = 0;
      const el = imgRef.current;
      if (!el) return;
      const scrollY = window.scrollY || 0;
      const translateY = Math.min(90, scrollY * 0.16);
      const scale = 1.08 + Math.min(0.1, scrollY * 0.00012);
      const opacity = Math.max(0.14, 0.26 - Math.min(0.12, scrollY * 0.00016));
      el.style.transform = `translate3d(0, ${-translateY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    }

    function onScroll() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateParallax);
      }
    }

    updateParallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [bannerUrl]);

  // Default Light Theme: smooth warm white with ultra-fine matte paper grain texture
  if (!bannerUrl) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        style={{
          background:
            'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.95) 0%, #f8f7f4 55%, #f1efe9 100%)',
        }}
      >
        <svg className="h-full w-full opacity-[0.045]" xmlns="http://www.w3.org/2000/svg">
          <filter id="paperGrain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.85"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <rect width="100%" height="100%" filter="url(#paperGrain)" />
        </svg>
      </div>
    );
  }

  // Custom Background Image: subtle parallax ambient backdrop under light translucent veil
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={bannerUrl}
        alt=""
        className="h-[115%] w-full object-cover blur-[1.5px] will-change-transform"
        style={{ opacity: 0.26, transform: 'translate3d(0, 0, 0) scale(1.08)' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#f8f7f4]/55 via-[#f8f7f4]/76 to-[#f8f7f4]/92" />
    </div>
  );
}
