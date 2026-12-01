"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  X,
  Pencil,
  RotateCcw,
  PackagePlus,
  ClipboardCheck,
  Wallet,
  UserCheck,
  Sparkles,
  Loader2,
} from "lucide-react";
import type { AiIntentType, ParsedAiAction } from "@/lib/gemini";
import type { AttendanceStatus } from "@/types/database";

export type CardStatus =
  | "pending"
  | "saving"
  | "confirmed"
  | "cancelled"
  | "undone";

interface ConfirmationCardProps {
  logId: string;
  initialActions: ParsedAiAction[];
  status: CardStatus;
  confirmedAt?: string;
  resultMessages?: string[];
  errorMessage?: string;
  onConfirm: (logId: string, editedActions: ParsedAiAction[]) => Promise<void>;
  onCancel: (logId: string) => Promise<void>;
  onUndo: (logId: string) => Promise<void>;
}

const INTENT_META: Record<
  AiIntentType,
  {
    label: string;
    bgClass: string;
    textClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  inventory_in: {
    label: "Nhập kho",
    bgClass: "bg-[#F3EBFF]",
    textClass: "text-[#7A4DD1]",
    icon: PackagePlus,
  },
  inventory_audit: {
    label: "Kiểm kê kho",
    bgClass: "bg-[#E89B3C]/15",
    textClass: "text-[#C47B1E]",
    icon: ClipboardCheck,
  },
  revenue_create: {
    label: "Doanh thu",
    bgClass: "bg-[#2BB67D]/15",
    textClass: "text-[#1F9363]",
    icon: Wallet,
  },
  attendance_log: {
    label: "Chấm công",
    bgClass: "bg-[#F3EBFF]",
    textClass: "text-[#7A4DD1]",
    icon: UserCheck,
  },
  query_report: {
    label: "Tra cứu",
    bgClass: "bg-[#7A6F8A]/12",
    textClass: "text-[#2A2235]",
    icon: Sparkles,
  },
};

function formatVnd(n: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(n || 0))}đ`;
}

export function ConfirmationCard({
  logId,
  initialActions,
  status,
  confirmedAt,
  resultMessages,
  errorMessage,
  onConfirm,
  onCancel,
  onUndo,
}: ConfirmationCardProps) {
  const [actions, setActions] = useState<ParsedAiAction[]>(initialActions);
  const [isEditing, setIsEditing] = useState(false);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState<number>(0);
  const [isUndoing, setIsUndoing] = useState(false);

  useEffect(() => {
    setActions(initialActions);
  }, [initialActions]);

  useEffect(() => {
    if (status !== "confirmed" || !confirmedAt) {
      setUndoSecondsLeft(0);
      return;
    }

    const computeLeft = () => {
      const elapsed = Math.floor(
        (Date.now() - new Date(confirmedAt).getTime()) / 1000
      );
      return Math.max(0, 30 - elapsed);
    };

    setUndoSecondsLeft(computeLeft());
    const timer = setInterval(() => {
      const left = computeLeft();
      setUndoSecondsLeft(left);
      if (left <= 0) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [status, confirmedAt]);

  const updateAction = (index: number, updater: (a: ParsedAiAction) => ParsedAiAction) => {
    setActions((prev) => prev.map((item, idx) => (idx === index ? updater(item) : item)));
  };

  const handleUndoClick = async () => {
    setIsUndoing(true);
    try {
      await onUndo(logId);
    } finally {
      setIsUndoing(false);
    }
  };

  const primaryMeta =
    INTENT_META[actions[0]?.intent ?? "query_report"] ?? INTENT_META.query_report;
  const PrimaryIcon = primaryMeta.icon;

  return (
    <div className="apple-card w-full max-w-md overflow-hidden p-4 transition-all">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${primaryMeta.bgClass} ${primaryMeta.textClass}`}
          >
            <PrimaryIcon className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[#2A2235]">
              {actions.length > 1
                ? `Xác nhận ${actions.length} thao tác`
                : `Xác nhận: ${primaryMeta.label}`}
            </p>
            <p className="text-[11px] text-[#7A6F8A]">
              Kiểm tra lại trước khi lưu vào hệ thống
            </p>
          </div>
        </div>

        {status === "pending" && (
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`touch-target inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors ${
              isEditing
                ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white"
                : "bg-[#F3EBFF]/80 text-[#7A4DD1] hover:bg-[#F3EBFF]"
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing ? "Xong" : "Sửa nhanh"}
          </button>
        )}
      </div>

      {/* Action Items */}
      <div className="space-y-2.5">
        {actions.map((action, idx) => {
          const meta = INTENT_META[action.intent];
          return (
            <div
              key={`${action.intent}-${idx}`}
              className="rounded-2xl border border-purple-200/50 bg-[#F7F1FC]/70 p-3"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold ${meta.bgClass} ${meta.textClass}`}
                >
                  {meta.label}
                </span>
              </div>

              {/* 1. Inventory In */}
              {action.intent === "inventory_in" && action.inventory_in && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[#2A2235]">
                      {action.inventory_in.item_name}
                    </span>
                    <span className="tabular-nums text-[15px] font-bold text-[#7A4DD1]">
                      +{action.inventory_in.total_base_units}{" "}
                      {action.inventory_in.base_unit}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#7A6F8A]">
                    Nhập {action.inventory_in.quantity}{" "}
                    {action.inventory_in.unit_used}
                    {action.inventory_in.is_pack
                      ? ` (1 ${action.inventory_in.unit_used} = ${action.inventory_in.pack_quantity} ${action.inventory_in.base_unit})`
                      : ""}
                  </p>
                  {isEditing && status === "pending" && (
                    <div className="mt-2 flex items-center gap-2">
                      <label className="text-[12px] font-medium text-[#7A6F8A]">
                        Số lượng ({action.inventory_in.unit_used}):
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={action.inventory_in.quantity}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value) || 1);
                          updateAction(idx, (prev) => {
                            const inv = prev.inventory_in!;
                            const total = inv.is_pack
                              ? qty * inv.pack_quantity
                              : qty;
                            return {
                              ...prev,
                              inventory_in: {
                                ...inv,
                                quantity: qty,
                                total_base_units: total,
                              },
                            };
                          });
                        }}
                        className="apple-input touch-target w-24 px-3 py-1.5 text-right tabular-nums text-base font-semibold"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 2. Inventory Audit */}
              {action.intent === "inventory_audit" && action.inventory_audit && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[#2A2235]">
                      {action.inventory_audit.item_name}
                    </span>
                    <span className="tabular-nums text-[15px] font-bold text-[#C47B1E]">
                      Tồn thực tế: {action.inventory_audit.actual_stock}{" "}
                      {action.inventory_audit.base_unit}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#7A6F8A]">
                    Tồn hệ thống: {action.inventory_audit.current_stock}{" "}
                    {action.inventory_audit.base_unit} · Chênh lệch:{" "}
                    {action.inventory_audit.actual_stock -
                      action.inventory_audit.current_stock}
                  </p>
                  {isEditing && status === "pending" && (
                    <div className="mt-2 flex items-center gap-2">
                      <label className="text-[12px] font-medium text-[#7A6F8A]">
                        Tồn thực tế:
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={action.inventory_audit.actual_stock}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          updateAction(idx, (prev) => ({
                            ...prev,
                            inventory_audit: {
                              ...prev.inventory_audit!,
                              actual_stock: val,
                            },
                          }));
                        }}
                        className="apple-input touch-target w-28 px-3 py-1.5 text-right tabular-nums text-base font-semibold"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 3. Revenue Create */}
              {action.intent === "revenue_create" && action.revenue_create && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-[#2A2235]">
                      {action.revenue_create.shift_name} ·{" "}
                      {action.revenue_create.report_date}
                    </span>
                    <span className="tabular-nums text-[16px] font-bold text-[#1F9363]">
                      {formatVnd(
                        action.revenue_create.pc_revenue +
                          action.revenue_create.service_revenue +
                          action.revenue_create.other_revenue
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[13px]">
                    <div className="rounded-xl bg-white/85 px-2.5 py-1.5">
                      <span className="block text-[11px] text-[#7A6F8A]">
                        Tiền giờ máy
                      </span>
                      <span className="tabular-nums font-semibold text-[#2A2235]">
                        {formatVnd(action.revenue_create.pc_revenue)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/85 px-2.5 py-1.5">
                      <span className="block text-[11px] text-[#7A6F8A]">
                        Dịch vụ / Ăn uống
                      </span>
                      <span className="tabular-nums font-semibold text-[#2A2235]">
                        {formatVnd(action.revenue_create.service_revenue)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/85 px-2.5 py-1.5">
                      <span className="block text-[11px] text-[#7A6F8A]">
                        Chuyển khoản
                      </span>
                      <span className="tabular-nums font-semibold text-[#2A2235]">
                        {formatVnd(action.revenue_create.transfer_amount)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/85 px-2.5 py-1.5">
                      <span className="block text-[11px] text-[#7A6F8A]">
                        Chi phí {action.revenue_create.expense_note ? `(${action.revenue_create.expense_note})` : ""}
                      </span>
                      <span className="tabular-nums font-semibold text-[#E85D75]">
                        {formatVnd(action.revenue_create.expense_amount)}
                      </span>
                    </div>
                  </div>

                  {isEditing && status === "pending" && (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(
                        [
                          ["pc_revenue", "Tiền giờ máy"],
                          ["service_revenue", "Tiền dịch vụ"],
                          ["cash_amount", "Tiền mặt"],
                          ["transfer_amount", "Chuyển khoản"],
                          ["expense_amount", "Chi phí"],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field}>
                          <label className="mb-0.5 block text-[11px] text-[#7A6F8A]">
                            {label}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={action.revenue_create?.[field] ?? 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              updateAction(idx, (prev) => ({
                                ...prev,
                                revenue_create: {
                                  ...prev.revenue_create!,
                                  [field]: val,
                                },
                              }));
                            }}
                            className="apple-input touch-target w-full px-2.5 py-1.5 tabular-nums text-base font-semibold"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. Attendance Log */}
              {action.intent === "attendance_log" && action.attendance_log && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[#2A2235]">
                      {action.attendance_log.user_name}
                    </span>
                    <span className="text-[13px] font-semibold text-[#7A4DD1]">
                      {action.attendance_log.check_in_hm &&
                      action.attendance_log.check_out_hm
                        ? `${action.attendance_log.check_in_hm} - ${action.attendance_log.check_out_hm}${
                            action.attendance_log.hours_worked
                              ? ` (${action.attendance_log.hours_worked} giờ)`
                              : ""
                          }`
                        : action.attendance_log.status === "present"
                        ? "Đúng giờ"
                        : action.attendance_log.status === "late"
                        ? `Đi muộn ${action.attendance_log.late_minutes} phút`
                        : action.attendance_log.status === "excused_leave"
                        ? "Nghỉ có phép"
                        : "Nghỉ không phép"}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#7A6F8A]">
                    {action.attendance_log.shift_name} ·{" "}
                    {action.attendance_log.work_date}
                  </p>
                  {isEditing && status === "pending" && (
                    <div className="mt-2 flex items-center gap-2">
                      <select
                        value={action.attendance_log.status}
                        onChange={(e) =>
                          updateAction(idx, (prev) => ({
                            ...prev,
                            attendance_log: {
                              ...prev.attendance_log!,
                              status: e.target.value as AttendanceStatus,
                            },
                          }))
                        }
                        className="apple-input touch-target flex-1 px-2.5 py-1.5 text-base"
                      >
                        <option value="present">Đúng giờ</option>
                        <option value="late">Đi muộn</option>
                        <option value="excused_leave">Nghỉ có phép</option>
                        <option value="unexcused_leave">Nghỉ không phép</option>
                      </select>
                      {action.attendance_log.status === "late" && (
                        <input
                          type="number"
                          min={0}
                          value={action.attendance_log.late_minutes}
                          onChange={(e) =>
                            updateAction(idx, (prev) => ({
                              ...prev,
                              attendance_log: {
                                ...prev.attendance_log!,
                                late_minutes: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="apple-input touch-target w-20 px-2.5 py-1.5 text-right tabular-nums text-base"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="mt-3 rounded-xl bg-[#E85D75]/12 px-3 py-2 text-[13px] font-medium text-[#C93B54]">
          {errorMessage}
        </div>
      )}

      {/* Footer Actions (full-width thumb-friendly) */}
      {status === "pending" && (
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onConfirm(logId, actions)}
            className="touch-target flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-4 py-3 text-base font-semibold text-white shadow-md shadow-[#8E63DF]/20 transition-transform active:scale-[0.98]"
          >
            <Check className="h-5 w-5" />
            Xác nhận lưu
          </button>
          <button
            type="button"
            onClick={() => onCancel(logId)}
            className="touch-target flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-purple-200/60 bg-white/80 px-4 py-2.5 text-[15px] font-medium text-[#2A2235] transition-colors hover:bg-[#F3EBFF]/60 active:scale-[0.98]"
          >
            <X className="h-4 w-4" />
            Hủy
          </button>
        </div>
      )}

      {status === "saving" && (
        <div className="mt-3.5 flex items-center justify-center gap-2 rounded-xl bg-[#F3EBFF]/70 py-2.5 text-[14px] font-medium text-[#7A6F8A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#8E63DF]" />
          Đang lưu dữ liệu...
        </div>
      )}

      {status === "confirmed" && (
        <div className="mt-3.5 space-y-2">
          <div className="rounded-xl bg-[#2BB67D]/15 px-3 py-2 text-[13px] font-medium text-[#1F9363]">
            <p className="flex items-center gap-1.5 font-semibold">
              <Check className="h-4 w-4" />
              Đã lưu thành công
            </p>
            {resultMessages && resultMessages.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px]">
                {resultMessages.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            )}
          </div>

          {undoSecondsLeft > 0 && (
            <button
              type="button"
              disabled={isUndoing}
              onClick={handleUndoClick}
              className="touch-target flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E89B3C]/40 bg-[#E89B3C]/12 px-4 py-2 text-[14px] font-semibold text-[#C47B1E] transition-colors hover:bg-[#E89B3C]/20 disabled:opacity-50"
            >
              {isUndoing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Hoàn tác ({undoSecondsLeft}s)
            </button>
          )}
        </div>
      )}

      {status === "cancelled" && (
        <div className="mt-3 rounded-xl bg-[#F3EBFF]/60 px-3 py-2 text-center text-[13px] font-medium text-[#7A6F8A]">
          Đã hủy thao tác
        </div>
      )}

      {status === "undone" && (
        <div className="mt-3 rounded-xl bg-[#E89B3C]/12 px-3 py-2 text-center text-[13px] font-medium text-[#C47B1E]">
          Đã hoàn tác dữ liệu vừa lưu
        </div>
      )}
    </div>
  );
}
