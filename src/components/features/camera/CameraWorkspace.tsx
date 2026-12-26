'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { PLANS, type PlanId } from '@/config/plans.config';
import { ActionButton, InfoTrigger } from '@/components/ui';
import { useWebSearchSetting } from '@/hooks/useWebSearchSetting';
import { usePostingStrategySetting } from '@/hooks/usePostingStrategySetting';
import { resolvePriceForScenario, type PricingScenario } from '@/lib/posting-strategy';
import { CAPTURE_PROVINCE_KEY, detectCurrentProvince, getSavedProvince } from '@/lib/location';
import { createThumbnailWebP } from '@/lib/image-compressor';
import { GROUP_ITEMS_KEY, GROUP_POST_KEY, parseGroupItems } from '@/lib/group-items';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';
import type { AttributeDefinition } from '@/schemas/category.schema';
import type { ProductAnalysisResult } from '@/schemas/product.schema';
import { LocketCamera } from './LocketCamera';
import { AnalysisReviewPanel, type LocalDraft } from './AnalysisReviewPanel';

interface CameraWorkspaceProps {
  userId: string | null;
  isAdmin?: boolean;
  planId?: PlanId;
  username: string | null;
  supabaseConfigured: boolean;
}

function toDraft(
  analysis: ProductAnalysisResult,
  prev?: LocalDraft | null,
  scenario: PricingScenario = 'standard'
): LocalDraft {
  const minP = analysis.suggested_price_min || prev?.suggested_price_min || null;
  const maxP = analysis.suggested_price_max || prev?.suggested_price_max || null;
  const scenarioPrice = resolvePriceForScenario(minP, maxP, scenario);

  return {
    category_slug: analysis.category_slug || prev?.category_slug || null,
    title: analysis.title || prev?.title || '',
    brand: analysis.brand || prev?.brand || '',
    condition_percent: analysis.condition_percent ?? prev?.condition_percent ?? 90,
    condition_notes: analysis.condition_notes || prev?.condition_notes || '',
    listed_price: scenarioPrice ?? prev?.listed_price ?? null,
    quantity: prev?.quantity ?? 1,
    suggested_price_min: minP,
    suggested_price_max: maxP,
    ai_caption: analysis.ai_caption || prev?.ai_caption || '',
    attributes: { ...(prev?.attributes ?? {}), ...analysis.attributes },
    missing_shots:
      analysis.missing_shots.length > 0
        ? analysis.missing_shots
        : (prev?.missing_shots ?? []),
  };
}

const EMPTY_MANUAL_DRAFT: LocalDraft = {
  category_slug: null,
  title: '',
  brand: '',
  condition_percent: 90,
  condition_notes: '',
  listed_price: null,
  quantity: 1,
  suggested_price_min: null,
  suggested_price_max: null,
  ai_caption: '',
  attributes: {},
  missing_shots: [],
};

export function CameraWorkspace({
  userId,
  isAdmin = false,
  planId = 'free',
  supabaseConfigured,
}: CameraWorkspaceProps) {
  const canWebSearch = PLANS[planId].webSearchAi;
  const canPriceChart = PLANS[planId].priceChart;
  const router = useRouter();
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [topPercent, setTopPercent] = useState(26);
  const { webSearchEnabled } = useWebSearchSetting();
  const { strategyConfig } = usePostingStrategySetting();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<'idle' | 'analyzing' | 'ready' | 'failed'>('idle');
  const [draft, setDraft] = useState<LocalDraft | null>(null);
  const [definitions, setDefinitions] = useState<AttributeDefinition[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [captureMode, setCaptureMode] = useState<'single' | 'group'>('single');
  const [captureProvince, setCaptureProvince] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = getSavedProvince();
    if (cached) setCaptureProvince(cached);
    void detectCurrentProvince().then((prov) => {
      if (!cancelled && prov) setCaptureProvince(prov);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function startResize(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleResizeMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.buttons !== 1 || !splitRef.current) return;
    const rect = splitRef.current.getBoundingClientRect();
    const raw = ((e.clientY - rect.top) / rect.height) * 100;
    setTopPercent(Math.min(78, Math.max(18, Math.round(raw))));
  }

  async function runAnalyze(files: File[]) {
    setPendingFiles(files);
    setStatus('analyzing');
    setErrorMessage(null);
    setTopPercent(48);

    const fd = new FormData();
    fd.append('webSearch', String(canWebSearch && webSearchEnabled));
    fd.append('mode', captureMode);
    fd.append('pricingScenario', strategyConfig.pricingScenario);
    fd.append('captionStyle', strategyConfig.captionStyle);
    files.forEach((f) => fd.append('images', f));

    try {
      const res = await fetch('/api/ai/analyze', { method: 'POST', body: fd });
      const raw = await res.text();
      const json = raw
        ? (JSON.parse(raw) as {
            ok?: boolean;
            analysis?: ProductAnalysisResult;
            definitions?: AttributeDefinition[];
            message?: string;
          })
        : null;

      if (!res.ok || !json?.ok || !json.analysis) {
        throw new Error(json?.message ?? `Lỗi phân tích (HTTP ${res.status}).`);
      }

      const nextDraft = toDraft(json.analysis, null, strategyConfig.pricingScenario);
      if (captureMode === 'group') {
        const items = parseGroupItems(nextDraft.attributes);
        if (items.length > 0) {
          nextDraft.quantity = items.length;
        }
      }
      setDraft(nextDraft);
      setDefinitions(json.definitions ?? []);
      setStatus('ready');
      setTopPercent(60);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Lỗi kết nối.');
      setStatus('failed');
    }
  }

  async function handleParseNaturalText(text: string) {
    setErrorMessage(null);
    const res = await fetch('/api/ai/parse-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        pricingScenario: strategyConfig.pricingScenario,
        captionStyle: strategyConfig.captionStyle,
        existing: draft
          ? {
              category_slug: draft.category_slug,
              title: draft.title,
              brand: draft.brand,
              condition_percent: draft.condition_percent,
              listed_price: draft.listed_price,
              ai_caption: draft.ai_caption,
              attributes: draft.attributes,
            }
          : null,
      }),
    });
    const raw = await res.text();
    const json = raw
      ? (JSON.parse(raw) as {
          ok?: boolean;
          analysis?: ProductAnalysisResult;
          definitions?: AttributeDefinition[];
          message?: string;
        })
      : null;

    if (!res.ok || !json?.ok || !json.analysis) {
      setErrorMessage(json?.message ?? 'Không thể tách thông số từ văn bản.');
      return;
    }

    setDraft((prev) => toDraft(json.analysis!, prev, strategyConfig.pricingScenario));
    if (json.definitions && json.definitions.length > 0) {
      setDefinitions(json.definitions);
    }
    setStatus('ready');
    setTopPercent(62);
  }

  async function handlePublish(targetStatus: 'in_vault' | 'listed' = 'listed') {
    if (!draft || pendingFiles.length === 0 || publishing) return;
    setPublishing(true);
    setErrorMessage(null);

    try {
      const resolvedProvince = captureProvince ?? (await detectCurrentProvince());
      const payloadDraft = {
        ...draft,
        inventory_status: draft.is_precious ? 'in_vault' : targetStatus,
        attributes: resolvedProvince
          ? {
              ...draft.attributes,
              [CAPTURE_PROVINCE_KEY]:
                draft.attributes[CAPTURE_PROVINCE_KEY] ?? resolvedProvince,
            }
          : draft.attributes,
      };

      const fd = new FormData();
      fd.append('payload', JSON.stringify(payloadDraft));
      pendingFiles.forEach((f) => fd.append('images', f));
      if (pendingFiles[0]) {
        try {
          const thumb = await createThumbnailWebP(pendingFiles[0]);
          fd.append('thumbnail', thumb);
        } catch {
          // Non-blocking: fallback to main image if thumbnail fails
        }
      }

      const res = await fetch('/api/products/publish', { method: 'POST', body: fd });
      const raw = await res.text();
      const json = raw
        ? (JSON.parse(raw) as { ok?: boolean; shortCode?: string; message?: string })
        : null;

      if (!res.ok || !json?.ok) {
        throw new Error(json?.message ?? `Đăng bài thất bại (HTTP ${res.status}).`);
      }

      router.push(json.shortCode ? `/chat?added=${encodeURIComponent(json.shortCode)}` : '/chat');
      router.refresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Lỗi khi đăng bài.');
    } finally {
      setPublishing(false);
    }
  }

  function handleDiscard() {
    setPendingFiles([]);
    setDraft(null);
    setDefinitions([]);
    setErrorMessage(null);
    setStatus('idle');
    setTopPercent(24);
  }

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Quay lại trang chính"
            className="flex h-[var(--touch-target)] w-[var(--touch-target)] items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </Link>
          <span className="text-[var(--text-lg)] font-bold tracking-tight">{APP_CONFIG.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full bg-[var(--bg-elevated)] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setCaptureMode('single')}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                captureMode === 'single'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              1 món
            </button>
            <button
              type="button"
              onClick={() => setCaptureMode('group')}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                captureMode === 'group'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              Nhóm
            </button>
          </div>
          <SettingsMenuButton
            isAuthenticated={Boolean(userId)}
            isAdmin={isAdmin}
            planId={planId}
          />
          <InfoTrigger
            title="Cơ chế tiết kiệm tài nguyên"
            content={
              <ul className="space-y-2 text-[var(--text-sm)]">
                <li>Ảnh và thông tin chỉ được lưu vào hệ thống khi bạn bấm Đăng bài.</li>
                <li>Nếu phân tích lỗi hoặc bấm Hủy bỏ, 0 byte dữ liệu rác được tạo ra.</li>
                <li>Supabase: {supabaseConfigured ? 'Đã kết nối' : 'Chưa điền .env.local'}</li>
              </ul>
            }
          />
        </div>
      </header>

      <div ref={splitRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div style={{ height: `${topPercent}%` }} className="min-h-[84px] overflow-hidden">
          <AnalysisReviewPanel
            status={status}
            draft={draft}
            definitions={definitions}
            errorMessage={errorMessage}
            publishing={publishing}
            canUsePriceChart={canPriceChart}
            onDraftChange={setDraft}
            onRetry={() => void runAnalyze(pendingFiles)}
            onManualMode={() => {
              setDraft(
                captureMode === 'group'
                  ? {
                      ...EMPTY_MANUAL_DRAFT,
                      category_slug: 'nhom-san-pham',
                      title: 'Thanh lý nhóm đồ 2nd',
                      attributes: {
                        [GROUP_POST_KEY]: 'true',
                        [GROUP_ITEMS_KEY]: '[]',
                      },
                    }
                  : EMPTY_MANUAL_DRAFT
              );
              setDefinitions([]);
              setErrorMessage(null);
              setStatus('ready');
              setTopPercent(62);
            }}
            onParseNaturalText={handleParseNaturalText}
            onPublish={(targetStatus) => void handlePublish(targetStatus)}
            onDiscard={handleDiscard}
          />
        </div>

        <button
          type="button"
          onPointerDown={startResize}
          onPointerMove={handleResizeMove}
          onClick={() => setTopPercent((p) => (p > 55 ? 24 : 62))}
          aria-label="Kéo hoặc chạm để đổi kích thước khung kết quả và camera"
          className="group flex h-3.5 w-full shrink-0 cursor-row-resize touch-none items-center justify-center"
        >
          <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-hover:bg-white/45 group-active:bg-[var(--accent-primary)]" />
        </button>

        <div className="min-h-0 flex-1 overflow-hidden">
          <LocketCamera
            onAnalyze={(files) => void runAnalyze(files)}
            analyzing={status === 'analyzing'}
            disabled={!userId}
          />
        </div>
      </div>

      {!userId && (
        <Link href="/login" className="w-full shrink-0">
          <ActionButton variant="surface" fullWidth>
            <LogIn className="h-5 w-5" />
            Đăng nhập để phân tích &amp; đăng bài
          </ActionButton>
        </Link>
      )}
    </div>
  );
}
