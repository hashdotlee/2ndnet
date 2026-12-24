import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = APP_CONFIG.url;
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/pricing`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/privacy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
  ];

  try {
    const admin = createSupabaseAdminClient();
    const [{ data: profiles }, { data: products }] = await Promise.all([
      admin.from('profiles').select('id, username, created_at').limit(500),
      admin
        .from('products')
        .select('id, seller_id, updated_at')
        .eq('queue_status', 'ready')
        .order('updated_at', { ascending: false })
        .limit(2000),
    ]);

    const usernameById = new Map<string, string>();
    const shopEntries: MetadataRoute.Sitemap = (profiles ?? []).map((p) => {
      const row = p as { id: string; username: string; created_at: string };
      usernameById.set(row.id, row.username);
      return {
        url: `${baseUrl}/${row.username}`,
        lastModified: new Date(row.created_at),
        changeFrequency: 'daily',
        priority: 0.8,
      };
    });

    const productEntries: MetadataRoute.Sitemap = (products ?? [])
      .map((prod) => {
        const row = prod as { id: string; seller_id: string; updated_at: string };
        const username = usernameById.get(row.seller_id);
        if (!username) return null;
        return {
          url: `${baseUrl}/${username}?item=${row.id}`,
          lastModified: new Date(row.updated_at),
          changeFrequency: 'daily' as const,
          priority: 0.9,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    return [...staticRoutes, ...shopEntries, ...productEntries];
  } catch {
    return staticRoutes;
  }
}
