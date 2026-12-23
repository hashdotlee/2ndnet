import Link from 'next/link';
import { Camera, Layers, LogIn } from 'lucide-react';
import { AppViewport, ActionButton, InfoTrigger, StatusPill } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { isSupabaseConfigured } from '@/config/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  const supabase = configured ? await createSupabaseServerClient() : null;
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;

  return (
    <AppViewport className="flex flex-col justify-between p-4">
      <header className="flex items-center justify-between">
        <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        <div className="flex items-center gap-1">
          <StatusPill status={user ? 'available' : 'queued'} />
          <InfoTrigger
            title="Trạng thái hệ thống"
            content={
              <ul className="space-y-2 text-[var(--text-sm)]">
                <li>Supabase: {configured ? 'Đã cấu hình' : 'Chưa điền .env.local'}</li>
                <li>Tài khoản: {user?.email ?? 'Chưa đăng nhập'}</li>
                <li>Phase 1 Foundation sẵn sàng cho Camera & AI Queue ở Phase 2.</li>
              </ul>
            }
          />
        </div>
      </header>

      <section className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <Camera className="h-12 w-12 text-[var(--accent-primary)]" />
        <p className="text-[var(--text-base)] font-medium text-[var(--text-secondary)]">
          Locket Viewfinder · Phase 2
        </p>
      </section>

      <footer className="grid grid-cols-2 gap-3 pb-2">
        <Link href="/login" className="w-full">
          <ActionButton fullWidth>
            <LogIn className="h-5 w-5" />
            {user ? 'Tài khoản' : 'Đăng nhập'}
          </ActionButton>
        </Link>
        <ActionButton variant="surface" fullWidth disabled>
          <Layers className="h-5 w-5" />
          Kho đồ
        </ActionButton>
      </footer>
    </AppViewport>
  );
}
