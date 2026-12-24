'use client';

import type { AttributeDefinition } from '@/schemas/category.schema';

type AttributeMap = Record<string, string | number | string[]>;

interface DynamicAttributeFieldsProps {
  definitions: AttributeDefinition[];
  values: AttributeMap;
  onChange: (next: AttributeMap) => void;
}

export function DynamicAttributeFields({
  definitions,
  values,
  onChange,
}: DynamicAttributeFieldsProps) {
  if (definitions.length === 0) return null;

  const sorted = [...definitions].sort((a, b) => a.priority - b.priority);

  function updateField(key: string, val: string | number | string[]) {
    onChange({ ...values, [key]: val });
  }

  return (
    <div className="space-y-3">
      {sorted.map((def) => {
        const raw = values[def.key];
        const stringVal = Array.isArray(raw) ? raw.join(', ') : String(raw ?? '');

        return (
          <label key={def.key} className="block space-y-1">
            <span className="text-[var(--text-sm)] font-medium text-[var(--text-secondary)]">
              {def.label}
            </span>

            {def.type === 'select' && def.options && def.options.length > 0 ? (
              <select
                value={stringVal}
                onChange={(e) => updateField(def.key, e.target.value)}
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
              >
                <option value="">Chọn {def.label.toLowerCase()}</option>
                {def.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={def.type === 'number' ? 'number' : 'text'}
                value={stringVal}
                placeholder={def.type === 'tags' ? 'Cách nhau bằng dấu phẩy' : ''}
                onChange={(e) => {
                  const v = e.target.value;
                  if (def.type === 'tags') {
                    updateField(
                      def.key,
                      v.split(',').map((s) => s.trim()).filter(Boolean)
                    );
                  } else if (def.type === 'number') {
                    updateField(def.key, v === '' ? '' : Number(v));
                  } else {
                    updateField(def.key, v);
                  }
                }}
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
