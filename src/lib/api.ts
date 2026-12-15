import { config } from "@/config";
import { accessToken, supabase } from "@/lib/supabase";

/** An error from a KmerHosting service, with the server's code when it sent one. */
export class ApiError extends Error {
  constructor(message: string, public code = "request_failed", public status?: number, public details: Record<string, unknown> | null = null) {
    super(message);
    this.name = "ApiError";
  }
}

const sessionEndedCodes = new Set(["session_expired", "session_required"]);

async function call<T>(functionName: string, path: string, body: Record<string, unknown>, init: { signal?: AbortSignal } = {}): Promise<T> {
  const token = await accessToken();
  let response: Response;
  try {
    response = await fetch(`${config.supabaseUrl}/functions/v1/${functionName}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.supabasePublishableKey,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: init.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError("KmerHosting could not be reached. Check your connection and try again.", "network_error");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload?.error;
    const code = String(error?.code || (typeof error === "string" ? error : "") || "request_failed");
    if (response.status === 401 && sessionEndedCodes.has(code)) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    }
    const message = typeof error === "string" ? error : error?.message || payload?.message || "Unable to complete this request.";
    throw new ApiError(String(message), code, response.status, error?.details && typeof error.details === "object" ? error.details : null);
  }
  return payload as T;
}

/** Account routes (dashboard-auth-v2 and the functions the web dashboard sends them to). */
export function dash<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  if (path === "/account/summary" || path === "/account/analysis") {
    return call<T>("dashboard-service-inventory-v2", `?path=${encodeURIComponent(path)}`, body);
  }
  if (path === "/account/camerpay/initiate") return call<T>("dashboard-camerpay", "/initiate", body);
  if (path === "/account/camerpay/status") {
    const reference = String(body.invoiceId ?? "");
    return reference.startsWith("KH-CARD-") ? call<T>("dashboard-stripe", "/status", body) : call<T>("dashboard-camerpay", "/status", body);
  }
  return call<T>("dashboard-auth-v2", path, body);
}

export function renewalsApi<T>(path: string, body: Record<string, unknown> = {}) {
  return call<T>("dashboard-renewals", path, body);
}

export function kvmApi<T>(path: string, body: Record<string, unknown> = {}) {
  return call<T>("dashboard-kvm-provider", `?path=${encodeURIComponent(path)}`, body);
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// The gateway signs the user in to the product on each call, and the product creates its
// local account on the first one: the first call to a product finishes before the others.
const warmup = new Map<string, Promise<unknown>>();

export async function product<T>(name: "domain" | "emails" | "hosting", service: string, path = "/", payload: Record<string, unknown> = {}, method: Method = "POST"): Promise<T> {
  const run = () => call<T>("dashboard-product-gateway", "", { product: name, service, path, method, payload, query: {} });
  const pending = warmup.get(name);
  if (pending) {
    await pending.catch(() => undefined);
    return run();
  }
  const first = run();
  warmup.set(name, first);
  first.catch(() => warmup.delete(name));
  return first;
}

export function resetProductWarmup() {
  warmup.clear();
}

/** A PDF or other document as bytes, with its file name. */
export async function download(path: string, body: Record<string, unknown>) {
  const token = await accessToken();
  if (!token) throw new ApiError("Sign in to download this document.", "session_required", 401);
  const response = await fetch(`${config.supabaseUrl}/functions/v1/dashboard-auth-v2${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: config.supabasePublishableKey, Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new ApiError("KmerHosting could not be reached. Check your connection and try again.", "network_error");
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(payload?.error?.message || "Unable to download this document.", payload?.error?.code, response.status);
  }
  const filename = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || "kmerhosting-document.pdf";
  return { bytes: new Uint8Array(await response.arrayBuffer()), filename };
}

export function idempotencyKey(prefix: string) {
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 12)}`;
}
