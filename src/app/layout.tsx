import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { APP_CONFIG } from '@/config/app.config';
import { PwaRegistrar } from '@/components/ui/PwaRegistrar';
import { CookieConsentBanner } from '@/components/ui/CookieConsentBanner';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.url),
  title: APP_CONFIG.name,
  description: APP_CONFIG.tagline,
};

export const viewport: Viewport = {
  themeColor: '#0f0f12',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={plusJakarta.variable}>
      <body>
        <PwaRegistrar />
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
