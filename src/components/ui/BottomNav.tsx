'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  FolderKanban,
  LayoutGrid,
  MessageSquareText,
  Plus,
  User,
  X,
} from 'lucide-react';

interface BottomNavProps {
  isAuthenticated: boolean;
}

export function BottomNav({ isAuthenticated }: BottomNavProps) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);

  const isHome = pathname === '/';
  const isChat = pathname === '/chat';
  const isDashboard = pathname === '/dashboard';

  if (!isHome) return null;

  return (
    <>
      {/* Tap-outside backdrop when speed-dial is open */}
      {expanded && (
        <button
          type="button"
          aria-label="Đóng menu nổi"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px]"
        />
      )}

      {/* Desktop Floating Glassmorphic Dock */}
      <nav
        aria-label="Điều hướng máy tính"
        className="fixed bottom-6 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-[var(--bg-surface)]/85 px-2.5 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl md:flex"
      >
        {isAuthenticated ? (
          <>
            {isHome ? (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('2handnet-toggle-home-view'))}
                className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-white/90 transition-colors hover:bg-white/10 hover:text-white"
              >
                <FolderKanban className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>Đổi view</span>
              </button>
            ) : (
              <Link
                href="/"
                prefetch
                className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-white/90 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LayoutGrid className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>Gian hàng</span>
              </Link>
            )}

            <Link
              href="/capture"
              prefetch
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-5 text-[13px] font-bold text-white shadow-md transition-transform hover:brightness-110 active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nhập hàng</span>
            </Link>

            <Link
              href="/chat"
              prefetch
              className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                isChat
                  ? 'bg-white/15 text-[var(--accent-primary)]'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MessageSquareText className="h-4 w-4" />
              <span>Trợ lý AI</span>
            </Link>

            <Link
              href="/dashboard"
              prefetch
              className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                isDashboard
                  ? 'bg-white/15 text-[var(--accent-primary)]'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>Tài chính</span>
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-primary)] px-5 text-[13px] font-bold text-white"
          >
            <User className="h-4 w-4" />
            <span>Đăng nhập</span>
          </Link>
        )}
      </nav>

      {/* Mobile Floating Bottom Controls: Center (+) & Right Expandable Speed-Dial */}
      <nav
        aria-label="Điều hướng nổi"
        className="pointer-events-none fixed right-0 bottom-5 left-0 z-40 mx-auto flex max-w-[480px] items-end justify-center px-4 md:hidden"
      >
        {/* Center Floating (+) Quick Capture Button */}
        <Link
          href={isAuthenticated ? '/capture' : '/login'}
          prefetch
          aria-label="Nhập kho nhanh"
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-4 ring-[var(--bg-canvas)]/70 transition-transform active:scale-90"
        >
          <Plus className="h-7 w-7 stroke-[2.5]" />
        </Link>

        {/* Right Expandable Menu */}
        <div className="pointer-events-auto absolute right-4 bottom-0 flex flex-col items-end gap-2.5">
          {expanded && isAuthenticated && (
            <div className="flex flex-col items-end gap-2 pb-1">
              {isHome ? (
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new Event('2handnet-toggle-home-view'));
                    setExpanded(false);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 px-4 text-[13px] font-semibold text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
                >
                  <FolderKanban className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Đổi view (List / Thư mục)</span>
                </button>
              ) : (
                <Link
                  href="/"
                  prefetch
                  onClick={() => setExpanded(false)}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 px-4 text-[13px] font-semibold text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
                >
                  <FolderKanban className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Gian hàng</span>
                </Link>
              )}

              <Link
                href="/chat"
                prefetch
                onClick={() => setExpanded(false)}
                className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold shadow-lg backdrop-blur-md transition-transform active:scale-95 ${
                  isChat
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 text-white'
                }`}
              >
                <MessageSquareText
                  className={`h-4 w-4 ${isChat ? 'text-white' : 'text-[var(--accent-primary)]'}`}
                />
                <span>Trợ lý</span>
              </Link>

              <Link
                href="/dashboard"
                prefetch
                onClick={() => setExpanded(false)}
                className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold shadow-lg backdrop-blur-md transition-transform active:scale-95 ${
                  isDashboard
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 text-white'
                }`}
              >
                <BarChart3
                  className={`h-4 w-4 ${isDashboard ? 'text-white' : 'text-[var(--accent-primary)]'}`}
                />
                <span>Tài chính</span>
              </Link>
            </div>
          )}

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? 'Thu gọn menu chức năng' : 'Mở menu chức năng'}
              className={`flex h-12 w-12 items-center justify-center rounded-full border shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-90 ${
                expanded
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-white'
              }`}
            >
              {expanded ? (
                <X className="h-5 w-5" />
              ) : (
                <LayoutGrid className="h-5 w-5" />
              )}
            </button>
          ) : (
            <Link
              href="/login"
              aria-label="Đăng nhập"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-white shadow-lg backdrop-blur-md active:scale-90"
            >
              <User className="h-5 w-5" />
            </Link>
          )}
        </div>
      </nav>
    </>
  );
}
