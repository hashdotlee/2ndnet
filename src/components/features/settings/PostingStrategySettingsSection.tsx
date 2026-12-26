'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, TrendingUp } from 'lucide-react';
import {
  CAPTION_STYLE_META,
  NEGOTIATION_NOTE_META,
  PRICING_SCENARIO_META,
  type CaptionStyle,
  type NegotiationNote,
  type PricingScenario,
} from '@/lib/posting-strategy';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';

const SCENARIO_ORDER: PricingScenario[] = ['clearance', 'quick_pass', 'standard', 'collectible'];
const STYLE_ORDER: CaptionStyle[] = ['concise', 'standard', 'detailed', 'storytelling'];
const NEGOTIATION_ORDER: NegotiationNote[] = [
  'none',
  'fixed',
  'slightly_negotiable',
  'open_offer',
];

export function PostingStrategySettingsSection() {
  const [expanded, setExpanded] = useState(false);
  const { strategyConfig, updateStrategyConfig, resetStrategyConfig } =
    usePostingStrategySetting();

  const activeScenario = PRICING_SCENARIO_META[strategyConfig.pricingScenario];
  const activeStyle = CAPTION_STYLE_META[strategyConfig.captionStyle];

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
            <TrendingUp className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            Chiến lược Giá &amp; Viết bài
          </p>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Giá: {activeScenario.label} · Bài viết: {activeStyle.label}
          </p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--text-secondary)]">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
          {/* Pricing scenario */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                Kịch bản định giá mặc định
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SCENARIO_ORDER.map((id) => {
                const meta = PRICING_SCENARIO_META[id];
                const active = strategyConfig.pricingScenario === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateStrategyConfig({ pricingScenario: id })}
                    className={`min-h-[36px] rounded-[8px] px-2.5 text-[12px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--accent-primary)]">{activeScenario.shortDesc}</p>
          </div>

          {/* Caption style */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Phong cách viết bài (AI &amp; Copy)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {STYLE_ORDER.map((id) => {
                const meta = CAPTION_STYLE_META[id];
                const active = strategyConfig.captionStyle === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateStrategyConfig({ captionStyle: id })}
                    className={`min-h-[36px] rounded-[8px] px-2.5 text-[12px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--accent-primary)]">{activeStyle.shortDesc}</p>
          </div>

          {/* Negotiation note */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Ghi chú thương lượng giá cuối bài
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {NEGOTIATION_ORDER.map((id) => {
                const meta = NEGOTIATION_NOTE_META[id];
                const active = strategyConfig.negotiationNote === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateStrategyConfig({ negotiationNote: id })}
                    className={`min-h-[34px] rounded-[8px] px-2 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom footer note */}
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Câu chốt cố định cuối bài (tùy chọn)
            </span>
            <input
              type="text"
              maxLength={140}
              value={strategyConfig.customFooterNote}
              placeholder="VD: Ship COD toàn quốc, kiểm hàng thoải mái"
              onChange={(e) => updateStrategyConfig({ customFooterNote: e.target.value })}
              className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white placeholder:text-[var(--text-muted)]"
            />
          </label>

          <button
            type="button"
            onClick={resetStrategyConfig}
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
