import { AppViewport } from '@/components/ui';
import {
  SellerHomeFeed,
  type HomeProductCard,
} from '@/components/features/home/SellerHomeFeed';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/services/plans';

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  const supabase = configured ? await createSupabaseServerClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  let username: string | null = null;
  let displayName: string | null = null;
  let products: HomeProductCard[] = [];

  if (supabase && user) {
    const [{ data: profile }, { data: rows }] = await Promise.all([
      supabase
        .from('profiles')
        .select('username, display_name')
        .eq('id', user.id)
        .single(),
      supabase
        .from('products')
        .select('id, title, listed_price, condition_percent, queue_status, sale_status, images')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    username = (profile as { username?: string } | null)?.username ?? null;
    displayName = (profile as { display_name?: string } | null)?.display_name ?? null;
    products = (rows ?? []) as HomeProductCard[];
  }

  return (
    <AppViewport>
      <SellerHomeFeed
        userId={user?.id ?? null}
        isAdmin={isAdminUser(user?.email)}
        username={username}
        displayName={displayName}
        products={products}
      />
    </AppViewport>
  );
}
