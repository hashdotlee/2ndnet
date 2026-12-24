import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  computeTrustScore,
  scanSellerViaGoogleSearch,
  type ReviewForScoring,
  type SellerStatus,
} from '@/services/check-legit';

const scanRequestSchema = z.object({
  sellerId: z.string().uuid().optional(),
  name: z.string().trim().min(2, 'Nhập tên shop hoặc link Facebook').max(150),
  facebookUrl: z.string().trim().max(300).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = scanRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Từ khóa tìm kiếm không hợp lệ.' },
        { status: 400 }
      );
    }

    const { sellerId, name, facebookUrl } = parsed.data;
    const scan = await scanSellerViaGoogleSearch({ name, facebookUrl });

    // Nếu quét cho một seller đã có trong DB -> cập nhật điểm & cache kết quả
    if (sellerId) {
      const admin = createSupabaseAdminClient();
      const { data: seller, error: fetchErr } = await admin
        .from('legit_sellers')
        .select('*, legit_reviews(review_type, rating, evidence_url)')
        .eq('id', sellerId)
        .single();

      if (fetchErr || !seller) {
        return NextResponse.json({ error: 'Không tìm thấy hồ sơ người bán.' }, { status: 404 });
      }

      const reviews = (seller.legit_reviews ?? []) as ReviewForScoring[];
      const { trustScore, breakdown } = computeTrustScore({
        adminVerified: Boolean(seller.admin_verified),
        hasSelfInfo: Boolean(seller.self_intro || (seller.categories?.length ?? 0) > 0),
        referenceLinksCount: seller.reference_links?.length ?? 0,
        status: (seller.status as SellerStatus) ?? 'active',
        googleScan: scan,
        reviews,
      });

      const { data: updated, error: updateErr } = await admin
        .from('legit_sellers')
        .update({
          google_scan_summary: scan,
          trust_score: trustScore,
          score_breakdown: breakdown,
          last_scanned_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sellerId)
        .select('*, legit_reviews(*)')
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      return NextResponse.json({ scan, seller: updated });
    }

    // Quét nhanh không lưu DB
    const quickScore = computeTrustScore({
      adminVerified: false,
      hasSelfInfo: false,
      referenceLinksCount: 0,
      status: 'active',
      googleScan: scan,
      reviews: [],
    });

    return NextResponse.json({
      scan,
      estimated_score: quickScore.trustScore,
      score_breakdown: quickScore.breakdown,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi khi quét Google Search.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
