"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  UserPlus,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import {
  addEmployee,
  checkInShift,
  checkOutShift,
  getAttendanceData,
  logWorkHours,
  type AttendancePageData,
  type ShiftName,
} from "@/actions/attendance";
import type { AttendanceLog, AttendanceStatus } from "@/types/database";

const SHIFTS: {
  name: ShiftName;
  shortLabel: string;
  time: string;
  defaultIn: string;
  defaultOut: string;
}[] = [
  { name: "Ca Sáng", shortLabel: "Sáng", time: "07:00 - 15:00", defaultIn: "07:00", defaultOut: "15:00" },
  { name: "Ca Chiều", shortLabel: "Chiều", time: "15:00 - 23:00", defaultIn: "15:00", defaultOut: "23:00" },
  { name: "Ca Đêm", shortLabel: "Đêm", time: "23:00 - 07:00", defaultIn: "23:00", defaultOut: "07:00" },
];

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  present: {
    label: "Đúng giờ",
    bg: "bg-[#2BB67D]/15",
    text: "text-[#1F9363]",
    border: "border-[#2BB67D]/30",
  },
  late: {
    label: "Đi muộn",
    bg: "bg-[#E89B3C]/15",
    text: "text-[#C47B1E]",
    border: "border-[#E89B3C]/30",
  },
  excused_leave: {
    label: "Nghỉ có phép",
    bg: "bg-[#F3EBFF]",
    text: "text-[#7A4DD1]",
    border: "border-[#8E63DF]/30",
  },
  unexcused_leave: {
    label: "Nghỉ không phép",
    bg: "bg-[#E85D75]/15",
    text: "text-[#C93B54]",
    border: "border-[#E85D75]/30",
  },
};

function formatTimeHm(isoString: string | null): string {
  if (!isoString) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(isoString));
}

function computeLogHours(log?: AttendanceLog): number {
  if (!log) return 0;
  if (log.check_in_time && log.check_out_time) {
    const startMs = new Date(log.check_in_time).getTime();
    const endMs = new Date(log.check_out_time).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.round(((endMs - startMs) / (1000 * 60 * 60)) * 10) / 10;
    }
  }
  if (log.status === "present" || log.status === "late") {
    return 8;
  }
  return 0;
}

function computeHmDiffHours(inHm: string, outHm: string): number {
  const [inH, inM] = inHm.split(":").map(Number);
  const [outH, outM] = outHm.split(":").map(Number);
  if (
    !Number.isFinite(inH) ||
    !Number.isFinite(inM) ||
    !Number.isFinite(outH) ||
    !Number.isFinite(outM)
  ) {
    return 0;
  }
  let startMin = inH * 60 + inM;
  let endMin = outH * 60 + outM;
  if (endMin <= startMin) {
    endMin += 24 * 60;
  }
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function shiftMonth(monthStr: string, deltaMonths: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return dt.toISOString().slice(0, 7);
}

function formatVietnameseDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function AttendancePage() {
  const router = useRouter();
  const [data, setData] = useState<AttendancePageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [selectedMonth, setSelectedMonth] = useState<string | undefined>(undefined);
  const [selectedShift, setSelectedShift] = useState<ShiftName>("Ca Sáng");
  const [activeTab, setActiveTab] = useState<"daily" | "monthly">("daily");

  // Add employee modal
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [newEmpName, setNewEmpName] = useState("");
  const [addEmpError, setAddEmpError] = useState<string | null>(null);

  // Edit work hours modal
  const [editingHours, setEditingHours] = useState<{
    userId: string;
    userName: string;
    checkInHm: string;
    checkOutHm: string;
    status: AttendanceStatus;
    lateMinutes: number;
    note: string;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  const loadData = useCallback(
    async (dateArg?: string, monthArg?: string, syncShift = false) => {
      setLoading(true);
      setErrorMsg(null);
      const res = await getAttendanceData(dateArg, monthArg);
      if (!res.success || !res.data) {
        if (res.error?.includes("đăng nhập")) {
          router.push("/login");
          return;
        }
        setErrorMsg(res.error ?? "Không thể tải dữ liệu chấm công.");
        setLoading(false);
        return;
      }
      setData(res.data);
      setSelectedDate(res.data.workDate);
      setSelectedMonth(res.data.month);
      if (syncShift) {
        setSelectedShift(res.data.defaultShift);
      }
      setLoading(false);
    },
    [router]
  );

  useEffect(() => {
    void loadData(undefined, undefined, true);
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const logsByUserAndShift = useMemo(() => {
    const map = new Map<string, AttendanceLog>();
    if (!data) return map;
    for (const log of data.logs) {
      map.set(`${log.user_id}:${log.shift_name}`, log);
    }
    return map;
  }, [data]);

  const dailyStats = useMemo(() => {
    if (!data) return { totalHours: 0, shiftCount: 0 };
    let totalHours = 0;
    let shiftCount = 0;
    for (const log of data.logs) {
      const h = computeLogHours(log);
      if (h > 0) {
        totalHours += h;
        shiftCount += 1;
      }
    }
    return {
      totalHours: Math.round(totalHours * 10) / 10,
      shiftCount,
    };
  }, [data]);

  const monthlyTotals = useMemo(() => {
    if (!data) return { totalHours: 0, totalShifts: 0 };
    return data.monthlySummary.reduce(
      (acc, row) => ({
        totalHours: Math.round((acc.totalHours + row.totalHoursWorked) * 10) / 10,
        totalShifts: acc.totalShifts + row.totalShifts,
      }),
      { totalHours: 0, totalShifts: 0 }
    );
  }, [data]);

  const handleQuickFullShift = (userId: string, userName: string) => {
    if (!data) return;
    const shiftMeta = SHIFTS.find((s) => s.name === selectedShift) ?? SHIFTS[0];
    startTransition(async () => {
      const res = await logWorkHours({
        userId,
        workDate: data.workDate,
        shiftName: selectedShift,
        checkInHm: shiftMeta.defaultIn,
        checkOutHm: shiftMeta.defaultOut,
        status: "present",
      });
      if (!res.success) {
        setErrorMsg(res.error ?? "Không thể lưu chấm công.");
        return;
      }
      setToast(`Đã chấm ${userName} (${shiftMeta.time} · 8 giờ)`);
      await loadData(data.workDate, data.month);
    });
  };

  const openHoursModal = (
    userId: string,
    userName: string,
    existingLog?: AttendanceLog
  ) => {
    const shiftMeta = SHIFTS.find((s) => s.name === selectedShift) ?? SHIFTS[0];
    setEditingHours({
      userId,
      userName,
      checkInHm: existingLog?.check_in_time
        ? formatTimeHm(existingLog.check_in_time)
        : shiftMeta.defaultIn,
      checkOutHm: existingLog?.check_out_time
        ? formatTimeHm(existingLog.check_out_time)
        : shiftMeta.defaultOut,
      status: existingLog?.status ?? "present",
      lateMinutes: existingLog?.late_minutes ?? 0,
      note: existingLog?.note ?? "",
    });
  };

  const handleSaveHoursModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !editingHours) return;
    startTransition(async () => {
      const res = await logWorkHours({
        userId: editingHours.userId,
        workDate: data.workDate,
        shiftName: selectedShift,
        checkInHm: editingHours.checkInHm,
        checkOutHm: editingHours.checkOutHm,
        status: editingHours.status,
        lateMinutes: editingHours.lateMinutes,
        note: editingHours.note,
      });
      if (!res.success) {
        setErrorMsg(res.error ?? "Không thể lưu giờ làm.");
        return;
      }
      setToast(`Đã cập nhật giờ làm cho ${editingHours.userName}`);
      setEditingHours(null);
      await loadData(data.workDate, data.month);
    });
  };

  const handleCheckIn = (userId: string, userName: string) => {
    if (!data) return;
    startTransition(async () => {
      const res = await checkInShift({
        userId,
        workDate: data.workDate,
        shiftName: selectedShift,
      });
      if (!res.success) {
        setErrorMsg(res.error ?? "Không thể ghi nhận vào ca.");
        return;
      }
      setToast(`${userName} đã vào ${selectedShift}`);
      await loadData(data.workDate, data.month);
    });
  };

  const handleCheckOut = (userId: string, userName: string) => {
    if (!data) return;
    startTransition(async () => {
      const res = await checkOutShift({
        userId,
        workDate: data.workDate,
        shiftName: selectedShift,
      });
      if (!res.success) {
        setErrorMsg(res.error ?? "Không thể ghi nhận tan ca.");
        return;
      }
      setToast(`${userName} đã tan ${selectedShift}`);
      await loadData(data.workDate, data.month);
    });
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    setAddEmpError(null);
    const trimmed = newEmpName.trim();
    if (!trimmed) {
      setAddEmpError("Vui lòng nhập tên nhân viên.");
      return;
    }

    startTransition(async () => {
      const res = await addEmployee(trimmed);
      if (!res.success) {
        setAddEmpError(res.error ?? "Không thể thêm nhân viên.");
        return;
      }
      setToast(`Đã thêm nhân viên "${trimmed}"`);
      setNewEmpName("");
      setAddEmpOpen(false);
      await loadData(data?.workDate, data?.month);
    });
  };

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      "Nhân viên",
      "Số ca làm",
      "Tổng giờ làm (giờ)",
      "Đúng giờ (ca)",
      "Đi muộn (ca)",
      "Tổng phút muộn",
      "Nghỉ có phép",
      "Nghỉ không phép",
    ];

    const rows = data.monthlySummary.map((row) => [
      escapeCsvCell(row.userName),
      row.totalShifts,
      row.totalHoursWorked,
      row.presentCount,
      row.lateCount,
      row.totalLateMinutes,
      row.excusedLeaveCount,
      row.unexcusedLeaveCount,
    ]);

    const csvContent =
      "\uFEFF" +
      [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
        "\r\n"
      );

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cham-cong-${data.month}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setToast(`Đã xuất file cham-cong-${data.month}.csv`);
  };

  const modalHoursPreview = editingHours
    ? editingHours.status === "excused_leave" ||
      editingHours.status === "unexcused_leave"
      ? 0
      : computeHmDiffHours(editingHours.checkInHm, editingHours.checkOutHm)
    : 0;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-2xl overflow-x-hidden px-4 py-4 pb-24 sm:px-6 sm:py-6 md:pb-10">
        {/* Header */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#2A2235]">
              Chấm công
            </h1>
            <p className="mt-0.5 text-sm text-[#7A6F8A]">
              Ghi nhận giờ làm & tổng hợp công tháng
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => {
                setAddEmpError(null);
                setNewEmpName("");
                setAddEmpOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-200/60 bg-white/80 px-3.5 py-2 text-sm font-semibold text-[#2A2235] shadow-xs backdrop-blur-md transition active:scale-[0.98] hover:bg-[#F3EBFF]/60"
            >
              <UserPlus className="h-4 w-4 shrink-0 text-[#8E63DF]" />
              <span className="truncate">Thêm NV</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!data}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#8E63DF]/20 transition active:scale-[0.98] hover:opacity-95 disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span className="truncate">Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#2BB67D]/30 bg-[#2BB67D]/12 px-4 py-3 text-sm font-medium text-[#1F9363]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{toast}</span>
          </div>
        )}

        {/* Error */}
        {errorMsg && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[#E85D75]/30 bg-[#E85D75]/12 px-4 py-3 text-sm font-medium text-[#C93B54]">
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl hover:bg-[#E85D75]/10"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-200/40 bg-white/55 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setActiveTab("daily")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
              activeTab === "daily"
                ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                : "text-[#7A6F8A] hover:text-[#2A2235]"
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span>Theo ngày</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
              activeTab === "monthly"
                ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                : "text-[#7A6F8A] hover:text-[#2A2235]"
            }`}
          >
            <BarChart3 className="h-4 w-4 shrink-0" />
            <span>Theo tháng</span>
          </button>
        </div>

        {loading && !data ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : activeTab === "daily" && data ? (
          <>
            {/* Date & Shift Controls */}
            <div className="apple-card mb-4 p-3.5 sm:p-4">
              <div className="flex flex-col gap-3">
                {/* Date picker */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = shiftDate(data.workDate, -1);
                      void loadData(prev, prev.slice(0, 7));
                    }}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95 hover:bg-[#F3EBFF]"
                    aria-label="Ngày trước"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-3">
                    <Calendar className="h-4 w-4 shrink-0 text-[#8E63DF]" />
                    <input
                      type="date"
                      value={selectedDate ?? data.workDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          void loadData(e.target.value, e.target.value.slice(0, 7));
                        }
                      }}
                      className="min-h-[44px] w-full min-w-0 bg-transparent text-base font-semibold text-[#2A2235] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = shiftDate(data.workDate, 1);
                      void loadData(next, next.slice(0, 7));
                    }}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95 hover:bg-[#F3EBFF]"
                    aria-label="Ngày sau"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Daily summary pill */}
                <div className="flex items-center justify-between rounded-xl bg-[#F3EBFF] px-3.5 py-2.5 text-xs font-semibold text-[#7A4DD1]">
                  <span>{formatVietnameseDate(data.workDate)}</span>
                  <span className="tabular-nums">
                    {dailyStats.shiftCount} ca · {dailyStats.totalHours}h
                  </span>
                </div>
              </div>

              {/* Quick Shift Pills: Sáng / Chiều / Đêm */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {SHIFTS.map((shift) => {
                  const active = selectedShift === shift.name;
                  return (
                    <button
                      key={shift.name}
                      type="button"
                      onClick={() => setSelectedShift(shift.name)}
                      className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition active:scale-[0.98] ${
                        active
                          ? "border-transparent bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/20"
                          : "border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] hover:bg-[#F3EBFF]"
                      }`}
                    >
                      <span className="text-sm font-semibold leading-tight">
                        {shift.shortLabel}
                      </span>
                      <span
                        className={`mt-0.5 text-[11px] tabular-nums ${
                          active ? "text-white/90" : "text-[#7A6F8A]"
                        }`}
                      >
                        {shift.defaultIn}-{shift.defaultOut}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Employee Card List */}
            <div className="space-y-3">
              {data.users.length === 0 ? (
                <div className="apple-card p-8 text-center">
                  <p className="text-sm text-[#7A6F8A]">
                    Chưa có nhân viên nào. Bấm &quot;Thêm NV&quot; để bắt đầu.
                  </p>
                </div>
              ) : (
                data.users.map((user) => {
                  const log = logsByUserAndShift.get(
                    `${user.id}:${selectedShift}`
                  );
                  const hours = computeLogHours(log);
                  const statusMeta = log ? STATUS_META[log.status] : null;
                  const inTime = log?.check_in_time
                    ? formatTimeHm(log.check_in_time)
                    : null;
                  const outTime = log?.check_out_time
                    ? formatTimeHm(log.check_out_time)
                    : null;

                  return (
                    <div
                      key={user.id}
                      className="apple-card p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                            style={{ backgroundColor: user.avatar_color }}
                          >
                            {user.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-base font-bold text-[#2A2235]">
                                {user.name}
                              </span>
                              {statusMeta && (
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
                                >
                                  {statusMeta.label}
                                  {log?.status === "late" && log.late_minutes > 0
                                    ? ` (${log.late_minutes}p)`
                                    : ""}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#7A6F8A]">
                              {log ? (
                                <>
                                  <span className="tabular-nums font-medium text-[#2A2235]">
                                    {inTime || "--:--"} → {outTime || "--:--"}
                                  </span>
                                  <span>·</span>
                                  <span className="tabular-nums font-bold text-[#7A4DD1]">
                                    {hours} giờ
                                  </span>
                                </>
                              ) : (
                                <span>Chưa chấm {selectedShift}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {log?.note && (
                        <p className="mt-2 rounded-xl bg-[#F7F1FC] px-3 py-1.5 text-xs italic text-[#7A6F8A]">
                          {log.note}
                        </p>
                      )}

                      {/* Thumb-friendly Quick Actions */}
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleQuickFullShift(user.id, user.name)
                          }
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2BB67D]/15 px-3 py-2 text-xs font-semibold text-[#1F9363] transition active:scale-[0.98] hover:bg-[#2BB67D]/25 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Đủ ca (8h)</span>
                        </button>

                        {!log?.check_in_time ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleCheckIn(user.id, user.name)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F3EBFF] px-3 py-2 text-xs font-semibold text-[#7A4DD1] transition active:scale-[0.98] hover:bg-[#8E63DF]/20 disabled:opacity-50"
                          >
                            <LogIn className="h-4 w-4 shrink-0" />
                            <span>Vào ca</span>
                          </button>
                        ) : !log?.check_out_time ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleCheckOut(user.id, user.name)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#E89B3C]/15 px-3 py-2 text-xs font-semibold text-[#C47B1E] transition active:scale-[0.98] hover:bg-[#E89B3C]/25 disabled:opacity-50"
                          >
                            <LogOut className="h-4 w-4 shrink-0" />
                            <span>Tan ca</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            openHoursModal(user.id, user.name, log)
                          }
                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-3 py-2 text-xs font-semibold text-[#2A2235] transition active:scale-[0.98] hover:bg-[#F3EBFF] disabled:opacity-50 ${
                            log?.check_in_time && log?.check_out_time
                              ? ""
                              : "col-span-2 sm:col-span-1"
                          }`}
                        >
                          <Edit3 className="h-4 w-4 shrink-0" />
                          <span>Nhập giờ</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : data ? (
          /* Monthly Summary Tab - Mobile Card List */
          <div className="space-y-3">
            {/* Month selector & totals */}
            <div className="apple-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const prev = shiftMonth(selectedMonth ?? data.month, -1);
                    void loadData(data.workDate, prev);
                  }}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95 hover:bg-[#F3EBFF]"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-3 text-sm font-semibold text-[#2A2235]">
                  {formatMonthLabel(data.month)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = shiftMonth(selectedMonth ?? data.month, 1);
                    void loadData(data.workDate, next);
                  }}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95 hover:bg-[#F3EBFF]"
                  aria-label="Tháng sau"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#F3EBFF] px-3.5 py-2.5 text-sm font-semibold text-[#7A4DD1]">
                <span>Tổng công tháng</span>
                <span className="tabular-nums">
                  {monthlyTotals.totalHours} giờ ({monthlyTotals.totalShifts} ca)
                </span>
              </div>
            </div>

            {/* Vertical Mobile Card List */}
            {data.monthlySummary.length === 0 ? (
              <div className="apple-card p-8 text-center text-sm text-[#7A6F8A]">
                Chưa có dữ liệu chấm công trong tháng này.
              </div>
            ) : (
              <div className="space-y-3">
                {data.monthlySummary.map((row) => {
                  const leaveCount =
                    row.excusedLeaveCount + row.unexcusedLeaveCount;
                  return (
                    <div key={row.userId} className="apple-card p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                            style={{ backgroundColor: row.avatarColor }}
                          >
                            {row.userName.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-base font-bold text-[#2A2235]">
                              {row.userName}
                            </p>
                            <p className="text-xs text-[#7A6F8A]">
                              {row.totalShifts} ca đã chấm
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="tabular-nums text-xl font-bold text-[#7A4DD1]">
                            {row.totalHoursWorked}h
                          </p>
                          <p className="text-[11px] font-medium text-[#7A6F8A]">
                            Tổng giờ làm
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#F7F1FC] p-2.5 text-center text-xs">
                        <div>
                          <p className="text-[#7A6F8A]">Số ca</p>
                          <p className="tabular-nums mt-0.5 font-semibold text-[#2A2235]">
                            {row.totalShifts}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#7A6F8A]">Đi muộn</p>
                          <p
                            className={`tabular-nums mt-0.5 font-semibold ${
                              row.lateCount > 0
                                ? "text-[#C47B1E]"
                                : "text-[#2A2235]"
                            }`}
                          >
                            {row.lateCount > 0
                              ? `${row.lateCount} (${row.totalLateMinutes}p)`
                              : "0"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#7A6F8A]">Nghỉ phép</p>
                          <p
                            className={`tabular-nums mt-0.5 font-semibold ${
                              leaveCount > 0
                                ? "text-[#C93B54]"
                                : "text-[#2A2235]"
                            }`}
                          >
                            {leaveCount}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Add Employee Bottom Sheet Modal */}
      {addEmpOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#2A2235]">
                Thêm nhân viên mới
              </h2>
              <button
                type="button"
                onClick={() => setAddEmpOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#F7F1FC] text-[#7A6F8A] hover:text-[#2A2235]"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="space-y-4">
              {addEmpError && (
                <div className="rounded-xl bg-[#E85D75]/12 px-3 py-2.5 text-sm font-medium text-[#C93B54]">
                  {addEmpError}
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                  Tên nhân viên
                </label>
                <input
                  type="text"
                  value={newEmpName}
                  onChange={(e) => setNewEmpName(e.target.value)}
                  placeholder="Ví dụ: Lan, Hùng, Minh..."
                  autoFocus
                  className="apple-input min-h-[44px] w-full px-3.5 text-base text-[#2A2235]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAddEmpOpen(false)}
                  className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-4 text-sm font-semibold text-[#2A2235]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm nhân viên</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Work Hours Bottom Sheet Modal */}
      {editingHours && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-[#2A2235]">
                  Nhập giờ · {editingHours.userName}
                </h2>
                <p className="text-xs text-[#7A6F8A]">{selectedShift}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingHours(null)}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-[#F7F1FC] text-[#7A6F8A] hover:text-[#2A2235]"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHoursModal} className="space-y-4">
              {/* Quick shift presets */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                  Chọn nhanh ca
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SHIFTS.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() =>
                        setEditingHours((prev) =>
                          prev
                            ? {
                                ...prev,
                                checkInHm: s.defaultIn,
                                checkOutHm: s.defaultOut,
                                status:
                                  prev.status === "excused_leave" ||
                                  prev.status === "unexcused_leave"
                                    ? "present"
                                    : prev.status,
                              }
                            : prev
                        )
                      }
                      className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-2 py-1 text-center text-xs font-semibold text-[#2A2235] active:scale-[0.98] hover:border-[#8E63DF] hover:text-[#7A4DD1]"
                    >
                      <span>{s.shortLabel}</span>
                      <span className="text-[10px] font-normal text-[#7A6F8A]">
                        {s.defaultIn}-{s.defaultOut}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Time inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Giờ vào
                  </label>
                  <input
                    type="time"
                    value={editingHours.checkInHm}
                    onChange={(e) =>
                      setEditingHours((prev) =>
                        prev ? { ...prev, checkInHm: e.target.value } : prev
                      )
                    }
                    className="apple-input min-h-[44px] w-full px-3 text-base font-semibold text-[#2A2235]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Giờ ra
                  </label>
                  <input
                    type="time"
                    value={editingHours.checkOutHm}
                    onChange={(e) =>
                      setEditingHours((prev) =>
                        prev ? { ...prev, checkOutHm: e.target.value } : prev
                      )
                    }
                    className="apple-input min-h-[44px] w-full px-3 text-base font-semibold text-[#2A2235]"
                  />
                </div>
              </div>

              {/* Calculated hours */}
              <div className="flex items-center justify-between rounded-xl bg-[#F3EBFF] px-3.5 py-3 text-sm">
                <span className="font-medium text-[#2A2235]">
                  Số giờ làm tính được
                </span>
                <span className="tabular-nums font-bold text-[#7A4DD1]">
                  {modalHoursPreview} giờ
                </span>
              </div>

              {/* Status */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                  Trạng thái
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      "present",
                      "late",
                      "excused_leave",
                      "unexcused_leave",
                    ] as AttendanceStatus[]
                  ).map((st) => {
                    const meta = STATUS_META[st];
                    const active = editingHours.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setEditingHours((prev) =>
                            prev ? { ...prev, status: st } : prev
                          )
                        }
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition ${
                          active
                            ? `${meta.bg} ${meta.text} ${meta.border}`
                            : "border-purple-200/60 bg-[#F7F1FC] text-[#7A6F8A]"
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {editingHours.status === "late" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Số phút đi muộn
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={editingHours.lateMinutes}
                    onChange={(e) =>
                      setEditingHours((prev) =>
                        prev
                          ? { ...prev, lateMinutes: Number(e.target.value) || 0 }
                          : prev
                      )
                    }
                    className="apple-input min-h-[44px] w-full px-3.5 text-base font-semibold text-[#2A2235]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                  Ghi chú (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={editingHours.note}
                  onChange={(e) =>
                    setEditingHours((prev) =>
                      prev ? { ...prev, note: e.target.value } : prev
                    )
                  }
                  placeholder="Ví dụ: Làm tăng ca 1 tiếng..."
                  className="apple-input min-h-[44px] w-full px-3.5 text-base text-[#2A2235]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingHours(null)}
                  className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-4 text-sm font-semibold text-[#2A2235]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  Lưu giờ làm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
