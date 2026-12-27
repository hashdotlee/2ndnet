'use client';

import { useEffect, useRef, useState } from 'react';

interface ShopThemeBackdropProps {
  initialAccentColor?: string | null;
  initialBannerUrl?: string | null;
  listenGlobalUpdates?: boolean;
}

function hexToRgbTuple(hex: string | null): [number, number, number] {
  if (!hex) return [16, 185, 129]; // default emerald
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0]! + clean[0]!, 16) || 16,
      parseInt(clean[1]! + clean[1]!, 16) || 185,
      parseInt(clean[2]! + clean[2]!, 16) || 129,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 16,
      parseInt(clean.slice(2, 4), 16) || 185,
      parseInt(clean.slice(4, 6), 16) || 129,
    ];
  }
  return [16, 185, 129];
}

/**
 * Extracts a vivid primary RGB color from the wallpaper image using a tiny 24x24 canvas.
 * Falls back gracefully if CORS prevents pixel reads.
 */
function extractDominantRgb(img: HTMLImageElement): [number, number, number] | null {
  try {
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      const a = data[i + 3]!;
      if (a < 128) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Prefer saturated, mid-brightness pixels over pure black/white
      const weight = 0.25 + sat * 2.2 * (1 - Math.abs(lum - 0.52));
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;
    }

    if (weightSum <= 0) return null;
    return [
      Math.round(rSum / weightSum),
      Math.round(gSum / weightSum),
      Math.round(bSum / weightSum),
    ];
  } catch {
    return null;
  }
}

export function ShopThemeBackdrop({
  initialAccentColor = null,
  initialBannerUrl = null,
  listenGlobalUpdates = true,
}: ShopThemeBackdropProps) {
  const [accentColor, setAccentColor] = useState<string | null>(initialAccentColor);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialBannerUrl);
  const [primaryRgb, setPrimaryRgb] = useState<[number, number, number]>(() =>
    hexToRgbTuple(initialAccentColor)
  );
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (accentColor && listenGlobalUpdates) {
      document.documentElement.style.setProperty('--accent-primary', accentColor);
    }
    if (accentColor) {
      setPrimaryRgb(hexToRgbTuple(accentColor));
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
      const scale = 1.06 + Math.min(0.1, scrollY * 0.00012);
      const opacity = Math.max(0.24, 0.42 - Math.min(0.18, scrollY * 0.00018));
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

  if (!bannerUrl) return null;

  const [r, g, b] = primaryRgb;
  const gradientOverlay = `radial-gradient(ellipse 90% 55% at 50% 0%, rgba(${r}, ${g}, ${b}, 0.28) 0%, rgba(${r}, ${g}, ${b}, 0.08) 45%, transparent 78%), linear-gradient(180deg, rgba(15, 15, 18, 0.36) 0%, rgba(${r}, ${g}, ${b}, 0.12) 38%, rgba(15, 15, 18, 0.68) 78%, rgba(15, 15, 18, 0.84) 100%)`;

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
        crossOrigin="anonymous"
        onLoad={(e) => {
          const sampled = extractDominantRgb(e.currentTarget);
          if (sampled) setPrimaryRgb(sampled);
        }}
        className="h-[115%] w-full object-cover blur-[1px] will-change-transform"
        style={{ opacity: 0.42, transform: 'translate3d(0, 0, 0) scale(1.06)' }}
      />
      <div className="absolute inset-0" style={{ background: gradientOverlay }} />
    </div>
  );
}
