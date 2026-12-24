'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { ActionButton, InfoTrigger, StatusPill } from '@/components/ui';
import { useQueueRealtime } from '@/hooks/useQueueRealtime';
import { LocketCamera } from './LocketCamera';
import { AnalysisReviewPanel } from './AnalysisReviewPanel';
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
  const router = useRouter();
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [topPercent, setTopPercent] = useState(32);
  const { pendingCount, incrementLocalPending, latestReady, dismissReady } =
    useQueueRealtime(userId, username);

  function startResize(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleResizeMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.buttons !== 1 || !splitRef.current) return;
    const rect = splitRef.current.getBoundingClientRect();
    const raw = ((e.clientY - rect.top) / rect.height) * 100;
    setTopPercent(Math.min(78, Math.max(18, Math.round(raw))));
  }

  function handleEnqueued(productId: string) {
    setActiveProductId(productId);
    setTopPercent(48);
    incrementLocalPending();
  }

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-hidden">
      <QueueNotificationToast notification={latestReady} onDismiss={dismissReady} />

      <header className="flex shrink-0 items-center justify-between">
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
                <li>Kéo thanh ngang ở giữa để phóng to phần kết quả AI hoặc khung chụp ảnh.</li>
              </ul>
            }
          />
        </div>
      </header>

      <div ref={splitRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div style={{ height: `${topPercent}%` }} className="min-h-[84px] overflow-hidden">
          <AnalysisReviewPanel
            productId={activeProductId}
            onPublished={() => {
              setActiveProductId(null);
              router.push('/');
              router.refresh();
            }}
            onDiscarded={() => {
              setActiveProductId(null);
              setTopPercent(24);
            }}
          />
        </div>

        <button
          type="button"
          onPointerDown={startResize}
          onPointerMove={handleResizeMove}
          onClick={() => setTopPercent((p) => (p > 55 ? 24 : 62))}
          aria-label="Kéo hoặc chạm để đổi kích thước khung kết quả và camera"
          className="group flex h-3.5 w-full shrink-0 cursor-row-resize touch-none items-center justify-center"
        >
          <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-hover:bg-white/45 group-active:bg-[var(--accent-primary)]" />
        </button>

        <div className="min-h-0 flex-1 overflow-hidden">
          <LocketCamera onEnqueued={handleEnqueued} disabled={!userId} />
        </div>
      </div>

      {!userId && (
        <Link href="/login" className="w-full shrink-0">
          <ActionButton variant="surface" fullWidth>
            <LogIn className="h-5 w-5" />
            Đăng nhập để lưu &amp; phân tích
          </ActionButton>
        </Link>
      )}
    </div>
  );
}
