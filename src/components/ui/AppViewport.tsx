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
      className={`min-h-[100dvh] w-full bg-transparent text-[var(--text-primary)] overflow-x-hidden ${
        constrained ? 'mx-auto max-w-[480px] md:max-w-[1040px] lg:max-w-[1280px] xl:max-w-[1400px] md:px-6' : ''
      } ${className}`}
    >
      {children}
    </main>
  );
}
