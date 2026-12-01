import crypto from "node:crypto";
import type {
  AiChatLog,
  AppSettings,
  AttendanceLog,
  InventoryItem,
  InventoryTransaction,
  RevenueReport,
  User,
} from "@/types/database";

/**
 * Returns true only when both Supabase URL and Service Role key are configured
 * with real (non-placeholder) values.
 */
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url || !url.startsWith("http") || url.includes("your-project-id")) {
    return false;
  }
  if (!key || key === "your-supabase-service-role-key") {
    return false;
  }
  return true;
}

/**
 * Returns true only when GEMINI_API_KEY is set to a non-placeholder value.
 */
export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!key || key === "your-gemini-api-key") {
    return false;
  }
  return true;
}

export function generateDemoId(): string {
  return crypto.randomUUID();
}

function sha256Hex(pin: string): string {
  return crypto.createHash("sha256").update(pin).digest("hex");
}

function getVietnamDateOffset(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function vnDateTimeToIso(dateStr: string, timeHm: string): string {
  return new Date(`${dateStr}T${timeHm}:00+07:00`).toISOString();
}

export interface DemoStore {
  users: User[];
  attendance_logs: AttendanceLog[];
  revenue_reports: RevenueReport[];
  inventory_items: InventoryItem[];
  inventory_transactions: InventoryTransaction[];
  ai_chat_logs: AiChatLog[];
  appSettings: AppSettings;
}

function createInitialDemoStore(): DemoStore {
  const nowIso = new Date().toISOString();
  const twoHoursAgoIso = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const threeHoursAgoIso = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const fourHoursAgoIso = new Date(Date.now() - 4 * 3_600_000).toISOString();
  const today = getVietnamDateOffset(0);
  const yesterday = getVietnamDateOffset(-1);

  return {
    users: [
      {
        id: "11111111-1111-4111-8111-111111111101",
        name: "Lan",
        role: "manager",
        pin_hash: sha256Hex("0000"),
        avatar_color: "#007AFF",
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "11111111-1111-4111-8111-111111111102",
        name: "Hùng",
        role: "manager",
        pin_hash: sha256Hex("0000"),
        avatar_color: "#34C759",
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "11111111-1111-4111-8111-111111111103",
        name: "Minh",
        role: "manager",
        pin_hash: sha256Hex("0000"),
        avatar_color: "#AF52DE",
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "11111111-1111-4111-8111-111111111104",
        name: "Trang",
        role: "manager",
        pin_hash: sha256Hex("0000"),
        avatar_color: "#FF9500",
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    inventory_items: [
      {
        id: "55555555-5555-4555-8555-555555555502",
        name: "Pepsi Lon 320ml",
        aliases: ["pepsi", "nước pepsi", "pepsi lon"],
        unit: "Lon",
        pack_unit: "Thùng",
        pack_quantity: 24,
        current_stock: 38,
        min_threshold: 12,
        cost_price: 8500,
        sell_price: 15000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555503",
        name: "Bò Húc (Red Bull)",
        aliases: ["bò húc", "red bull", "redbull", "nước tăng lực"],
        unit: "Lon",
        pack_unit: "Thùng",
        pack_quantity: 24,
        current_stock: 8,
        min_threshold: 12,
        cost_price: 10500,
        sell_price: 18000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555504",
        name: "Nước Suối Aquafina 500ml",
        aliases: ["nước suối", "aquafina", "nước lọc", "suối"],
        unit: "Chai",
        pack_unit: "Thùng",
        pack_quantity: 24,
        current_stock: 5,
        min_threshold: 10,
        cost_price: 3500,
        sell_price: 10000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555505",
        name: "Sting Dâu 330ml",
        aliases: ["sting", "sting dâu", "sting đỏ"],
        unit: "Chai",
        pack_unit: "Thùng",
        pack_quantity: 24,
        current_stock: 28,
        min_threshold: 12,
        cost_price: 8000,
        sell_price: 15000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555506",
        name: "Mì Ly Modern Lẩu Thái",
        aliases: ["mì ly", "modern", "mì hộp", "mì"],
        unit: "Ly",
        pack_unit: "Thùng",
        pack_quantity: 24,
        current_stock: 20,
        min_threshold: 10,
        cost_price: 7500,
        sell_price: 15000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555501",
        name: "Mì Hảo Hảo Tôm Chua Cay",
        aliases: ["mì hảo hảo", "hảo hảo", "mì tôm", "mì gói"],
        unit: "Gói",
        pack_unit: "Thùng",
        pack_quantity: 30,
        current_stock: 45,
        min_threshold: 15,
        cost_price: 4000,
        sell_price: 12000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: "55555555-5555-4555-8555-555555555507",
        name: "Snack Khoai Tây Lay's",
        aliases: ["snack", "bim bim", "lays", "khoai tây"],
        unit: "Gói",
        pack_unit: "Thùng",
        pack_quantity: 20,
        current_stock: 16,
        min_threshold: 8,
        cost_price: 6000,
        sell_price: 12000,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    inventory_transactions: [
      {
        id: "66666666-6666-4666-8666-666666666601",
        item_id: "55555555-5555-4555-8555-555555555502",
        type: "in",
        quantity_change: 24,
        stock_after: 48,
        note: "Nhập 1 thùng Pepsi đầu tuần",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: fourHoursAgoIso,
      },
      {
        id: "66666666-6666-4666-8666-666666666602",
        item_id: "55555555-5555-4555-8555-555555555502",
        type: "out",
        quantity_change: -10,
        stock_after: 38,
        note: "Kiểm kê xuất bán ca sáng/chiều",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: threeHoursAgoIso,
      },
      {
        id: "66666666-6666-4666-8666-666666666603",
        item_id: "55555555-5555-4555-8555-555555555503",
        type: "audit",
        quantity_change: -4,
        stock_after: 8,
        note: "Chốt tồn tủ lạnh còn 8 lon Bò húc",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: twoHoursAgoIso,
      },
    ],
    attendance_logs: [
      {
        id: "88888888-8888-4888-8888-888888888801",
        user_id: "11111111-1111-4111-8111-111111111101",
        work_date: today,
        shift_name: "Ca Sáng",
        status: "present",
        check_in_time: vnDateTimeToIso(today, "07:00"),
        check_out_time: vnDateTimeToIso(today, "15:00"),
        late_minutes: 0,
        note: "Đủ 8 giờ",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: fourHoursAgoIso,
        updated_at: fourHoursAgoIso,
      },
      {
        id: "88888888-8888-4888-8888-888888888802",
        user_id: "11111111-1111-4111-8111-111111111102",
        work_date: today,
        shift_name: "Ca Chiều",
        status: "present",
        check_in_time: vnDateTimeToIso(today, "15:00"),
        check_out_time: vnDateTimeToIso(today, "23:00"),
        late_minutes: 0,
        note: null,
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: threeHoursAgoIso,
        updated_at: threeHoursAgoIso,
      },
      {
        id: "88888888-8888-4888-8888-888888888803",
        user_id: "11111111-1111-4111-8111-111111111103",
        work_date: yesterday,
        shift_name: "Ca Sáng",
        status: "present",
        check_in_time: vnDateTimeToIso(yesterday, "07:00"),
        check_out_time: vnDateTimeToIso(yesterday, "15:00"),
        late_minutes: 0,
        note: null,
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: fourHoursAgoIso,
        updated_at: fourHoursAgoIso,
      },
      {
        id: "88888888-8888-4888-8888-888888888804",
        user_id: "11111111-1111-4111-8111-111111111104",
        work_date: yesterday,
        shift_name: "Ca Chiều",
        status: "present",
        check_in_time: vnDateTimeToIso(yesterday, "15:00"),
        check_out_time: vnDateTimeToIso(yesterday, "21:30"),
        late_minutes: 0,
        note: "Về sớm 1.5h",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: threeHoursAgoIso,
        updated_at: threeHoursAgoIso,
      },
    ],
    revenue_reports: [
      {
        id: "99999999-9999-4999-8999-999999999901",
        report_date: yesterday,
        shift_name: "Ca Sáng",
        pc_revenue: 2300000,
        service_revenue: 850000,
        other_revenue: 200000,
        cash_amount: 2150000,
        transfer_amount: 1200000,
        expense_amount: 20000,
        expense_note: "Mua đá viên cho quầy nước",
        actual_cash_counted: 2130000,
        note: "Két khớp số liệu",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: fourHoursAgoIso,
        updated_at: fourHoursAgoIso,
      },
      {
        id: "99999999-9999-4999-8999-999999999902",
        report_date: today,
        shift_name: "Ca Đêm",
        pc_revenue: 1650000,
        service_revenue: 520000,
        other_revenue: 0,
        cash_amount: 1470000,
        transfer_amount: 700000,
        expense_amount: 0,
        expense_note: null,
        actual_cash_counted: 1470000,
        note: "Bàn giao ca đêm",
        recorded_by: "11111111-1111-4111-8111-111111111101",
        created_at: threeHoursAgoIso,
        updated_at: threeHoursAgoIso,
      },
    ],
    ai_chat_logs: [],
    appSettings: {
      appName: "KOBE MANAGER",
      appPassword: process.env.APP_PASSWORD || "kobe",
    },
  };
}

const globalForDemo = globalThis as unknown as {
  __kobeDemoStore?: DemoStore;
};

export function getDemoStore(): DemoStore {
  if (!globalForDemo.__kobeDemoStore) {
    globalForDemo.__kobeDemoStore = createInitialDemoStore();
  } else if (!globalForDemo.__kobeDemoStore.appSettings) {
    globalForDemo.__kobeDemoStore.appSettings = {
      appName: "KOBE MANAGER",
      appPassword: process.env.APP_PASSWORD || "kobe",
    };
  }
  return globalForDemo.__kobeDemoStore;
}
