'use client';

import { useState } from 'react';
import { Check, Download, Loader2, Sparkles } from 'lucide-react';
import { ActionButton, BottomDrawer } from '@/components/ui';
import {
  CATALOG_TEMPLATES,
  downloadPromoCatalogImages,
  type CatalogProductItem,
  type CatalogTemplateId,
} from '@/lib/promo-catalog';

interface PromoCatalogModalProps {
  open: boolean;
  onClose: () => void;
  shopName: string;
  shopUrl: string;
  items: CatalogProductItem[];
  contactNote?: string;
}

export function PromoCatalogModal({
  open,
  onClose,
  shopName,
  shopUrl,
  items,
  contactNote,
}: PromoCatalogModalProps) {
  const [template, setTemplate] = useState<CatalogTemplateId>('supermarket-red');
  const [headline, setHeadline] = useState('');
  const [generating, setGenerating] = useState(false);
  const [donePages, setDonePages] = useState<number | null>(null);

  const pageCount = Math.max(1, Math.ceil(items.length / 9));

  async function handleDownload() {
    if (items.length === 0) return;
    setGenerating(true);
    setDonePages(null);
    try {
      const pages = await downloadPromoCatalogImages(items, {
        shopName,
        shopUrl,
        template,
        headline: headline.trim() || undefined,
        contactNote,
      });
      setDonePages(pages);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <BottomDrawer open={open} onClose={onClose} title="Tải ảnh Catalog quảng cáo">
      <div className="space-y-4">
        <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
          Tự động tạo tờ rơi quảng cáo sắc nét (PNG 1080×1440) gồm{' '}
          <strong className="text-white">{items.length} sản phẩm</strong> ({pageCount} trang), tự
          động nổi bật tem giảm giá nếu đang chạy khuyến mãi.
        </p>

        <div className="space-y-2">
          <span className="block text-[12px] font-semibold text-[var(--text-secondary)]">
            Chọn mẫu thiết kế (Template)
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {CATALOG_TEMPLATES.map((tpl) => {
              const selected = template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplate(tpl.id)}
                  className={`flex flex-col overflow-hidden rounded-[14px] border text-left transition-all ${
                    selected
                      ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div
                    className="relative flex h-16 w-full items-end justify-between p-2.5"
                    style={{ background: tpl.previewBg }}
                  >
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-black"
                      style={{ backgroundColor: tpl.accent, color: '#111' }}
                    >
                      SALE
                    </span>
                    {selected && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-black">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[12.5px] font-bold text-white">{tpl.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                      {tpl.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
            Tiêu đề khuyến mãi (tùy chọn)
          </span>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Để trống sẽ tự tạo theo chương trình giảm giá..."
            className="min-h-[42px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-white placeholder:text-[var(--text-muted)]"
          />
        </label>

        {donePages !== null && (
          <p className="flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)]/15 px-3 py-2 text-[12px] font-medium text-[var(--accent-primary)]">
            <Sparkles className="h-4 w-4 shrink-0" />
            Đã tải xuống {donePages} ảnh Catalog PNG sắc nét!
          </p>
        )}

        <ActionButton
          fullWidth
          disabled={generating || items.length === 0}
          onClick={() => void handleDownload()}
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang xuất ảnh Catalog...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Tải ảnh Catalog PNG ({pageCount} trang)
            </>
          )}
        </ActionButton>
      </div>
    </BottomDrawer>
  );
}
