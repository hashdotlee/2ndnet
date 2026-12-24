'use client';

import { useCallback, useEffect, useState } from 'react';

interface UseImagePlaybackOptions {
  total: number;
  intervalMs: number;
  active: boolean;
  loop?: boolean;
  autoCompleteSingle?: boolean;
  onComplete?: () => void;
}

export function useImagePlayback({
  total,
  intervalMs,
  active,
  loop = false,
  autoCompleteSingle = false,
  onComplete,
}: UseImagePlaybackOptions) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeTotal = Math.max(total, 1);

  const next = useCallback(() => {
    setIndex((prev) => {
      if (prev + 1 < safeTotal) return prev + 1;
      if (loop) return 0;
      onComplete?.();
      return prev;
    });
  }, [safeTotal, loop, onComplete]);

  const prev = useCallback(() => {
    setIndex((current) => (current > 0 ? current - 1 : 0));
  }, []);

  const reset = useCallback(() => setIndex(0), []);

  useEffect(() => {
    if (!active) {
      setIndex(0);
    }
  }, [active]);

  useEffect(() => {
    if (!active || paused) return;
    if (safeTotal <= 1 && !autoCompleteSingle) return;

    const timer = window.setTimeout(() => {
      if (index + 1 < safeTotal) {
        setIndex((prevIdx) => prevIdx + 1);
      } else if (loop) {
        setIndex(0);
      } else {
        onComplete?.();
      }
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [active, paused, index, safeTotal, intervalMs, loop, autoCompleteSingle, onComplete]);

  return {
    index,
    paused,
    setPaused,
    next,
    prev,
    reset,
  };
}
