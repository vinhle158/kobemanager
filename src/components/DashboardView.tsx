"use client";

import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Clock,
  MessageSquare,
  Package,
  Sparkles,
  TrendingUp,
} from "lucide-react";

export interface DashboardLowStockItem {
  id: string;
  name: string;
  current_stock: number;
  min_threshold: number;
  unit: string;
}

export interface DashboardSummaryData {
  todayDate: string;
  todayRevenueTotal: number;
  todayRevenueCount: number;
  todayHoursWorked: number;
  todayShiftsCount: number;
  lowStockItems: DashboardLowStockItem[];
}

interface DashboardViewProps {
  summary: DashboardSummaryData;
}

function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + "đ";
}

function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded} giờ` : `${rounded} giờ`;
}

export function DashboardView({ summary }: DashboardViewProps) {
  return (
    <div className="space-y-5">
      {/* KOBE AI Quick Jump */}
      <section className="overflow-hidden rounded-[22px] bg-gradient-to-br from-[#8E63DF] to-[#DF6FA2] p-5 text-white shadow-lg shadow-[#8E63DF]/20">
        <div className="flex flex-col gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Trợ lý KOBE AI
            </div>
            <h2 className="mt-2.5 text-xl font-bold tracking-tight sm:text-2xl">
              KOBE MANAGER
            </h2>
            <p className="mt-1 text-[14px] leading-snug text-white/90">
              Nhập liệu &amp; tra cứu nhanh chấm công, kho nước, doanh thu bằng
              câu nói tự nhiên.
            </p>
          </div>

          <Link
            href="/chat"
            className="touch-target flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-white/95 px-5 py-3 text-[15px] font-semibold text-[#7A4DD1] shadow-sm transition hover:bg-white active:scale-[0.98]"
          >
            <MessageSquare className="h-5 w-5" />
            Mở KOBE AI ngay
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* 3 Core Summary Cards (Single-Column Mobile Stack) */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[15px] font-semibold text-[#2A2235]">
          Tổng quan hôm nay
        </h2>

        <div className="flex flex-col gap-3">
          {/* 1. Doanh thu hôm nay */}
          <Link
            href="/revenue"
            className="apple-card flex min-h-[84px] items-center justify-between gap-3 p-4 transition active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2BB67D]/15 text-[#1F9363]">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-medium text-[#7A6F8A]">
                  Doanh thu hôm nay
                </span>
                <p className="tabular-nums mt-0.5 text-xl font-bold text-[#2A2235]">
                  {formatVnd(summary.todayRevenueTotal)}
                </p>
                <p className="mt-0.5 text-xs text-[#7A6F8A]">
                  {summary.todayRevenueCount > 0
                    ? `${summary.todayRevenueCount} ca đã chốt`
                    : "Chưa có ca nào được nhập"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#B8ADC9]" />
          </Link>

          {/* 2. Tổng giờ công hôm nay */}
          <Link
            href="/attendance"
            className="apple-card flex min-h-[84px] items-center justify-between gap-3 p-4 transition active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EBFF] text-[#7A4DD1]">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-medium text-[#7A6F8A]">
                  Tổng giờ công hôm nay
                </span>
                <p className="tabular-nums mt-0.5 text-xl font-bold text-[#2A2235]">
                  {formatHours(summary.todayHoursWorked)}
                </p>
                <p className="mt-0.5 text-xs text-[#7A6F8A]">
                  {summary.todayShiftsCount > 0
                    ? `${summary.todayShiftsCount} lượt chấm công`
                    : "Chưa có chấm công hôm nay"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#B8ADC9]" />
          </Link>

          {/* 3. Cảnh báo kho nước sắp hết */}
          <Link
            href="/inventory"
            className="apple-card flex min-h-[84px] items-center justify-between gap-3 p-4 transition active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  summary.lowStockItems.length > 0
                    ? "bg-[#E89B3C]/15 text-[#C47B1E]"
                    : "bg-[#2BB67D]/15 text-[#1F9363]"
                }`}
              >
                <Package className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-medium text-[#7A6F8A]">
                  Cảnh báo kho nước sắp hết
                </span>
                <p className="tabular-nums mt-0.5 text-xl font-bold text-[#2A2235]">
                  {summary.lowStockItems.length} mặt hàng
                </p>
                <p className="mt-0.5 truncate text-xs text-[#7A6F8A]">
                  {summary.lowStockItems.length > 0
                    ? `Sắp hết: ${summary.lowStockItems
                        .slice(0, 2)
                        .map((i) => i.name)
                        .join(", ")}`
                    : "Tồn kho đang ổn định"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#B8ADC9]" />
          </Link>
        </div>
      </section>

      {/* Quick Jump to 3 Modules (Large Thumb-Friendly Actions) */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[15px] font-semibold text-[#2A2235]">
          Truy cập nhanh
        </h2>

        <div className="flex flex-col gap-3">
          <Link
            href="/attendance"
            className="apple-card flex min-h-[68px] items-center justify-between p-4 transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EBFF] text-[#7A4DD1]">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-[#2A2235]">
                  Chấm công
                </p>
                <p className="text-xs text-[#7A6F8A]">
                  Giờ làm &amp; xuất Excel
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#B8ADC9]" />
          </Link>

          <Link
            href="/inventory"
            className="apple-card flex min-h-[68px] items-center justify-between p-4 transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E89B3C]/15 text-[#C47B1E]">
                <Package className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-[#2A2235]">
                  Kho nước
                </p>
                <p className="text-xs text-[#7A6F8A]">
                  Nhập kho &amp; kiểm kê
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#B8ADC9]" />
          </Link>

          <Link
            href="/revenue"
            className="apple-card flex min-h-[68px] items-center justify-between p-4 transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2BB67D]/15 text-[#1F9363]">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[15px] font-semibold text-[#2A2235]">
                  Doanh thu
                </p>
                <p className="text-xs text-[#7A6F8A]">
                  Chốt ca &amp; báo cáo
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#B8ADC9]" />
          </Link>
        </div>
      </section>

      {/* Low Stock Alert List */}
      {summary.lowStockItems.length > 0 && (
        <section className="apple-card border-[#E89B3C]/35 bg-[#E89B3C]/[0.05] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-[#E89B3C]" />
              <h3 className="text-sm font-semibold text-[#2A2235]">
                Mặt hàng sắp hết ({summary.lowStockItems.length})
              </h3>
            </div>
            <Link
              href="/inventory"
              className="touch-target inline-flex items-center text-xs font-semibold text-[#7A4DD1] hover:underline"
            >
              Nhập kho ngay
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.lowStockItems.map((item) => (
              <Link
                key={item.id}
                href="/inventory"
                className="touch-target inline-flex items-center gap-2 rounded-xl border border-[#E89B3C]/35 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#2A2235] active:scale-[0.98]"
              >
                <span>{item.name}</span>
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    item.current_stock <= 0
                      ? "bg-[#E85D75]/15 text-[#C93B54]"
                      : "bg-[#E89B3C]/15 text-[#C47B1E]"
                  }`}
                >
                  Còn {item.current_stock} {item.unit}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
