'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  getTrustTier,
  type GoogleScanSummary,
  type ScoreBreakdown,
  type SellerStatus,
} from '@/services/check-legit';

export interface LegitReviewRecord {
  id: string;
  seller_id: string;
  reviewer_name: string;
  review_type: 'vouch' | 'legit_post' | 'warning';
  rating: number;
  comment: string;
  evidence_url: string | null;
  created_at: string;
}

export interface LegitSellerRecord {
  id: string;
  display_name: string;
  facebook_url: string;
  facebook_uid: string | null;
  categories: string[];
  self_intro: string | null;
  reference_links: string[];
  admin_verified: boolean;
  admin_verified_note: string | null;
  admin_verified_at: string | null;
  status: SellerStatus;
  trust_score: number;
  score_breakdown: ScoreBreakdown;
  google_scan_summary: GoogleScanSummary | null;
  last_scanned_at: string | null;
  created_at: string;
  legit_reviews?: LegitReviewRecord[];
}

interface QuickScanResult {
  scan: GoogleScanSummary;
  estimated_score: number;
  score_breakdown: ScoreBreakdown;
}

export function CheckLegitClient({
  initialSellers,
  isAdmin,
  dbReady,
}: {
  initialSellers: LegitSellerRecord[];
  isAdmin: boolean;
  dbReady: boolean;
}) {
  const [sellers, setSellers] = useState<LegitSellerRecord[]>(initialSellers);
  const [searchQuery, setSearchQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(initialSellers[0]?.id ?? null);

  // Quick Google Search Scan
  const [quickInput, setQuickInput] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickResult, setQuickResult] = useState<QuickScanResult | null>(null);

  // Per-seller actions
  const [scanningSellerId, setScanningSellerId] = useState<string | null>(null);
  const [verifyingSellerId, setVerifyingSellerId] = useState<string | null>(null);

  // Submit Seller Modal
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submittingSeller, setSubmittingSeller] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sellerForm, setSellerForm] = useState({
    display_name: '',
    facebook_url: '',
    categories: '',
    self_intro: '',
    reference_links: '',
  });

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState<LegitSellerRecord | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewForm, setReviewForm] = useState({
    reviewer_name: '',
    review_type: 'vouch' as 'vouch' | 'legit_post' | 'warning',
    rating: 5,
    comment: '',
    evidence_url: '',
  });

  const filteredSellers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sellers
      .filter((s) => {
        if (verifiedOnly && !s.admin_verified) return false;
        if (!q) return true;
        return (
          s.display_name.toLowerCase().includes(q) ||
          s.facebook_url.toLowerCase().includes(q) ||
          (s.categories ?? []).some((c) => c.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.trust_score - a.trust_score);
  }, [sellers, searchQuery, verifiedOnly]);

  async function handleQuickScan(e: React.FormEvent) {
    e.preventDefault();
    if (!quickInput.trim()) return;
    setQuickLoading(true);
    setQuickError(null);
    setQuickResult(null);

    try {
      const isUrl = quickInput.includes('facebook.com') || quickInput.includes('fb.com');
      const res = await fetch('/api/check-legit/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: quickInput.trim(),
          facebookUrl: isUrl ? quickInput.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể quét Google Search.');
      setQuickResult(data as QuickScanResult);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setQuickLoading(false);
    }
  }

  async function handleRescanSeller(seller: LegitSellerRecord) {
    setScanningSellerId(seller.id);
    try {
      const res = await fetch('/api/check-legit/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sellerId: seller.id,
          name: seller.display_name,
          facebookUrl: seller.facebook_url,
        }),
      });
      const data = await res.json();
      if (res.ok && data.seller) {
        setSellers((prev) => prev.map((s) => (s.id === seller.id ? data.seller : s)));
      }
    } finally {
      setScanningSellerId(null);
    }
  }

  async function handleAdminUpdate(
    seller: LegitSellerRecord,
    patch: { admin_verified?: boolean; status?: SellerStatus }
  ) {
    setVerifyingSellerId(seller.id);
    try {
      const res = await fetch(`/api/check-legit/${seller.id}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.seller) {
        setSellers((prev) => prev.map((s) => (s.id === seller.id ? data.seller : s)));
      }
    } finally {
      setVerifyingSellerId(null);
    }
  }

  async function handleSubmitSeller(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingSeller(true);
    setSubmitError(null);

    try {
      const categories = sellerForm.categories
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const reference_links = sellerForm.reference_links
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const res = await fetch('/api/check-legit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: sellerForm.display_name,
          facebook_url: sellerForm.facebook_url,
          categories,
          self_intro: sellerForm.self_intro,
          reference_links,
          run_google_scan: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể đăng ký hồ sơ.');

      setSellers((prev) => [data.seller, ...prev]);
      setExpandedId(data.seller.id);
      setShowSubmitModal(false);
      setSellerForm({
        display_name: '',
        facebook_url: '',
        categories: '',
        self_intro: '',
        reference_links: '',
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setSubmittingSeller(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    setReviewError(null);

    try {
      const res = await fetch(`/api/check-legit/${reviewTarget.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reviewForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể gửi đánh giá.');

      setSellers((prev) => prev.map((s) => (s.id === reviewTarget.id ? data.seller : s)));
      setReviewTarget(null);
      setReviewForm({
        reviewer_name: '',
        review_type: 'vouch',
        rating: 5,
        comment: '',
        evidence_url: '',
      });
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-overlay)] backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-white transition"
              aria-label="Quay lại trang chủ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
                <h1 className="text-base font-bold tracking-tight">Check Legit Facebook</h1>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Xếp hạng uy tín người bán dựa trên Google Search công khai &amp; Admin Verified
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Đăng ký hồ sơ
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-6">
        {!dbReady && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
            Lưu ý: Bảng <code>legit_sellers</code> chưa được khởi tạo trên Supabase. Bạn vẫn có thể
            dùng tính năng <strong>Quét nhanh Google Search</strong> bên dưới, hoặc chạy migration{' '}
            <code>20261224000007_check_legit.sql</code> để lưu bảng xếp hạng.
          </div>
        )}

        {/* Quick Google Search Scanner */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold">Tra cứu nhanh qua Google Search (Dữ liệu công khai)</h2>
          </div>
          <p className="mb-4 text-xs text-[var(--text-secondary)]">
            Chỉ quét các bài đăng công khai trên Google Search liên quan đến từ khóa bán hàng, check
            legit, review hoặc cảnh báo — không thu thập thông tin riêng tư.
          </p>

          <form onSubmit={handleQuickScan} className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Nhập tên shop, tên Facebook hoặc link facebook.com/..."
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={quickLoading || !quickInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition cursor-pointer"
            >
              {quickLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang quét...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Quét Google
                </>
              )}
            </button>
          </form>

          {quickError && (
            <p className="mt-3 text-xs text-red-400">{quickError}</p>
          )}

          {quickResult && (
            <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Kết quả công khai cho:</p>
                  <p className="text-sm font-semibold">{quickResult.scan.query}</p>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-right">
                  <span className="text-xs text-[var(--text-muted)] block">Điểm ước tính</span>
                  <span className="text-lg font-bold text-[var(--accent-primary)]">
                    {quickResult.estimated_score}/100
                  </span>
                </div>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {quickResult.scan.summary}
              </p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[var(--bg-surface)] p-2">
                  <div className="text-sm font-bold">{quickResult.scan.activity_coverage_score}%</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Độ phủ sóng</div>
                </div>
                <div className="rounded-lg bg-[var(--bg-surface)] p-2">
                  <div className="text-sm font-bold text-emerald-400">
                    {quickResult.scan.legit_mentions}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Check Legit</div>
                </div>
                <div className="rounded-lg bg-[var(--bg-surface)] p-2">
                  <div className="text-sm font-bold text-amber-400">
                    {quickResult.scan.warning_mentions}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Cảnh báo</div>
                </div>
              </div>

              {quickResult.scan.public_sources.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Nguồn công khai tìm thấy:
                  </p>
                  {quickResult.scan.public_sources.map((src, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{src.title}</p>
                        {src.snippet && (
                          <p className="text-[var(--text-muted)] line-clamp-2 mt-0.5">
                            {src.snippet}
                          </p>
                        )}
                      </div>
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-[var(--accent-primary)] hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Ranking Controls */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold">
              Bảng xếp hạng người bán ({filteredSellers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Lọc theo tên, danh mục..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  verifiedOnly
                    ? 'border-[var(--accent-primary)] bg-emerald-500/15 text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <BadgeCheck className="h-3.5 w-3.5" />
                Admin Verified
              </button>
            </div>
          </div>

          {filteredSellers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                Chưa có người bán nào khớp bộ lọc.
              </p>
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Thêm hồ sơ đầu tiên
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSellers.map((seller, index) => {
                const tier = getTrustTier(
                  seller.trust_score,
                  seller.status,
                  seller.admin_verified
                );
                const isExpanded = expandedId === seller.id;
                const breakdown = seller.score_breakdown ?? {
                  admin_and_profile: 0,
                  google_coverage: 0,
                  legit_and_reviews: 0,
                  community_trust: 0,
                };
                const reviews = seller.legit_reviews ?? [];

                return (
                  <article
                    key={seller.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
                  >
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-sm font-bold text-[var(--text-secondary)]">
                            #{index + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-bold truncate">
                                {seller.display_name}
                              </h3>
                              {seller.admin_verified && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                                  <BadgeCheck className="h-3 w-3" />
                                  Admin Verified
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  tier.color === 'danger'
                                    ? 'bg-red-500/15 text-red-400'
                                    : tier.color === 'warning'
                                      ? 'bg-amber-500/15 text-amber-400'
                                      : tier.color === 'emerald'
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : tier.color === 'blue'
                                          ? 'bg-blue-500/15 text-blue-300'
                                          : 'bg-zinc-700/60 text-zinc-300'
                                }`}
                              >
                                {tier.label}
                              </span>
                            </div>

                            <a
                              href={seller.facebook_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent-primary)] truncate max-w-full"
                            >
                              {seller.facebook_url}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>

                            {seller.categories?.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {seller.categories.map((cat) => (
                                  <span
                                    key={cat}
                                    className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                  >
                                    {cat}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="text-xl font-extrabold text-[var(--accent-primary)]">
                            {seller.trust_score}
                            <span className="text-xs font-normal text-[var(--text-muted)]">/100</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : seller.id)}
                            className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
                          >
                            {isExpanded ? 'Thu gọn' : 'Chi tiết'}
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* 4-pillar mini bars */}
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <ScoreBar label="Admin & Hồ sơ" value={breakdown.admin_and_profile} max={30} />
                        <ScoreBar label="Phủ sóng Google" value={breakdown.google_coverage} max={25} />
                        <ScoreBar label="Check Legit & Review" value={breakdown.legit_and_reviews} max={35} />
                        <ScoreBar label="Tin cậy" value={breakdown.community_trust} max={10} />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4 space-y-4">
                        {seller.self_intro && (
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1">
                              Thông tin người bán tự cung cấp
                            </p>
                            <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                              {seller.self_intro}
                            </p>
                          </div>
                        )}

                        {seller.google_scan_summary && (
                          <div className="rounded-xl bg-[var(--bg-surface)] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold flex items-center gap-1.5">
                                <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                                Dữ liệu công khai từ Google Search
                              </p>
                              <button
                                type="button"
                                onClick={() => handleRescanSeller(seller)}
                                disabled={scanningSellerId === seller.id}
                                className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 ${
                                    scanningSellerId === seller.id ? 'animate-spin' : ''
                                  }`}
                                />
                                Quét lại
                              </button>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {seller.google_scan_summary.summary}
                            </p>
                            {seller.google_scan_summary.public_sources?.length > 0 && (
                              <div className="space-y-1">
                                {seller.google_scan_summary.public_sources.map((src, i) => (
                                  <a
                                    key={i}
                                    href={src.url || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs hover:text-[var(--accent-primary)]"
                                  >
                                    <span className="truncate">{src.title}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Community Reviews */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-[var(--text-secondary)]">
                              Đánh giá &amp; Check Legit ({reviews.length})
                            </p>
                            <button
                              type="button"
                              onClick={() => setReviewTarget(seller)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5" />
                              Viết đánh giá
                            </button>
                          </div>

                          {reviews.length === 0 ? (
                            <p className="text-xs text-[var(--text-muted)]">
                              Chưa có đánh giá cụ thể nào. Hãy là người đầu tiên chia sẻ trải nghiệm!
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {reviews.map((rev) => (
                                <div
                                  key={rev.id}
                                  className="rounded-xl bg-[var(--bg-surface)] p-3 text-xs space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold">{rev.reviewer_name}</span>
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                          rev.review_type === 'warning'
                                            ? 'bg-red-500/15 text-red-400'
                                            : rev.review_type === 'legit_post'
                                              ? 'bg-blue-500/15 text-blue-300'
                                              : 'bg-emerald-500/15 text-emerald-300'
                                        }`}
                                      >
                                        {rev.review_type === 'warning'
                                          ? 'Cảnh báo'
                                          : rev.review_type === 'legit_post'
                                            ? 'Bài Check Legit'
                                            : 'Vouch uy tín'}
                                      </span>
                                    </div>
                                    <span className="inline-flex items-center gap-0.5 text-amber-400">
                                      <Star className="h-3 w-3 fill-amber-400" />
                                      {rev.rating}
                                    </span>
                                  </div>
                                  <p className="text-[var(--text-secondary)]">{rev.comment}</p>
                                  {rev.evidence_url && (
                                    <a
                                      href={rev.evidence_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline"
                                    >
                                      Xem link bằng chứng / bài check legit
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Admin Controls */}
                        {isAdmin && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                            <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                              Admin:
                            </span>
                            <button
                              type="button"
                              disabled={verifyingSellerId === seller.id}
                              onClick={() =>
                                handleAdminUpdate(seller, {
                                  admin_verified: !seller.admin_verified,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                            >
                              <BadgeCheck className="h-3.5 w-3.5" />
                              {seller.admin_verified ? 'Gỡ Verified' : 'Duyệt Verified'}
                            </button>
                            <button
                              type="button"
                              disabled={verifyingSellerId === seller.id}
                              onClick={() =>
                                handleAdminUpdate(seller, {
                                  status: seller.status === 'warning' ? 'active' : 'warning',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {seller.status === 'warning' ? 'Bỏ cảnh báo' : 'Gắn cờ lưu ý'}
                            </button>
                            <button
                              type="button"
                              disabled={verifyingSellerId === seller.id}
                              onClick={() =>
                                handleAdminUpdate(seller, {
                                  status:
                                    seller.status === 'blacklisted' ? 'active' : 'blacklisted',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/25 cursor-pointer"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              {seller.status === 'blacklisted' ? 'Gỡ Blacklist' : 'Blacklist'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Modal: Submit Seller Profile */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">Đăng ký hồ sơ người bán Facebook</h3>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="text-[var(--text-muted)] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitSeller} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Tên người bán / Tên shop *
                </label>
                <input
                  required
                  type="text"
                  value={sellerForm.display_name}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, display_name: e.target.value }))
                  }
                  placeholder="VD: Minh Sneaker 2hand"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Link Facebook công khai *
                </label>
                <input
                  required
                  type="url"
                  value={sellerForm.facebook_url}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, facebook_url: e.target.value }))
                  }
                  placeholder="https://www.facebook.com/..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Danh mục kinh doanh (phân tách bằng dấu phẩy)
                </label>
                <input
                  type="text"
                  value={sellerForm.categories}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, categories: e.target.value }))
                  }
                  placeholder="VD: Sneaker, Streetwear, Vintage"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Thông tin tự giới thiệu (thời gian bán, group hay hoạt động...)
                </label>
                <textarea
                  rows={3}
                  value={sellerForm.self_intro}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, self_intro: e.target.value }))
                  }
                  placeholder="Giới thiệu ngắn gọn về hoạt động buôn bán công khai của bạn..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Link bài check legit công khai tham khảo (mỗi link 1 dòng)
                </label>
                <textarea
                  rows={2}
                  value={sellerForm.reference_links}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, reference_links: e.target.value }))
                  }
                  placeholder="https://www.facebook.com/groups/..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {submitError && <p className="text-xs text-red-400">{submitError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="rounded-xl px-4 py-2 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingSeller}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {submittingSeller && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Gửi &amp; Quét Google Search
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Review */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Đánh giá: {reviewTarget.display_name}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="text-[var(--text-muted)] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Tên của bạn *
                </label>
                <input
                  required
                  type="text"
                  value={reviewForm.reviewer_name}
                  onChange={(e) =>
                    setReviewForm((f) => ({ ...f, reviewer_name: e.target.value }))
                  }
                  placeholder="VD: Nguyễn An"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Loại đánh giá
                  </label>
                  <select
                    value={reviewForm.review_type}
                    onChange={(e) =>
                      setReviewForm((f) => ({
                        ...f,
                        review_type: e.target.value as 'vouch' | 'legit_post' | 'warning',
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="vouch">Vouch uy tín</option>
                    <option value="legit_post">Bài Check Legit</option>
                    <option value="warning">Cảnh báo / Phốt</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Số sao (1–5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={reviewForm.rating}
                    onChange={(e) =>
                      setReviewForm((f) => ({ ...f, rating: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Nội dung đánh giá cụ thể *
                </label>
                <textarea
                  required
                  rows={3}
                  value={reviewForm.comment}
                  onChange={(e) =>
                    setReviewForm((f) => ({ ...f, comment: e.target.value }))
                  }
                  placeholder="Mô tả giao dịch thực tế, thái độ giao hàng, tình trạng đồ..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Link bài check legit / bằng chứng công khai (không bắt buộc)
                </label>
                <input
                  type="url"
                  value={reviewForm.evidence_url}
                  onChange={(e) =>
                    setReviewForm((f) => ({ ...f, evidence_url: e.target.value }))
                  }
                  placeholder="https://www.facebook.com/..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {reviewError && <p className="text-xs text-red-400">{reviewError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="rounded-xl px-4 py-2 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {submittingReview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Gửi đánh giá
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="rounded-xl bg-[var(--bg-elevated)] p-2">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-[var(--text-muted)] truncate">{label}</span>
        <span className="font-semibold text-[var(--text-primary)]">
          {value}/{max}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
