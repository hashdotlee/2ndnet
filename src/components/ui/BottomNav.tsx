'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, MessageSquareText, Plus, User } from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();
  const isChat = pathname === '/chat';
  const isExplore = pathname === '/graph' || pathname === '/';

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-[480px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4">
        <Link
          href={isAuthenticated ? '/chat' : '/login'}
          prefetch
          aria-label="Trợ lý Kho"
          className={`flex h-11 items-center justify-center gap-2 rounded-full text-[13.5px] font-semibold transition-all active:scale-95 ${
            isChat
              ? 'bg-[var(--accent-primary)] text-white shadow-sm'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          {isAuthenticated ? (
            <MessageSquareText className="h-4.5 w-4.5" />
          ) : (
            <User className="h-4.5 w-4.5" />
          )}
          <span>{isAuthenticated ? 'Trợ lý' : 'Đăng nhập'}</span>
        </Link>

        <Link
          href="/capture"
          prefetch
          aria-label="Nhập kho nhanh"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white shadow-lg transition-transform active:scale-90"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </Link>

        <Link
          href={isAuthenticated ? '/graph' : '/login'}
          prefetch
          aria-label="Khám phá Kho"
          className={`flex h-11 items-center justify-center gap-2 rounded-full text-[13.5px] font-semibold transition-all active:scale-95 ${
            isExplore
              ? 'bg-[var(--accent-primary)] text-white shadow-sm'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          <Compass className="h-4.5 w-4.5" />
          <span>Khám phá</span>
        </Link>
      </div>
    </nav>
  );
}
