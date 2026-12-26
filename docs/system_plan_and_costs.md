# Kế Hoạch Hệ Thống, Chi Phí Vận Hành & Lộ Trình MVP 1 Tuần

---

## 1. Sơ Đồ Kiến Trúc & Luồng Hoạt Động

### A. Kiến Trúc Hệ Thống Tổng Thể
```mermaid
flowchart LR
    subgraph Client ["Giao Diện Mobile-First PWA (Next.js)"]
        Seller["Người Bán (Locket Camera & Dashboard)"]
        Buyer["Người Mua (Gallery Grid & Shorts Slideshow)"]
    end

    subgraph Backend ["Next.js API & Async Queue"]
        UploadAPI["API Nhận Ảnh Nhanh"]
        JobQueue[["Hàng Đợi Xử Lý Ngầm (Inngest / Queue Worker)"]]
        Notify["Web Push & Supabase Realtime"]
        StatsAPI["Thống Kê & Tính Thuế"]
        WebhookAPI["Webhook Auto-Reply"]
    end

    subgraph External ["Dịch Vụ Đám Mây & AI"]
        Storage["Cloudflare R2 / Supabase Storage"]
        DB[("PostgreSQL + JSONB (Supabase)")]
        AIVision["Gemini 2.5 Flash (Vision + Schema + Copy)"]
        SearchPrice["Google Search Grounding"]
        FBZalo["Facebook Messenger API / Zalo Link"]
    end

    Seller -->|Chụp / Chọn loạt ảnh| UploadAPI
    UploadAPI -->|Lưu ảnh nén & Trả về ngay| Storage
    UploadAPI -->|Đẩy job phân tích| JobQueue
    JobQueue -->|Phân tích & Upsert Schema| AIVision
    JobQueue -->|Tham chiếu giá 2nd| SearchPrice
    JobQueue -->|Cập nhật trạng thái Ready| DB
    JobQueue -->|Bắn thông báo + Link chia sẻ| Notify
    Notify -.->|Toast / Push Notification| Seller

    Buyer -->|Xem link shop| DB
    Buyer -->|Click liên hệ| FBZalo
    FBZalo <-->|Tin nhắn khách| WebhookAPI
    WebhookAPI <-->|Kiểm tra tồn kho & Trả lời| DB
    WebhookAPI <-->|Sinh câu trả lời tự nhiên| AIVision
    Seller -->|Bấm Đã Bán| StatsAPI
    StatsAPI --> DB
```

### B. Quy Trinh Hoạt Động Từ Lúc Chụp Ảnh Đến Khi Bán Xong
```mermaid
sequenceDiagram
    actor S as Người Bán
    participant App as Web App (Storefront)
    participant AI as AI Vision & Định Giá
    actor B as Người Mua
    participant Chat as FB Messenger / Zalo

    S->>App: 1. Chụp trực tiếp (Locket UI) hoặc chọn loạt ảnh -> Đẩy vào Queue
    App-->>S: 2. Giải phóng màn hình ngay (có thể chụp tiếp món khác)
    App->>AI: 3. [Worker chạy ngầm] Nhận diện loại đồ & Load/Upsert category_schemas
    AI-->>App: 4. Trả JSON (Thuộc tính chuẩn, Tình trạng %, Giá gợi ý, Bài đăng, Góc chụp thiếu)
    App-->>S: 5. Bắn Thông báo (Web Push / Toast) kèm Link sản phẩm để chia sẻ ngay
    opt Nếu có gợi ý góc chụp thiếu & Người bán muốn bổ sung
        S->>App: 5b. Chụp bù 1 chạm -> Queue tự cập nhật lại thuộc tính/giá
    end
    S->>Chat: 6. Chia sẻ Link Storefront + Copy bài đăng lên MXH
    B->>App: 7. Mở Gallery Storefront (Hover/chạm preview chuỗi ảnh)
    B->>App: 8. Xem chi tiết dạng Shorts/Reels (Video Slideshow -> Hết ảnh tự trượt sang bài kế)
    B->>Chat: 9. Bấm nút Liên hệ ngay trên màn hình Reels (Messenger/Zalo)
    Chat->>App: 10. (Nếu Fanpage) Webhook hỏi thông số / món đồ còn không?
    App-->>Chat: 11. Bot đọc JSON thuộc tính từ DB tự trả lời chi tiết
    S-->>B: 12. Thương lượng riêng, thanh toán & gửi hàng
    S->>App: 13. Bấm "Đã bán" (nhập giá chốt thực)
    App->>App: 14. Đổi nhãn SOLD + Cộng doanh thu & ước tính thuế
```

### C. Thiết Kế Database Cho Thuộc Tính Động (PostgreSQL + JSONB)

Để hỗ trợ **mọi loại đồ cũ** mà vẫn đảm bảo **tất cả các hãng trong cùng một loại đồ dùng chung một bộ thuộc tính đồng nhất** (và có thể mở rộng/upsert liên tục không cần sửa code DB), sử dụng mô hình **Registry Schema + JSONB**:

```mermaid
erDiagram
    USERS ||--o{ PRODUCTS : owns
    CATEGORY_SCHEMAS ||--o{ PRODUCTS : standardizes

    CATEGORY_SCHEMAS {
        string slug PK "VD: digital-camera, sneakers"
        string display_name "VD: Máy ảnh kỹ thuật số"
        jsonb attribute_definitions "Danh sách key chuẩn: [{key, label, type, options}]"
        jsonb recommended_shots "Checklist góc chụp chuẩn: [{id, label, reason}]"
        int version "Phiên bản schema"
        timestamp updated_at
    }

    PRODUCTS {
        uuid id PK
        uuid user_id FK
        string category_slug FK "Liên kết tới category_schemas"
        string title "Tên sản phẩm"
        string brand "Thương hiệu (Sony, Canon, Nike...)"
        int condition_percent "Độ mới (VD: 95)"
        text condition_notes "Chi tiết trầy xước/ngoại hình"
        jsonb attributes "Dữ liệu theo đúng schema: {sensor: 'APS-C', mount: 'E-mount'...}"
        numeric suggested_price_min
        numeric suggested_price_max
        numeric final_sold_price
        string status "available | reserved | sold"
    }
```

**Quy tắc kiểm soát khi Upsert Schema để tránh "rác" thuộc tính:**
1. **Seed sẵn 15–20 danh mục đồ cũ phổ biến nhất** ngay Ngày 1 (Điện thoại, Laptop, Máy ảnh, Ống kính, Áo/Quần, Giày dép, Đồng hồ, Túi xách, Bàn phím cơ, Tai nghe, Đồ gia dụng, Sách, Nội thất...).
2. **Chuẩn hóa `slug` & `key` bằng tiếng Anh snake_case:** Ngăn tình trạng AI lúc tạo `may_anh`, lúc tạo `camera_kts` (dùng bước đối chiếu danh sách `category_schemas` hiện có trước; chỉ khi độ tương đồng thấp mới tạo `category_slug` mới).
3. **Merge không phá vỡ (Additive Upsert):** Khi cần bổ sung thuộc tính mới vào một Schema đã có, chỉ **thêm (append)** key mới vào `attribute_definitions` với cờ `optional: true`, tuyệt đối không xóa/đổi tên key cũ để các món đồ đã đăng trước đó vẫn hiển thị và lọc bình thường.

---

## 2. Lựa Chọn Công Nghệ (Tech Stack Tinh Gọn Cho MVP 1 Tuần)

> [!TIP]
> Ưu tiên hệ sinh thái **Serverless All-in-one** để không tốn thời gian dựng server, cấu hình hạ tầng phức tạp và tận dụng tối đa gói miễn phí (Free Tier).

- **Ứng dụng & Giao diện (Mobile-first UI):**
  - **Next.js (App Router) + Tailwind CSS + shadcn/ui + Framer Motion / Embla Carousel** (Xử lý mượt hiệu ứng vuốt dọc kiểu **YouTube Shorts / Reels**, hiệu ứng chuyển ảnh Slideshow tự động chuyển bài và Gallery hover cycling).
  - **Hệ thống Design Token chặt chẽ:** Font chữ đồng nhất (*Be Vietnam Pro* / *Plus Jakarta Sans*), thang chữ chuẩn `>=16px` cho body, hệ lưới 8pt không thừa khoảng trắng, vùng chạm chuẩn di động (`>=44px`).
- **Hàng đợi xử lý AI & Thông báo (Async Queue & Notification):**
  - **Inngest** (hoặc **Trigger.dev / Upstash QStash** - có gói Free rộng rãi cho Serverless Next.js): Xử lý hàng đợi tuần tự/song song khi người dùng chụp hoặc chọn nhiều sản phẩm liên tiếp, tự động retry nếu mạng chập chờn.
  - **Supabase Realtime + Web Push API (Service Worker):** Bắn thông báo kèm Link chia sẻ ngay khi job trong Queue hoàn tất (kể cả khi người dùng đã chuyển sang tab khác).
- **Cơ sở dữ liệu & Đăng nhập:** **Supabase** (PostgreSQL + `JSONB` + Google/Facebook Auth).
- **Lưu trữ & Tối ưu hình ảnh:** **Cloudflare R2** hoặc **Supabase Storage** (kết hợp nén ảnh WebP ngay trên trình duyệt phía người dùng trước khi upload để tiết kiệm 80% băng thông và tăng tốc AI).
- **Trí tuệ nhân tạo (Vision + Định giá + Viết bài + Chatbot):** **Google Gemini 2.5 Flash API** (Xử lý đa ảnh cực nhanh, hỗ trợ *Structured JSON Output* chính xác và *Google Search Grounding* để tra giá thị trường đồ cũ tại Việt Nam theo thời gian thực với chi phí rẻ nhất hiện nay).
- **Tích hợp Nhắn tin:**
  - **Facebook:** Meta Graph API (Messenger Webhook cho Fanpage).
  - **Zalo:** Dùng Deep-link `https://zalo.me/<sdt>` cho cá nhân (Zalo chặn bot tự động trên tài khoản cá nhân; Zalo OA Webhook sẽ mở rộng ở giai đoạn 2 cho hộ kinh doanh có giấy phép).
- **Hosting:** **Vercel** (CI/CD tự động, CDN toàn cầu tốc độ cao).

---

## 3. Kế Hoạch Hoàn Thành MVP Trong 7 Ngày

| Ngày | Hạng Mục Triển Khai | Kết Quả Đầu Ra (Deliverable) |
| :--- | :--- | :--- |
| **Ngày 1** | Design System, PWA & DB | Thiết lập Design Tokens (Font, màu sắc, 8pt spacing), PWA Service Worker. Dựng bảng `users`, `category_schemas`, `products` (thêm trạng thái queue `queued/processing/ready`) trên Supabase. |
| **Ngày 2** | Locket Camera & AI Queue | Màn hình Camera Locket-style + chọn hàng loạt ảnh từ thư viện. Tích hợp **Inngest Queue** chạy ngầm Gemini Vision (Schema Upsert + gợi ý góc chụp thiếu + định giá) & bắn Realtime/Web Push kèm Link chia sẻ khi xong. |
| **Ngày 3** | Gallery & Shorts Slideshow | Trang Storefront dạng **Gallery** (hover/chạm đổi ảnh liên hoàn) và chế độ xem chi tiết dạng **YouTube Shorts / Reels** (ảnh tự chạy video slideshow -> hết ảnh tự trượt qua bài kế tiếp, overlay thông tin & CTA tinh gọn). |
| **Ngày 4** | Luồng Chốt Đơn & Tài Chính | Chức năng chuyển đổi trạng thái (*Đang bán / Giữ hàng / Đã bán*), nhập giá thực thu. Dashboard tính doanh thu tháng/năm & công cụ ước tính thuế tham khảo + xuất CSV. |
| **Ngày 5** | Kết nối MXH & Auto-Reply | Nút Deep-link chuyển hướng Zalo/Messenger kèm tin nhắn mẫu. Tích hợp Webhook Facebook Fanpage để AI tự trả lời khách hỏi thông tin & tồn kho sản phẩm. |
| **Ngày 6** | Tối ưu UX & Tính năng nhẹ | Bổ sung gắn nhãn giá/tình trạng tự động lên ảnh (Watermark tag), kiểm thử giao diện di động, xử lý lỗi (ảnh mờ, AI timeout, rate-limit). |
| **Ngày 7** | Triển khai & Go-Live | Deploy lên Vercel gắn tên miền riêng, cấu hình Meta App Live Mode (Privacy Policy URL để Facebook cho phép chạy Webhook), test thực tế toàn bộ luồng. |

---

## 4. Outline Chi Phí Vận Hành Dự Kiến (Hàng Tháng)

### Giai Đoạn 1: MVP & Thử Nghiệm (0 – 500 Người Dùng, ~3.000 sản phẩm/tháng)
- **Hosting (Vercel Hobby/Free):** `$0`
- **Database & Auth (Supabase Free Tier - 500MB DB):** `$0`
- **Lưu trữ ảnh (Cloudflare R2 - Miễn phí 10GB đầu & miễn phí băng thông tải ảnh):** `$0`
- **Hàng đợi xử lý ngầm (Inngest Free Tier - 50.000 runs/tháng):** `$0`
- **AI API (Gemini 2.5 Flash - Phân tích ~3.000 bộ ảnh + trả lời chat):** `~$3 – $8 / tháng` (~80.000 – 200.000 VNĐ)
- **Tên miền (.vn hoặc .com):** `~$1 / tháng` (~250.000 – 350.000 VNĐ/năm)
- **Tổng chi phí vận hành MVP:** **~100.000 – 250.000 VNĐ / tháng**

### Giai Đoạn 2: Tăng Trưởng (2.000 – 5.000 Người Dùng, ~30.000 sản phẩm/tháng)
- **Vercel Pro + Supabase Pro:** `$45 / tháng`
- **Cloudflare R2 (Lưu trữ ~50GB ảnh nén):** `~$1 – $2 / tháng`
- **AI API + Search API định giá:** `~$30 – $60 / tháng`
- **Tổng chi phí mở rộng:** **~$80 – $110 / tháng (~2 – 2.8 triệu VNĐ / tháng)**

> [!IMPORTANT]
> **Kiểm soát chi phí AI:** Giới hạn mỗi tài khoản miễn phí phân tích tối đa **5–10 sản phẩm/ngày** và nén ảnh xuống kích thước tối đa `1024px` trước khi gửi lên AI giúp giữ chi phí cố định ở mức cực thấp và chống spam API.


---

## 5. Tính Toán Lại Chi Phí Vận Hành V2 (Inventory OS + Vector Search + Chat AI) & Định Giá Subscription

### A. Đơn giá biến phí (Variable Cost / COGS) theo tính năng mới
*(Tỉ giá tham chiếu: 1 USD ≈ 25.500 VNĐ; Model chính: `gemini-3.5-flash-lite` + `gemini-embedding-001` 768 chiều + Google Search Grounding)*

| Tác vụ AI / Hệ thống | Ước tính chi phí / lượt | Ghi chú |
| :--- | :--- | :--- |
| **Phân tích ảnh 1 món / Nhóm + Đo kích thước (không Web Search)** | ~15 – 25 VNĐ | ~1.500 input + ~1.000 output tokens |
| **Phân tích ảnh / Tra giá có Google Search Grounding** | **~900 VNĐ** (`$0.035`) | Chi phí lớn nhất sau khi vượt Free Tier 1.500 lượt/ngày |
| **Sinh Vector Embedding (`pgvector` 768 chiều)** | ~0.3 VNĐ | Gần như miễn phí, lưu trực tiếp trên Supabase |
| **Trợ lý Chat Điều hành Kho (1 lượt hội thoại)** | ~25 – 40 VNĐ | Kèm snapshot kho + Tool/Command JSON |
| **Tìm kiếm bằng Hình ảnh 2 pha (Vector + Vision Verify)** | ~50 – 75 VNĐ | 2 lượt Vision nhỏ + 1 lượt Embedding |
| **OCR Biên lai nhập hàng + Phân bổ giá vốn** | ~40 – 60 VNĐ | 1 lượt Vision đọc hóa đơn |

### B. Chi phí hạ tầng cố định (Fixed Infra) khi scale (> 500 user)
- **Vercel Pro:** `$20 / tháng` (~510.000 VNĐ)
- **Supabase Pro (PostgreSQL + `pgvector` HNSW + 8GB DB + 100GB Storage):** `$25 / tháng` (~640.000 VNĐ)
- **Tổng cố định:** **~1.150.000 VNĐ / tháng**

### C. Bảng Giá Subscription Cập Nhật & Biên Lợi Nhuận Gộp (Unit Economics)

| Gói | Giá cũ | **Giá mới (V2)** | Hạn mức & Tính năng chính | COGS ước tính / user / tháng | Biên lãi gộp |
| :--- | :---: | :---: | :--- | :---: | :---: |
| **Free** | 0đ | **0đ** | 10 món/tháng, Kho riêng, Đồ thị Tri thức, AI cơ bản (không Web Search/Chat) | ~500 VNĐ | Phễu thu hút user |
| **Cá nhân** | 49.000đ | **79.000đ / tháng** | 60 món/tháng, Trợ lý Chat Kho, Tìm bằng ảnh Vector, Web Search + Biểu đồ giá (5–10 nguồn), Đo kích thước & Chiến lược giá | ~25.000 – 35.000 VNĐ | **~55% – 68%** |
| **Shop 2hand Pro** | 129.000đ | **199.000đ / tháng** | 250 món/tháng, Toàn bộ Cá nhân + **OCR Biên lai & Chia giá vốn**, **Mật khẩu Bảo mật Kho**, Báo cáo Lãi/Lỗ, Auto-Reply Fanpage & Xuất CSV thuế | ~75.000 – 95.000 VNĐ | **~52% – 62%** |

> [!TIP]
> **Điểm hòa vốn hạ tầng (Break-even):** Chỉ cần **~12 khách hàng gói Shop Pro** (hoặc **~25 khách gói Cá nhân**) là đủ chi trả toàn bộ hạ tầng cố định Vercel Pro + Supabase Pro (~1.15 triệu/tháng), đồng thời vẫn giữ biên lợi nhuận gộp >52% ngay cả khi hết hạn mức Google Search miễn phí.
