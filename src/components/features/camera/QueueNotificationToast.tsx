'use client';

import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { InfoTrigger } from '@/components/ui';
import type { ReadyNotification } from '@/hooks/useQueueRealtime';

interface QueueNotificationToastProps {
  notification: ReadyNotification | null;
  onDismiss: () => void;
}

export function QueueNotificationToast({
  notification,
  onDismiss,
}: QueueNotificationToastProps) {
  const [copied, setCopied] = useState(false);

  if (!notification) return null;

  async function handleCopy() {
    if (!notification) return;
    await navigator.clipboard.writeText(notification.shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      role="status"
      className="fixed top-4 right-4 left-4 z-40 mx-auto flex max-w-[448px] items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 shadow-xl"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[var(--text-base)] font-semibold text-[var(--text-primary)]">
          {notification.title}
        </p>
        <p className="truncate text-[var(--text-xs)] text-[var(--accent-primary)]">
          Đã phân tích xong · Sẵn sàng chia sẻ
        </p>
      </div>

      <div className="flex items-center gap-1">
        {notification.missingShots.length > 0 && (
          <InfoTrigger
            title="Gợi ý góc chụp bổ sung"
            ariaLabel="Xem góc chụp gợi ý"
            content={
              <ul className="space-y-2 text-[var(--text-sm)]">
                {notification.missingShots.map((shot) => (
                  <li key={shot.id}>
                    <strong className="text-[var(--text-primary)]">{shot.label}:</strong>{' '}
                    {shot.reason}
                  </li>
                ))}
              </ul>
            }
          />
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex h-[var(--touch-target)] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 text-[14px] font-semibold text-[var(--accent-foreground)] active:scale-95"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Đã copy' : 'Link'}
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
