import Link from 'next/link';
import { APP_CONFIG } from '@/config/app.config';

export function LegalComplianceInfo() {
  return (
    <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
      <p>
        <strong className="text-white">Định vị dịch vụ:</strong> {APP_CONFIG.name} là công cụ tạo
        danh mục trưng bày đồ cũ cá nhân (không phải sàn TMĐT, không thu hộ thanh toán hay vận
        chuyển). Giao dịch do người mua và người bán tự thỏa thuận trực tiếp.
      </p>
      <p>
        <strong className="text-white">Hàng hóa &amp; Dữ liệu:</strong> Nghiêm cấm đăng tải hàng
        cấm, hàng giả/nhái theo pháp luật Việt Nam. Dữ liệu cá nhân được bảo vệ theo Nghị định
        13/2023/NĐ-CP (
        <Link href="/privacy" className="text-[var(--accent-primary)] underline">
          Chính sách bảo mật
        </Link>
        ).
      </p>
      <p>
        <strong className="text-white">Liên hệ &amp; Tiếp nhận phản ánh:</strong> Le Viet Hoang ·{' '}
        <a
          href="mailto:hashdotlee@gmail.com"
          className="text-[var(--accent-primary)] underline"
        >
          hashdotlee@gmail.com
        </a> ·{' '}
        <a
          href="tel:+84928453008"
          className="text-[var(--accent-primary)] underline"
        >
	0928453008
        </a> 
      </p>
    </div>
  );
}
