import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDemoStore, isSupabaseConfigured } from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";
import { AppShell } from "@/components/AppShell";
import {
  DashboardView,
  type DashboardLowStockItem,
  type DashboardSummaryData,
} from "@/components/DashboardView";

function getTodayVietnamDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getDisplayVietnamDate(): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
}

function computeRowHours(row: {
  check_in_time?: string | null;
  check_out_time?: string | null;
  hours_worked?: number | null;
}): number {
  if (typeof row.hours_worked === "number" && Number.isFinite(row.hours_worked)) {
    return Math.max(0, row.hours_worked);
  }
  if (!row.check_in_time) {
    return 0;
  }
  const startMs = new Date(row.check_in_time).getTime();
  if (!Number.isFinite(startMs)) {
    return 0;
  }
  const endMs = row.check_out_time
    ? new Date(row.check_out_time).getTime()
    : Date.now();
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  const hours = (endMs - startMs) / 3_600_000;
  return Math.min(24, Math.max(0, hours));
}

export default async function HomePage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const todayDate = getTodayVietnamDate();
  const displayDate = getDisplayVietnamDate();
  const summary = await loadDashboardSummary(todayDate);

  return (
    <AppShell user={session} title="Tổng quan" subtitle={displayDate}>
      <DashboardView summary={summary} />
    </AppShell>
  );
}

async function loadDashboardSummary(
  todayDate: string
): Promise<DashboardSummaryData> {
  const fallback: DashboardSummaryData = {
    todayDate,
    todayRevenueTotal: 0,
    todayRevenueCount: 0,
    todayHoursWorked: 0,
    todayShiftsCount: 0,
    lowStockItems: [],
  };

  try {
    if (!isSupabaseConfigured()) {
      const store = getDemoStore();

      const lowStockItems = store.inventory_items
        .filter(
          (item) => item.is_active && item.current_stock <= item.min_threshold
        )
        .sort((a, b) => a.current_stock - b.current_stock)
        .map((item) => ({
          id: item.id,
          name: item.name,
          current_stock: item.current_stock,
          min_threshold: item.min_threshold,
          unit: item.unit,
        }));

      const revenueRows = store.revenue_reports.filter(
        (r) => r.report_date === todayDate
      );
      const todayRevenueTotal = revenueRows.reduce(
        (sum, row) =>
          sum +
          Number(row.pc_revenue ?? 0) +
          Number(row.service_revenue ?? 0) +
          Number(row.other_revenue ?? 0),
        0
      );

      const attendanceRows = store.attendance_logs.filter(
        (a) => a.work_date === todayDate
      );
      const todayHoursWorked = attendanceRows.reduce(
        (sum, row) => sum + computeRowHours(row),
        0
      );

      return {
        todayDate,
        todayRevenueTotal,
        todayRevenueCount: revenueRows.length,
        todayHoursWorked: Math.round(todayHoursWorked * 10) / 10,
        todayShiftsCount: attendanceRows.length,
        lowStockItems,
      };
    }

    const supabase = getSupabaseAdmin();

    const [inventoryRes, revenueRes, attendanceRes] = await Promise.all([
      supabase
        .from("inventory_items")
        .select("id, name, current_stock, min_threshold, unit")
        .eq("is_active", true),
      supabase
        .from("revenue_reports")
        .select("pc_revenue, service_revenue, other_revenue")
        .eq("report_date", todayDate),
      supabase
        .from("attendance_logs")
        .select("check_in_time, check_out_time")
        .eq("work_date", todayDate),
    ]);

    const allInventory = (inventoryRes.data ?? []) as DashboardLowStockItem[];
    const lowStockItems = allInventory
      .filter((item) => item.current_stock <= item.min_threshold)
      .sort((a, b) => a.current_stock - b.current_stock);

    const revenueRows = (revenueRes.data ?? []) as {
      pc_revenue: number;
      service_revenue: number;
      other_revenue: number;
    }[];
    const todayRevenueTotal = revenueRows.reduce(
      (sum, row) =>
        sum +
        Number(row.pc_revenue ?? 0) +
        Number(row.service_revenue ?? 0) +
        Number(row.other_revenue ?? 0),
      0
    );

    const attendanceRows = (attendanceRes.data ?? []) as {
      check_in_time: string | null;
      check_out_time: string | null;
    }[];
    const todayHoursWorked = attendanceRows.reduce(
      (sum, row) => sum + computeRowHours(row),
      0
    );

    return {
      todayDate,
      todayRevenueTotal,
      todayRevenueCount: revenueRows.length,
      todayHoursWorked: Math.round(todayHoursWorked * 10) / 10,
      todayShiftsCount: attendanceRows.length,
      lowStockItems,
    };
  } catch {
    return fallback;
  }
}
