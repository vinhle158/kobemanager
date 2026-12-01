"use server";

import { revalidatePath } from "next/cache";
import { getSession, type SessionPayload } from "@/lib/auth";
import {
  generateDemoId,
  getDemoStore,
  isSupabaseConfigured,
} from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  AttendanceLog,
  AttendanceStatus,
  PublicUser,
} from "@/types/database";

export type ShiftName = "Ca Sáng" | "Ca Chiều" | "Ca Đêm";

export interface AttendanceMonthlySummary {
  userId: string;
  userName: string;
  avatarColor: string;
  totalShifts: number;
  presentCount: number;
  lateCount: number;
  excusedLeaveCount: number;
  unexcusedLeaveCount: number;
  totalLateMinutes: number;
  totalHoursWorked: number;
}

export interface AttendancePageData {
  currentUser: SessionPayload;
  workDate: string;
  month: string;
  defaultShift: ShiftName;
  users: PublicUser[];
  logs: AttendanceLog[];
  monthLogs: AttendanceLog[];
  monthlySummary: AttendanceMonthlySummary[];
}

export interface ActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

const AVATAR_COLORS = [
  "#007AFF",
  "#34C759",
  "#AF52DE",
  "#FF9500",
  "#FF2D55",
  "#5856D6",
  "#00C7BE",
];

function getVietnamDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getVietnamHour(date = new Date()): number {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return Number.parseInt(hourStr, 10) || 0;
}

function inferCurrentShift(): ShiftName {
  const hour = getVietnamHour();
  if (hour >= 7 && hour < 15) return "Ca Sáng";
  if (hour >= 15 && hour < 23) return "Ca Chiều";
  return "Ca Đêm";
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidMonthString(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function isValidTimeHm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function toVietnamIso(dateStr: string, timeHm: string): string {
  return new Date(`${dateStr}T${timeHm}:00+07:00`).toISOString();
}

function getMonthRange(month: string): { start: string; end: string } {
  const [yearStr, monthStr] = month.split("-");
  const year = Number.parseInt(yearStr, 10);
  const mon = Number.parseInt(monthStr, 10);
  const lastDay = new Date(year, mon, 0).getDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function computeHoursWorked(log: AttendanceLog): number {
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

export async function getAttendanceData(
  requestedDate?: string,
  requestedMonth?: string
): Promise<ActionResult<AttendancePageData>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  const today = getVietnamDateString();
  const workDate =
    requestedDate && isValidDateString(requestedDate) ? requestedDate : today;
  const month =
    requestedMonth && isValidMonthString(requestedMonth)
      ? requestedMonth
      : workDate.slice(0, 7);

  const { start, end } = getMonthRange(month);

  let users: PublicUser[];
  let dayLogs: AttendanceLog[];
  let monthLogs: AttendanceLog[];

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    users = store.users
      .filter((u) => u.is_active)
      .map(({ pin_hash: _pinHash, ...pub }) => pub)
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));

    dayLogs = store.attendance_logs
      .filter((l) => l.work_date === workDate)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    monthLogs = store.attendance_logs.filter(
      (l) => l.work_date >= start && l.work_date <= end
    );
  } else {
    const supabase = getSupabaseAdmin();

    const [
      { data: usersData, error: usersError },
      { data: dayLogsData, error: dayLogsError },
      { data: monthLogsData, error: monthLogsError },
    ] = await Promise.all([
      supabase
        .from("users")
        .select("id, name, role, avatar_color, is_active, created_at, updated_at")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("attendance_logs")
        .select("*")
        .eq("work_date", workDate)
        .order("created_at", { ascending: true }),
      supabase
        .from("attendance_logs")
        .select("*")
        .gte("work_date", start)
        .lte("work_date", end),
    ]);

    if (usersError) {
      return { success: false, error: "Không thể tải danh sách nhân viên." };
    }
    if (dayLogsError) {
      return {
        success: false,
        error: "Không thể tải dữ liệu chấm công trong ngày.",
      };
    }
    if (monthLogsError) {
      return { success: false, error: "Không thể tải tổng hợp công tháng." };
    }

    users = (usersData ?? []) as PublicUser[];
    dayLogs = (dayLogsData ?? []) as AttendanceLog[];
    monthLogs = (monthLogsData ?? []) as AttendanceLog[];
  }

  const summaryMap = new Map<string, AttendanceMonthlySummary>();

  for (const user of users) {
    summaryMap.set(user.id, {
      userId: user.id,
      userName: user.name,
      avatarColor: user.avatar_color,
      totalShifts: 0,
      presentCount: 0,
      lateCount: 0,
      excusedLeaveCount: 0,
      unexcusedLeaveCount: 0,
      totalLateMinutes: 0,
      totalHoursWorked: 0,
    });
  }

  for (const log of monthLogs) {
    const entry = summaryMap.get(log.user_id);
    if (!entry) continue;

    if (log.status === "present") {
      entry.presentCount += 1;
      entry.totalShifts += 1;
    } else if (log.status === "late") {
      entry.lateCount += 1;
      entry.totalShifts += 1;
      entry.totalLateMinutes += log.late_minutes || 0;
    } else if (log.status === "excused_leave") {
      entry.excusedLeaveCount += 1;
    } else if (log.status === "unexcused_leave") {
      entry.unexcusedLeaveCount += 1;
    }

    entry.totalHoursWorked =
      Math.round((entry.totalHoursWorked + computeHoursWorked(log)) * 10) / 10;
  }

  return {
    success: true,
    data: {
      currentUser: session,
      workDate,
      month,
      defaultShift: inferCurrentShift(),
      users,
      logs: dayLogs,
      monthLogs,
      monthlySummary: Array.from(summaryMap.values()),
    },
  };
}

export async function addEmployee(
  name: string
): Promise<ActionResult<PublicUser>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return { success: false, error: "Vui lòng nhập tên nhân viên." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const duplicate = store.users.find(
      (u) => u.is_active && u.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      return { success: false, error: `Nhân viên "${trimmed}" đã tồn tại.` };
    }

    const nowIso = new Date().toISOString();
    const color = AVATAR_COLORS[store.users.length % AVATAR_COLORS.length];
    const newUser = {
      id: generateDemoId(),
      name: trimmed,
      role: "manager" as const,
      pin_hash: "",
      avatar_color: color,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.users.push(newUser);
    const { pin_hash: _pinHash, ...pub } = newUser;

    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, data: pub };
  }

  const supabase = getSupabaseAdmin();
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const { data, error } = await supabase
    .from("users")
    .insert({
      name: trimmed,
      role: "manager",
      pin_hash: "0000",
      avatar_color: color,
      is_active: true,
    })
    .select("id, name, role, avatar_color, is_active, created_at, updated_at")
    .single();

  if (error || !data) {
    return { success: false, error: "Không thể thêm nhân viên mới." };
  }

  revalidatePath("/attendance");
  revalidatePath("/");
  return { success: true, data: data as PublicUser };
}

export async function logWorkHours(input: {
  userId: string;
  workDate: string;
  shiftName: string;
  checkInHm: string;
  checkOutHm: string;
  status?: AttendanceStatus;
  lateMinutes?: number;
  note?: string;
}): Promise<ActionResult<AttendanceLog>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isValidDateString(input.workDate)) {
    return { success: false, error: "Ngày chấm công không hợp lệ." };
  }

  const status: AttendanceStatus = input.status ?? "present";
  const isLeave =
    status === "excused_leave" || status === "unexcused_leave";

  let checkInIso: string | null = null;
  let checkOutIso: string | null = null;

  if (!isLeave) {
    if (!isValidTimeHm(input.checkInHm) || !isValidTimeHm(input.checkOutHm)) {
      return {
        success: false,
        error: "Giờ vào và giờ ra phải theo định dạng HH:mm.",
      };
    }

    checkInIso = toVietnamIso(input.workDate, input.checkInHm);
    const outDate =
      input.checkOutHm <= input.checkInHm
        ? addDaysToDateString(input.workDate, 1)
        : input.workDate;
    checkOutIso = toVietnamIso(outDate, input.checkOutHm);
  }

  const lateMinutes =
    status === "late"
      ? Math.max(0, Math.round(Number(input.lateMinutes) || 0))
      : 0;

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const existing = store.attendance_logs.find(
      (l) =>
        l.user_id === input.userId &&
        l.work_date === input.workDate &&
        l.shift_name === input.shiftName
    );

    let saved: AttendanceLog;
    if (existing) {
      existing.status = status;
      existing.check_in_time = checkInIso;
      existing.check_out_time = checkOutIso;
      existing.late_minutes = lateMinutes;
      existing.note = input.note?.trim() || null;
      existing.recorded_by = session.userId;
      existing.updated_at = nowIso;
      saved = existing;
    } else {
      saved = {
        id: generateDemoId(),
        user_id: input.userId,
        work_date: input.workDate,
        shift_name: input.shiftName,
        status,
        check_in_time: checkInIso,
        check_out_time: checkOutIso,
        late_minutes: lateMinutes,
        note: input.note?.trim() || null,
        recorded_by: session.userId,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.attendance_logs.push(saved);
    }

    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, data: saved };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("attendance_logs")
    .upsert(
      {
        user_id: input.userId,
        work_date: input.workDate,
        shift_name: input.shiftName,
        status,
        check_in_time: checkInIso,
        check_out_time: checkOutIso,
        late_minutes: lateMinutes,
        note: input.note?.trim() || null,
        recorded_by: session.userId,
      },
      { onConflict: "user_id,work_date,shift_name" }
    )
    .select("*")
    .single();

  if (error || !data) {
    return { success: false, error: "Không thể lưu giờ làm việc." };
  }

  revalidatePath("/attendance");
  revalidatePath("/");
  return { success: true, data: data as AttendanceLog };
}

export async function logAttendance(input: {
  userId: string;
  workDate: string;
  shiftName: string;
  status: AttendanceStatus;
  lateMinutes?: number;
  note?: string;
}): Promise<ActionResult<AttendanceLog>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isValidDateString(input.workDate)) {
    return { success: false, error: "Ngày chấm công không hợp lệ." };
  }

  const lateMinutes =
    input.status === "late"
      ? Math.max(0, Math.round(Number(input.lateMinutes) || 0))
      : 0;

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const existing = store.attendance_logs.find(
      (l) =>
        l.user_id === input.userId &&
        l.work_date === input.workDate &&
        l.shift_name === input.shiftName
    );
    const shouldSetCheckIn =
      (input.status === "present" || input.status === "late") &&
      !existing?.check_in_time;
    const isLeave =
      input.status === "excused_leave" || input.status === "unexcused_leave";

    let saved: AttendanceLog;
    if (existing) {
      existing.status = input.status;
      existing.late_minutes = lateMinutes;
      existing.note = input.note?.trim() || null;
      existing.recorded_by = session.userId;
      existing.updated_at = nowIso;
      if (shouldSetCheckIn) {
        existing.check_in_time = nowIso;
      }
      if (isLeave) {
        existing.check_in_time = null;
        existing.check_out_time = null;
      }
      saved = existing;
    } else {
      saved = {
        id: generateDemoId(),
        user_id: input.userId,
        work_date: input.workDate,
        shift_name: input.shiftName,
        status: input.status,
        check_in_time: shouldSetCheckIn ? nowIso : null,
        check_out_time: null,
        late_minutes: lateMinutes,
        note: input.note?.trim() || null,
        recorded_by: session.userId,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.attendance_logs.push(saved);
    }

    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, data: saved };
  }

  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("attendance_logs")
    .select("id, check_in_time, check_out_time")
    .eq("user_id", input.userId)
    .eq("work_date", input.workDate)
    .eq("shift_name", input.shiftName)
    .maybeSingle();

  const shouldSetCheckIn =
    (input.status === "present" || input.status === "late") &&
    !existing?.check_in_time;

  const payload = {
    user_id: input.userId,
    work_date: input.workDate,
    shift_name: input.shiftName,
    status: input.status,
    late_minutes: lateMinutes,
    note: input.note?.trim() || null,
    recorded_by: session.userId,
    ...(shouldSetCheckIn ? { check_in_time: new Date().toISOString() } : {}),
    ...(input.status === "excused_leave" || input.status === "unexcused_leave"
      ? { check_in_time: null, check_out_time: null }
      : {}),
  };

  const { data, error } = await supabase
    .from("attendance_logs")
    .upsert(payload, { onConflict: "user_id,work_date,shift_name" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      success: false,
      error: "Không thể lưu chấm công. Vui lòng thử lại.",
    };
  }

  revalidatePath("/attendance");
  revalidatePath("/");
  return { success: true, data: data as AttendanceLog };
}

export async function checkInShift(input: {
  userId: string;
  workDate: string;
  shiftName: string;
}): Promise<ActionResult<AttendanceLog>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isValidDateString(input.workDate)) {
    return { success: false, error: "Ngày làm việc không hợp lệ." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const nowIso = new Date().toISOString();
    const existing = store.attendance_logs.find(
      (l) =>
        l.user_id === input.userId &&
        l.work_date === input.workDate &&
        l.shift_name === input.shiftName
    );
    const status: AttendanceStatus =
      existing?.status === "late" ? "late" : "present";

    let saved: AttendanceLog;
    if (existing) {
      existing.status = status;
      existing.check_in_time = existing.check_in_time ?? nowIso;
      existing.recorded_by = session.userId;
      existing.updated_at = nowIso;
      saved = existing;
    } else {
      saved = {
        id: generateDemoId(),
        user_id: input.userId,
        work_date: input.workDate,
        shift_name: input.shiftName,
        status,
        check_in_time: nowIso,
        check_out_time: null,
        late_minutes: 0,
        note: null,
        recorded_by: session.userId,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.attendance_logs.push(saved);
    }

    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, data: saved };
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("attendance_logs")
    .select("*")
    .eq("user_id", input.userId)
    .eq("work_date", input.workDate)
    .eq("shift_name", input.shiftName)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const status: AttendanceStatus =
    existing?.status === "late" ? "late" : "present";

  const { data, error } = await supabase
    .from("attendance_logs")
    .upsert(
      {
        user_id: input.userId,
        work_date: input.workDate,
        shift_name: input.shiftName,
        status,
        check_in_time: existing?.check_in_time ?? nowIso,
        late_minutes: existing?.late_minutes ?? 0,
        note: existing?.note ?? null,
        recorded_by: session.userId,
      },
      { onConflict: "user_id,work_date,shift_name" }
    )
    .select("*")
    .single();

  if (error || !data) {
    return { success: false, error: "Không thể ghi nhận giờ vào ca." };
  }

  revalidatePath("/attendance");
  revalidatePath("/");
  return { success: true, data: data as AttendanceLog };
}

export async function checkOutShift(input: {
  userId: string;
  workDate: string;
  shiftName: string;
}): Promise<ActionResult<AttendanceLog>> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Vui lòng đăng nhập." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoStore();
    const existing = store.attendance_logs.find(
      (l) =>
        l.user_id === input.userId &&
        l.work_date === input.workDate &&
        l.shift_name === input.shiftName
    );
    if (!existing) {
      return {
        success: false,
        error: "Chưa có dữ liệu vào ca để ghi nhận tan ca.",
      };
    }

    const nowIso = new Date().toISOString();
    existing.check_out_time = nowIso;
    existing.recorded_by = session.userId;
    existing.updated_at = nowIso;

    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, data: existing };
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("attendance_logs")
    .select("*")
    .eq("user_id", input.userId)
    .eq("work_date", input.workDate)
    .eq("shift_name", input.shiftName)
    .maybeSingle();

  if (!existing) {
    return {
      success: false,
      error: "Chưa có dữ liệu vào ca để ghi nhận tan ca.",
    };
  }

  const { data, error } = await supabase
    .from("attendance_logs")
    .update({
      check_out_time: new Date().toISOString(),
      recorded_by: session.userId,
    })
    .eq("id", existing.id)
    .select("*")
    .single();

  if (error || !data) {
    return { success: false, error: "Không thể ghi nhận giờ tan ca." };
  }

  revalidatePath("/attendance");
  revalidatePath("/");
  return { success: true, data: data as AttendanceLog };
}
