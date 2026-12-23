import type { ReactNode } from 'react';

interface AppViewportProps {
  children: ReactNode;
  constrained?: boolean;
  className?: string;
}

export function AppViewport({
  children,
  constrained = true,
  className = '',
}: AppViewportProps) {
  return (
    <main
      className={`min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-hidden ${
        constrained ? 'mx-auto max-w-[480px]' : ''
      } ${className}`}
    >
      {children}
    </main>
  );
}
