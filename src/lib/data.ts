import { dash, kvmApi, lxc, product, renewalsApi } from "./api.ts";
import { createQuery } from "./query.ts";
import type {
  AccountEvent,
  AccountSession,
  AccountSummary,
  BillingDocument,
  CreditEntry,
  DnsRecord,
  DomainRow,
  EmailService,
  HostingService,
  HostingStats,
  KvmDetails,
  KvmSnapshot,
  LxcDetail,
  LxcInstance,
  LxcMetric,
  Mailbox,
  RenewalItem,
  SupportMessage,
  SupportTicket,
} from "./types.ts";

// Every read the screens share, by key. invalidate("summary") etc. reloads them after a change.

export const useSummary = () => createQuery(() => "summary", () => dash<AccountSummary>("/account/summary"));

export const useRenewals = () => createQuery(() => "renewals", () => renewalsApi<{ items: RenewalItem[] }>("/summary"));

export const useLxcInstances = (enabled: () => boolean = () => true) =>
  createQuery(() => enabled() && "lxc", async () => (await lxc<{ instances: LxcInstance[] }>("/api/instances")).instances ?? []);

export const useLxcInstance = (id: () => string) =>
  createQuery(() => `lxc:${id()}`, () => lxc<LxcDetail>(`/api/instances/${encodeURIComponent(id())}`), { interval: 20_000 });

export const useLxcMetrics = (id: () => string, range: () => "1h" | "6h" | "24h") =>
  createQuery(
    () => `lxc:${id()}:metrics:${range()}`,
    async () => (await lxc<{ metrics: LxcMetric[] }>(`/api/instances/${encodeURIComponent(id())}/metrics`, { query: { range: range() } })).metrics ?? [],
    { interval: 60_000 },
  );

export const useDomains = (enabled: () => boolean = () => true) =>
  createQuery(() => enabled() && "domains", () => product<{ domains: DomainRow[]; balanceUsd?: number }>("domain", "api", "/dash", {}, "GET"));

export const useDns = (domainId: () => string) =>
  createQuery(() => `domains:${domainId()}:dns`, () => product<{ records: DnsRecord[]; synced?: boolean }>("domain", "dns", `/domains/${encodeURIComponent(domainId())}/dns`, {}, "GET"));

export type HostingData = {
  services: HostingService[];
  billingPeriods: Record<string, number[]>;
  quotes: Record<string, Record<string, number>>;
  cancellations: Record<string, { cancellationScheduled: boolean; cancelAt: string | null }>;
};

type HostingBootstrap = { services?: HostingService[]; billingPeriods?: number[]; renewalQuotesByService?: Record<string, Record<string, number>> };

/** Shared and reseller hosting together: the web dashboard shows them on two pages. */
export const useHosting = (enabled: () => boolean = () => true) =>
  createQuery(() => enabled() && "hosting", async (): Promise<HostingData> => {
    const shared = await product<HostingBootstrap>("hosting", "management", "/bootstrap");
    const [reseller, cancellation] = await Promise.all([
      product<HostingBootstrap>("hosting", "management", "/reseller/bootstrap").catch(() => ({}) as HostingBootstrap),
      product<{ services?: Array<{ serviceId: string; cancellationScheduled: boolean; cancelAt: string | null }> }>("hosting", "cancellation", "/bootstrap").catch(() => ({ services: [] })),
    ]);
    const data: HostingData = { services: [], billingPeriods: {}, quotes: {}, cancellations: {} };
    for (const [bootstrap, isReseller] of [[shared, false], [reseller, true]] as const) {
      for (const service of bootstrap.services ?? []) {
        if (data.services.some((item) => item.id === service.id)) continue;
        data.services.push({ ...service, reseller: isReseller });
        data.billingPeriods[service.id] = bootstrap.billingPeriods ?? [];
        data.quotes[service.id] = bootstrap.renewalQuotesByService?.[service.id] ?? {};
      }
    }
    for (const item of cancellation.services ?? []) data.cancellations[item.serviceId] = item;
    return data;
  });

export const useHostingStats = (serviceId: () => string | null) =>
  createQuery(() => !!serviceId() && `hosting:${serviceId()}:stats`, () => product<HostingStats>("hosting", "api", "/service/stats", { serviceId: serviceId() }));

export const useEmail = (enabled: () => boolean = () => true) =>
  createQuery(() => enabled() && "email", () => product<{ services: EmailService[]; mailboxes: Mailbox[] }>("emails", "api", "/", { action: "dashboard" }));

export const useKvm = (serviceId: () => string) =>
  createQuery(() => `kvm:${serviceId()}`, () => kvmApi<KvmDetails>("/details", { serviceId: serviceId() }), { interval: 30_000 });

export const useKvmSnapshots = (serviceId: () => string, enabled: () => boolean) =>
  createQuery(() => enabled() && `kvm:${serviceId()}:snapshots`, async () => (await kvmApi<{ snapshots: KvmSnapshot[] }>("/snapshots/list", { serviceId: serviceId() })).snapshots ?? []);

export const useNotifications = () =>
  createQuery(() => "notifications", () => dash<{ events: AccountEvent[]; hasMore: boolean }>("/account/notifications/list", { limit: 50, unreadOnly: false, product: "" }));

export const useTickets = () => createQuery(() => "support", async () => (await dash<{ tickets: SupportTicket[] }>("/account/support/list")).tickets ?? []);

export const useTicket = (id: () => string) =>
  createQuery(() => `support:${id()}`, () => dash<{ ticket: SupportTicket; messages: SupportMessage[] }>("/account/support/view", { ticketId: id() }));

export const useSessions = () => createQuery(() => "sessions", () => dash<{ currentSessionId: string; sessions: AccountSession[] }>("/account/sessions"));

export const useCreditHistory = (type: () => string) =>
  createQuery(() => `credit:${type() || "all"}`, () => dash<{ entries: CreditEntry[]; total: number }>("/account/credit/history", { type: type() || undefined, page: 0, limit: 50 }));

export const useDocuments = () => createQuery(() => "documents", async () => (await dash<{ documents: BillingDocument[] }>("/account/billing-documents")).documents ?? []);
