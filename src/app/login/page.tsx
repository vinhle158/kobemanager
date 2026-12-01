"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Sparkles } from "lucide-react";
import { loginWithPassword } from "@/actions/auth";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    if (!password.trim()) {
      setErrorMsg("Vui lòng nhập mật khẩu.");
      return;
    }

    setErrorMsg(null);
    startTransition(async () => {
      const res = await loginWithPassword(password);
      if (res.success) {
        router.push("/");
        router.refresh();
        return;
      }
      setErrorMsg(res.error ?? "Mật khẩu không đúng. Vui lòng thử lại.");
    });
  };

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center overflow-y-auto bg-gradient-to-br from-[#FDF4F8] via-[#F5EFFB] to-[#F1ECFA] px-4 py-6 pb-safe">
      <div className="w-full max-w-sm">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8E63DF] to-[#DF6FA2] text-white shadow-md shadow-[#8E63DF]/25">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2A2235]">
            KOBE MANAGER
          </h1>
          <p className="mt-1 text-sm text-[#7A6F8A]">
            Quản lý vận hành phòng net
          </p>
        </div>

        {/* Single-Password Login Card */}
        <section className="apple-card p-5 sm:p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="app-password"
                className="mb-1.5 block text-xs font-medium text-[#7A6F8A]"
              >
                Mật khẩu truy cập
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6F8A]" />
                <input
                  id="app-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Nhập mật khẩu..."
                  autoFocus
                  autoComplete="current-password"
                  disabled={isPending}
                  className="apple-input h-12 w-full pl-10 pr-12 text-base text-[#2A2235] placeholder:text-[#B8ADC9]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="touch-target absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#7A6F8A] transition hover:bg-[#F3EBFF]/60 hover:text-[#2A2235]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="text-center text-xs font-medium text-[#E85D75]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="touch-target flex h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-base font-semibold text-white shadow-md shadow-[#8E63DF]/25 transition hover:opacity-95 active:scale-[0.98] disabled:opacity-50"
            >
              {isPending ? "Đang đăng nhập..." : "Vào hệ thống"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-[#7A6F8A]">
            Tự động ghi nhớ đăng nhập trong 6 tháng
          </p>
        </section>
      </div>
    </main>
  );
}
