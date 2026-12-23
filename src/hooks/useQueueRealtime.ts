'use client';

import { useEffect, useState } from 'react';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { RecommendedShot } from '@/schemas/category.schema';

export interface ReadyNotification {
  productId: string;
  title: string;
  shareUrl: string;
  missingShots: RecommendedShot[];
}

interface RealtimeProductRow {
  id: string;
  queue_status: string;
  title: string | null;
  missing_shots: RecommendedShot[] | null;
}

export function useQueueRealtime(userId: string | null, username: string | null) {
  const [pendingCount, setPendingCount] = useState(0);
  const [latestReady, setLatestReady] = useState<ReadyNotification | null>(null);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;

    const supabase = createSupabaseBrowserClient();

    async function loadPending() {
      const { count } = await supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('seller_id', userId)
        .in('queue_status', ['queued', 'processing']);
      setPendingCount(count ?? 0);
    }

    void loadPending();

    const channel = supabase
      .channel(`seller-queue-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'products',
          filter: `seller_id=eq.${userId}`,
        },
        (payload) => {
          void loadPending();
          const row = payload.new as RealtimeProductRow | undefined;
          if (payload.eventType === 'UPDATE' && row?.queue_status === 'ready') {
            const origin = window.location.origin;
            const shareUrl = username
              ? `${origin}/${username}?item=${row.id}`
              : `${origin}/?item=${row.id}`;
            const title = row.title ?? 'Sản phẩm mới';

            setLatestReady({
              productId: row.id,
              title,
              shareUrl,
              missingShots: Array.isArray(row.missing_shots) ? row.missing_shots : [],
            });

            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`Đã sẵn sàng: ${title}`, {
                body: 'Chạm để mở và sao chép link chia sẻ.',
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, username]);

  return {
    pendingCount,
    incrementLocalPending: () => setPendingCount((c) => c + 1),
    latestReady,
    dismissReady: () => setLatestReady(null),
  };
}
