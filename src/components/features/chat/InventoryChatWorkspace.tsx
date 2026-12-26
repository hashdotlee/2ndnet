'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  Receipt,
  ScanSearch,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { BottomNav } from '@/components/ui';
import { formatVnd } from '@/lib/links';
import type {
  InventoryItemRecord,
  PendingCommandEnvelope,
  ProactiveAlert,
} from '@/lib/inventory-types';
import type { VisualSearchMatch } from '@/services/embeddings';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  matchedItems?: InventoryItemRecord[];
  visualMatches?: VisualSearchMatch[];
  pendingAction?: PendingCommandEnvelope;
  actionResolved?: boolean;
}

const SUGGESTED_STARTERS = [
  'Khai báo kho gồm Khu A (Tranh), Khu B (Đồ gốm), Khu C (Đồ cá nhân)',
  'Có bao nhiêu món chưa có giá vốn?',
  'Tổng giá trị kho hiện tại là bao nhiêu?',
];

export function InventoryChatWorkspace() {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [executingId, setExecutingId] = useState<string | null>(null);

  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const searchImgInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const res = await fetch('/api/inventory/overview');
        const json = (await res.json()) as {
          ok?: boolean;
          alerts?: ProactiveAlert[];
          recentChat?: Array<{ id: string; role: 'user' | 'assistant'; content: string }>;
        };
        if (!cancelled && json.ok) {
          setAlerts(json.alerts ?? []);
          if (json.recentChat && json.recentChat.length > 0) {
            setMessages(json.recentChat);
          } else {
            setMessages([
              {
                id: 'welcome',
                role: 'assistant',
                content:
                  'Chào bạn! Mình là Trợ lý Điều hành Kho. Bạn có thể hỏi tồn kho, khai báo Khu vực A/B/C/D, chụp biên lai để chia giá vốn, tìm đồ bằng ảnh hoặc ra lệnh đưa hàng lên kệ bán ngay tại đây.',
              },
            ]);
          }
        }
      } catch {
        // ignore initial load failure
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function sendTextMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/inventory/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        executedSummary?: string;
        matchedItems?: InventoryItemRecord[];
        pendingAction?: PendingCommandEnvelope;
        alerts?: ProactiveAlert[];
        message?: string;
      };

      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không xử lý được yêu cầu.');
      }

      if (json.alerts) setAlerts(json.alerts);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: json.executedSummary
            ? `${json.reply ?? ''}\n\n✅ ${json.executedSummary}`
            : (json.reply ?? 'Đã kiểm tra xong.'),
          matchedItems: json.matchedItems,
          pendingAction: json.pendingAction,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Có lỗi kết nối.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleImageAction(file: File, intent: 'receipt' | 'visual_search') {
    if (sending) return;
    setSending(true);

    setMessages((prev) => [
      ...prev,
      {
        id: `u_img_${Date.now()}`,
        role: 'user',
        content:
          intent === 'visual_search'
            ? '🔍 [Gửi ảnh] Tìm sản phẩm này trong kho giúp tôi'
            : '🧾 [Gửi ảnh biên lai] Đọc biên lai và gợi ý phân bổ giá vốn',
      },
    ]);

    try {
      const fd = new FormData();
      fd.append('intent', intent);
      fd.append('image', file);

      const res = await fetch('/api/inventory/chat', { method: 'POST', body: fd });
      const json = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        visualMatches?: VisualSearchMatch[];
        matchedItems?: InventoryItemRecord[];
        pendingAction?: PendingCommandEnvelope;
        message?: string;
      };

      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Không phân tích được ảnh.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_img_${Date.now()}`,
          role: 'assistant',
          content: json.reply ?? 'Đã xong.',
          visualMatches: json.visualMatches,
          matchedItems: json.matchedItems,
          pendingAction: json.pendingAction,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_img_${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Lỗi xử lý ảnh.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmPending(msgId: string, pending: PendingCommandEnvelope) {
    if (executingId) return;
    setExecutingId(msgId);
    try {
      const res = await fetch('/api/inventory/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          executeCommand: pending.command,
          securityPin: pinInputs[msgId] ?? '',
        }),
      });
      const json = (await res.json()) as { ok?: boolean; reply?: string; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message ?? 'Xác thực lệnh thất bại.');
      }

      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionResolved: true } : m)),
        {
          id: `exec_${Date.now()}`,
          role: 'assistant',
          content: json.reply ?? '✅ Đã thực thi lệnh thành công.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: `⚠️ ${err instanceof Error ? err.message : 'Lỗi xác thực.'}`,
        },
      ]);
    } finally {
      setExecutingId(null);
    }
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-[var(--bg-canvas)] pb-16">
      {/* Minimalist curved mobile-native header */}
      <header className="relative shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 pt-3 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 text-[clamp(16px,4.5vw,18px)] font-bold tracking-tight text-white">
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
              Trợ lý Kho AI
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Điều khiển kho, giá vốn &amp; tìm hàng bằng lời nói
            </p>
          </div>
          <Link
            href="/graph"
            className="inline-flex min-h-[36px] shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-white active:scale-95"
          >
            Đồ thị Kho
          </Link>
        </div>

        {/* Proactive hygiene reminder chips */}
        {alerts.length > 0 && (
          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {alerts.map((al) => (
              <button
                key={al.id}
                type="button"
                onClick={() => void sendTextMessage(al.prompt)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 active:scale-95"
              >
                <span>⚠️</span>
                {al.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Chat message stream */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-2.5 text-[clamp(13px,3.6vw,14px)] leading-relaxed ${
                msg.role === 'user'
                  ? 'rounded-[20px] rounded-br-[6px] bg-[var(--accent-primary)] font-medium text-white'
                  : 'rounded-[20px] rounded-bl-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {msg.content}
            </div>

            {/* Matched items cards */}
            {msg.matchedItems && msg.matchedItems.length > 0 && (
              <div className="w-full max-w-[94%] space-y-1.5">
                {msg.matchedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
                  >
                    {item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="h-11 w-11 shrink-0 rounded-[10px] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-white/5 text-[11px] font-bold text-[var(--text-muted)]">
                        {item.short_code}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)]">
                          #{item.short_code}
                        </span>
                        {item.zone_code && (
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Khu {item.zone_code}
                          </span>
                        )}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          · {item.inbound_at.slice(5, 10)}
                        </span>
                      </div>
                      <p className="truncate text-[13px] font-semibold text-white">{item.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Bán: {formatVnd(item.listed_price)} · Vốn:{' '}
                        {item.cost_price !== null ? formatVnd(item.cost_price) : 'Chưa có'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Visual search matches */}
            {msg.visualMatches && msg.visualMatches.length > 0 && (
              <div className="w-full max-w-[94%] space-y-1.5">
                {msg.visualMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2.5 rounded-[14px] border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] p-2"
                  >
                    {m.image_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={m.image_url}
                        alt={m.title ?? ''}
                        className="h-12 w-12 shrink-0 rounded-[10px] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-bold text-[var(--accent-primary)]">
                          #{m.short_code ?? 'KHO'} {m.zone_code ? `· Khu ${m.zone_code}` : ''}
                        </span>
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          Khớp {m.confidence}%
                        </span>
                      </div>
                      <p className="truncate text-[13px] font-semibold text-white">{m.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">{m.match_reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pending Command Guardrail / Security Password Gate Card */}
            {msg.pendingAction && !msg.actionResolved && (
              <div className="w-full max-w-[92%] space-y-2.5 rounded-[16px] border border-amber-500/40 bg-[var(--bg-elevated)] p-3">
                <div className="flex items-start gap-2">
                  {msg.pendingAction.level === 'pin_required' ? (
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-white">
                      {msg.pendingAction.command.summary}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      {msg.pendingAction.reason}
                    </p>
                  </div>
                </div>

                {msg.pendingAction.level === 'blocked' ? (
                  <p className="rounded-[8px] bg-red-500/15 px-2.5 py-1.5 text-[12px] text-red-300">
                    Lệnh bị chặn theo cài đặt bảo mật hiện tại.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {msg.pendingAction.level === 'pin_required' && (
                      <input
                        type="password"
                        value={pinInputs[msg.id] ?? ''}
                        onChange={(e) =>
                          setPinInputs((prev) => ({ ...prev, [msg.id]: e.target.value }))
                        }
                        placeholder="Nhập Mật khẩu Bảo mật Kho..."
                        className="min-h-[40px] w-full rounded-[10px] border border-amber-500/40 bg-[var(--bg-surface)] px-3 text-[13px] text-white placeholder:text-[var(--text-muted)]"
                      />
                    )}
                    <button
                      type="button"
                      disabled={executingId === msg.id}
                      onClick={() => void handleConfirmPending(msg.id, msg.pendingAction!)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-white active:scale-[0.98] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {executingId === msg.id
                        ? 'Đang thực thi...'
                        : msg.pendingAction.level === 'pin_required'
                          ? 'Xác thực & Thực thi'
                          : 'Xác nhận thực hiện'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {messages.length <= 1 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SUGGESTED_STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void sendTextMessage(s)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-[12px] text-[var(--text-secondary)] hover:text-white active:scale-95"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {sending && (
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
            Đang xử lý...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Hidden file inputs for Receipt OCR & Visual Search */}
      <input
        ref={receiptInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImageAction(f, 'receipt');
          e.target.value = '';
        }}
      />
      <input
        ref={searchImgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImageAction(f, 'visual_search');
          e.target.value = '';
        }}
      />

      {/* Quick Action Bar + Mobile-native Input Composer */}
      <div className="shrink-0 space-y-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 pt-2 pb-2.5 backdrop-blur-md">
        <div className="flex gap-1.5 overflow-x-auto">
          <Link
            href="/capture"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-primary)]/15 px-3 text-[12px] font-semibold text-[var(--accent-primary)] active:scale-95"
          >
            <Camera className="h-3.5 w-3.5" />
            Nhập kho
          </Link>
          <button
            type="button"
            disabled={sending}
            onClick={() => receiptInputRef.current?.click()}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-white active:scale-95"
          >
            <Receipt className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Biên lai
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => searchImgInputRef.current?.click()}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-white active:scale-95"
          >
            <ScanSearch className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Tìm bằng ảnh
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTextMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi kho hoặc ra lệnh (VD: chuyển #A-001 sang Khu B)..."
            className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[14px] text-white placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            disabled={sending || input.trim().length === 0}
            aria-label="Gửi"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white active:scale-95 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      <BottomNav isAuthenticated />
    </div>
  );
}
