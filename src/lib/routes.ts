// Which KmerHosting function serves an account path. Pure, so tests run it under Node.

export type FunctionRoute = { fn: string; path: string };

/** Account routes go to dashboard-auth-v2, except those the web dashboard sends elsewhere. */
export function accountRoute(path: string): FunctionRoute {
  if (path === "/account/summary" || path === "/account/analysis") {
    return { fn: "dashboard-service-inventory-v2", path: `?path=${encodeURIComponent(path)}` };
  }
  if (path === "/account/camerpay/initiate") return { fn: "dashboard-camerpay", path: "/initiate" };
  if (path === "/account/camerpay/status") return { fn: "dashboard-camerpay", path: "/status" };
  return { fn: "dashboard-auth-v2", path };
}

export function kvmRoute(path: string): FunctionRoute {
  return { fn: "dashboard-kvm-provider", path: `?path=${encodeURIComponent(path)}` };
}

/** Ways to add credit. The card is not open yet and PayPal is not offered. */
export const topupGateways = ["camerpay", "camerpay_momo", "notchpay"] as const;
export type TopupGateway = (typeof topupGateways)[number];

export const topupLimits = { min: 5, max: 5000 } as const;

/** The amount as the API expects it ("12.50"), or null when it is outside the limits. */
export function topupAmount(input: string): string | null {
  const value = Number(input.replace(",", ".").trim());
  if (!Number.isFinite(value) || value < topupLimits.min || value > topupLimits.max) return null;
  return value.toFixed(2);
}

export function idempotencyKey(prefix: string) {
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 12)}`;
}

/** In-app screen for a notification link, or a KmerHosting web page; anything else is ignored. */
export function destination(url: string | null | undefined): { route?: string; web?: string } {
  if (!url) return {};
  if (url.startsWith("/support/") || url.includes("/support?ticket=")) {
    const id = url.match(/ticket=([\w-]+)/)?.[1] ?? url.split("/").pop();
    if (id && /^[\w-]+$/.test(id)) return { route: `/support/${id}` };
  }
  if (url.startsWith("/billing") || url.startsWith("/credit")) return { route: "/billing" };
  if (url.startsWith("/") && !url.startsWith("//")) return { web: `https://dash.kmerhosting.com${url}` };
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    if (parsed.protocol === "https:" && (host === "kmerhosting.com" || host.endsWith(".kmerhosting.com"))) return { web: url };
  } catch {
    // Not a URL.
  }
  return {};
}
