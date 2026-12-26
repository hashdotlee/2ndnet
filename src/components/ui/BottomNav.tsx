'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, MessageSquareText, Store, User } from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();
  const isChat = pathname === '/chat';
  const isExplore = pathname === '/graph';
  const isStorefront = pathname === '/';

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-[480px] grid-cols-3 items-center gap-2 px-3">
        <Link
          href={isAuthenticated ? '/chat' : '/login'}
          prefetch
          aria-label="Trợ lý Kho"
          className={`flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 ${
            isChat
              ? 'bg-[var(--accent-primary)] text-white shadow-sm'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          {isAuthenticated ? (
            <MessageSquareText className="h-4 w-4 shrink-0" />
          ) : (
            <User className="h-4 w-4 shrink-0" />
          )}
          <span>{isAuthenticated ? 'Trợ lý' : 'Đăng nhập'}</span>
        </Link>

        <Link
          href={isAuthenticated ? '/graph' : '/login'}
          prefetch
          aria-label="Khám phá Kho"
          className={`flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 ${
            isExplore
              ? 'bg-[var(--accent-primary)] text-white shadow-sm'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          <Compass className="h-4 w-4 shrink-0" />
          <span>Khám phá</span>
        </Link>

        <Link
          href="/"
          prefetch
          aria-label="Gian hàng"
          className={`flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 ${
            isStorefront
              ? 'bg-[var(--accent-primary)] text-white shadow-sm'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          <Store className="h-4 w-4 shrink-0" />
          <span>Gian hàng</span>
        </Link>
      </div>
    </nav>
  );
}
