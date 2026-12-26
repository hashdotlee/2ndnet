'use client';

import { Ruler } from 'lucide-react';
import {
  formatDimensionNumbers,
  formatRelativeComparison,
  getDimensionSourceBadge,
  type ProductDimensions,
} from '@/lib/dimensions';

interface ComparatorSpec {
  label: string;
  sublabel: string;
  wCm: number;
  hCm: number;
}

function pickComparator(wCm: number, hCm: number): ComparatorSpec {
  const maxSide = Math.max(wCm, hCm);
  if (maxSide <= 8) {
    return { label: 'Pin AA', sublabel: '1.5×5 cm', wCm: 1.45, hCm: 5.05 };
  }
  if (maxSide <= 19) {
    return { label: 'Bút bi', sublabel: '14.3 cm', wCm: 1.2, hCm: 14.3 };
  }
  if (maxSide <= 24) {
    return { label: 'Gang tay', sublabel: '~20 cm', wCm: 9.0, hCm: 20.0 };
  }
  if (maxSide <= 95) {
    return { label: 'Giấy A4', sublabel: '21×29.7 cm', wCm: 21.0, hCm: 29.7 };
  }
  return { label: 'Sofa 2m', sublabel: '200×80 cm', wCm: 200.0, hCm: 80.0 };
}

interface VisualScaleCardProps {
  dimensions: ProductDimensions;
  productLabel?: string;
}

export function VisualScaleCard({ dimensions, productLabel = 'Sản phẩm' }: VisualScaleCardProps) {
  const itemW = dimensions.widthCm ?? dimensions.heightCm ?? 20;
  const itemH = dimensions.heightCm ?? dimensions.widthCm ?? 20;
  const comp = pickComparator(itemW, itemH);

  // Fit both shapes side-by-side in a 280x118 SVG viewport
  const svgW = 280;
  const svgH = 118;
  const maxDrawH = 82;
  const gapPx = 24;
  const availW = svgW - gapPx - 32;

  const totalRealW = itemW + comp.wCm;
  const maxRealH = Math.max(itemH, comp.hCm);
  const scale = Math.min(availW / Math.max(1, totalRealW), maxDrawH / Math.max(1, maxRealH));

  const drawCompW = Math.max(6, comp.wCm * scale);
  const drawCompH = Math.max(10, comp.hCm * scale);
  const drawItemW = Math.max(10, itemW * scale);
  const drawItemH = Math.max(10, itemH * scale);

  const groupW = drawCompW + gapPx + drawItemW;
  const startX = (svgW - groupW) / 2;
  const baselineY = 96;

  const compX = startX;
  const compY = baselineY - drawCompH;
  const itemX = startX + drawCompW + gapPx;
  const itemY = baselineY - drawItemH;

  const numText = formatDimensionNumbers(dimensions);
  const relText = formatRelativeComparison(dimensions);
  const badgeText = getDimensionSourceBadge(dimensions);

  return (
    <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
          <Ruler className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          {numText}
        </span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]">
          {badgeText}
        </span>
      </div>

      <div className="flex items-center justify-center rounded-[8px] bg-[var(--bg-surface)] py-1.5">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-28 w-full max-w-[290px]">
          {/* Floor / wall baseline */}
          <line
            x1={16}
            y1={baselineY}
            x2={svgW - 16}
            y2={baselineY}
            stroke="rgba(255,255,255,0.18)"
            strokeDasharray="3 3"
          />

          {/* Reference comparator object */}
          <rect
            x={compX}
            y={compY}
            width={drawCompW}
            height={drawCompH}
            rx={3}
            fill="rgba(255,255,255,0.08)"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth={1.5}
            strokeDasharray="3 2"
          />
          <text
            x={compX + drawCompW / 2}
            y={baselineY + 14}
            textAnchor="middle"
            fill="rgba(255,255,255,0.7)"
            fontSize="10"
            fontWeight="600"
          >
            {comp.label} ({comp.sublabel})
          </text>

          {/* Product box at true relative scale */}
          <rect
            x={itemX}
            y={itemY}
            width={drawItemW}
            height={drawItemH}
            rx={4}
            fill="rgba(16, 185, 129, 0.18)"
            stroke="#10B981"
            strokeWidth={2}
          />
          <text
            x={itemX + drawItemW / 2}
            y={baselineY + 14}
            textAnchor="middle"
            fill="#10B981"
            fontSize="10"
            fontWeight="700"
          >
            {productLabel.slice(0, 16)} ({formatDimensionNumbers(dimensions, true)})
          </text>
        </svg>
      </div>

      {relText && (
        <p className="text-center text-[12px] text-[var(--text-secondary)]">{relText}</p>
      )}
    </div>
  );
}
