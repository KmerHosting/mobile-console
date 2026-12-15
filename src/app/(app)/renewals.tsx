import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Switch, Text, View } from "react-native";

import { useRun } from "@/components/feedback";
import { Banner, Empty, ErrorView, List, Loading, Pill, Row, Screen, Segmented, Section } from "@/components/ui";
import { keys, useRenewals } from "@/hooks/queries";
import { renewalsApi } from "@/lib/api";
import { daysUntil, formatDate, usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { RenewalItem } from "@/lib/types";
import { font, useColors } from "@/theme";

const sourceLabel: Record<string, string> = { hosting: "Web hosting", domain: "Domains", email: "Email hosting", lxc: "LXC servers", kvm: "KVM servers" };
const sourceIcon = { hosting: "server-outline", domain: "globe-outline", email: "mail-outline", lxc: "cube-outline", kvm: "hardware-chip-outline" } as const;

function RenewalRow({ item }: { item: RenewalItem }) {
  const colors = useColors();
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const run = useRun();
  const [busy, setBusy] = useState(false);
  const days = daysUntil(item.renewsAt);
  const soon = days != null && days <= 7;
  const parts = [
    item.renewsAt ? t("Renews on {date}", { date: formatDate(item.renewsAt, locale) }) : null,
    item.renewalPriceUsd != null ? usd(item.renewalPriceUsd, locale) : null,
    item.plan,
  ].filter(Boolean).join(" · ");
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    await run(async () => {
      await renewalsApi("/set", { source: item.source, serviceId: item.serviceId, enabled });
      await client.invalidateQueries({ queryKey: keys.renewals });
    }, enabled ? t("Automatic renewal turned on") : t("Automatic renewal turned off"));
    setBusy(false);
  };
  return (
    <Row
      icon={sourceIcon[item.source as keyof typeof sourceIcon] ?? "refresh-outline"}
      iconTone={soon ? "warning" : "info"}
      title={item.name}
      subtitle={
        <View style={{ gap: 2 }}>
          <Text style={[font.small, { color: colors.textSecondary }]}>{parts}</Text>
          {!item.canToggle && item.toggleBlockedReason ? <Text style={[font.small, { color: colors.textMuted }]}>{t(item.toggleBlockedReason)}</Text> : null}
        </View>
      }
      right={item.canToggle ? <Switch value={item.autoRenew} disabled={busy} onValueChange={toggle} trackColor={{ true: colors.brand }} /> : <Pill label={item.autoRenew ? t("Auto") : t("Manual")} tone={item.autoRenew ? "success" : "neutral"} />}
    />
  );
}

export default function Renewals() {
  const { t } = useI18n();
  const renewals = useRenewals();
  const [filter, setFilter] = useState<"all" | "soon" | "manual">("all");
  const items = useMemo(() => {
    const list = [...(renewals.data?.items ?? [])].sort((a, b) => (a.renewsAt ?? "9").localeCompare(b.renewsAt ?? "9"));
    if (filter === "soon") return list.filter((item) => { const days = daysUntil(item.renewsAt); return days != null && days <= 30; });
    if (filter === "manual") return list.filter((item) => !item.autoRenew);
    return list;
  }, [renewals.data, filter]);
  const groups = useMemo(() => {
    const map = new Map<string, RenewalItem[]>();
    for (const item of items) map.set(item.source, [...(map.get(item.source) ?? []), item]);
    return [...map.entries()];
  }, [items]);

  if (renewals.isPending) return <Loading />;
  if (renewals.error) return <ErrorView error={renewals.error} onRetry={() => renewals.refetch()} />;
  const manual = (renewals.data?.items ?? []).filter((item) => !item.autoRenew).length;

  return (
    <Screen refreshing={renewals.isRefetching} onRefresh={() => renewals.refetch()}>
      <Banner tone={manual ? "warning" : "success"} title={manual ? t("{count} services renew manually", { count: manual }) : t("Everything renews automatically")} message={t("With automatic renewal, your account credit pays each renewal on time. Keep enough credit before the dates below.")} />
      <Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: t("All") }, { value: "soon", label: t("Next 30 days") }, { value: "manual", label: t("Manual") }]} />
      {groups.length === 0 ? <Empty icon="refresh-outline" title={t("Nothing to show")} message={t("No service matches this filter.")} /> : groups.map(([source, list]) => (
        <Section key={source} title={t(sourceLabel[source] ?? source)}>
          <List>{list.map((item) => <RenewalRow key={item.key} item={item} />)}</List>
        </Section>
      ))}
    </Screen>
  );
}
