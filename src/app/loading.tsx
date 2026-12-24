import { AppViewport } from '@/components/ui';

export default function Loading() {
  return (
    <AppViewport className="flex items-center justify-center p-6">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--accent-primary)]" />
    </AppViewport>
  );
}
