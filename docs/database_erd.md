# Database ERD & Schema Specification (PostgreSQL + JSONB)

> **Mục tiêu thiết kế:** Chuẩn hóa thuộc tính theo danh mục (`category_schemas`) kết hợp `JSONB` tốc độ cao trên Supabase PostgreSQL. Đảm bảo **0 lệnh JOIN phức tạp** khi người mua lướt Storefront/Shorts và dễ dàng mở rộng mọi loại đồ cũ mà không cần sửa cấu trúc bảng.

---

## 1. Sơ Đồ Thực Thể Liên Kết (ERD)

```mermaid
erDiagram
    PROFILES ||--o{ PRODUCTS : "sở hữu"
    PROFILES ||--o{ BUNDLES : "gom combo"
    PROFILES ||--o{ FANPAGE_CONNECTIONS : "kết nối auto-reply"
    CATEGORY_SCHEMAS ||--o{ PRODUCTS : "chuẩn hóa thuộc tính"
    BUNDLES |o--o{ PRODUCTS : "chứa (tùy chọn)"

    PROFILES {
        uuid id PK "Tham chiếu auth.users.id"
        text username UK "Slug gian hàng: app.vn/username"
        text display_name
        text avatar_url
        text zalo_phone "Dùng tạo link zalo.me/sdt"
        text messenger_link "Username FB hoặc Page"
        bigint tax_threshold_vnd "Mặc định 200000000 (cấu hình được)"
        timestamptz created_at
    }

    CATEGORY_SCHEMAS {
        text slug PK "VD: digital-camera, sneakers"
        text display_name "VD: Máy ảnh kỹ thuật số"
        jsonb attribute_definitions "Khuôn thuộc tính chuẩn"
        jsonb recommended_shots "Checklist góc chụp quan trọng"
        int version "Tăng khi additive upsert"
        timestamptz updated_at
    }

    PRODUCTS {
        uuid id PK
        uuid seller_id FK
        text category_slug FK
        uuid bundle_id FK "Nullable - Gom Pass Combo"
        text queue_status "queued | processing | ready | failed"
        text sale_status "available | reserved | sold"
        text title
        text brand
        smallint condition_percent "0 - 100"
        text condition_notes "Mô tả ngoại hình/vết trầy"
        jsonb images "Mảng ảnh đã sắp xếp [{url, path, angle}]"
        jsonb attributes "Dữ liệu khớp với category_schemas"
        jsonb missing_shots "Gợi ý góc chụp còn thiếu (nếu có)"
        bigint suggested_price_min
        bigint suggested_price_max
        bigint listed_price "Giá đăng bán"
        bigint sold_price "Giá chốt thực tế"
        text ai_caption "Bài đăng MXH tạo sẵn"
        timestamptz sold_at
        timestamptz created_at
        timestamptz updated_at
    }

    BUNDLES {
        uuid id PK
        uuid seller_id FK
        text slug UK
        text title "VD: Combo dọn bàn làm việc"
        bigint bundle_price
        boolean is_active
        timestamptz created_at
    }

    FANPAGE_CONNECTIONS {
        uuid id PK
        uuid seller_id FK
        text page_id UK "Facebook Page ID"
        text page_name
        text access_token_encrypted "Chỉ đọc từ Server/Webhook"
        boolean auto_reply_enabled
        timestamptz updated_at
    }
```

---

## 2. Cấu Trúc Chi Tiết Các Trường `JSONB`

Định nghĩa chặt chẽ bằng **Zod Schema** ở tầng code để dữ liệu `JSONB` luôn đồng nhất 100%:

### A. `category_schemas.attribute_definitions` & `recommended_shots`
Ví dụ bản ghi cho danh mục `digital-camera` (áp dụng chung cho mọi hãng Sony, Canon, Fujifilm, Nikon...):
```json
{
  "slug": "digital-camera",
  "display_name": "Máy ảnh kỹ thuật số",
  "attribute_definitions": [
    { "key": "sensor_type", "label": "Cảm biến", "type": "select", "options": ["Full-frame", "APS-C", "M4/3", "Compact"], "priority": 1 },
    { "key": "lens_mount", "label": "Ngàm ống kính", "type": "text", "priority": 2 },
    { "key": "shutter_count", "label": "Số shot (ước tính)", "type": "text", "priority": 3 },
    { "key": "included_accessories", "label": "Phụ kiện kèm theo", "type": "tags", "priority": 4 }
  ],
  "recommended_shots": [
    { "id": "front_sensor", "label": "Mặt trước / Cảm biến", "reason": "Kiểm tra bụi xước ngàm và cảm biến" },
    { "id": "screen_on", "label": "Màn hình bật sáng", "reason": "Xác nhận màn không tối góc hay sọc" },
    { "id": "bottom_serial", "label": "Đáy máy & Tem Serial", "reason": "Tăng độ tin cậy nguồn gốc và kiểm tra cấn móp" }
  ]
}
```

### B. `products.attributes`, `products.images` & `products.missing_shots`
```json
{
  "images": [
    { "id": "img_1", "path": "u1/p1/01.webp", "url": "https://cdn.../01.webp", "shot_id": "front_sensor" },
    { "id": "img_2", "path": "u1/p1/02.webp", "url": "https://cdn.../02.webp", "shot_id": "screen_on" }
  ],
  "attributes": {
    "sensor_type": "APS-C",
    "lens_mount": "Sony E-mount",
    "shutter_count": "~8.000 shots",
    "included_accessories": ["Pin zin", "Sạc", "Dây đeo"]
  },
  "missing_shots": [
    { "id": "bottom_serial", "label": "Đáy máy & Tem Serial", "reason": "Chụp thêm giúp khách dễ chốt nhanh hơn" }
  ]
}
```

---

## 3. SQL DDL Chuẩn Hóa & Chỉ Mục Hiệu Năng (Indexes)

```sql
-- 1. Bảng khuôn thuộc tính danh mục
CREATE TABLE category_schemas (
  slug TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$'),
  display_name TEXT NOT NULL,
  attribute_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_shots JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Bảng hồ sơ người bán
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9._-]{3,30}$'),
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  zalo_phone TEXT,
  messenger_link TEXT,
  tax_threshold_vnd BIGINT NOT NULL DEFAULT 200000000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Bảng combo thanh lý
CREATE TABLE bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  bundle_price BIGINT NOT NULL CHECK (bundle_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Bảng sản phẩm trung tâm
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_slug TEXT REFERENCES category_schemas(slug),
  bundle_id UUID REFERENCES bundles(id) ON DELETE SET NULL,
  queue_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (queue_status IN ('queued', 'processing', 'ready', 'failed')),
  sale_status TEXT NOT NULL DEFAULT 'available'
    CHECK (sale_status IN ('available', 'reserved', 'sold')),
  title TEXT,
  brand TEXT,
  condition_percent SMALLINT CHECK (condition_percent BETWEEN 0 AND 100),
  condition_notes TEXT,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  missing_shots JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_price_min BIGINT,
  suggested_price_max BIGINT,
  listed_price BIGINT,
  sold_price BIGINT,
  ai_caption TEXT,
  sold_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Bảng kết nối Fanpage Auto-Reply
CREATE TABLE fanpage_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  page_id TEXT UNIQUE NOT NULL,
  page_name TEXT NOT NULL,
  access_token_encrypted TEXT NOT NULL,
  auto_reply_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- CHỈ MỤC TỐI ƯU TỐC ĐỘ (INDEXES)
-- Load Gallery & Shorts Feed theo người bán dưới 10ms
CREATE INDEX idx_products_storefront ON products (seller_id, sale_status, created_at DESC)
  WHERE queue_status = 'ready';

-- Tìm kiếm & lọc theo thuộc tính động trong JSONB
CREATE INDEX idx_products_attributes_gin ON products USING GIN (attributes jsonb_path_ops);

-- Thống kê doanh thu & tính thuế theo năm của người bán
CREATE INDEX idx_products_finance ON products (seller_id, sold_at)
  WHERE sale_status = 'sold';
```

---

## 4. Quy Tắc Upsert Schema An Toàn & Bảo Mật RLS

### Cơ chế Additive Schema Upsert (Không phá vỡ dữ liệu cũ)
- **Hàm RPC `upsert_category_schema`:** Khi AI phát hiện loại đồ mới hoặc thuộc tính mới cần bổ sung:
  1. Nếu `slug` chưa tồn tại -> `INSERT` mới hoàn toàn.
  2. Nếu `slug` đã tồn tại -> Chỉ nối thêm (`merge by key`) các phần tử có `key` chưa xuất hiện vào mảng `attribute_definitions`, tăng `version + 1`. Không bao giờ xóa hoặc đổi tên `key` đã có.

### Chính sách Row Level Security (RLS trên Supabase)
- **`profiles`:** Public được `SELECT` các trường hiển thị gian hàng; chỉ chủ tài khoản (`auth.uid() = id`) được `UPDATE`.
- **`category_schemas`:** Public được `SELECT`; chỉ `service_role` (Background Queue Worker) được phép `INSERT / UPDATE` để chống người dùng phá khuôn chung.
- **`products`:**
  - Public chỉ được `SELECT` các dòng có `queue_status = 'ready'`.
  - Chủ sở hữu (`auth.uid() = seller_id`) có toàn quyền `SELECT / INSERT / UPDATE / DELETE` (bao gồm cả các món đang `queued` hoặc `processing`).
- **`fanpage_connections`:** Cấm hoàn toàn Public. Chỉ chủ sở hữu xem trạng thái kết nối và `service_role` đọc `access_token_encrypted` khi xử lý Webhook.
