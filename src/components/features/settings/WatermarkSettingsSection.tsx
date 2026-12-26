'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Stamp } from 'lucide-react';
import {
  useWatermarkSetting,
  type WatermarkBlendMode,
  type WatermarkPosition,
  type WatermarkStyle,
} from '@/hooks/useWatermarkSetting';

interface WatermarkSettingsSectionProps {
  username?: string | null;
}

const STYLE_OPTIONS: Array<{ id: WatermarkStyle; label: string }> = [
  { id: 'subtle-corner', label: 'Góc mờ' },
  { id: 'diagonal-blend', label: 'Ẩn chéo' },
  { id: 'minimal-bar', label: 'Viền đáy' },
  { id: 'off', label: 'Tắt' },
];

const POSITION_OPTIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'top-left', label: 'Trên trái' },
  { id: 'top-right', label: 'Trên phải' },
  { id: 'center', label: 'Giữa' },
  { id: 'bottom-left', label: 'Dưới trái' },
  { id: 'bottom-right', label: 'Dưới phải' },
];

const BLEND_OPTIONS: Array<{ id: WatermarkBlendMode; label: string }> = [
  { id: 'normal', label: 'Trong suốt' },
  { id: 'soft-light', label: 'Ẩn nhẹ' },
  { id: 'overlay', label: 'Hòa nền' },
];

function getPositionClasses(pos: WatermarkPosition): string {
  switch (pos) {
    case 'top-left':
      return 'top-2.5 left-3 text-left';
    case 'top-right':
      return 'top-2.5 right-3 text-right';
    case 'center':
      return 'inset-0 flex flex-col items-center justify-center text-center';
    case 'bottom-left':
      return 'bottom-2.5 left-3 text-left';
    case 'bottom-right':
    default:
      return 'bottom-2.5 right-3 text-right';
  }
}

export function WatermarkSettingsSection({ username }: WatermarkSettingsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const { watermarkConfig, updateWatermarkConfig, resetWatermarkConfig } = useWatermarkSetting();

  const previewShop = watermarkConfig.customText.trim() || (username ? `@${username}` : '2handnet');
  const previewLink = username ? `2handnet.shop/${username}` : '2handnet.shop';
  const previewMeta = [
    watermarkConfig.showPriceInfo ? '1.250.000đ · Độ mới 95%' : '',
    watermarkConfig.showDimensions ? '60×90 cm' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const activeStyleLabel =
    STYLE_OPTIONS.find((s) => s.id === watermarkConfig.style)?.label ?? 'Góc mờ';

  const mixBlendStyle =
    watermarkConfig.blendMode === 'overlay'
      ? 'overlay'
      : watermarkConfig.blendMode === 'soft-light'
        ? 'soft-light'
        : 'normal';

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
            <Stamp className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            Tùy chỉnh Watermark ảnh
          </p>
          <p className="text-[12px] text-[var(--text-secondary)]">
            {watermarkConfig.style === 'off'
              ? 'Đang tắt · Tải ảnh gốc không gắn watermark'
              : `${activeStyleLabel} · Độ mờ ${Math.round(watermarkConfig.opacity * 100)}%`}
          </p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--text-secondary)]">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
          {/* Live miniature preview */}
          <div
            className="relative h-28 w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)]"
            style={{
              background:
                'linear-gradient(135deg, #27272a 0%, #3f3f46 42%, #18181b 75%, #0f172a 100%)',
            }}
          >
            {/* Decorative subject shape so user can see details showing through */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-35">
              <div className="h-16 w-24 rounded-lg border-2 border-dashed border-white/60 bg-white/10" />
            </div>

            {watermarkConfig.style === 'subtle-corner' && (
              <div
                className={`pointer-events-none absolute leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)] ${getPositionClasses(
                  watermarkConfig.position
                )}`}
                style={{
                  opacity: watermarkConfig.opacity,
                  mixBlendMode: mixBlendStyle,
                }}
              >
                <p className="text-[11px] font-bold">{previewShop}</p>
                {previewShop !== previewLink && (
                  <p className="text-[9px] font-medium">{previewLink}</p>
                )}
                {previewMeta && (
                  <p className="text-[9px] font-medium">{previewMeta}</p>
                )}
              </div>
            )}

            {watermarkConfig.style === 'diagonal-blend' && (
              <>
                <div
                  className="pointer-events-none absolute -inset-6 flex flex-col justify-around gap-3 -rotate-[22deg] select-none text-white"
                  style={{
                    opacity: watermarkConfig.opacity,
                    mixBlendMode: mixBlendStyle,
                  }}
                >
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="flex justify-around whitespace-nowrap text-[10px] font-bold tracking-wide"
                    >
                      <span>{previewShop}</span>
                      <span>{previewShop}</span>
                      <span>{previewShop}</span>
                    </div>
                  ))}
                </div>
                {previewMeta && (
                  <span
                    className="pointer-events-none absolute right-2.5 bottom-1.5 text-[9px] font-semibold text-white drop-shadow"
                    style={{ opacity: Math.min(0.85, watermarkConfig.opacity + 0.15) }}
                  >
                    {previewMeta}
                  </span>
                )}
              </>
            )}

            {watermarkConfig.style === 'minimal-bar' && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ opacity: watermarkConfig.opacity }}
              >
                <span className="absolute top-2 left-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-bold text-white">
                  {previewShop}
                </span>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-2.5 pt-4 pb-1.5 leading-tight">
                  <p className="text-[10px] font-bold text-white">Sản phẩm mẫu 2nd</p>
                  {previewMeta && (
                    <p className="text-[9px] font-semibold text-emerald-400">{previewMeta}</p>
                  )}
                  <p className="text-[8px] text-white/90">{previewLink}</p>
                </div>
              </div>
            )}

            {watermarkConfig.style === 'off' && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] text-white/80">
                  Ảnh gốc không có watermark
                </span>
              </div>
            )}
          </div>

          {/* Style selector */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">Kiểu hiển thị</span>
            <div className="grid grid-cols-4 gap-1.5">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateWatermarkConfig({ style: opt.id })}
                  className={`min-h-[36px] rounded-[8px] px-1.5 text-[12px] font-semibold transition-colors ${
                    watermarkConfig.style === opt.id
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {watermarkConfig.style !== 'off' && (
            <>
              {/* Position selector (for subtle-corner) */}
              {watermarkConfig.style === 'subtle-corner' && (
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Vị trí</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {POSITION_OPTIONS.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => updateWatermarkConfig({ position: pos.id })}
                        className={`min-h-[34px] rounded-[8px] px-2 text-[12px] font-medium transition-colors ${
                          watermarkConfig.position === pos.id
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Opacity slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Độ rõ (càng thấp càng trong suốt)
                  </span>
                  <span className="font-semibold text-white">
                    {Math.round(watermarkConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={85}
                  step={5}
                  value={Math.round(watermarkConfig.opacity * 100)}
                  onChange={(e) =>
                    updateWatermarkConfig({ opacity: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-[var(--accent-primary)]"
                />
              </div>

              {/* Blend mode (for subtle-corner & diagonal-blend) */}
              {watermarkConfig.style !== 'minimal-bar' && (
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Chế độ hòa nền
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BLEND_OPTIONS.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => updateWatermarkConfig({ blendMode: mode.id })}
                        className={`min-h-[34px] rounded-[8px] px-2 text-[12px] font-medium transition-colors ${
                          watermarkConfig.blendMode === mode.id
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom text */}
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Chữ watermark tùy chỉnh (để trống = tên shop)
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={watermarkConfig.customText}
                  placeholder={username ? `@${username}` : 'VD: Tên shop hoặc SĐT'}
                  onChange={(e) => updateWatermarkConfig({ customText: e.target.value })}
                  className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white placeholder:text-[var(--text-muted)]"
                />
              </label>

              {/* Show price & condition toggle */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Kèm giá &amp; độ mới trên ảnh
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={watermarkConfig.showPriceInfo}
                  onClick={() =>
                    updateWatermarkConfig({ showPriceInfo: !watermarkConfig.showPriceInfo })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    watermarkConfig.showPriceInfo ? 'bg-[var(--accent-primary)]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                      watermarkConfig.showPriceInfo ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Show dimensions toggle (default OFF) */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Gắn kích thước lên ảnh (nếu có)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={watermarkConfig.showDimensions}
                  onClick={() =>
                    updateWatermarkConfig({ showDimensions: !watermarkConfig.showDimensions })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    watermarkConfig.showDimensions ? 'bg-[var(--accent-primary)]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                      watermarkConfig.showDimensions ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={resetWatermarkConfig}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Khôi phục mặc định
          </button>
        </div>
      )}
    </div>
  );
}
