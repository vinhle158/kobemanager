"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import {
  generateDemoId,
  getDemoStore,
  isSupabaseConfigured,
} from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { InventoryItem, InventoryTransaction } from "@/types/database";

export interface InventoryTransactionWithDetails extends InventoryTransaction {
  item_name: string;
  item_unit: string;
  recorded_by_name: string;
}

export interface InventoryActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

function toSafeInt(val: unknown, min = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.round(num));
}

export async function getInventoryData(): Promise<
  InventoryActionResult<{
    items: InventoryItem[];
    transactions: InventoryTransactionWithDetails[];
    userRole: string;
  }>
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
  }

  let rawItems: InventoryItem[];
  let rawTxs: InventoryTransaction[];
  let usersList: { id: string; name: string }[];

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    rawItems = store.inventory_items
      .filter((i) => i.is_active)
      .sort((a, b) => a.name.localeCompare(b.name));
    rawTxs = [...store.inventory_transactions]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 40);
    usersList = store.users.map((u) => ({ id: u.id, name: u.name }));
  } else {
    const supabase = getSupabaseAdmin();

    const [
      { data: itemsData, error: itemsErr },
      { data: txData, error: txErr },
      { data: usersData, error: usersErr },
    ] = await Promise.all([
      supabase
        .from("inventory_items")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("inventory_transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
      supabase.from("users").select("id, name"),
    ]);

    if (itemsErr) {
      return { ok: false, error: `Không thể tải danh sách kho hàng: ${itemsErr.message}` };
    }
    if (txErr) {
      return { ok: false, error: `Không thể tải lịch sử kho: ${txErr.message}` };
    }
    if (usersErr) {
      return { ok: false, error: `Không thể tải danh sách nhân sự: ${usersErr.message}` };
    }

    rawItems = (itemsData ?? []) as InventoryItem[];
    rawTxs = (txData ?? []) as InventoryTransaction[];
    usersList = (usersData ?? []) as { id: string; name: string }[];
  }

  const items: InventoryItem[] = rawItems.map((item) => ({
    ...item,
    pack_quantity: Number(item.pack_quantity ?? 1),
    current_stock: Number(item.current_stock ?? 0),
    min_threshold: Number(item.min_threshold ?? 5),
    cost_price: Number(item.cost_price ?? 0),
    sell_price: Number(item.sell_price ?? 0),
    aliases: Array.isArray(item.aliases) ? item.aliases : [],
  }));

  const itemMap = new Map<string, InventoryItem>();
  for (const it of items) {
    itemMap.set(it.id, it);
  }

  const userMap = new Map<string, string>();
  for (const u of usersList) {
    userMap.set(u.id, u.name);
  }

  const transactions: InventoryTransactionWithDetails[] = rawTxs.map((tx) => {
    const matchedItem = itemMap.get(tx.item_id);
    return {
      ...tx,
      quantity_change: Number(tx.quantity_change ?? 0),
      stock_after: Number(tx.stock_after ?? 0),
      item_name: matchedItem?.name ?? "Mặt hàng đã ẩn",
      item_unit: matchedItem?.unit ?? "đv",
      recorded_by_name: userMap.get(tx.recorded_by) ?? "Không rõ",
    };
  });

  return {
    ok: true,
    data: {
      items,
      transactions,
      userRole: session.role,
    },
  };
}

export async function stockInItem(input: {
  itemId: string;
  quantity: number;
  usePackUnit: boolean;
  note?: string;
}): Promise<
  InventoryActionResult<{
    item: InventoryItem;
    addedBaseQuantity: number;
  }>
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  const qty = toSafeInt(input.quantity, 0);
  if (qty <= 0) {
    return { ok: false, error: "Số lượng nhập phải lớn hơn 0." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const item = store.inventory_items.find((i) => i.id === input.itemId);
    if (!item) {
      return { ok: false, error: "Không tìm thấy mặt hàng trong kho." };
    }

    const packQty = Number(item.pack_quantity ?? 1);
    const usePack = Boolean(input.usePackUnit && item.pack_unit && packQty > 1);
    const addedBaseQuantity = usePack ? qty * packQty : qty;
    const newStock = Number(item.current_stock ?? 0) + addedBaseQuantity;
    const autoNote = usePack
      ? `Nhập ${qty} ${item.pack_unit} (${addedBaseQuantity} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
      : `Nhập ${qty} ${item.unit}${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`;

    const nowIso = new Date().toISOString();
    item.current_stock = newStock;
    item.updated_at = nowIso;

    store.inventory_transactions.unshift({
      id: generateDemoId(),
      item_id: input.itemId,
      type: "in",
      quantity_change: addedBaseQuantity,
      stock_after: newStock,
      note: autoNote,
      recorded_by: session.userId,
      created_at: nowIso,
    });

    revalidatePath("/inventory");
    revalidatePath("/");

    return {
      ok: true,
      data: {
        item,
        addedBaseQuantity,
      },
    };
  }

  const supabase = getSupabaseAdmin();
  const { data: item, error: fetchErr } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("id", input.itemId)
    .single();

  if (fetchErr || !item) {
    return { ok: false, error: "Không tìm thấy mặt hàng trong kho." };
  }

  const packQty = Number(item.pack_quantity ?? 1);
  const usePack = Boolean(input.usePackUnit && item.pack_unit && packQty > 1);
  const addedBaseQuantity = usePack ? qty * packQty : qty;
  const newStock = Number(item.current_stock ?? 0) + addedBaseQuantity;

  const autoNote = usePack
    ? `Nhập ${qty} ${item.pack_unit} (${addedBaseQuantity} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
    : `Nhập ${qty} ${item.unit}${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`;

  const { data: updatedItem, error: updateErr } = await supabase
    .from("inventory_items")
    .update({ current_stock: newStock })
    .eq("id", input.itemId)
    .select("*")
    .single();

  if (updateErr) {
    return { ok: false, error: `Không thể cập nhật tồn kho: ${updateErr.message}` };
  }

  const { error: txErr } = await supabase.from("inventory_transactions").insert({
    item_id: input.itemId,
    type: "in",
    quantity_change: addedBaseQuantity,
    stock_after: newStock,
    note: autoNote,
    recorded_by: session.userId,
  });

  if (txErr) {
    return { ok: false, error: `Đã cộng kho nhưng lỗi ghi lịch sử: ${txErr.message}` };
  }

  revalidatePath("/inventory");
  revalidatePath("/");

  return {
    ok: true,
    data: {
      item: updatedItem as InventoryItem,
      addedBaseQuantity,
    },
  };
}

export async function auditItemStock(input: {
  itemId: string;
  actualStock: number;
  note?: string;
}): Promise<
  InventoryActionResult<{
    item: InventoryItem;
    previousStock: number;
    actualStock: number;
    consumedQuantity: number;
  }>
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  const actualStock = toSafeInt(input.actualStock, 0);

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const item = store.inventory_items.find((i) => i.id === input.itemId);
    if (!item) {
      return { ok: false, error: "Không tìm thấy mặt hàng trong kho." };
    }

    const previousStock = Number(item.current_stock ?? 0);
    const quantityChange = actualStock - previousStock;
    const consumedQuantity = previousStock - actualStock;

    const autoNote =
      consumedQuantity > 0
        ? `Kiểm kê chốt tồn: còn ${actualStock} ${item.unit} (đã tiêu thụ ${consumedQuantity} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
        : consumedQuantity < 0
          ? `Kiểm kê chốt tồn: còn ${actualStock} ${item.unit} (dư ${Math.abs(consumedQuantity)} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
          : `Kiểm kê chốt tồn: khớp ${actualStock} ${item.unit}${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`;

    const nowIso = new Date().toISOString();
    item.current_stock = actualStock;
    item.updated_at = nowIso;

    store.inventory_transactions.unshift({
      id: generateDemoId(),
      item_id: input.itemId,
      type: "audit",
      quantity_change: quantityChange,
      stock_after: actualStock,
      note: autoNote,
      recorded_by: session.userId,
      created_at: nowIso,
    });

    revalidatePath("/inventory");
    revalidatePath("/");

    return {
      ok: true,
      data: {
        item,
        previousStock,
        actualStock,
        consumedQuantity,
      },
    };
  }

  const supabase = getSupabaseAdmin();
  const { data: item, error: fetchErr } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("id", input.itemId)
    .single();

  if (fetchErr || !item) {
    return { ok: false, error: "Không tìm thấy mặt hàng trong kho." };
  }

  const previousStock = Number(item.current_stock ?? 0);
  const quantityChange = actualStock - previousStock;
  const consumedQuantity = previousStock - actualStock;

  const autoNote =
    consumedQuantity > 0
      ? `Kiểm kê chốt tồn: còn ${actualStock} ${item.unit} (đã tiêu thụ ${consumedQuantity} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
      : consumedQuantity < 0
        ? `Kiểm kê chốt tồn: còn ${actualStock} ${item.unit} (dư ${Math.abs(consumedQuantity)} ${item.unit})${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`
        : `Kiểm kê chốt tồn: khớp ${actualStock} ${item.unit}${input.note?.trim() ? ` - ${input.note.trim()}` : ""}`;

  const { data: updatedItem, error: updateErr } = await supabase
    .from("inventory_items")
    .update({ current_stock: actualStock })
    .eq("id", input.itemId)
    .select("*")
    .single();

  if (updateErr) {
    return { ok: false, error: `Không thể cập nhật tồn kho: ${updateErr.message}` };
  }

  const { error: txErr } = await supabase.from("inventory_transactions").insert({
    item_id: input.itemId,
    type: "audit",
    quantity_change: quantityChange,
    stock_after: actualStock,
    note: autoNote,
    recorded_by: session.userId,
  });

  if (txErr) {
    return { ok: false, error: `Đã chốt tồn nhưng lỗi ghi lịch sử: ${txErr.message}` };
  }

  revalidatePath("/inventory");
  revalidatePath("/");

  return {
    ok: true,
    data: {
      item: updatedItem as InventoryItem,
      previousStock,
      actualStock,
      consumedQuantity,
    },
  };
}

export async function createInventoryItem(input: {
  name: string;
  unit: string;
  pack_unit?: string | null;
  pack_quantity?: number;
  current_stock?: number;
  min_threshold?: number;
  cost_price?: number;
  sell_price?: number;
  aliasesText?: string;
}): Promise<InventoryActionResult<InventoryItem>> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  const name = input.name?.trim();
  const unit = input.unit?.trim();
  if (!name) {
    return { ok: false, error: "Vui lòng nhập tên mặt hàng." };
  }
  if (!unit) {
    return { ok: false, error: "Vui lòng nhập đơn vị tính cơ sở (vd: Lon, Gói, Chai)." };
  }

  const packUnit = input.pack_unit?.trim() || null;
  const packQuantity = packUnit ? toSafeInt(input.pack_quantity, 1) : 1;
  const currentStock = toSafeInt(input.current_stock, 0);
  const minThreshold = toSafeInt(input.min_threshold, 5);
  const costPrice = toSafeInt(input.cost_price, 0);
  const sellPrice = toSafeInt(input.sell_price, 0);

  const aliases = (input.aliasesText ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!aliases.includes(name.toLowerCase())) {
    aliases.unshift(name.toLowerCase());
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const created: InventoryItem = {
      id: generateDemoId(),
      name,
      unit,
      pack_unit: packUnit,
      pack_quantity: packQuantity,
      current_stock: currentStock,
      min_threshold: minThreshold,
      cost_price: costPrice,
      sell_price: sellPrice,
      aliases,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.inventory_items.push(created);

    if (currentStock > 0) {
      store.inventory_transactions.unshift({
        id: generateDemoId(),
        item_id: created.id,
        type: "in",
        quantity_change: currentStock,
        stock_after: currentStock,
        note: `Tồn kho ban đầu khi tạo mặt hàng (${currentStock} ${unit})`,
        recorded_by: session.userId,
        created_at: nowIso,
      });
    }

    revalidatePath("/inventory");
    revalidatePath("/");

    return { ok: true, data: created };
  }

  const supabase = getSupabaseAdmin();
  const { data: created, error: createErr } = await supabase
    .from("inventory_items")
    .insert({
      name,
      unit,
      pack_unit: packUnit,
      pack_quantity: packQuantity,
      current_stock: currentStock,
      min_threshold: minThreshold,
      cost_price: costPrice,
      sell_price: sellPrice,
      aliases,
      is_active: true,
    })
    .select("*")
    .single();

  if (createErr || !created) {
    return { ok: false, error: `Không thể thêm mặt hàng: ${createErr?.message ?? "Lỗi"}` };
  }

  if (currentStock > 0) {
    await supabase.from("inventory_transactions").insert({
      item_id: created.id,
      type: "in",
      quantity_change: currentStock,
      stock_after: currentStock,
      note: `Tồn kho ban đầu khi tạo mặt hàng (${currentStock} ${unit})`,
      recorded_by: session.userId,
    });
  }

  revalidatePath("/inventory");
  revalidatePath("/");

  return { ok: true, data: created as InventoryItem };
}
