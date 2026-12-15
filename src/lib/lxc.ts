import { ticketFromAuthorizeUrl } from "@/lib/text";
import { config } from "@/config";
import { ApiError, dash } from "@/lib/api";
import { secureStorage } from "@/lib/secure-storage";
import { supabase } from "@/lib/supabase";

// The LXC portal (lxc.kmerhosting.com) keeps its own session cookie. The app opens it the way
// the web dashboard does: a one-time ticket from the central account (/sso/launch), exchanged
// by the portal for its cookie. No password or Supabase token reaches the portal.

const COOKIE_KEY = "kh-lxc-cookie";
let cookie: string | null = null;
let cookieOwner: string | null = null;
let opening: Promise<string> | null = null;

async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

async function storedCookie(userId: string) {
  if (cookie && cookieOwner === userId) return cookie;
  const raw = await secureStorage.getItem(COOKIE_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { owner: string; cookie: string };
    if (parsed.owner !== userId) return null;
    cookie = parsed.cookie;
    cookieOwner = parsed.owner;
    return cookie;
  } catch {
    return null;
  }
}

function sessionCookie(header: string | null) {
  if (!header) return null;
  const match = /(?:^|[,\s])(yts_session=[^;,\s]+)/.exec(header);
  return match ? match[1] : null;
}

/** The ticket in the address the central account returns for the LXC portal. */
async function openSession(userId: string): Promise<string> {
  const launch = await dash<{ authorizeUrl: string }>("/sso/launch", { product: "lxc", returnPath: "/dashboard" });
  const ticket = ticketFromAuthorizeUrl(launch.authorizeUrl);
  if (!ticket) throw new ApiError("Unable to open your VPS servers.", "sso_failed");
  const response = await fetch(`${config.lxcUrl}/api/auth/kmerhosting`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ticket }),
  }).catch(() => null);
  if (!response) throw new ApiError("The VPS service could not be reached.", "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(String(payload?.error || "Unable to open your VPS servers."), "lxc_sso_failed", response.status);
  // The native cookie store keeps the cookie too; the app also sends it explicitly.
  const value = sessionCookie(response.headers.get("set-cookie")) ?? "";
  cookie = value;
  cookieOwner = userId;
  await secureStorage.setItem(COOKIE_KEY, JSON.stringify({ owner: userId, cookie: value })).catch(() => undefined);
  return value;
}

async function ensureSession(force = false) {
  const userId = await currentUserId();
  if (!userId) throw new ApiError("Sign in again to continue.", "session_required", 401);
  if (!force) {
    const existing = await storedCookie(userId);
    if (existing !== null) return existing;
  }
  if (!opening) opening = openSession(userId).finally(() => { opening = null; });
  return opening;
}

type LxcInit = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; query?: Record<string, string | number | undefined> };

/** A call to the LXC portal API as the signed-in customer. */
export async function lxc<T>(path: string, init: LxcInit = {}, retried = false): Promise<T> {
  const value = await ensureSession(retried);
  const query = init.query ? Object.entries(init.query).filter(([, v]) => v !== undefined).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&") : "";
  const response = await fetch(`${config.lxcUrl}${path}${query ? `?${query}` : ""}`, {
    method: init.method || "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(value ? { Cookie: value } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  }).catch(() => null);
  if (!response) throw new ApiError("The VPS service could not be reached.", "network_error");
  if (response.status === 401 && !retried) return lxc<T>(path, init, true);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload?.error === "string" ? payload.error : payload?.error?.message || payload?.message || "Unable to complete this request.";
    throw new ApiError(String(message), "lxc_error", response.status);
  }
  return payload as T;
}

/** Forgets the LXC session (sign-out or account switch). */
export async function closeLxcSession() {
  const value = cookie;
  cookie = null;
  cookieOwner = null;
  await secureStorage.removeItem(COOKIE_KEY).catch(() => undefined);
  await fetch(`${config.lxcUrl}/api/auth/logout`, { method: "POST", headers: value ? { Cookie: value } : {} }).catch(() => undefined);
}

/** A signed-in address of the LXC portal, for what the app does not do natively. */
export async function lxcWebUrl(returnPath: string) {
  const launch = await dash<{ authorizeUrl: string }>("/sso/launch", { product: "lxc", returnPath });
  return launch.authorizeUrl;
}
