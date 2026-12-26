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
  inventoryChat: boolean;
  knowledgeGraph: boolean;
  visualSearch: boolean;
  receiptCostAllocation: boolean;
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
    inventoryChat: false,
    knowledgeGraph: true,
    visualSearch: false,
    receiptCostAllocation: false,
    features: [
      'Tối đa 10 món / tháng (1 món hoặc Nhóm)',
      'Kho riêng tư, Khóa đồ quý & Đồ thị Tri thức',
      'Gian hàng Gallery + Shorts/Reels & Watermark tùy chỉnh',
      'Phân tích ảnh AI & đo kích thước cơ bản',
    ],
  },
  personal: {
    id: 'personal',
    name: 'Cá nhân',
    priceVnd: 79_000,
    monthlyPostLimit: 60,
    webSearchAi: true,
    priceChart: true,
    salesStrategy: false,
    autoReplyBot: false,
    inventoryChat: true,
    knowledgeGraph: true,
    visualSearch: true,
    receiptCostAllocation: false,
    features: [
      'Tối đa 60 món / tháng · Lưu trữ & Tìm kiếm Vector',
      'Trợ lý Chat Kho AI & Tìm sản phẩm bằng hình ảnh',
      'Tìm kiếm Web AI & Biểu đồ giá (5–10 nguồn FB/Threads/IG/Mercari)',
      'Đo kích thước 4 tầng + Chiến lược giá & Viết bài',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Shop 2hand Pro',
    priceVnd: 199_000,
    monthlyPostLimit: 250,
    webSearchAi: true,
    priceChart: true,
    salesStrategy: true,
    autoReplyBot: true,
    inventoryChat: true,
    knowledgeGraph: true,
    visualSearch: true,
    receiptCostAllocation: true,
    highlight: true,
    features: [
      'Tối đa 250 món / tháng · Không giới hạn Khu vực kho',
      'Toàn bộ tính năng gói Cá nhân + Cổng Mật khẩu Bảo mật Kho',
      'OCR Biên lai nhập hàng, Phân bổ giá vốn & Tính Lãi/Lỗ thực',
      'Auto-Reply Fanpage, Chiến lược bán theo dịp & Xuất CSV thuế',
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [PLANS.free, PLANS.personal, PLANS.pro];
export const ADMIN_EMAILS = ['hashdotlee@gmail.com'] as const;
