'use client';

import { useEffect, useState } from 'react';
import { APP_CONFIG } from '@/config/app.config';

const STORAGE_KEY = '2ndnet-web-search-ai';

export function useWebSearchSetting() {
  const [enabled, setEnabled] = useState<boolean>(APP_CONFIG.ai.defaultEnableWebSearch);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'true' || saved === 'false') {
        setEnabled(saved === 'true');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggle(next?: boolean) {
    setEnabled((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(value));
      } catch {
        // ignore storage errors
      }
      return value;
    });
  }

  return { webSearchEnabled: enabled, toggleWebSearch: toggle };
}
