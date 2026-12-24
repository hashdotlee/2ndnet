import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/services/plans';
import {
  computeTrustScore,
  type GoogleScanSummary,
  type ReviewForScoring,
  type SellerStatus,
} from '@/services/check-legit';

const verifySchema = z.object({
  admin_verified: z.boolean().optional(),
  admin_verified_note: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'warning', 'blacklisted']).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    if (!user || !isAdminUser(user.email)) {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền xác thực.' }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dữ liệu cập nhật không hợp lệ.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: seller, error: fetchErr } = await admin
      .from('legit_sellers')
      .select('*, legit_reviews(review_type, rating, evidence_url)')
      .eq('id', id)
      .single();

    if (fetchErr || !seller) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ người bán.' }, { status: 404 });
    }

    const nextVerified = parsed.data.admin_verified ?? Boolean(seller.admin_verified);
    const nextStatus: SellerStatus =
      parsed.data.status ?? ((seller.status as SellerStatus) || 'active');
    const nextNote =
      parsed.data.admin_verified_note !== undefined
        ? parsed.data.admin_verified_note
        : seller.admin_verified_note;

    const { trustScore, breakdown } = computeTrustScore({
      adminVerified: nextVerified,
      hasSelfInfo: Boolean(seller.self_intro || (seller.categories?.length ?? 0) > 0),
      referenceLinksCount: seller.reference_links?.length ?? 0,
      status: nextStatus,
      googleScan: (seller.google_scan_summary as GoogleScanSummary | null) ?? null,
      reviews: (seller.legit_reviews ?? []) as ReviewForScoring[],
    });

    const { data: updated, error: updateErr } = await admin
      .from('legit_sellers')
      .update({
        admin_verified: nextVerified,
        admin_verified_note: nextNote || null,
        admin_verified_at: nextVerified ? new Date().toISOString() : null,
        status: nextStatus,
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

    return NextResponse.json({ seller: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
