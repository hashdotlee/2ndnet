'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Receipt,
  ScanSearch,
  Send,
  ShieldAlert,
  Slash,
  Sparkles,
} from 'lucide-react';
import { BottomNav } from '@/components/ui';
import { SettingsMenuButton } from '@/components/features/settings/SettingsMenuButton';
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
  requestInput?: 'visual_search' | 'receipt_optional' | 'capture_new' | 'open_settings';
  actionResolved?: boolean;
}

const SLASH_COMMANDS = [
  { cmd: '/suckhoe', desc: 'Kiểm tra sức khỏe kho & thông tin còn thiếu' },
  { cmd: '/dinhgia', desc: 'Đặt giá bán hoặc cân đối từ giá vốn + % lãi' },
  { cmd: '/public', desc: 'Chuyển các món đã có giá sang Public lên gian hàng' },
  { cmd: '/nhapkho', desc: 'Chụp thêm món mới vào lô hiện tại (Private)' },
  { cmd: '/timanh', desc: 'Tìm sản phẩm trong kho bằng hình ảnh' },
  { cmd: '/lo', desc: 'Xem các lô nhập gần nhau & biên lai (tùy chọn)' },
  { cmd: '/thongke', desc: 'Tổng quan tồn kho, giá vốn & biến động tháng' },
  { cmd: '/caidat', desc: 'Mở cài đặt Watermark, Chiến lược & Bảo mật' },
] as const;

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0?: { transcript: string };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<SpeechRecognitionResultItem> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function InventoryChatWorkspace() {
  const searchParams = useSearchParams();
  const addedCode = searchParams.get('added');
  const prefillText = searchParams.get('prefill');

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [input, setInput] = useState(prefillText ?? '');
  const [sending, setSending] = useState(false);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [listening, setListening] = useState(false);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [executingId, setExecutingId] = useState<string | null>(null);

  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const searchImgInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceBaseRef = useRef('');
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
          const history: ChatMessageItem[] =
            json.recentChat && json.recentChat.length > 0
              ? json.recentChat
              : [
                  {
                    id: 'welcome',
                    role: 'assistant',
                    content:
                      'Chào bạn! Nhắn, nói giọng nói hoặc gõ / để điều khiển toàn bộ kho. Mình có thể kiểm tra /suckhoe kho, gom /lo nhập hàng, tìm đồ qua /timanh hoặc đổi cài đặt.',
                  },
                ];

          if (addedCode) {
            history.push({
              id: `lot_prompt_${Date.now()}`,
              role: 'assistant',
              content: `Đã nhập #${addedCode} vào lô hàng hiện tại. Bạn còn sản phẩm nào cần nhập thêm vào lô này không? Nếu xong lô rồi, bạn có thể đính kèm ảnh biên lai (tùy chọn) để lưu làm bằng chứng nhé.`,
              requestInput: 'receipt_optional',
            });
          }

          setMessages(history);
        }
      } catch {
        // ignore initial load error
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [addedCode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  function stopVoiceRecognition() {
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
    voiceBaseRef.current = '';
    setListening(false);
  }

  function toggleVoiceInput() {
    if (listening) {
      stopVoiceRecognition();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `voice_err_${Date.now()}`,
          role: 'assistant',
          content: 'Trình duyệt hiện tại chưa hỗ trợ nhập giọng nói trực tiếp. Bạn có thể dùng mic trên bàn phím điện thoại nhé.',
        },
      ]);
      return;
    }

    voiceBaseRef.current = input.trim();
    const rec = new SpeechRec();
    rec.lang = 'vi-VN';
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      let spoken = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const chunk = event.results[i]?.[0]?.transcript ?? '';
        if (chunk) spoken += chunk;
      }
      const combined = [voiceBaseRef.current, spoken.trim()].filter(Boolean).join(' ');
      setInput(combined);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function sendTextMessage(text: string) {
    if (listening) {
      stopVoiceRecognition();
    }
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setShowSlashMenu(false);
    voiceBaseRef.current = '';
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
        requestInput?: ChatMessageItem['requestInput'];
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
          requestInput: json.requestInput,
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
            ? '🔍 [Đã gửi ảnh] Tìm món này trong kho giúp tôi'
            : '🧾 [Đã đính kèm biên lai lô hàng]',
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
          content: json.reply ?? 'Đã xử lý xong.',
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

  const filteredSlash = input.startsWith('/')
    ? SLASH_COMMANDS.filter((c) => c.cmd.startsWith(input.toLowerCase()))
    : SLASH_COMMANDS;

  return (
    <div className="flex h-[100dvh] flex-col bg-transparent pb-16">
      {/* Minimalist mobile-native header with subtle organic curve accent */}
      <header className="relative shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 pt-3 pb-2.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 text-[clamp(17px,4.5vw,19px)] font-bold tracking-tight text-white">
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
              Trợ lý Kho
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Nhắn, nói hoặc gõ <span className="font-mono text-white/80">/</span> để điều khiển
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void sendTextMessage('/suckhoe')}
              className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-white active:scale-95"
            >
              <span>🩺</span>
              <span>{alerts.length > 0 ? `${alerts.reduce((s, a) => s + a.count, 0)} thiếu` : 'Tốt'}</span>
            </button>
            <SettingsMenuButton isAuthenticated />
          </div>
        </div>
      </header>

      {/* Message stream */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-2.5 text-[clamp(13.5px,3.6vw,14.5px)] leading-relaxed ${
                msg.role === 'user'
                  ? 'rounded-[22px] rounded-br-[6px] bg-[var(--accent-primary)] font-medium text-white'
                  : 'rounded-[22px] rounded-bl-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {msg.content}
            </div>

            {/* Contextual inline input request from Assistant */}
            {msg.requestInput === 'visual_search' && (
              <button
                type="button"
                onClick={() => searchImgInputRef.current?.click()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[14px] border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-3.5 text-[13px] font-semibold text-[var(--accent-primary)] active:scale-95"
              >
                <ScanSearch className="h-4 w-4" />
                Chọn / Chụp ảnh cần tìm
              </button>
            )}

            {msg.requestInput === 'capture_new' && (
              <Link
                href="/capture"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[14px] bg-[var(--accent-primary)] px-3.5 text-[13px] font-semibold text-white active:scale-95"
              >
                <Camera className="h-4 w-4" />
                Mở Camera nhập kho
              </Link>
            )}

            {msg.requestInput === 'receipt_optional' && (
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/capture"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[var(--accent-primary)] px-3 text-[12.5px] font-semibold text-white active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Nhập thêm món vào lô
                </Link>
                <button
                  type="button"
                  onClick={() => receiptInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12.5px] font-medium text-white active:scale-95"
                >
                  <Receipt className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Đính kèm biên lai (tùy chọn)
                </button>
              </div>
            )}

            {/* Matched items cards */}
            {msg.matchedItems && msg.matchedItems.length > 0 && (
              <div className="w-full max-w-[94%] space-y-1.5">
                {msg.matchedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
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
                    className="flex items-center gap-2.5 rounded-[16px] border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] p-2"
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
              <div className="w-full max-w-[92%] space-y-2.5 rounded-[18px] border border-amber-500/40 bg-[var(--bg-elevated)] p-3">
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
                  <p className="rounded-[10px] bg-red-500/15 px-2.5 py-1.5 text-[12px] text-red-300">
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
                        className="min-h-[40px] w-full rounded-[12px] border border-amber-500/40 bg-[var(--bg-surface)] px-3 text-[13px] text-white placeholder:text-[var(--text-muted)]"
                      />
                    )}
                    <button
                      type="button"
                      disabled={executingId === msg.id}
                      onClick={() => void handleConfirmPending(msg.id, msg.pendingAction!)}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-white active:scale-[0.98] disabled:opacity-50"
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

        {sending && (
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
            Đang xử lý...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Hidden file inputs (only triggered contextually by Assistant or slash command) */}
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

      {/* Slash Command Palette */}
      {(showSlashMenu || input.startsWith('/')) && filteredSlash.length > 0 && (
        <div className="mx-3 mb-1.5 overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl">
          {filteredSlash.map((item) => (
            <button
              key={item.cmd}
              type="button"
              onClick={() => void sendTextMessage(item.cmd)}
              className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-3.5 py-2.5 text-left last:border-b-0 hover:bg-white/5 active:bg-white/10"
            >
              <span className="font-mono text-[13px] font-bold text-[var(--accent-primary)]">
                {item.cmd}
              </span>
              <span className="truncate text-[12px] text-[var(--text-secondary)]">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Clean Mobile-Native Composer with Slash + Camera + Voice Mic */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-2.5 backdrop-blur-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTextMessage(input);
          }}
          className="flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setShowSlashMenu((v) => !v)}
            aria-label="Mở danh sách lệnh nhanh"
            className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border transition-colors active:scale-95 ${
              showSlashMenu
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Slash className="h-4 w-4" />
          </button>

          <Link
            href="/capture"
            aria-label="Chụp nhập kho"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-white active:scale-95"
          >
            <Camera className="h-4 w-4 text-[var(--accent-primary)]" />
          </Link>

          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (e.target.value.startsWith('/')) setShowSlashMenu(true);
            }}
            placeholder={listening ? 'Đang nghe giọng nói...' : 'Nhắn hoặc gõ /lệnh...'}
            className="min-h-[42px] min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-[14px] text-white placeholder:text-[var(--text-muted)]"
          />

          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? 'Dừng ghi âm' : 'Nhập bằng giọng nói'}
            className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 ${
              listening
                ? 'animate-pulse bg-red-500 text-white'
                : 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          {input.trim().length > 0 && (
            <button
              type="submit"
              disabled={sending}
              aria-label="Gửi"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white active:scale-95 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>

      <BottomNav isAuthenticated />
    </div>
  );
}
