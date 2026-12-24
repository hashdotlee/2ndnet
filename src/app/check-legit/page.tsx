import type { Metadata } from 'next';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isAdminUser } from '@/services/plans';
import {
  CheckLegitClient,
  type LegitSellerRecord,
} from '@/components/features/check-legit/CheckLegitClient';

export const metadata: Metadata = {
  title: 'Check Legit — Xếp hạng uy tín người bán Facebook | 2handnet',
  description:
    'Tra cứu độ uy tín người bán trên Facebook dựa trên dữ liệu công khai từ Google Search, bài check legit, đánh giá cộng đồng và xác thực từ Admin.',
};

export const dynamic = 'force-dynamic';

export default async function CheckLegitPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const isAdmin = Boolean(user && isAdminUser(user.email));

  let initialSellers: LegitSellerRecord[] = [];
  let dbReady = true;

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('legit_sellers')
      .select('*, legit_reviews(*)')
      .order('trust_score', { ascending: false })
      .order('admin_verified', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      dbReady = false;
    } else {
      initialSellers = (data ?? []) as LegitSellerRecord[];
    }
  } catch {
    dbReady = false;
  }

  return (
    <CheckLegitClient
      initialSellers={initialSellers}
      isAdmin={isAdmin}
      dbReady={dbReady}
    />
  );
}
