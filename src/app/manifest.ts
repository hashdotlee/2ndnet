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
    background_color: '#09090b',
    theme_color: '#09090b',
    orientation: 'portrait',
    lang: 'vi',
    categories: ['shopping', 'productivity', 'business'],
    shortcuts: [
      {
        name: 'Đăng bán nhanh',
        short_name: 'Đăng bán',
        description: 'Chụp ảnh món đồ 2nd và lên kệ trong 3 giây',
        url: '/capture',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Shop & Doanh thu',
        short_name: 'Shop',
        description: 'Xem doanh thu và tùy chỉnh gian hàng',
        url: '/dashboard',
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
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
