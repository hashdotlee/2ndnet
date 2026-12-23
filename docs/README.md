# Tài Liệu Dự Án: AI Secondhand Storefront (PWA)

Bộ tài liệu thiết kế toàn diện, tinh gọn và đóng vai trò **Single Source of Truth** trước khi triển khai mã nguồn.

---

## Danh Mục Tài Liệu (`/docs`)

| Thứ tự | File Tài Liệu | Nội Dung Trọng Tâm |
| :---: | :--- | :--- |
| **01** | [product_requirements.md](./product_requirements.md) | **Đặc tả yêu cầu sản phẩm (PRD):** Tính năng cốt lõi, cơ chế thuộc tính động đa ngành hàng, gợi ý góc chụp thiếu, chuẩn UI tối giản (`ⓘ`) và 3 luồng người dùng. |
| **02** | [system_plan_and_costs.md](./system_plan_and_costs.md) | **Tổng quan hệ thống & Chi phí:** Kiến trúc Serverless + Queue tổng thể, lựa chọn công nghệ, lộ trình 7 ngày và bài toán kiểm soát chi phí vận hành. |
| **03** | [design_system.md](./design_system.md) | **Design System & Cấu hình giao diện:** Hệ biến `tokens.css` & `ui.config.ts` chỉnh sửa 1 nơi, hệ lưới 8pt, quy chuẩn chữ `>=16px`, 7 UI Primitives dùng chung cho Locket Camera, Gallery & Shorts Slideshow. |
| **04** | [database_erd.md](./database_erd.md) | **Thiết kế Database & ERD:** Sơ đồ ERD, SQL DDL đầy đủ cho PostgreSQL + `JSONB`, cấu trúc `category_schemas` (Additive Upsert), chỉ mục GIN/B-Tree và chính sách bảo mật RLS. |
| **05** | [architecture_and_clean_code.md](./architecture_and_clean_code.md) | **Kiến trúc mã nguồn & Clean Code:** Cấu trúc thư mục tinh gọn, 4 nguyên tắc chống lặp code (1 Zod Schema cho 4 tầng, 1 `SlideshowEngine` cho cả Gallery & Reels) và quy chuẩn chất lượng. |
| **06** | [build_plan.md](./build_plan.md) | **Kế hoạch xây dựng kỹ thuật:** Chia 6 giai đoạn thực thi dọc (Vertical Slices) kèm phụ thuộc, đầu việc chi tiết và tiêu chí nghiệm thu (Definition of Done). |

---

## Tóm Tắt Các Quyết Định Kỹ Thuật Cốt Lõi

- **Nền tảng:** Next.js App Router (Mobile-first PWA) + TypeScript Strict + Tailwind CSS.
- **Dữ liệu & Bảo mật:** Supabase (PostgreSQL + `JSONB` GIN Index + Auth + Realtime + Storage/R2 + RLS).
- **AI & Hàng đợi ngầm:** Gemini 2.5 Flash (Structured JSON + Search Grounding) chạy qua Inngest Background Queue + Web Push Notification.
- **Nguyên tắc vàng khi code:** Không hardcode UI token, không lặp lại định nghĩa kiểu dữ liệu, không hiển thị chữ hướng dẫn tràn lan (luôn ẩn sau nút `ⓘ`).
