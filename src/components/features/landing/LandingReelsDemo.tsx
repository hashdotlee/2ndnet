'use client';

import { useEffect, useState } from 'react';
import { ChevronRight, MessageCircle, Sparkles, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app.config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const DEMO_REELS = [
  {
    id: 'demo-1',
    title: 'Fujifilm X-T30 II + Lens 18-55mm',
    price: '18.500.000đ',
    condition: '96%',
    tag: 'Máy ảnh · 3.2k shot',
    caption: 'Máy giữ kỹ, fullbox đủ pin sạc zin, không trầy xước. Pass nhanh cho bạn nào cần đi du lịch.',
    gradient: 'from-zinc-800 via-zinc-900 to-black',
  },
  {
    id: 'demo-2',
    title: 'Nike Air Force 1 Low White (Size 41)',
    price: '1.150.000đ',
    condition: '93%',
    tag: 'Giày dép · Cond 9.3/10',
    caption: 'Mang lướt 4-5 lần, đế còn mới nguyên, đã vệ sinh sạch sẽ. Bao check legit thoải mái.',
    gradient: 'from-stone-800 via-zinc-900 to-black',
  },
  {
    id: 'demo-3',
    title: 'Keychron Q1 Pro Mechanical Keyboard',
    price: '2.650.000đ',
    condition: '98%',
    tag: 'Bàn phím cơ · Red Switch',
    caption: 'Bản nhôm CNC không dây Bluetooth, đã lube nhẹ switch, gõ cực êm. Tặng kèm kê tay gỗ.',
    gradient: 'from-neutral-800 via-zinc-900 to-black',
  },
];

/**
 * Fast 1-screen Logged-out Landing Page with interactive Live Reels Storefront Demo
 * and 1-tap Google/Facebook OAuth.
 */
export function LandingReelsDemo() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'facebook' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % DEMO_REELS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  async function handleOAuth(provider: 'google' | 'facebook') {
    setError(null);
    setLoadingProvider(provider);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập lúc này.');
      setLoadingProvider(null);
    }
  }

  const current = DEMO_REELS[activeIdx] ?? DEMO_REELS[0]!;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[960px] flex-col justify-between px-5 py-6 md:grid md:grid-cols-[1.1fr_0.9fr] md:items-center md:gap-10 md:py-10">
      {/* Left: Brand Pitch & 1-Tap Login */}
      <div className="flex flex-col justify-between space-y-6">
        <header className="flex items-center justify-between">
          <span className="text-[20px] font-extrabold tracking-tight text-white">
            {APP_CONFIG.name}
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
            Early Access
          </span>
        </header>

        <div className="space-y-3">
          <h1 className="text-[32px] font-extrabold leading-[1.12] tracking-tight text-white md:text-[42px]">
            Chụp ảnh.
            <br />
            Lên kệ Reels trong 3 giây.
          </h1>
          <p className="max-w-[420px] text-[15px] leading-relaxed text-[var(--text-secondary)]">
            AI tự nhận diện món đồ 2nd, gợi ý giá bán &amp; viết bài đăng chuẩn đẹp. Tạo link gian
            hàng gắn Bio chốt đơn trực tiếp qua Zalo &amp; Messenger.
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          {error && (
            <p className="rounded-[12px] border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-200">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleOAuth('google')}
            disabled={loadingProvider !== null}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-white px-5 text-[15px] font-bold text-black transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <Zap className="h-4 w-4" />
            <span>
              {loadingProvider === 'google' ? 'Đang chuyển hướng...' : 'Bắt đầu miễn phí với Google'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleOAuth('facebook')}
            disabled={loadingProvider !== null}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <span>
              {loadingProvider === 'facebook' ? 'Đang chuyển hướng...' : 'Tiếp tục với Facebook'}
            </span>
          </button>
        </div>
      </div>

      {/* Right: Interactive Live Reels Storefront Preview */}
      <div className="mt-6 md:mt-0">
        <div
          onClick={() => setActiveIdx((prev) => (prev + 1) % DEMO_REELS.length)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setActiveIdx((prev) => (prev + 1) % DEMO_REELS.length);
            }
          }}
          className={`relative mx-auto flex aspect-[9/14] w-full max-w-[320px] cursor-pointer flex-col justify-between overflow-hidden rounded-[28px] border border-white/15 bg-gradient-to-b ${current.gradient} p-4 shadow-[0_24px_60px_rgba(0,0,0,0.7)] transition-all`}
        >
          {/* Story Progress Bars */}
          <div className="flex gap-1.5">
            {DEMO_REELS.map((item, idx) => (
              <div
                key={item.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className={`h-full rounded-full bg-white transition-all duration-300 ${
                    idx === activeIdx ? 'w-full' : idx < activeIdx ? 'w-full opacity-50' : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Center Preview Badge */}
          <div className="my-auto flex flex-col items-center gap-2 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/5 backdrop-blur-md">
              <Sparkles className="h-6 w-6 text-white" />
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90">
              {current.tag}
            </span>
            <span className="text-[11px] text-white/50">Chạm để lướt món tiếp theo</span>
          </div>

          {/* Bottom Reels Overlay */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                Đang bán
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Độ mới {current.condition}
              </span>
            </div>

            <div>
              <p className="text-[16px] font-bold leading-snug text-white">{current.title}</p>
              <p className="text-[20px] font-extrabold text-white">{current.price}</p>
            </div>

            <p className="line-clamp-2 text-[12px] leading-relaxed text-white/75">
              {current.caption}
            </p>

            <div className="flex items-center justify-between pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-black">
                <MessageCircle className="h-3.5 w-3.5" />
                Chốt qua Zalo
              </span>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-white/60">
                Tiếp <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
