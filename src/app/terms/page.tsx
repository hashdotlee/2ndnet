import Link from 'next/link';
import { AppViewport, ActionButton } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';

export default function TermsOfServicePage() {
  return (
    <AppViewport className="space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-[var(--text-xl)] font-bold text-white">
          Điều khoản sử dụng · {APP_CONFIG.name}
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Áp dụng cho người bán và người xem gian hàng trên {APP_CONFIG.name}
        </p>
      </header>

      <section className="space-y-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
        <p>
          <strong className="text-white">1. Phạm vi dịch vụ:</strong> {APP_CONFIG.name} cung cấp
          công cụ phần mềm hỗ trợ cá nhân quản lý và trưng bày danh mục đồ đã qua sử dụng. Nền tảng{' '}
          <strong className="text-white">không phải sàn giao dịch thương mại điện tử</strong>, không
          cung cấp giỏ hàng, thanh toán hộ hay vận chuyển.
        </p>
        <p>
          <strong className="text-white">2. Miễn trừ trách nhiệm giao dịch:</strong> Mọi trao đổi
          giá cả, kiểm tra chất lượng, thanh toán và giao nhận diễn ra trực tiếp bên ngoài (qua
          Zalo, Messenger hoặc gặp trực tiếp) giữa người mua và người bán. {APP_CONFIG.name} không
          chịu trách nhiệm về tranh chấp, thiệt hại hay rủi ro phát sinh từ giao dịch giữa các bên.
        </p>
        <p>
          <strong className="text-white">3. Nội dung bị nghiêm cấm:</strong> Người dùng cam kết
          không đăng tải hàng cấm, vũ khí, chất kích thích, hàng giả/hàng nhái vi phạm quyền sở hữu
          trí tuệ hoặc nội dung trái pháp luật Việt Nam.
        </p>
        <p>
          <strong className="text-white">4. Liên hệ &amp; Giải quyết phản ánh:</strong> Le Viet
          Hoang · Email:{' '}
          <a href="mailto:hashdotlee@gmail.com" className="text-[var(--accent-primary)] underline">
            hashdotlee@gmail.com
          </a>
        </p>
      </section>

      <Link href="/" className="block pt-2">
        <ActionButton variant="surface" fullWidth>
          Quay lại trang chính
        </ActionButton>
      </Link>
    </AppViewport>
  );
}
