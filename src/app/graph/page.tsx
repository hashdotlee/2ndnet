import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { InventoryKnowledgeGraph } from '@/components/features/graph/InventoryKnowledgeGraph';

export default async function InventoryGraphPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) redirect('/login');

  return (
    <AppViewport>
      <InventoryKnowledgeGraph />
    </AppViewport>
  );
}
