import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Text, View } from "react-native";

import { useRun, useToast } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Banner, Button, Card, Empty, ErrorView, KeyValue, List, Loading, Meter, Row, Screen, Section, Segmented, ToggleRow, confirm } from "@/components/ui";
import { keys, useHosting, useHostingStats } from "@/hooks/queries";
import { idempotencyKey, product } from "@/lib/api";
import { formatDate, percent, usdFromMicros } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

function mb(value: number | string | null | undefined, unlimited: string) {
  const number = typeof value === "string" ? Number(value) : value;
  if (number == null || !Number.isFinite(number)) return unlimited;
  return number >= 1024 ? `${(number / 1024).toFixed(1)} GB` : `${Math.round(number)} MB`;
}

export default function HostingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const run = useRun();
  const notify = useToast();
  const client = useQueryClient();
  const hosting = useHosting();
  const stats = useHostingStats(id);
  const [months, setMonths] = useState<string | null>(null);

  if (hosting.isPending) return <Screen><Loading /></Screen>;
  if (hosting.isError) return <Screen><ErrorView error={hosting.error} onRetry={() => void hosting.refetch()} /></Screen>;
  const service = hosting.data.services.find((item) => item.id === id);
  if (!service) return <Screen><Empty icon="globe-outline" title={t("Hosting not found")} /></Screen>;

  const panel = service.control_panel === "cpanel" ? "cPanel" : "DirectAdmin";
  const account = stats.data?.account;
  const cancellation = hosting.data.cancellations[id];
  const scheduled = !!(cancellation?.cancellationScheduled || service.cancellation_requested_at);
  const quotes = hosting.data.quotes[id] ?? {};
  const periods = (hosting.data.billingPeriods[id] ?? []).filter((period) => Number(quotes[String(period)] || 0) > 0);
  const chosen = months ?? (periods.includes(service.billing_months) ? String(service.billing_months) : periods[0] != null ? String(periods[0]) : null);
  const reload = () => client.invalidateQueries({ queryKey: keys.hosting });
  const unlimited = t("Unlimited");

  const open = async (target: "panel" | "filemanager") => {
    await run(async () => {
      const result = await product<{ url: string }>("hosting", "api", "/service/login", { serviceId: id, target });
      await WebBrowser.openBrowserAsync(result.url);
    });
  };

  const renew = async () => {
    if (!chosen) return;
    const charge = usdFromMicros(Number(quotes[chosen] || 0), locale);
    if (!(await confirm(t("Renew for {amount}?", { amount: charge }), t("{months} month(s) are added. The amount is taken from your account credit.", { months: chosen }), t("Renew"), t("Cancel")))) return;
    await run(async () => {
      await product("hosting", "management", "/renew", { serviceId: id, billingMonths: Number(chosen), idempotencyKey: idempotencyKey("hosting-renew") });
      await reload();
      await client.invalidateQueries({ queryKey: keys.summary });
    }, t("Service renewed"));
  };

  const cancel = async () => {
    if (!(await confirm(t("Cancel this hosting?"), t("It stays active until the end of the paid period, then it is deleted with its files, databases and mailboxes."), t("Request cancellation"), t("Keep it"), true))) return;
    await run(async () => { await product("hosting", "cancellation", "/request", { serviceId: id }); await reload(); }, t("Cancellation scheduled"));
  };

  const ns = service.dns?.nameservers ?? stats.data?.server?.nameservers ?? [];
  const ip = service.dns?.ipv4 ?? stats.data?.server?.ip ?? null;
  const copy = async (value: string) => { await Clipboard.setStringAsync(value); notify("success", t("Copied")); };

  return (
    <Screen refreshing={hosting.isRefetching || stats.isRefetching} onRefresh={() => { void hosting.refetch(); void stats.refetch(); }}>
      <Stack.Screen options={{ title: service.primary_domain || service.plan_name }} />
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.h2, { color: colors.text }]} numberOfLines={1}>{service.primary_domain || service.plan_name}</Text>
            <Text style={[font.small, { color: colors.textSecondary }]}>{[service.plan_name, panel, service.reseller ? t("Reseller") : null].filter(Boolean).join(" · ")}</Text>
          </View>
          <StatusPill status={service.status} />
        </View>
        <Button icon="open-outline" label={t("Open {panel}", { panel })} onPress={() => open("panel")} />
        <Button variant="secondary" icon="folder-open-outline" label={t("File manager")} onPress={() => open("filemanager")} />
      </Card>
      {scheduled ? <Banner tone="warning" title={t("Cancellation scheduled")} message={cancellation?.cancelAt || service.cancel_at ? t("The service ends on {date}.", { date: formatDate(cancellation?.cancelAt || service.cancel_at, locale) }) : undefined} /> : null}

      <Section title={t("Usage")}>
        <Card style={{ gap: space.lg }}>
          {stats.isPending ? <Loading /> : account ? (
            <>
              <Meter label={t("Disk")} used={mb(account.diskUsedMb, "—")} total={mb(account.diskLimitMb, unlimited)} value={percent(account.diskUsedMb, account.diskLimitMb)} />
              <Meter label={t("Bandwidth")} used={mb(account.bandwidthUsedMb, "—")} total={mb(account.bandwidthLimitMb, unlimited)} value={percent(account.bandwidthUsedMb, account.bandwidthLimitMb)} />
              <KeyValue label={t("Email accounts")} value={`${account.emailsUsed ?? 0} / ${account.emailsLimit ?? unlimited}`} />
              <KeyValue label={t("Databases")} value={`${account.databasesUsed ?? 0} / ${account.databasesLimit ?? unlimited}`} />
            </>
          ) : <Text style={[font.small, { color: colors.textSecondary }]}>{t("Usage is not available right now.")}</Text>}
        </Card>
      </Section>

      {ns.length || ip ? (
        <Section title={t("Connect your domain")}>
          <Card style={{ gap: 2 }}>
            {ns.map((value, index) => <KeyValue key={value} label={`NS${index + 1}`} value={value} mono onCopy={() => void copy(value)} />)}
            {ip ? <KeyValue label={t("A record (IPv4)")} value={ip} mono onCopy={() => void copy(ip)} /> : null}
          </Card>
        </Section>
      ) : null}

      <Section title={t("Billing")}>
        <List>
          <Row icon="calendar-outline" title={t("Renews on {date}", { date: formatDate(service.renews_at, locale) })} subtitle={t("Billed every {months} month(s)", { months: service.billing_months })} />
          <ToggleRow
            icon="repeat-outline"
            title={t("Automatic renewal")}
            subtitle={t("Paid from your account credit")}
            value={!!service.auto_renew}
            disabled={scheduled}
            onChange={async (enabled) => { await run(async () => { await product("hosting", "management", "/auto-renew", { serviceId: id, enabled }); await reload(); await client.invalidateQueries({ queryKey: keys.renewals }); }, enabled ? t("Automatic renewal on") : t("Automatic renewal off")); }}
          />
        </List>
        {periods.length && chosen ? (
          <Card style={{ gap: space.md }}>
            <Text style={[font.h3, { color: colors.text }]}>{t("Renew now")}</Text>
            <Segmented value={chosen} onChange={setMonths} options={periods.map((period) => ({ value: String(period), label: t("{n} mo", { n: period }) }))} />
            <Button label={t("Renew for {amount}", { amount: usdFromMicros(Number(quotes[chosen] || 0), locale) })} onPress={renew} />
          </Card>
        ) : null}
      </Section>

      <List>
        {scheduled ? (
          <Row icon="arrow-undo-outline" title={t("Keep this hosting")} subtitle={t("Revoke the scheduled cancellation")} onPress={() => void run(async () => { await product("hosting", "cancellation", "/revoke", { serviceId: id }); await reload(); }, t("Cancellation revoked"))} chevron={false} />
        ) : (
          <Row icon="close-circle-outline" title={t("Cancel this hosting")} destructive onPress={() => void cancel()} chevron={false} />
        )}
      </List>
    </Screen>
  );
}
