'use client';

import { useEffect, useState } from 'react';

interface ShopThemeBackdropProps {
  initialAccentColor?: string | null;
  initialBannerUrl?: string | null;
}

export function ShopThemeBackdrop({
  initialAccentColor = null,
  initialBannerUrl = null,
}: ShopThemeBackdropProps) {
  const [accentColor, setAccentColor] = useState<string | null>(initialAccentColor);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialBannerUrl);

  useEffect(() => {
    if (accentColor) {
      document.documentElement.style.setProperty('--accent-primary', accentColor);
    }
  }, [accentColor]);

  useEffect(() => {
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
  }, []);

  if (!bannerUrl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={bannerUrl}
        alt=""
        className="h-full w-full scale-105 object-cover opacity-20 blur-[2px]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0f0f12]/70 via-[#0f0f12]/80 to-[#0f0f12]/95" />
    </div>
  );
}
