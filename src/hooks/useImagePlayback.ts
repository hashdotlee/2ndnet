'use client';

import { useCallback, useEffect, useState } from 'react';

interface UseImagePlaybackOptions {
  total: number;
  intervalMs: number;
  active: boolean;
  loop?: boolean;
  onComplete?: () => void;
}

export function useImagePlayback({
  total,
  intervalMs,
  active,
  loop = false,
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
    if (!active || paused || safeTotal <= 1) return;
    const timer = window.setInterval(next, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, paused, safeTotal, intervalMs, next]);

  return {
    index,
    paused,
    setPaused,
    next,
    prev,
    reset,
  };
}
