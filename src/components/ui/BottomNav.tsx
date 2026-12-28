'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Plus, Store, User } from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

/**
 * Persistent 3-tab Seller Navigation Bar (Threads / Locket style).
 * Always predictable and fixed across Seller routes (/, /dashboard, /pricing).
 */
export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();

  if (!isAuthenticated) {
    return (
      <nav
        aria-label="Điều hướng"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4 py-3 backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-[480px] justify-center">
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-primary)] px-6 text-[14px] font-bold text-[var(--accent-foreground)] transition-transform active:scale-95"
          >
            <User className="h-4 w-4" />
            <span>Đăng nhập</span>
          </Link>
        </div>
      </nav>
    );
  }

  const isHome = pathname === '/';
  const isShop = pathname === '/dashboard' || pathname === '/pricing';

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    >
      <div className="mx-auto grid h-16 max-w-[520px] grid-cols-3 items-center px-3">
        <Link
          href="/"
          prefetch
          className={`flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold transition-colors ${
            isHome ? 'text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <LayoutGrid className="h-5 w-5" />
          <span>Kệ hàng</span>
        </Link>

        <div className="flex justify-center">
          <Link
            href="/capture"
            prefetch
            aria-label="Chụp bán nhanh"
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-5 text-[13px] font-bold text-[var(--accent-foreground)] shadow-[0_6px_20px_rgba(255,255,255,0.16)] transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Đăng bán</span>
          </Link>
        </div>

        <Link
          href="/dashboard"
          prefetch
          className={`flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold transition-colors ${
            isShop ? 'text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <Store className="h-5 w-5" />
          <span>Shop</span>
        </Link>
      </div>
    </nav>
  );
}
