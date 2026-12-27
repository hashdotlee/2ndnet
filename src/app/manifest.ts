import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/config/app.config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_CONFIG.seo.defaultTitle,
    short_name: APP_CONFIG.name,
    description: APP_CONFIG.seo.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0f0f12',
    theme_color: '#0f0f12',
    orientation: 'portrait',
    lang: 'vi',
    categories: ['shopping', 'productivity', 'business'],
    shortcuts: [
      {
        name: 'Nhập kho nhanh',
        short_name: 'Nhập kho',
        description: 'Chụp ảnh thêm món đồ mới vào kho Private',
        url: '/capture',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Trợ lý Kho AI',
        short_name: 'Trợ lý',
        description: 'Hỏi tồn kho, giá vốn và ra lệnh bằng giọng nói',
        url: '/chat',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
