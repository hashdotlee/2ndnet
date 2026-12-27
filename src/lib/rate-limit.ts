import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config/app.config';
import type { PlanId } from '@/config/plans.config';
import { getEffectiveUserPlan } from '@/services/plans';
import { upstashAtomicIncrement } from './upstash';

const DAILY_AI_LIMIT_BY_PLAN: Record<PlanId, number> = {
  free: APP_CONFIG.limits.freeDailyAiAnalyses, // 10 calls/day
  personal: 80,
  pro: 350,
};

/**
 * Atomically checks & increments BOTH per-minute burst limit and daily plan-based AI quota
 * in Upstash Redis (fixes the previous bypass where un-published AI calls were not counted).
 */
export async function checkDailyAiQuota(
  supabase: SupabaseClient,
  sellerId: string
): Promise<{ allowed: boolean; used: number; limit: number; burstBlocked?: boolean }> {
  // 1. Per-minute burst protection (max 24 AI calls / 60s per user)
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const burstKey = `rl:burst:ai:${sellerId}:${minuteBucket}`;
  const burstUsed = await upstashAtomicIncrement(burstKey, 65);
  if (burstUsed > 24) {
    return { allowed: false, used: burstUsed, limit: 24, burstBlocked: true };
  }

  // 2. Plan-aware daily atomic quota (UTC/VN day bucket)
  const plan = await getEffectiveUserPlan(supabase, sellerId);
  const limit = DAILY_AI_LIMIT_BY_PLAN[plan.id] ?? APP_CONFIG.limits.freeDailyAiAnalyses;
  const dayKey = new Date().toISOString().slice(0, 10);
  const dailyRedisKey = `rl:daily:ai:${sellerId}:${dayKey}`;

  const used = await upstashAtomicIncrement(dailyRedisKey, 26 * 3600);
  return {
    allowed: used <= limit,
    used,
    limit,
  };
}
