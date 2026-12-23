# Design System & Theme Configuration

> **Nguyên tắc cốt lõi:** Mọi thông số giao diện (màu sắc, chữ, khoảng cách, bo góc, tốc độ slideshow) được định nghĩa tại **một nơi duy nhất** (`src/styles/tokens.css` & `src/config/ui.config.ts`). Không hardcode mã màu hay pixel rời rạc trong component.

---

## 1. Triết Lý Thị Giác (Visual Principles)

1. **Dark-First Media Immersion:** Nền tối sâu (`#0F0F12`) cho màn hình Camera (kiểu Locket) và trình xem Shorts/Reels để làm nổi bật hoàn toàn ảnh chụp sản phẩm thật.
2. **Zero Wasted Space (Hệ lưới 8pt):** Mọi padding, margin, gap là bội số của `4px` / `8px`. Không để khoảng trắng thừa; ưu tiên hiển thị trọn vẹn nội dung chính trong 1 khung nhìn điện thoại (`100dvh`).
3. **Readable & Bold Typography:** Cỡ chữ nội dung cơ sở **`16px`**, ngưỡng tối thiểu tuyệt đối **`13px`** (chỉ dùng cho nhãn phụ/badge). Không dùng chữ li ti.
4. **Minimal Copy & Progressive Disclosure (`ⓘ`):** Giao diện mặc định không có đoạn văn hướng dẫn. Mọi giải thích (công thức thuế, gợi ý góc chụp thiếu, hướng dẫn nối Fanpage) ẩn sau nút `ⓘ` (`InfoPopover` / `BottomSheet`).
5. **Thumb-Zone Ergonomics:** Mọi vùng chạm tương tác đạt tối thiểu **`44x44px`**, đặt các CTA chính ở 1/3 dưới màn hình.

---

## 2. Cấu Hình Design Tokens Tập Trung (`src/styles/tokens.css`)

Khi cần đổi tông màu thương hiệu, độ bo góc hay font chữ về sau, chỉ cần sửa file này:

```css
:root {
  /* 1. Color Palette - Sleek Charcoal & Warm Emerald Accent */
  --bg-canvas: #0F0F12;        /* Nền chính (Camera, Reels, App Background) */
  --bg-surface: #18181D;       /* Nền thẻ Gallery, BottomSheet, Card */
  --bg-elevated: #23232B;      /* Input, Chip, Popover ⓘ */
  --bg-overlay: rgba(15, 15, 18, 0.72); /* Lớp phủ chữ trên ảnh Reels */

  --text-primary: #F5F5F7;     /* Tiêu đề, Giá bán, Nội dung chính */
  --text-secondary: #A1A1AA;   /* Thuộc tính sản phẩm, Nhãn phụ */
  --text-muted: #71717A;       /* Placeholder, Timestamp */

  --accent-primary: #10B981;   /* Màu nhấn duy nhất cho CTA chính & Giá */
  --accent-hover: #059669;
  --accent-foreground: #052E16;

  --status-available: #10B981; /* Đang bán */
  --status-reserved: #F59E0B;  /* Giữ hàng */
  --status-sold: #EF4444;      /* Đã bán */
  --border-subtle: rgba(255, 255, 255, 0.08);

  /* 2. Typography (1 Font duy nhất) */
  --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  --text-xs: 0.8125rem;  /* 13px - Sàn tối thiểu (chỉ dùng cho Badge/Chip) */
  --text-sm: 0.875rem;   /* 14px - Metadata, nhãn thuộc tính */
  --text-base: 1rem;     /* 16px - Nội dung chuẩn, Input (chống auto-zoom iOS) */
  --text-lg: 1.125rem;   /* 18px - Tên sản phẩm */
  --text-xl: 1.375rem;   /* 22px - Giá bán nổi bật */
  --text-2xl: 1.75rem;   /* 28px - Tổng doanh thu Dashboard */

  /* 3. Spacing & Radii (8pt Grid & Locket-style Corners) */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;

  --radius-sm: 10px;     /* Badge, Tag thuộc tính */
  --radius-md: 16px;     /* Thẻ Gallery, Input, Nút bấm */
  --radius-lg: 28px;     /* Khung ngắm Locket Camera, BottomSheet */
  --radius-full: 9999px; /* Nút chụp ảnh, Icon ⓘ, Pill CTA */

  /* 4. Touch & Motion */
  --touch-target: 44px;
  --ease-snappy: cubic-bezier(0.22, 1, 0.36, 1);
}
```

---

## 3. Cấu Hình Hành Vi Giao Diện (`src/config/ui.config.ts`)

Tách toàn bộ tham số vận hành UI ra file config để tinh chỉnh không cần đụng vào logic component:

```ts
export const UI_CONFIG = {
  camera: {
    maxPhotosPerProduct: 8,
    maxDimensionPx: 1280,      // Nén ảnh client trước khi đẩy Queue
    webpQuality: 0.82,
    viewfinderRatio: '1 / 1',  // Khung chụp vuông bo góc kiểu Locket
  },
  gallery: {
    gridColumnsMobile: 2,
    gridColumnsDesktop: 4,
    hoverCycleIntervalMs: 900, // Tốc độ lật ảnh khi hover/nhấn giữ trên Gallery
  },
  shorts: {
    slideDurationMs: 2400,     // Thời gian chạy mỗi ảnh trong Video Slideshow
    autoAdvanceNextPost: true, // Hết chuỗi ảnh tự trượt sang sản phẩm kế tiếp
    preloadNextPosts: 2,       // Tải trước ảnh 2 bài tiếp theo để vuốt không trễ
  },
} as const;
```

---

## 4. Bộ Component Dùng Chung (Deduplicated UI Primitives)

Toàn bộ ứng dụng chỉ xoay quanh **7 UI Primitives dùng chung** trong `src/components/ui/` để tránh viết lặp code:

| Component | Vai trò & Tái sử dụng | Quy chuẩn bắt buộc |
| :--- | :--- | :--- |
| `AppViewport` | Khung chuẩn di động `100dvh`, xử lý safe-area iOS/Android | Chống tràn cuộn ngang, căn giữa max-width `480px` cho chế độ Camera/Shorts |
| `SlideshowEngine` | **Dùng chung cho cả 2 nơi:** Thẻ Gallery (chế độ `preview`) và Trình xem Shorts 9:16 (chế độ `fullscreen` có thanh progress bar + auto-advance) | Hỗ trợ chạm trái/phải đổi ảnh, nhấn giữ (long-press) để pause soi chi tiết |
| `InfoTrigger` (`ⓘ`) | Nút icon `ⓘ` duy nhất cho Progressive Disclosure | Vùng chạm `44x44px`, hover (desktop) hiện Tooltip, chạm (mobile) mở BottomSheet ngắn gọn |
| `BottomDrawer` | Dùng chung cho: Sửa nhanh thuộc tính, Xác nhận "Đã bán", Xem chi tiết mô tả trên Reels | Vuốt xuống để đóng, nền `--bg-surface`, bo góc trên `--radius-lg` |
| `StatusPill` | Hiển thị trạng thái `Queued`, `Analyzing`, `Đang bán`, `Giữ hàng`, `Đã bán` | Đọc màu tự động từ biến `--status-*`, cỡ chữ `--text-xs` (`13px`) đậm |
| `AttributeChips` | Render danh sách thuộc tính động từ `JSONB` theo `category_schemas` | Chỉ hiện các trường có giá trị, tối đa 4 chip chính trên overlay Reels |
| `ActionButton` | Nút CTA chính (Chụp, Copy Link, Chat Zalo, Chat Messenger) | Chiều cao tối thiểu `48px`, phản hồi xúc giác (active scale `0.97`) |

---

## 5. Đặc Tả 3 Màn Hình Trọng Tâm

```mermaid
flowchart LR
    Cam["1. Locket Camera\n(Chụp / Chọn loạt ảnh)"] -->|Đẩy Queue & Toast Link| Gal["2. Gallery Storefront\n(Lưới 2 cột - Hover đổi ảnh)"]
    Gal -->|Chạm vào món đồ| Reels["3. Shorts / Reels Feed\n(9:16 Slideshow -> Auto-next)"]
    Reels -->|Vuốt dọc| Reels
```

1. **Trang Chủ Mặc Định Kiểu TikTok (`/`) & Thanh BottomNav:**
   - Mở app vào thẳng trang chính của người dùng (header hồ sơ gọn, lưới sản phẩm 2 cột kiểu Gallery với hiệu ứng preview ảnh, và thanh điều hướng cố định dưới cùng).
   - Thanh **BottomNav** gồm 3 điểm chạm tinh gọn: `[Trang chủ]` — **`[+]` (Nút nổi bật chính giữa mở màn hình chụp `/capture`)** — `[Tài khoản / Thống kê]`.
2. **Màn hình Camera (`/capture` - Locket-Style):**
   - Chỉ mở khi người dùng bấm nút **`+`** trên thanh menu.
   - Header tối giản: Nút đóng (`X`) quay về trang chính + Badge số món đang xử lý trong Queue góc phải.
   - Giữa màn hình: Khung ngắm Camera bo góc `--radius-lg` lớn, sạch hoàn toàn.
   - Cụm nút dưới: `[Thư viện (chọn nhiều)]` — **`[Nút Chụp Tròn Lớn]`** — `[Gửi Queue]`.
2. **Màn hình Gallery Storefront (`/[username]`):**
   - Header gọn: Tên shop, thanh Search + Chip lọc danh mục ngang (cuộn mượt, không chiếm diện tích dọc).
   - Lưới ảnh `gap: 8px`, tỷ lệ thẻ `3:4`: Chỉ đính **Giá bán** và **Độ mới %** góc dưới ảnh với gradient mờ tinh tế. Hover/nhấn giữ tự chạy qua từng góc ảnh.
3. **Màn hình Xem Chi Tiết (Shorts / Reels 9:16):**
   - Đỉnh màn hình: Thanh **Segmented Progress Bar** (mỗi vạch là 1 ảnh của sản phẩm). Khi vạch cuối chạy xong -> tự cuộn mượt sang sản phẩm tiếp theo.
   - Góc dưới trái (Overlay gọn): Tên sản phẩm (`18px` bold), Giá (`22px` màu `--accent-primary`), 3–4 Chip thuộc tính quan trọng nhất, bấm `Xem thêm` mới bung mô tả đầy đủ.
   - Cạnh phải dọc (chuẩn Reels/Shorts): Cụm nút tròn nổi bật `[Zalo]`, `[Messenger]`, `[Chia sẻ]`, `[ⓘ Thông số]`.
