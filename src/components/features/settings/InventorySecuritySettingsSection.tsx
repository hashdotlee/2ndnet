'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, KeyRound, ShieldAlert } from 'lucide-react';
import { ActionButton } from '@/components/ui';
import type { SecurityGuardrailConfig } from '@/services/inventory-security';

export function InventorySecuritySettingsSection() {
  const [expanded, setExpanded] = useState(false);
  const [config, setConfig] = useState<SecurityGuardrailConfig | null>(null);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!expanded || config) return;
    let cancelled = false;
    void fetch('/api/inventory/security')
      .then((r) => r.json())
      .then((json: { ok?: boolean; security?: SecurityGuardrailConfig }) => {
        if (!cancelled && json.ok && json.security) setConfig(json.security);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [expanded, config]);

  async function handleSave() {
    if (!config || saving) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/inventory/security', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPin: currentPin.trim() || undefined,
          newPin: newPin.trim() || undefined,
          maxBulkItemsPerCommand: config.maxBulkItemsPerCommand,
          allowChatDelete: config.allowChatDelete,
          priceDropPinThresholdPercent: config.priceDropPinThresholdPercent,
          maskCostOnGraph: config.maskCostOnGraph,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        security?: SecurityGuardrailConfig;
        message?: string;
      };
      if (!res.ok || !json.ok || !json.security) {
        throw new Error(json.message ?? 'Không lưu được cài đặt bảo mật.');
      }
      setConfig(json.security);
      setCurrentPin('');
      setNewPin('');
      setSavedMsg('Đã lưu cài đặt bảo mật kho.');
      window.setTimeout(() => setSavedMsg(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            Bảo mật &amp; Giới hạn Lệnh Kho AI
          </p>
          <p className="text-[12px] text-[var(--text-secondary)]">
            {config?.hasPinConfigured
              ? `Đã bật mật khẩu kho · Tối đa ${config.maxBulkItemsPerCommand} món/lệnh`
              : 'Đặt mật khẩu cho lệnh nhạy cảm & giới hạn quyền AI'}
          </p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--text-secondary)]">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && config && (
        <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
          {config.hasPinConfigured && (
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--text-secondary)]">
                Mật khẩu bảo mật hiện tại (khi đổi mật khẩu)
              </span>
              <input
                type="password"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                placeholder="••••••"
                className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="flex items-center gap-1 text-[12px] text-[var(--text-secondary)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              {config.hasPinConfigured ? 'Mật khẩu kho mới (tùy chọn)' : 'Tạo Mật khẩu Bảo mật Kho (≥ 4 ký tự)'}
            </span>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Dùng xác thực khi xóa, mở khóa đồ quý, thanh lý..."
              className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white placeholder:text-[var(--text-muted)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Tối đa món/lệnh</span>
              <input
                type="number"
                min={1}
                max={500}
                value={config.maxBulkItemsPerCommand}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maxBulkItemsPerCommand: Math.max(1, Number(e.target.value) || 20),
                  })
                }
                className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Khóa PIN nếu giảm giá ≥ %</span>
              <input
                type="number"
                min={5}
                max={90}
                value={config.priceDropPinThresholdPercent}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    priceDropPinThresholdPercent: Math.min(
                      90,
                      Math.max(5, Number(e.target.value) || 25)
                    ),
                  })
                }
                className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-white"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--text-secondary)]">
              Cho phép lệnh Xóa sản phẩm qua Chat
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.allowChatDelete}
              onClick={() => setConfig({ ...config, allowChatDelete: !config.allowChatDelete })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                config.allowChatDelete ? 'bg-[var(--status-sold)]' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                  config.allowChatDelete ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--text-secondary)]">
              Ẩn giá vốn (***) trên Đồ thị Tri thức
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.maskCostOnGraph}
              onClick={() => setConfig({ ...config, maskCostOnGraph: !config.maskCostOnGraph })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                config.maskCostOnGraph ? 'bg-[var(--accent-primary)]' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                  config.maskCostOnGraph ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {errorMsg && <p className="text-[12px] text-[var(--status-sold)]">{errorMsg}</p>}
          {savedMsg && <p className="text-[12px] text-[var(--accent-primary)]">{savedMsg}</p>}

          <ActionButton fullWidth disabled={saving} onClick={() => void handleSave()}>
            {savedMsg ? <Check className="h-4 w-4" /> : null}
            {saving ? 'Đang lưu...' : 'Lưu cài đặt bảo mật'}
          </ActionButton>
        </div>
      )}
    </div>
  );
}
