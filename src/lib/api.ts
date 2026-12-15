import { invoke } from "@tauri-apps/api/core";

import { accountRoute, kvmRoute } from "./routes.ts";

/** An error from KmerHosting or the app, with the server's code when it sent one. */
export class ApiError extends Error {
  constructor(message: string, public code = "request_failed", public status?: number, public details: Record<string, unknown> | null = null) {
    super(message);
    this.name = "ApiError";
  }
}

function toError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  if (cause && typeof cause === "object" && "message" in cause) {
    const raw = cause as { message: string; code?: string; status?: number; details?: Record<string, unknown> };
    return new ApiError(String(raw.message), raw.code || "request_failed", raw.status, raw.details ?? null);
  }
  return new ApiError(typeof cause === "string" ? cause : "Something went wrong.", "app_error");
}

/** Runs a Rust command; its error becomes an ApiError. */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (cause) {
    throw toError(cause);
  }
}

function fn<T>(route: { fn: string; path: string }, body: Record<string, unknown>) {
  return call<T>("call_function", { function: route.fn, path: route.path, body });
}

/** Account routes (dashboard-auth-v2 and the functions the web dashboard sends them to). */
export function dash<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  return fn<T>(accountRoute(path), body);
}

export function renewalsApi<T>(path: string, body: Record<string, unknown> = {}) {
  return fn<T>({ fn: "dashboard-renewals", path }, body);
}

export function kvmApi<T>(path: string, body: Record<string, unknown> = {}) {
  return fn<T>(kvmRoute(path), body);
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** A product's API through the gateway, which signs the user in to the product. */
export function product<T>(name: "domain" | "emails" | "hosting", service: string, path = "/", payload: Record<string, unknown> = {}, method: Method = "POST"): Promise<T> {
  return fn<T>({ fn: "dashboard-product-gateway", path: "" }, { product: name, service, path, method, payload, query: {} });
}

/** The VPS portal API as the signed-in customer. */
export function lxc<T>(path: string, init: { method?: Method; body?: unknown; query?: Record<string, string | number | undefined> } = {}): Promise<T> {
  const query = init.query ? Object.fromEntries(Object.entries(init.query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])) : undefined;
  return call<T>("lxc_request", { method: init.method || "GET", path, query, body: init.body });
}

/** A signed-in address of the VPS portal, for what the app does not do itself. */
export async function lxcWebUrl(returnPath: string) {
  const launch = await dash<{ authorizeUrl: string }>("/sso/launch", { product: "lxc", returnPath });
  return launch.authorizeUrl;
}

/** Downloads a document; on Android it lands in Downloads/KmerHosting and opens. */
export function downloadDocument(path: string, body: Record<string, unknown>) {
  return call<{ name: string; location: string | null }>("download_document", { path, body });
}

export { idempotencyKey } from "./routes.ts";
