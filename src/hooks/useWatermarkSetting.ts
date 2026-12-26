'use client';

import { useEffect, useState } from 'react';

export type WatermarkStyle = 'subtle-corner' | 'diagonal-blend' | 'minimal-bar' | 'off';
export type WatermarkPosition =
  | 'top-left'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-right';
export type WatermarkBlendMode = 'normal' | 'soft-light' | 'overlay';

export interface WatermarkConfig {
  style: WatermarkStyle;
  position: WatermarkPosition;
  opacity: number; // 0.15 - 0.85
  blendMode: WatermarkBlendMode;
  showPriceInfo: boolean;
  showDimensions: boolean;
  customText: string;
}

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  style: 'subtle-corner',
  position: 'bottom-right',
  opacity: 0.35,
  blendMode: 'soft-light',
  showPriceInfo: true,
  showDimensions: false,
  customText: '',
};

const STORAGE_KEY = '2handnet-watermark-settings';
const CHANGE_EVENT = '2handnet-watermark-settings-changed';

function parseStoredConfig(raw: string | null): WatermarkConfig {
  if (!raw) return DEFAULT_WATERMARK_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Partial<WatermarkConfig>;
    return {
      style:
        parsed.style === 'subtle-corner' ||
        parsed.style === 'diagonal-blend' ||
        parsed.style === 'minimal-bar' ||
        parsed.style === 'off'
          ? parsed.style
          : DEFAULT_WATERMARK_CONFIG.style,
      position:
        parsed.position === 'top-left' ||
        parsed.position === 'top-right' ||
        parsed.position === 'center' ||
        parsed.position === 'bottom-left' ||
        parsed.position === 'bottom-right'
          ? parsed.position
          : DEFAULT_WATERMARK_CONFIG.position,
      opacity:
        typeof parsed.opacity === 'number' && !Number.isNaN(parsed.opacity)
          ? Math.min(0.85, Math.max(0.15, parsed.opacity))
          : DEFAULT_WATERMARK_CONFIG.opacity,
      blendMode:
        parsed.blendMode === 'normal' ||
        parsed.blendMode === 'soft-light' ||
        parsed.blendMode === 'overlay'
          ? parsed.blendMode
          : DEFAULT_WATERMARK_CONFIG.blendMode,
      showPriceInfo:
        typeof parsed.showPriceInfo === 'boolean'
          ? parsed.showPriceInfo
          : DEFAULT_WATERMARK_CONFIG.showPriceInfo,
      showDimensions:
        typeof parsed.showDimensions === 'boolean'
          ? parsed.showDimensions
          : DEFAULT_WATERMARK_CONFIG.showDimensions,
      customText:
        typeof parsed.customText === 'string'
          ? parsed.customText.slice(0, 48)
          : DEFAULT_WATERMARK_CONFIG.customText,
    };
  } catch {
    return DEFAULT_WATERMARK_CONFIG;
  }
}

export function useWatermarkSetting() {
  const [config, setConfig] = useState<WatermarkConfig>(DEFAULT_WATERMARK_CONFIG);

  useEffect(() => {
    try {
      setConfig(parseStoredConfig(localStorage.getItem(STORAGE_KEY)));
    } catch {
      // ignore storage errors
    }

    function handleSync() {
      try {
        setConfig(parseStoredConfig(localStorage.getItem(STORAGE_KEY)));
      } catch {
        // ignore storage errors
      }
    }

    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  function updateConfig(patch: Partial<WatermarkConfig>) {
    setConfig((prev) => {
      const next: WatermarkConfig = {
        ...prev,
        ...patch,
        opacity:
          patch.opacity !== undefined
            ? Math.min(0.85, Math.max(0.15, patch.opacity))
            : prev.opacity,
        customText:
          patch.customText !== undefined ? patch.customText.slice(0, 48) : prev.customText,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(CHANGE_EVENT));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function resetConfig() {
    updateConfig(DEFAULT_WATERMARK_CONFIG);
  }

  return { watermarkConfig: config, updateWatermarkConfig: updateConfig, resetWatermarkConfig: resetConfig };
}
