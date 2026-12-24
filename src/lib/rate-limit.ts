import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config/app.config';

export async function checkDailyAiQuota(
  supabase: SupabaseClient,
  sellerId: string
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', sellerId)
    .gte('created_at', startOfDay.toISOString());

  const used = count ?? 0;
  const limit = APP_CONFIG.limits.freeDailyAiAnalyses;
  return { allowed: used < limit, used, limit };
}
