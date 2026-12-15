import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { useRun, useToast } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Banner, Button, Card, ErrorView, Field, Inline, KeyValue, List, Loading, Row, Screen, Section, ToggleRow, confirm } from "@/components/ui";
import { keys, useKvm, useKvmSnapshots, useRenewals } from "@/hooks/queries";
import { idempotencyKey, kvmApi, renewalsApi } from "@/lib/api";
import { formatDate, formatDateTime, usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

type Action = "start" | "shutdown" | "restart" | "stop";

export default function KvmDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const notify = useToast();
  const run = useRun();
  const client = useQueryClient();
  const details = useKvm(id);
  const snapshots = useKvmSnapshots(id, !!details.data?.actions.snapshots);
  const renewals = useRenewals();
  const [password, setPassword] = useState("");
  const [snapshotName, setSnapshotName] = useState("");

  if (details.isPending) return <Screen><Loading /></Screen>;
  if (details.isError) return <Screen><ErrorView error={details.error} onRetry={() => void details.refetch()} /></Screen>;

  const { service, instance, actions } = details.data;
  const renewal = (renewals.data?.items ?? []).find((item) => item.serviceId === id);
  const refresh = () => client.invalidateQueries({ queryKey: keys.kvm(id) });

  const act = async (action: Action) => {
    const labels: Record<Action, string> = { start: t("Start"), shutdown: t("Shut down"), restart: t("Restart"), stop: t("Force stop") };
    if (action !== "start" && !(await confirm(t("{action} {name}?", { action: labels[action], name: instance.hostname || service.name }), action === "stop" ? t("Like pulling the plug: unsaved data can be lost.") : t("The server is unreachable until it is running again."), labels[action], t("Cancel"), action === "stop"))) return;
    await run(async () => { await kvmApi("/action", { serviceId: id, action }); await refresh(); }, t("Request sent"));
  };

  const copy = async (value: string | null) => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    notify("success", t("Copied"));
  };

  const renew = async () => {
    if (!(await confirm(t("Renew now?"), t("{amount} is taken from your account credit.", { amount: usd(service.renewalPriceUsd, locale) }), t("Renew"), t("Cancel")))) return;
    await run(async () => { await kvmApi("/renew", { serviceId: id, idempotencyKey: idempotencyKey("kvm-renew") }); await refresh(); await client.invalidateQueries({ queryKey: keys.summary }); }, t("Service renewed"));
  };

  return (
    <Screen refreshing={details.isRefetching} onRefresh={() => { void details.refetch(); void snapshots.refetch(); }}>
      <Stack.Screen options={{ title: instance.hostname || service.name }} />
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.h2, { color: colors.text }]} numberOfLines={1}>{instance.hostname || service.name}</Text>
            <Text style={[font.small, { color: colors.textSecondary }]}>{[service.plan, instance.osType, instance.region].filter(Boolean).join(" · ")}</Text>
          </View>
          <StatusPill status={instance.status || service.status} />
        </View>
        <Inline wrap>
          {actions.start ? <Button compact icon="play" label={t("Start")} onPress={() => act("start")} /> : null}
          {actions.restart ? <Button compact variant="secondary" icon="refresh" label={t("Restart")} onPress={() => act("restart")} /> : null}
          {actions.shutdown ? <Button compact variant="secondary" icon="power" label={t("Shut down")} onPress={() => act("shutdown")} /> : null}
          {actions.stop ? <Button compact variant="danger" icon="stop" label={t("Force stop")} onPress={() => act("stop")} /> : null}
        </Inline>
      </Card>
      {service.billingHold ? <Banner tone="warning" title={t("This service is on billing hold")} message={t("Renew it to keep it running.")} /> : null}
      {service.cancellationScheduled ? <Banner tone="warning" title={t("Cancellation scheduled")} message={service.cancelAt ? t("The service ends on {date}.", { date: formatDate(service.cancelAt, locale) }) : undefined} /> : null}

      <Section title={t("Connection")}>
        <Card style={{ gap: 2 }}>
          <KeyValue label="IPv4" value={instance.ipv4 || "—"} mono onCopy={instance.ipv4 ? () => void copy(instance.ipv4) : undefined} />
          {instance.ipv6 ? <KeyValue label="IPv6" value={instance.ipv6} mono onCopy={() => void copy(instance.ipv6)} /> : null}
          {instance.ipv4 ? <KeyValue label="SSH" value={`ssh ${instance.defaultUser || "root"}@${instance.ipv4}`} mono onCopy={() => void copy(`ssh ${instance.defaultUser || "root"}@${instance.ipv4}`)} /> : null}
          <KeyValue label={t("Resources")} value={[instance.cpuCores ? `${instance.cpuCores} vCPU` : null, instance.ramGb ? `${instance.ramGb} GB RAM` : null, instance.diskGb ? `${instance.diskGb} GB` : null].filter(Boolean).join(" · ") || "—"} />
        </Card>
      </Section>

      <Section title={t("Billing")}>
        <List>
          <Row icon="calendar-outline" title={t("Renews on {date}", { date: formatDate(service.renewsAt, locale) })} subtitle={t("{amount} every {months} month(s)", { amount: usd(service.renewalPriceUsd, locale), months: service.billingMonths })} />
          {renewal && actions.autoRenew ? (
            <ToggleRow icon="repeat-outline" title={t("Automatic renewal")} subtitle={t("Paid from your account credit")} value={renewal.autoRenew} disabled={!renewal.canToggle}
              onChange={async (enabled) => { await run(async () => { await renewalsApi("/set", { source: renewal.source, serviceId: renewal.serviceId, enabled }); await client.invalidateQueries({ queryKey: keys.renewals }); }); }} />
          ) : null}
          {actions.renew ? <Row icon="card-outline" title={t("Renew now")} subtitle={t("Paid from your account credit")} onPress={() => void renew()} /> : null}
        </List>
      </Section>

      {actions.snapshots ? (
        <Section title={t("Snapshots")}>
          <Card style={{ gap: space.md }}>
            {(snapshots.data ?? []).map((snapshot) => (
              <View key={snapshot.snapshotId} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={[font.body, { color: colors.text, fontWeight: "500" }]}>{snapshot.name}</Text>
                  <Text style={[font.small, { color: colors.textSecondary }]}>{formatDateTime(snapshot.createdDate, locale)}</Text>
                </View>
                <Button compact variant="secondary" label={t("Restore")} onPress={async () => {
                  if (!(await confirm(t("Restore {name}?", { name: snapshot.name }), t("The server goes back to this snapshot. Changes made since then are lost."), t("Restore"), t("Cancel"), true))) return;
                  await run(async () => { await kvmApi("/snapshots/rollback", { serviceId: id, snapshotId: snapshot.snapshotId }); await refresh(); }, t("Snapshot restored"));
                }} />
                <Button compact variant="danger" icon="trash-outline" label="" onPress={async () => {
                  if (!(await confirm(t("Delete {name}?", { name: snapshot.name }), t("This snapshot is deleted for good."), t("Delete"), t("Cancel"), true))) return;
                  await run(async () => { await kvmApi("/snapshots/delete", { serviceId: id, snapshotId: snapshot.snapshotId }); await snapshots.refetch(); }, t("Snapshot deleted"));
                }} />
              </View>
            ))}
            {snapshots.data && !snapshots.data.length ? <Text style={[font.small, { color: colors.textSecondary }]}>{t("No snapshot yet. A snapshot saves the server's disk so you can go back to it.")}</Text> : null}
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}><Field placeholder={t("Snapshot name")} value={snapshotName} onChangeText={setSnapshotName} /></View>
              <Button label={t("Create")} disabled={!snapshotName.trim()} onPress={async () => {
                await run(async () => { await kvmApi("/snapshots/create", { serviceId: id, name: snapshotName.trim(), description: "" }); setSnapshotName(""); await snapshots.refetch(); }, t("Snapshot requested"));
              }} />
            </View>
          </Card>
        </Section>
      ) : null}

      {actions.resetPassword ? (
        <Section title={t("Root password")}>
          <Card style={{ gap: space.md }}>
            <Field value={password} onChangeText={setPassword} secure placeholder={t("New password (10 characters or more)")} autoComplete="new-password" />
            <Button variant="secondary" label={t("Change the root password")} disabled={password.length < 10} onPress={async () => {
              if (!(await confirm(t("Change the root password?"), t("The server may restart to apply it."), t("Change"), t("Cancel")))) return;
              await run(async () => { await kvmApi("/reset-password", { serviceId: id, password }); setPassword(""); }, t("Root password changed"));
            }} />
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
