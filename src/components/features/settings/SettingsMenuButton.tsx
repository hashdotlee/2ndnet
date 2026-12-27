'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Crown, Download, Globe, Link2, Lock, LogOut, Printer, Settings, ShieldCheck } from 'lucide-react';
import { ActionButton, BottomDrawer } from '@/components/ui';
import { PLANS, type PlanId } from '@/config/plans.config';
import { useWebSearchSetting } from '@/hooks/useWebSearchSetting';
import { useIncludeLinkSetting } from '@/hooks/useIncludeLinkSetting';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { ShopSettingsCard } from '@/components/features/dashboard/ShopSettingsCard';
import { WatermarkSettingsSection } from './WatermarkSettingsSection';
import { PostingStrategySettingsSection } from './PostingStrategySettingsSection';
import { InventorySecuritySettingsSection } from './InventorySecuritySettingsSection';

interface SettingsMenuButtonProps {
  isAuthenticated: boolean;
  isAdmin?: boolean;
  planId?: PlanId;
  username?: string | null;
  zaloPhone?: string | null;
  messengerLink?: string | null;
  onBatchPrint?: () => void;
}

export function SettingsMenuButton({
  isAuthenticated,
  isAdmin = false,
  planId = 'free',
  username,
  zaloPhone,
  messengerLink,
  onBatchPrint,
}: SettingsMenuButtonProps) {
  const canWebSearch = PLANS[planId].webSearchAi;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { webSearchEnabled, toggleWebSearch } = useWebSearchSetting();
  const { includeLinkOnCopy, toggleIncludeLink } = useIncludeLinkSetting();
  const { canPromptInstall, isIos, promptInstall } = usePwaInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      setOpen(false);
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở cài đặt"
        className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] active:scale-95"
      >
        <Settings className="h-5 w-5" />
      </button>

      <BottomDrawer open={open} onClose={() => setOpen(false)} title="Cài đặt">
        <div className="max-h-[75dvh] space-y-3 overflow-y-auto pr-1">
          <div
            className={`flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 ${
              canWebSearch ? '' : 'opacity-65'
            }`}
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
                <Globe className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                Tìm kiếm Web khi phân tích AI
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {canWebSearch
                  ? 'Tra Google xác thực model & thông số mới nhất'
                  : 'Cần gói Cá nhân trở lên để mở khóa'}
              </p>
            </div>
            {canWebSearch ? (
              <button
                type="button"
                role="switch"
                aria-checked={webSearchEnabled}
                onClick={() => toggleWebSearch()}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  webSearchEnabled ? 'bg-[var(--accent-primary)]' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                    webSearchEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            ) : (
              <Link
                href="/pricing"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 text-[12px] font-semibold text-[var(--accent-primary)]"
              >
                <Lock className="h-3.5 w-3.5" />
                Nâng cấp
              </Link>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
                <Link2 className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                Kèm link khi copy bài viết
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Tắt để chỉ gắn link làm watermark trên ảnh (tránh bóp tương tác)
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeLinkOnCopy}
              onClick={() => toggleIncludeLink()}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                includeLinkOnCopy ? 'bg-[var(--accent-primary)]' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                  includeLinkOnCopy ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {isAuthenticated && <InventorySecuritySettingsSection />}

          <PostingStrategySettingsSection />

          <WatermarkSettingsSection username={username} />

          <div className={isAdmin ? 'grid grid-cols-2 gap-2' : 'block'}>
            <Link
              href="/pricing"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] bg-[var(--accent-primary)] px-3 text-[14px] font-semibold text-white"
            >
              <Crown className="h-4 w-4" />
              Gói &amp; Coupon
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[14px] font-semibold text-white"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
                Admin
              </Link>
            )}
          </div>

          {(canPromptInstall || isIos) && (
            <div className="space-y-1.5">
              <ActionButton
                variant="surface"
                fullWidth
                onClick={() => {
                  if (canPromptInstall) {
                    void promptInstall();
                  } else {
                    setShowIosGuide((v) => !v);
                  }
                }}
              >
                <Download className="h-4 w-4 text-[var(--accent-primary)]" />
                Cài ứng dụng lên màn hình chính (PWA)
              </ActionButton>
              {showIosGuide && isIos && (
                <p className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                  Trên Safari: bấm nút <strong className="text-white">Chia sẻ</strong> (biểu tượng mũi tên lên) rồi chọn{' '}
                  <strong className="text-white">Thêm vào MH chính</strong>.
                </p>
              )}
            </div>
          )}

          {onBatchPrint && (
            <ActionButton
              variant="surface"
              fullWidth
              onClick={() => {
                setOpen(false);
                onBatchPrint();
              }}
            >
              <Printer className="h-4 w-4 text-[var(--accent-primary)]" />
              In hàng loạt phiếu tem
            </ActionButton>
          )}

          {isAuthenticated && username !== undefined && (
            <ShopSettingsCard
              initialUsername={username ?? ''}
              initialZaloPhone={zaloPhone ?? ''}
              initialMessengerLink={messengerLink ?? ''}
            />
          )}

          {isAuthenticated && (
            <ActionButton
              variant="surface"
              fullWidth
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="text-[var(--status-sold)]"
            >
              <LogOut className="h-4 w-4" />
              {signingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
            </ActionButton>
          )}
        </div>
      </BottomDrawer>
    </>
  );
}
