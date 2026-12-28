import Link from 'next/link';
import { APP_CONFIG } from '@/config/app.config';
import { AppLogo } from './AppLogo';

/**
 * Footer đáp ứng yêu cầu công khai thông tin theo Nghị định 52/2013/NĐ-CP
 * & Nghị định 85/2021/NĐ-CP của Bộ Công Thương.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-5 py-8 text-[12px] leading-relaxed text-[var(--text-secondary)]">
      <div className="mx-auto grid max-w-[960px] gap-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          <AppLogo size="sm" />
          <p className="text-[13px] font-semibold text-white">
            Nền tảng công cụ tạo gian hàng &amp; quản lý tin đăng đồ cũ {APP_CONFIG.domain}
          </p>
          <ul className="space-y-1 text-[12px] text-[var(--text-secondary)]">
            <li>
              <strong className="text-white/90">Chủ quản / Quản trị:</strong> Đội ngũ phát triển{' '}
              {APP_CONFIG.name} (Giai đoạn thử nghiệm Early Access — không thu phí trực tuyến)
            </li>
            <li>
              <strong className="text-white/90">Email hỗ trợ &amp; khiếu nại:</strong>{' '}
              <a
                href="mailto:hashdotlee@gmail.com"
                className="text-white underline-offset-2 hover:underline"
              >
                hashdotlee@gmail.com
              </a>
            </li>
            <li>
              <strong className="text-white/90">Phạm vi dịch vụ:</strong> {APP_CONFIG.name} là công
              cụ hỗ trợ tạo trang trưng bày sản phẩm cá nhân, không phải sàn giao dịch TMĐT trung
              gian thanh toán hay vận chuyển. Người mua và người bán tự thỏa thuận giao dịch trực
              tiếp bên ngoài nền tảng.
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="text-[13px] font-semibold text-white">
            Quy chế &amp; Chính sách (Bộ Công Thương)
          </p>
          <ul className="space-y-1.5">
            <li>
              <Link href="/terms" className="transition-colors hover:text-white">
                Điều khoản sử dụng &amp; Quy chế hoạt động
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="transition-colors hover:text-white">
                Chính sách bảo mật thông tin cá nhân
              </Link>
            </li>
            <li>
              <Link href="/data-deletion" className="transition-colors hover:text-white">
                Chính sách xóa dữ liệu &amp; Quyền người dùng
              </Link>
            </li>
          </ul>
          <p className="pt-2 text-[11px] text-[var(--text-muted)]">
            © {new Date().getFullYear()} {APP_CONFIG.name}. Mọi quyền được bảo lưu.
          </p>
        </div>
      </div>
    </footer>
  );
}
