"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  getSession,
  setCachedAppPassword,
  verifyAppPasswordAsync,
} from "@/lib/auth";
import {
  generateDemoId,
  getDemoStore,
  isSupabaseConfigured,
} from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { InventoryItem, PublicUser } from "@/types/database";

export interface SettingsActionResult<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface SettingsPageData {
  employees: PublicUser[];
  items: InventoryItem[];
  appName: string;
}

export interface AddItemSettingsInput {
  name: string;
  unit: string;
  packUnit?: string | null;
  packQuantity?: number;
  currentStock?: number;
  minThreshold?: number;
  costPrice?: number;
  sellPrice?: number;
}

const PASTEL_AVATAR_COLORS = [
  "#8E63DF",
  "#E06D9E",
  "#2BB67D",
  "#E89B3C",
  "#7A4DD1",
  "#D96B98",
  "#5B8DEF",
];

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function toSafeInt(val: unknown, min = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.round(num));
}

function toPublicUser(user: PublicUser & { pin_hash?: string }): PublicUser {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    avatar_color: user.avatar_color,
    is_active: user.is_active,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function revalidateAppPaths(): void {
  revalidatePath("/settings");
  revalidatePath("/attendance");
  revalidatePath("/inventory");
  revalidatePath("/");
}

export async function getSettingsData(): Promise<
  SettingsActionResult<SettingsPageData>
> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const employees = store.users
      .filter((u) => u.is_active)
      .map(toPublicUser)
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
    const items = store.inventory_items
      .filter((i) => i.is_active)
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));

    return {
      success: true,
      data: {
        employees,
        items,
        appName: store.appSettings?.appName || "KOBE MANAGER",
      },
    };
  }

  const supabase = getSupabaseAdmin();

  const [
    { data: usersData, error: usersErr },
    { data: itemsData, error: itemsErr },
    settingsRes,
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, name, role, avatar_color, is_active, created_at, updated_at")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("inventory_items")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("app_settings")
      .select("app_name")
      .limit(1)
      .maybeSingle(),
  ]);

  if (usersErr) {
    return {
      success: false,
      error: `Không thể tải danh sách nhân viên: ${usersErr.message}`,
    };
  }
  if (itemsErr) {
    return {
      success: false,
      error: `Không thể tải danh sách mặt hàng: ${itemsErr.message}`,
    };
  }

  const appName =
    !settingsRes.error &&
    settingsRes.data &&
    typeof settingsRes.data.app_name === "string" &&
    settingsRes.data.app_name.trim().length > 0
      ? settingsRes.data.app_name.trim()
      : "KOBE MANAGER";

  return {
    success: true,
    data: {
      employees: (usersData ?? []) as PublicUser[],
      items: (itemsData ?? []) as InventoryItem[],
      appName,
    },
  };
}

export async function addEmployeeFromSettings(
  name: string
): Promise<SettingsActionResult<PublicUser>> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (trimmedName.length < 1) {
    return { success: false, error: "Vui lòng nhập tên nhân viên." };
  }
  if (trimmedName.length > 60) {
    return { success: false, error: "Tên nhân viên tối đa 60 ký tự." };
  }

  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const duplicate = store.users.find(
      (u) =>
        u.is_active &&
        u.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      return {
        success: false,
        error: `Nhân viên "${trimmedName}" đã tồn tại.`,
      };
    }

    const color =
      PASTEL_AVATAR_COLORS[store.users.length % PASTEL_AVATAR_COLORS.length];

    const newUser = {
      id: generateDemoId(),
      name: trimmedName,
      role: "manager" as const,
      pin_hash: sha256Hex("0000"),
      avatar_color: color,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    store.users.push(newUser);
    revalidateAppPaths();
    return { success: true, data: toPublicUser(newUser) };
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("is_active", true)
    .ilike("name", trimmedName)
    .limit(1);

  if (existing && existing.length > 0) {
    return {
      success: false,
      error: `Nhân viên "${trimmedName}" đã tồn tại.`,
    };
  }

  const { count } = await supabase
    .from("users")
    .select("id", { count: "exact", head: true });
  const color =
    PASTEL_AVATAR_COLORS[(count ?? 0) % PASTEL_AVATAR_COLORS.length];

  const { data: inserted, error } = await supabase
    .from("users")
    .insert({
      name: trimmedName,
      role: "manager",
      pin_hash: sha256Hex("0000"),
      avatar_color: color,
      is_active: true,
      updated_at: nowIso,
    })
    .select("id, name, role, avatar_color, is_active, created_at, updated_at")
    .single();

  if (error || !inserted) {
    return {
      success: false,
      error: `Không thể thêm nhân viên: ${error?.message ?? "Lỗi không xác định"}`,
    };
  }

  revalidateAppPaths();
  return { success: true, data: inserted as PublicUser };
}

export async function deleteEmployeeFromSettings(
  userId: string
): Promise<SettingsActionResult> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  if (!userId) {
    return { success: false, error: "Thiếu ID nhân viên cần xóa." };
  }

  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const target = store.users.find((u) => u.id === userId && u.is_active);
    if (!target) {
      return { success: false, error: "Không tìm thấy nhân viên." };
    }
    target.is_active = false;
    target.updated_at = nowIso;
    revalidateAppPaths();
    return { success: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("users")
    .update({ is_active: false, updated_at: nowIso })
    .eq("id", userId);

  if (error) {
    return {
      success: false,
      error: `Không thể xóa nhân viên: ${error.message}`,
    };
  }

  revalidateAppPaths();
  return { success: true };
}

export async function addItemFromSettings(
  input: AddItemSettingsInput
): Promise<SettingsActionResult<InventoryItem>> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  const trimmedName = typeof input.name === "string" ? input.name.trim() : "";
  const trimmedUnit =
    typeof input.unit === "string" && input.unit.trim()
      ? input.unit.trim()
      : "Lon";

  if (!trimmedName) {
    return { success: false, error: "Vui lòng nhập tên mặt hàng." };
  }
  if (trimmedName.length > 80) {
    return { success: false, error: "Tên mặt hàng tối đa 80 ký tự." };
  }

  const packUnit =
    typeof input.packUnit === "string" && input.packUnit.trim()
      ? input.packUnit.trim()
      : null;
  const packQuantity = toSafeInt(input.packQuantity ?? 24, 1);
  const currentStock = toSafeInt(input.currentStock ?? 0, 0);
  const minThreshold = toSafeInt(input.minThreshold ?? 10, 0);
  const costPrice = toSafeInt(input.costPrice ?? 0, 0);
  const sellPrice = toSafeInt(input.sellPrice ?? 0, 0);
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const duplicate = store.inventory_items.find(
      (i) =>
        i.is_active &&
        i.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      return {
        success: false,
        error: `Mặt hàng "${trimmedName}" đã tồn tại trong kho.`,
      };
    }

    const newItem: InventoryItem = {
      id: generateDemoId(),
      name: trimmedName,
      aliases: [trimmedName.toLowerCase()],
      unit: trimmedUnit,
      pack_unit: packUnit,
      pack_quantity: packQuantity,
      current_stock: currentStock,
      min_threshold: minThreshold,
      cost_price: costPrice,
      sell_price: sellPrice,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    store.inventory_items.push(newItem);
    revalidateAppPaths();
    return { success: true, data: newItem };
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("inventory_items")
    .select("id")
    .eq("is_active", true)
    .ilike("name", trimmedName)
    .limit(1);

  if (existing && existing.length > 0) {
    return {
      success: false,
      error: `Mặt hàng "${trimmedName}" đã tồn tại trong kho.`,
    };
  }

  const { data: inserted, error } = await supabase
    .from("inventory_items")
    .insert({
      name: trimmedName,
      aliases: [trimmedName.toLowerCase()],
      unit: trimmedUnit,
      pack_unit: packUnit,
      pack_quantity: packQuantity,
      current_stock: currentStock,
      min_threshold: minThreshold,
      cost_price: costPrice,
      sell_price: sellPrice,
      is_active: true,
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (error || !inserted) {
    return {
      success: false,
      error: `Không thể thêm mặt hàng: ${error?.message ?? "Lỗi không xác định"}`,
    };
  }

  revalidateAppPaths();
  return { success: true, data: inserted as InventoryItem };
}

export async function deleteItemFromSettings(
  itemId: string
): Promise<SettingsActionResult> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  if (!itemId) {
    return { success: false, error: "Thiếu ID mặt hàng cần xóa." };
  }

  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const target = store.inventory_items.find(
      (i) => i.id === itemId && i.is_active
    );
    if (!target) {
      return { success: false, error: "Không tìm thấy mặt hàng." };
    }
    target.is_active = false;
    target.updated_at = nowIso;
    revalidateAppPaths();
    return { success: true };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("inventory_items")
    .update({ is_active: false, updated_at: nowIso })
    .eq("id", itemId);

  if (error) {
    return {
      success: false,
      error: `Không thể xóa mặt hàng: ${error.message}`,
    };
  }

  revalidateAppPaths();
  return { success: true };
}

export async function changeAppPassword(
  currentPassword: string,
  newPassword: string
): Promise<SettingsActionResult> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  const currentTrimmed =
    typeof currentPassword === "string" ? currentPassword.trim() : "";
  const newTrimmed =
    typeof newPassword === "string" ? newPassword.trim() : "";

  if (!currentTrimmed) {
    return { success: false, error: "Vui lòng nhập mật khẩu hiện tại." };
  }
  if (newTrimmed.length < 3) {
    return {
      success: false,
      error: "Mật khẩu mới phải có ít nhất 3 ký tự.",
    };
  }

  const isCurrentValid = await verifyAppPasswordAsync(currentTrimmed);
  if (!isCurrentValid) {
    return { success: false, error: "Mật khẩu hiện tại không đúng." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    store.appSettings.appPassword = newTrimmed;
    revalidatePath("/settings");
    return { success: true };
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { data: existing } = await supabase
    .from("app_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("app_settings")
      .update({ app_password: newTrimmed, updated_at: nowIso })
      .eq("id", existing.id);

    if (error) {
      return {
        success: false,
        error: `Không thể cập nhật mật khẩu: ${error.message}`,
      };
    }
  } else {
    const { error } = await supabase.from("app_settings").insert({
      app_name: "KOBE MANAGER",
      app_password: newTrimmed,
      updated_at: nowIso,
    });

    if (error) {
      return {
        success: false,
        error: `Không thể lưu mật khẩu mới: ${error.message}`,
      };
    }
  }

  setCachedAppPassword(newTrimmed);
  revalidatePath("/settings");
  return { success: true };
}

export async function updateAppName(
  appName: string
): Promise<SettingsActionResult<{ appName: string }>> {
  const session = await getSession();
  if (!session) {
    return {
      success: false,
      error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  const trimmed = typeof appName === "string" ? appName.trim() : "";
  if (!trimmed) {
    return { success: false, error: "Vui lòng nhập tên hiển thị ứng dụng." };
  }
  if (trimmed.length > 40) {
    return { success: false, error: "Tên ứng dụng tối đa 40 ký tự." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    store.appSettings.appName = trimmed;
    revalidateAppPaths();
    return { success: true, data: { appName: trimmed } };
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { data: existing } = await supabase
    .from("app_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("app_settings")
      .update({ app_name: trimmed, updated_at: nowIso })
      .eq("id", existing.id);

    if (error) {
      return {
        success: false,
        error: `Không thể cập nhật tên ứng dụng: ${error.message}`,
      };
    }
  } else {
    const { error } = await supabase.from("app_settings").insert({
      app_name: trimmed,
      app_password: process.env.APP_PASSWORD || "kobe",
      updated_at: nowIso,
    });

    if (error) {
      return {
        success: false,
        error: `Không thể lưu tên ứng dụng: ${error.message}`,
      };
    }
  }

  revalidateAppPaths();
  return { success: true, data: { appName: trimmed } };
}
