import Link from 'next/link';
import { APP_CONFIG } from '@/config/app.config';

export function LegalComplianceInfo() {
  return (
    <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
      <p>
        <strong className="text-white">Miễn trừ trách nhiệm:</strong> {APP_CONFIG.name} chỉ là công
        cụ hiển thị danh mục sản phẩm cá nhân,{' '}
        <strong className="text-white">không có chức năng mua bán, thanh toán hay vận chuyển</strong>
        . Mọi thỏa thuận, kiểm tra hàng hóa và thanh toán diễn ra trực tiếp giữa người mua và người
        bán; {APP_CONFIG.name} không can thiệp và được miễn trừ trách nhiệm đối với các tranh chấp
        giao dịch phát sinh.
      </p>
      <p>
        <strong className="text-white">Quyền riêng tư &amp; Hàng hóa:</strong> Nghiêm cấm đăng tải
        hàng cấm, hàng giả/nhái theo pháp luật Việt Nam. Dữ liệu cá nhân được bảo vệ theo Nghị định
        13/2023/NĐ-CP.
      </p>
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
        <Link href="/privacy" className="text-[var(--accent-primary)] underline">
          Chính sách bảo mật
        </Link>
        <Link href="/terms" className="text-[var(--accent-primary)] underline">
          Điều khoản sử dụng
        </Link>
        <Link href="/data-deletion" className="text-[var(--accent-primary)] underline">
          Xóa dữ liệu
        </Link>
      </div>
      <p>
        <strong className="text-white">Liên hệ &amp; Khiếu nại:</strong> Le Viet Hoang ·{' '}
        <a
          href="mailto:hashdotlee@gmail.com"
          className="text-[var(--accent-primary)] underline"
        >
          hashdotlee@gmail.com
        </a>
      </p>
    </div>
  );
}
