export type ProductStatus =
  | 'in_vault'
  | 'available'
  | 'reserved'
  | 'sold'
  | 'queued'
  | 'processing'
  | 'failed';

const STATUS_META: Record<ProductStatus, { label: string; colorVar: string }> = {
  in_vault: { label: 'Mới nhập · Private', colorVar: '#38BDF8' },
  available: { label: 'Public · Đang bán', colorVar: 'var(--status-available)' },
  reserved: { label: 'Giữ hàng', colorVar: 'var(--status-reserved)' },
  sold: { label: 'Đã bán', colorVar: 'var(--status-sold)' },
  queued: { label: 'Đang xử lý', colorVar: 'var(--status-queued)' },
  processing: { label: 'Đang xử lý', colorVar: 'var(--status-queued)' },
  failed: { label: 'Lỗi xử lý', colorVar: 'var(--status-sold)' },
};

interface StatusPillProps {
  status: ProductStatus;
  className?: string;
}

export function StatusPill({ status, className = '' }: StatusPillProps) {
  const meta = STATUS_META[status];
  const isSpinning = status === 'queued' || status === 'processing';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-full)] bg-[var(--bg-overlay)] px-2.5 py-1 text-[var(--text-xs)] font-semibold text-[var(--text-primary)] backdrop-blur-sm ${className}`}
    >
      <span
        className={`h-2 w-2 rounded-full ${isSpinning ? 'animate-pulse' : ''}`}
        style={{ backgroundColor: meta.colorVar }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}
