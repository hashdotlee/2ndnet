'use client';

import { formatVnd } from '@/lib/links';
import type { DailyRevenuePoint } from '@/services/finance';

interface DailyRevenueChartProps {
  series: DailyRevenuePoint[];
  nextDayForecastVnd: number;
}

interface Coord {
  x: number;
  y: number;
  point: DailyRevenuePoint;
}

function buildSmoothCurve(coords: Coord[]): string {
  if (coords.length === 0) return '';
  let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[Math.max(0, i - 1)]!;
    const p1 = coords[i]!;
    const p2 = coords[i + 1]!;
    const p3 = coords[Math.min(coords.length - 1, i + 2)]!;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function DailyRevenueChart({
  series,
  nextDayForecastVnd,
}: DailyRevenueChartProps) {
  const width = 340;
  const height = 104;
  const padX = 12;
  const padY = 12;

  const maxVal = Math.max(1, ...series.map((p) => p.revenueVnd));
  const coords: Coord[] = series.map((point, idx) => ({
    point,
    x: padX + (idx / Math.max(1, series.length - 1)) * (width - padX * 2),
    y: height - padY - (point.revenueVnd / maxVal) * (height - padY * 2),
  }));

  const actualCoords = coords.filter((c) => !c.point.isForecast);
  const lastActual = actualCoords[actualCoords.length - 1];
  const forecastCoord = coords.find((c) => c.point.isForecast);

  const actualPath = buildSmoothCurve(actualCoords);
  const areaPath =
    actualCoords.length > 0
      ? `${actualPath} L ${lastActual!.x.toFixed(1)} ${height} L ${actualCoords[0]!.x.toFixed(1)} ${height} Z`
      : '';

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--text-sm)] font-semibold text-[var(--text-primary)]">
          Doanh thu 7 ngày qua
        </span>
        <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
          Dự đoán ngày mai:{' '}
          <strong className="text-[var(--status-reserved)]">
            {formatVnd(nextDayForecastVnd)}
          </strong>
        </span>
      </div>

      <div className="h-28 w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="dailyRevGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
          </defs>

          {areaPath && <path d={areaPath} fill="url(#dailyRevGrad)" />}
          {actualPath && (
            <path
              d={actualPath}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {lastActual && forecastCoord && (
            <line
              x1={lastActual.x}
              y1={lastActual.y}
              x2={forecastCoord.x}
              y2={forecastCoord.y}
              stroke="var(--status-reserved)"
              strokeWidth="2"
              strokeDasharray="4 4"
            />
          )}

          {actualCoords.map((c) => (
            <circle
              key={c.point.dateKey}
              cx={c.x}
              cy={c.y}
              r="3"
              fill="var(--accent-primary)"
            />
          ))}

          {forecastCoord && (
            <circle
              cx={forecastCoord.x}
              cy={forecastCoord.y}
              r="4.2"
              fill="#ffffff"
              stroke="var(--status-reserved)"
              strokeWidth="2.2"
            />
          )}
        </svg>
      </div>

      <div className="grid grid-cols-8 gap-0.5 text-center">
        {series.map((pt) => (
          <span
            key={pt.dateKey}
            className={`truncate text-[11px] font-medium ${
              pt.isForecast ? 'text-[var(--status-reserved)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {pt.isForecast ? 'Mai' : pt.label}
          </span>
        ))}
      </div>
    </div>
  );
}
