'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Cookie } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { ActionButton } from './ActionButton';

const CONSENT_KEY = '2handnet-cookie-consent';

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) setVisible(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  function handleConsent(choice: 'accepted' | 'essential') {
    try {
      localStorage.setItem(CONSENT_KEY, choice);
    } catch {
      // ignore
    }
    setVisible(false);
  }

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-label="Thông báo sử dụng cookie"
      className="fixed inset-x-3 bottom-3 z-[110] mx-auto max-w-[448px] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl"
    >
      <div className="flex items-start gap-2.5">
        <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
        <div className="space-y-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          <p className="font-semibold text-white">Sử dụng Cookie</p>
          <p>
            {APP_CONFIG.name} sử dụng cookie thiết yếu để duy trì phiên đăng nhập và lưu cài đặt
            gian hàng của bạn. Xem{' '}
            <Link href="/privacy" className="text-[var(--accent-primary)] underline">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <ActionButton variant="surface" fullWidth onClick={() => handleConsent('essential')}>
          Chỉ thiết yếu
        </ActionButton>
        <ActionButton fullWidth onClick={() => handleConsent('accepted')}>
          Đồng ý
        </ActionButton>
      </div>
    </div>,
    document.body
  );
}
