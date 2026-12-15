import { useQuery } from "@tanstack/react-query";

import { dash, kvmApi, product, renewalsApi } from "@/lib/api";
import { lxc } from "@/lib/lxc";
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
} from "@/lib/types";

export const keys = {
  summary: ["summary"] as const,
  renewals: ["renewals"] as const,
  lxc: ["lxc"] as const,
  lxcInstance: (id: string) => ["lxc", id] as const,
  domains: ["domains"] as const,
  dns: (id: string) => ["domains", id, "dns"] as const,
  hosting: ["hosting"] as const,
  email: ["email"] as const,
  kvm: (id: string) => ["kvm", id] as const,
  notifications: ["notifications"] as const,
  tickets: ["support"] as const,
  ticket: (id: string) => ["support", id] as const,
  sessions: ["sessions"] as const,
  credit: (type: string) => ["credit", type] as const,
  documents: ["documents"] as const,
};

export function useSummary() {
  return useQuery({ queryKey: keys.summary, queryFn: () => dash<AccountSummary>("/account/summary") });
}

export function useRenewals() {
  return useQuery({ queryKey: keys.renewals, queryFn: () => renewalsApi<{ items: RenewalItem[] }>("/summary") });
}

export function useLxcInstances(enabled = true) {
  return useQuery({ queryKey: keys.lxc, enabled, queryFn: async () => (await lxc<{ instances: LxcInstance[] }>("/api/instances")).instances ?? [] });
}

export function useLxcInstance(id: string) {
  return useQuery({ queryKey: keys.lxcInstance(id), queryFn: () => lxc<LxcDetail>(`/api/instances/${encodeURIComponent(id)}`), refetchInterval: 20_000 });
}

export function useLxcMetrics(id: string, range: "1h" | "6h" | "24h") {
  return useQuery({
    queryKey: ["lxc", id, "metrics", range],
    queryFn: async () => (await lxc<{ metrics: LxcMetric[] }>(`/api/instances/${encodeURIComponent(id)}/metrics`, { query: { range } })).metrics ?? [],
    refetchInterval: 60_000,
  });
}

export function useDomains(enabled = true) {
  return useQuery({
    queryKey: keys.domains,
    enabled,
    queryFn: () => product<{ domains: DomainRow[]; balanceUsd?: number }>("domain", "api", "/dash", {}, "GET"),
  });
}

export function useDns(domainId: string) {
  return useQuery({
    queryKey: keys.dns(domainId),
    queryFn: () => product<{ records: DnsRecord[]; synced?: boolean }>("domain", "dns", `/domains/${encodeURIComponent(domainId)}/dns`, {}, "GET"),
  });
}

export type HostingData = {
  services: HostingService[];
  billingPeriods: Record<string, number[]>;
  quotes: Record<string, Record<string, number>>;
  cancellations: Record<string, { cancellationScheduled: boolean; cancelAt: string | null }>;
};

type HostingBootstrap = { services?: HostingService[]; billingPeriods?: number[]; renewalQuotesByService?: Record<string, Record<string, number>> };

/** Shared and reseller hosting together: the web dashboard shows them on two pages. */
export function useHosting(enabled = true) {
  return useQuery({
    queryKey: keys.hosting,
    enabled,
    queryFn: async (): Promise<HostingData> => {
      const shared = await product<HostingBootstrap>("hosting", "management", "/bootstrap");
      const [reseller, cancellation] = await Promise.all([
        product<HostingBootstrap>("hosting", "management", "/reseller/bootstrap").catch(() => ({} as HostingBootstrap)),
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
    },
  });
}

export function useHostingStats(serviceId: string | null) {
  return useQuery({
    queryKey: ["hosting", serviceId, "stats"],
    enabled: !!serviceId,
    queryFn: () => product<HostingStats>("hosting", "api", "/service/stats", { serviceId }),
  });
}

export function useEmail(enabled = true) {
  return useQuery({
    queryKey: keys.email,
    enabled,
    queryFn: () => product<{ services: EmailService[]; mailboxes: Mailbox[] }>("emails", "api", "/", { action: "dashboard" }),
  });
}

export function useKvm(serviceId: string) {
  return useQuery({ queryKey: keys.kvm(serviceId), queryFn: () => kvmApi<KvmDetails>("/details", { serviceId }), refetchInterval: 30_000 });
}

export function useKvmSnapshots(serviceId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...keys.kvm(serviceId), "snapshots"],
    enabled,
    queryFn: async () => (await kvmApi<{ snapshots: KvmSnapshot[] }>("/snapshots/list", { serviceId })).snapshots ?? [],
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: keys.notifications,
    queryFn: () => dash<{ events: AccountEvent[]; hasMore: boolean }>("/account/notifications/list", { limit: 50, unreadOnly: false, product: "" }),
  });
}

export function useTickets() {
  return useQuery({ queryKey: keys.tickets, queryFn: async () => (await dash<{ tickets: SupportTicket[] }>("/account/support/list")).tickets ?? [] });
}

export function useTicket(id: string) {
  return useQuery({ queryKey: keys.ticket(id), queryFn: () => dash<{ ticket: SupportTicket; messages: SupportMessage[] }>("/account/support/view", { ticketId: id }) });
}

export function useSessions() {
  return useQuery({ queryKey: keys.sessions, queryFn: () => dash<{ currentSessionId: string; sessions: AccountSession[] }>("/account/sessions") });
}

export function useCreditHistory(type: string) {
  return useQuery({
    queryKey: keys.credit(type),
    queryFn: () => dash<{ entries: CreditEntry[]; total: number }>("/account/credit/history", { type: type || undefined, page: 0, limit: 50 }),
  });
}

export function useDocuments() {
  return useQuery({ queryKey: keys.documents, queryFn: async () => (await dash<{ documents: BillingDocument[] }>("/account/billing-documents")).documents ?? [] });
}
