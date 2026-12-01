"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import {
  auditItemStock,
  createInventoryItem,
  getInventoryData,
  stockInItem,
  type InventoryTransactionWithDetails,
} from "@/actions/inventory";
import type { InventoryItem } from "@/types/database";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Search,
  X,
} from "lucide-react";

function formatVND(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + " đ";
}

function formatDateTimeVN(isoStr: string): string {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

const UNIT_PRESETS = ["Lon", "Chai", "Gói", "Ly", "Bao", "Thẻ"];

export default function InventoryPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransactionWithDetails[]>([]);
  const [userRole, setUserRole] = useState<string>("staff");

  const [activeTab, setActiveTab] = useState<"items" | "history">("items");
  const [filterMode, setFilterMode] = useState<"all" | "low" | "ok">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Stock-in modal
  const [stockInTarget, setStockInTarget] = useState<InventoryItem | null>(null);
  const [stockInQty, setStockInQty] = useState<string>("1");
  const [stockInUsePack, setStockInUsePack] = useState<boolean>(true);
  const [stockInNote, setStockInNote] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Audit modal
  const [auditTarget, setAuditTarget] = useState<InventoryItem | null>(null);
  const [auditActual, setAuditActual] = useState<string>("0");
  const [auditNote, setAuditNote] = useState<string>("");

  // Add item modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("Lon");
  const [newPackUnit, setNewPackUnit] = useState("Thùng");
  const [newPackQty, setNewPackQty] = useState("24");
  const [newStock, setNewStock] = useState("0");
  const [newMinThreshold, setNewMinThreshold] = useState("10");
  const [newCostPrice, setNewCostPrice] = useState("");
  const [newSellPrice, setNewSellPrice] = useState("");
  const [newAliases, setNewAliases] = useState("");

  const canMutate = true;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getInventoryData();
    if (!res.ok || !res.data) {
      setError(res.error ?? "Không thể tải dữ liệu kho hàng.");
      setLoading(false);
      return;
    }
    setItems(res.data.items);
    setTransactions(res.data.transactions);
    setUserRole(res.data.userRole);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const stats = useMemo(() => {
    let outCount = 0;
    let lowCount = 0;
    for (const item of items) {
      if (item.current_stock === 0) {
        outCount += 1;
      } else if (item.current_stock <= item.min_threshold) {
        lowCount += 1;
      }
    }
    return {
      total: items.length,
      outCount,
      lowCount,
      alertCount: outCount + lowCount,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (filterMode === "low" && item.current_stock > item.min_threshold) return false;
        if (filterMode === "ok" && item.current_stock <= item.min_threshold) return false;
        if (!q) return true;
        const inName = item.name.toLowerCase().includes(q);
        const inAliases = item.aliases.some((a) => a.toLowerCase().includes(q));
        return inName || inAliases;
      })
      .sort((a, b) => {
        const aAlert = a.current_stock <= a.min_threshold ? 0 : 1;
        const bAlert = b.current_stock <= b.min_threshold ? 0 : 1;
        if (aAlert !== bAlert) return aAlert - bAlert;
        return a.name.localeCompare(b.name, "vi");
      });
  }, [items, filterMode, searchQuery]);

  const openStockIn = (item: InventoryItem) => {
    setStockInTarget(item);
    setModalError(null);
    const hasPack = Boolean(item.pack_unit && item.pack_quantity > 1);
    setStockInUsePack(hasPack);
    setStockInQty("1");
    setStockInNote("");
  };

  const openAudit = (item: InventoryItem) => {
    setAuditTarget(item);
    setModalError(null);
    setAuditActual(String(item.current_stock));
    setAuditNote("");
  };

  const openAddModal = () => {
    setModalError(null);
    setNewName("");
    setNewUnit("Lon");
    setNewPackUnit("Thùng");
    setNewPackQty("24");
    setNewStock("0");
    setNewMinThreshold("10");
    setNewCostPrice("");
    setNewSellPrice("");
    setNewAliases("");
    setAddModalOpen(true);
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInTarget) return;
    setModalError(null);

    const qty = Number(stockInQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError("Số lượng nhập phải lớn hơn 0.");
      return;
    }

    setSubmitting(true);
    const res = await stockInItem({
      itemId: stockInTarget.id,
      quantity: qty,
      usePackUnit: stockInUsePack,
      note: stockInNote,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setModalError(res.error ?? "Không thể nhập kho.");
      return;
    }

    setToast(
      `Đã nhập +${res.data.addedBaseQuantity} ${stockInTarget.unit} ${stockInTarget.name}.`
    );
    setStockInTarget(null);
    await loadData();
  };

  const handleAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditTarget) return;
    setModalError(null);

    const actual = Number(auditActual);
    if (!Number.isFinite(actual) || actual < 0) {
      setModalError("Số lượng tồn thực tế không hợp lệ.");
      return;
    }

    setSubmitting(true);
    const res = await auditItemStock({
      itemId: auditTarget.id,
      actualStock: actual,
      note: auditNote,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setModalError(res.error ?? "Không thể chốt kiểm kê.");
      return;
    }

    const { consumedQuantity } = res.data;
    const msg =
      consumedQuantity > 0
        ? `Đã chốt tồn ${auditTarget.name}: còn ${actual} ${auditTarget.unit} (tiêu thụ ${consumedQuantity} ${auditTarget.unit}).`
        : `Đã chốt tồn ${auditTarget.name}: ${actual} ${auditTarget.unit}.`;

    setToast(msg);
    setAuditTarget(null);
    await loadData();
  };

  const handleAddItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!newName.trim()) {
      setModalError("Vui lòng nhập tên mặt hàng.");
      return;
    }

    setSubmitting(true);
    const res = await createInventoryItem({
      name: newName,
      unit: newUnit,
      pack_unit: newPackUnit.trim() || null,
      pack_quantity: newPackUnit.trim() ? Number(newPackQty) || 1 : 1,
      current_stock: Number(newStock) || 0,
      min_threshold: Number(newMinThreshold) || 5,
      cost_price: Number(newCostPrice) || 0,
      sell_price: Number(newSellPrice) || 0,
      aliasesText: newAliases,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setModalError(res.error ?? "Không thể thêm mặt hàng.");
      return;
    }

    setToast(`Đã thêm mặt hàng mới: ${res.data.name}.`);
    setAddModalOpen(false);
    await loadData();
  };

  const stockInPreviewAdded = useMemo(() => {
    if (!stockInTarget) return 0;
    const qty = Math.max(0, Math.round(Number(stockInQty) || 0));
    const hasPack = Boolean(stockInTarget.pack_unit && stockInTarget.pack_quantity > 1);
    return stockInUsePack && hasPack ? qty * stockInTarget.pack_quantity : qty;
  }, [stockInTarget, stockInQty, stockInUsePack]);

  const auditDiff = useMemo(() => {
    if (!auditTarget) return 0;
    const actual = Math.max(0, Math.round(Number(auditActual) || 0));
    return auditTarget.current_stock - actual;
  }, [auditTarget, auditActual]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl space-y-5 overflow-x-hidden pb-24 md:pb-10">
        {/* Toast */}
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
              Kho nước & Đồ ăn
            </h1>
            <p className="mt-0.5 text-sm text-[#7A6F8A]">
              Nhập hàng quy đổi thùng/lon & kiểm tồn cuối ngày
            </p>
          </div>

          {canMutate && !error && (
            <button
              type="button"
              onClick={openAddModal}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#8E63DF]/20 transition active:scale-[0.98] hover:opacity-95 sm:w-auto"
            >
              <PackagePlus className="h-5 w-5 shrink-0" />
              <span>Thêm mặt hàng</span>
            </button>
          )}
        </div>

        {/* Loading */}
        {loading && (
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="apple-card h-28 animate-pulse bg-white/80 p-5" />
            ))}
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="apple-card flex flex-col items-center justify-center p-10 text-center">
            <AlertCircle className="mb-2 h-10 w-10 text-[#E85D75]" />
            <p className="text-base font-semibold text-[#2A2235]">{error}</p>
          </div>
        )}

        {/* Main Content */}
        {!loading && !error && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="apple-card min-w-0 p-3 sm:p-4">
                <p className="truncate text-[11px] font-medium text-[#7A6F8A] sm:text-xs">Tổng hàng</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[#2A2235] sm:text-2xl">
                  {stats.total}
                </p>
              </div>
              <div className="apple-card min-w-0 p-3 sm:p-4">
                <p className="truncate text-[11px] font-medium text-[#C47B1E] sm:text-xs">Sắp hết</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[#E89B3C] sm:text-2xl">
                  {stats.lowCount}
                </p>
              </div>
              <div className="apple-card min-w-0 p-3 sm:p-4">
                <p className="truncate text-[11px] font-medium text-[#C93B54] sm:text-xs">Đã hết</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[#E85D75] sm:text-2xl">
                  {stats.outCount}
                </p>
              </div>
            </div>

            {/* Low-stock Alert Banner */}
            {stats.alertCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("items");
                  setFilterMode("low");
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border border-[#E89B3C]/35 bg-[#E89B3C]/12 px-4 py-3 text-left transition active:scale-[0.99] hover:bg-[#E89B3C]/18"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-[#E89B3C]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#2A2235]">
                      {stats.alertCount} mặt hàng sắp hết
                    </p>
                    <p className="truncate text-xs text-[#7A6F8A]">
                      Chạm để lọc danh sách cần nhập
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[#C47B1E]">Xem</span>
              </button>
            )}

            {/* Tab Switcher */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-200/40 bg-white/55 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setActiveTab("items")}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
                  activeTab === "items"
                    ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                    : "text-[#7A6F8A] hover:text-[#2A2235]"
                }`}
              >
                <Package className="h-4 w-4 shrink-0" />
                <span className="truncate">Kho ({items.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
                  activeTab === "history"
                    ? "bg-[#F3EBFF] text-[#7A4DD1] shadow-xs"
                    : "text-[#7A6F8A] hover:text-[#2A2235]"
                }`}
              >
                <History className="h-4 w-4 shrink-0" />
                <span className="truncate">Lịch sử ({transactions.length})</span>
              </button>
            </div>

            {activeTab === "items" && (
              <>
                {/* Search & Horizontally Scrollable Filter Pills */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6F8A]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm Pepsi, Mì, Bò húc..."
                      className="apple-input min-h-[44px] w-full pl-10 pr-4 text-base text-[#2A2235]"
                    />
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {[
                      { key: "all", label: `Tất cả (${items.length})` },
                      { key: "low", label: `Sắp hết (${stats.alertCount})` },
                      { key: "ok", label: "Đủ hàng" },
                    ].map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setFilterMode(chip.key as "all" | "low" | "ok")}
                        className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition active:scale-[0.98] ${
                          filterMode === chip.key
                            ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/20"
                            : "border border-purple-200/60 bg-white/80 text-[#2A2235] hover:bg-[#F3EBFF]/60"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mobile Card List */}
                {filteredItems.length === 0 ? (
                  <div className="apple-card flex flex-col items-center justify-center p-10 text-center">
                    <Package className="mb-2 h-10 w-10 text-[#7A6F8A]/60" />
                    <p className="text-base font-semibold text-[#2A2235]">
                      Không tìm thấy mặt hàng phù hợp
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
                    {filteredItems.map((item) => {
                      const isOut = item.current_stock === 0;
                      const isLow =
                        item.current_stock > 0 && item.current_stock <= item.min_threshold;
                      const hasPack = Boolean(item.pack_unit && item.pack_quantity > 1);
                      const fullPacks = hasPack
                        ? Math.floor(item.current_stock / item.pack_quantity)
                        : 0;
                      const remainderUnits = hasPack
                        ? item.current_stock % item.pack_quantity
                        : 0;

                      return (
                        <div
                          key={item.id}
                          className={`apple-card flex flex-col justify-between p-4 ${
                            isOut
                              ? "border-[#E85D75]/45 bg-[#E85D75]/[0.03]"
                              : isLow
                                ? "border-[#E89B3C]/45 bg-[#E89B3C]/[0.03]"
                                : ""
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3 className="text-base font-bold text-[#2A2235] break-words">
                                    {item.name}
                                  </h3>
                                  {isOut ? (
                                    <span className="rounded-full bg-[#E85D75]/15 px-2 py-0.5 text-[11px] font-semibold text-[#C93B54]">
                                      Hết hàng
                                    </span>
                                  ) : isLow ? (
                                    <span className="rounded-full bg-[#E89B3C]/15 px-2 py-0.5 text-[11px] font-semibold text-[#C47B1E]">
                                      Sắp hết
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-[#2BB67D]/15 px-2 py-0.5 text-[11px] font-semibold text-[#1F9363]">
                                      Đủ hàng
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-[#7A6F8A]">
                                  Giá bán:{" "}
                                  <strong className="tabular-nums text-[#2A2235]">
                                    {formatVND(item.sell_price)}
                                  </strong>{" "}
                                  · Cảnh báo: ≤ {item.min_threshold} {item.unit}
                                </p>
                              </div>

                              <div className="shrink-0 text-right">
                                <p
                                  className={`tabular-nums text-2xl font-bold leading-none ${
                                    isOut
                                      ? "text-[#E85D75]"
                                      : isLow
                                        ? "text-[#E89B3C]"
                                        : "text-[#2A2235]"
                                  }`}
                                >
                                  {item.current_stock}
                                </p>
                                <p className="mt-1 text-xs font-medium text-[#7A6F8A]">{item.unit}</p>
                              </div>
                            </div>

                            {hasPack && (
                              <div className="mt-2.5 rounded-xl bg-[#F7F1FC] px-3 py-2 text-xs text-[#7A6F8A]">
                                1 {item.pack_unit} = {item.pack_quantity} {item.unit}
                                {item.current_stock > 0 && (
                                  <span>
                                    {" "}
                                    · Hiện có{" "}
                                    <strong className="text-[#2A2235]">
                                      {fullPacks} {item.pack_unit}
                                      {remainderUnits > 0 ? ` + ${remainderUnits} ${item.unit}` : ""}
                                    </strong>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {canMutate && (
                            <div className="mt-3.5 grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => openStockIn(item)}
                                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] px-3 text-sm font-semibold text-white shadow-xs transition active:scale-[0.98] hover:opacity-95"
                              >
                                <Plus className="h-4 w-4 shrink-0" />
                                <span>+ Nhập</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openAudit(item)}
                                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-3 text-sm font-semibold text-[#2A2235] transition active:scale-[0.98] hover:bg-[#F3EBFF]"
                              >
                                <ClipboardCheck className="h-4 w-4 shrink-0" />
                                <span>Kiểm tồn</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* History Tab */}
            {activeTab === "history" && (
              <div className="apple-card divide-y divide-purple-200/40 overflow-hidden">
                {transactions.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#7A6F8A]">
                    Chưa có lịch sử nhập xuất kho.
                  </div>
                ) : (
                  transactions.map((tx) => {
                    const isPositive = tx.quantity_change > 0;
                    const typeLabel =
                      tx.type === "in"
                        ? "Nhập kho"
                        : tx.type === "audit"
                          ? "Kiểm kê"
                          : "Xuất kho";
                    return (
                      <div
                        key={tx.id}
                        className="flex items-start justify-between gap-3 p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#2A2235]">
                              {tx.item_name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                tx.type === "in"
                                  ? "bg-[#2BB67D]/15 text-[#1F9363]"
                                  : tx.type === "audit"
                                    ? "bg-[#F3EBFF] text-[#7A4DD1]"
                                    : "bg-[#E89B3C]/15 text-[#C47B1E]"
                              }`}
                            >
                              {typeLabel}
                            </span>
                          </div>
                          {tx.note && (
                            <p className="mt-1 text-xs text-[#7A6F8A]">{tx.note}</p>
                          )}
                          <p className="mt-1 text-[11px] text-[#7A6F8A]">
                            {tx.recorded_by_name} · {formatDateTimeVN(tx.created_at)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p
                            className={`tabular-nums text-sm font-bold ${
                              isPositive
                                ? "text-[#2BB67D]"
                                : tx.quantity_change < 0
                                  ? "text-[#E85D75]"
                                  : "text-[#7A6F8A]"
                            }`}
                          >
                            {isPositive ? `+${tx.quantity_change}` : tx.quantity_change}{" "}
                            {tx.item_unit}
                          </p>
                          <p className="tabular-nums text-xs text-[#7A6F8A]">
                            Tồn sau: {tx.stock_after}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}

        {/* Stock-in Bottom Sheet Modal */}
        {stockInTarget && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
              <div className="flex items-center justify-between border-b border-purple-200/50 pb-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-[#2A2235]">
                    Nhập kho: {stockInTarget.name}
                  </h2>
                  <p className="text-xs text-[#7A6F8A]">
                    Tồn hiện tại: {stockInTarget.current_stock} {stockInTarget.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStockInTarget(null)}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-[#F7F1FC] text-[#2A2235]"
                  aria-label="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleStockInSubmit} className="mt-4 space-y-4">
                {modalError && (
                  <div className="rounded-xl bg-[#E85D75]/12 p-3 text-sm font-medium text-[#C93B54]">
                    {modalError}
                  </div>
                )}

                {stockInTarget.pack_unit && stockInTarget.pack_quantity > 1 && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                      Đơn vị nhập
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setStockInUsePack(true)}
                        className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition ${
                          stockInUsePack
                            ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm"
                            : "border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235]"
                        }`}
                      >
                        Theo {stockInTarget.pack_unit} (×{stockInTarget.pack_quantity})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockInUsePack(false)}
                        className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition ${
                          !stockInUsePack
                            ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm"
                            : "border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235]"
                        }`}
                      >
                        Theo {stockInTarget.unit} lẻ
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Số lượng nhập (
                    {stockInUsePack &&
                    stockInTarget.pack_unit &&
                    stockInTarget.pack_quantity > 1
                      ? stockInTarget.pack_unit
                      : stockInTarget.unit}
                    )
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={stockInQty}
                    onChange={(e) => setStockInQty(e.target.value)}
                    className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-bold text-[#2A2235]"
                  />
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {[1, 2, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setStockInQty(String(n))}
                        className="min-h-[44px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] px-1 text-xs font-semibold text-[#2A2235] active:scale-95 hover:bg-[#F3EBFF]"
                      >
                        +{n}{" "}
                        {stockInUsePack &&
                        stockInTarget.pack_unit &&
                        stockInTarget.pack_quantity > 1
                          ? stockInTarget.pack_unit
                          : stockInTarget.unit}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#2BB67D]/12 p-3.5 text-sm">
                  <p className="text-[#1F9363]">
                    Quy đổi cộng thêm:{" "}
                    <strong className="tabular-nums">
                      +{stockInPreviewAdded} {stockInTarget.unit}
                    </strong>
                  </p>
                  <p className="mt-0.5 text-xs text-[#1F9363]">
                    Tồn sau khi nhập:{" "}
                    <strong className="tabular-nums">
                      {stockInTarget.current_stock + stockInPreviewAdded} {stockInTarget.unit}
                    </strong>
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                    Ghi chú (tùy chọn)
                  </label>
                  <input
                    type="text"
                    placeholder="Vd: Nhà phân phối giao sáng nay..."
                    value={stockInNote}
                    onChange={(e) => setStockInNote(e.target.value)}
                    className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setStockInTarget(null)}
                    className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-sm font-semibold text-[#2A2235]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting ? "Đang lưu..." : "Xác nhận nhập"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Audit Bottom Sheet Modal */}
        {auditTarget && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
              <div className="flex items-center justify-between border-b border-purple-200/50 pb-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-[#2A2235]">
                    Kiểm tồn: {auditTarget.name}
                  </h2>
                  <p className="text-xs text-[#7A6F8A]">
                    Tồn trên hệ thống: {auditTarget.current_stock} {auditTarget.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAuditTarget(null)}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-[#F7F1FC] text-[#2A2235]"
                  aria-label="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleAuditSubmit} className="mt-4 space-y-4">
                {modalError && (
                  <div className="rounded-xl bg-[#E85D75]/12 p-3 text-sm font-medium text-[#C93B54]">
                    {modalError}
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Số lượng thực tế đếm được ({auditTarget.unit})
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setAuditActual((v) => String(Math.max(0, (Number(v) || 0) - 1)))
                      }
                      className="flex min-h-[44px] w-12 shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95"
                      aria-label="Giảm 1"
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={auditActual}
                      onChange={(e) => setAuditActual(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums flex-1 px-3 text-center text-base font-bold text-[#2A2235]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAuditActual((v) => String((Number(v) || 0) + 1))
                      }
                      className="flex min-h-[44px] w-12 shrink-0 items-center justify-center rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235] active:scale-95"
                      aria-label="Tăng 1"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F7F1FC] p-3.5 text-sm">
                  {auditDiff > 0 ? (
                    <p className="font-semibold text-[#7A4DD1]">
                      Đã bán / Tiêu thụ trong ca:{" "}
                      <span className="tabular-nums">
                        {auditDiff} {auditTarget.unit}
                      </span>
                    </p>
                  ) : auditDiff < 0 ? (
                    <p className="font-semibold text-[#C47B1E]">
                      Chênh lệch dư:{" "}
                      <span className="tabular-nums">
                        +{Math.abs(auditDiff)} {auditTarget.unit}
                      </span>
                    </p>
                  ) : (
                    <p className="font-semibold text-[#1F9363]">Khớp số lượng hệ thống</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                    Ghi chú kiểm tồn (tùy chọn)
                  </label>
                  <input
                    type="text"
                    placeholder="Vd: Chốt tủ lạnh cuối ngày..."
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAuditTarget(null)}
                    className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-sm font-semibold text-[#2A2235]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting ? "Đang lưu..." : "Chốt tồn kho"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Add New Item Bottom Sheet Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A2235]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-purple-200/50 bg-white/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-2xl sm:p-6">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-purple-200/80 sm:hidden" />
              <div className="flex items-center justify-between border-b border-purple-200/50 pb-3">
                <h2 className="text-lg font-bold text-[#2A2235]">Thêm mặt hàng mới</h2>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#F7F1FC] text-[#2A2235]"
                  aria-label="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleAddItemSubmit} className="mt-4 space-y-4">
                {modalError && (
                  <div className="rounded-xl bg-[#E85D75]/12 p-3 text-sm font-medium text-[#C93B54]">
                    {modalError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                    Tên mặt hàng *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Vd: Sting Dâu, Nước suối Aquafina..."
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="apple-input min-h-[44px] w-full px-3 text-base font-medium text-[#2A2235]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#7A6F8A]">
                    Đơn vị tính cơ sở *
                  </label>
                  <div className="mb-2 flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {UNIT_PRESETS.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setNewUnit(u)}
                        className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold ${
                          newUnit === u
                            ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm"
                            : "border border-purple-200/60 bg-[#F7F1FC] text-[#2A2235]"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="Hoặc tự nhập đơn vị..."
                    className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F7F1FC] p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                      Quy cách lớn
                    </label>
                    <input
                      type="text"
                      placeholder="Vd: Thùng, Lốc"
                      value={newPackUnit}
                      onChange={(e) => setNewPackUnit(e.target.value)}
                      className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2A2235]">
                      1 {newPackUnit || "Thùng"} = ? {newUnit || "đv"}
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={newPackQty}
                      onChange={(e) => setNewPackQty(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                      Tồn ban đầu ({newUnit})
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                      Cảnh báo khi ≤
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={newMinThreshold}
                      onChange={(e) => setNewMinThreshold(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base font-semibold text-[#2A2235]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                      Giá nhập (VNĐ)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      value={newCostPrice}
                      onChange={(e) => setNewCostPrice(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base text-[#2A2235]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                      Giá bán (VNĐ)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      value={newSellPrice}
                      onChange={(e) => setNewSellPrice(e.target.value)}
                      className="apple-input min-h-[44px] tabular-nums w-full px-3 text-base text-[#2A2235]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#7A6F8A]">
                    Tên gọi tắt (hỗ trợ AI)
                  </label>
                  <input
                    type="text"
                    placeholder="Vd: sting, sting dâu, bò húc"
                    value={newAliases}
                    onChange={(e) => setNewAliases(e.target.value)}
                    className="apple-input min-h-[44px] w-full px-3 text-base text-[#2A2235]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(false)}
                    className="min-h-[48px] rounded-xl border border-purple-200/60 bg-[#F7F1FC] text-sm font-semibold text-[#2A2235]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting ? "Đang lưu..." : "Lưu mặt hàng"}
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
