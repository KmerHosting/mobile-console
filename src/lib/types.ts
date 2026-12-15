// Shapes returned by the KmerHosting APIs that the web dashboard already uses.

export type Profile = {
  fullName: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phone?: string;
  countryCode?: string;
  whatsapp?: string;
  companyName?: string;
  address?: string;
  city?: string;
  stateRegion?: string;
  postalCode?: string;
  country?: string;
  preferredLanguage?: string;
  timezone?: string;
  customerId?: string;
  profilePhotoUrl?: string | null;
  notificationPreferences?: { securityAlerts: boolean; newsletter: boolean; marketingOffers?: boolean };
};

export type SummaryService = {
  id: string;
  name: string;
  plan: string | null;
  status: string;
  category: string;
  features: string[];
  renewsAt: string | null;
  detailView: string;
  autoRenew?: boolean;
  managementMode?: string;
  billingHold?: boolean;
  sourceSystem?: string;
  managementId?: string;
};

export type AccountEvent = {
  id: string;
  product: string;
  title: string;
  message: string;
  occurredAt: string;
  readAt: string | null;
  severity: string;
  actionUrl: string | null;
};

export type AccountSummary = {
  user: { id: string; email: string };
  profile: Profile;
  credit: { balanceMicros: number; balanceCents?: number; updatedAt: string | null };
  services: SummaryService[];
  events: AccountEvent[];
  unreadNotificationCount?: number;
  debt?: { balanceMicros: number; status: string; dueDate: string | null } | null;
};

export type RenewalItem = {
  key: string;
  source: "hosting" | "domain" | "email" | "lxc" | string;
  serviceId: string;
  name: string;
  plan: string | null;
  status: string;
  renewsAt: string | null;
  autoRenew: boolean;
  canToggle: boolean;
  toggleBlockedReason?: string | null;
  renewalPriceUsd?: number | null;
  billingPeriod?: string | null;
};

export type CreditEntry = {
  id: string;
  type: string;
  amountMicros: number;
  balanceAfterMicros: number;
  product: string | null;
  description: string | null;
  createdAt: string;
};

export type BillingDocument = {
  id: string;
  kind: string;
  number: string;
  product: string | null;
  status: string;
  amount_usd_micros: number;
  description: string | null;
  issued_at: string;
};

export type SupportStatus = "open" | "answered" | "customer_reply" | "in_progress" | "on_hold" | "closed";
export type SupportTicket = {
  id: string;
  reference: string;
  department: string;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  lastReplyAt: string | null;
  lastReplyBy: "customer" | "staff" | null;
  rating?: "up" | "down" | null;
};
export type SupportMessage = {
  id: string;
  author: "customer" | "staff";
  authorName: string | null;
  body: string;
  createdAt: string;
  attachments: Array<{ id: string; name: string; contentType: string; size: number }>;
};

export type AccountSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
  ipAddress: string | null;
  aal: string;
  current: boolean;
};

// Domains (product gateway, product "domain").
export type DomainRow = {
  id: string;
  domain_name: string;
  tld?: string;
  status: string;
  expires_at: string | null;
  registered_at: string | null;
  auto_renew: boolean;
  privacy_enabled: boolean;
  locked: boolean;
  nameservers: string[];
  last_synced_at: string | null;
};
export type DnsRecord = { id: string; name: string; type: string; contents: string[]; ttl: number; status?: string; source?: string };

// Shared and reseller hosting (product "hosting").
export type HostingService = {
  id: string;
  status: string;
  auto_renew?: boolean;
  plan_name: string;
  billing_months: number;
  renewal_price: number | string | null;
  renews_at: string | null;
  control_panel: string;
  primary_domain: string;
  storage_gb?: number | null;
  storage_mb?: number | null;
  email_accounts?: number | null;
  databases?: number | null;
  dns?: { nameservers: string[]; ipv4: string | null } | null;
  panel_url?: string | null;
  cancellation_requested_at?: string | null;
  cancel_at?: string | null;
  reseller?: boolean;
};
export type HostingStats = {
  account?: {
    status?: string;
    package?: string;
    diskUsedMb?: number;
    diskLimitMb?: number | string;
    bandwidthUsedMb?: number;
    bandwidthLimitMb?: number | string;
    emailsUsed?: number;
    emailsLimit?: number | string;
    databasesUsed?: number;
    databasesLimit?: number | string;
  };
  server?: { name?: string; status?: string; ip?: string; nameservers?: string[] };
  domains?: Array<{ domain?: string; suspended?: boolean; sslEnabled?: boolean }>;
};

// Email hosting (product "emails").
export type EmailService = {
  id: string;
  domain_name: string;
  status: string;
  renews_at: string | null;
  mailbox_limit: number | null;
  storage_bytes_per_mailbox: number | null;
  auto_renew?: boolean;
  cancel_at?: string | null;
};
export type Mailbox = {
  id: string;
  service_id: string;
  email: string;
  display_name: string | null;
  quota_bytes: number | null;
  used_bytes?: number | null;
  enabled?: boolean;
};

// KVM VPS (dashboard-kvm-provider).
export type KvmDetails = {
  service: {
    id: string;
    name: string;
    plan: string | null;
    status: string;
    renewalPriceUsd: number;
    billingMonths: number;
    renewsAt: string | null;
    autoRenew: boolean;
    billingHold: boolean;
    cancellationScheduled: boolean;
    cancelAt: string | null;
  };
  instance: {
    connected: boolean;
    status: string | null;
    hostname: string | null;
    displayName: string | null;
    defaultUser: string | null;
    cpuCores: number | null;
    ramGb: number | null;
    diskGb: number | null;
    osType: string | null;
    region: string | null;
    ipv4: string | null;
    ipv6: string | null;
  };
  actions: { start: boolean; shutdown: boolean; restart: boolean; stop: boolean; resetPassword: boolean; snapshots: boolean; renew: boolean; autoRenew: boolean };
};
export type KvmSnapshot = { snapshotId: string; name: string; description?: string | null; createdDate?: string | null };

// LXC VPS (LXC portal API).
export type LxcInstance = {
  id: string;
  hostname: string;
  planName: string | null;
  status: string;
  billingStatus?: string | null;
  autoRenew?: boolean;
  ipv4?: string | null;
  ipv6?: string | null;
  sshHost?: string | null;
  sshPort?: number | null;
  region?: string | null;
  distribution?: string | null;
  renewsAt?: string | null;
  price?: number | null;
  vcpu?: number | null;
  ramMb?: number | null;
  diskGb?: number | null;
  trafficTb?: number | null;
};
export type LxcRuntime = { status?: string; cpuUsageNs?: number; memoryUsed?: number; memoryTotal?: number; processes?: number } | null;
export type LxcSnapshot = { name: string; createdAt?: string | null; stateful?: boolean };
export type LxcEvent = { id: string; level: string; message: string; createdAt: string };
export type LxcDetail = { instance: LxcInstance; runtime: LxcRuntime; snapshots?: LxcSnapshot[]; events?: LxcEvent[] };
export type LxcMetric = {
  sampledAt: string;
  status: string;
  cpuPercent: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number | null;
  diskUsedBytes: number | null;
  diskTotalBytes: number | null;
  networkRxBps: number | null;
  networkTxBps: number | null;
};
