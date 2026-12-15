import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { useRun, useToast } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Sparkline } from "@/components/sparkline";
import { Button, Card, ErrorView, Field, Inline, KeyValue, List, Loading, Meter, Row, Screen, Section, Segmented, ToggleRow, confirm } from "@/components/ui";
import { keys, useLxcInstance, useLxcMetrics, useRenewals } from "@/hooks/queries";
import { renewalsApi } from "@/lib/api";
import { bytes, formatDate, formatDateTime, percent, relativeTime, usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { lxc, lxcWebUrl } from "@/lib/lxc";
import { sameName } from "@/lib/services";
import { font, space, useColors } from "@/theme";

type Action = "start" | "restart" | "stop" | "freeze";

export default function LxcDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const { t, locale, language } = useI18n();
  const notify = useToast();
  const run = useRun();
  const client = useQueryClient();
  const detail = useLxcInstance(id);
  const renewals = useRenewals();
  const [range, setRange] = useState<"1h" | "6h" | "24h">("1h");
  const metrics = useLxcMetrics(id, range);
  const [busy, setBusy] = useState<string | null>(null);
  const [snapshotName, setSnapshotName] = useState("");
  const [password, setPassword] = useState("");

  const instance = detail.data?.instance;
  const runtime = detail.data?.runtime;
  const renewal = useMemo(
    () => (renewals.data?.items ?? []).find((item) => item.source === "lxc" && instance && sameName(item.name, instance.hostname)),
    [renewals.data, instance],
  );

  if (detail.isPending) return <Screen><Loading /></Screen>;
  if (detail.isError || !instance) return <Screen><ErrorView error={detail.error} onRetry={() => void detail.refetch()} /></Screen>;

  const status = String(runtime?.status || instance.status).toLowerCase();
  const running = status === "running";
  const refresh = () => client.invalidateQueries({ queryKey: keys.lxcInstance(id) });
  const path = `/api/instances/${encodeURIComponent(id)}`;

  const act = async (action: Action) => {
    const labels: Record<Action, string> = { start: t("Start"), restart: t("Restart"), stop: t("Stop"), freeze: t("Freeze") };
    if (action !== "start" && !(await confirm(t("{action} {name}?", { action: labels[action], name: instance.hostname }), action === "stop" ? t("The server shuts down. Websites and apps on it stop answering until you start it again.") : action === "freeze" ? t("All processes are paused until you start the server again.") : t("The server restarts. It is unreachable for a few seconds."), labels[action], t("Cancel"), action === "stop"))) return;
    setBusy(action);
    await run(async () => {
      await lxc(`${path}/actions`, { method: "POST", body: { action } });
      await refresh();
    }, t("Request sent"));
    setBusy(null);
  };

  const copy = async (value: string | null | undefined) => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    notify("success", t("Copied"));
  };

  const ssh = instance.sshHost ? `ssh -p ${instance.sshPort ?? 22} root@${instance.sshHost}` : instance.ipv4 ? `ssh root@${instance.ipv4}` : null;
  const memory = runtime?.memoryUsed != null && runtime.memoryTotal ? percent(runtime.memoryUsed, runtime.memoryTotal) : null;
  const series = metrics.data ?? [];
  const last = series[series.length - 1];

  const createSnapshot = async () => {
    const name = snapshotName.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(name)) return notify("danger", t("Use 1 to 48 lowercase letters, digits or hyphens."));
    const ok = await run(async () => {
      await lxc(`${path}/snapshots`, { method: "POST", body: { name } });
      setSnapshotName("");
      await refresh();
    }, t("Snapshot created"));
    return ok;
  };

  const restore = async (name: string) => {
    if (!(await confirm(t("Restore {name}?", { name }), t("The server goes back to this snapshot. Changes made since then are lost."), t("Restore"), t("Cancel"), true))) return;
    await run(async () => { await lxc(`${path}/snapshots`, { method: "PUT", body: { name } }); await refresh(); }, t("Snapshot restored"));
  };

  const remove = async (name: string) => {
    if (!(await confirm(t("Delete {name}?", { name }), t("This snapshot is deleted for good."), t("Delete"), t("Cancel"), true))) return;
    await run(async () => { await lxc(`${path}/snapshots`, { method: "DELETE", body: { name } }); await refresh(); }, t("Snapshot deleted"));
  };

  const changePassword = async () => {
    if (password.length < 10) return notify("danger", t("Use at least 10 characters."));
    if (!(await confirm(t("Change the root password?"), t("The new password works for SSH and the console right away."), t("Change"), t("Cancel")))) return;
    await run(async () => { await lxc(`${path}/root-password`, { method: "PATCH", body: { password } }); setPassword(""); }, t("Root password changed"));
  };

  const openWeb = (suffix = "") => run(async () => WebBrowser.openBrowserAsync(await lxcWebUrl(`/dashboard/instances/${encodeURIComponent(id)}${suffix}`)));

  return (
    <Screen refreshing={detail.isRefetching} onRefresh={() => { void detail.refetch(); void metrics.refetch(); }}>
      <Stack.Screen options={{ title: instance.hostname }} />
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.h2, { color: colors.text }]} numberOfLines={1}>{instance.hostname}</Text>
            <Text style={[font.small, { color: colors.textSecondary }]}>{[instance.planName, instance.distribution, instance.region].filter(Boolean).join(" · ")}</Text>
          </View>
          <StatusPill status={status} />
        </View>
        <Inline wrap>
          {!running ? <Button compact icon="play" label={t("Start")} loading={busy === "start"} disabled={!!busy} onPress={() => act("start")} /> : null}
          {running ? <Button compact variant="secondary" icon="refresh" label={t("Restart")} loading={busy === "restart"} disabled={!!busy} onPress={() => act("restart")} /> : null}
          {running ? <Button compact variant="secondary" icon="pause" label={t("Freeze")} loading={busy === "freeze"} disabled={!!busy} onPress={() => act("freeze")} /> : null}
          {running || status === "frozen" ? <Button compact variant="danger" icon="stop" label={t("Stop")} loading={busy === "stop"} disabled={!!busy} onPress={() => act("stop")} /> : null}
        </Inline>
        <Button icon="terminal-outline" label={t("Open the terminal")} disabled={!running} onPress={() => router.push(`/lxc/${encodeURIComponent(id)}/terminal`)} />
      </Card>

      <Section title={t("Connection")}>
        <Card style={{ gap: 2 }}>
          {instance.ipv4 ? <KeyValue label="IPv4" value={instance.ipv4} mono onCopy={() => void copy(instance.ipv4)} /> : null}
          {instance.ipv6 ? <KeyValue label="IPv6" value={instance.ipv6} mono onCopy={() => void copy(instance.ipv6)} /> : null}
          {ssh ? <KeyValue label="SSH" value={ssh} mono onCopy={() => void copy(ssh)} /> : null}
        </Card>
      </Section>

      <Section title={t("Usage")} action={<View style={{ width: 170 }}><Segmented value={range} onChange={setRange} options={[{ value: "1h", label: "1h" }, { value: "6h", label: "6h" }, { value: "24h", label: "24h" }]} /></View>}>
        <Card style={{ gap: space.lg }}>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[font.small, { color: colors.textSecondary }]}>CPU</Text>
              <Text style={[font.small, { color: colors.text, fontWeight: "600" }]}>{last?.cpuPercent != null ? `${last.cpuPercent.toFixed(1)} %` : "—"}</Text>
            </View>
            <Sparkline values={series.map((point) => point.cpuPercent)} max={100} />
          </View>
          <Meter label={t("Memory")} used={bytes(runtime?.memoryUsed)} total={bytes(runtime?.memoryTotal)} value={memory} />
          {last?.diskTotalBytes ? <Meter label={t("Disk")} used={bytes(last.diskUsedBytes)} total={bytes(last.diskTotalBytes)} value={percent(last.diskUsedBytes, last.diskTotalBytes)} /> : null}
          <KeyValue label={t("Resources")} value={[instance.vcpu ? `${instance.vcpu} vCPU` : null, instance.ramMb ? `${Math.round(instance.ramMb / 1024 * 10) / 10} GB RAM` : null, instance.diskGb ? `${instance.diskGb} GB` : null].filter(Boolean).join(" · ") || "—"} />
          {runtime?.processes ? <KeyValue label={t("Processes")} value={String(runtime.processes)} /> : null}
          {last ? <KeyValue label={t("Network")} value={`↓ ${bytes(last.networkRxBps)}/s · ↑ ${bytes(last.networkTxBps)}/s`} /> : null}
        </Card>
      </Section>

      <Section title={t("Billing")}>
        <List>
          <Row icon="calendar-outline" title={t("Renews on {date}", { date: formatDate(instance.renewsAt, locale) })} subtitle={instance.price != null ? t("{amount} per period", { amount: usd(instance.price, locale) }) : undefined} />
          {renewal ? (
            <ToggleRow
              icon="repeat-outline"
              title={t("Automatic renewal")}
              subtitle={!renewal.canToggle && renewal.toggleBlockedReason ? renewal.toggleBlockedReason : t("Paid from your account credit")}
              value={renewal.autoRenew}
              disabled={!renewal.canToggle}
              onChange={async (enabled) => {
                await run(async () => {
                  await renewalsApi("/set", { source: renewal.source, serviceId: renewal.serviceId, enabled });
                  await client.invalidateQueries({ queryKey: keys.renewals });
                }, enabled ? t("Automatic renewal on") : t("Automatic renewal off"));
              }}
            />
          ) : null}
        </List>
      </Section>

      <Section title={t("Snapshots")}>
        <Card style={{ gap: space.md }}>
          {(detail.data.snapshots ?? []).length ? (
            (detail.data.snapshots ?? []).map((snapshot) => (
              <View key={snapshot.name} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={[font.body, { color: colors.text, fontWeight: "500" }]}>{snapshot.name}</Text>
                  <Text style={[font.small, { color: colors.textSecondary }]}>{formatDateTime(snapshot.createdAt, locale)}</Text>
                </View>
                <Button compact variant="secondary" label={t("Restore")} onPress={() => restore(snapshot.name)} />
                <Button compact variant="danger" icon="trash-outline" label="" onPress={() => remove(snapshot.name)} />
              </View>
            ))
          ) : <Text style={[font.small, { color: colors.textSecondary }]}>{t("No snapshot yet. A snapshot saves the server's disk so you can go back to it.")}</Text>}
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}><Field placeholder={t("snapshot-name")} value={snapshotName} onChangeText={setSnapshotName} autoCapitalize="none" autoCorrect={false} /></View>
            <Button label={t("Create")} disabled={!snapshotName.trim()} onPress={createSnapshot} />
          </View>
        </Card>
      </Section>

      <Section title={t("Root password")}>
        <Card style={{ gap: space.md }}>
          <Field value={password} onChangeText={setPassword} secure placeholder={t("New password (10 characters or more)")} autoComplete="new-password" />
          <Button variant="secondary" label={t("Change the root password")} disabled={password.length < 10} onPress={changePassword} />
        </Card>
      </Section>

      {detail.data.events?.length ? (
        <Section title={t("Activity")}>
          <List>
            {detail.data.events.slice(0, 6).map((event) => (
              <Row key={event.id} icon={event.level === "error" ? "alert-circle-outline" : "time-outline"} iconTone={event.level === "error" ? "danger" : "info"} title={event.message} subtitle={relativeTime(event.createdAt, language)} numberOfLines={2} />
            ))}
          </List>
        </Section>
      ) : null}

      <Section title={t("More options")}>
        <List>
          <Row icon="apps-outline" title={t("Apps, domains, users and upgrades")} subtitle={t("Opens the VPS portal, already signed in")} onPress={() => void openWeb()} />
        </List>
      </Section>
    </Screen>
  );
}
