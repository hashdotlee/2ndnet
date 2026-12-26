'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  PenLine,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ActionButton, StatusPill } from '@/components/ui';
import { DynamicAttributeFields } from '@/components/features/inventory/DynamicAttributeFields';
import { DimensionEditorFields } from '@/components/features/inventory/DimensionEditorFields';
import { GROUP_ITEMS_KEY, isGroupPost, parseGroupItems, serializeGroupItems } from '@/lib/group-items';
import {
  PRICING_SCENARIO_META,
  resolvePriceForScenario,
  roundVndPrice,
  type PricingScenario,
} from '@/lib/posting-strategy';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import { GroupItemsEditor } from './GroupItemsEditor';
import { PriceTrendMiniChart } from './PriceTrendMiniChart';
import type { AttributeDefinition, RecommendedShot } from '@/schemas/category.schema';

export interface LocalDraft {
  category_slug: string | null;
  title: string;
  brand: string;
  condition_percent: number | null;
  condition_notes: string;
  listed_price: number | null;
  cost_price?: number | null;
  zone_code?: string | null;
  is_precious?: boolean;
  quantity: number;
  suggested_price_min: number | null;
  suggested_price_max: number | null;
  ai_caption: string;
  attributes: Record<string, string | number | string[]>;
  missing_shots: RecommendedShot[];
}

interface AnalysisReviewPanelProps {
  status: 'idle' | 'analyzing' | 'ready' | 'failed';
  draft: LocalDraft | null;
  definitions: AttributeDefinition[];
  errorMessage: string | null;
  publishing: boolean;
  canUsePriceChart?: boolean;
  onDraftChange: (next: LocalDraft) => void;
  onRetry: () => void;
  onManualMode: () => void;
  onParseNaturalText: (text: string) => Promise<void>;
  onPublish: (targetStatus?: 'in_vault' | 'listed') => void;
  onDiscard: () => void;
}

export function AnalysisReviewPanel({
  status,
  draft,
  definitions,
  errorMessage,
  publishing,
  canUsePriceChart = true,
  onDraftChange,
  onRetry,
  onManualMode,
  onParseNaturalText,
  onPublish,
  onDiscard,
}: AnalysisReviewPanelProps) {
  const [naturalText, setNaturalText] = useState('');
  const [parsingText, setParsingText] = useState(false);
  const { strategyConfig, updateStrategyConfig } = usePostingStrategySetting();

  async function handleParse() {
    if (naturalText.trim().length < 4 || parsingText) return;
    setParsingText(true);
    try {
      await onParseNaturalText(naturalText.trim());
    } finally {
      setParsingText(false);
    }
  }

  if (status === 'idle') {
    return (
      <div className="flex h-full items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-center text-[var(--text-sm)] text-[var(--text-secondary)]">
        Chụp hoặc chọn ảnh bên dưới, bấm Phân tích để xem kết quả trước khi đăng.
      </div>
    );
  }

  if (status === 'analyzing') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
        <StatusPill status="processing" />
        <p className="text-[var(--text-xs)] text-[var(--text-secondary)]">
          Đang phân tích ảnh... Chưa lưu vào kho cho tới khi bạn bấm Đăng bài.
        </p>
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <div className="flex h-full flex-col justify-between gap-2.5 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--status-sold)]/40 bg-[var(--bg-surface)] p-3">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[var(--status-sold)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="text-[var(--text-sm)] font-semibold">Phân tích ảnh thất bại</span>
          </div>
          <p className="rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] p-2 font-mono text-[var(--text-xs)] text-[var(--text-secondary)] break-words">
            {errorMessage || 'Không nhận được phản hồi hợp lệ từ Gemini.'}
          </p>

          <div className="space-y-1.5 pt-1">
            <textarea
              rows={2}
              value={naturalText}
              onChange={(e) => setNaturalText(e.target.value)}
              placeholder="Hoặc nhập tự nhiên: VD Máy ảnh Sony A6400 mới 95%, kèm kit 16-50, giá 15tr5..."
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[var(--text-sm)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <div className="flex gap-2">
              <ActionButton
                variant="surface"
                fullWidth
                disabled={naturalText.trim().length < 4 || parsingText}
                onClick={() => void handleParse()}
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
                {parsingText ? 'Đang tách...' : 'Tự tạo thông số'}
              </ActionButton>
              <ActionButton variant="surface" onClick={onManualMode}>
                <PenLine className="h-4 w-4" />
                Nhập tay
              </ActionButton>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <ActionButton fullWidth onClick={onRetry}>
              <RotateCcw className="h-4 w-4" />
              Thử lại
            </ActionButton>
            <ActionButton variant="surface" fullWidth onClick={onDiscard}>
              <Trash2 className="h-4 w-4 text-[var(--status-sold)]" />
              Hủy bỏ
            </ActionButton>
          </div>
          <a
            href={`mailto:hashdotlee@gmail.com?subject=${encodeURIComponent(
              '[2handnet] Báo lỗi phân tích AI'
            )}&body=${encodeURIComponent(
              `Thời gian: ${new Date().toLocaleString('vi-VN')}\nChi tiết lỗi:\n${
                errorMessage || 'Không rõ lỗi'
              }`
            )}`}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-sm)] font-medium text-white hover:bg-white/10"
          >
            <LifeBuoy className="h-4 w-4" />
            Gửi hỗ trợ
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[var(--text-sm)] font-semibold text-[var(--accent-primary)]">
          <CheckCircle2 className="h-4 w-4" />
          Kiểm tra trước khi đăng
        </span>
        <StatusPill status="available" />
      </div>

      {draft && (
        <>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={naturalText}
              onChange={(e) => setNaturalText(e.target.value)}
              placeholder="Nhập mô tả tự nhiên để tự điền lại..."
              className="min-h-[40px] flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-sm)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="button"
              disabled={naturalText.trim().length < 4 || parsingText}
              onClick={() => void handleParse()}
              aria-label="Tách thông số từ văn bản"
              className="inline-flex h-[40px] shrink-0 items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] px-2.5 text-[var(--text-xs)] font-semibold text-[var(--accent-primary)] border border-[var(--border-subtle)] disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {parsingText ? '...' : 'Parse'}
            </button>
          </div>

          <label className="block space-y-1">
            <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Tên sản phẩm</span>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => onDraftChange({ ...draft, title: e.target.value })}
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
            />
          </label>

          <div className="space-y-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">
                  Giá bán (VNĐ) · Kịch bản định giá
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-[8px] bg-[var(--bg-elevated)] p-1">
                {(['clearance', 'quick_pass', 'standard', 'collectible'] as PricingScenario[]).map(
                  (scen) => {
                    const active = strategyConfig.pricingScenario === scen;
                    return (
                      <button
                        key={scen}
                        type="button"
                        onClick={() => {
                          const prevMult =
                            PRICING_SCENARIO_META[strategyConfig.pricingScenario].marketMultiplier;
                          const nextMult = PRICING_SCENARIO_META[scen].marketMultiplier;
                          updateStrategyConfig({ pricingScenario: scen });

                          const fromRange = resolvePriceForScenario(
                            draft.suggested_price_min,
                            draft.suggested_price_max,
                            scen
                          );
                          if (fromRange !== null) {
                            onDraftChange({ ...draft, listed_price: fromRange });
                          } else if (draft.listed_price && draft.listed_price > 0) {
                            const baseline = draft.listed_price / prevMult;
                            onDraftChange({
                              ...draft,
                              listed_price: roundVndPrice(baseline * nextMult),
                            });
                          }
                        }}
                        className={`min-h-[30px] rounded-[6px] px-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-white'
                        }`}
                      >
                        {PRICING_SCENARIO_META[scen].label}
                      </button>
                    );
                  }
                )}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="number"
                  placeholder={
                    draft.suggested_price_min
                      ? `Tham khảo: ${draft.suggested_price_min.toLocaleString('vi-VN')}đ`
                      : 'Để trống định giá sau'
                  }
                  value={draft.listed_price ?? ''}
                  onChange={(e) =>
                    onDraftChange({
                      ...draft,
                      listed_price: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="min-h-[44px] min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <PriceTrendMiniChart
                  title={draft.title}
                  brand={draft.brand}
                  conditionPercent={draft.condition_percent}
                  currentPrice={draft.listed_price}
                  canUsePriceChart={canUsePriceChart}
                  pricingScenario={strategyConfig.pricingScenario}
                  onApplySuggestedPrice={(price) =>
                    onDraftChange({ ...draft, listed_price: price })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Độ mới (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.condition_percent ?? ''}
                  onChange={(e) =>
                    onDraftChange({
                      ...draft,
                      condition_percent: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Số lượng</span>
                <input
                  type="number"
                  min={1}
                  value={draft.quantity}
                  onChange={(e) =>
                    onDraftChange({
                      ...draft,
                      quantity: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-base)] text-[var(--text-primary)]"
                />
              </label>
            </div>
          </div>

          {isGroupPost(draft.attributes) ? (
            <GroupItemsEditor
              items={parseGroupItems(draft.attributes)}
              onChange={(nextItems) => {
                const priced = nextItems
                  .map((i) => i.listed_price)
                  .filter((p): p is number => typeof p === 'number' && p > 0);
                onDraftChange({
                  ...draft,
                  quantity: Math.max(1, nextItems.length),
                  listed_price:
                    draft.listed_price ?? (priced.length > 0 ? Math.min(...priced) : null),
                  attributes: {
                    ...draft.attributes,
                    [GROUP_ITEMS_KEY]: serializeGroupItems(nextItems),
                  },
                });
              }}
            />
          ) : (
            <>
              <DimensionEditorFields
                attributes={draft.attributes}
                onChange={(attributes) => onDraftChange({ ...draft, attributes })}
              />
              <DynamicAttributeFields
                definitions={definitions}
                values={draft.attributes}
                onChange={(attributes) => onDraftChange({ ...draft, attributes })}
              />
            </>
          )}

          <label className="block space-y-1">
            <span className="text-[var(--text-xs)] text-[var(--text-secondary)]">Mô tả bán hàng</span>
            <textarea
              rows={2}
              value={draft.ai_caption}
              onChange={(e) => onDraftChange({ ...draft, ai_caption: e.target.value })}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[var(--text-sm)] text-[var(--text-primary)]"
            />
          </label>

          {errorMessage && (
            <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--status-sold)]/40 bg-[var(--bg-elevated)] p-2.5">
              <p className="font-mono text-[var(--text-xs)] text-[var(--status-sold)] break-words">
                {errorMessage}
              </p>
              <a
                href={`mailto:hashdotlee@gmail.com?subject=${encodeURIComponent(
                  '[2handnet] Báo lỗi parse mô tả sản phẩm'
                )}&body=${encodeURIComponent(
                  `Thời gian: ${new Date().toLocaleString('vi-VN')}\nChi tiết lỗi:\n${errorMessage}`
                )}`}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[var(--text-xs)] font-medium text-white hover:bg-white/10"
              >
                <LifeBuoy className="h-4 w-4" />
                Gửi hỗ trợ
              </a>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
            <label className="block space-y-0.5">
              <span className="text-[11px] text-[var(--text-secondary)]">Khu vực kho</span>
              <input
                type="text"
                maxLength={12}
                placeholder="VD: A, B..."
                value={draft.zone_code ?? ''}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    zone_code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  })
                }
                className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] font-semibold text-white placeholder:text-[var(--text-muted)]"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[11px] text-[var(--text-secondary)]">Giá vốn (VNĐ)</span>
              <input
                type="number"
                min={0}
                placeholder="Riêng tư"
                value={draft.cost_price ?? ''}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    cost_price: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-white placeholder:text-[var(--text-muted)]"
              />
            </label>
            <div className="flex flex-col justify-between space-y-0.5">
              <span className="text-[11px] text-[var(--text-secondary)]">Đồ quý giữ lại</span>
              <button
                type="button"
                onClick={() =>
                  onDraftChange({ ...draft, is_precious: !draft.is_precious })
                }
                className={`min-h-[36px] w-full rounded-[6px] px-2 text-[12px] font-semibold transition-colors ${
                  draft.is_precious
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {draft.is_precious ? '🔒 Giữ lại' : 'Bình thường'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[auto_1fr_auto] gap-2 pt-1">
            <ActionButton variant="surface" onClick={onDiscard} disabled={publishing} aria-label="Hủy bỏ">
              <Trash2 className="h-4 w-4 text-[var(--status-sold)]" />
            </ActionButton>
            <ActionButton
              fullWidth
              onClick={() => onPublish('in_vault')}
              disabled={publishing || draft.title.trim().length === 0}
            >
              {publishing ? 'Đang nhập...' : 'Nhập kho (Private)'}
            </ActionButton>
            <ActionButton
              variant="surface"
              onClick={() => onPublish('listed')}
              disabled={
                publishing ||
                draft.title.trim().length === 0 ||
                Boolean(draft.is_precious) ||
                !draft.listed_price
              }
            >
              Public ngay
            </ActionButton>
          </div>
        </>
      )}
    </div>
  );
}
