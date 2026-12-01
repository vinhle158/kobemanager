import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDemoStore, isSupabaseConfigured } from "@/lib/demo-store";
import { getSupabaseAdmin } from "@/lib/supabase";

export const SESSION_COOKIE_NAME = "kobe_session";
export const SESSION_MAX_AGE_SECONDS = 180 * 24 * 60 * 60; // 6 months (180 days)

export const DEFAULT_USER_ID = "11111111-1111-4111-8111-111111111101";
export const DEFAULT_USER_NAME = "Quản lý KOBE";

export interface SessionPayload {
  userId: string;
  name: string;
  role: "admin";
  avatarColor?: string;
  exp: number;
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Thiếu biến môi trường AUTH_SECRET hợp lệ.");
  }
  return "kobe-manager-dev-fallback-secret-change-me";
}

function signData(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(encodedPayload)
    .digest("base64url");
}

let cachedSupabaseAppPassword: string | null = null;

export function setCachedAppPassword(newPassword: string): void {
  cachedSupabaseAppPassword = newPassword;
}

function safeComparePassword(provided: string, expected: string): boolean {
  if (typeof provided !== "string" || provided.length === 0) {
    return false;
  }
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Verifies the single app password against DemoStore (in Demo Mode)
 * or cached Supabase app_settings / APP_PASSWORD env var (default: "kobe").
 */
export function verifyAppPassword(password: string): boolean {
  if (!isSupabaseConfigured()) {
    const demoPassword =
      getDemoStore().appSettings?.appPassword ||
      process.env.APP_PASSWORD ||
      "kobe";
    return safeComparePassword(password, demoPassword);
  }
  const expected =
    cachedSupabaseAppPassword || process.env.APP_PASSWORD || "kobe";
  return safeComparePassword(password, expected);
}

/**
 * Async version that checks Supabase `app_settings` table if configured,
 * falling back cleanly to APP_PASSWORD env var or "kobe".
 */
export async function verifyAppPasswordAsync(
  password: string
): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    return verifyAppPassword(password);
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("app_settings")
      .select("app_password")
      .limit(1)
      .maybeSingle();

    if (!error && data && typeof data.app_password === "string" && data.app_password.length > 0) {
      cachedSupabaseAppPassword = data.app_password;
      return safeComparePassword(password, data.app_password);
    }
  } catch {
    // Fallback cleanly if app_settings table does not exist yet
  }

  const fallback =
    cachedSupabaseAppPassword || process.env.APP_PASSWORD || "kobe";
  return safeComparePassword(password, fallback);
}

/**
 * Creates an HMAC-SHA256 signed session token.
 */
export function createSessionToken(
  user?: Partial<Omit<SessionPayload, "exp">>,
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS
): string {
  const payload: SessionPayload = {
    userId: user?.userId || DEFAULT_USER_ID,
    name: user?.name || DEFAULT_USER_NAME,
    role: "admin",
    avatarColor: user?.avatarColor ?? "#007AFF",
    exp: Math.floor(Date.now() / 1000) + maxAgeSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signData(encoded);
  return `${encoded}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and checks expiration.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes(".")) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = signData(encoded);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;

    if (
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return {
      userId: parsed.userId || DEFAULT_USER_ID,
      name: parsed.name || DEFAULT_USER_NAME,
      role: "admin",
      avatarColor: parsed.avatarColor ?? "#007AFF",
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Sets the httpOnly signed session cookie for 6 months (180 days).
 */
export async function setSessionCookie(
  user?: Partial<Omit<SessionPayload, "exp">>
): Promise<void> {
  const token = createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/**
 * Reads and verifies the current session from the httpOnly cookie.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

/**
 * Clears the session cookie.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
