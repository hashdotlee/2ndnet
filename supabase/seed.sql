-- Seed 15 phổ biến nhất cho đồ 2nd tại Việt Nam (Idempotent)

INSERT INTO category_schemas (slug, display_name, attribute_definitions, recommended_shots) VALUES
(
  'digital-camera',
  'Máy ảnh kỹ thuật số',
  '[{"key":"sensor_type","label":"Cảm biến","type":"select","options":["Full-frame","APS-C","M4/3","Compact"],"priority":1},{"key":"lens_mount","label":"Ngàm ống kính","type":"text","priority":2},{"key":"shutter_count","label":"Số shot","type":"text","priority":3},{"key":"accessories","label":"Phụ kiện","type":"tags","priority":4}]',
  '[{"id":"front_sensor","label":"Mặt trước / Cảm biến","reason":"Kiểm tra bụi xước ngàm và cảm biến"},{"id":"screen_on","label":"Màn hình bật sáng","reason":"Xác nhận màn không tối góc hay sọc"},{"id":"bottom_serial","label":"Đáy máy & Tem Serial","reason":"Tăng độ tin cậy và kiểm tra cấn móp"}]'
),
(
  'camera-lens',
  'Ống kính máy ảnh',
  '[{"key":"focal_length","label":"Tiêu cự","type":"text","priority":1},{"key":"aperture","label":"Khẩu độ","type":"text","priority":2},{"key":"mount","label":"Ngàm","type":"text","priority":3},{"key":"glass_status","label":"Tình trạng kính","type":"text","priority":4}]',
  '[{"id":"front_glass","label":"Thấu kính trước","reason":"Kiểm tra trầy xước, mốc rễ tre"},{"id":"rear_mount","label":"Ngàm & Kính sau","reason":"Xác nhận chân tiếp xúc điện tử còn tốt"}]'
),
(
  'smartphone',
  'Điện thoại',
  '[{"key":"storage","label":"Dung lượng","type":"select","options":["64GB","128GB","256GB","512GB","1TB"],"priority":1},{"key":"battery_health","label":"Tình trạng Pin","type":"text","priority":2},{"key":"origin","label":"Phiên bản / Mã máy","type":"text","priority":3},{"key":"accessories","label":"Phụ kiện","type":"tags","priority":4}]',
  '[{"id":"battery_screen","label":"Màn hình % Pin","reason":"Yếu tố quan trọng nhất để định giá điện thoại cũ"},{"id":"frame_corners","label":"4 góc viền máy","reason":"Hiển thị rõ vết cấn móp nếu có"}]'
),
(
  'laptop',
  'Laptop',
  '[{"key":"cpu","label":"Vi xử lý (CPU)","type":"text","priority":1},{"key":"ram","label":"RAM","type":"select","options":["8GB","16GB","24GB","32GB","64GB"],"priority":2},{"key":"storage","label":"Ổ cứng","type":"text","priority":3},{"key":"battery_cycles","label":"Số lần sạc / Pin","type":"text","priority":4}]',
  '[{"id":"about_spec","label":"Màn hình cấu hình","reason":"Xác thực chính xác CPU, RAM và dung lượng"},{"id":"keyboard_screen","label":"Bàn phím & Màn hình","reason":"Kiểm tra bóng phím và điểm chết màn hình"}]'
),
(
  'sneakers',
  'Giày Sneaker',
  '[{"key":"size_eu","label":"Size (EU/CM)","type":"text","priority":1},{"key":"colorway","label":"Phối màu","type":"text","priority":2},{"key":"box_status","label":"Hộp giày","type":"select","options":["Fullbox","Box thay thế","Không hộp"],"priority":3}]',
  '[{"id":"size_tag","label":"Tem size bên trong","reason":"Giúp AI điền chuẩn Size và người mua check legit"},{"id":"outsole","label":"Mặt đế giày","reason":"Đánh giá chính xác độ mòn thực tế"}]'
),
(
  'clothing',
  'Quần áo thời trang',
  '[{"key":"size","label":"Size","type":"select","options":["XS","S","M","L","XL","XXL","Freesize"],"priority":1},{"key":"material","label":"Chất liệu","type":"text","priority":2},{"key":"fit","label":"Form dáng","type":"text","priority":3}]',
  '[{"id":"care_tag","label":"Tem cổ / Tem sườn","reason":"Xác định đúng thương hiệu, size và chất liệu vải"}]'
),
(
  'watch',
  'Đồng hồ',
  '[{"key":"movement","label":"Bộ máy","type":"select","options":["Automatic","Quartz","Smartwatch","Solar"],"priority":1},{"key":"case_size","label":"Size mặt (mm)","type":"text","priority":2},{"key":"strap","label":"Loại dây","type":"text","priority":3}]',
  '[{"id":"dial_closeup","label":"Cận cảnh mặt kính","reason":"Kiểm tra độ trầy xước mặt đồng hồ"},{"id":"caseback","label":"Mặt đáy đồng hồ","reason":"Xem mã máy và thông số chống nước"}]'
),
(
  'handbag',
  'Túi xách & Balo',
  '[{"key":"dimensions","label":"Kích thước","type":"text","priority":1},{"key":"material","label":"Chất liệu","type":"text","priority":2},{"key":"hardware","label":"Khoá & Phụ kiện","type":"text","priority":3}]',
  '[{"id":"corners","label":"4 góc đáy túi","reason":"Vị trí dễ sờn nhất ở túi đã qua sử dụng"},{"id":"interior_tag","label":"Bên trong & Tag hãng","reason":"Kiểm tra độ sạch lót túi và nguồn gốc"}]'
),
(
  'mechanical-keyboard',
  'Bàn phím cơ',
  '[{"key":"layout","label":"Layout","type":"select","options":["60%","65%","75%","TKL","Fullsize"],"priority":1},{"key":"switch","label":"Switch","type":"text","priority":2},{"key":"connectivity","label":"Kết nối","type":"tags","priority":3}]',
  '[{"id":"top_keycaps","label":"Tổng thể mặt phím","reason":"Kiểm tra độ bóng keycap và đủ nút"}]'
),
(
  'headphones',
  'Tai nghe & Loa',
  '[{"key":"type","label":"Loại","type":"select","options":["In-ear","Over-ear","True Wireless","Loa Bluetooth"],"priority":1},{"key":"anc","label":"Chống ồn ANC","type":"select","options":["Có","Không"],"priority":2},{"key":"battery_life","label":"Pin thực tế","type":"text","priority":3}]',
  '[{"id":"earpads_case","label":"Đệm tai / Hộp sạc","reason":"Kiểm tra tình trạng da đệm hoặc vết xước hộp"}]'
),
(
  'tablet',
  'Máy tính bảng',
  '[{"key":"storage","label":"Dung lượng","type":"text","priority":1},{"key":"connectivity","label":"Kết nối","type":"select","options":["Wi-Fi","Wi-Fi + 5G/LTE"],"priority":2},{"key":"accessories","label":"Phụ kiện (Bút/Phím)","type":"tags","priority":3}]',
  '[{"id":"screen_white","label":"Màn hình nền sáng","reason":"Kiểm tra ám màu hoặc hở sáng"}]'
),
(
  'home-appliance',
  'Đồ gia dụng',
  '[{"key":"power_watt","label":"Công suất / Điện áp","type":"text","priority":1},{"key":"capacity","label":"Dung tích / Kích thước","type":"text","priority":2},{"key":"warranty","label":"Bảo hành","type":"text","priority":3}]',
  '[{"id":"spec_label","label":"Tem thông số điện","reason":"Giúp người mua kiểm tra điện 220V hay nội địa 110V"}]'
),
(
  'furniture',
  'Nội thất & Decor',
  '[{"key":"dimensions","label":"Kích thước (DxRxC)","type":"text","priority":1},{"key":"material","label":"Chất liệu","type":"text","priority":2},{"key":"pickup_area","label":"Khu vực nhận hàng","type":"text","priority":3}]',
  '[{"id":"full_angle","label":"Góc toàn cảnh","reason":"Giúp người mua hình dung kích thước thực tế"}]'
),
(
  'books',
  'Sách & Truyện',
  '[{"key":"author","label":"Tác giả","type":"text","priority":1},{"key":"publisher","label":"NXB / Phiên bản","type":"text","priority":2},{"key":"page_condition","label":"Tình trạng giấy","type":"text","priority":3}]',
  '[{"id":"spine_edges","label":"Gáy & Cạnh sách","reason":"Kiểm tra ố vàng hoặc cong gáy"}]'
),
(
  'sports-gear',
  'Đồ thể thao',
  '[{"key":"sport","label":"Bộ môn","type":"text","priority":1},{"key":"weight_size","label":"Trọng lượng / Size","type":"text","priority":2},{"key":"material","label":"Chất liệu","type":"text","priority":3}]',
  '[{"id":"wear_surface","label":"Bề mặt tiếp xúc","reason":"Kiểm tra độ mòn mặt vợt, khung hoặc dây"}]'
)
ON CONFLICT (slug) DO NOTHING;
