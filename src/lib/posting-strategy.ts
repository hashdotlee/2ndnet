export type PricingScenario = 'clearance' | 'quick_pass' | 'standard' | 'collectible';
export type CaptionStyle = 'concise' | 'standard' | 'detailed' | 'storytelling';
export type NegotiationNote = 'none' | 'fixed' | 'slightly_negotiable' | 'open_offer';

export interface PostingStrategyConfig {
  pricingScenario: PricingScenario;
  captionStyle: CaptionStyle;
  negotiationNote: NegotiationNote;
  customFooterNote: string;
}

export const DEFAULT_POSTING_STRATEGY: PostingStrategyConfig = {
  pricingScenario: 'standard',
  captionStyle: 'standard',
  negotiationNote: 'none',
  customFooterNote: '',
};

export const PRICING_SCENARIO_META: Record<
  PricingScenario,
  {
    label: string;
    shortDesc: string;
    headerPrefix: string;
    marketMultiplier: number;
    promptInstruction: string;
  }
> = {
  clearance: {
    label: 'Thanh lý',
    shortDesc: 'Xả kho cực nhanh (-25% ~ -35% giá chợ)',
    headerPrefix: '[THANH LÝ] ',
    marketMultiplier: 0.72,
    promptInstruction:
      'Kịch bản THANH LÝ DỌN KHO: nhấn mạnh giá xả lỗ/dọn nhà cực tốt để đi nhanh trong ngày.',
  },
  quick_pass: {
    label: 'Pass nhanh',
    shortDesc: 'Giá mềm dễ chốt (-10% ~ -18% giá chợ)',
    headerPrefix: '[PASS NHANH] ',
    marketMultiplier: 0.86,
    promptInstruction:
      'Kịch bản PASS NHANH: nhấn mạnh giá mềm hợp lý, ưu tiên khách chốt gọn lẹ.',
  },
  standard: {
    label: 'Bình thường',
    shortDesc: 'Đúng giá trị thị trường đồ cũ theo độ mới',
    headerPrefix: '',
    marketMultiplier: 1.0,
    promptInstruction:
      'Kịch bản BÁN TIÊU CHUẨN: định giá và giới thiệu cân bằng đúng giá trị thực của món đồ.',
  },
  collectible: {
    label: 'Đồ tuyển',
    shortDesc: 'Hàng đẹp/hiếm, giữ giá tốt (+5% ~ +12%)',
    headerPrefix: '[ĐỒ TUYỂN] ',
    marketMultiplier: 1.08,
    promptInstruction:
      'Kịch bản ĐỒ TUYỂN / GIỮ GIÁ: nhấn mạnh độ hiếm, độ mới cao, giá trị sưu tầm/sử dụng lâu dài.',
  },
};

export const CAPTION_STYLE_META: Record<
  CaptionStyle,
  {
    label: string;
    shortDesc: string;
    promptInstruction: string;
  }
> = {
  concise: {
    label: 'Ngắn gọn',
    shortDesc: '1–2 câu súc tích, lướt nhanh bắt mắt ngay',
    promptInstruction:
      'Phong cách NGẮN GỌN: tối đa 1-2 câu thật súc tích, đi thẳng vào điểm chính, không rườm rà.',
  },
  standard: {
    label: 'Cân đối',
    shortDesc: '2–3 câu tự nhiên, đủ ý chính & tình trạng',
    promptInstruction:
      'Phong cách CÂN ĐỐI: 2-3 câu tự nhiên, thân thiện, nêu rõ điểm nổi bật và tình trạng thực tế.',
  },
  detailed: {
    label: 'Chi tiết',
    shortDesc: '4–6 câu mô tả kỹ công năng, chất liệu, gợi ý dùng',
    promptInstruction:
      'Phong cách CHI TIẾT: 4-6 câu đầy đủ thông tin về thiết kế/công năng, trải nghiệm sử dụng hoặc gợi ý phối đồ/bày trí không gian, giúp khách yên tâm chốt không cần hỏi nhiều.',
  },
  storytelling: {
    label: 'Tâm sự pass',
    shortDesc: 'Giọng cá nhân gần gũi như người dùng thật pass lại',
    promptInstruction:
      'Phong cách TÂM SỰ GẦN GŨI: viết giọng văn cá nhân tự nhiên như người chủ cũ nhượng lại món đồ mình từng dùng/sưu tầm cho người hợp duyên (hợp Facebook cá nhân, Threads, Instagram).',
  },
};

export const NEGOTIATION_NOTE_META: Record<
  NegotiationNote,
  { label: string; lineText: string }
> = {
  none: { label: 'Không ghi', lineText: '' },
  fixed: {
    label: 'Giá chuẩn (KMC)',
    lineText: '💬 Giá đã để sát để đi nhanh, xin phép không nhận mặc cả.',
  },
  slightly_negotiable: {
    label: 'Fix nhẹ',
    lineText: '💬 Có fix nhẹ xăng xe / phí ship cho bạn nào chốt nhanh gọn.',
  },
  open_offer: {
    label: 'Thoải mái trả giá',
    lineText: '💬 Thiện chí mua cứ inbox trao đổi giá thoải mái nhé!',
  },
};

export function roundVndPrice(raw: number): number {
  if (raw <= 0) return 0;
  if (raw < 100_000) return Math.round(raw / 5_000) * 5_000;
  if (raw < 1_000_000) return Math.round(raw / 10_000) * 10_000;
  return Math.round(raw / 50_000) * 50_000;
}

/**
 * Computes the recommended listed price from a normal 2nd-hand market [min, max] range
 * according to the seller's active pricing scenario.
 */
export function resolvePriceForScenario(
  marketMin: number | null | undefined,
  marketMax: number | null | undefined,
  scenario: PricingScenario
): number | null {
  const min = typeof marketMin === 'number' && marketMin > 0 ? marketMin : 0;
  const max = typeof marketMax === 'number' && marketMax > 0 ? Math.max(min, marketMax) : min;
  if (min <= 0 && max <= 0) return null;

  const baseMin = min > 0 ? min : max;
  const baseMid = (baseMin + max) / 2;

  switch (scenario) {
    case 'clearance':
      return roundVndPrice(baseMin * 0.78);
    case 'quick_pass':
      return roundVndPrice(baseMin * 0.92);
    case 'collectible':
      return roundVndPrice(max * 1.05);
    case 'standard':
    default:
      return roundVndPrice(baseMid);
  }
}

export function applyScenarioToMarketBaseline(
  baselineMarketPrice: number,
  scenario: PricingScenario
): number {
  if (baselineMarketPrice <= 0) return 0;
  return roundVndPrice(baselineMarketPrice * PRICING_SCENARIO_META[scenario].marketMultiplier);
}

export function buildStrategyPromptBlock(
  pricingScenario: PricingScenario = 'standard',
  captionStyle: CaptionStyle = 'standard'
): string {
  return [
    `Chiến lược bán hàng áp dụng: ${PRICING_SCENARIO_META[pricingScenario].promptInstruction}`,
    `Yêu cầu viết "ai_caption": ${CAPTION_STYLE_META[captionStyle].promptInstruction}`,
    'Lưu ý về giá: "suggested_price_min" và "suggested_price_max" vẫn trả về đúng khung giá thị trường đồ cũ tiêu chuẩn tại Việt Nam (VNĐ) theo độ mới thực tế (hệ thống sẽ tự nhân hệ số kịch bản giá).',
  ].join('\n');
}
