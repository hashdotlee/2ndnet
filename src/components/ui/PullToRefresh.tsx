'use client';

import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  children: ReactNode;
  onRefresh?: () => Promise<void> | void;
}

const THRESHOLD = 64;

export function PullToRefresh({ children, onRefresh }: PullToRefreshProps) {
  const router = useRouter();
  const startYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (refreshing || window.scrollY > 0) return;
    startYRef.current = e.touches[0]?.clientY ?? null;
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (startYRef.current === null || refreshing) return;
    const currentY = e.touches[0]?.clientY ?? startYRef.current;
    const delta = currentY - startYRef.current;
    if (delta > 0 && window.scrollY <= 0) {
      setPullDistance(Math.min(96, Math.round(delta * 0.5)));
    } else {
      setPullDistance(0);
    }
  }

  async function handleTouchEnd() {
    if (startYRef.current === null) return;
    startYRef.current = null;

    if (pullDistance >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(48);
      try {
        if (onRefresh) {
          await onRefresh();
        } else {
          router.refresh();
          await new Promise((r) => window.setTimeout(r, 450));
        }
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }

  const visible = pullDistance > 8 || refreshing;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      className="relative min-h-[100dvh]"
    >
      {visible && (
        <div
          style={{ height: `${pullDistance}px` }}
          className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-md">
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
              style={{
                transform: refreshing ? undefined : `rotate(${pullDistance * 4}deg)`,
              }}
            />
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
