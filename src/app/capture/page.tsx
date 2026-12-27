import { redirect } from 'next/navigation';
import { AppViewport } from '@/components/ui';
import { CameraWorkspace } from '@/components/features/camera/CameraWorkspace';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEffectiveUserPlan, isAdminUser } from '@/services/plans';
import type { PlanId } from '@/config/plans.config';

export default async function CapturePage() {
  const configured = isSupabaseConfigured();
  const supabase = configured ? await createSupabaseServerClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  if (!user) {
    redirect('/login');
  }

  let username: string | null = null;
  let planId: PlanId = 'free';
  if (supabase && user) {
    const [{ data }, effectivePlan] = await Promise.all([
      supabase.from('profiles').select('username').eq('id', user.id).single(),
      getEffectiveUserPlan(supabase, user.id),
    ]);
    username = (data as { username?: string } | null)?.username ?? null;
    planId = effectivePlan.id;
  }

  return (
    <AppViewport className="h-[100dvh] overflow-hidden p-3">
      <CameraWorkspace
        userId={user?.id ?? null}
        isAdmin={isAdminUser(user?.email)}
        planId={planId}
        username={username}
        supabaseConfigured={configured}
      />
    </AppViewport>
  );
}
