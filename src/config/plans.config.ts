export type PlanId = 'free' | 'pro';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  badge: string;
  activeShelfLimit: number | null; // null = unlimited
  webSearchPriceCheck: boolean;
  customShopTheme: boolean;
  hideFooterBadge: boolean;
  highlight?: boolean;
  features: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    badge: 'Miễn phí mãi mãi',
    activeShelfLimit: 15,
    webSearchPriceCheck: false,
    customShopTheme: false,
    hideFooterBadge: false,
    features: [
      'Tối đa 15 món đang bán cùng lúc trên kệ',
      'AI Vision phân tích, định giá sơ bộ & viết bài siêu tốc (<3s)',
      'Gian hàng Lưới + Lướt xem toàn màn hình chốt đơn Zalo / Messenger',
      'Thống kê doanh thu & xuất báo cáo CSV',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Shop Pro',
    badge: 'Early Access · Thử nghiệm miễn phí',
    activeShelfLimit: null,
    webSearchPriceCheck: true,
    customShopTheme: true,
    hideFooterBadge: true,
    highlight: true,
    features: [
      'Không giới hạn số món đang bán trên kệ',
      'AI Tra giá thị trường sâu từ Google Search (5–10 nguồn thật)',
      'Tùy chỉnh màu thương hiệu, ảnh bìa shop & ẩn nhãn 2handnet cuối trang',
      'Ưu tiên tốc độ xử lý hàng đợi AI',
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [PLANS.free, PLANS.pro];
export const ADMIN_EMAILS = ['hashdotlee@gmail.com'] as const;
