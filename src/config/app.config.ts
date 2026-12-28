export const APP_CONFIG = {
  name: '2handnet',
  domain: '2handnet.shop',
  url: 'https://2handnet.shop',
  tagline: 'Bán đồ 2nd siêu tốc bằng AI — Chụp ảnh · Lên kệ · Chốt đơn ngay',
  seo: {
    defaultTitle: '2handnet — Bán Đồ Cũ 2nd Siêu Tốc Bằng AI',
    description:
      'Công cụ lên kệ & tạo gian hàng đồ 2nd bằng AI trong 3 giây. Chụp ảnh tự động nhận diện, gợi ý giá, viết bài bán hàng và tạo link gian hàng lướt xem toàn màn hình chốt đơn qua Zalo/Messenger.',
    keywords: [
      '2handnet',
      '2handnet.shop',
      'quản lý kho đồ cũ',
      'quản lý tài sản cá nhân',
      'pass đồ 2nd',
      'thanh lý đồ cũ',
      'gian hàng đồ cũ AI',
      'bán đồ secondhand',
      'định giá đồ cũ AI',
      'tạo link shop đồ 2hand',
      'quản lý kho shop nhỏ',
    ],
  },
  ai: {
    model: 'gemini-3.5-flash-lite',
    defaultEnableWebSearch: true,
    maxAnalyzeOutputTokens: 1536,
    maxReplyOutputTokens: 256,
    maxPriceResearchOutputTokens: 1536,
    maxStrategyOutputTokens: 768,
  },
  tax: {
    annualExemptThresholdVnd: 200_000_000,
    vatRate: 0.01,
    pitRate: 0.005,
    combinedRate: 0.015,
  },
  limits: {
    freeDailyAiAnalyses: 10,
    maxAttributesOnReelsOverlay: 4,
  },
  launch: {
    autoGrantProTrialDays: 30,
  },
} as const;
