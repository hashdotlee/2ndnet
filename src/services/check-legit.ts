import { z } from 'zod';
import { APP_CONFIG } from '@/config/app.config';
import { createGeminiClient } from '@/lib/gemini';
import { safeParseAiJson } from '@/lib/ai-json';

export const publicSourceSchema = z.object({
  title: z.string().min(1),
  snippet: z.string().default(''),
  sentiment: z.enum(['positive', 'neutral', 'warning']).catch('neutral'),
  url: z.string().optional(),
});

export const googleScanSummarySchema = z.object({
  query: z.string().default(''),
  activity_coverage_score: z.coerce.number().min(0).max(100).catch(0),
  public_posts_found: z.coerce.number().int().nonnegative().catch(0),
  legit_mentions: z.coerce.number().int().nonnegative().catch(0),
  warning_mentions: z.coerce.number().int().nonnegative().catch(0),
  summary: z.string().default('Chưa có đủ dữ liệu công khai trên Google Search.'),
  public_sources: z.array(publicSourceSchema).catch([]),
});

export type GoogleScanSummary = z.infer<typeof googleScanSummarySchema>;

export interface ScoreBreakdown {
  admin_and_profile: number; // max 30
  google_coverage: number; // max 25
  legit_and_reviews: number; // max 35
  community_trust: number; // max 10
}

export type SellerStatus = 'active' | 'warning' | 'blacklisted';

export interface ReviewForScoring {
  review_type: 'vouch' | 'legit_post' | 'warning';
  rating: number;
  evidence_url?: string | null;
}

export function getTrustTier(score: number, status: SellerStatus, adminVerified: boolean) {
  if (status === 'blacklisted') {
    return { label: 'Cảnh báo lừa đảo', color: 'danger' as const };
  }
  if (status === 'warning') {
    return { label: 'Cần lưu ý', color: 'warning' as const };
  }
  if (score >= 85 && adminVerified) {
    return { label: 'Kim Cương', color: 'emerald' as const };
  }
  if (score >= 70) {
    return { label: 'Uy tín cao', color: 'emerald' as const };
  }
  if (score >= 45) {
    return { label: 'Khá ổn', color: 'blue' as const };
  }
  return { label: 'Mới / Ít dữ liệu', color: 'neutral' as const };
}

export function computeTrustScore(input: {
  adminVerified: boolean;
  hasSelfInfo: boolean;
  referenceLinksCount: number;
  status: SellerStatus;
  googleScan?: GoogleScanSummary | null;
  reviews: ReviewForScoring[];
}): { trustScore: number; breakdown: ScoreBreakdown } {
  // 1. Admin Verified & Thông tin tự khai (tối đa 30 điểm)
  const adminPoints = input.adminVerified ? 20 : 0;
  const selfProfilePoints =
    (input.hasSelfInfo ? 6 : 0) + Math.min(4, input.referenceLinksCount * 2);
  const adminAndProfile = Math.min(30, adminPoints + selfProfilePoints);

  // 2. Độ phủ sóng hoạt động buôn bán qua Google Search (tối đa 25 điểm)
  const scan = input.googleScan;
  let googleCoverage = 0;
  if (scan) {
    const coveragePart = Math.round((scan.activity_coverage_score / 100) * 15);
    const postsPart = Math.min(10, scan.public_posts_found * 2);
    googleCoverage = Math.min(25, coveragePart + postsPart);
  }

  // 3. Bài Check Legit & Đánh giá cụ thể (tối đa 35 điểm)
  const googleLegitPoints = scan ? Math.min(12, scan.legit_mentions * 4) : 0;
  let reviewPoints = 0;
  let warningReviews = 0;
  for (const r of input.reviews) {
    if (r.review_type === 'warning') {
      warningReviews += 1;
      reviewPoints -= 8;
    } else if (r.review_type === 'legit_post') {
      reviewPoints += r.evidence_url ? 7 : 4;
    } else {
      reviewPoints += r.evidence_url ? 5 : 3;
    }
  }
  const legitAndReviews = Math.max(0, Math.min(35, googleLegitPoints + reviewPoints));

  // 4. Độ tin cậy bổ sung (tối đa 10 điểm)
  const googleWarnings = scan?.warning_mentions ?? 0;
  const totalWarnings = googleWarnings + warningReviews;
  const positiveReviews = input.reviews.filter((r) => r.review_type !== 'warning').length;
  let communityTrust = 0;
  if (totalWarnings === 0 && (positiveReviews > 0 || (scan?.legit_mentions ?? 0) > 0)) {
    communityTrust = Math.min(10, 4 + positiveReviews * 2);
  } else if (totalWarnings > 0) {
    communityTrust = Math.max(0, 4 - totalWarnings * 2);
  }

  let total = adminAndProfile + googleCoverage + legitAndReviews + communityTrust;

  // Circuit breaker theo trạng thái kiểm duyệt
  if (input.status === 'blacklisted') {
    total = 0;
  } else if (input.status === 'warning') {
    total = Math.min(total, 35);
  }

  return {
    trustScore: Math.max(0, Math.min(100, Math.round(total))),
    breakdown: {
      admin_and_profile: adminAndProfile,
      google_coverage: googleCoverage,
      legit_and_reviews: legitAndReviews,
      community_trust: communityTrust,
    },
  };
}

export async function scanSellerViaGoogleSearch(input: {
  name: string;
  facebookUrl?: string;
}): Promise<GoogleScanSummary> {
  const cleanName = input.name.trim();
  const cleanUrl = input.facebookUrl?.trim() ?? '';
  const searchTarget = [cleanName, cleanUrl].filter(Boolean).join(' ');

  const prompt = [
    `Hãy dùng Google Search để tìm các kết quả CÔNG KHAI liên quan đến người bán/shop trên Facebook: "${searchTarget}".`,
    'Chỉ tìm các bài đăng công khai liên quan đến từ khóa: bán hàng, pass đồ, check legit, uy tín, feedback, review, hoặc cảnh báo/phốt trên facebook.com và các diễn đàn công khai.',
    'TUYỆT ĐỐI KHÔNG thu thập hay suy đoán thông tin riêng tư (số CCCD, địa chỉ nhà, đời tư).',
    'Chỉ trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thừa):',
    '{"query": "...", "activity_coverage_score": 0, "public_posts_found": 0, "legit_mentions": 0, "warning_mentions": 0, "summary": "Tóm tắt ngắn gọn bằng tiếng Việt (tối đa 2 câu) về mức độ hiện diện công khai.", "public_sources": [{"title": "...", "snippet": "...", "sentiment": "positive|neutral|warning", "url": "https://..."}]}',
    'Quy tắc: activity_coverage_score từ 0 đến 100 phản ánh độ phủ sóng hoạt động buôn bán công khai tìm thấy; public_sources tối đa 5 kết quả tiêu biểu nhất có URL thật từ kết quả tìm kiếm.',
  ].join('\n');

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      tools: [{ googleSearch: {} }],
      maxOutputTokens: 900,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Không nhận được phản hồi từ Google Search.');
  }

  const parsed = googleScanSummarySchema.parse(safeParseAiJson(rawText));
  return {
    ...parsed,
    query: parsed.query || searchTarget,
  };
}
