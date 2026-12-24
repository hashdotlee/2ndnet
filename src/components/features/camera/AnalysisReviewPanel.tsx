'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { ActionButton, StatusPill } from '@/components/ui';
import { DynamicAttributeFields } from '@/components/features/inventory/DynamicAttributeFields';
import type { AttributeDefinition } from '@/schemas/category.schema';

interface DraftProduct {
  id: string;
  queue_status: 'queued' | 'processing' | 'ready' | 'failed';
  title: string | null;
  condition_percent: number | null;
  condition_notes: string | null;
  listed_price: number | null;
  ai_caption: string | null;
  attributes: Record<string, string | number | string[]>;
}

interface AnalysisReviewPanelProps {
  productId: string | null;
  onPublished: (productId: string, title: string) => void;
  onDiscarded: () => void;
}

export function AnalysisReviewPanel({
  productId,
  onPublished,
  onDiscarded,
}: AnalysisReviewPanelProps) {
  const [draft, setDraft] = useState<DraftProduct | null>(null);
  const [definitions, setDefinitions] = useState<AttributeDefinition[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!productId) {
      setDraft(null);
      setDefinitions([]);
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    async function fetchStatus() {
      const res = await fetch(`/api/products/${productId}`);
      if (!res.ok || cancelled) return;
      const json = (await res.json()) as {
        ok: boolean;
        product?: DraftProduct;
        schema?: { attribute_definitions?: AttributeDefinition[] } | null;
      };
      if (cancelled || !json.ok || !json.product) return;

      setDraft(json.product);
      setDefinitions(json.schema?.attribute_definitions ?? []);

      if (json.product.queue_status === 'queued' || json.product.queue_status === 'processing') {
        timer = window.setTimeout(() => void fetchStatus(), 2000);
      }
    }

    void fetchStatus();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [productId]);

  async function handleRetry() {
    if (!productId || busy) return;
    setBusy(true);
    try {
      await fetch(`/api/products/${productId}/retry`, { method: 'POST' });
      setDraft((prev) => (prev ? { ...prev, queue_status: 'queued', condition_notes: null } : prev));
    } finally {
      setBusy(false);
    }
  }

  async function handleDiscard() {
    if (!productId || busy) return;
    setBusy(true);
    try {
      await fetch(`/api/products/${productId}`, { method: 'DELETE' });
      onDiscarded();
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${draft.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title ?? undefined,
          listed_price: draft.listed_price,
          condition_percent: draft.condition_percent ?? undefined,
          condition_notes: draft.condition_notes ?? undefined,
          ai_caption: draft.ai_caption ?? undefined,
          attributes: draft.attributes,
        }),
      });
      if (res.ok) {
        onPublished(draft.id, draft.title ?? 'Sản phẩm mới');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!productId) {
    return (
      <div className="flex h-full items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-center text-[var(--text-sm)] text-[var(--text-secondary)]">
        Chụp hoặc chọn ảnh bên dưới, kết quả phân tích AI sẽ hiển thị tại đây.
      </div>
    );
  }

  const status = draft?.queue_status ?? 'queued';

  if (status === 'queued' || status === 'processing') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
        <StatusPill status={status} />
        <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">
          AI đang phân tích ảnh, nhận diện thuộc tính &amp; định giá...
        </p>
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--status-sold)]/40 bg-[var(--bg-surface)] p-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[var(--status-sold)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="text-[var(--text-sm)] font-semibold">Phân tích AI thất bại</span>
          </div>
          <p className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[var(--text-xs)] text-[var(--text-secondary)] break-words">
            {draft?.condition_notes || 'Không nhận được phản hồi hợp lệ từ Gemini API.'}
          </p>
        </div>

        <div className="flex gap-2">
          <ActionButton fullWidth onClick={() => void handleRetry()} disabled={busy}>
            <RotateCcw className="h-4 w-4" />
            Thử lại
          </ActionButton>
          <ActionButton variant="surface" onClick={() => void handleDiscard()} disabled={busy}>
            <Trash2 className="h-4 w-4 text-[var(--status-sold)]" />
            Hủy bỏ
          </ActionButton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[var(--text-sm)] font-semibold text-[var(--accent-primary)]">
          <CheckCircle2 className="h-4 w-4" />
          Kết quả phân tích AI
        </span>
        <StatusPill status="available" />
      </div>

      {draft && (
        <>
          <label className="block space-y-1">
            <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Tên sản phẩm</span>
            <input
              type="text"
              value={draft.title ?? ''}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Giá bán (VNĐ)</span>
              <input
                type="number"
                value={draft.listed_price ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, listed_price: e.target.value ? Number(e.target.value) : null })
                }
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Độ mới (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={draft.condition_percent ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    condition_percent: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
              />
            </label>
          </div>

          <DynamicAttributeFields
            definitions={definitions}
            values={draft.attributes ?? {}}
            onChange={(attributes) => setDraft({ ...draft, attributes })}
          />

          <label className="block space-y-1">
            <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Mô tả bán hàng</span>
            <textarea
              rows={2}
              value={draft.ai_caption ?? ''}
              onChange={(e) => setDraft({ ...draft, ai_caption: e.target.value })}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[var(--text-sm)] text-[var(--text-primary)]"
            />
          </label>

          <div className="flex gap-2 pt-1">
            <ActionButton variant="surface" onClick={() => void handleDiscard()} disabled={busy}>
              <Trash2 className="h-4 w-4 text-[var(--status-sold)]" />
              Hủy bỏ
            </ActionButton>
            <ActionButton fullWidth onClick={() => void handlePublish()} disabled={busy}>
              {busy ? 'Đang đăng...' : 'Đăng bài'}
            </ActionButton>
          </div>
        </>
      )}
    </div>
  );
}
