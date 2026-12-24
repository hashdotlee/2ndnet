import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/config/app.config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_CONFIG.name,
    short_name: APP_CONFIG.name,
    description: APP_CONFIG.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#0f0f12',
    theme_color: '#0f0f12',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
