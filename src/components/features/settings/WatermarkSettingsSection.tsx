'use client';

import { Stamp } from 'lucide-react';
import { useWatermarkSetting } from '@/hooks/useWatermarkSetting';

interface WatermarkSettingsSectionProps {
  username?: string | null;
}

/**
 * Streamlined 1-toggle Watermark preset:
 * On = subtle corner tag (@shop · Giá · Độ mới)
 * Off = clean original image download
 */
export function WatermarkSettingsSection({ username }: WatermarkSettingsSectionProps) {
  const { watermarkConfig, updateWatermarkConfig } = useWatermarkSetting();
  const enabled = watermarkConfig.style !== 'off';

  function handleToggle() {
    if (enabled) {
      updateWatermarkConfig({ style: 'off' });
    } else {
      updateWatermarkConfig({
        style: 'subtle-corner',
        position: 'bottom-right',
        opacity: 0.78,
        showPriceInfo: true,
      });
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
          <Stamp className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
          Gắn nhãn giá lên ảnh khi tải
        </p>
        <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
          {enabled
            ? `Bật · Tự gắn góc dưới (@${username ?? 'shop'} · Giá · Độ mới)`
            : 'Tắt · Tải ảnh gốc sạch sẽ'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={handleToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
          enabled ? 'bg-white' : 'bg-white/15'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full transition-transform ${
            enabled ? 'translate-x-6 bg-black' : 'translate-x-1 bg-white'
          }`}
        />
      </button>
    </div>
  );
}
