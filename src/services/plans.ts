import type { SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_EMAILS, PLANS, type PlanDefinition, type PlanId } from '@/config/plans.config';

export function resolveEffectivePlan(
  planId: string | null | undefined,
  planExpiresAt: string | null | undefined,
  now: Date = new Date()
): PlanDefinition {
  // Treat legacy 'personal' as 'pro' during streamline
  const normalized: PlanId =
    planId === 'pro' || planId === 'personal' ? 'pro' : 'free';

  if (normalized === 'free') return PLANS.free;
  if (planExpiresAt && new Date(planExpiresAt).getTime() < now.getTime()) {
    return PLANS.free;
  }
  return PLANS.pro;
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
  const effective = resolveEffectivePlan(row?.plan_id, row?.plan_expires_at);

  if (row?.plan_id && row.plan_id !== 'free' && effective.id === 'free') {
    await supabase
      .from('profiles')
      .update({ plan_id: 'free' })
      .eq('id', userId);
  }

  return effective;
}

/**
 * Checks whether the seller can place another item on their public shelf.
 * Free: up to 15 active ('available') items at a time.
 * Pro: unlimited.
 */
export async function checkActiveShelfQuota(
  supabase: SupabaseClient,
  userId: string
): Promise<{ allowed: boolean; used: number; limit: number | null; plan: PlanDefinition }> {
  const plan = await getEffectiveUserPlan(supabase, userId);
  if (plan.activeShelfLimit === null) {
    return { allowed: true, used: 0, limit: null, plan };
  }

  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', userId)
    .eq('sale_status', 'available');

  const used = count ?? 0;
  return {
    allowed: used < plan.activeShelfLimit,
    used,
    limit: plan.activeShelfLimit,
    plan,
  };
}

export function isAdminUser(email: string | null | undefined): boolean {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}
