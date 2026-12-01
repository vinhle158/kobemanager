"use client";

import React, { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import {
  addEmployeeFromSettings,
  addItemFromSettings,
  changeAppPassword,
  deleteEmployeeFromSettings,
  deleteItemFromSettings,
  getSettingsData,
  updateAppName,
} from "@/actions/settings";
import type { InventoryItem, PublicUser } from "@/types/database";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Package,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

const UNIT_PRESETS = ["Lon", "Chai", "Gói", "Ly", "Bao", "Thẻ"];

function formatVND(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + " đ";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type DeleteTarget =
  | { kind: "employee"; id: string; name: string }
  | { kind: "item"; id: string; name: string };

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [employees, setEmployees] = useState<PublicUser[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [appName, setAppName] = useState("KOBE MANAGER");

  // Toast feedback
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3500);
    },
    []
  );

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await getSettingsData();
    if (!res.success || !res.data) {
      setLoadError(res.error ?? "Không thể tải dữ liệu cài đặt.");
      setLoading(false);
      return;
    }
    setEmployees(res.data.employees);
    setItems(res.data.items);
    setAppName(res.data.appName);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // App Name state
  const [savingAppName, setSavingAppName] = useState(false);

  const handleSaveAppName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAppName) return;
    setSavingAppName(true);
    const res = await updateAppName(appName);
    setSavingAppName(false);
    if (!res.success) {
      showToast("error", res.error ?? "Không thể cập nhật tên ứng dụng.");
      return;
    }
    if (res.data?.appName) {
      setAppName(res.data.appName);
    }
    showToast("success", "Đã lưu tên hiển thị ứng dụng.");
  };

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPassword) return;
    if (newPassword !== confirmPassword) {
      showToast("error", "Mật khẩu mới và xác nhận không khớp.");
      return;
    }
    setSavingPassword(true);
    const res = await changeAppPassword(currentPassword, newPassword);
    setSavingPassword(false);
    if (!res.success) {
      showToast("error", res.error ?? "Không thể đổi mật khẩu.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    showToast("success", "Đã đổi mật khẩu đăng nhập thành công.");
  };

  // Add Employee Bottom Sheet
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [newEmpName, setNewEmpName] = useState("");
  const [empError, setEmpError] = useState<string | null>(null);
  const [addingEmp, setAddingEmp] = useState(false);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingEmp) return;
    setEmpError(null);
    setAddingEmp(true);
    const res = await addEmployeeFromSettings(newEmpName);
    setAddingEmp(false);
    if (!res.success || !res.data) {
      setEmpError(res.error ?? "Không thể thêm nhân viên.");
      return;
    }
    setEmployees((prev) =>
      [...prev, res.data!].sort((a, b) => a.name.localeCompare(b.name, "vi"))
    );
    setNewEmpName("");
    setEmpModalOpen(false);
    showToast("success", `Đã thêm nhân viên "${res.data.name}".`);
  };

  // Add Item Bottom Sheet
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemUnit, setItemUnit] = useState("Lon");
  const [itemPackUnit, setItemPackUnit] = useState("Thùng");
  const [itemPackQty, setItemPackQty] = useState("24");
  const [itemStock, setItemStock] = useState("0");
  const [itemMinThreshold, setItemMinThreshold] = useState("10");
  const [itemCostPrice, setItemCostPrice] = useState("");
  const [itemSellPrice, setItemSellPrice] = useState("");
  const [itemError, setItemError] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);

  const resetItemForm = () => {
    setItemName("");
    setItemUnit("Lon");
    setItemPackUnit("Thùng");
    setItemPackQty("24");
    setItemStock("0");
    setItemMinThreshold("10");
    setItemCostPrice("");
    setItemSellPrice("");
    setItemError(null);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingItem) return;
    setItemError(null);
    setAddingItem(true);

    const res = await addItemFromSettings({
      name: itemName,
      unit: itemUnit,
      packUnit: itemPackUnit.trim() || null,
      packQuantity: Number(itemPackQty) || 24,
      currentStock: Number(itemStock) || 0,
      minThreshold: Number(itemMinThreshold) || 10,
      costPrice: Number(itemCostPrice) || 0,
      sellPrice: Number(itemSellPrice) || 0,
    });

    setAddingItem(false);
    if (!res.success || !res.data) {
      setItemError(res.error ?? "Không thể thêm mặt hàng.");
      return;
    }

    setItems((prev) =>
      [...prev, res.data!].sort((a, b) => a.name.localeCompare(b.name, "vi"))
    );
    resetItemForm();
    setItemModalOpen(false);
    showToast("success", `Đã thêm mặt hàng "${res.data.name}".`);
  };

  // Safe Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);

    if (deleteTarget.kind === "employee") {
      const res = await deleteEmployeeFromSettings(deleteTarget.id);
      setDeleting(false);
      if (!res.success) {
        showToast("error", res.error ?? "Không thể xóa nhân viên.");
        setDeleteTarget(null);
        return;
      }
      setEmployees((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      showToast("success", `Đã xóa nhân viên "${deleteTarget.name}".`);
    } else {
      const res = await deleteItemFromSettings(deleteTarget.id);
      setDeleting(false);
      if (!res.success) {
        showToast("error", res.error ?? "Không thể xóa mặt hàng.");
        setDeleteTarget(null);
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      showToast("success", `Đã xóa mặt hàng "${deleteTarget.name}".`);
    }

    setDeleteTarget(null);
  };

  return (
    <AppShell title="Cài đặt" subtitle={appName}>
      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed top-16 right-4 left-4 z-50 mx-auto flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-xl transition-all sm:left-auto ${
            toast.type === "success"
              ? "border-[#2BB67D]/30 bg-white/95 text-[#1F7A54]"
              : "border-[#E85D75]/30 bg-white/95 text-[#B93851]"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2BB67D]" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-[#E85D75]" />
          )}
          <span className="flex-1">{toast.message}</span>
        </div>
      )}

      <div className="mx-auto max-w-3xl space-y-5 pb-6">
        {loadError ? (
          <div className="rounded-2xl border border-[#E85D75]/30 bg-white/80 p-5 text-center backdrop-blur-xl">
            <AlertCircle className="mx-auto mb-2 h-8 w-8 text-[#E85D75]" />
            <p className="text-sm font-medium text-[#2A2235]">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchData()}
              className="mt-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
            >
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-2xl border border-purple-200/60 bg-white/70 backdrop-blur-xl"
              />
            ))}
          </div>
        ) : (
          <>
            {/* Section 1: App Settings */}
            <section className="rounded-2xl border border-purple-200/60 bg-white/80 p-4 shadow-[0_4px_20px_rgba(147,102,232,0.06)] backdrop-blur-xl sm:p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3EBFF] text-[#8E63DF]">
                  <Settings2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#2A2235]">
                    Cài đặt ứng dụng
                  </h2>
                  <p className="text-xs text-[#7A6F8A]">
                    Tên hiển thị và mật khẩu đăng nhập hệ thống
                  </p>
                </div>
              </div>

              {/* App Name Form */}
              <form onSubmit={handleSaveAppName} className="space-y-2.5">
                <label
                  htmlFor="app-name-input"
                  className="block text-xs font-semibold tracking-wide text-[#7A6F8A] uppercase"
                >
                  Tên hiển thị ứng dụng
                </label>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <Sparkles className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8E63DF]" />
                    <input
                      id="app-name-input"
                      type="text"
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      maxLength={40}
                      placeholder="KOBE MANAGER"
                      className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white/90 pr-3.5 pl-10 text-base text-[#2A2235] transition focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingAppName}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {savingAppName ? "Đang lưu..." : "Lưu tên"}
                  </button>
                </div>
              </form>

              <div className="my-5 h-px bg-purple-200/50" />

              {/* Change Password Form */}
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#7A6F8A] uppercase">
                    <KeyRound className="h-3.5 w-3.5 text-[#E06D9E]" />
                    Đổi mật khẩu đăng nhập
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#7A4DD1] hover:bg-[#F3EBFF]"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Ẩn mật khẩu
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Hiện mật khẩu
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Mật khẩu hiện tại"
                    autoComplete="current-password"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white/90 px-3.5 text-base text-[#2A2235] transition focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mật khẩu mới"
                    autoComplete="new-password"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white/90 px-3.5 text-base text-[#2A2235] transition focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    autoComplete="new-password"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white/90 px-3.5 text-base text-[#2A2235] transition focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F3EBFF] px-5 py-2.5 text-sm font-semibold text-[#7A4DD1] transition hover:bg-[#E9DCFF] active:scale-[0.98] disabled:opacity-60 sm:w-auto"
                  >
                    <KeyRound className="h-4 w-4" />
                    {savingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
                  </button>
                </div>
              </form>
            </section>

            {/* Section 2: Employees Management */}
            <section className="rounded-2xl border border-purple-200/60 bg-white/80 p-4 shadow-[0_4px_20px_rgba(147,102,232,0.06)] backdrop-blur-xl sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDEAF2] text-[#E06D9E]">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#2A2235]">
                        Nhân viên
                      </h2>
                      <span className="rounded-full bg-[#F3EBFF] px-2.5 py-0.5 text-xs font-semibold text-[#7A4DD1]">
                        {employees.length}
                      </span>
                    </div>
                    <p className="text-xs text-[#7A6F8A]">
                      Danh sách nhân viên hiển thị ở mục Chấm công
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEmpError(null);
                    setNewEmpName("");
                    setEmpModalOpen(true);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Thêm</span>
                </button>
              </div>

              {employees.length === 0 ? (
                <div className="rounded-xl border border-dashed border-purple-200 bg-white/50 p-6 text-center text-sm text-[#7A6F8A]">
                  Chưa có nhân viên nào đang hoạt động.
                </div>
              ) : (
                <ul className="divide-y divide-purple-100/80">
                  {employees.map((emp) => (
                    <li
                      key={emp.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-xs"
                          style={{
                            backgroundColor: emp.avatar_color || "#8E63DF",
                          }}
                        >
                          {getInitials(emp.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#2A2235]">
                            {emp.name}
                          </p>
                          <p className="text-xs text-[#7A6F8A]">
                            {emp.role === "admin" ? "Quản trị viên" : "Nhân viên"}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: "employee",
                            id: emp.id,
                            name: emp.name,
                          })
                        }
                        aria-label={`Xóa nhân viên ${emp.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#E85D75] transition hover:bg-[#FFF0F3] active:scale-95"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Section 3: Inventory Items Management */}
            <section className="rounded-2xl border border-purple-200/60 bg-white/80 p-4 shadow-[0_4px_20px_rgba(147,102,232,0.06)] backdrop-blur-xl sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3EBFF] text-[#8E63DF]">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#2A2235]">
                        Mặt hàng kho
                      </h2>
                      <span className="rounded-full bg-[#F3EBFF] px-2.5 py-0.5 text-xs font-semibold text-[#7A4DD1]">
                        {items.length}
                      </span>
                    </div>
                    <p className="text-xs text-[#7A6F8A]">
                      Quản lý nước uống &amp; đồ ăn trong Kho nước
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    resetItemForm();
                    setItemModalOpen(true);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm</span>
                </button>
              </div>

              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-purple-200 bg-white/50 p-6 text-center text-sm text-[#7A6F8A]">
                  Chưa có mặt hàng nào trong kho.
                </div>
              ) : (
                <ul className="divide-y divide-purple-100/80">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#2A2235]">
                          {item.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#7A6F8A]">
                          <span>
                            Tồn:{" "}
                            <strong className="font-semibold text-[#2A2235]">
                              {item.current_stock} {item.unit}
                            </strong>
                          </span>
                          {item.pack_unit && item.pack_quantity > 1 && (
                            <span>
                              1 {item.pack_unit} = {item.pack_quantity}{" "}
                              {item.unit}
                            </span>
                          )}
                          {item.sell_price > 0 && (
                            <span className="font-medium text-[#7A4DD1]">
                              Bán {formatVND(item.sell_price)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: "item",
                            id: item.id,
                            name: item.name,
                          })
                        }
                        aria-label={`Xóa mặt hàng ${item.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#E85D75] transition hover:bg-[#FFF0F3] active:scale-95"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      {/* Bottom Sheet Modal: Add Employee */}
      {empModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setEmpModalOpen(false)}
        >
          <div
            className="pb-safe-offset w-full max-w-md rounded-t-3xl border border-purple-200/60 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-purple-200 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#2A2235]">
                Thêm nhân viên mới
              </h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                aria-label="Đóng"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#7A6F8A] hover:bg-[#F3EBFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="space-y-4">
              {empError && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E85D75]/30 bg-[#FFF0F3] px-3.5 py-2.5 text-sm text-[#B93851]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{empError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="new-emp-name"
                  className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                >
                  Tên nhân viên
                </label>
                <input
                  id="new-emp-name"
                  type="text"
                  autoFocus
                  value={newEmpName}
                  onChange={(e) => setNewEmpName(e.target.value)}
                  placeholder="Ví dụ: Nam, Linh, Tuấn..."
                  maxLength={60}
                  className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-purple-200/70 bg-white px-4 py-2.5 text-sm font-semibold text-[#7A6F8A] transition hover:bg-purple-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={addingEmp}
                  className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
                >
                  {addingEmp ? "Đang thêm..." : "Thêm nhân viên"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Sheet Modal: Add Inventory Item */}
      {itemModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setItemModalOpen(false)}
        >
          <div
            className="pb-safe-offset max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-purple-200/60 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-purple-200 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#2A2235]">
                Thêm mặt hàng mới
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                aria-label="Đóng"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#7A6F8A] hover:bg-[#F3EBFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddItem} className="space-y-4">
              {itemError && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E85D75]/30 bg-[#FFF0F3] px-3.5 py-2.5 text-sm text-[#B93851]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{itemError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="new-item-name"
                  className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                >
                  Tên mặt hàng
                </label>
                <input
                  id="new-item-name"
                  type="text"
                  autoFocus
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Ví dụ: Coca Cola Lon 320ml"
                  maxLength={80}
                  className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase">
                  Đơn vị lẻ
                </span>
                <div className="flex flex-wrap gap-2">
                  {UNIT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setItemUnit(preset)}
                      className={`min-h-[44px] rounded-xl px-3.5 text-sm font-semibold transition ${
                        itemUnit === preset
                          ? "bg-[#F3EBFF] text-[#7A4DD1] ring-1 ring-[#8E63DF]/40"
                          : "border border-purple-200/70 bg-white text-[#7A6F8A]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-item-pack-unit"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Đơn vị quy đổi
                  </label>
                  <input
                    id="new-item-pack-unit"
                    type="text"
                    value={itemPackUnit}
                    onChange={(e) => setItemPackUnit(e.target.value)}
                    placeholder="Thùng / Lốc"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-item-pack-qty"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Số lượng / {itemPackUnit || "Thùng"}
                  </label>
                  <input
                    id="new-item-pack-qty"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={itemPackQty}
                    onChange={(e) => setItemPackQty(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-item-stock"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Tồn ban đầu ({itemUnit})
                  </label>
                  <input
                    id="new-item-stock"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={itemStock}
                    onChange={(e) => setItemStock(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-item-min"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Cảnh báo sắp hết
                  </label>
                  <input
                    id="new-item-min"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={itemMinThreshold}
                    onChange={(e) => setItemMinThreshold(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-item-cost"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Giá nhập (đ)
                  </label>
                  <input
                    id="new-item-cost"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={itemCostPrice}
                    onChange={(e) => setItemCostPrice(e.target.value)}
                    placeholder="8500"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-item-sell"
                    className="mb-1.5 block text-xs font-semibold text-[#7A6F8A] uppercase"
                  >
                    Giá bán (đ)
                  </label>
                  <input
                    id="new-item-sell"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={itemSellPrice}
                    onChange={(e) => setItemSellPrice(e.target.value)}
                    placeholder="15000"
                    className="min-h-[44px] w-full rounded-xl border border-purple-200/70 bg-white px-3.5 text-base text-[#2A2235] focus:border-[#8E63DF] focus:ring-3 focus:ring-[#8E63DF]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-purple-200/70 bg-white px-4 py-2.5 text-sm font-semibold text-[#7A6F8A] transition hover:bg-purple-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={addingItem}
                  className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#E06D9E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
                >
                  {addingItem ? "Đang thêm..." : "Thêm mặt hàng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Sheet Modal: Safe Delete Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="pb-safe-offset w-full max-w-md rounded-t-3xl border border-purple-200/60 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-purple-200 sm:hidden" />
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0F3] text-[#E85D75]">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#2A2235]">
                  {deleteTarget.kind === "employee"
                    ? "Xóa nhân viên?"
                    : "Xóa mặt hàng?"}
                </h3>
                <p className="text-xs text-[#7A6F8A]">
                  Thao tác này sẽ ẩn khỏi danh sách đang hoạt động
                </p>
              </div>
            </div>

            <p className="mb-5 rounded-xl bg-[#FDF4F8] px-3.5 py-2.5 text-sm text-[#2A2235]">
              Bạn có chắc chắn muốn xóa{" "}
              <strong className="font-semibold text-[#B93851]">
                {deleteTarget.name}
              </strong>
              ? Lịch sử trước đây vẫn được giữ nguyên.
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="min-h-[44px] flex-1 rounded-xl border border-purple-200/70 bg-white px-4 py-2.5 text-sm font-semibold text-[#7A6F8A] transition hover:bg-purple-50"
              >
                Giữ lại
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="min-h-[44px] flex-1 rounded-xl bg-[#E85D75] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#D64B63] active:scale-[0.98] disabled:opacity-60"
              >
                {deleting ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
