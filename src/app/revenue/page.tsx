"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import {
  createRevenueReport,
  getRevenueDashboardData,
  updateRevenueReport,
  type CreateRevenueInput,
  type DailyRevenueSummary,
  type RevenueReportWithUser,
  type RevenueSummaryStats,
} from "@/actions/revenue";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  CreditCard,
  Edit3,
  Lock,
  Plus,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

const SHIFT_OPTIONS = ["Ca Sáng", "Ca Chiều", "Ca Đêm", "Cả Ngày"] as const;

function formatVND(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + " đ";
}

function formatDateVN(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMonthLabel(monthStr: string): string {
  const parts = monthStr.split("-");
  if (parts.length !== 2) return monthStr;
  return `Tháng ${Number(parts[1])}/${parts[0]}`;
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  if (!y || !m) return monthStr;
  const d = new Date(y, m - 1 + delta, 1);
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

function getDefaultShiftByHour(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "numeric",
      hour12: false,
    }).format(new Date())
  );
  if (hour >= 6 && hour < 14) return "Ca Sáng";
  if (hour >= 14 && hour < 22) return "Ca Chiều";
  return "Ca Đêm";
}

interface FormState {
  report_date: string;
  shift_name: string;
  pc_revenue: string;
  service_revenue: string;
  other_revenue: string;
  cash_amount: string;
  transfer_amount: string;
  expense_amount: string;
  expense_note: string;
  actual_cash_counted: string;
  note: string;
}

function parseNum(val: string): number {
  const cleaned = val.replace(/[^\d]/g, "");
  return cleaned ? Number(cleaned) : 0;
}

export default function RevenuePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeMonth, setActiveMonth] = useState<string>("");
  const [today, setToday] = useState<string>("");
  const [userRole, setUserRole] = useState<string>("manager");
  const [reports, setReports] = useState<RevenueReportWithUser[]>([]);
  const [dailyBreakdown, setDailyBreakdown] = useState<DailyRevenueSummary[]>([]);
  const [summary, setSummary] = useState<RevenueSummaryStats | null>(null);
  const [activeTab, setActiveTab] = useState<"shifts" | "daily">("shifts");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<RevenueReportWithUser | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState<FormState>({
    report_date: "",
    shift_name: getDefaultShiftByHour(),
    pc_revenue: "",
    service_revenue: "",
    other_revenue: "",
    cash_amount: "",
    transfer_amount: "",
    expense_amount: "",
    expense_note: "",
    actual_cash_counted: "",
    note: "",
  });

  const loadData = useCallback(async (monthParam?: string) => {
    setLoading(true);
    setError(null);
    const res = await getRevenueDashboardData(monthParam);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Không thể tải dữ liệu doanh thu.");
      setLoading(false);
      return;
    }
    setReports(res.data.reports);
    setDailyBreakdown(res.data.dailyBreakdown);
    setSummary(res.data.summary);
    setActiveMonth(res.data.activeMonth);
    setToday(res.data.today);
    setUserRole(res.data.userRole);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const openCreateModal = () => {
    setEditingReport(null);
    setFormError(null);
    setForm({
      report_date: today || new Date().toISOString().slice(0, 10),
      shift_name: getDefaultShiftByHour(),
      pc_revenue: "",
      service_revenue: "",
      other_revenue: "",
      cash_amount: "",
      transfer_amount: "",
      expense_amount: "",
      expense_note: "",
      actual_cash_counted: "",
      note: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (report: RevenueReportWithUser) => {
    setEditingReport(report);
    setFormError(null);
    setForm({
      report_date: report.report_date,
      shift_name: report.shift_name,
      pc_revenue: report.pc_revenue ? String(report.pc_revenue) : "",
      service_revenue: report.service_revenue ? String(report.service_revenue) : "",
      other_revenue: report.other_revenue ? String(report.other_revenue) : "",
      cash_amount: report.cash_amount ? String(report.cash_amount) : "",
      transfer_amount: report.transfer_amount ? String(report.transfer_amount) : "",
      expense_amount: report.expense_amount ? String(report.expense_amount) : "",
      expense_note: report.expense_note ?? "",
      actual_cash_counted:
        report.actual_cash_counted !== null ? String(report.actual_cash_counted) : "",
      note: report.note ?? "",
    });
    setModalOpen(true);
  };

  // Live auto-calculations
  const liveCalc = useMemo(() => {
    const pc = parseNum(form.pc_revenue);
    const svc = parseNum(form.service_revenue);
    const oth = parseNum(form.other_revenue);
    const cash = parseNum(form.cash_amount);
    const transfer = parseNum(form.transfer_amount);
    const exp = parseNum(form.expense_amount);

    const totalRevenue = pc + svc + oth;
    const expectedCash = cash - exp;
    const hasActual = form.actual_cash_counted.trim() !== "";
    const actualCash = hasActual ? parseNum(form.actual_cash_counted) : null;
    const discrepancy = actualCash !== null ? actualCash - expectedCash : null;

    return {
      totalRevenue,
      expectedCash,
      actualCash,
      discrepancy,
      transfer,
    };
  }, [form]);

  const handleAutoFillCash = () => {
    const autoCash = Math.max(0, liveCalc.totalRevenue - liveCalc.transfer);
    setForm((prev) => ({ ...prev, cash_amount: String(autoCash) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (liveCalc.totalRevenue === 0 && parseNum(form.expense_amount) === 0) {
      setFormError("Vui lòng nhập ít nhất một khoản thu hoặc chi phí.");
      return;
    }

    const payload: CreateRevenueInput = {
      report_date: form.report_date,
      shift_name: form.shift_name,
      pc_revenue: parseNum(form.pc_revenue),
      service_revenue: parseNum(form.service_revenue),
      other_revenue: parseNum(form.other_revenue),
      cash_amount: parseNum(form.cash_amount),
      transfer_amount: parseNum(form.transfer_amount),
      expense_amount: parseNum(form.expense_amount),
      expense_note: form.expense_note.trim() || null,
      actual_cash_counted:
        form.actual_cash_counted.trim() !== "" ? parseNum(form.actual_cash_counted) : null,
      note: form.note.trim() || null,
    };

    setSubmitting(true);
    const res = editingReport
      ? await updateRevenueReport(editingReport.id, payload)
      : await createRevenueReport(payload);
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error ?? "Không thể lưu báo cáo.");
      return;
    }

    setModalOpen(false);
    setToast(editingReport ? "Đã cập nhật báo cáo doanh thu." : "Đã lưu doanh thu ca mới.");
    await loadData(activeMonth);
  };

  const maxDailyRevenue = useMemo(() => {
    if (dailyBreakdown.length === 0) return 1;
    return Math.max(...dailyBreakdown.map((d) => d.total_revenue), 1);
  }, [dailyBreakdown]);

  const cashSharePercent = useMemo(() => {
    if (!summary) return 50;
    const totalPay = summary.monthCash + summary.monthTransfer;
    if (totalPay <= 0) return 50;
    return Math.round((summary.monthCash / totalPay) * 100);
  }, [summary]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl space-y-5 overflow-x-hidden pb-24 md:pb-10">
        {/* Toast notification */}
        {toast && (
          <div className="fixed inset-x-4 top-16 z-50 flex items-center gap-2 rounded-2xl bg-[#2A2235] px-4 py-3 text-sm font-medium text-white shadow-lg sm:inset-x-auto sm:right-4 sm:top-20">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2BB67D]" />
            <span className="min-w-0 flex-1 break-words">{toast}</span>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#2A2235] sm:text-3xl">
              Doanh thu
            </h1>
            <p className="mt-0.5 text-sm text-[#7A6F8A]">
              Nhập doanh thu cuối ca & đối soát két tiền mặt
            </p>
          </div>

          {!error && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {/* Month Picker */}
              <div className="flex items-center justify-between rounded-xl border border-purple-200/60 bg-white/80 p-1 shadow-xs backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => activeMonth && loadData(shiftMonth(activeMonth, -1))}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#2A2235] transition active:scale-95 hover:bg-[#F3EBFF]/60"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="min-w-[110px] px-2 text-center text-sm font-semibold text-[#2A2235]">
                  {activeMonth ? formatMonthLabel(activeMonth) : "..."}
                </span>
                <button
                  type="button"
                  onClick={() => activeMonth && loadData(shiftMonth(activeMonth, 1))}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#2A2235] transition active:scale-95 hover:bg-[#F3EBFF]/60"
                  aria-label="Tháng sau"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#8E63DF]/20 transition active:scale-[0.98] hover:opacity-95 sm:w-auto"
              >
                <Plus className="h-5 w-5 shrink-0" />
                <span>Nhập doanh thu ca</span>
              </button>
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="apple-card h-36 animate-pulse bg-white/80 p-5"
              />
            ))}
          </div>
        )}

        {/* Access / Error State */}
        {!loading && error && (
          <div className="apple-card flex flex-col items-center justify-center p-10 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E85D75]/12 text-[#E85D75]">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold text-[#2A2235]">Không thể truy cập</h2>
            <p className="mt-1 max-w-md text-sm text-[#7A6F8A]">{error}</p>
          </div>
        )}

        {/* Main Content */}
        {!loading && !error && summary && (
          <>
            {/* Summary Cards */}
            <div className="grid gap-3 md:grid-cols-2">
              {/* Today Card */}
              <div className="apple-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3EBFF] text-[#7A4DD1]">
                      <TrendingUp className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium uppercase tracking-wider text-[#7A6F8A]">
                        Hôm nay ({formatDateVN(today)})
                      </p>
                      <p className="tabular-nums truncate text-xl font-bold text-[#2A2235] sm:text-2xl">
                        {formatVND(summary.todayTotal)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] text-[#7A6F8A]">Tiền mặt DK</p>
                    <p className="tabular-nums text-sm font-semibold text-[#2BB67D] sm:text-base">
                      {formatVND(summary.todayExpectedCash)}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-purple-200/50 pt-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-[#7A6F8A]">Tiền máy</p>
                    <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                      {formatVND(summary.todayPc)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[#7A6F8A]">Dịch vụ</p>
                    <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                      {formatVND(summary.todayService)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[#7A6F8A]">Chi ca</p>
                    <p className="tabular-nums mt-0.5 truncate font-semibold text-[#E85D75]">
                      {summary.todayExpense > 0 ? `-${formatVND(summary.todayExpense)}` : "0 đ"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Month Card */}
              <div className="apple-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2BB67D]/15 text-[#1F9363]">
                      <Wallet className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium uppercase tracking-wider text-[#7A6F8A]">
                        {formatMonthLabel(activeMonth)} ({summary.reportCount} ca)
                      </p>
                      <p className="tabular-nums truncate text-xl font-bold text-[#2A2235] sm:text-2xl">
                        {formatVND(summary.monthTotal)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] text-[#7A6F8A]">Thực thu</p>
                    <p className="tabular-nums text-sm font-semibold text-[#7A4DD1] sm:text-base">
                      {formatVND(summary.monthNet)}
                    </p>
                  </div>
                </div>

                {/* Cash vs Transfer bar */}
                <div className="mt-3.5 border-t border-purple-200/50 pt-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1 truncate font-medium text-[#2A2235]">
                      <Banknote className="h-3.5 w-3.5 shrink-0 text-[#2BB67D]" />
                      <span className="truncate">TM: <strong className="tabular-nums">{formatVND(summary.monthCash)}</strong></span>
                    </span>
                    <span className="flex min-w-0 items-center gap-1 truncate font-medium text-[#2A2235]">
                      <CreditCard className="h-3.5 w-3.5 shrink-0 text-[#8E63DF]" />
                      <span className="truncate">CK: <strong className="tabular-nums">{formatVND(summary.monthTransfer)}</strong></span>
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#F3EBFF]">
                    <div
                      className="bg-[#2BB67D] transition-all duration-300"
                      style={{ width: `${cashSharePercent}%` }}
                    />
                    <div
                      className="bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] transition-all duration-300"
                      style={{ width: `${100 - cashSharePercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Integrity notice */}
            <div className="flex items-start gap-2 rounded-2xl border border-purple-200/50 bg-white/75 px-3.5 py-2.5 text-xs text-[#7A6F8A] backdrop-blur-md">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8E63DF]" />
              <span>
                Báo cáo doanh thu được bảo vệ chống xóa để minh bạch sổ sách. Bạn có thể chỉnh sửa khi cần.
              </span>
            </div>

            {/* Segmented Tab Control */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-200/40 bg-white/55 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setActiveTab("shifts")}
                className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition ${
                  activeTab === "shifts"
                    ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                    : "text-[#7A6F8A] hover:text-[#2A2235]"
                }`}
              >
                Theo ca ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("daily")}
                className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition ${
                  activeTab === "daily"
                    ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                    : "text-[#7A6F8A] hover:text-[#2A2235]"
                }`}
              >
                Theo ngày ({dailyBreakdown.length})
              </button>
            </div>

            {/* Tab 1: Shift Reports Card List */}
            {activeTab === "shifts" && (
              <div className="space-y-3">
                {reports.length === 0 ? (
                  <div className="apple-card flex flex-col items-center justify-center p-10 text-center">
                    <Receipt className="mb-2 h-10 w-10 text-[#7A6F8A]/60" />
                    <p className="text-base font-semibold text-[#2A2235]">
                      Chưa có báo cáo trong {formatMonthLabel(activeMonth)}
                    </p>
                    <p className="mt-1 text-sm text-[#7A6F8A]">
                      Bấm &ldquo;Nhập doanh thu ca&rdquo; để ghi nhận doanh thu đầu tiên.
                    </p>
                  </div>
                ) : (
                  reports.map((report) => {
                    const total =
                      report.pc_revenue + report.service_revenue + report.other_revenue;
                    const expectedCash = report.cash_amount - report.expense_amount;
                    const discrepancy =
                      report.actual_cash_counted !== null
                        ? report.actual_cash_counted - expectedCash
                        : null;
                    const canEdit = true;

                    return (
                      <div key={report.id} className="apple-card p-4">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EBFF] text-[#7A4DD1]">
                              <Calendar className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-[#2A2235] sm:text-base">
                                  {formatDateVN(report.report_date)}
                                </span>
                                <span className="rounded-full bg-[#F3EBFF] px-2.5 py-0.5 text-xs font-semibold text-[#7A4DD1]">
                                  {report.shift_name}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-[#7A6F8A]">
                                {report.recorded_by_name}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <div className="text-right">
                              <p className="text-[11px] text-[#7A6F8A]">Tổng thu</p>
                              <p className="tabular-nums text-base font-bold text-[#2A2235] sm:text-lg">
                                {formatVND(total)}
                              </p>
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(report)}
                                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] transition active:scale-95 hover:bg-[#F3EBFF]"
                                title="Chỉnh sửa báo cáo"
                                aria-label="Chỉnh sửa báo cáo"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {discrepancy !== null && (
                          <div className="mt-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                discrepancy === 0
                                  ? "bg-[#2BB67D]/15 text-[#1F9363]"
                                  : discrepancy > 0
                                    ? "bg-[#E89B3C]/15 text-[#C47B1E]"
                                    : "bg-[#E85D75]/15 text-[#C93B54]"
                              }`}
                            >
                              {discrepancy === 0 && (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Khớp két
                                </>
                              )}
                              {discrepancy > 0 && (
                                <>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                  Thừa {formatVND(discrepancy)}
                                </>
                              )}
                              {discrepancy < 0 && (
                                <>
                                  <ArrowDownRight className="h-3.5 w-3.5" />
                                  Thiếu {formatVND(Math.abs(discrepancy))}
                                </>
                              )}
                            </span>
                          </div>
                        )}

                        {/* Breakdown Grid */}
                        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-[#F7F1FC] p-3 text-xs sm:grid-cols-5">
                          <div className="min-w-0">
                            <p className="text-[#7A6F8A]">Tiền giờ máy</p>
                            <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                              {formatVND(report.pc_revenue)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[#7A6F8A]">Dịch vụ</p>
                            <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                              {formatVND(report.service_revenue)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[#7A6F8A]">Thu khác</p>
                            <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                              {formatVND(report.other_revenue)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[#7A6F8A]">TM / CK</p>
                            <p className="tabular-nums mt-0.5 truncate font-semibold text-[#2A2235]">
                              {formatVND(report.cash_amount)} / {formatVND(report.transfer_amount)}
                            </p>
                          </div>
                          <div className="col-span-2 min-w-0 sm:col-span-1">
                            <p className="text-[#7A6F8A]">Chi phát sinh</p>
                            <p className="tabular-nums mt-0.5 truncate font-semibold text-[#E85D75]">
                              {report.expense_amount > 0
                                ? `-${formatVND(report.expense_amount)}`
                                : "0 đ"}
                            </p>
                          </div>
                        </div>

                        {(report.expense_note || report.note || report.actual_cash_counted !== null) && (
                          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#7A6F8A]">
                            {report.actual_cash_counted !== null && (
                              <span>
                                DK:{" "}
                                <strong className="tabular-nums text-[#2A2235]">
                                  {formatVND(expectedCash)}
                                </strong>{" "}
                                · Thực tế:{" "}
                                <strong className="tabular-nums text-[#2A2235]">
                                  {formatVND(report.actual_cash_counted)}
                                </strong>
                              </span>
                            )}
                            {report.expense_note && (
                              <span className="break-words">Lý do chi: {report.expense_note}</span>
                            )}
                            {report.note && <span className="break-words">Ghi chú: {report.note}</span>}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: Daily Breakdown Card List */}
            {activeTab === "daily" && (
              <div className="space-y-3">
                {dailyBreakdown.length === 0 ? (
                  <div className="apple-card p-10 text-center text-sm text-[#7A6F8A]">
                    Chưa có dữ liệu tổng hợp theo ngày.
                  </div>
                ) : (
                  dailyBreakdown.map((day) => {
                    const widthPct = Math.max(
                      6,
                      Math.round((day.total_revenue / maxDailyRevenue) * 100)
                    );
                    return (
                      <div key={day.date} className="apple-card p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="text-sm font-bold text-[#2A2235]">
                              {formatDateVN(day.date)}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#F7F1FC] px-2 py-0.5 text-xs text-[#7A6F8A]">
                              {day.shift_count} ca
                            </span>
                          </div>
                          <span className="tabular-nums shrink-0 text-base font-bold text-[#7A4DD1]">
                            {formatVND(day.total_revenue)}
                          </span>
                        </div>

                        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F3EBFF]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs text-[#7A6F8A] sm:flex sm:flex-wrap sm:gap-x-4">
                          <span className="truncate">
                            Máy:{" "}
                            <strong className="tabular-nums text-[#2A2235]">
                              {formatVND(day.pc_revenue)}
                            </strong>
                          </span>
                          <span className="truncate">
                            Dịch vụ:{" "}
                            <strong className="tabular-nums text-[#2A2235]">
                              {formatVND(day.service_revenue)}
                            </strong>
                          </span>
                          <span className="truncate">
                            TM:{" "}
                            <strong className="tabular-nums text-[#2BB67D]">
                              {formatVND(day.cash_amount)}
                            </strong>
                          </span>
                          <span className="truncate">
                            CK:{" "}
                            <strong className="tabular-nums text-[#7A4DD1]">
                              {formatVND(day.transfer_amount)}
                            </strong>
                          </span>
                          {day.expense_amount > 0 && (
                            <span className="truncate">
                              Chi:{" "}
                              <strong className="tabular-nums text-[#E85D75]">
                                -{formatVND(day.expense_amount)}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}

        {/* Create / Edit Bottom Sheet Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
              <div className="flex items-center justify-between border-b border-purple-200/50 pb-3">
                <h2 className="text-lg font-bold text-[#2A2235]">
                  {editingReport ? "Chỉnh sửa doanh thu ca" : "Nhập doanh thu ca"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#F7F1FC] text-[#2A2235] hover:bg-[#F3EBFF]"
                  aria-label="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                {formError && (
                  <div className="flex items-center gap-2 rounded-xl bg-[#E85D75]/12 p-3 text-sm font-medium text-[#C93B54]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Date & Shift */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                      Ngày báo cáo
                    </label>
                    <input
                      type="date"
                      value={form.report_date}
                      disabled={Boolean(editingReport)}
                      onChange={(e) => setForm({ ...form, report_date: e.target.value })}
                      className="apple-input min-h-[44px] w-full px-3 text-base font-medium text-[#2A2235] disabled:bg-[#F7F1FC]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                      Ca làm việc
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {SHIFT_OPTIONS.map((shift) => (
                        <button
                          key={shift}
                          type="button"
                          onClick={() => setForm({ ...form, shift_name: shift })}
                          className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition active:scale-[0.98] ${
                            form.shift_name === shift
                              ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm"
                              : "border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235]"
                          }`}
                        >
                          {shift}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Revenue Sources */}
                <div className="space-y-2.5 rounded-2xl bg-[#F7F1FC] p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#7A6F8A]">
                    1. Nguồn doanh thu (VNĐ)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Tiền giờ máy
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.pc_revenue}
                        onChange={(e) => setForm({ ...form, pc_revenue: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Tiền dịch vụ
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.service_revenue}
                        onChange={(e) => setForm({ ...form, service_revenue: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Thu khác
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.other_revenue}
                        onChange={(e) => setForm({ ...form, other_revenue: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                      />
                    </div>
                  </div>
                </div>

                {/* Payment Split & Expense */}
                <div className="space-y-2.5 rounded-2xl bg-[#F7F1FC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#7A6F8A]">
                      2. Hình thức thu & Chi
                    </p>
                    <button
                      type="button"
                      onClick={handleAutoFillCash}
                      className="min-h-[44px] rounded-lg px-2 text-xs font-semibold text-[#7A4DD1] hover:underline"
                    >
                      Tự tính tiền mặt
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Tiền mặt thu được
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.cash_amount}
                        onChange={(e) => setForm({ ...form, cash_amount: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Chuyển khoản / QR
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.transfer_amount}
                        onChange={(e) => setForm({ ...form, transfer_amount: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Chi phí trong ca
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        value={form.expense_amount}
                        onChange={(e) => setForm({ ...form, expense_amount: e.target.value })}
                        className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#E85D75]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                        Lý do chi (nếu có)
                      </label>
                      <input
                        type="text"
                        placeholder="Vd: Mua đá, trả giao hàng..."
                        value={form.expense_note}
                        onChange={(e) => setForm({ ...form, expense_note: e.target.value })}
                        className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                      />
                    </div>
                  </div>
                </div>

                {/* Actual Cash Counted */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A2235]">
                      Tiền mặt đếm thực tế tại két
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Để trống nếu chưa đếm"
                      value={form.actual_cash_counted}
                      onChange={(e) =>
                        setForm({ ...form, actual_cash_counted: e.target.value })
                      }
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A2235]">
                      Ghi chú thêm
                    </label>
                    <input
                      type="text"
                      placeholder="Ghi chú bàn giao ca..."
                      value={form.note}
                      onChange={(e) => setForm({ ...form, note: e.target.value })}
                      className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                    />
                  </div>
                </div>

                {/* Live Calculation Summary */}
                <div className="rounded-2xl border border-[#8E63DF]/25 bg-[#F3EBFF]/75 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A4DD1]">
                    <Coins className="h-4 w-4" />
                    <span>Hệ thống tự tính</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs sm:text-sm">
                    <div className="min-w-0">
                      <p className="text-[#7A6F8A]">Tổng thu</p>
                      <p className="tabular-nums mt-0.5 truncate font-bold text-[#2A2235]">
                        {formatVND(liveCalc.totalRevenue)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[#7A6F8A]">TM dự kiến</p>
                      <p className="tabular-nums mt-0.5 truncate font-bold text-[#2BB67D]">
                        {formatVND(liveCalc.expectedCash)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[#7A6F8A]">Lệch két</p>
                      {liveCalc.discrepancy === null ? (
                        <p className="mt-0.5 font-medium text-[#7A6F8A]">Chưa đếm</p>
                      ) : liveCalc.discrepancy === 0 ? (
                        <p className="mt-0.5 font-bold text-[#2BB67D]">Khớp két</p>
                      ) : liveCalc.discrepancy > 0 ? (
                        <p className="tabular-nums mt-0.5 truncate font-bold text-[#C47B1E]">
                          +{formatVND(liveCalc.discrepancy)}
                        </p>
                      ) : (
                        <p className="tabular-nums mt-0.5 truncate font-bold text-[#C93B54]">
                          -{formatVND(Math.abs(liveCalc.discrepancy))}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-sm font-semibold text-[#2A2235] hover:bg-[#F3EBFF]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting
                      ? "Đang lưu..."
                      : editingReport
                        ? "Lưu thay đổi"
                        : "Lưu doanh thu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
