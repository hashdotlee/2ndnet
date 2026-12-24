'use client';

import { useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { ActionButton } from '@/components/ui';

interface ShopSettingsCardProps {
  initialUsername: string;
  initialZaloPhone: string;
  initialMessengerLink: string;
}

export function ShopSettingsCard({
  initialUsername,
  initialZaloPhone,
  initialMessengerLink,
}: ShopSettingsCardProps) {
  const [username, setUsername] = useState(initialUsername);
  const [zaloPhone, setZaloPhone] = useState(initialZaloPhone);
  const [messengerLink, setMessengerLink] = useState(initialMessengerLink);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          zalo_phone: zaloPhone.trim() || null,
          messenger_link: messengerLink.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không thể lưu cài đặt.');
      }
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center gap-1.5 text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
        <Link2 className="h-4 w-4 text-[var(--accent-primary)]" />
        Đường link gian hàng &amp; Liên hệ
      </div>

      <label className="block space-y-1">
        <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
          ID Shop (URL chia sẻ: /{username || 'ten-shop'})
        </span>
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
          placeholder="ten-shop-cua-ban"
          className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">SĐT Zalo</span>
          <input
            type="tel"
            value={zaloPhone}
            onChange={(e) => setZaloPhone(e.target.value)}
            placeholder="09xxxxxxxx"
            className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Messenger ID</span>
          <input
            type="text"
            value={messengerLink}
            onChange={(e) => setMessengerLink(e.target.value)}
            placeholder="username.fb"
            className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
          />
        </label>
      </div>

      {error && <p className="text-[var(--text-xs)] text-[var(--status-sold)]">{error}</p>}

      <ActionButton fullWidth onClick={() => void handleSave()} disabled={saving}>
        {saved ? <Check className="h-4 w-4" /> : null}
        {saving ? 'Đang lưu...' : saved ? 'Đã cập nhật' : 'Lưu cài đặt shop'}
      </ActionButton>
    </div>
  );
}
