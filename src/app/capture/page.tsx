import { AppViewport } from '@/components/ui';
import { CameraWorkspace } from '@/components/features/camera/CameraWorkspace';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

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
    <AppViewport className="flex flex-col justify-between gap-4 p-4">
      <CameraWorkspace
        userId={user?.id ?? null}
        username={username}
        supabaseConfigured={configured}
      />
    </AppViewport>
  );
}
