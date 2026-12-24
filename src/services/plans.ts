import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config/app.config';
import { ADMIN_EMAILS, PLANS, type PlanDefinition, type PlanId } from '@/config/plans.config';

export function resolveEffectivePlan(
  planId: string | null | undefined,
  planExpiresAt: string | null | undefined,
  now: Date = new Date()
): PlanDefinition {
  const normalized: PlanId =
    planId === 'pro' || planId === 'personal' ? planId : 'free';

  if (normalized === 'free') return PLANS.free;
  if (planExpiresAt && new Date(planExpiresAt).getTime() < now.getTime()) {
    return PLANS.free;
  }
  return PLANS[normalized];
}

export async function getEffectiveUserPlan(
  supabase: SupabaseClient,
  userId: string
): Promise<PlanDefinition> {
  const { data } = await supabase
    .from('profiles')
    .select('plan_id, plan_expires_at')
    .eq('id', userId)
    .single();

  const row = data as { plan_id?: string | null; plan_expires_at?: string | null } | null;

  // Auto-grant 30-day Pro trial on first login (only once, when plan_expires_at is null)
  const trialDays = APP_CONFIG.launch.autoGrantProTrialDays;
  if (trialDays > 0 && (!row?.plan_id || row.plan_id === 'free') && !row?.plan_expires_at) {
    const endsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('profiles')
      .update({ plan_id: 'pro', plan_expires_at: endsAt })
      .eq('id', userId);
    return PLANS.pro;
  }

  const effective = resolveEffectivePlan(row?.plan_id, row?.plan_expires_at);

  // Auto-downgrade expired paid plan in DB back to 'free' (keep plan_expires_at so trial isn't re-granted)
  if (row?.plan_id && row.plan_id !== 'free' && effective.id === 'free') {
    await supabase
      .from('profiles')
      .update({ plan_id: 'free' })
      .eq('id', userId);
  }

  return effective;
}

export async function checkMonthlyPostQuota(
  supabase: SupabaseClient,
  userId: string
): Promise<{ allowed: boolean; used: number; limit: number; plan: PlanDefinition }> {
  const plan = await getEffectiveUserPlan(supabase, userId);
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', userId)
    .gte('created_at', startOfMonth.toISOString());

  const used = count ?? 0;
  return {
    allowed: used < plan.monthlyPostLimit,
    used,
    limit: plan.monthlyPostLimit,
    plan,
  };
}

export function isAdminUser(email: string | null | undefined): boolean {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}
