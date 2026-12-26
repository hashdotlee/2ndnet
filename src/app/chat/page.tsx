import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { InventoryChatWorkspace } from '@/components/features/chat/InventoryChatWorkspace';

export default async function InventoryChatPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) redirect('/login');

  return (
    <AppViewport>
      <Suspense fallback={null}>
        <InventoryChatWorkspace />
      </Suspense>
    </AppViewport>
  );
}
