'use client';

import { useState } from 'react';
import { Eye, EyeOff, Ruler } from 'lucide-react';
import {
  applyDimensionsToAttributes,
  getDimensionSourceBadge,
  getProductDimensions,
  type DimensionSource,
} from '@/lib/dimensions';
import { VisualScaleCard } from '@/components/ui/VisualScaleCard';

interface DimensionEditorFieldsProps {
  attributes: Record<string, string | number | string[]>;
  onChange: (nextAttributes: Record<string, string | number | string[]>) => void;
}

export function DimensionEditorFields({ attributes, onChange }: DimensionEditorFieldsProps) {
  const [showPreview, setShowPreview] = useState(false);
  const current = getProductDimensions(attributes);

  function updateField(field: 'widthCm' | 'heightCm' | 'depthCm', rawVal: string) {
    const parsed = rawVal.trim() === '' ? null : Number(rawVal);
    const num = parsed !== null && !Number.isNaN(parsed) && parsed > 0 ? parsed : null;

    const nextDims = {
      widthCm: field === 'widthCm' ? num : (current?.widthCm ?? null),
      heightCm: field === 'heightCm' ? num : (current?.heightCm ?? null),
      depthCm: field === 'depthCm' ? num : (current?.depthCm ?? null),
      source: 'seller_manual' as DimensionSource,
      refLabel: undefined,
    };
    onChange(applyDimensionsToAttributes(attributes, nextDims));
  }

  return (
    <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
          <Ruler className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          Kích thước (cm)
          {current && (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
              {getDimensionSourceBadge(current)}
            </span>
          )}
        </span>
        {current && (current.widthCm || current.heightCm) && (
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-white"
          >
            {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPreview ? 'Ẩn tỉ lệ' : 'Xem tỉ lệ'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <label className="block space-y-0.5">
          <span className="text-[11px] text-[var(--text-secondary)]">Ngang (cm)</span>
          <input
            type="number"
            min={0}
            step="0.5"
            placeholder="VD: 50"
            value={current?.widthCm ?? ''}
            onChange={(e) => updateField('widthCm', e.target.value)}
            className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-white placeholder:text-[var(--text-muted)]"
          />
        </label>
        <label className="block space-y-0.5">
          <span className="text-[11px] text-[var(--text-secondary)]">Cao (cm)</span>
          <input
            type="number"
            min={0}
            step="0.5"
            placeholder="VD: 70"
            value={current?.heightCm ?? ''}
            onChange={(e) => updateField('heightCm', e.target.value)}
            className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-white placeholder:text-[var(--text-muted)]"
          />
        </label>
        <label className="block space-y-0.5">
          <span className="text-[11px] text-[var(--text-secondary)]">Sâu/Dày (cm)</span>
          <input
            type="number"
            min={0}
            step="0.5"
            placeholder="Tùy chọn"
            value={current?.depthCm ?? ''}
            onChange={(e) => updateField('depthCm', e.target.value)}
            className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-white placeholder:text-[var(--text-muted)]"
          />
        </label>
      </div>

      {!current && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Mẹo: Chụp kèm tờ A4, thẻ cứng, bút bi, viên pin hoặc gang tay để AI tự đo chuẩn.
        </p>
      )}

      {showPreview && current && <VisualScaleCard dimensions={current} />}
    </div>
  );
}
