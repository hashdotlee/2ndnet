import { AppViewport } from '@/components/ui';
import { CameraWorkspace } from '@/components/features/camera/CameraWorkspace';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/services/plans';

export default async function CapturePage() {
  const configured = isSupabaseConfigured();
  const supabase = configured ? await createSupabaseServerClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  let username: string | null = null;
  if (supabase && user) {
    const { data } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .single();
    username = (data as { username?: string } | null)?.username ?? null;
  }

  return (
    <AppViewport className="h-[100dvh] overflow-hidden p-3">
      <CameraWorkspace
        userId={user?.id ?? null}
        isAdmin={isAdminUser(user?.email)}
        username={username}
        supabaseConfigured={configured}
      />
    </AppViewport>
  );
}
