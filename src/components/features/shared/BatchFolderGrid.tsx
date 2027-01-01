'use client';

import { ArrowLeft, Folder, FolderOpen } from 'lucide-react';
import { formatVnd } from '@/lib/links';
import type { MonthBatchGroup, ProductBatch } from '@/lib/product-batches';

interface BatchFolderGridProps {
  monthGroups: MonthBatchGroup[];
  onSelectBatch: (batchId: string) => void;
}

export function BatchFolderGrid({ monthGroups, onSelectBatch }: BatchFolderGridProps) {
  if (monthGroups.length === 0) {
    return (
      <div className="flex min-h-[40dvh] items-center justify-center text-[14px] text-[var(--text-secondary)]">
        Chưa có lô hàng nào phù hợp
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {monthGroups.map((group) => (
        <div key={group.monthKey} className="space-y-2.5">
          <div className="flex items-baseline justify-between px-0.5">
            <h2 className="text-[13px] font-bold tracking-tight text-white">
              {group.monthLabel}
            </h2>
            <span className="text-[12px] text-[var(--text-secondary)]">
              {group.batches.length} lô ·{' '}
              <strong className="font-semibold text-emerald-400">
                {group.totalValueVnd > 0 ? formatVnd(group.totalValueVnd) : 'Chưa định giá'}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 md:gap-3.5">
            {group.batches.map((batch) => (
              <button
                key={batch.id}
                type="button"
                onClick={() => onSelectBatch(batch.id)}
                className="group flex flex-col overflow-hidden rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left transition-all hover:border-white/25 active:scale-[0.98]"
              >
                {/* Folder preview collage */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-elevated)]">
                  {batch.previewUrls.length > 0 ? (
                    <div
                      className={`grid h-full w-full gap-0.5 ${
                        batch.previewUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                      }`}
                    >
                      {batch.previewUrls.slice(0, 4).map((url, idx) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={`${batch.id}-img-${idx}`}
                          src={url}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                      <Folder className="h-8 w-8" />
                    </div>
                  )}

                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                    <Folder className="h-3 w-3 text-amber-300" />
                    <span>{batch.count} món</span>
                  </span>
                </div>

                {/* Folder name: time + total value */}
                <div className="space-y-0.5 p-2.5">
                  <p className="truncate text-[13px] font-bold text-white">
                    Lô {batch.label}
                  </p>
                  <p className="truncate text-[12px] font-semibold text-emerald-400">
                    {batch.totalValueVnd > 0 ? formatVnd(batch.totalValueVnd) : 'Chưa định giá'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

interface ActiveBatchBannerProps {
  batch: ProductBatch;
  onBack: () => void;
}

export function ActiveBatchBanner({ batch, onBack }: ActiveBatchBannerProps) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Các lô</span>
      </button>

      <div className="flex min-w-0 items-center gap-2 text-right">
        <FolderOpen className="hidden h-4 w-4 shrink-0 text-amber-300 sm:block" />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold text-white">
            Lô {batch.label} · {batch.count} món
          </p>
          <p className="truncate text-[11px] font-semibold text-emerald-400">
            Tổng tiền hàng: {batch.totalValueVnd > 0 ? formatVnd(batch.totalValueVnd) : 'Chưa định giá'}
          </p>
        </div>
      </div>
    </div>
  );
}
