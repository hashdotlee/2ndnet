import { APP_CONFIG } from '@/config/app.config';

interface AttributeItem {
  label: string;
  value: string | string[];
}

interface AttributeChipsProps {
  items: AttributeItem[];
  maxVisible?: number;
}

export function AttributeChips({
  items,
  maxVisible = APP_CONFIG.limits.maxAttributesOnReelsOverlay,
}: AttributeChipsProps) {
  const validItems = items
    .map((item) => ({
      label: item.label,
      display: Array.isArray(item.value) ? item.value.join(', ') : item.value,
    }))
    .filter((item) => item.display.trim().length > 0)
    .slice(0, maxVisible);

  if (validItems.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {validItems.map((item) => (
        <span
          key={item.label}
          className="inline-flex items-center rounded-[var(--radius-sm)] bg-[var(--bg-overlay)] px-2.5 py-1 text-[var(--text-xs)] text-[var(--text-primary)] backdrop-blur-sm"
        >
          <span className="mr-1 text-[var(--text-secondary)]">{item.label}:</span>
          <span className="font-medium">{item.display}</span>
        </span>
      ))}
    </div>
  );
}
