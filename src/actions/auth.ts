"use server";

import { redirect } from "next/navigation";
import {
  clearSessionCookie,
  DEFAULT_USER_ID,
  DEFAULT_USER_NAME,
  getSession,
  setSessionCookie,
  verifyAppPassword,
  type SessionPayload,
} from "@/lib/auth";

export interface LoginResult {
  success: boolean;
  error?: string;
}

export async function loginWithPassword(password: string): Promise<LoginResult> {
  const trimmed = typeof password === "string" ? password.trim() : "";
  if (!trimmed) {
    return {
      success: false,
      error: "Vui lòng nhập mật khẩu.",
    };
  }

  if (!verifyAppPassword(trimmed)) {
    return {
      success: false,
      error: "Mật khẩu không đúng. Vui lòng thử lại.",
    };
  }

  await setSessionCookie({
    userId: DEFAULT_USER_ID,
    name: DEFAULT_USER_NAME,
    role: "admin",
  });

  return { success: true };
}

export async function logout(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}

export async function getCurrentUser(): Promise<SessionPayload | null> {
  return getSession();
}
