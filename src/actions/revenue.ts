"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import {
  generateDemoId,
  getDemoStore,
  isSupabaseConfigured,
} from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { RevenueReport } from "@/types/database";

export interface RevenueReportWithUser extends RevenueReport {
  recorded_by_name: string;
}

export interface DailyRevenueSummary {
  date: string;
  total_revenue: number;
  pc_revenue: number;
  service_revenue: number;
  other_revenue: number;
  cash_amount: number;
  transfer_amount: number;
  expense_amount: number;
  shift_count: number;
}

export interface RevenueSummaryStats {
  todayTotal: number;
  todayPc: number;
  todayService: number;
  todayOther: number;
  todayCash: number;
  todayTransfer: number;
  todayExpense: number;
  todayExpectedCash: number;
  monthTotal: number;
  monthPc: number;
  monthService: number;
  monthOther: number;
  monthCash: number;
  monthTransfer: number;
  monthExpense: number;
  monthNet: number;
  reportCount: number;
}

export interface RevenueActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

function getTodayVN(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getCurrentMonthVN(): string {
  return getTodayVN().slice(0, 7);
}

function getMonthDateRange(monthStr: string): { start: string; end: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) {
    const fallback = getCurrentMonthVN();
    return getMonthDateRange(fallback);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${dd}`,
  };
}

function toSafeNumber(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export async function getRevenueDashboardData(month?: string): Promise<
  RevenueActionResult<{
    reports: RevenueReportWithUser[];
    dailyBreakdown: DailyRevenueSummary[];
    summary: RevenueSummaryStats;
    activeMonth: string;
    today: string;
    userRole: string;
  }>
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  const today = getTodayVN();
  const activeMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : getCurrentMonthVN();
  const { start, end } = getMonthDateRange(activeMonth);

  let monthReportsList: RevenueReport[];
  let usersList: { id: string; name: string }[];
  let todayReports: RevenueReport[];

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    monthReportsList = store.revenue_reports
      .filter((r) => r.report_date >= start && r.report_date <= end)
      .sort(
        (a, b) =>
          b.report_date.localeCompare(a.report_date) ||
          b.created_at.localeCompare(a.created_at)
      );
    usersList = store.users.map((u) => ({ id: u.id, name: u.name }));
    todayReports = store.revenue_reports.filter((r) => r.report_date === today);
  } else {
    const supabase = getSupabaseAdmin();

    const [{ data: monthReports, error: reportsErr }, { data: usersData, error: usersErr }] =
      await Promise.all([
        supabase
          .from("revenue_reports")
          .select("*")
          .gte("report_date", start)
          .lte("report_date", end)
          .order("report_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase.from("users").select("id, name"),
      ]);

    if (reportsErr) {
      return { ok: false, error: `Không thể tải dữ liệu doanh thu: ${reportsErr.message}` };
    }
    if (usersErr) {
      return { ok: false, error: `Không thể tải danh sách nhân sự: ${usersErr.message}` };
    }

    monthReportsList = (monthReports ?? []) as RevenueReport[];
    usersList = (usersData ?? []) as { id: string; name: string }[];

    // Also fetch today's reports separately if activeMonth is not current month
    if (today.startsWith(activeMonth)) {
      todayReports = monthReportsList.filter((r) => r.report_date === today);
    } else {
      const { data: tData } = await supabase
        .from("revenue_reports")
        .select("*")
        .eq("report_date", today);
      todayReports = (tData ?? []) as RevenueReport[];
    }
  }

  const userMap = new Map<string, string>();
  for (const u of usersList) {
    userMap.set(u.id, u.name);
  }

  const reports: RevenueReportWithUser[] = monthReportsList.map((r) => ({
    ...r,
    pc_revenue: Number(r.pc_revenue ?? 0),
    service_revenue: Number(r.service_revenue ?? 0),
    other_revenue: Number(r.other_revenue ?? 0),
    cash_amount: Number(r.cash_amount ?? 0),
    transfer_amount: Number(r.transfer_amount ?? 0),
    expense_amount: Number(r.expense_amount ?? 0),
    actual_cash_counted:
      r.actual_cash_counted !== null && r.actual_cash_counted !== undefined
        ? Number(r.actual_cash_counted)
        : null,
    recorded_by_name: userMap.get(r.recorded_by) ?? "Không rõ",
  }));

  const summary: RevenueSummaryStats = {
    todayTotal: 0,
    todayPc: 0,
    todayService: 0,
    todayOther: 0,
    todayCash: 0,
    todayTransfer: 0,
    todayExpense: 0,
    todayExpectedCash: 0,
    monthTotal: 0,
    monthPc: 0,
    monthService: 0,
    monthOther: 0,
    monthCash: 0,
    monthTransfer: 0,
    monthExpense: 0,
    monthNet: 0,
    reportCount: reports.length,
  };

  for (const r of todayReports) {
    const pc = Number(r.pc_revenue ?? 0);
    const svc = Number(r.service_revenue ?? 0);
    const oth = Number(r.other_revenue ?? 0);
    const cash = Number(r.cash_amount ?? 0);
    const transfer = Number(r.transfer_amount ?? 0);
    const exp = Number(r.expense_amount ?? 0);
    summary.todayPc += pc;
    summary.todayService += svc;
    summary.todayOther += oth;
    summary.todayTotal += pc + svc + oth;
    summary.todayCash += cash;
    summary.todayTransfer += transfer;
    summary.todayExpense += exp;
    summary.todayExpectedCash += cash - exp;
  }

  const dailyMap = new Map<string, DailyRevenueSummary>();
  for (const r of reports) {
    const total = r.pc_revenue + r.service_revenue + r.other_revenue;
    summary.monthPc += r.pc_revenue;
    summary.monthService += r.service_revenue;
    summary.monthOther += r.other_revenue;
    summary.monthTotal += total;
    summary.monthCash += r.cash_amount;
    summary.monthTransfer += r.transfer_amount;
    summary.monthExpense += r.expense_amount;

    const existing = dailyMap.get(r.report_date) ?? {
      date: r.report_date,
      total_revenue: 0,
      pc_revenue: 0,
      service_revenue: 0,
      other_revenue: 0,
      cash_amount: 0,
      transfer_amount: 0,
      expense_amount: 0,
      shift_count: 0,
    };

    existing.total_revenue += total;
    existing.pc_revenue += r.pc_revenue;
    existing.service_revenue += r.service_revenue;
    existing.other_revenue += r.other_revenue;
    existing.cash_amount += r.cash_amount;
    existing.transfer_amount += r.transfer_amount;
    existing.expense_amount += r.expense_amount;
    existing.shift_count += 1;

    dailyMap.set(r.report_date, existing);
  }

  summary.monthNet = summary.monthTotal - summary.monthExpense;

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return {
    ok: true,
    data: {
      reports,
      dailyBreakdown,
      summary,
      activeMonth,
      today,
      userRole: session.role,
    },
  };
}

export interface CreateRevenueInput {
  report_date: string;
  shift_name: string;
  pc_revenue: number;
  service_revenue: number;
  other_revenue: number;
  cash_amount: number;
  transfer_amount: number;
  expense_amount: number;
  expense_note?: string | null;
  actual_cash_counted?: number | null;
  note?: string | null;
}

export async function createRevenueReport(
  input: CreateRevenueInput
): Promise<RevenueActionResult<RevenueReport>> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  const reportDate = input.report_date?.trim() || getTodayVN();
  const shiftName = input.shift_name?.trim() || "Ca Sáng";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
    return { ok: false, error: "Ngày báo cáo không hợp lệ." };
  }

  const pcRevenue = toSafeNumber(input.pc_revenue);
  const serviceRevenue = toSafeNumber(input.service_revenue);
  const otherRevenue = toSafeNumber(input.other_revenue);
  const cashAmount = toSafeNumber(input.cash_amount);
  const transferAmount = toSafeNumber(input.transfer_amount);
  const expenseAmount = toSafeNumber(input.expense_amount);

  const actualCashCounted =
    input.actual_cash_counted === null || input.actual_cash_counted === undefined
      ? null
      : toSafeNumber(input.actual_cash_counted);

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const created: RevenueReport = {
      id: generateDemoId(),
      report_date: reportDate,
      shift_name: shiftName,
      pc_revenue: pcRevenue,
      service_revenue: serviceRevenue,
      other_revenue: otherRevenue,
      cash_amount: cashAmount,
      transfer_amount: transferAmount,
      expense_amount: expenseAmount,
      expense_note: input.expense_note?.trim() || null,
      actual_cash_counted: actualCashCounted,
      note: input.note?.trim() || null,
      recorded_by: session.userId,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.revenue_reports.unshift(created);

    revalidatePath("/revenue");
    revalidatePath("/");

    return { ok: true, data: created };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("revenue_reports")
    .insert({
      report_date: reportDate,
      shift_name: shiftName,
      pc_revenue: pcRevenue,
      service_revenue: serviceRevenue,
      other_revenue: otherRevenue,
      cash_amount: cashAmount,
      transfer_amount: transferAmount,
      expense_amount: expenseAmount,
      expense_note: input.expense_note?.trim() || null,
      actual_cash_counted: actualCashCounted,
      note: input.note?.trim() || null,
      recorded_by: session.userId,
    })
    .select("*")
    .single();

  if (error) {
    return { ok: false, error: `Không thể lưu báo cáo doanh thu: ${error.message}` };
  }

  revalidatePath("/revenue");
  revalidatePath("/");

  return { ok: true, data: data as RevenueReport };
}

export async function updateRevenueReport(
  id: string,
  input: CreateRevenueInput
): Promise<RevenueActionResult<RevenueReport>> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Vui lòng đăng nhập." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const existing = store.revenue_reports.find((r) => r.id === id);
    if (!existing) {
      return { ok: false, error: "Không tìm thấy báo cáo doanh thu." };
    }

    existing.shift_name = input.shift_name?.trim() || existing.shift_name;
    existing.pc_revenue = toSafeNumber(input.pc_revenue);
    existing.service_revenue = toSafeNumber(input.service_revenue);
    existing.other_revenue = toSafeNumber(input.other_revenue);
    existing.cash_amount = toSafeNumber(input.cash_amount);
    existing.transfer_amount = toSafeNumber(input.transfer_amount);
    existing.expense_amount = toSafeNumber(input.expense_amount);
    existing.expense_note = input.expense_note?.trim() || null;
    existing.actual_cash_counted =
      input.actual_cash_counted === null || input.actual_cash_counted === undefined
        ? null
        : toSafeNumber(input.actual_cash_counted);
    existing.note = input.note?.trim() || null;
    existing.updated_at = new Date().toISOString();

    revalidatePath("/revenue");
    revalidatePath("/");

    return { ok: true, data: existing };
  }

  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await supabase
    .from("revenue_reports")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !existing) {
    return { ok: false, error: "Không tìm thấy báo cáo doanh thu." };
  }

  const pcRevenue = toSafeNumber(input.pc_revenue);
  const serviceRevenue = toSafeNumber(input.service_revenue);
  const otherRevenue = toSafeNumber(input.other_revenue);
  const cashAmount = toSafeNumber(input.cash_amount);
  const transferAmount = toSafeNumber(input.transfer_amount);
  const expenseAmount = toSafeNumber(input.expense_amount);

  const actualCashCounted =
    input.actual_cash_counted === null || input.actual_cash_counted === undefined
      ? null
      : toSafeNumber(input.actual_cash_counted);

  const { data, error } = await supabase
    .from("revenue_reports")
    .update({
      shift_name: input.shift_name?.trim() || existing.shift_name,
      pc_revenue: pcRevenue,
      service_revenue: serviceRevenue,
      other_revenue: otherRevenue,
      cash_amount: cashAmount,
      transfer_amount: transferAmount,
      expense_amount: expenseAmount,
      expense_note: input.expense_note?.trim() || null,
      actual_cash_counted: actualCashCounted,
      note: input.note?.trim() || null,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return { ok: false, error: `Không thể cập nhật báo cáo: ${error.message}` };
  }

  revalidatePath("/revenue");
  revalidatePath("/");

  return { ok: true, data: data as RevenueReport };
}
