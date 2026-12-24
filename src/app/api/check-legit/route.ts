import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  computeTrustScore,
  scanSellerViaGoogleSearch,
  type GoogleScanSummary,
} from '@/services/check-legit';

const createSellerSchema = z.object({
  display_name: z.string().trim().min(2, 'Tên người bán tối thiểu 2 ký tự').max(120),
  facebook_url: z
    .string()
    .trim()
    .url('Link Facebook không hợp lệ')
    .refine((val) => val.includes('facebook.com') || val.includes('fb.com'), {
      message: 'Vui lòng nhập link facebook.com hoặc fb.com',
    }),
  facebook_uid: z.string().trim().max(64).optional().default(''),
  categories: z.array(z.string().trim().min(1).max(40)).max(6).optional().default([]),
  self_intro: z.string().trim().max(500).optional().default(''),
  reference_links: z.array(z.string().trim().url()).max(5).optional().default([]),
  run_google_scan: z.boolean().optional().default(true),
});

export async function GET(request: NextRequest) {
  try {
    const admin = createSupabaseAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() ?? '';
    const verifiedOnly = searchParams.get('verified') === 'true';

    let query = admin
      .from('legit_sellers')
      .select('*, legit_reviews(*)')
      .order('trust_score', { ascending: false })
      .order('admin_verified', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (q) {
      query = query.or(`display_name.ilike.%${q}%,facebook_url.ilike.%${q}%`);
    }
    if (verifiedOnly) {
      query = query.eq('admin_verified', true);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ sellers: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải danh sách.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createSellerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createSupabaseServerClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;

    let googleScan: GoogleScanSummary | null = null;
    if (input.run_google_scan) {
      try {
        googleScan = await scanSellerViaGoogleSearch({
          name: input.display_name,
          facebookUrl: input.facebook_url,
        });
      } catch {
        // Fallback gracefully if Gemini/Google Search is unavailable
        googleScan = null;
      }
    }

    const { trustScore, breakdown } = computeTrustScore({
      adminVerified: false,
      hasSelfInfo: Boolean(input.self_intro || input.categories.length > 0),
      referenceLinksCount: input.reference_links.length,
      status: 'active',
      googleScan,
      reviews: [],
    });

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('legit_sellers')
      .insert({
        display_name: input.display_name,
        facebook_url: input.facebook_url,
        facebook_uid: input.facebook_uid || null,
        categories: input.categories,
        self_intro: input.self_intro || null,
        reference_links: input.reference_links,
        trust_score: trustScore,
        score_breakdown: breakdown,
        google_scan_summary: googleScan,
        last_scanned_at: googleScan ? new Date().toISOString() : null,
        created_by: user?.id ?? null,
      })
      .select('*, legit_reviews(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ seller: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tạo hồ sơ.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
