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
    'bg-[var(--bg-elevated)] text-white border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] font-medium',
  ghost:
    'bg-transparent text-white hover:bg-white/10 font-medium',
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
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 overflow-hidden text-ellipsis whitespace-nowrap rounded-[var(--radius-md)] px-3.5 text-[clamp(13px,3.6vw,15px)] leading-none transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 ${
        VARIANT_STYLES[variant]
      } ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}
