import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { APP_CONFIG } from '@/config/app.config';
import { PwaRegistrar } from '@/components/ui/PwaRegistrar';
import { CookieConsentBanner } from '@/components/ui/CookieConsentBanner';
import { ShopThemeBackdrop } from '@/components/ui/ShopThemeBackdrop';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.url),
  title: {
    default: APP_CONFIG.seo.defaultTitle,
    template: `%s | ${APP_CONFIG.name}`,
  },
  description: APP_CONFIG.seo.description,
  keywords: [...APP_CONFIG.seo.keywords],
  applicationName: APP_CONFIG.name,
  authors: [{ name: APP_CONFIG.name, url: APP_CONFIG.url }],
  creator: APP_CONFIG.name,
  publisher: APP_CONFIG.name,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: APP_CONFIG.url,
    siteName: APP_CONFIG.name,
    title: APP_CONFIG.seo.defaultTitle,
    description: APP_CONFIG.seo.description,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: APP_CONFIG.seo.defaultTitle,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_CONFIG.seo.defaultTitle,
    description: APP_CONFIG.seo.description,
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: APP_CONFIG.name,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#09090b',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  let accentColor: string | null = null;
  let bannerUrl: string | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const user = supabase ? (await supabase.auth.getUser()).data.user : null;
      if (supabase && user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('accent_color, banner_url')
          .eq('id', user.id)
          .maybeSingle();
        const row = profile as { accent_color?: string | null; banner_url?: string | null } | null;
        accentColor = row?.accent_color ?? null;
        bannerUrl = row?.banner_url ?? null;
      }
    } catch {
      // ignore layout theme load errors
    }
  }

  return (
    <html
      lang="vi"
      className={plusJakarta.variable}
      style={accentColor ? ({ '--accent-primary': accentColor } as React.CSSProperties) : undefined}
    >
      <body className="relative">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebApplication',
              name: APP_CONFIG.name,
              url: APP_CONFIG.url,
              description: APP_CONFIG.seo.description,
              applicationCategory: 'BusinessApplication',
              operatingSystem: 'All',
              inLanguage: 'vi',
            }),
          }}
        />
        <ShopThemeBackdrop initialAccentColor={accentColor} initialBannerUrl={bannerUrl} />
        <PwaRegistrar />
        <div className="relative z-10">{children}</div>
        <CookieConsentBanner />
      </body>
    </html>
  );
}
