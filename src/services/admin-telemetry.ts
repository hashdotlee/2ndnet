import { isR2Configured, isUpstashConfigured } from '@/config/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { upstashGetJson, upstashSetJson } from '@/lib/upstash';

export interface TelemetryAnomaly {
  level: 'warning' | 'critical';
  resource: 'ai' | 'queue' | 'storage' | 'cache' | 'database';
  title: string;
  detail: string;
}

export interface DailyCostPoint {
  date: string; // YYYY-MM-DD
  label: string; // DD/MM
  aiCalls: number;
  newProducts: number;
  aiCostVnd: number;
  infraCostVnd: number;
  totalCostVnd: number;
}

export interface AdminResourceTelemetry {
  generatedAt: string;
  anomalies: TelemetryAnomaly[];
  dailyCosts: DailyCostPoint[];
  todayCostVnd: number;
  total7dCostVnd: number;
  projectedMonthlyCostVnd: number;
  database: {
    totalUsers: number;
    totalProducts: number;
    productsLast24h: number;
    productsLast7d: number;
  };
  queue: {
    queued: number;
    processing: number;
    ready: number;
    failed: number;
    stuckCount: number;
  };
  storage: {
    provider: 'Cloudflare R2' | 'Supabase Storage';
    totalImages: number;
    estimatedSizeMb: number;
    r2ImagesCount: number;
    supabaseImagesCount: number;
  };
  ai: {
    callsToday: number;
    callsLast7d: number;
    avgDaily7d: number;
    topUsersToday: Array<{ userId: string; username: string | null; count: number }>;
  };
  cache: {
    provider: 'Upstash Redis' | 'In-Memory Fallback';
    healthy: boolean;
    latencyMs: number;
  };
}

export async function collectAdminResourceTelemetry(): Promise<AdminResourceTelemetry> {
  const admin = createSupabaseAdminClient();
  const now = new Date();
  const iso24hAgo = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const iso7dAgo = new Date(now.getTime() - 7 * 24 * 3_600_000).toISOString();
  const iso10mAgo = new Date(now.getTime() - 10 * 60_000).toISOString();
  const todayDate = now.toISOString().slice(0, 10);
  const sevenDaysDate = new Date(now.getTime() - 6 * 24 * 3_600_000).toISOString().slice(0, 10);

  // 1. Ping Upstash Redis latency
  const cacheStart = Date.now();
  let cacheHealthy = true;
  try {
    const pingKey = 'admin:health:ping';
    await upstashSetJson(pingKey, { t: cacheStart }, 30);
    const pong = await upstashGetJson<{ t: number }>(pingKey);
    cacheHealthy = Boolean(pong);
  } catch {
    cacheHealthy = false;
  }
  const cacheLatencyMs = Date.now() - cacheStart;

  // 2. Database & Queue counts in parallel
  const [
    { count: totalUsers },
    { count: totalProducts },
    { count: productsLast24h },
    { count: productsLast7d },
    { count: qQueued },
    { count: qProcessing },
    { count: qReady },
    { count: qFailed },
    { count: qStuck },
    { data: sampleProducts },
    { data: recent7dProducts },
    aiUsageRes,
  ] = await Promise.all([
    admin.from('profiles').select('id', { count: 'exact', head: true }),
    admin.from('products').select('id', { count: 'exact', head: true }),
    admin.from('products').select('id', { count: 'exact', head: true }).gte('created_at', iso24hAgo),
    admin.from('products').select('id', { count: 'exact', head: true }).gte('created_at', iso7dAgo),
    admin.from('products').select('id', { count: 'exact', head: true }).eq('queue_status', 'queued'),
    admin.from('products').select('id', { count: 'exact', head: true }).eq('queue_status', 'processing'),
    admin.from('products').select('id', { count: 'exact', head: true }).eq('queue_status', 'ready'),
    admin.from('products').select('id', { count: 'exact', head: true }).eq('queue_status', 'failed'),
    admin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .in('queue_status', ['queued', 'processing'])
      .lt('created_at', iso10mAgo),
    admin.from('products').select('images').order('created_at', { ascending: false }).limit(500),
    admin.from('products').select('created_at').gte('created_at', iso7dAgo).limit(2000),
    admin
      .from('ai_usage_daily')
      .select('user_id, usage_date, request_count')
      .gte('usage_date', sevenDaysDate)
      .limit(1000),
  ]);

  // 3. Storage image count & R2 vs Supabase breakdown
  let totalImages = 0;
  let r2ImagesCount = 0;
  let supabaseImagesCount = 0;
  const rows = (sampleProducts ?? []) as Array<{ images?: Array<{ url?: string }> | null }>;
  for (const row of rows) {
    const imgs = Array.isArray(row.images) ? row.images : [];
    for (const img of imgs) {
      totalImages += 1;
      const url = img?.url ?? '';
      if (url.includes('supabase.co/storage')) {
        supabaseImagesCount += 1;
      } else if (url.startsWith('http')) {
        r2ImagesCount += 1;
      }
    }
  }
  // Average compressed WebP 1920px photo + thumbnail ≈ 0.28 MB
  const estimatedSizeMb = Number((totalImages * 0.28).toFixed(1));

  // 4. AI usage aggregation & 7-day daily cost series
  let callsToday = 0;
  let callsLast7d = 0;
  const todayByUser = new Map<string, number>();
  const aiCallsByDate = new Map<string, number>();
  const productsByDate = new Map<string, number>();

  for (const p of (recent7dProducts ?? []) as Array<{ created_at?: string | null }>) {
    if (!p.created_at) continue;
    const dKey = p.created_at.slice(0, 10);
    productsByDate.set(dKey, (productsByDate.get(dKey) ?? 0) + 1);
  }

  if (!aiUsageRes.error && Array.isArray(aiUsageRes.data)) {
    for (const row of aiUsageRes.data as Array<{
      user_id: string;
      usage_date: string;
      request_count: number;
    }>) {
      const cnt = Number(row.request_count ?? 0);
      callsLast7d += cnt;
      aiCallsByDate.set(row.usage_date, (aiCallsByDate.get(row.usage_date) ?? 0) + cnt);
      if (row.usage_date === todayDate) {
        callsToday += cnt;
        todayByUser.set(row.user_id, (todayByUser.get(row.user_id) ?? 0) + cnt);
      }
    }
  } else {
    // Fallback estimate if ai_usage_daily table is not yet migrated
    callsToday = productsLast24h ?? 0;
    callsLast7d = productsLast7d ?? 0;
    for (const [dKey, cnt] of productsByDate.entries()) {
      aiCallsByDate.set(dKey, cnt);
    }
  }

  // Build 7-day daily cost breakdown (VNĐ)
  // Unit estimates: Gemini Vision/Search ~45đ/call; R2/Upstash/Inngest variable ~15đ/call + storage ~13đ/GB/day
  const storageDailyVnd = Math.round((estimatedSizeMb / 1024) * 15);
  const dailyCosts: DailyCostPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 86_400_000);
    const dateKey = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const aiCalls = aiCallsByDate.get(dateKey) ?? 0;
    const newProducts = productsByDate.get(dateKey) ?? 0;
    const aiCostVnd = aiCalls * 45;
    const infraCostVnd = storageDailyVnd + aiCalls * 8 + newProducts * 12;
    dailyCosts.push({
      date: dateKey,
      label,
      aiCalls,
      newProducts,
      aiCostVnd,
      infraCostVnd,
      totalCostVnd: aiCostVnd + infraCostVnd,
    });
  }

  const todayCostVnd = dailyCosts[dailyCosts.length - 1]?.totalCostVnd ?? 0;
  const total7dCostVnd = dailyCosts.reduce((s, d) => s + d.totalCostVnd, 0);
  const projectedMonthlyCostVnd = Math.round((total7dCostVnd / 7) * 30);

  const avgDaily7d = Math.round(callsLast7d / 7);

  const topUserIds = Array.from(todayByUser.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  let topUsersToday: Array<{ userId: string; username: string | null; count: number }> = [];
  if (topUserIds.length > 0) {
    const { data: userProfiles } = await admin
      .from('profiles')
      .select('id, username')
      .in(
        'id',
        topUserIds.map(([id]) => id)
      );
    const nameMap = new Map(
      ((userProfiles ?? []) as Array<{ id: string; username: string | null }>).map((p) => [
        p.id,
        p.username,
      ])
    );
    topUsersToday = topUserIds.map(([userId, count]) => ({
      userId,
      username: nameMap.get(userId) ?? null,
      count,
    }));
  }

  // 5. Anomaly Detection Rules
  const anomalies: TelemetryAnomaly[] = [];

  if ((qStuck ?? 0) > 0) {
    anomalies.push({
      level: 'critical',
      resource: 'queue',
      title: `${qStuck} tác vụ bị treo quá 10 phút`,
      detail: 'Kiểm tra Inngest worker hoặc Gemini API key xem có bị timeout / hết quota không.',
    });
  }
  if ((qFailed ?? 0) >= 3) {
    anomalies.push({
      level: 'warning',
      resource: 'queue',
      title: `${qFailed} sản phẩm xử lý lỗi (failed)`,
      detail: 'Tỷ lệ lỗi phân tích AI tăng cao, nên kiểm tra log Gemini API / R2 upload.',
    });
  }
  if (callsToday > Math.max(150, avgDaily7d * 3)) {
    anomalies.push({
      level: 'critical',
      resource: 'ai',
      title: `Lưu lượng AI hôm nay tăng đột biến (${callsToday} lượt)`,
      detail: `Vượt xa mức trung bình 7 ngày (${avgDaily7d} lượt/ngày). Kiểm tra danh sách Top user bên dưới.`,
    });
  }
  if (topUsersToday[0] && topUsersToday[0].count >= 40) {
    anomalies.push({
      level: 'warning',
      resource: 'ai',
      title: `Tài khoản @${topUsersToday[0].username ?? topUsersToday[0].userId.slice(0, 8)} dùng ${topUsersToday[0].count} lượt AI hôm nay`,
      detail: 'Có dấu hiệu sử dụng AI bất thường / spam trong ngày.',
    });
  }
  if (isUpstashConfigured() && (!cacheHealthy || cacheLatencyMs > 600)) {
    anomalies.push({
      level: cacheHealthy ? 'warning' : 'critical',
      resource: 'cache',
      title: cacheHealthy
        ? `Độ trễ Upstash Redis cao (${cacheLatencyMs}ms)`
        : 'Không thể kết nối Upstash Redis',
      detail: 'Kiểm tra UPSTASH_REDIS_REST_URL / TOKEN hoặc hạn mức request trên Upstash.',
    });
  }
  if (!isR2Configured()) {
    anomalies.push({
      level: 'warning',
      resource: 'storage',
      title: 'Chưa bật Cloudflare R2 (đang dùng Supabase Storage)',
      detail: 'Cấu hình biến môi trường R2_* để tiết kiệm băng thông egress.',
    });
  }

  return {
    generatedAt: now.toISOString(),
    anomalies,
    dailyCosts,
    todayCostVnd,
    total7dCostVnd,
    projectedMonthlyCostVnd,
    database: {
      totalUsers: totalUsers ?? 0,
      totalProducts: totalProducts ?? 0,
      productsLast24h: productsLast24h ?? 0,
      productsLast7d: productsLast7d ?? 0,
    },
    queue: {
      queued: qQueued ?? 0,
      processing: qProcessing ?? 0,
      ready: qReady ?? 0,
      failed: qFailed ?? 0,
      stuckCount: qStuck ?? 0,
    },
    storage: {
      provider: isR2Configured() ? 'Cloudflare R2' : 'Supabase Storage',
      totalImages,
      estimatedSizeMb,
      r2ImagesCount,
      supabaseImagesCount,
    },
    ai: {
      callsToday,
      callsLast7d,
      avgDaily7d,
      topUsersToday,
    },
    cache: {
      provider: isUpstashConfigured() ? 'Upstash Redis' : 'In-Memory Fallback',
      healthy: cacheHealthy,
      latencyMs: cacheLatencyMs,
    },
  };
}
