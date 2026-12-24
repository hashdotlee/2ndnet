import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'surface' | 'ghost';

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_STYLES: Record<Variant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] font-semibold',
  surface:
    'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] font-medium',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium',
};

export function ActionButton({
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
  ...props
}: ActionButtonProps) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-4 text-[var(--text-base)] transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
        VARIANT_STYLES[variant]
      } ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}
