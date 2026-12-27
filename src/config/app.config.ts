export const APP_CONFIG = {
  name: '2handnet',
  domain: '2handnet.shop',
  url: 'https://2handnet.shop',
  tagline: 'Quản lý kho tài sản & gian hàng đồ 2nd bằng AI — Chụp ảnh · Nhập kho · Lên kệ chốt đơn',
  seo: {
    defaultTitle: '2handnet — Quản Lý Kho Tài Sản & Gian Hàng Đồ Cũ 2nd Bằng AI',
    description:
      'Ứng dụng quản lý kho tài sản cá nhân và bán đồ cũ (2nd-hand) bằng AI. Chụp ảnh tự động nhận diện, đo kích thước, định giá thị trường, quản lý kho Private và tạo gian hàng Reels chuyên nghiệp chỉ trong 1 chạm.',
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
