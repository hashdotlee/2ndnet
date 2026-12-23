# Kế Hoạch Xây Dựng Ứng Dụng (Engineering Build Plan)

> **Phương pháp triển khai:** Chia thành **6 Vertical Slices (Phân đoạn dọc)** độc lập, tuần tự trong 7 ngày. Mỗi phân đoạn phát triển trên **nhánh Git tính năng riêng (`feat/*`)**, tạo **atomic commit** cho từng đầu việc hoàn thành, kiểm tra `typecheck + build` xanh trước khi merge `--no-ff` vào `main` theo chuẩn GitOps.

---

## Bản Đồ Nhánh Tính Năng (Feature Branch Map)

| Giai đoạn | Nhánh Git (`branch`) | Các Atomic Commits Dự Kiến |
| :--- | :--- | :--- |
| **Phase 1** | `feat/foundation-and-db` | `chore(init): scaffold nextjs typescript strict`<br>`feat(design): add tokens.css, ui.config and 7 shared primitives`<br>`feat(db): add supabase sql migrations, rls and seed schemas`<br>`feat(auth): integrate oauth login and profile creation` |
| **Phase 2** | `feat/camera-and-ai-queue` | `feat(camera): build locket-style viewfinder and webp compressor`<br>`feat(queue): configure inngest worker and gemini schema upsert`<br>`feat(notify): add realtime queue status and share-link toast` |
| **Phase 3** | `feat/inventory-dynamic-form` | `feat(inventory): render dynamic attribute editor from category schema`<br>`feat(camera): add 1-tap missing-shot append flow`<br>`feat(share): add caption copy and canvas auto-card watermark` |
| **Phase 4** | `feat/storefront-gallery-reels` | `feat(storefront): build gallery grid with hover image cycling`<br>`feat(reels): build 9:16 vertical slideshow with auto-advance`<br>`feat(seo): add dynamic opengraph metadata and bundle links` |
| **Phase 5** | `feat/sales-and-tax-stats` | `feat(sales): add 1-tap reserved/sold status transition`<br>`feat(finance): implement revenue dashboard, tax estimator and csv export` |
| **Phase 6** | `feat/messenger-bot-and-pwa` | `feat(bot): implement messenger webhook inventory auto-reply`<br>`feat(pwa): configure manifest, service worker and rate limiting` |

---

## Sơ Đồ Phụ Thuộc Các Giai Đoạn

```mermaid
flowchart LR
    P1["Phase 1\nNền tảng, Tokens & DB"] --> P2["Phase 2\nLocket Camera & AI Queue"]
    P2 --> P3["Phase 3\nDynamic Form & Gợi ý chụp bù"]
    P3 --> P4["Phase 4\nGallery & Shorts Slideshow"]
    P3 --> P5["Phase 5\nChốt đơn, Doanh thu & Thuế"]
    P4 --> P6["Phase 6\nMessenger Bot & PWA Go-Live"]
    P5 --> P6
```

---

## Chi Tiết Các Giai Đoạn Thực Thi

### Phase 1: Khởi Tạo Nền Tảng, Design System & Database (Ngày 1)
- **Mục tiêu:** Lên bộ khung chuẩn Clean Code, cấu hình giao diện tập trung và hoàn tất Database + RLS.
- **Công việc cụ thể:**
  1. Khởi tạo Next.js (App Router, TypeScript strict, Tailwind CSS), tích hợp font `Plus Jakarta Sans`.
  2. Thiết lập `src/styles/tokens.css`, `src/config/ui.config.ts`, `src/config/app.config.ts` và `src/config/env.ts` (validate biến môi trường).
  3. Xây dựng 7 UI Primitives dùng chung (`AppViewport`, `InfoTrigger ⓘ`, `BottomDrawer`, `StatusPill`, `ActionButton`, `AttributeChips`, `SlideshowEngine`).
  4. Chạy SQL Migration tạo bảng `profiles`, `category_schemas`, `products`, `bundles`, `fanpage_connections` + RLS + Indexes + Seed sẵn 15 danh mục đồ cũ phổ biến.
  5. Tích hợp đăng nhập 1 chạm Google/Facebook qua Supabase Auth & tự động tạo `username` gian hàng.
- **Tiêu chí hoàn thành (DoD):** Đăng nhập thành công, đổi thử 1 biến màu trong `tokens.css` thấy toàn bộ UI Primitives cập nhật đồng bộ, RLS chặn truy cập trái phép.

---

### Phase 2: Màn Hình Locket Camera & Hàng Đợi AI Queue (Ngày 2)
- **Mục tiêu:** Người bán chụp liên tục hoặc chọn hàng loạt ảnh, đẩy vào Queue không phải chờ và nhận thông báo kèm Link khi xong.
- **Công việc cụ thể:**
  1. Xây dựng màn hình chủ Camera Locket-style (mở trực tiếp camera sau trên điện thoại + nút chọn batch ảnh từ thư viện).
  2. Viết module nén ảnh client-side sang `WebP (max 1280px, quality 0.82)` để upload chỉ mất ~1 giây.
  3. Tạo API tạo bản ghi `products (queue_status = 'queued')` và đẩy sự kiện sang **Inngest Worker**.
  4. Xây dựng `src/services/ai-analyzer.ts` dùng Gemini 2.5 Flash:
     - Đối chiếu hoặc Additive Upsert `category_schemas`.
     - Trích xuất thuộc tính chuẩn, độ mới %, gợi ý `missing_shots`, khoảng giá tham khảo (kèm Search Grounding) và `ai_caption`.
  5. Kết nối **Supabase Realtime + Web Push Service Worker**: Khi `queue_status -> 'ready'`, bật Toast/Notification có nút **[Copy Link ngay]**.
- **Tiêu chí hoàn thành (DoD):** Chụp liên tiếp 2 món đồ khác loại (VD: Máy ảnh & Đôi giày) không bị khựng UI; vài giây sau nhận thông báo hoàn tất, dữ liệu máy ảnh tuân thủ đúng schema máy ảnh.

---

### Phase 3: Quản Lý Kho, Dynamic Form & Chụp Bù Góc Thiếu (Ngày 3 - Sáng)
- **Mục tiêu:** Cho phép chỉnh sửa thông số mượt mà không lặp code form, chụp bổ sung góc thiếu và xuất bài đăng nhanh.
- **Công việc cụ thể:**
  1. Xây dựng `<DynamicProductEditor />`: Đọc `attribute_definitions` của danh mục để tự sinh các ô chỉnh sửa (`text`, `select`, `tags`) trong `BottomDrawer`.
  2. Hiển thị gợi ý góc chụp thiếu nhẹ nhàng qua badge `ⓘ Gợi ý ảnh` -> Bấm **[+ Chụp bù]** sẽ nối ảnh mới vào sản phẩm và kích hoạt Queue cập nhật lại thuộc tính khuyết.
  3. Nút **1-Tap Copy (Bài viết + Link)** và trình tạo **Auto-Card Watermark** (gắn tag gọn *[Tên - Độ mới % - Giá]* lên ảnh bằng HTML Canvas nếu người bán muốn tải ảnh đăng Group FB).
- **Tiêu chí hoàn thành (DoD):** Thêm một danh mục mới hoàn toàn vào DB, giao diện tự render được form chỉnh sửa mà không cần sửa 1 dòng code UI nào.

---

### Phase 4: Storefront Gallery & Trình Xem Shorts / Reels (Ngày 3 Chiều & Ngày 4)
- **Mục tiêu:** Trải nghiệm người mua sang trọng, mượt như ứng dụng mạng xã hội video ngắn.
- **Công việc cụ thể:**
  1. Trang `/[username]`: Lưới Gallery 2 cột (mobile) / 4 cột (desktop), lọc nhanh theo danh mục & trạng thái; tích hợp `SlideshowEngine (mode="card")` tự lật ảnh khi hover/nhấn giữ.
  2. Trình xem chi tiết **Full-screen Shorts/Reels (`9:16`)**:
     - Chạy `SlideshowEngine (mode="reels")` kèm thanh tiến trình phân đoạn trên đỉnh, chạm trái/phải đổi ảnh, nhấn giữ để dừng soi vết trầy.
     - Hết ảnh bài hiện tại -> **Auto-advance** cuộn mượt sang sản phẩm tiếp theo trong gian hàng (hỗ trợ vuốt dọc tay bất cứ lúc nào).
     - Overlay tối giản: Giá, Độ mới, Chip thuộc tính, nút `ⓘ` xem thông số đầy đủ và cụm CTA chuyển thẳng sang **Zalo / Messenger** kèm tin nhắn mẫu.
  3. Tối ưu SEO & OpenGraph động (`generateMetadata`) để khi dán link lên Zalo/Facebook hiện ảnh bìa, giá và tình trạng đẹp mắt.
  4. Hỗ trợ gom link **Pass Combo** (`/bundle/[slug]`).
- **Tiêu chí hoàn thành (DoD):** Đạt 60fps khi vuốt dọc trên điện thoại, tự chuyển bài mượt khi hết chuỗi ảnh, không có chữ nhỏ dưới `13px` hay khoảng trống thừa.

---

### Phase 5: Trạng Thái Bán Hàng, Thống Kê & Ước Tính Thuế (Ngày 5)
- **Mục tiêu:** Chốt đơn trong 1 chạm và tự động hóa toàn bộ sổ sách doanh thu/thuế tham khảo.
- **Công việc cụ thể:**
  1. Thao tác nhanh đổi trạng thái: `Đang bán` <-> `Giữ hàng` -> `Đã bán` (cho nhập giá chốt thực tế, mặc định lấy giá niêm yết).
  2. Xây dựng `src/services/finance.ts` và màn hình Dashboard tối giản:
     - Tổng doanh thu tháng/năm, tỷ lệ hàng đã bay, thanh tiến trình so với ngưỡng doanh thu năm (`200.000.000đ` từ `app.config.ts`).
     - Tính thuế tham khảo `1.5% (1% GTGT + 0.5% TNCN)`; toàn bộ giải thích pháp lý & công thức đặt gọn trong nút `ⓘ`.
  3. Xuất báo cáo CSV gọn nhẹ theo tháng/năm.
- **Tiêu chí hoàn thành (DoD):** Bấm "Đã bán" -> Storefront lập tức đổi nhãn `SOLD`, tổng doanh thu & ước tính thuế cập nhật tức thì, file CSV tải về mở chuẩn tiếng Việt (UTF-8 BOM).

---

### Phase 6: Auto-Reply Fanpage, PWA & Kiểm Thử Go-Live (Ngày 6 & Ngày 7)
- **Mục tiêu:** Tự động trả lời khách hỏi hàng trên Fanpage và hoàn thiện trải nghiệm cài đặt PWA.
- **Công việc cụ thể:**
  1. Tích hợp kết nối Facebook Fanpage & endpoint `/api/webhooks/messenger`:
     - Khi khách nhắn kèm tên món hoặc link sản phẩm -> `auto-reply.ts` tra cứu bảng `products` của shop -> dùng Gemini Flash trả lời ngắn gọn đúng tình trạng, thông số `JSONB` và báo còn hàng hay đã bán.
  2. Hoàn thiện `manifest.json`, icon PWA, trang Chính sách bảo mật ngắn gọn (đáp ứng Nghị định 13 & điều kiện Meta Webhook).
  3. Bọc Rate-limit cho API phân tích AI (chống spam chi phí), kiểm thử đầu-cuối (E2E Smoke Test) trên thiết bị di động thật và deploy lên Vercel.
- **Tiêu chí hoàn thành (DoD):** PWA cài ra màn hình chính điện thoại mở full-screen không thanh địa chỉ; bot Fanpage trả lời chính xác món còn hàng và tự báo hết hàng ngay sau khi chủ shop bấm "Đã bán".
