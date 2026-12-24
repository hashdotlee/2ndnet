export type PlanId = 'free' | 'personal' | 'pro';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  priceVnd: number;
  monthlyPostLimit: number;
  webSearchAi: boolean;
  priceChart: boolean;
  salesStrategy: boolean;
  autoReplyBot: boolean;
  highlight?: boolean;
  features: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    priceVnd: 0,
    monthlyPostLimit: 10,
    webSearchAi: false,
    priceChart: false,
    salesStrategy: false,
    autoReplyBot: false,
    features: [
      'Tối đa 10 bài đăng / tháng',
      'Gian hàng Gallery + Shorts/Reels',
      'Phân tích ảnh AI cơ bản',
    ],
  },
  personal: {
    id: 'personal',
    name: 'Cá nhân',
    priceVnd: 49_000,
    monthlyPostLimit: 50,
    webSearchAi: true,
    priceChart: true,
    salesStrategy: false,
    autoReplyBot: false,
    features: [
      'Tối đa 50 bài đăng / tháng',
      'Bật tìm kiếm Web AI (chống outdated)',
      'Biểu đồ giá thị trường & Auto-Card',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Shop 2hand Pro',
    priceVnd: 129_000,
    monthlyPostLimit: 200,
    webSearchAi: true,
    priceChart: true,
    salesStrategy: true,
    autoReplyBot: true,
    highlight: true,
    features: [
      'Tối đa 200 bài đăng / tháng',
      'Toàn bộ tính năng gói Cá nhân',
      'Auto-Reply Fanpage & Chiến lược bán theo dịp',
      'Thống kê doanh thu, ước tính thuế & xuất CSV',
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [PLANS.free, PLANS.personal, PLANS.pro];
export const ADMIN_EMAILS = ['hashdotlee@gmail.com'] as const;
