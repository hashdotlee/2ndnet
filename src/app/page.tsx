import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import {
  SellerHomeFeed,
  type HomeProductCard,
} from '@/components/features/home/SellerHomeFeed';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEffectiveUserPlan, isAdminUser } from '@/services/plans';
import type { PlanId } from '@/config/plans.config';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; view?: string }>;
}) {
  const { edit, view } = await searchParams;
  const configured = isSupabaseConfigured();
  const supabase = configured ? await createSupabaseServerClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  if (!user) {
    redirect('/login');
  }

  let username: string | null = null;
  let displayName: string | null = null;
  let planId: PlanId = 'free';
  let products: HomeProductCard[] = [];

  if (supabase && user) {
    const [{ data: profile }, { data: rows }, effectivePlan] = await Promise.all([
      supabase
        .from('profiles')
        .select('username, display_name')
        .eq('id', user.id)
        .single(),
      supabase
        .from('products')
        .select(
          'id, title, category_slug, listed_price, suggested_price_min, condition_percent, queue_status, sale_status, inventory_status, images, attributes, created_at'
        )
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(80),
      getEffectiveUserPlan(supabase, user.id),
    ]);

    username = (profile as { username?: string } | null)?.username ?? null;
    displayName = (profile as { display_name?: string } | null)?.display_name ?? null;
    planId = effectivePlan.id;
    products = (rows ?? []) as HomeProductCard[];
  }

  return (
    <AppViewport>
      <SellerHomeFeed
        userId={user?.id ?? null}
        isAdmin={isAdminUser(user?.email)}
        planId={planId}
        username={username}
        displayName={displayName}
        products={products}
        initialEditId={edit ?? null}
        initialViewMode={view === 'folder' ? 'folder' : 'list'}
      />
    </AppViewport>
  );
}
