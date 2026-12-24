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

export function isAdminUser(
  email: string | null | undefined,
  isAdminFlag?: boolean | null
): boolean {
  if (isAdminFlag) return true;
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}
