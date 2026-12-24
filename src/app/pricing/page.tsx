import { AppViewport } from '@/components/ui';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { resolveEffectivePlan } from '@/services/plans';
import { PricingView } from '@/components/features/billing/PricingView';

export default async function PricingPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  let planId: 'free' | 'personal' | 'pro' = 'free';
  let expiresAt: string | null = null;

  if (supabase && user) {
    const { data } = await supabase
      .from('profiles')
      .select('plan_id, plan_expires_at')
      .eq('id', user.id)
      .single();
    const row = data as { plan_id?: string; plan_expires_at?: string | null } | null;
    planId = resolveEffectivePlan(row?.plan_id, row?.plan_expires_at).id;
    expiresAt = row?.plan_expires_at ?? null;
  }

  return (
    <AppViewport>
      <PricingView
        currentPlanId={planId}
        expiresAt={expiresAt}
        isAuthenticated={Boolean(user)}
      />
    </AppViewport>
  );
}
