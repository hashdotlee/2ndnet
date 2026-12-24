import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  computeTrustScore,
  type GoogleScanSummary,
  type ReviewForScoring,
  type SellerStatus,
} from '@/services/check-legit';

const createReviewSchema = z.object({
  reviewer_name: z.string().trim().min(2, 'Nhập tên của bạn').max(80),
  review_type: z.enum(['vouch', 'legit_post', 'warning']).default('vouch'),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  comment: z.string().trim().min(5, 'Nội dung đánh giá tối thiểu 5 ký tự').max(600),
  evidence_url: z.string().trim().url('Link bằng chứng không hợp lệ').optional().or(z.literal('')),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = createReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dữ liệu đánh giá không hợp lệ.' },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;

    const admin = createSupabaseAdminClient();
    const { data: seller, error: sellerErr } = await admin
      .from('legit_sellers')
      .select('*, legit_reviews(review_type, rating, evidence_url)')
      .eq('id', id)
      .single();

    if (sellerErr || !seller) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ người bán.' }, { status: 404 });
    }

    const input = parsed.data;
    const { error: insertErr } = await admin.from('legit_reviews').insert({
      seller_id: id,
      reviewer_name: input.reviewer_name,
      review_type: input.review_type,
      rating: input.rating,
      comment: input.comment,
      evidence_url: input.evidence_url || null,
      created_by: user?.id ?? null,
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    const updatedReviews: ReviewForScoring[] = [
      ...((seller.legit_reviews ?? []) as ReviewForScoring[]),
      {
        review_type: input.review_type,
        rating: input.rating,
        evidence_url: input.evidence_url || null,
      },
    ];

    const { trustScore, breakdown } = computeTrustScore({
      adminVerified: Boolean(seller.admin_verified),
      hasSelfInfo: Boolean(seller.self_intro || (seller.categories?.length ?? 0) > 0),
      referenceLinksCount: seller.reference_links?.length ?? 0,
      status: (seller.status as SellerStatus) ?? 'active',
      googleScan: (seller.google_scan_summary as GoogleScanSummary | null) ?? null,
      reviews: updatedReviews,
    });

    const { data: updatedSeller, error: updateErr } = await admin
      .from('legit_sellers')
      .update({
        trust_score: trustScore,
        score_breakdown: breakdown,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*, legit_reviews(*)')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ seller: updatedSeller }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể gửi đánh giá.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
