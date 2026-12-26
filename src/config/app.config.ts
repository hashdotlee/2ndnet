export const APP_CONFIG = {
  name: '2handnet',
  domain: '2handnet.shop',
  url: 'https://2handnet.shop',
  tagline: 'Chụp ảnh · Lên kệ · Chốt đơn',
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
