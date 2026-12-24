import Link from 'next/link';
import { AppViewport, ActionButton } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';

export default function PrivacyPolicyPage() {
  return (
    <AppViewport className="space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-[var(--text-xl)] font-bold">
          Chính sách bảo mật · {APP_CONFIG.name}
        </h1>
        <p className="text-[var(--text-sm)] text-[var(--text-secondary)]">
          Tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân
        </p>
      </header>

      <section className="space-y-4 text-[var(--text-base)] leading-relaxed text-[var(--text-secondary)]">
        <p>
          <strong className="text-[var(--text-primary)]">1. Dữ liệu thu thập:</strong> Thông tin
          đăng nhập OAuth (tên hiển thị, email), ảnh sản phẩm do bạn chủ động tải lên và liên kết
          Zalo/Messenger công khai bạn nhập để người mua liên hệ.
        </p>
        <p>
          <strong className="text-[var(--text-primary)]">2. Mục đích sử dụng:</strong> Hiển thị
          gian hàng trưng bày cá nhân, phân tích thông số sản phẩm bằng AI và tự động trả lời tin
          nhắn Fanpage khi bạn kích hoạt. {APP_CONFIG.name} không lưu giữ thông tin thanh toán hay
          thẻ ngân hàng.
        </p>
        <p>
          <strong className="text-[var(--text-primary)]">3. Quyền kiểm soát dữ liệu:</strong> Bạn
          có thể xóa từng sản phẩm, ngắt kết nối Fanpage hoặc yêu cầu xóa toàn bộ tài khoản bất cứ
          lúc nào.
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
