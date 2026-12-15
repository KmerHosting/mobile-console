import type { SummaryService } from "@/lib/types";

export type ServiceKind = "lxc" | "kvm" | "domain" | "hosting" | "reseller" | "email" | "other";

export function serviceKind(service: Pick<SummaryService, "category" | "detailView">): ServiceKind {
  const category = service.category.toLowerCase();
  const view = service.detailView;
  if (view === "service:lxc" || category.includes("lxc")) return "lxc";
  if (category.includes("kvm")) return "kvm";
  if (category === "domain") return "domain";
  if (view === "service:email" || category.includes("email")) return "email";
  if (view === "service:reseller-hosting" || category.includes("reseller")) return "reseller";
  if (view.startsWith("service:shared") || category.includes("hosting")) return "hosting";
  return "other";
}

/** The id the service's own API knows, from the canonical "service:<uuid>" id. */
export function canonicalId(id: string) {
  return id.startsWith("service:") ? id.slice(8) : id;
}

export function domainRecordId(service: Pick<SummaryService, "managementId">) {
  const id = service.managementId || "";
  return id.startsWith("domain-record:") ? id.slice("domain-record:".length) : null;
}

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

export function statusTone(status: string | null | undefined): Tone {
  const value = String(status || "").toLowerCase();
  if (["active", "running", "ok", "registered", "paid", "completed", "answered", "succeeded", "enabled", "connected"].includes(value)) return "success";
  if (["pending", "provisioning", "starting", "in_progress", "open", "customer_reply", "processing", "transfer_pending", "renewal_pending", "frozen", "on_hold", "grace", "unpaid", "due"].includes(value)) return "warning";
  if (["suspended", "expired", "failed", "error", "cancelled", "canceled", "terminated", "overdue", "stopped", "blocked", "redemption"].includes(value)) return "danger";
  if (["closed", "draft", "inactive", "deleted"].includes(value)) return "neutral";
  return "info";
}

export function isActive(status: string | null | undefined) {
  return statusTone(status) === "success";
}

export const kindOrder: ServiceKind[] = ["lxc", "kvm", "hosting", "reseller", "domain", "email", "other"];

export const kindIcon: Record<ServiceKind, string> = {
  lxc: "server-outline",
  kvm: "hardware-chip-outline",
  hosting: "globe-outline",
  reseller: "people-outline",
  domain: "at-outline",
  email: "mail-outline",
  other: "cube-outline",
};

export const kindLabel: Record<ServiceKind, string> = {
  lxc: "LXC VPS",
  kvm: "KVM VPS",
  hosting: "Shared hosting",
  reseller: "Reseller hosting",
  domain: "Domains",
  email: "Email hosting",
  other: "Other services",
};

/** Screen that manages a service from the account summary. */
export function serviceHref(service: SummaryService): string {
  const kind = serviceKind(service);
  const id = encodeURIComponent(canonicalId(service.id));
  const name = encodeURIComponent(service.name);
  if (kind === "domain") {
    const record = domainRecordId(service);
    return record ? `/domain/${encodeURIComponent(record)}` : `/service/${id}`;
  }
  if (kind === "kvm") return `/kvm/${encodeURIComponent(service.managementId || canonicalId(service.id))}`;
  if (kind === "lxc") return `/lxc?name=${name}`;
  if (kind === "hosting" || kind === "reseller") return `/hosting?name=${name}`;
  if (kind === "email") return `/email?name=${name}`;
  return `/service/${id}`;
}

function normalName(value: string | null | undefined) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\.$/, "");
}

/** True when `outer` holds `inner` as a whole name ("example.com (Starter)" holds "example.com", "myshop.cm" does not hold "shop.cm"). */
function holdsName(outer: string, inner: string) {
  const at = outer.indexOf(inner);
  if (at < 0) return false;
  const before = outer[at - 1];
  const after = outer[at + inner.length];
  const edge = (char: string | undefined) => char === undefined || !/[a-z0-9.-]/.test(char);
  return edge(before) && edge(after);
}

/** Match between a summary name and a product record (domain, hostname...): the same name, or one that holds the other whole. */
export function sameName(a: string | null | undefined, b: string | null | undefined) {
  const left = normalName(a);
  const right = normalName(b);
  return !!left && !!right && (left === right || holdsName(left, right) || holdsName(right, left));
}
