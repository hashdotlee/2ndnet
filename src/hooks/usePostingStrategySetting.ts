'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_POSTING_STRATEGY,
  type CaptionStyle,
  type NegotiationNote,
  type PostingStrategyConfig,
  type PricingScenario,
} from '@/lib/posting-strategy';

const STORAGE_KEY = '2handnet-posting-strategy';
const CHANGE_EVENT = '2handnet-posting-strategy-changed';

function isPricingScenario(v: unknown): v is PricingScenario {
  return v === 'clearance' || v === 'quick_pass' || v === 'standard' || v === 'collectible';
}

function isCaptionStyle(v: unknown): v is CaptionStyle {
  return v === 'concise' || v === 'standard' || v === 'detailed' || v === 'storytelling';
}

function isNegotiationNote(v: unknown): v is NegotiationNote {
  return v === 'none' || v === 'fixed' || v === 'slightly_negotiable' || v === 'open_offer';
}

function parseStoredStrategy(raw: string | null): PostingStrategyConfig {
  if (!raw) return DEFAULT_POSTING_STRATEGY;
  try {
    const parsed = JSON.parse(raw) as Partial<PostingStrategyConfig>;
    return {
      pricingScenario: isPricingScenario(parsed.pricingScenario)
        ? parsed.pricingScenario
        : DEFAULT_POSTING_STRATEGY.pricingScenario,
      captionStyle: isCaptionStyle(parsed.captionStyle)
        ? parsed.captionStyle
        : DEFAULT_POSTING_STRATEGY.captionStyle,
      negotiationNote: isNegotiationNote(parsed.negotiationNote)
        ? parsed.negotiationNote
        : DEFAULT_POSTING_STRATEGY.negotiationNote,
      customFooterNote:
        typeof parsed.customFooterNote === 'string'
          ? parsed.customFooterNote.slice(0, 140)
          : DEFAULT_POSTING_STRATEGY.customFooterNote,
    };
  } catch {
    return DEFAULT_POSTING_STRATEGY;
  }
}

export function usePostingStrategySetting() {
  const [strategyConfig, setStrategyConfig] = useState<PostingStrategyConfig>(
    DEFAULT_POSTING_STRATEGY
  );

  useEffect(() => {
    function handleSync() {
      try {
        setStrategyConfig(parseStoredStrategy(localStorage.getItem(STORAGE_KEY)));
      } catch {
        // ignore storage errors
      }
    }

    handleSync();
    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  function updateStrategyConfig(patch: Partial<PostingStrategyConfig>) {
    setStrategyConfig((prev) => {
      const next: PostingStrategyConfig = {
        ...prev,
        ...patch,
        customFooterNote:
          patch.customFooterNote !== undefined
            ? patch.customFooterNote.slice(0, 140)
            : prev.customFooterNote,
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

  function resetStrategyConfig() {
    updateStrategyConfig(DEFAULT_POSTING_STRATEGY);
  }

  return {
    strategyConfig,
    updateStrategyConfig,
    resetStrategyConfig,
  };
}
