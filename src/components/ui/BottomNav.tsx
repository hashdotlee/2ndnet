'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Home, MessageSquareText, Network, Plus, User } from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const isChat = pathname === '/chat';
  const isGraph = pathname === '/graph';
  const isDashboard = pathname === '/dashboard';

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 max-w-[480px] items-center justify-around px-2">
        <Link
          href={isAuthenticated ? '/chat' : '/'}
          prefetch
          aria-label="Trợ lý Kho"
          className={`flex h-[var(--touch-target)] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isChat ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          <MessageSquareText className="h-5 w-5" />
          <span>Trợ lý</span>
        </Link>

        <Link
          href={isAuthenticated ? '/graph' : '/'}
          prefetch
          aria-label="Đồ thị Tri thức Kho"
          className={`flex h-[var(--touch-target)] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isGraph ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Network className="h-5 w-5" />
          <span>Đồ thị</span>
        </Link>

        <Link
          href="/capture"
          prefetch
          aria-label="Chụp hoặc tải ảnh nhập kho"
          className="flex h-11 w-13 items-center justify-center rounded-[16px] bg-[var(--accent-primary)] text-[var(--accent-foreground)] shadow-md transition-transform active:scale-95"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </Link>

        <Link
          href="/"
          prefetch
          aria-label="Kệ bán"
          className={`flex h-[var(--touch-target)] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isHome ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Kệ bán</span>
        </Link>

        <Link
          href={isAuthenticated ? '/dashboard' : '/login'}
          prefetch
          aria-label={isAuthenticated ? 'Thống kê doanh thu' : 'Đăng nhập'}
          className={`flex h-[var(--touch-target)] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isDashboard ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAuthenticated ? <BarChart3 className="h-5 w-5" /> : <User className="h-5 w-5" />}
          <span>{isAuthenticated ? 'Thống kê' : 'Đăng nhập'}</span>
        </Link>
      </div>
    </nav>
  );
}
