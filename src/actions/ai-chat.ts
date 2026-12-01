"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  generateDemoId,
  getDemoStore,
  isSupabaseConfigured,
  type DemoStore,
} from "@/lib/demo-store";
import {
  analyzePromptWithGemini,
  type DynamicContext,
  type GeminiAnalysisResult,
  type ParsedAiAction,
  type QueryReportTopic,
} from "@/lib/gemini";

export interface QueryReportData {
  title: string;
  items: Array<{
    label: string;
    value: string;
    tone?: "default" | "blue" | "green" | "orange" | "red";
  }>;
  details: string[];
}

export interface AnalyzePromptResponse {
  success: boolean;
  error?: string;
  logId?: string;
  analysis?: GeminiAnalysisResult;
  queryResults?: QueryReportData[];
  permissionDeniedMessage?: string;
}

export interface ConfirmActionResponse {
  success: boolean;
  error?: string;
  confirmedAt?: string;
  resultMessages?: string[];
}

export interface UndoActionResponse {
  success: boolean;
  error?: string;
  message?: string;
}

interface UndoRecord {
  table: string;
  operation: "insert" | "update";
  rowId: string;
  previousData?: Record<string, unknown>;
}

function getVietnamDateAndShift(): { currentDate: string; currentShift: string } {
  const now = new Date();
  const currentDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10);

  let currentShift = "Ca Đêm";
  if (hour >= 7 && hour < 15) {
    currentShift = "Ca Sáng";
  } else if (hour >= 15 && hour < 23) {
    currentShift = "Ca Chiều";
  }

  return { currentDate, currentShift };
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}đ`;
}

function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function toVietnamIso(dateStr: string, timeHm: string): string {
  return new Date(`${dateStr}T${timeHm}:00+07:00`).toISOString();
}

function computeLogHours(checkIn: string | null, checkOut: string | null): number {
  if (checkIn && checkOut) {
    const s = new Date(checkIn).getTime();
    const e = new Date(checkOut).getTime();
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
      return Math.round(((e - s) / 3_600_000) * 10) / 10;
    }
  }
  return 0;
}

function executeDemoQueryReports(
  actions: ParsedAiAction[],
  defaultDate: string
): QueryReportData[] {
  const store = getDemoStore();
  const results: QueryReportData[] = [];

  for (const action of actions) {
    if (action.intent !== "query_report" || !action.query_report) continue;
    const { query_types, date, item_name } = action.query_report;
    const targetDate = date || defaultDate;
    const topics: QueryReportTopic[] =
      query_types.length > 0 ? query_types : ["inventory"];

    for (const topic of topics) {
      if (topic === "revenue") {
        const rows = store.revenue_reports
          .filter((r) => r.report_date === targetDate)
          .sort((a, b) => a.created_at.localeCompare(b.created_at));
        const totalPc = rows.reduce((s, r) => s + Number(r.pc_revenue || 0), 0);
        const totalService = rows.reduce(
          (s, r) => s + Number(r.service_revenue || 0),
          0
        );
        const totalOther = rows.reduce(
          (s, r) => s + Number(r.other_revenue || 0),
          0
        );
        const totalExpense = rows.reduce(
          (s, r) => s + Number(r.expense_amount || 0),
          0
        );
        const grandTotal = totalPc + totalService + totalOther;

        results.push({
          title: `Doanh thu ngày ${targetDate}`,
          items: [
            { label: "Tổng thu", value: formatVnd(grandTotal), tone: "blue" },
            { label: "Tiền giờ máy", value: formatVnd(totalPc), tone: "default" },
            { label: "Dịch vụ", value: formatVnd(totalService), tone: "green" },
            {
              label: "Chi phí",
              value: formatVnd(totalExpense),
              tone: totalExpense > 0 ? "orange" : "default",
            },
          ],
          details:
            rows.length === 0
              ? [`Chưa có báo cáo doanh thu nào cho ngày ${targetDate}.`]
              : rows.map(
                  (r) =>
                    `${r.shift_name}: Máy ${formatVnd(Number(r.pc_revenue))} · Dịch vụ ${formatVnd(Number(r.service_revenue))} · CK ${formatVnd(Number(r.transfer_amount))}`
                ),
        });
      }

      if (topic === "inventory") {
        const allItems = store.inventory_items
          .filter((it) => it.is_active)
          .sort((a, b) => a.current_stock - b.current_stock);
        const filtered = item_name
          ? allItems.filter((it) => {
              const q = item_name.toLowerCase();
              return (
                it.name.toLowerCase().includes(q) ||
                it.aliases.some((a) => a.toLowerCase().includes(q))
              );
            })
          : allItems;
        const lowStock = allItems.filter(
          (it) => it.current_stock <= it.min_threshold
        );

        results.push({
          title: item_name
            ? `Tồn kho: ${item_name}`
            : "Tình hình kho nước hiện tại",
          items: [
            {
              label: "Tổng mặt hàng",
              value: `${filtered.length} món`,
              tone: "blue",
            },
            {
              label: "Sắp hết hàng",
              value: `${lowStock.length} món`,
              tone: lowStock.length > 0 ? "red" : "green",
            },
          ],
          details:
            filtered.length === 0
              ? [`Không tìm thấy mặt hàng "${item_name ?? ""}" trong kho.`]
              : filtered.slice(0, 8).map((it) => {
                  const warn =
                    it.current_stock <= it.min_threshold ? " (Sắp hết)" : "";
                  return `${it.name}: còn ${it.current_stock} ${it.unit}${warn}`;
                }),
        });
      }

      if (topic === "attendance") {
        const userMap = new Map(store.users.map((u) => [u.id, u.name]));
        const logs = store.attendance_logs.filter(
          (l) => l.work_date === targetDate
        );
        const totalHours = logs.reduce(
          (sum, l) => sum + computeLogHours(l.check_in_time, l.check_out_time),
          0
        );

        results.push({
          title: `Chấm công ngày ${targetDate}`,
          items: [
            {
              label: "Số ca đã chấm",
              value: `${logs.length} ca`,
              tone: "blue",
            },
            {
              label: "Tổng giờ làm",
              value: `${Math.round(totalHours * 10) / 10} giờ`,
              tone: "green",
            },
          ],
          details:
            logs.length === 0
              ? [`Chưa có dữ liệu chấm công ngày ${targetDate}.`]
              : logs.map((l) => {
                  const name = userMap.get(l.user_id) ?? "Nhân viên";
                  const hrs = computeLogHours(l.check_in_time, l.check_out_time);
                  return `${name} (${l.shift_name}): ${hrs > 0 ? `${hrs} giờ` : l.status}`;
                }),
        });
      }
    }
  }

  return results;
}

async function executeQueryReports(
  actions: ParsedAiAction[],
  defaultDate: string
): Promise<QueryReportData[]> {
  if (!isSupabaseConfigured()) {
    return executeDemoQueryReports(actions, defaultDate);
  }

  const supabase = getSupabaseAdmin();
  const results: QueryReportData[] = [];

  for (const action of actions) {
    if (action.intent !== "query_report" || !action.query_report) continue;
    const { query_types, date, item_name } = action.query_report;
    const targetDate = date || defaultDate;
    const topics: QueryReportTopic[] =
      query_types.length > 0 ? query_types : ["inventory"];

    for (const topic of topics) {
      if (topic === "revenue") {
        const { data: rows } = await supabase
          .from("revenue_reports")
          .select("*")
          .eq("report_date", targetDate)
          .order("created_at", { ascending: true });

        const list = rows ?? [];
        const totalPc = list.reduce((s, r) => s + Number(r.pc_revenue || 0), 0);
        const totalService = list.reduce(
          (s, r) => s + Number(r.service_revenue || 0),
          0
        );
        const totalOther = list.reduce(
          (s, r) => s + Number(r.other_revenue || 0),
          0
        );
        const totalExpense = list.reduce(
          (s, r) => s + Number(r.expense_amount || 0),
          0
        );
        const grandTotal = totalPc + totalService + totalOther;

        results.push({
          title: `Doanh thu ngày ${targetDate}`,
          items: [
            { label: "Tổng thu", value: formatVnd(grandTotal), tone: "blue" },
            { label: "Tiền giờ máy", value: formatVnd(totalPc), tone: "default" },
            { label: "Dịch vụ", value: formatVnd(totalService), tone: "green" },
            {
              label: "Chi phí",
              value: formatVnd(totalExpense),
              tone: totalExpense > 0 ? "orange" : "default",
            },
          ],
          details:
            list.length === 0
              ? [`Chưa có báo cáo doanh thu nào cho ngày ${targetDate}.`]
              : list.map(
                  (r) =>
                    `${r.shift_name}: Máy ${formatVnd(Number(r.pc_revenue))} · Dịch vụ ${formatVnd(Number(r.service_revenue))} · CK ${formatVnd(Number(r.transfer_amount))}`
                ),
        });
      }

      if (topic === "inventory") {
        const { data: items } = await supabase
          .from("inventory_items")
          .select("id, name, aliases, unit, current_stock, min_threshold")
          .eq("is_active", true)
          .order("current_stock", { ascending: true });

        const list = items ?? [];
        const filtered = item_name
          ? list.filter((it) => {
              const q = item_name.toLowerCase();
              const inName = String(it.name).toLowerCase().includes(q);
              const inAliases = Array.isArray(it.aliases)
                ? it.aliases.some((a: string) => a.toLowerCase().includes(q))
                : false;
              return inName || inAliases;
            })
          : list;

        const lowStock = list.filter(
          (it) => Number(it.current_stock) <= Number(it.min_threshold)
        );

        results.push({
          title: item_name
            ? `Tồn kho: ${item_name}`
            : "Tình hình kho nước hiện tại",
          items: [
            {
              label: "Tổng mặt hàng",
              value: `${filtered.length} món`,
              tone: "blue",
            },
            {
              label: "Sắp hết hàng",
              value: `${lowStock.length} món`,
              tone: lowStock.length > 0 ? "red" : "green",
            },
          ],
          details:
            filtered.length === 0
              ? [`Không tìm thấy mặt hàng "${item_name ?? ""}" trong kho.`]
              : filtered.slice(0, 8).map((it) => {
                  const warn =
                    Number(it.current_stock) <= Number(it.min_threshold)
                      ? " (Sắp hết)"
                      : "";
                  return `${it.name}: còn ${it.current_stock} ${it.unit}${warn}`;
                }),
        });
      }

      if (topic === "attendance") {
        const [{ data: logs }, { data: users }] = await Promise.all([
          supabase
            .from("attendance_logs")
            .select("*")
            .eq("work_date", targetDate),
          supabase.from("users").select("id, name"),
        ]);
        const userMap = new Map(
          (users ?? []).map((u) => [String(u.id), String(u.name)])
        );
        const list = logs ?? [];
        const totalHours = list.reduce(
          (sum, l) =>
            sum +
            computeLogHours(
              l.check_in_time as string | null,
              l.check_out_time as string | null
            ),
          0
        );

        results.push({
          title: `Chấm công ngày ${targetDate}`,
          items: [
            {
              label: "Số ca đã chấm",
              value: `${list.length} ca`,
              tone: "blue",
            },
            {
              label: "Tổng giờ làm",
              value: `${Math.round(totalHours * 10) / 10} giờ`,
              tone: "green",
            },
          ],
          details:
            list.length === 0
              ? [`Chưa có dữ liệu chấm công ngày ${targetDate}.`]
              : list.map((l) => {
                  const name = userMap.get(String(l.user_id)) ?? "Nhân viên";
                  const hrs = computeLogHours(
                    l.check_in_time as string | null,
                    l.check_out_time as string | null
                  );
                  return `${name} (${l.shift_name}): ${hrs > 0 ? `${hrs} giờ` : l.status}`;
                }),
        });
      }
    }
  }

  return results;
}

export async function analyzePrompt(input: {
  promptText: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}): Promise<AnalyzePromptResponse> {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, error: "Vui lòng đăng nhập." };
    }

    const promptText = input.promptText?.trim() ?? "";
    if (!promptText && !input.imageBase64) {
      return {
        success: false,
        error: "Vui lòng nhập nội dung hoặc đính kèm hình ảnh.",
      };
    }

    const { currentDate, currentShift } = getVietnamDateAndShift();
    let context: DynamicContext;

    if (!isSupabaseConfigured()) {
      const store = getDemoStore();
      context = {
        userName: session.name,
        currentDate,
        currentShift,
        users: store.users
          .filter((u) => u.is_active)
          .map((u) => ({ id: u.id, name: u.name })),
        inventoryItems: store.inventory_items
          .filter((i) => i.is_active)
          .map((i) => ({
            id: i.id,
            name: i.name,
            aliases: i.aliases,
            unit: i.unit,
            pack_unit: i.pack_unit,
            pack_quantity: i.pack_quantity,
            current_stock: i.current_stock,
            min_threshold: i.min_threshold,
          })),
      };
    } else {
      const supabase = getSupabaseAdmin();
      const [{ data: users }, { data: inventoryItems }] = await Promise.all([
        supabase.from("users").select("id, name").eq("is_active", true),
        supabase
          .from("inventory_items")
          .select(
            "id, name, aliases, unit, pack_unit, pack_quantity, current_stock, min_threshold"
          )
          .eq("is_active", true),
      ]);

      context = {
        userName: session.name,
        currentDate,
        currentShift,
        users: (users ?? []) as DynamicContext["users"],
        inventoryItems: (inventoryItems ?? []) as DynamicContext["inventoryItems"],
      };
    }

    const analysis = await analyzePromptWithGemini({
      promptText,
      context,
      imageBase64: input.imageBase64,
      imageMimeType: input.imageMimeType,
    });

    if (analysis.needs_clarification) {
      return { success: true, analysis };
    }

    const queryActions = analysis.actions.filter(
      (a) => a.intent === "query_report"
    );
    const mutatingActions = analysis.actions.filter(
      (a) => a.intent !== "query_report"
    );

    let queryResults: QueryReportData[] | undefined;
    if (queryActions.length > 0) {
      queryResults = await executeQueryReports(queryActions, currentDate);
    }

    if (mutatingActions.length === 0) {
      return {
        success: true,
        analysis: { ...analysis, actions: [] },
        queryResults,
      };
    }

    const detectedIntent = mutatingActions.map((a) => a.intent).join(",");
    let logId: string;

    if (!isSupabaseConfigured()) {
      const store = getDemoStore();
      logId = generateDemoId();
      store.ai_chat_logs.unshift({
        id: logId,
        user_id: session.userId,
        prompt_text: promptText || "[Hình ảnh đính kèm]",
        detected_intent: detectedIntent,
        parsed_payload: { actions: mutatingActions, undo_records: [] },
        status: "pending_confirm",
        created_at: new Date().toISOString(),
      });
    } else {
      const supabase = getSupabaseAdmin();
      const { data: logRow, error: logError } = await supabase
        .from("ai_chat_logs")
        .insert({
          user_id: session.userId,
          prompt_text: promptText || "[Hình ảnh đính kèm]",
          detected_intent: detectedIntent,
          parsed_payload: { actions: mutatingActions, undo_records: [] },
          status: "pending_confirm",
        })
        .select("id")
        .single();

      if (logError || !logRow) {
        return {
          success: false,
          error: "Không thể lưu nhật ký AI. Vui lòng thử lại.",
        };
      }
      logId = String(logRow.id);
    }

    return {
      success: true,
      logId,
      analysis: { ...analysis, actions: mutatingActions },
      queryResults,
    };
  } catch (err) {
    console.error("analyzePrompt error:", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi phân tích yêu cầu.",
    };
  }
}

async function rollbackDemoUndoRecords(
  store: DemoStore,
  undoRecords: UndoRecord[]
): Promise<void> {
  for (let i = undoRecords.length - 1; i >= 0; i--) {
    const rec = undoRecords[i];
    if (rec.operation === "insert") {
      if (rec.table === "inventory_transactions") {
        store.inventory_transactions = store.inventory_transactions.filter(
          (r) => r.id !== rec.rowId
        );
      } else if (rec.table === "revenue_reports") {
        store.revenue_reports = store.revenue_reports.filter(
          (r) => r.id !== rec.rowId
        );
      } else if (rec.table === "attendance_logs") {
        store.attendance_logs = store.attendance_logs.filter(
          (r) => r.id !== rec.rowId
        );
      }
    } else if (rec.operation === "update" && rec.previousData) {
      if (rec.table === "inventory_items") {
        const idx = store.inventory_items.findIndex((r) => r.id === rec.rowId);
        if (idx !== -1) {
          store.inventory_items[idx] = {
            ...store.inventory_items[idx],
            ...(rec.previousData as Partial<DemoStore["inventory_items"][number]>),
          };
        }
      } else if (rec.table === "attendance_logs") {
        const idx = store.attendance_logs.findIndex((r) => r.id === rec.rowId);
        if (idx !== -1) {
          store.attendance_logs[idx] = {
            ...store.attendance_logs[idx],
            ...(rec.previousData as Partial<DemoStore["attendance_logs"][number]>),
          };
        }
      }
    }
  }
}

async function rollbackSupabaseUndoRecords(undoRecords: UndoRecord[]): Promise<void> {
  const supabase = getSupabaseAdmin();
  for (let i = undoRecords.length - 1; i >= 0; i--) {
    const rec = undoRecords[i];
    if (rec.operation === "insert") {
      await supabase.from(rec.table).delete().eq("id", rec.rowId);
    } else if (rec.operation === "update" && rec.previousData) {
      await supabase.from(rec.table).update(rec.previousData).eq("id", rec.rowId);
    }
  }
}

export async function confirmAiAction(input: {
  logId: string;
  actions: ParsedAiAction[];
}): Promise<ConfirmActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!input.actions || input.actions.length === 0) {
    return { success: false, error: "Không có hành động nào để xác nhận." };
  }

  const undoRecords: UndoRecord[] = [];
  const resultMessages: string[] = [];

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const log = store.ai_chat_logs.find((l) => l.id === input.logId);
    if (!log) {
      return { success: false, error: "Không tìm thấy phiên xác nhận." };
    }
    if (log.status !== "pending_confirm") {
      return {
        success: false,
        error: "Thao tác này đã được xử lý trước đó.",
      };
    }

    try {
      const nowIso = new Date().toISOString();

      for (const action of input.actions) {
        if (action.intent === "inventory_in" && action.inventory_in) {
          const p = action.inventory_in;
          const item = store.inventory_items.find((i) => i.id === p.item_id);
          if (!item) {
            throw new Error(`Không tìm thấy mặt hàng "${p.item_name}".`);
          }
          const prevStock = Number(item.current_stock);
          const addedUnits = Number(p.total_base_units);
          const newStock = prevStock + addedUnits;

          undoRecords.push({
            table: "inventory_items",
            operation: "update",
            rowId: item.id,
            previousData: { current_stock: prevStock },
          });
          item.current_stock = newStock;
          item.updated_at = nowIso;

          const txId = generateDemoId();
          store.inventory_transactions.unshift({
            id: txId,
            item_id: item.id,
            type: "in",
            quantity_change: addedUnits,
            stock_after: newStock,
            note: p.note || `Nhập ${p.quantity} ${p.unit_used} qua Trợ lý AI`,
            recorded_by: session.userId,
            created_at: nowIso,
          });
          undoRecords.push({
            table: "inventory_transactions",
            operation: "insert",
            rowId: txId,
          });
          resultMessages.push(
            `Đã nhập +${addedUnits} ${p.base_unit} ${p.item_name} (tồn mới: ${newStock}).`
          );
        } else if (action.intent === "inventory_audit" && action.inventory_audit) {
          const p = action.inventory_audit;
          const item = store.inventory_items.find((i) => i.id === p.item_id);
          if (!item) {
            throw new Error(`Không tìm thấy mặt hàng "${p.item_name}".`);
          }
          const prevStock = Number(item.current_stock);
          const diff = Number(p.actual_stock) - prevStock;

          undoRecords.push({
            table: "inventory_items",
            operation: "update",
            rowId: item.id,
            previousData: { current_stock: prevStock },
          });
          item.current_stock = Number(p.actual_stock);
          item.updated_at = nowIso;

          const txId = generateDemoId();
          store.inventory_transactions.unshift({
            id: txId,
            item_id: item.id,
            type: "audit",
            quantity_change: diff,
            stock_after: Number(p.actual_stock),
            note: p.note || "Kiểm kê kho qua Trợ lý AI",
            recorded_by: session.userId,
            created_at: nowIso,
          });
          undoRecords.push({
            table: "inventory_transactions",
            operation: "insert",
            rowId: txId,
          });
          resultMessages.push(
            `Đã chốt tồn ${p.item_name}: ${p.actual_stock} ${p.base_unit}.`
          );
        } else if (action.intent === "revenue_create" && action.revenue_create) {
          const p = action.revenue_create;
          const rowId = generateDemoId();
          store.revenue_reports.unshift({
            id: rowId,
            report_date: p.report_date,
            shift_name: p.shift_name,
            pc_revenue: Number(p.pc_revenue || 0),
            service_revenue: Number(p.service_revenue || 0),
            other_revenue: Number(p.other_revenue || 0),
            cash_amount: Number(p.cash_amount || 0),
            transfer_amount: Number(p.transfer_amount || 0),
            expense_amount: Number(p.expense_amount || 0),
            expense_note: p.expense_note || null,
            actual_cash_counted: p.actual_cash_counted ?? null,
            note: p.note || "Nhập qua Trợ lý AI",
            recorded_by: session.userId,
            created_at: nowIso,
            updated_at: nowIso,
          });
          undoRecords.push({
            table: "revenue_reports",
            operation: "insert",
            rowId,
          });
          const total =
            Number(p.pc_revenue || 0) +
            Number(p.service_revenue || 0) +
            Number(p.other_revenue || 0);
          resultMessages.push(
            `Đã lưu doanh thu ${p.shift_name} (${p.report_date}): ${formatVnd(total)}.`
          );
        } else if (action.intent === "attendance_log" && action.attendance_log) {
          const p = action.attendance_log;
          const isLeave =
            p.status === "excused_leave" || p.status === "unexcused_leave";
          const checkInIso =
            !isLeave && p.check_in_hm
              ? toVietnamIso(p.work_date, p.check_in_hm)
              : null;
          let checkOutIso: string | null = null;
          if (!isLeave && p.check_in_hm && p.check_out_hm) {
            const outDate =
              p.check_out_hm <= p.check_in_hm
                ? addDaysToDateString(p.work_date, 1)
                : p.work_date;
            checkOutIso = toVietnamIso(outDate, p.check_out_hm);
          }

          const existing = store.attendance_logs.find(
            (l) =>
              l.user_id === p.user_id &&
              l.work_date === p.work_date &&
              l.shift_name === p.shift_name
          );

          if (existing) {
            undoRecords.push({
              table: "attendance_logs",
              operation: "update",
              rowId: existing.id,
              previousData: {
                status: existing.status,
                late_minutes: existing.late_minutes,
                check_in_time: existing.check_in_time,
                check_out_time: existing.check_out_time,
                note: existing.note,
              },
            });
            existing.status = p.status;
            existing.late_minutes = Number(p.late_minutes || 0);
            if (checkInIso) existing.check_in_time = checkInIso;
            if (checkOutIso) existing.check_out_time = checkOutIso;
            existing.note = p.note || null;
            existing.recorded_by = session.userId;
            existing.updated_at = nowIso;
          } else {
            const rowId = generateDemoId();
            store.attendance_logs.push({
              id: rowId,
              user_id: p.user_id,
              work_date: p.work_date,
              shift_name: p.shift_name,
              status: p.status,
              check_in_time: checkInIso,
              check_out_time: checkOutIso,
              late_minutes: Number(p.late_minutes || 0),
              note: p.note || null,
              recorded_by: session.userId,
              created_at: nowIso,
              updated_at: nowIso,
            });
            undoRecords.push({
              table: "attendance_logs",
              operation: "insert",
              rowId,
            });
          }

          const hours = computeLogHours(checkInIso, checkOutIso);
          resultMessages.push(
            `Đã chấm công ${p.user_name} (${p.shift_name})${hours > 0 ? ` · ${hours} giờ` : ""}.`
          );
        }
      }

      log.status = "confirmed";
      log.parsed_payload = {
        actions: input.actions,
        undo_records: undoRecords,
      };
      log.updated_at = nowIso;

      revalidatePath("/");
      revalidatePath("/chat");
      revalidatePath("/inventory");
      revalidatePath("/revenue");
      revalidatePath("/attendance");

      return { success: true, confirmedAt: nowIso, resultMessages };
    } catch (err) {
      await rollbackDemoUndoRecords(store, undoRecords);
      return {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Lỗi khi lưu dữ liệu. Hệ thống đã hoàn tác an toàn.",
      };
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: logRow, error: logErr } = await supabase
    .from("ai_chat_logs")
    .select("*")
    .eq("id", input.logId)
    .single();

  if (logErr || !logRow) {
    return { success: false, error: "Không tìm thấy phiên xác nhận." };
  }
  if (logRow.status !== "pending_confirm") {
    return {
      success: false,
      error: "Thao tác này đã được xử lý trước đó.",
    };
  }

  try {
    for (const action of input.actions) {
      if (action.intent === "inventory_in" && action.inventory_in) {
        const p = action.inventory_in;
        const { data: item, error: itemErr } = await supabase
          .from("inventory_items")
          .select("id, current_stock")
          .eq("id", p.item_id)
          .single();
        if (itemErr || !item) {
          throw new Error(`Không tìm thấy mặt hàng "${p.item_name}".`);
        }

        const prevStock = Number(item.current_stock);
        const addedUnits = Number(p.total_base_units);
        const newStock = prevStock + addedUnits;

        const { error: updErr } = await supabase
          .from("inventory_items")
          .update({ current_stock: newStock })
          .eq("id", item.id);
        if (updErr) throw new Error(updErr.message);

        undoRecords.push({
          table: "inventory_items",
          operation: "update",
          rowId: item.id,
          previousData: { current_stock: prevStock },
        });

        const { data: txRow, error: txErr } = await supabase
          .from("inventory_transactions")
          .insert({
            item_id: item.id,
            type: "in",
            quantity_change: addedUnits,
            stock_after: newStock,
            note: p.note || `Nhập ${p.quantity} ${p.unit_used} qua Trợ lý AI`,
            recorded_by: session.userId,
          })
          .select("id")
          .single();
        if (txErr || !txRow) throw new Error(txErr?.message || "Lỗi ghi kho.");

        undoRecords.push({
          table: "inventory_transactions",
          operation: "insert",
          rowId: String(txRow.id),
        });
        resultMessages.push(
          `Đã nhập +${addedUnits} ${p.base_unit} ${p.item_name} (tồn mới: ${newStock}).`
        );
      } else if (action.intent === "inventory_audit" && action.inventory_audit) {
        const p = action.inventory_audit;
        const { data: item, error: itemErr } = await supabase
          .from("inventory_items")
          .select("id, current_stock")
          .eq("id", p.item_id)
          .single();
        if (itemErr || !item) {
          throw new Error(`Không tìm thấy mặt hàng "${p.item_name}".`);
        }

        const prevStock = Number(item.current_stock);
        const diff = Number(p.actual_stock) - prevStock;

        const { error: updErr } = await supabase
          .from("inventory_items")
          .update({ current_stock: Number(p.actual_stock) })
          .eq("id", item.id);
        if (updErr) throw new Error(updErr.message);

        undoRecords.push({
          table: "inventory_items",
          operation: "update",
          rowId: item.id,
          previousData: { current_stock: prevStock },
        });

        const { data: txRow, error: txErr } = await supabase
          .from("inventory_transactions")
          .insert({
            item_id: item.id,
            type: "audit",
            quantity_change: diff,
            stock_after: Number(p.actual_stock),
            note: p.note || "Kiểm kê kho qua Trợ lý AI",
            recorded_by: session.userId,
          })
          .select("id")
          .single();
        if (txErr || !txRow) throw new Error(txErr?.message || "Lỗi kiểm kê.");

        undoRecords.push({
          table: "inventory_transactions",
          operation: "insert",
          rowId: String(txRow.id),
        });
        resultMessages.push(
          `Đã chốt tồn ${p.item_name}: ${p.actual_stock} ${p.base_unit}.`
        );
      } else if (action.intent === "revenue_create" && action.revenue_create) {
        const p = action.revenue_create;
        const { data: revRow, error: revErr } = await supabase
          .from("revenue_reports")
          .insert({
            report_date: p.report_date,
            shift_name: p.shift_name,
            pc_revenue: Number(p.pc_revenue || 0),
            service_revenue: Number(p.service_revenue || 0),
            other_revenue: Number(p.other_revenue || 0),
            cash_amount: Number(p.cash_amount || 0),
            transfer_amount: Number(p.transfer_amount || 0),
            expense_amount: Number(p.expense_amount || 0),
            expense_note: p.expense_note || null,
            actual_cash_counted: p.actual_cash_counted ?? null,
            note: p.note || "Nhập qua Trợ lý AI",
            recorded_by: session.userId,
          })
          .select("id")
          .single();
        if (revErr || !revRow) throw new Error(revErr?.message || "Lỗi doanh thu.");

        undoRecords.push({
          table: "revenue_reports",
          operation: "insert",
          rowId: String(revRow.id),
        });
        const total =
          Number(p.pc_revenue || 0) +
          Number(p.service_revenue || 0) +
          Number(p.other_revenue || 0);
        resultMessages.push(
          `Đã lưu doanh thu ${p.shift_name} (${p.report_date}): ${formatVnd(total)}.`
        );
      } else if (action.intent === "attendance_log" && action.attendance_log) {
        const p = action.attendance_log;
        const isLeave =
          p.status === "excused_leave" || p.status === "unexcused_leave";
        const checkInIso =
          !isLeave && p.check_in_hm
            ? toVietnamIso(p.work_date, p.check_in_hm)
            : null;
        let checkOutIso: string | null = null;
        if (!isLeave && p.check_in_hm && p.check_out_hm) {
          const outDate =
            p.check_out_hm <= p.check_in_hm
              ? addDaysToDateString(p.work_date, 1)
              : p.work_date;
          checkOutIso = toVietnamIso(outDate, p.check_out_hm);
        }

        const { data: existing } = await supabase
          .from("attendance_logs")
          .select("*")
          .eq("user_id", p.user_id)
          .eq("work_date", p.work_date)
          .eq("shift_name", p.shift_name)
          .maybeSingle();

        if (existing) {
          undoRecords.push({
            table: "attendance_logs",
            operation: "update",
            rowId: String(existing.id),
            previousData: {
              status: existing.status,
              late_minutes: existing.late_minutes,
              check_in_time: existing.check_in_time,
              check_out_time: existing.check_out_time,
              note: existing.note,
            },
          });
          const { error: updErr } = await supabase
            .from("attendance_logs")
            .update({
              status: p.status,
              late_minutes: Number(p.late_minutes || 0),
              ...(checkInIso ? { check_in_time: checkInIso } : {}),
              ...(checkOutIso ? { check_out_time: checkOutIso } : {}),
              note: p.note || null,
              recorded_by: session.userId,
            })
            .eq("id", existing.id);
          if (updErr) throw new Error(updErr.message);
        } else {
          const { data: attRow, error: attErr } = await supabase
            .from("attendance_logs")
            .insert({
              user_id: p.user_id,
              work_date: p.work_date,
              shift_name: p.shift_name,
              status: p.status,
              check_in_time: checkInIso,
              check_out_time: checkOutIso,
              late_minutes: Number(p.late_minutes || 0),
              note: p.note || null,
              recorded_by: session.userId,
            })
            .select("id")
            .single();
          if (attErr || !attRow) throw new Error(attErr?.message || "Lỗi chấm công.");

          undoRecords.push({
            table: "attendance_logs",
            operation: "insert",
            rowId: String(attRow.id),
          });
        }

        const hours = computeLogHours(checkInIso, checkOutIso);
        resultMessages.push(
          `Đã chấm công ${p.user_name} (${p.shift_name})${hours > 0 ? ` · ${hours} giờ` : ""}.`
        );
      }
    }

    const confirmedAt = new Date().toISOString();
    await supabase
      .from("ai_chat_logs")
      .update({
        status: "confirmed",
        parsed_payload: {
          actions: input.actions,
          undo_records: undoRecords,
        },
        updated_at: confirmedAt,
      })
      .eq("id", input.logId);

    revalidatePath("/");
    revalidatePath("/chat");
    revalidatePath("/inventory");
    revalidatePath("/revenue");
    revalidatePath("/attendance");

    return { success: true, confirmedAt, resultMessages };
  } catch (err) {
    await rollbackSupabaseUndoRecords(undoRecords);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Lỗi khi lưu dữ liệu. Hệ thống đã hoàn tác an toàn.",
    };
  }
}

export async function cancelAiAction(
  logId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const log = store.ai_chat_logs.find((l) => l.id === logId);
    if (log && log.status === "pending_confirm") {
      log.status = "cancelled";
      log.updated_at = new Date().toISOString();
    }
    return { success: true };
  }

  const supabase = getSupabaseAdmin();
  await supabase
    .from("ai_chat_logs")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", logId)
    .eq("status", "pending_confirm");

  return { success: true };
}

export async function undoAiAction(logId: string): Promise<UndoActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const log = store.ai_chat_logs.find((l) => l.id === logId);
    if (!log) {
      return { success: false, error: "Không tìm thấy thao tác để hoàn tác." };
    }
    if (log.status !== "confirmed") {
      return {
        success: false,
        error: "Chỉ có thể hoàn tác thao tác vừa xác nhận.",
      };
    }
    const confirmedTime = new Date(log.updated_at || log.created_at).getTime();
    if (Date.now() - confirmedTime > 30_000) {
      return {
        success: false,
        error: "Đã quá thời gian 30 giây để hoàn tác tự động.",
      };
    }

    const undoRecords =
      (log.parsed_payload?.undo_records as UndoRecord[] | undefined) ?? [];
    await rollbackDemoUndoRecords(store, undoRecords);
    log.status = "undone";
    log.updated_at = new Date().toISOString();

    revalidatePath("/");
    revalidatePath("/chat");
    revalidatePath("/inventory");
    revalidatePath("/revenue");
    revalidatePath("/attendance");

    return { success: true, message: "Đã hoàn tác thao tác vừa lưu." };
  }

  const supabase = getSupabaseAdmin();
  const { data: logRow, error: logErr } = await supabase
    .from("ai_chat_logs")
    .select("*")
    .eq("id", logId)
    .single();

  if (logErr || !logRow) {
    return { success: false, error: "Không tìm thấy thao tác để hoàn tác." };
  }
  if (logRow.status !== "confirmed") {
    return {
      success: false,
      error: "Chỉ có thể hoàn tác thao tác vừa xác nhận.",
    };
  }

  const confirmedTime = new Date(
    String(logRow.updated_at || logRow.created_at)
  ).getTime();
  if (Date.now() - confirmedTime > 30_000) {
    return {
      success: false,
      error: "Đã quá thời gian 30 giây để hoàn tác tự động.",
    };
  }

  const payload = logRow.parsed_payload as { undo_records?: UndoRecord[] } | null;
  const undoRecords = payload?.undo_records ?? [];
  await rollbackSupabaseUndoRecords(undoRecords);

  await supabase
    .from("ai_chat_logs")
    .update({ status: "undone", updated_at: new Date().toISOString() })
    .eq("id", logId);

  revalidatePath("/");
  revalidatePath("/chat");
  revalidatePath("/inventory");
  revalidatePath("/revenue");
  revalidatePath("/attendance");

  return { success: true, message: "Đã hoàn tác thao tác vừa lưu." };
}
