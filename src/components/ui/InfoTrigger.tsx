'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { Info } from 'lucide-react';
import { BottomDrawer } from './BottomDrawer';

interface InfoTriggerProps {
  title: string;
  content: ReactNode;
  ariaLabel?: string;
}

export function InfoTrigger({ title, content, ariaLabel }: InfoTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel ?? title}
        className="inline-flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        <Info className="h-[18px] w-[18px]" />
      </button>

      <BottomDrawer open={open} onClose={() => setOpen(false)} title={title}>
        {content}
      </BottomDrawer>
    </>
  );
}
