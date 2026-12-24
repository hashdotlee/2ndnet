'use client';

import { useState } from 'react';
import { AppViewport, ActionButton, InfoTrigger, LegalComplianceInfo } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'facebook' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleOAuth(provider: 'google' | 'facebook') {
    setError(null);
    setLoadingProvider(provider);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập lúc này.');
      setLoadingProvider(null);
    }
  }

  return (
    <AppViewport className="flex flex-col justify-between p-6">
      <header className="flex items-center justify-between">
        <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        <InfoTrigger
          title="Bảo mật & Pháp lý"
          content={
            <div className="leading-relaxed">
              <p>
                Đăng nhập chỉ dùng để tạo đường link gian hàng cá nhân và lưu kho đồ của bạn.
              </p>
              <LegalComplianceInfo />
            </div>
          }
        />
      </header>

      <section className="space-y-4">
        <h1 className="text-[var(--text-2xl)] font-bold leading-tight">
          Chụp ảnh.
          <br />
          Lên kệ ngay.
        </h1>
        {error && (
          <p className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-3 text-[var(--text-sm)] text-[var(--status-sold)]">
            {error}
          </p>
        )}
      </section>

      <footer className="space-y-3 pb-2">
        <ActionButton
          fullWidth
          onClick={() => handleOAuth('google')}
          disabled={loadingProvider !== null}
        >
          {loadingProvider === 'google' ? 'Đang chuyển hướng...' : 'Tiếp tục với Google'}
        </ActionButton>
        <ActionButton
          variant="surface"
          fullWidth
          onClick={() => handleOAuth('facebook')}
          disabled={loadingProvider !== null}
        >
          {loadingProvider === 'facebook' ? 'Đang chuyển hướng...' : 'Tiếp tục với Facebook'}
        </ActionButton>
      </footer>
    </AppViewport>
  );
}
