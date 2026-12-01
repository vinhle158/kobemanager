export type UserRole = "admin" | "manager";

export type AttendanceStatus =
  | "present"
  | "late"
  | "excused_leave"
  | "unexcused_leave";

export type InventoryTransactionType = "in" | "out" | "audit";

export type AiChatStatus =
  | "pending_confirm"
  | "confirmed"
  | "cancelled"
  | "undone";

export interface User {
  id: string;
  name: string;
  role: UserRole;
  pin_hash: string;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export type PublicUser = Omit<User, "pin_hash">;

export interface AttendanceLog {
  id: string;
  user_id: string;
  work_date: string;
  shift_name: string;
  status: AttendanceStatus;
  check_in_time: string | null;
  check_out_time: string | null;
  late_minutes: number;
  note: string | null;
  recorded_by: string;
  created_at: string;
  updated_at?: string;
}

export interface RevenueReport {
  id: string;
  report_date: string;
  shift_name: string;
  pc_revenue: number;
  service_revenue: number;
  other_revenue: number;
  cash_amount: number;
  transfer_amount: number;
  expense_amount: number;
  expense_note: string | null;
  actual_cash_counted: number | null;
  note: string | null;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  aliases: string[];
  unit: string;
  pack_unit: string | null;
  pack_quantity: number;
  current_stock: number;
  min_threshold: number;
  cost_price: number;
  sell_price: number;
  is_active: boolean;
  created_at?: string;
  updated_at: string;
}

export interface InventoryTransaction {
  id: string;
  item_id: string;
  type: InventoryTransactionType;
  quantity_change: number;
  stock_after: number;
  note: string | null;
  recorded_by: string;
  created_at: string;
}

export interface AiChatLog {
  id: string;
  user_id: string;
  prompt_text: string;
  detected_intent: string;
  parsed_payload: Record<string, unknown>;
  status: AiChatStatus;
  created_at: string;
  updated_at?: string;
}

export interface AppSettings {
  appName: string;
  appPassword: string;
}
