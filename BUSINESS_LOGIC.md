# KOBE MANAGER — Đặc tả Logic Nghiệp Vụ & Cơ Sở Dữ Liệu

Tài liệu này mô tả chi tiết luồng xử lý, quy tắc nghiệp vụ (Business Rules), phân quyền và cấu trúc dữ liệu Supabase cho từng phân hệ.

---

## PHÂN HỆ 0: TÀI KHOẢN, PHÂN QUYỀN & THÔNG BÁO NỘI BỘ

### 1.1. Tài khoản & Đăng nhập
- Hệ thống chỉ có **2 vai trò**: `admin` (Admin — toàn quyền hệ thống + tạo/quản lý tài khoản `admin` và `manager` tại `/users`) và `manager` (Quản lý — vận hành hằng ngày).
- Mỗi thành viên được **Admin** tạo sẵn hồ sơ gồm: `Họ tên`, `Vai trò` (`admin`, `manager`), `Mã PIN 4 số`, `Màu/Avatar`. Admin có thể tạo thêm tài khoản `admin` hoặc `manager` mới, đặt lại mã PIN, hoặc khóa/mở khóa tài khoản (không thể tự vô hiệu hóa chính mình).
- Khi đăng nhập:
  - Chọn hồ sơ -> Nhập 4 số PIN -> Hệ thống kiểm tra khớp PIN -> Tạo session cookie (hiệu lực 30 ngày).
  - Nếu nhập sai PIN quá 5 lần liên tiếp: Tạm khóa nhập 30 giây (tránh bấm nhầm/tò mò).
- Trên máy tính quầy thu ngân (dùng chung): Có nút **Khóa màn hình / Đổi người** ở góc trên để quay lại màn hình chọn hồ sơ.

### 1.2. Bảng thông báo từ Admin (Announcements)
- **Quyền tạo/ghim/xóa:** Chỉ `admin` (Admin).
- **Đối tượng nhận:** Tất cả mọi người, hoặc chọn theo nhóm (`Tất cả`, `Admin`, `Quản lý`).
- **Logic hiển thị:**
  - Thông báo mới hoặc được ghim (`is_pinned = true`) luôn hiện ngay đầu Trang chủ dưới dạng banner gọn gàng.
  - Có nút "Đã xem" để người dùng xác nhận đã đọc (giúp Admin biết ai đã đọc thông báo).

---

## PHÂN HỆ 1: CHẤM CÔNG NHÂN VIÊN (Attendance)

### 2.1. Quy tắc ca làm việc
- Hệ thống cấu hình sẵn các ca mẫu (ví dụ: `Ca Sáng: 07:00 - 15:00`, `Ca Chiều: 15:00 - 23:00`, `Ca Đêm: 23:00 - 07:00`).
- Có thể tùy chỉnh giờ bắt đầu/kết thúc hoặc thêm ca linh hoạt.

### 2.2. Luồng thao tác (Tối ưu cho Quản lý)
1. **Chấm công nhanh trong ngày:**
   - Quản lý mở mục Chấm công -> Mặc định hiện ngày hôm nay và danh sách nhân viên.
   - Bấm 1 chạm để ghi nhận trạng thái cho từng người theo ca:
     - `Đúng giờ` (Present)
     - `Đi muộn` (Late - nhập nhanh số phút muộn nếu cần)
     - `Nghỉ có phép` (Excused Leave)
     - `Nghỉ không phép` (Unexcused)
   - Hoặc bấm nút **"Vào ca" (Check-in)** / **"Tan ca" (Check-out)** để hệ thống tự ghi nhận giờ thực tế (`actual_check_in`, `actual_check_out`).
2. **Tính công & Tổng hợp:**
   - Hệ thống tự cộng tổng số ca làm, số giờ làm, số lần đi muộn, số ngày nghỉ theo từng tháng.
   - Hỗ trợ nhập ghi chú nhanh (vd: *"Đổi ca cho bạn B"*, *"Về sớm 30p"*).
3. **Phân quyền:**
   - `admin`, `manager`: Xem và chấm công cho tất cả nhân sự.

---

## PHÂN HỆ 2: KIỂM TRA & LẬP LỊCH VỆ SINH ĐỊNH KỲ (Cleaning Schedule)

### 3.1. Quản lý đầu việc mẫu (Templates)
- Tạo danh sách các công việc vệ sinh chuẩn theo khu vực (vd: *Lau bàn phím/chuột*, *Hút bụi gầm máy*, *Dọn nhà vệ sinh*, *Vệ sinh tủ lạnh*, *Lau kính mặt tiền*).
- Mỗi đầu việc gắn với chu kỳ lặp lại:
  - `daily`: Hằng ngày (có thể gắn theo Ca Sáng / Ca Chiều / Ca Đêm).
  - `weekly`: Hằng tuần (chọn thứ trong tuần, vd: Thứ 2 & Thứ 5).
  - `monthly`: Hằng tháng (chọn ngày trong tháng, vd: Ngày 01 và 15).
  - `custom`: Theo số ngày tùy chỉnh (vd: mỗi 14 ngày vệ sinh lọc gió máy lạnh).

### 3.2. Luồng vận hành hằng ngày
1. Khi mở mục Vệ sinh, hệ thống tự động lọc ra danh sách **"Việc cần làm hôm nay"** (bao gồm việc hằng ngày + việc định kỳ đến hạn trong ngày + việc quá hạn chưa làm từ hôm trước).
2. **Thao tác hoàn thành:**
   - Quản lý hoặc nhân viên chỉ cần chạm vào ô **Hoàn thành (Check)** -> Hệ thống tự lưu `completed_by`, `completed_at`.
   - Tùy chọn chụp/đính kèm ảnh minh họa hoặc ghi chú (không bắt buộc để tránh rườm rà).
3. **Cảnh báo quá hạn:**
   - Việc đến hạn nhưng chưa tick vào cuối ngày sẽ chuyển sang nhãn màu cam/đỏ (`Quá hạn`) vào ngày hôm sau để Quản lý và Chủ dễ theo dõi.

---

## PHÂN HỆ 3: BÁO THIẾT BỊ / MÁY TÍNH HỎNG HÓC (Equipment Issues)

### 4.1. Danh mục máy & thiết bị
- Phòng net khai báo sẵn danh sách máy (vd: `Máy 01` -> `Máy 50`, `Máy Thu Ngân`, `Máy Chủ`) và thiết bị chung (`Điều hòa`, `Mạng/Router`, `Quạt`, `Đèn`).

### 4.2. Luồng báo hỏng (Dành cho Quản lý)
1. Bấm nút nổi **"Báo hỏng ngay"**.
2. Chọn đối tượng: Bấm chọn số máy (dạng lưới ô số trực quan) hoặc thiết bị chung.
3. Chọn loại lỗi bằng **Thẻ bấm nhanh** (Quick Tags):
   - *Không lên nguồn*, *Mất mạng*, *Hỏng chuột*, *Liệt phím*, *Hỏng tai nghe*, *Màn hình chớp/sọc*, *Giật lag/Treo máy*, *Khác*.
4. Chọn mức độ:
   - `Khẩn cấp` (Khách không chơi được) / `Bình thường` (Chơi tạm được, sửa sau).
5. Tùy chọn: Nhập mô tả ngắn hoặc chụp 1 tấm ảnh từ điện thoại.

### 4.3. Luồng tiếp nhận & xử lý (Dành cho Kỹ thuật viên)
- Kỹ thuật viên vào xem danh sách lọc mặc định các mục chưa xong (`Chờ sửa` + `Đang sửa`), sắp xếp `Khẩn cấp` lên đầu.
- **Chuyển trạng thái 1 chạm:**
  - `pending` (Chờ sửa - Đỏ) -> `in_progress` (Đang xử lý - Cam) -> `resolved` (Đã sửa xong - Xanh lá).
- Khi chọn `Đã sửa xong`: Ghi chú ngắn cách khắc phục (vd: *"Thay dây nguồn mới"*) và chi phí linh kiện (nếu có, mặc định `0đ`).
- **Phản hồi ngược:** Ngay khi Kỹ thuật viên đổi trạng thái sang `Đã sửa xong`, Quản lý mở app lên sẽ thấy ngay để mở lại máy cho khách.

---

## PHÂN HỆ 4: NHẬP VÀ BÁO CÁO DOANH THU (Revenue & Cashflow)

### 5.1. Cấu trúc doanh thu phòng net
Mỗi bản ghi doanh thu đại diện cho **1 Ca** hoặc **1 Ngày** (hỗ trợ nhập theo ca để bàn giao tiền quầy chính xác):
- **Khoản thu:**
  1. `Tiền giờ máy` (từ phần mềm tính tiền phòng net, vd: CSM/GCafe).
  2. `Tiền dịch vụ` (đồ ăn, nước uống, thẻ game).
  3. `Thu khác` (nạp tài khoản hội viên trả trước, thu phụ phí...).
- **Phân loại thanh toán:**
  - `Tiền mặt tại quầy`
  - `Chuyển khoản / QR`
- **Khoản chi phát sinh trong ca (nếu có):**
  - Chi mua đá, mua rau/mì gấp, trả tiền giao hàng... (nhập số tiền + lý do ngắn).

### 5.2. Logic tính toán tự động
- `Tổng doanh thu` = `Tiền giờ máy` + `Tiền dịch vụ` + `Thu khác`
- `Tiền mặt thực tế còn lại` = `Tiền mặt thu được` - `Chi phí tiền mặt trong ca`
- `Chênh lệch két (nếu kiểm kê)` = `Tiền mặt đếm thực tế` - `Tiền mặt hệ thống tính` (giúp phát hiện thừa/thiếu tiền ngay lúc giao ca).

### 5.3. Báo cáo cho Chủ & Quản lý
- **Quản lý:** Chỉ cần nhập các con số cơ bản, hệ thống tự cộng trừ, không phải tự tính nhẩm. Không cho phép xóa dữ liệu doanh thu cũ (chỉ cho sửa trong ngày hoặc ghi nhận lịch sử chỉnh sửa để tránh thất thoát).
- **Chủ:** Xem tổng thu theo Ngày / Tuần / Tháng, biểu đồ so sánh Tiền giờ vs Tiền dịch vụ, tỷ lệ Tiền mặt vs Chuyển khoản.

---

## PHÂN HỆ 5: NHẬP VÀ BÁO CÁO KHO HÀNG TỒN (Inventory)

### 6.1. Danh mục hàng hóa
- Quản lý các mặt hàng bán kèm tại phòng net: Nước ngọt, Nước tăng lực, Mì ly, Snack, Thuốc lá, Thẻ cào...
- Mỗi mặt hàng gồm: `Tên hàng`, `Đơn vị tính` (Lon, Chai, Gói, Ly, Thùng), `Số lượng tồn hiện tại`, `Mức cảnh báo sắp hết` (vd: dưới 10 lon), `Giá nhập`, `Giá bán`.

### 6.2. Các nghiệp vụ kho
1. **Nhập kho (Stock-in):**
   - Khi nhà cung cấp giao hàng: Chọn mặt hàng -> Nhập số lượng nhập (hỗ trợ quy đổi nhanh nếu nhập theo thùng, vd: *1 thùng = 24 lon*) -> Lưu.
   - Hệ thống tự động cộng vào `current_stock` và ghi lại lịch sử giao dịch kho (`inventory_transactions`).
2. **Kiểm kê / Chốt tồn cuối ngày (Stock-take / Stock-out):**
   - Cuối ngày hoặc cuối ca, Quản lý đếm số lượng thực tế trong tủ -> Nhập số lượng tồn thực tế (hoặc nhập số lượng đã bán).
   - Hệ thống tự tính lượng tiêu thụ trong ngày (`Tồn cũ + Nhập mới - Tồn thực tế = Đã bán/hao hụt`).
3. **Cảnh báo tồn kho thấp:**
   - Tự động gắn nhãn cam/đỏ cho các mặt hàng có `current_stock <= min_threshold` và hiển thị ngay ở Trang chủ để Quản lý biết cần đặt hàng.

---

## PHÂN HỆ 6: THIẾT KẾ CƠ SỞ DỮ LIỆU SUPABASE (PostgreSQL Schema)

Dưới đây là cấu trúc các bảng chính cần khởi tạo trên Supabase:

1. **`users`** (Người dùng nội bộ)
   - `id` (uuid, PK)
   - `name` (text) — Tên hiển thị
   - `role` (enum: `admin`, `manager`)
   - `pin_hash` (text) — Mã PIN 4 số đã hash
   - `avatar_color` (text)
   - `is_active` (boolean, default true)
   - `created_at` (timestamptz)

2. **`announcements`** (Thông báo từ Admin)
   - `id` (uuid, PK)
   - `title` (text)
   - `content` (text)
   - `target_role` (text, nullable — null là tất cả)
   - `is_pinned` (boolean, default false)
   - `created_by` (uuid, FK -> `users.id`)
   - `read_by` (jsonb, default `[]` — danh sách `user_id` đã đọc)
   - `created_at` (timestamptz)

3. **`attendance_logs`** (Chấm công)
   - `id` (uuid, PK)
   - `user_id` (uuid, FK -> `users.id`)
   - `work_date` (date)
   - `shift_name` (text — Ca Sáng / Ca Chiều / Ca Đêm)
   - `status` (enum: `present`, `late`, `excused_leave`, `unexcused_leave`)
   - `check_in_time` (timestamptz, nullable)
   - `check_out_time` (timestamptz, nullable)
   - `late_minutes` (int, default 0)
   - `note` (text, nullable)
   - `recorded_by` (uuid, FK -> `users.id`)
   - `created_at` (timestamptz)

4. **`cleaning_tasks`** (Đầu việc vệ sinh mẫu)
   - `id` (uuid, PK)
   - `title` (text)
   - `area` (text — Khu vực máy, WC, Quầy...)
   - `frequency` (enum: `daily`, `weekly`, `monthly`, `custom`)
   - `frequency_config` (jsonb — vd: thứ trong tuần, ngày trong tháng, số ngày lặp)
   - `shift_name` (text, nullable)
   - `is_active` (boolean, default true)
   - `created_at` (timestamptz)

5. **`cleaning_logs`** (Lịch sử hoàn thành vệ sinh)
   - `id` (uuid, PK)
   - `task_id` (uuid, FK -> `cleaning_tasks.id`)
   - `due_date` (date)
   - `status` (enum: `pending`, `completed`)
   - `completed_by` (uuid, FK -> `users.id`, nullable)
   - `completed_at` (timestamptz, nullable)
   - `note` (text, nullable)
   - `photo_url` (text, nullable)

6. **`equipment_issues`** (Báo hỏng thiết bị / máy)
   - `id` (uuid, PK)
   - `station_name` (text — vd: "Máy 12", "Điều hòa khu VIP")
   - `category` (text — Chuột, Phím, Màn hình, PC, Mạng, Khác)
   - `issue_tags` (text[]) — Danh sách thẻ lỗi chọn nhanh
   - `description` (text, nullable)
   - `priority` (enum: `normal`, `urgent`)
   - `status` (enum: `pending`, `in_progress`, `resolved`)
   - `photo_url` (text, nullable)
   - `reported_by` (uuid, FK -> `users.id`)
   - `assigned_to` (uuid, FK -> `users.id`, nullable)
   - `resolution_note` (text, nullable)
   - `repair_cost` (numeric, default 0)
   - `resolved_at` (timestamptz, nullable)
   - `created_at` (timestamptz)
   - `updated_at` (timestamptz)

7. **`revenue_reports`** (Báo cáo doanh thu theo ca/ngày)
   - `id` (uuid, PK)
   - `report_date` (date)
   - `shift_name` (text)
   - `pc_revenue` (numeric, default 0) — Tiền giờ máy
   - `service_revenue` (numeric, default 0) — Tiền dịch vụ/đồ ăn uống
   - `other_revenue` (numeric, default 0) — Thu khác
   - `cash_amount` (numeric, default 0) — Tiền mặt
   - `transfer_amount` (numeric, default 0) — Chuyển khoản
   - `expense_amount` (numeric, default 0) — Chi phí phát sinh
   - `expense_note` (text, nullable)
   - `actual_cash_counted` (numeric, nullable) — Tiền mặt đếm thực tế
   - `note` (text, nullable)
   - `recorded_by` (uuid, FK -> `users.id`)
   - `created_at` (timestamptz)
   - `updated_at` (timestamptz)

8. **`inventory_items`** (Danh mục hàng hóa tồn kho)
   - `id` (uuid, PK)
   - `name` (text)
   - `aliases` (text[] — Tên gọi tắt/phổ biến để AI nhận diện, vd: `["mì hảo hảo", "hảo hảo", "mì"]`)
   - `unit` (text — Đơn vị cơ sở: Lon, Chai, Gói, Ly...)
   - `pack_unit` (text, nullable — Đơn vị quy cách lớn: Thùng, Lốc, Hộp...)
   - `pack_quantity` (int, default 1 — Số lượng quy đổi, vd: 1 Thùng = 24 Lon)
   - `current_stock` (int, default 0 — Tính theo đơn vị cơ sở)
   - `min_threshold` (int, default 5)
   - `cost_price` (numeric, default 0)
   - `sell_price` (numeric, default 0)
   - `is_active` (boolean, default true)
   - `updated_at` (timestamptz)

9. **`inventory_transactions`** (Lịch sử nhập/xuất/kiểm kê kho)
   - `id` (uuid, PK)
   - `item_id` (uuid, FK -> `inventory_items.id`)
   - `type` (enum: `in`, `out`, `audit`) — Nhập kho / Xuất bán / Kiểm kê chốt tồn
   - `quantity_change` (int) — Dương khi nhập, âm khi xuất/hao hụt
   - `stock_after` (int) — Tồn sau giao dịch
   - `note` (text, nullable)
   - `recorded_by` (uuid, FK -> `users.id`)
   - `created_at` (timestamptz)

10. **`ai_chat_logs`** (Lịch sử tương tác Trợ lý AI — Tùy chọn lưu để tra soát)
   - `id` (uuid, PK)
   - `user_id` (uuid, FK -> `users.id`)
   - `prompt_text` (text)
   - `detected_intent` (text)
   - `parsed_payload` (jsonb)
   - `status` (enum: `pending_confirm`, `confirmed`, `cancelled`, `undone`)
   - `created_at` (timestamptz)

---

## PHÂN HỆ 7: TRỢ LÝ AI GEMINI — NHẬP LIỆU & TRA CỨU QUA CHAT (Chat-First Operation)

### 7.1. Nguyên tắc cốt lõi (Human-in-the-Loop)
- **Mọi thao tác nhập liệu của Nhân viên, Quản lý và Chủ đều có thể thực hiện hoàn toàn bằng prompt chat tự nhiên** (hỗ trợ gõ phím hoặc nhập bằng giọng nói qua bàn phím điện thoại).
- **Không tự ý ghi Database khi chưa xác nhận:** Gemini chỉ đóng vai trò phân tích câu nói thành dữ liệu có cấu trúc (Structured JSON) và hiển thị **Thẻ Xem Trước (Confirmation Card)**. Dữ liệu chỉ được lưu vào Supabase khi người dùng bấm nút **"Xác nhận lưu"**.

### 7.2. Quy trình xử lý 4 bước
1. **Bước 1 — Nạp ngữ cảnh động (Context Injection):**
   - Khi người dùng gửi tin nhắn, Server Action đính kèm ngữ cảnh gọn nhẹ cho Gemini:
     - `user_name`, `user_role`, `current_date`, `current_shift` (tự suy luận theo giờ hiện tại).
     - Danh mục tham chiếu rút gọn từ Supabase: danh sách tên nhân viên, danh sách đầu việc vệ sinh hôm nay, danh sách máy/khu vực, danh sách mặt hàng trong kho (kèm `aliases`, `unit`, `pack_unit`, `pack_quantity`).
2. **Bước 2 — Phân tích ý định & Trích xuất dữ liệu (Intent & Entity Extraction):**
   - Sử dụng **Gemini Structured Outputs / Function Calling** để phân loại câu chat vào các hành động hợp lệ (hỗ trợ **đa hành động** trong cùng 1 câu chat):
     - `inventory_in`: Nhập kho (tự quy đổi thùng/lốc sang đơn vị cơ sở dựa vào `pack_quantity`).
     - `inventory_audit`: Kiểm kê / chốt tồn cuối ngày.
     - `revenue_create`: Nhập doanh thu ca/ngày (tự tách tiền giờ, dịch vụ, tiền mặt, chuyển khoản, chi phí).
     - `equipment_report`: Báo máy/thiết bị hỏng (tách tên máy, tags lỗi, mức độ ưu tiên).
     - `equipment_update`: Kỹ thuật viên cập nhật trạng thái sửa máy.
     - `attendance_log`: Chấm công (tên nhân viên, trạng thái, số phút muộn).
     - `cleaning_complete`: Đánh dấu xong việc vệ sinh.
     - `announcement_create`: Chủ gửi thông báo nội bộ.
     - `query_report`: Hỏi đáp số liệu (vd: *"Hôm nay thu bao nhiêu?"*, *"Còn bao nhiêu pepsi?"*).
   - **Xử lý mơ hồ (Clarification):** Nếu câu chat thiếu thông tin hoặc trùng tên (ví dụ: gõ *"nhập 5 thùng mì"* khi kho có cả *Mì Hảo Hảo* và *Mì Omachi*), Gemini không tự đoán mà trả về câu hỏi ngắn kèm nút chọn nhanh các mặt hàng phù hợp.
3. **Bước 3 — Hiển thị Thẻ Xác Nhận (Preview Card):**
   - Giao diện chat hiển thị thẻ tóm tắt trực quan (màu sắc theo phân hệ, chữ to, số rõ).
   - Người dùng có thể bấm **"Xác nhận lưu"**, **"Chỉnh sửa nhanh"** (sửa số lượng/nội dung ngay trên thẻ), hoặc **"Hủy"**.
4. **Bước 4 — Kiểm tra quyền & Ghi dữ liệu (RBAC Guard & Commit):**
   - Trước khi ghi vào Supabase, backend kiểm tra `user_role` có được phép thực hiện hành động đó không (ví dụ: `manager` không thể xác nhận lệnh `announcement_create` chỉ dành cho `admin`).
   - Sau khi lưu thành công, hiển thị thông báo đã lưu kèm nút **"Hoàn tác" (Undo)** khả dụng trong 30 giây nếu thao tác nhầm.

### 7.3. Bảng ví dụ Prompt Chat thực tế theo từng phân hệ

| Phân hệ | Câu prompt mẫu của người dùng | Dữ liệu Gemini bóc tách để xác nhận |
| :--- | :--- | :--- |
| **Kho (Nhập)** | *"Nhập 5 thùng mì, 4 thùng pepsi"* | `Mì Hảo Hảo`: +5 thùng (120 gói); `Pepsi`: +4 thùng (96 lon) |
| **Kho (Kiểm kê)** | *"Chốt tủ cuối ngày còn 12 bò húc, 5 nước suối"* | Cập nhật tồn thực tế `Bò húc = 12`, `Nước suối = 5`, tự tính lượng đã bán |
| **Doanh thu** | *"Ca sáng tiền máy 2tr3, nước 850k, ck 1tr2, chi mua đá 20k"* | `pc_revenue = 2.300.000`, `service = 850.000`, `transfer = 1.200.000`, `expense = 20.000` (mua đá) |
| **Báo hỏng** | *"Máy 15 liệt phím, máy 22 mất mạng khẩn cấp"* | Tạo 2 phiếu: `Máy 15` (Liệt phím, Bình thường) & `Máy 22` (Mất mạng, Khẩn cấp) |
| **Kỹ thuật** | *"Đã sửa xong máy 22, thay dây mạng hết 50k"* | Cập nhật `Máy 22` -> `resolved`, `resolution_note`: "Thay dây mạng", `repair_cost`: 50.000 |
| **Chấm công** | *"Hôm nay Lan đi muộn 15p, Hùng nghỉ phép"* | `Lan`: `late` (15 phút); `Hùng`: `excused_leave` (ngày hôm nay) |
| **Vệ sinh** | *"Xong lau bàn phím với dọn WC rồi nhé"* | Đánh dấu `completed` cho các đầu việc vệ sinh khớp tên trong ngày hôm nay |
| **Thông báo (Chủ)** | *"Nhắn mọi người tối nay 22h bảo trì mạng, nhớ báo khách"* | Tạo `announcement` mới gửi `Tất cả`, nội dung chuẩn hóa rõ ràng |
| **Tra cứu (Chủ/QL)** | *"Hôm nay doanh thu sao rồi? Có máy nào hỏng không?"* | Thực hiện `query_report` đọc tổng doanh thu ngày + danh sách máy `pending`/`in_progress` |

### 7.4. Mở rộng Đa phương thức (Multimodal - Tùy chọn)
- Người dùng có thể **chụp ảnh gửi trực tiếp vào khung chat**:
  - Gửi ảnh hóa đơn nhập hàng -> Gemini đọc danh sách mặt hàng, số lượng -> tạo Thẻ xác nhận nhập kho.
  - Gửi ảnh màn hình/thiết bị lỗi -> Gemini tự nhận diện lỗi và điền sẵn vào Thẻ báo hỏng.
