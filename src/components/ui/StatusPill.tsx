interface StatusPillProps {
  status: 'draft' | 'available' | 'reserved' | 'sold' | 'queued' | 'processing' | 'failed';
}

const LABELS: Record<StatusPillProps['status'], string> = {
  draft: 'Nháp',
  available: 'Đang bán',
  reserved: 'Giữ hàng',
  sold: 'Đã bán',
  queued: 'Chờ AI',
  processing: 'Đang xử lý',
  failed: 'Lỗi AI',
};

const STYLES: Record<StatusPillProps['status'], string> = {
  draft: 'bg-zinc-800/90 text-zinc-300 ring-1 ring-white/10',
  available: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30',
  reserved: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30',
  sold: 'bg-red-500/25 text-red-200 ring-1 ring-red-400/30',
  queued: 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30',
  processing: 'bg-blue-500/25 text-blue-200 ring-1 ring-blue-400/30 animate-pulse',
  failed: 'bg-red-500/25 text-red-200 ring-1 ring-red-400/30',
};

export function StatusPill({ status }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${STYLES[status]}`}
    >
      {LABELS[status]}
    </span>
  );
}
