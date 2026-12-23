# Kiến Trúc Hệ Thống & Chuẩn Clean Code

> **Triết lý kỹ thuật:** Codebase nhỏ gọn, đọc hiểu ngay trong 5 phút, **không trùng lặp (DRY / Single Source of Truth)** và chỉ viết đúng những gì giải quyết bài toán cốt lõi.

---

## 1. Cấu Trúc Thư Mục Tinh Gọn (Modular & Feature-Oriented)

Không chia quá nhiều tầng trừu tượng thừa. Gom theo đúng luồng chức năng thực tế:

```text
src/
├── config/                  # Mọi hằng số cấu hình (Sửa 1 chỗ áp dụng toàn app)
│   ├── app.config.ts        # Ngưỡng thuế (200tr, 1.5%), giới hạn Queue, Domain
│   └── ui.config.ts         # Thông số Camera, tốc độ Gallery & Shorts Slideshow
├── styles/
│   └── tokens.css           # Biến CSS Design System dùng chung
├── schemas/                 # SINGLE SOURCE OF TRUTH (Zod Schemas)
│   ├── category.schema.ts   # Định nghĩa khuôn thuộc tính & góc chụp chuẩn
│   └── product.schema.ts    # Validate chung cho: AI JSON Output + API + Dynamic Form
├── lib/                     # Adapter kết nối hạ tầng (Mỏng, không chứa logic nghiệp vụ)
│   ├── supabase/            # Client, Server, Admin (Service Role) clients
│   ├── gemini.ts            # Wrapper gọi Gemini 2.5 Flash Structured Output
│   └── inngest.ts           # Khởi tạo hàng đợi Background Queue
├── services/                # Pure Business Logic (Dễ đọc, dễ test, tái sử dụng)
│   ├── ai-analyzer.ts       # Phân loại, Upsert Schema, định giá, tìm góc ảnh thiếu
│   ├── finance.ts           # Tính doanh thu, ước tính thuế (0 side-effects)
│   └── auto-reply.ts        # Tìm sản phẩm trong DB & sinh câu trả lời Fanpage
├── components/
│   ├── ui/                  # 7 UI Primitives dùng chung (SlideshowEngine, InfoTrigger...)
│   └── features/            # Component ghép nối theo 4 phân hệ:
│       ├── camera/          # Locket Viewfinder, nén ảnh WebP client, Queue badge
│       ├── storefront/      # Gallery Card & Shorts 9:16 Vertical Player
│       ├── inventory/       # Dynamic Form theo Schema, nút Đã bán, Auto-Card
│       └── dashboard/       # Thống kê doanh thu/thuế + Kết nối Fanpage
└── app/                     # Next.js App Router (Chỉ làm nhiệm vụ Routing & Auth mỏng)
    ├── (seller)/            # Màn hình Camera (/), Kho & Thống kê (/dashboard)
    ├── [username]/          # Public Storefront: Gallery & Shorts Feed
    └── api/                 # Inngest Queue endpoint & Messenger Webhook
```

---

## 2. 4 Nguyên Tắc Chống Trùng Lặp (Deduplication Rules)

### 1. Một Schema Dùng Cho 4 Tầng (Zero Type Duplication)
Không khai báo lại `interface` thủ công ở Frontend, Backend và AI Prompt. Định nghĩa **1 Zod Schema duy nhất** trong `src/schemas/`:
- Sinh tự động kiểu TypeScript (`z.infer<typeof ProductAnalysisSchema>`).
- Truyền trực tiếp sang `responseSchema` của Gemini API để ép AI trả về đúng định dạng JSON.
- Validate dữ liệu đầu vào tại API / Queue Worker.
- Dùng `category_schemas.attribute_definitions` để tự động render Form chỉnh sửa trên UI (không viết form riêng cho Máy ảnh, Giày dép, Điện thoại...).

### 2. Dùng Chung Engine Trình Chiếu Ảnh (`SlideshowEngine`)
Cả **Gallery Hover Preview** lẫn **Shorts/Reels Video Slideshow** thực chất đều là bộ máy tuần tự hóa mảng ảnh kèm bộ đếm thời gian và preload ảnh kế tiếp:
- Viết duy nhất 1 hook `useImagePlayback(images, intervalMs, onComplete)` và 1 component `<SlideshowEngine mode="card" | "reels" />`.
- Loại bỏ hoàn toàn việc viết 2 bộ timer, 2 bộ xử lý sự kiện touch/pause riêng biệt.

### 3. Dùng Chung Helper Liên Hệ & Chia Sẻ (`src/lib/links.ts`)
Mọi nút liên hệ Zalo, Messenger, Copy bài đăng đều gọi qua 1 hàm thuần (pure function):
- `buildZaloDeepLink(phone, product)`
- `buildMessengerLink(pageOrUser, product)`
- `buildSharePayload(product)`

### 4. Thin Controllers, Pure Services
- File `route.ts` hoặc Server Action không được vượt quá **35 dòng**: chỉ xác thực user -> validate input bằng Zod -> gọi hàm trong `src/services/` -> trả kết quả.
- Logic tính thuế, gộp Schema, format bài viết nằm trong hàm thuần (Pure Functions) không phụ thuộc React hay HTTP Request.

---

## 3. Tiêu Chuẩn Clean Code Bắt Buộc

- **Giới hạn kích thước file:** Mỗi component UI tối đa **150–180 dòng**. Nếu dài hơn, tách phần xử lý state sang custom hook (`useCameraCapture`, `useQueueRealtime`).
- **Strict TypeScript:** Bật `"strict": true`, cấm dùng `any`. Dữ liệu `JSONB` từ Database đọc lên phải đi qua hàm parse của Zod.
- **Không viết code dự phòng viển vông (YAGNI):** Không cài Redux, GraphQL hay ORM nặng nề. Dùng trực tiếp Supabase typed client + React Server Components + Local/Realtime state gọn nhẹ.
- **Xử lý lỗi nhất quán:** Mọi tác vụ bất đồng bộ (Upload, AI Queue, Webhook) trả về cấu trúc đồng nhất `{ ok: true, data } | { ok: false, errorCode, message }` để UI hiển thị Toast ngắn gọn, dễ hiểu.
- **Bảo mật từ gốc:** Biến môi trường nhạy cảm (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `FB_APP_SECRET`) tuyệt đối không có tiền tố `NEXT_PUBLIC_` và được kiểm tra kiểu ngay lúc khởi động qua `src/config/env.ts`.

---

## 4. Quy Chuẩn Git Workflow & GitOps

Mọi thay đổi trong dự án tuân thủ mô hình **Feature-Branch GitOps** và **Atomic Commits**:

```mermaid
flowchart LR
    M0(["main: init repo"]) --> D1["docs/project-specs\n(atomic docs commits)"]
    D1 --> M1(["main: merge --no-ff"])
    M1 --> F1["feat/foundation-and-db\n(tokens -> db -> auth)"]
    F1 -->|Check: lint + typecheck + build| M2(["main: merge --no-ff\n(GitOps Auto-Deploy)"])
```

### A. Chiến Lược Phân Nhánh Theo Tính Năng (Branching Strategy)
- **`main` (Protected / Production Truth):** Luôn ở trạng thái build thành công (`typecheck + lint + build` pass 100%). Trong mô hình GitOps (Vercel + Supabase), mỗi lần merge vào `main` đại diện cho một bản phát hành Production ổn định.
- **Nhánh tính năng ngắn hạn (Short-lived Branches):** Tuyệt đối không code trực tiếp trên `main`. Mỗi tính năng/hạng mục tách nhánh riêng từ `main`:
  - `feat/<ten-tinh-nang>`: Phát triển chức năng mới (VD: `feat/design-system`, `feat/locket-camera`, `feat/ai-queue`, `feat/shorts-feed`).
  - `fix/<ten-loi>`: Sửa lỗi cụ thể.
  - `docs/<noi-dung>`: Cập nhật tài liệu kiến trúc / ERD.
  - `chore/<hang-muc>`: Cấu hình hạ tầng, CI/CD, dependencies.
- **Preview & Merge (`--no-ff`):** Mỗi nhánh tính năng tương ứng một môi trường Preview độc lập; sau khi đạt tiêu chí nghiệm thu (DoD), merge vào `main` với cờ `--no-ff` để giữ nguyên lịch sử phân nhánh rõ ràng, dễ rollback trong 1 lệnh nếu cần.

### B. Quy Tắc Atomic Conventional Commits
- **Commit cho mỗi thay đổi có ý nghĩa:** Không gom cả ngày code vào 1 commit khổng lồ, cũng không commit code đang lỗi cú pháp. Mỗi đơn vị logic hoàn chỉnh (VD: *xong migration DB*, *xong component SlideshowEngine*, *xong service tính thuế*) phải được tạo 1 commit riêng biệt.
- **Định dạng thông điệp (Conventional Commits):**
  - `<type>(<scope>): <mô tả ngắn gọn, đúng trọng tâm>`
  - Ví dụ:
    - `feat(db): add category_schemas and products jsonb migration`
    - `feat(ui): implement shared SlideshowEngine for gallery and reels`
    - `feat(ai): add additive schema upsert worker with gemini flash`
- **Hạ tầng dưới dạng mã (Declarative GitOps):** Toàn bộ thay đổi Database (`supabase/migrations/*.sql`), cấu hình Queue, và biến Design System đều phải lưu thành file được quản lý phiên bản trong Git — không chỉnh sửa thủ công "chui" trên Dashboard mà không có file tương ứng trong repo.
