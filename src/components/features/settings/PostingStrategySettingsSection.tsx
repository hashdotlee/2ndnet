'use client';

import { Sparkles } from 'lucide-react';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import type { CaptionStyle } from '@/lib/posting-strategy';

const TONE_PRESETS: Array<{ id: CaptionStyle; label: string }> = [
  { id: 'concise', label: 'Pass nhanh' },
  { id: 'standard', label: 'Lịch sự' },
  { id: 'storytelling', label: 'Kể chuyện' },
];

/**
 * Streamlined 3-chip AI Caption Tone selector.
 */
export function PostingStrategySettingsSection() {
  const { strategyConfig, updateStrategyConfig } = usePostingStrategySetting();

  return (
    <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
      <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
        <Sparkles className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        Giọng văn AI mặc định
      </p>
      <div className="grid grid-cols-3 gap-1.5">
        {TONE_PRESETS.map((preset) => {
          const active = strategyConfig.captionStyle === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateStrategyConfig({ captionStyle: preset.id })}
              className={`min-h-[38px] rounded-[10px] px-2 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-white text-black'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
