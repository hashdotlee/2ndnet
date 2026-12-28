'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Link2, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/ui';
import { compressImageToWebP } from '@/lib/image-compressor';

const PRESET_COLORS = [
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#ef4444',
] as const;

interface ShopSettingsCardProps {
  initialUsername: string;
  initialZaloPhone: string;
  initialMessengerLink: string;
  initialAccentColor?: string;
  initialBannerUrl?: string;
}

export function ShopSettingsCard({
  initialUsername,
  initialZaloPhone,
  initialMessengerLink,
  initialAccentColor = '#10b981',
  initialBannerUrl = '',
}: ShopSettingsCardProps) {
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState(initialUsername);
  const [zaloPhone, setZaloPhone] = useState(initialZaloPhone);
  const [messengerLink, setMessengerLink] = useState(initialMessengerLink);
  const [accentColor, setAccentColor] = useState(initialAccentColor);
  const [bannerUrl, setBannerUrl] = useState(initialBannerUrl);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate latest saved profile (accent_color, banner_url, contact info) so Save never resets them to defaults
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/profile')
      .then((r) => r.json())
      .then(
        (json: {
          ok?: boolean;
          profile?: {
            display_name?: string | null;
            username?: string | null;
            zalo_phone?: string | null;
            messenger_link?: string | null;
            accent_color?: string | null;
            banner_url?: string | null;
          };
        }) => {
          if (cancelled || !json.ok || !json.profile) return;
          if (json.profile.display_name !== undefined)
            setDisplayName(json.profile.display_name ?? '');
          if (json.profile.username) setUsername(json.profile.username);
          if (json.profile.zalo_phone !== undefined) setZaloPhone(json.profile.zalo_phone ?? '');
          if (json.profile.messenger_link !== undefined)
            setMessengerLink(json.profile.messenger_link ?? '');
          if (json.profile.accent_color) setAccentColor(json.profile.accent_color);
          if (json.profile.banner_url !== undefined) setBannerUrl(json.profile.banner_url ?? '');
        }
      )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleBannerUpload(file: File) {
    setUploadingBanner(true);
    setError(null);
    try {
      const compressed = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('banner', compressed);
      const res = await fetch('/api/profile/banner', { method: 'POST', body: fd });
      const json = (await res.json()) as { ok: boolean; bannerUrl?: string; message?: string };
      if (!res.ok || !json.ok || !json.bannerUrl) {
        throw new Error(json.message ?? 'Tải ảnh nền thất bại.');
      }
      setBannerUrl(json.bannerUrl);
      window.dispatchEvent(
        new CustomEvent('2handnet-shop-theme-updated', {
          detail: { accentColor, bannerUrl: json.bannerUrl },
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải ảnh nền.');
    } finally {
      setUploadingBanner(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName.trim() || undefined,
          username: username.trim().toLowerCase(),
          zalo_phone: zaloPhone.trim() || null,
          messenger_link: messengerLink.trim() || null,
          accent_color: accentColor,
          banner_url: bannerUrl.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không thể lưu cài đặt.');
      }
      setSaved(true);
      window.dispatchEvent(
        new CustomEvent('2handnet-shop-theme-updated', {
          detail: { accentColor, bannerUrl: bannerUrl.trim() || null },
        })
      );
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
          Tên người dùng / Tên shop
        </span>
        <input
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="VD: Kho đồ 2nd của Minh"
          className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
        />
      </label>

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

      <div className="space-y-1.5">
        <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Màu chủ đạo shop</span>
        <div className="flex items-center gap-2">
          {PRESET_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setAccentColor(hex)}
              aria-label={`Chọn màu ${hex}`}
              className={`h-8 w-8 rounded-full border-2 transition-transform active:scale-95 ${
                accentColor.toLowerCase() === hex ? 'border-white scale-110' : 'border-transparent'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
          <input
            type="color"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            aria-label="Chọn màu tùy chỉnh"
            className="h-8 w-8 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-transparent"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
          Ảnh nền mờ toàn giao diện (ẩn phía sau app)
        </span>
        {bannerUrl && (
          <div className="relative h-20 w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bannerUrl} alt="Ảnh bìa shop" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => setBannerUrl('')}
              aria-label="Xóa ảnh nền"
              className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleBannerUpload(file);
            e.target.value = '';
          }}
        />
        <ActionButton
          variant="surface"
          fullWidth
          disabled={uploadingBanner}
          onClick={() => bannerInputRef.current?.click()}
        >
          <ImagePlus className="h-4 w-4 text-[var(--accent-primary)]" />
          {uploadingBanner ? 'Đang tải ảnh lên...' : 'Tải ảnh nền từ máy'}
        </ActionButton>
      </div>

      {error && <p className="text-[var(--text-xs)] text-[var(--status-sold)]">{error}</p>}

      <ActionButton fullWidth onClick={() => void handleSave()} disabled={loadingProfile || saving}>
        {saved ? <Check className="h-4 w-4" /> : null}
        {loadingProfile ? 'Đang tải...' : saving ? 'Đang lưu...' : saved ? 'Đã cập nhật' : 'Lưu cài đặt shop'}
      </ActionButton>
    </div>
  );
}
