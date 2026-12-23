# Đặc Tả Yêu Cầu Sản Phẩm (PRD): AI Storefront Đồ 2nd

> [!NOTE]
> **Triết lý sản phẩm:** Tinh gọn tuyệt đối. Người bán chỉ cần **Tải ảnh lên -> Chia sẻ link -> Bấm "Đã bán"**. Hệ thống đóng vai trò là công cụ quản lý kho cá nhân, định giá AI và trang trưng bày (Bio Storefront), không can thiệp thanh toán hay vận chuyển.

---

## 1. Đối Tượng, Phạm Vi & Nền Tảng
- **Nền tảng triển khai:** **Mobile-first Web App (PWA)** — người bán dùng mượt như app trên điện thoại (chụp ảnh trực tiếp, lưu ra màn hình chính), người mua mở link xem ngay không cần cài đặt.
- **Phạm vi ngành hàng:** **Đa ngành hàng (tất cả các loại đồ cũ nói chung)** — từ máy ảnh, điện thoại, đồ gia dụng đến quần áo, giày dép, sách, nội thất...
- **Người bán (Seller):** Cá nhân thanh lý đồ cũ đa dạng, chủ shop 2nd nhỏ lẻ bán trên Facebook, Zalo, Threads, Instagram.
- **Người mua (Buyer):** Xem gian hàng qua link chia sẻ, lọc/tìm đồ theo đúng thuộc tính chuyên biệt của từng loại mặt hàng, liên hệ trực tiếp để chốt đơn.

---

## 2. Chức Năng Cốt Lõi (Core Features)

### A. Điều Hướng Kiểu TikTok, Màn Hình Chụp (`+`) & Hàng Đợi AI Queue
- **Trang chủ mặc định kiểu TikTok (`/`):**
  - Mở PWA lên là vào thẳng trang chính/gian hàng cá nhân của người dùng (lưới sản phẩm đang bán/đang xử lý, gọn đẹp) kèm thanh điều hướng dưới cùng có nút **`+`** ở chính giữa.
  - Bấm vào nút **`+`** trên menu mới mở màn hình chụp kiểu Locket (`/capture`) hoặc chọn hàng loạt ảnh từ thư viện cho 1 sản phẩm.
  - Bấm **"Gửi"** xong là giải phóng màn hình ngay lập tức — người dùng có thể chụp tiếp món thứ 2, thứ 3 liên tục hoặc quay về trang chính mà **không cần đứng chờ AI chạy**.
- **Hàng đợi phân tích bất đồng bộ (Async AI Queue & Notification):**
  - Các bộ ảnh được đẩy vào hàng đợi xử lý ngầm (`Queued` -> `Analyzing` -> `Ready`).
  - Khi AI xử lý xong: Hiển thị **Thông báo đẩy (Web Push / In-app Toast Notification)** kèm nút **"Copy Link chia sẻ ngay"** hoặc bấm vào để xem/chỉnh sửa nhẹ nếu cần.
- **Cơ chế Dynamic Category Schema & Gợi ý góc chụp (Smart Photo Checklist):**
  - AI tự nhận diện `category_slug`, đối chiếu hoặc tự động **Upsert** bộ thuộc tính chuẩn (`category_schemas`) để mọi hãng trong cùng 1 loại đồ (VD: mọi dòng máy ảnh) đều có chung cấu trúc thông số đồng nhất.
  - Đánh giá độ mới (%), vết trầy xước và gợi ý nhẹ nhàng (Non-blocking) nếu thiếu góc ảnh quan trọng (VD: thiếu ảnh tem size, đáy máy, % pin) kèm nút **[+ Chụp bù 1 chạm]**.
  - Định giá dự kiến (Khoảng giá bay nhanh - Giá thị trường) và tự tạo nội dung mô tả bán hàng.

### B. Tạo Nội Dung Bán Hàng (AI Copywriting)
- Tự động viết sẵn bài đăng bán hàng hấp dẫn dựa trên thuộc tính & tình trạng (tùy chọn giọng văn: *lịch sự, ngắn gọn pass nhanh, hài hước*).
- Nút **"Copy bài viết + Tải bộ ảnh"** để người dùng dán nhanh lên Hội nhóm Facebook, Zalo, Threads.

### C. Gian Hàng Cá Nhân: Gallery Grid & Trình Xem Reels/Shorts
- **Chế độ Lưới Trưng Bày (Gallery Storefront - `app.vn/ten-shop`):**
  - Giao diện Gallery sang trọng, gọn gàng kèm thanh lọc nhanh theo danh mục, mức giá, tình trạng ("Đang bán" / "Đã bán").
  - **Hiệu ứng Live Preview:** Khi rê chuột (hover trên máy tính) hoặc nhấn giữ nhẹ / lướt vào vùng nhìn (trên điện thoại), thẻ sản phẩm tự động chuyển tiếp lần lượt qua các góc ảnh của món đồ kèm thanh chỉ báo tiến trình mượt mà.
- **Chế độ Xem Chi Tiết Dạng Video Ngắn (YouTube Shorts / Facebook Reels Style):**
  - Khi bấm vào 1 sản phẩm, mở chế độ **Full-screen Vertical Feed (9:16)**:
    - Các bức ảnh của món đồ tự động chạy như một **Video Slideshow** mượt mà (hiệu ứng chuyển cảnh Ken Burns nhẹ + thanh story progress bar trên đỉnh giống Instagram/Shorts, chạm trái/phải để lùi/tiến ảnh, nhấn giữ để tạm dừng soi kỹ vết trầy).
    - Khi phát hết toàn bộ các góc ảnh của bài hiện tại -> **Tự động trượt mượt (Auto-advance) sang sản phẩm tiếp theo** trong shop (người mua cũng có thể vuốt dọc lên/xuống bất cứ lúc nào để đổi bài như lướt Reels/Shorts).
    - Lớp phủ thông tin (Bottom & Side Overlay) tinh gọn, độ tương phản cao: Hiển thị Tên món, Giá, Badge Độ mới (VD: `95%`), các Tag thuộc tính chính, nút mở rộng đọc chi tiết mô tả và cụm nút nổi bật bên cạnh/dưới cùng: **"Chat Zalo"** / **"Chat Messenger"** / **"Chia sẻ"**.

---

### D. Quản Lý Trạng Thái & Thống Kê Tài Chính
- Nút bấm 1 chạm: **"Đánh dấu Đã bán"** (cho phép nhập lại giá chốt thực tế nếu có thương lượng).
- Dashboard cá nhân siêu gọn:
  - Tổng doanh thu, số món đã bán / tồn kho.
  - Tự động ước tính **mức thuế TNCN & GTGT dự kiến (1.5% nếu vượt ngưỡng miễn thuế theo quy định hộ/cá nhân kinh doanh)** kèm cảnh báo mốc doanh thu trong năm (chi tiết công thức & lưu ý pháp lý ẩn gọn trong icon `ⓘ Info`).
  - Xuất báo cáo tóm tắt theo tháng (CSV/PDF).

### E. Tự Động Trả Lời Tin Nhắn (Auto-Reply)
- Kết nối **Facebook Fanpage** (qua Messenger Webhook) và **Zalo OA** (dành cho shop chuyên nghiệp).
- Tự động trả lời các câu hỏi phổ biến dựa trên dữ liệu món đồ trong kho: *"Món này còn không?"*, *"Giá bao nhiêu?"*, *"Tình trạng thế nào?"*.
- *Lưu ý MVP 1 tuần:* Tập trung tích hợp **Facebook Fanpage Messenger** trước (dễ duyệt, miễn phí cho cá nhân), Zalo dùng Deep-link `zalo.me/<sdt>` kèm tin nhắn soạn sẵn để giữ sự tinh gọn.

---

## 3. Tiêu Chuẩn Thiết Kế Giao Diện (UI/UX Design Standards)
- **Phong cách chủ đạo:** Clean, Elegant, Mobile-first (tham chiếu sự tối giản, bo góc lớn của **Locket / Snapchat** cho màn hình chụp và bố cục tràn viền cuốn hút của **YouTube Shorts / Reels** cho màn hình xem hàng).
- **Nội dung tối thiểu & Ẩn hướng dẫn theo ngữ cảnh (Minimal Copy & Progressive Disclosure):**
  - Tuyệt đối **không hiển thị chữ giải thích, banner hướng dẫn hay gợi ý dài dòng tràn lan** trên màn hình làm rối mắt.
  - Màn hình mặc định chỉ giữ lại dữ liệu cốt lõi và nút hành động trực quan (Self-explanatory UI).
  - Mọi giải thích chuyên sâu, gợi ý góc chụp thiếu, công thức ước tính thuế hoặc hướng dẫn kết nối Fanpage đều được gom gọn vào các nút biểu tượng **`ⓘ` (Info)** tinh tế — chỉ hiển thị dạng Popover / Tooltip / Bottom-sheet gọn nhẹ **khi người dùng thực sự cần và chủ động hover hoặc chạm vào**.
- **Typography rõ ràng, không chữ li ti:**
  - Dùng 1 họ font Sans-serif hiện đại, hỗ trợ tiếng Việt sắc nét (VD: *Plus Jakarta Sans* hoặc *Be Vietnam Pro* kết hợp *Inter*).
  - Cỡ chữ nội dung cơ sở tối thiểu **`16px`** (không dùng chữ dưới `13px` cho bất kỳ thông tin quan trọng nào), phân cấp rõ độ đậm giữa Giá bán / Tiêu đề / Thuộc tính.
- **Không gian & Bố cục hợp lý (Zero Wasted Space):**
  - Tuân thủ hệ lưới **8pt Grid System** nghiêm ngặt; mật độ thông tin vừa vặn trên 1 khung hình điện thoại, không để khoảng trắng thừa vô nghĩa và mọi nút tương tác chính đều nằm trong **vùng ngón cái (Thumb-zone)** với diện tích chạm tối thiểu `44x44px`.
- **Hệ màu sắc đồng nhất:**
  - Tông nền tối sang trọng (**Sleek Dark / Charcoal `#0F0F12`**) cho màn hình Camera & Reels Slideshow để làm nổi bật ảnh sản phẩm; kết hợp hệ màu trung tính ấm/sáng đồng bộ và duy nhất **1 màu nhấn thương hiệu (Accent Color)** cho nút hành động chính (CTA).

---

## 4. Tính Năng Tiềm Năng Bổ Sung (Giữ Nguyên Sự Gọn Nhẹ)
- **Thẻ Ảnh Thông Minh (Auto-Card / Watermark):** Tự động gắn khung hoặc tag nhỏ ở góc ảnh ghi *[Tên món - Tình trạng 95% - Giá 250k]* để khi đăng lên Facebook khách nhìn ảnh là biết ngay thông tin.
- **Gom Món Thành "Pass Combo" (Bundle Link):** Chọn nhanh 3-5 món tạo thành 1 link thanh lý dọn nhà (VD: *"Dọn tủ cuối năm"*), tăng tỷ lệ bán chéo.
- **Nút "Giữ Hàng" (Đang Giao Dịch):** Trạng thái trung gian giữa *Đang bán* và *Đã bán* để tránh nhiều khách hỏi cùng lúc khi đang chờ chuyển khoản.
- **QR Code Gian Hàng:** Tạo mã QR để in dán tại chợ phiên đồ cũ (Flea Market / Garage Sale).

---

## 5. Các Luồng Hoạt Động Chính (User Flows)

### Luồng 1: Người Bán Chụp Liên Tục & Xử Lý Hàng Đợi (Locket-Style)
1. Mở app -> Vào thẳng màn hình Camera (như Locket) hoặc chọn nhanh hàng loạt ảnh từ thư viện cho 1 món đồ -> Bấm **"Đẩy vào hàng đợi"**.
2. Người bán có thể chụp tiếp món khác hoặc thoát app làm việc khác ngay; hệ thống Queue xử lý ngầm (Phân loại Schema -> Điền thuộc tính -> Định giá -> Viết bài -> Kiểm tra góc chụp thiếu).
3. Xử lý xong -> Hệ thống bắn **Thông báo (Push / Realtime Toast)** kèm **Link chia sẻ ngay** (nếu thiếu góc ảnh quan trọng sẽ có gợi ý chụp bù tùy chọn).
4. Người bán bấm 1 chạm copy Link + Bài viết mẫu đi quảng bá lên Facebook, Zalo, Bio.

### Luồng 2: Người Mua Lướt Gallery & Xem Dạng Shorts/Reels
1. Người mua mở link Storefront -> Xem lưới **Gallery** (hover/chạm lướt để preview nhanh các ảnh trên từng thẻ).
2. Bấm vào 1 món đồ -> Chuyển sang giao diện **Full-screen Shorts/Reels**: ảnh chạy tự động dạng video slideshow kèm thông số & mô tả gọn đẹp; hết chuỗi ảnh tự động chuyển mượt sang món đồ kế tiếp trong shop (hoặc vuốt dọc lên/xuống).
3. Ưng món nào -> Bấm **"Chat Messenger"** hoặc **"Chat Zalo"** ngay trên màn hình Reels để thương lượng riêng (kèm sẵn link & tên món đồ).
4. Nếu nhắn vào Fanpage đã kết nối: Bot tự động check kho trả lời thông số & tình trạng ngay lập tức.

### Luồng 3: Chốt Đơn & Báo Cáo
1. Hai bên tự thỏa thuận thanh toán & ship hàng bên ngoài.
2. Người bán mở web -> Bấm **"Đã bán"** (cập nhật giá bán thực tế nếu có bớt giá).
3. Sản phẩm trên Storefront chuyển nhãn `SOLD` (hoặc tự ẩn đi), Chatbot tự động ngừng báo còn hàng cho món đó, đồng thời Dashboard cộng doanh thu & tính toán lại hạn mức thuế.
