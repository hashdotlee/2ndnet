'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Home, Plus, User } from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const isDashboard = pathname === '/dashboard';

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 max-w-[480px] items-center justify-around px-4">
        <Link
          href="/"
          prefetch
          aria-label="Trang chính"
          className={`flex h-[var(--touch-target)] min-w-[64px] flex-col items-center justify-center gap-0.5 text-[var(--text-xs)] font-medium transition-colors ${
            isHome ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Gian hàng</span>
        </Link>

        <Link
          href="/capture"
          prefetch
          aria-label="Chụp hoặc tải ảnh sản phẩm mới"
          className="flex h-11 w-14 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary)] text-[var(--accent-foreground)] shadow-md transition-transform active:scale-95"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </Link>

        <Link
          href={isAuthenticated ? '/dashboard' : '/login'}
          prefetch
          aria-label={isAuthenticated ? 'Thống kê doanh thu' : 'Đăng nhập'}
          className={`flex h-[var(--touch-target)] min-w-[64px] flex-col items-center justify-center gap-0.5 text-[var(--text-xs)] font-medium transition-colors ${
            isDashboard ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {isAuthenticated ? <BarChart3 className="h-5 w-5" /> : <User className="h-5 w-5" />}
          <span>{isAuthenticated ? 'Thống kê' : 'Đăng nhập'}</span>
        </Link>
      </div>
    </nav>
  );
}
