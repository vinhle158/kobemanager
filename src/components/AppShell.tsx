"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clock,
  Home,
  LogOut,
  MessageSquare,
  Package,
  Settings,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { logout } from "@/actions/auth";

export interface AppShellUser {
  userId?: string;
  id?: string;
  name: string;
  role?: string;
  avatarColor?: string;
  avatar_color?: string;
}

interface AppShellProps {
  user?: AppShellUser | null;
  title?: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", shortLabel: "Tổng quan", icon: Home },
  { href: "/chat", label: "Trợ lý AI", shortLabel: "Trợ lý AI", icon: MessageSquare },
  { href: "/attendance", label: "Chấm công", shortLabel: "Chấm công", icon: Clock },
  { href: "/inventory", label: "Kho nước", shortLabel: "Kho nước", icon: Package },
  { href: "/revenue", label: "Doanh thu", shortLabel: "Doanh thu", icon: TrendingUp },
] as const;

export function AppShell({
  user,
  title,
  subtitle,
  headerAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [isLoggingOut, startLogout] = useTransition();
  const isChatPage = pathname === "/chat" || pathname.startsWith("/chat/");

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = () => {
    startLogout(async () => {
      await logout();
    });
  };

  return (
    <div
      className={
        isChatPage
          ? "flex h-[100dvh] flex-col overflow-hidden bg-gradient-to-br from-[#FDF4F8] via-[#F5EFFB] to-[#F1ECFA] text-[#2A2235]"
          : "min-h-[100dvh] bg-gradient-to-br from-[#FDF4F8] via-[#F5EFFB] to-[#F1ECFA] text-[#2A2235]"
      }
    >
      {/* Minimal Desktop Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-60 md:flex-col md:border-r md:border-purple-200/50 md:bg-white/80 md:backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 border-b border-purple-200/50 px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/25">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-[#2A2235]">
              KOBE MANAGER
            </p>
            <p className="text-[11px] text-[#7A6F8A]">Quản trị phòng net</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`touch-target flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/25"
                    : "text-[#2A2235] hover:bg-[#F3EBFF]/70"
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    active ? "text-white" : "text-[#7A6F8A]"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {user && (
          <div className="border-t border-purple-200/50 p-3">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={handleLogout}
              className="touch-target flex w-full items-center justify-center gap-2 rounded-xl border border-purple-200/60 bg-white/80 px-3 py-2.5 text-xs font-medium text-[#2A2235] transition hover:bg-[#F3EBFF]/60 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4 text-[#7A6F8A]" />
              {isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div
        className={
          isChatPage
            ? "flex min-h-0 flex-1 flex-col md:pl-60"
            : "md:pl-60"
        }
      >
        {/* Sticky Compact iOS Glass Header */}
        <header className="apple-glass sticky top-0 z-30 shrink-0 border-b border-purple-200/50 pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4 sm:px-6 md:max-w-4xl">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-semibold tracking-tight text-[#2A2235] sm:text-lg">
                {title ?? "KOBE MANAGER"}
              </h1>
              {subtitle && (
                <p className="truncate text-[11px] text-[#7A6F8A]">{subtitle}</p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {headerAction}

              <Link
                href="/settings"
                title="Cài đặt"
                aria-label="Cài đặt"
                className={`touch-target inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition active:scale-95 sm:rounded-xl sm:px-3 ${
                  isActive("/settings")
                    ? "border-[#8E63DF]/40 bg-[#F3EBFF] text-[#7A4DD1]"
                    : "border-purple-200/60 bg-white/80 text-[#2A2235] hover:bg-[#F3EBFF]/60"
                }`}
              >
                <Settings
                  className={`h-4 w-4 ${
                    isActive("/settings") ? "text-[#7A4DD1]" : "text-[#8E63DF]"
                  }`}
                />
                <span className="hidden sm:inline">Cài đặt</span>
              </Link>

              {user && (
                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="touch-target inline-flex items-center justify-center gap-1.5 rounded-full border border-purple-200/60 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#2A2235] transition hover:bg-[#F3EBFF]/60 active:scale-95 disabled:opacity-50 sm:rounded-xl sm:px-3"
                >
                  <LogOut className="h-4 w-4 text-[#7A6F8A]" />
                  <span className="hidden sm:inline">
                    {isLoggingOut ? "Đang thoát..." : "Đăng xuất"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          className={
            isChatPage
              ? "mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-3 pt-2 pb-[calc(68px+env(safe-area-inset-bottom))] sm:px-6 md:py-4"
              : "mx-auto max-w-2xl px-4 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:max-w-4xl md:py-6 md:pb-10"
          }
        >
          {children}
        </main>
      </div>

      {/* Fixed iOS-style Mobile Bottom Tab Bar (5 tabs, Trợ lý AI highlighted) */}
      <nav className="apple-glass fixed inset-x-0 bottom-0 z-40 border-t border-purple-200/50 pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-5 items-center px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const isAiTab = item.href === "/chat";

            if (isAiTab) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition-transform active:scale-95"
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-all ${
                      active
                        ? "bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-md shadow-[#8E63DF]/30"
                        : "bg-[#F3EBFF] text-[#7A4DD1]"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                  </span>
                  <span className="truncate text-[#7A4DD1]">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-transform active:scale-95 ${
                  active ? "text-[#7A4DD1]" : "text-[#7A6F8A]"
                }`}
              >
                <span className="flex h-7 w-7 items-center justify-center">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                </span>
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default AppShell;
