import Link from 'next/link';
import { AppViewport, ActionButton } from '@/components/ui';
import { APP_CONFIG } from '@/config/app.config';

export default function DataDeletionPage() {
  return (
    <AppViewport className="space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-[var(--text-xl)] font-bold text-white">
          Hướng dẫn Xóa Dữ Liệu · {APP_CONFIG.name}
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">
          User Data Deletion Instructions (Meta / Facebook &amp; Nghị định 13/2023/NĐ-CP)
        </p>
      </header>

      <section className="space-y-4 text-[15px] leading-relaxed text-[var(--text-secondary)]">
        <p>
          <strong className="text-white">1. Xóa từng sản phẩm &amp; hình ảnh:</strong> Đăng nhập vào{' '}
          {APP_CONFIG.name}, chạm vào sản phẩm cần xóa và bấm nút <strong className="text-white">Xóa</strong>.
          Toàn bộ dữ liệu và ảnh liên quan sẽ bị xóa vĩnh viễn khỏi hệ thống ngay lập tức.
        </p>
        <p>
          <strong className="text-white">2. Xóa toàn bộ tài khoản &amp; dữ liệu liên kết Facebook/Google:</strong>{' '}
          Gửi yêu cầu qua email kèm địa chỉ email đăng nhập của bạn. Chúng tôi sẽ xóa hoàn toàn hồ
          sơ, toàn bộ sản phẩm, ảnh lưu trữ và token kết nối Fanpage trong vòng{' '}
          <strong className="text-white">48 giờ làm việc</strong>.
        </p>
      </section>

      <div className="space-y-2.5 pt-2">
        <a
          href={`mailto:hashdotlee@gmail.com?subject=${encodeURIComponent(
            '[2handnet] Yêu cầu xóa toàn bộ dữ liệu cá nhân'
          )}&body=${encodeURIComponent(
            'Tôi yêu cầu xóa toàn bộ tài khoản và dữ liệu cá nhân trên 2handnet.\nEmail đăng nhập của tôi là: '
          )}`}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary)] px-4 text-[15px] font-semibold text-[var(--accent-foreground)]"
        >
          Gửi email yêu cầu xóa dữ liệu
        </a>
        <Link href="/" className="block">
          <ActionButton variant="surface" fullWidth>
            Quay lại trang chính
          </ActionButton>
        </Link>
      </div>
    </AppViewport>
  );
}
