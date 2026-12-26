'use client';

import { AlertTriangle, Layers, Plus, Trash2 } from 'lucide-react';
import type { GroupItem } from '@/lib/group-items';

interface GroupItemsEditorProps {
  items: GroupItem[];
  onChange: (next: GroupItem[]) => void;
}

export function GroupItemsEditor({ items, onChange }: GroupItemsEditorProps) {
  const unclearItems = items.filter((item) => item.needs_closeup);

  function updateItem(id: string, patch: Partial<GroupItem>) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function removeItem(id: string) {
    onChange(items.filter((item) => item.id !== id));
  }

  function addItem() {
    const nextIdx = items.length + 1;
    onChange([
      ...items,
      {
        id: `item_${Date.now()}_${nextIdx}`,
        name: `Món #${nextIdx}`,
        position_hint: '',
        condition_percent: 90,
        listed_price: null,
        needs_closeup: false,
      },
    ]);
  }

  return (
    <div className="space-y-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
          <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
          Danh sách trong nhóm ({items.length} món)
        </span>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 rounded-[8px] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-semibold text-[var(--accent-primary)] hover:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm món
        </button>
      </div>

      {unclearItems.length > 0 && (
        <div className="space-y-1 rounded-[8px] border border-amber-500/35 bg-amber-500/10 p-2 text-[12px] text-amber-200">
          <p className="flex items-center gap-1.5 font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Gợi ý chụp thêm / chụp lại ({unclearItems.length} món chưa rõ)
          </p>
          <ul className="space-y-0.5 pl-5 list-disc text-[11px] text-amber-100/90">
            {unclearItems.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                {item.position_hint ? ` (${item.position_hint})` : ''}:{' '}
                {item.closeup_reason || 'Nên chụp cận hơn để khách thấy rõ tình trạng.'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <p className="py-2 text-center text-[12px] text-[var(--text-secondary)]">
          Chưa có món nào. Bấm &ldquo;Thêm món&rdquo; để nhập danh sách đồ trong nhóm.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={`space-y-1.5 rounded-[8px] border p-2 ${
                item.needs_closeup
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded bg-white/10 px-1 text-[11px] font-bold text-white">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => updateItem(item.id, { name: e.target.value })}
                  placeholder="Tên món đồ"
                  className="min-h-[34px] min-w-0 flex-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[13px] text-white"
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Xóa ${item.name}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[var(--status-sold)] hover:bg-white/5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-[1fr_76px] gap-1.5">
                <input
                  type="number"
                  value={item.listed_price ?? ''}
                  onChange={(e) =>
                    updateItem(item.id, {
                      listed_price: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Giá pass (VNĐ)"
                  className="min-h-[34px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[12px] text-white placeholder:text-[var(--text-muted)]"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={item.condition_percent ?? ''}
                  onChange={(e) =>
                    updateItem(item.id, {
                      condition_percent: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Mới %"
                  className="min-h-[34px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[12px] text-white placeholder:text-[var(--text-muted)]"
                />
              </div>

              {item.position_hint && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Vị trí trong ảnh: {item.position_hint}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
