-- ============================================================================
-- KOBE MANAGER — Seed Data (KOBE Net Cafe)
-- ============================================================================
-- PIN hashes use lowercase SHA-256 hex of the 4-digit PIN:
--   Admin (admin)     -> PIN: 1111
--   Quản lý (manager) -> PIN: 2222
-- ============================================================================

-- Fixed UUIDs for deterministic seeding and easy cross-referencing
-- Users
INSERT INTO users (id, name, role, pin_hash, avatar_color, is_active) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Admin',   'admin',   '0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c', '#007AFF', true),
  ('11111111-1111-4111-8111-111111111102', 'Quản lý', 'manager', 'edee29f882543b956620b26d0ee0e7e950399b1c4222f5de05e06425b4c995e9', '#AF52DE', true)
ON CONFLICT (id) DO NOTHING;

-- Announcements
INSERT INTO announcements (id, title, content, target_role, is_pinned, created_by, read_by) VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    'Bảo trì đường truyền mạng lúc 22:00 tối nay',
    'Tối nay lúc 22h nhà mạng bảo trì khoảng 15 phút. Các ca chú ý thông báo trước cho khách đang chơi để tránh mất trải nghiệm nhé.',
    NULL,
    true,
    '11111111-1111-4111-8111-111111111101',
    '["11111111-1111-4111-8111-111111111102"]'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'Kiểm tra tồn kho nước ngọt cuối ca tối',
    'Cuối ca tối nhớ đếm kỹ số lượng Bò húc và Pepsi trong tủ lạnh để sáng mai đặt hàng sớm.',
    'manager',
    false,
    '11111111-1111-4111-8111-111111111101',
    '[]'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'Ưu tiên xử lý các máy khu VIP',
    'Cuối tuần khách đặt khu VIP đông, ca quản lý kiểm tra lại tai nghe và chuột từ Máy 31 đến Máy 40 giúp nhé.',
    'manager',
    false,
    '11111111-1111-4111-8111-111111111101',
    '[]'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- Cleaning Tasks
INSERT INTO cleaning_tasks (id, title, area, frequency, frequency_config, shift_name, is_active) VALUES
  ('33333333-3333-4333-8333-333333333301', 'Lau bàn phím, chuột và tai nghe',        'Khu vực máy',      'daily',   '{}'::jsonb,                       'Ca Sáng',  true),
  ('33333333-3333-4333-8333-333333333302', 'Dọn dẹp nhà vệ sinh & bổ sung giấy',    'WC',               'daily',   '{}'::jsonb,                       'Ca Chiều', true),
  ('33333333-3333-4333-8333-333333333303', 'Thu gom ly cốc và lau quầy thu ngân',    'Quầy thu ngân',    'daily',   '{}'::jsonb,                       'Ca Đêm',   true),
  ('33333333-3333-4333-8333-333333333304', 'Hút bụi gầm máy và lau kính mặt tiền',   'Toàn bộ phòng net','weekly',  '{"days_of_week": [1, 4]}'::jsonb, 'Ca Sáng',  true),
  ('33333333-3333-4333-8333-333333333305', 'Vệ sinh tủ lạnh & sắp xếp lại nước',    'Quầy thu ngân',    'weekly',  '{"days_of_week": [6]}'::jsonb,    'Ca Chiều', true),
  ('33333333-3333-4333-8333-333333333306', 'Vệ sinh lọc gió điều hòa',              'Khu VIP & Thường', 'custom',  '{"every_n_days": 14}'::jsonb,     NULL,       true),
  ('33333333-3333-4333-8333-333333333307', 'Tổng vệ sinh & xịt bụi thùng PC',       'Khu vực máy',      'monthly', '{"days_of_month": [1, 15]}'::jsonb,NULL,       true)
ON CONFLICT (id) DO NOTHING;

-- Sample Cleaning Logs (today)
INSERT INTO cleaning_logs (id, task_id, due_date, status, completed_by, completed_at, note) VALUES
  ('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333301', CURRENT_DATE, 'completed', '11111111-1111-4111-8111-111111111102', now() - interval '2 hours', 'Đã lau sạch dãy máy 01-50'),
  ('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333302', CURRENT_DATE, 'pending',   NULL, NULL, NULL),
  ('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333303', CURRENT_DATE, 'pending',   NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Inventory Items (with aliases, pack_unit, pack_quantity for AI matching)
INSERT INTO inventory_items (id, name, aliases, unit, pack_unit, pack_quantity, current_stock, min_threshold, cost_price, sell_price, is_active) VALUES
  (
    '55555555-5555-4555-8555-555555555501',
    'Mì Hảo Hảo Tôm Chua Cay',
    ARRAY['mì hảo hảo', 'hảo hảo', 'mì tôm', 'mì gói', 'mì'],
    'Gói',
    'Thùng',
    30,
    45,
    15,
    4000,
    12000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555502',
    'Pepsi Lon 320ml',
    ARRAY['pepsi', 'nước pepsi', 'pepsi lon'],
    'Lon',
    'Thùng',
    24,
    38,
    12,
    8500,
    15000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555503',
    'Bò Húc (Red Bull)',
    ARRAY['bò húc', 'red bull', 'redbull', 'nước tăng lực'],
    'Lon',
    'Thùng',
    24,
    8,
    12,
    10500,
    18000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555504',
    'Nước Suối Aquafina 500ml',
    ARRAY['nước suối', 'aquafina', 'nước lọc', 'suối'],
    'Chai',
    'Thùng',
    24,
    5,
    10,
    3500,
    10000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555505',
    'Sting Dâu 330ml',
    ARRAY['sting', 'sting dâu', 'sting đỏ'],
    'Chai',
    'Thùng',
    24,
    28,
    12,
    8000,
    15000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555506',
    'Mì Ly Modern Lẩu Thái',
    ARRAY['mì ly', 'modern', 'mì hộp'],
    'Ly',
    'Thùng',
    24,
    20,
    10,
    7500,
    15000,
    true
  ),
  (
    '55555555-5555-4555-8555-555555555507',
    'Snack Khoai Tây Lay''s',
    ARRAY['snack', 'bim bim', 'lays', 'khoai tây'],
    'Gói',
    'Thùng',
    20,
    16,
    8,
    6000,
    12000,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Sample Inventory Transactions
INSERT INTO inventory_transactions (id, item_id, type, quantity_change, stock_after, note, recorded_by) VALUES
  ('66666666-6666-4666-8666-666666666601', '55555555-5555-4555-8555-555555555502', 'in',  24, 48, 'Nhập 1 thùng Pepsi đầu tuần',      '11111111-1111-4111-8111-111111111102'),
  ('66666666-6666-4666-8666-666666666602', '55555555-5555-4555-8555-555555555502', 'out', -10, 38, 'Kiểm kê xuất bán ca sáng/chiều',   '11111111-1111-4111-8111-111111111102'),
  ('66666666-6666-4666-8666-666666666603', '55555555-5555-4555-8555-555555555503', 'audit', -4, 8, 'Chốt tồn tủ lạnh còn 8 lon Bò húc', '11111111-1111-4111-8111-111111111102')
ON CONFLICT (id) DO NOTHING;

-- Equipment Issues
INSERT INTO equipment_issues (id, station_name, category, issue_tags, description, priority, status, reported_by, assigned_to, resolution_note, repair_cost, resolved_at) VALUES
  (
    '77777777-7777-4777-8777-777777777701',
    'Máy 22',
    'Mạng',
    ARRAY['Mất mạng'],
    'Khách báo rớt mạng liên tục, đèn cổng LAN không sáng.',
    'urgent',
    'pending',
    '11111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111101',
    NULL,
    0,
    NULL
  ),
  (
    '77777777-7777-4777-8777-777777777702',
    'Máy 15',
    'Phím',
    ARRAY['Liệt phím'],
    'Phím Space và phím W bấm lúc ăn lúc không.',
    'normal',
    'in_progress',
    '11111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111101',
    NULL,
    0,
    NULL
  ),
  (
    '77777777-7777-4777-8777-777777777703',
    'Máy 08',
    'Chuột',
    ARRAY['Hỏng chuột'],
    'Chuột bị double-click nút trái.',
    'normal',
    'resolved',
    '11111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111101',
    'Đã thay switch chuột mới, test ổn định.',
    45000,
    now() - interval '3 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Sample Attendance Logs (today)
INSERT INTO attendance_logs (id, user_id, work_date, shift_name, status, check_in_time, late_minutes, note, recorded_by) VALUES
  ('88888888-8888-4888-8888-888888888801', '11111111-1111-4111-8111-111111111102', CURRENT_DATE, 'Ca Sáng', 'present', now() - interval '4 hours', 0, NULL, '11111111-1111-4111-8111-111111111102'),
  ('88888888-8888-4888-8888-888888888802', '11111111-1111-4111-8111-111111111101', CURRENT_DATE, 'Ca Chiều', 'late',   now() - interval '3 hours 45 minutes', 15, 'Kẹt xe đầu đường', '11111111-1111-4111-8111-111111111102')
ON CONFLICT (id) DO NOTHING;

-- Sample Revenue Report (yesterday)
INSERT INTO revenue_reports (id, report_date, shift_name, pc_revenue, service_revenue, other_revenue, cash_amount, transfer_amount, expense_amount, expense_note, actual_cash_counted, note, recorded_by) VALUES
  (
    '99999999-9999-4999-8999-999999999901',
    CURRENT_DATE - 1,
    'Ca Sáng',
    2300000,
    850000,
    200000,
    2150000,
    1200000,
    20000,
    'Mua đá viên cho quầy nước',
    2130000,
    'Két khớp số liệu',
    '11111111-1111-4111-8111-111111111102'
  )
ON CONFLICT (id) DO NOTHING;
