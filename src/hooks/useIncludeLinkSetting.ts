'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = '2handnet-include-link-on-copy';

export function useIncludeLinkSetting() {
  const [includeLink, setIncludeLink] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'true' || saved === 'false') {
        setIncludeLink(saved === 'true');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleIncludeLink(next?: boolean) {
    setIncludeLink((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(value));
      } catch {
        // ignore storage errors
      }
      return value;
    });
  }

  return { includeLinkOnCopy: includeLink, toggleIncludeLink };
}
