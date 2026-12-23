'use client';

import Link from 'next/link';
import { LogIn, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { ActionButton, InfoTrigger, StatusPill } from '@/components/ui';
import { useQueueRealtime } from '@/hooks/useQueueRealtime';
import { LocketCamera } from './LocketCamera';
import { QueueNotificationToast } from './QueueNotificationToast';

interface CameraWorkspaceProps {
  userId: string | null;
  username: string | null;
  supabaseConfigured: boolean;
}

export function CameraWorkspace({
  userId,
  username,
  supabaseConfigured,
}: CameraWorkspaceProps) {
  const { pendingCount, incrementLocalPending, latestReady, dismissReady } =
    useQueueRealtime(userId, username);

  return (
    <>
      <QueueNotificationToast notification={latestReady} onDismiss={dismissReady} />

      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Quay lại trang chính"
            className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </Link>
          <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        </div>
        <div className="flex items-center gap-1">
          {pendingCount > 0 ? (
            <StatusPill status="processing" />
          ) : (
            <StatusPill status={userId ? 'available' : 'queued'} />
          )}
          <InfoTrigger
            title="Hàng đợi phân tích AI"
            content={
              <ul className="space-y-2 text-[var(--text-sm)]">
                <li>Đang xử lý ngầm: {pendingCount} sản phẩm</li>
                <li>Supabase: {supabaseConfigured ? 'Đã kết nối' : 'Chưa điền .env.local'}</li>
                <li>
                  Chụp xong bấm Gửi là có thể chụp món tiếp theo ngay. Khi AI xử lý xong sẽ hiện
                  thông báo kèm Link chia sẻ.
                </li>
              </ul>
            }
          />
        </div>
      </header>

      <LocketCamera onEnqueued={incrementLocalPending} disabled={!userId} />

      {!userId && (
        <Link href="/login" className="w-full">
          <ActionButton variant="surface" fullWidth>
            <LogIn className="h-5 w-5" />
            Đăng nhập để lưu &amp; phân tích
          </ActionButton>
        </Link>
      )}
    </>
  );
}
