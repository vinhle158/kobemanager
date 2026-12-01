# KOBE MANAGER — Project Instruction & Architecture Specification

## 1. Tổng quan dự án
- **Tên hệ thống:** KOBE MANAGER
- **Mục đích:** Ứng dụng web quản trị nội bộ dành cho phòng net (Cyber Game / Internet Cafe), tối ưu cho quy mô vận hành tinh gọn với chỉ 2 vai trò (`admin`, `manager`).
- **Mục tiêu cốt lõi:** Đơn giản hóa tối đa thao tác vận hành hằng ngày cho Quản lý không rành công nghệ, đồng thời cung cấp dữ liệu minh bạch, tức thời và quyền quản lý tài khoản tập trung cho Admin.

---

## 2. Chân dung người dùng (User Personas) & Quyền hạn

| Vai trò (`role`) | Đối tượng | Nhu cầu chính | Mức độ thao tác |
| :--- | :--- | :--- | :--- |
| **Admin (`admin`)** | Chủ / Quản trị viên hệ thống | Toàn quyền xem báo cáo tổng quan (doanh thu, kho, máy hỏng, chuyên cần), gửi thông báo nội bộ, **tạo và quản lý tài khoản `admin` / `manager`** (cấp PIN, khóa/mở khóa, đặt lại PIN) | Đọc báo cáo trực quan, gửi thông báo 1 bước, quản lý tài khoản tại `/users` |
| **Quản lý (`manager`)** | Quản lý vận hành ca | Chấm công, tick lịch vệ sinh, báo máy hỏng & cập nhật tiến độ sửa, nhập doanh thu ca, kiểm/nhập kho hằng ngày, xem thông báo từ Admin | Thao tác 1 chạm, chữ to rõ, ít nhập liệu, không thuật ngữ IT |

---

## 3. Nguyên tắc thiết kế UI/UX (Apple Design Philosophy)
Giao diện tuân thủ triết lý tinh gọn, trực quan theo phong cách Apple (macOS / iOS):

1. **Siêu đơn giản cho người không rành công nghệ:**
   - Không dùng từ ngữ chuyên môn (tránh: *Submit, CRUD, SKU, Log, Sync...*; thay bằng: *Lưu lại, Thêm mới, Mã hàng, Lịch sử...*).
   - Tự động điền sẵn ngữ cảnh mặc định (ngày hôm nay, ca hiện tại, người đang đăng nhập).
   - Mọi hành động quan trọng đều có xác nhận nhẹ nhàng hoặc nút "Hoàn tác" nếu bấm nhầm.
2. **Thẩm mỹ & Bố cục:**
   - **Màu sắc:** Nền tổng thể xám nhạt `#F5F5F7`, thẻ nội dung trắng `#FFFFFF`, viền mảnh `#E5E5EA`.
   - **Màu nhấn (Semantic Colors):**
     - Xanh dương (`#007AFF`): Hành động chính.
     - Xanh lá (`#34C759`): Hoàn thành / Bình thường / Đủ hàng.
     - Cam (`#FF9500`): Đang xử lý / Sắp hết hàng / Cần chú ý.
     - Đỏ (`#FF3B30`): Hỏng hóc / Khẩn cấp / Hết hàng.
   - **Hình khối:** Bo góc lớn (`16px` – `20px` cho card, `12px` cho nút và ô nhập), đổ bóng cực nhẹ (`0 2px 12px rgba(0,0,0,0.04)`).
   - **Typography:** Font không chân hiện đại (`Inter` hoặc `SF Pro`), phân cấp rõ ràng giữa tiêu đề lớn, số liệu nổi bật và nhãn phụ.
   - **Hiệu ứng:** Kính mờ (`backdrop-blur`) cho thanh điều hướng; chuyển cảnh mượt, không giật lag.
3. **Mobile-First & Touch-Friendly:**
   - Vùng bấm tối thiểu `44x44px`.
   - Điện thoại: Thanh điều hướng đáy (Bottom Navigation) gồm tối đa 4-5 mục chính.
   - Máy tính: Sidebar gọn bên trái + vùng nội dung rộng rãi, nhiều khoảng trắng.

---

## 4. Cơ chế Đăng nhập (Ultra-Simple Login)
- **Không** dùng Email/Password phức tạp, **không** dùng OTP/2FA.
- **Luồng đăng nhập:**
  1. Mở web -> Hiển thị màn hình chọn hồ sơ (dạng lưới thẻ Avatar + Tên + Vai trò, tương tự chọn profile Netflix/Apple).
  2. Bấm vào tên mình -> Nhập **mã PIN 4 số** trên bàn phím số to rõ.
  3. Ghi nhớ đăng nhập trên thiết bị (`httpOnly` cookie hoặc session token lưu lâu dài) để lần sau mở lên là vào thẳng màn hình làm việc.
  4. Có nút "Đổi người dùng" ở góc trên để chuyển nhanh khi dùng chung máy tính quầy thu ngân.

---

## 5. Kiến trúc công nghệ (Tech Stack)
- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS + Lucide Icons
- **AI Engine:** Google Gemini API (Structured Outputs & Function Calling) đóng vai trò trợ lý nhập liệu và tra cứu bằng ngôn ngữ tự nhiên.
- **Hosting:** Vercel (Auto-deploy từ Git, dùng Server Actions / Route Handlers)
- **Database & Storage:** Supabase
  - **PostgreSQL:** Lưu toàn bộ dữ liệu nghiệp vụ.
  - **Supabase Storage:** Lưu hình ảnh (ảnh chụp máy hỏng, ảnh hóa đơn/phiếu nhập hàng nếu cần).
- **Bảo mật nội bộ:**
  - Dùng `SUPABASE_SERVICE_ROLE_KEY` và `GEMINI_API_KEY` hoàn toàn ở phía server (Next.js Server Actions / API Routes) kết hợp kiểm tra session cookie đã ký (`HMAC` với `AUTH_SECRET`) để vừa đảm bảo login cực đơn giản cho người dùng, vừa không lộ API key hay quyền ghi trực tiếp từ trình duyệt.

---

## 6. Cấu trúc phân hệ chính
0. **Trợ lý Chat AI (KOBE AI — Giao diện nhập liệu chính):**
   - Khung chat trung tâm (phong cách iMessage) cho phép Admin và Quản lý thực hiện **toàn bộ thao tác nhập liệu và tra cứu bằng câu lệnh tự nhiên** (text hoặc nhập giọng nói từ bàn phím điện thoại), kèm thẻ xác nhận 1 chạm trước khi lưu.
1. **Trang chủ (Dashboard & Thông báo):**
   - Thẻ thông báo ghim từ Admin.
   - Tóm tắt nhanh trong ngày theo vai trò (Admin & Quản lý đều thấy doanh thu, cảnh báo kho, máy đang hỏng, việc vệ sinh hôm nay).
2. **Chấm công nhân viên:** Check-in/Check-out theo ca, ghi nhận đi muộn/nghỉ phép, tổng hợp công tháng.
3. **Vệ sinh định kỳ:** Danh sách đầu việc theo chu kỳ (Hằng ngày / Hằng tuần / Hằng tháng), nhắc việc đến hạn, tick hoàn thành.
4. **Báo thiết bị / Máy hỏng:** Chọn số máy hoặc khu vực, chọn lỗi nhanh bằng thẻ (không cần gõ nhiều), đính kèm ảnh, theo dõi và cập nhật tiến độ sửa chữa.
5. **Doanh thu:** Nhập doanh thu cuối ca/ngày (Tiền giờ máy, Dịch vụ/Đồ ăn nước uống, Chi phí phát sinh), tự tính thực thu & xem biểu đồ theo ngày/tháng.
6. **Kho hàng tồn:** Danh sách mặt hàng (nước, mì, snack, thẻ...), nhập kho, xuất/kiểm kê cuối ngày, cảnh báo đỏ khi dưới mức tối thiểu.
7. **Quản lý tài khoản (`/users` — chỉ Admin):** Tạo tài khoản `admin` hoặc `manager` mới với mã PIN 4 số, đổi màu avatar, đặt lại mã PIN, khóa/mở khóa tài khoản.
   - *Lưu ý:* Các màn hình nhập thủ công ở phân hệ 2–6 vẫn được giữ ở dạng tối giản để dự phòng khi ngoại tuyến hoặc cần chỉnh sửa chi tiết.

---

## 7. Quy chuẩn phát triển (Coding Guidelines)
- Ngôn ngữ giao diện: **100% Tiếng Việt** tự nhiên, dễ hiểu.
- Tối ưu tốc độ phản hồi: Dùng Optimistic UI hoặc loading skeleton mượt mà khi lưu dữ liệu lên Supabase.
- Không nhồi nhét quá 1 tác vụ chính trên 1 modal/màn hình nhỏ.
- Mọi bảng dữ liệu phải có `created_at`, `updated_at` và liên kết rõ ràng người thực hiện (`user_id`).
