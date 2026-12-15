import { useNavigate, useParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { confirm, copy, notify, run } from "../../components/feedback.tsx";
import { Sparkline, StatusPill } from "../../components/service.tsx";
import { Button, Card, ErrorView, Field, Inline, KeyValue, List, Loading, Meter, Page, Row, Section, Segmented, ToggleRow } from "../../components/ui.tsx";
import { lxc, lxcWebUrl, renewalsApi } from "../../lib/api.ts";
import { useLxcInstance, useLxcMetrics, useRenewals } from "../../lib/data.ts";
import { bytes, formatDate, formatDateTime, percent, relativeTime, usd } from "../../lib/format.ts";
import { language, locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { invalidate } from "../../lib/query.ts";
import { sameName } from "../../lib/services.ts";

type Action = "start" | "restart" | "stop" | "freeze";
type Range = "1h" | "6h" | "24h";

export default function LxcDetail() {
  const params = useParams<{ id: string }>();
  const navigate = useNavigate();
  const id = () => params.id;
  const detail = useLxcInstance(id);
  const renewals = useRenewals();
  const [range, setRange] = createSignal<Range>("1h");
  const metrics = useLxcMetrics(id, range);
  const [busy, setBusy] = createSignal<Action | null>(null);
  const [snapshotName, setSnapshotName] = createSignal("");
  const [password, setPassword] = createSignal("");

  const instance = () => detail.data()?.instance;
  const runtime = () => detail.data()?.runtime;
  const status = () => String(runtime()?.status || instance()?.status || "").toLowerCase();
  const running = () => status() === "running";
  const path = () => `/api/instances/${encodeURIComponent(id())}`;
  const refresh = () => invalidate(`lxc:${id()}`);
  const renewal = () => (renewals.data()?.items ?? []).find((item) => item.source === "lxc" && sameName(item.name, instance()?.hostname));
  const series = () => metrics.data() ?? [];
  const last = () => series()[series().length - 1];

  const act = async (action: Action) => {
    const name = instance()?.hostname ?? "";
    const labels: Record<Action, string> = { start: t("Start"), restart: t("Restart"), stop: t("Stop"), freeze: t("Freeze") };
    const message =
      action === "stop" ? t("The server shuts down. Websites and apps on it stop answering until you start it again.")
      : action === "freeze" ? t("All processes are paused until you start the server again.")
      : t("The server restarts. It is unreachable for a few seconds.");
    if (action !== "start" && !(await confirm(t("{action} {name}?", { action: labels[action], name }), message, labels[action], t("Cancel"), action === "stop"))) return;
    setBusy(action);
    await run(async () => {
      await lxc(`${path()}/actions`, { method: "POST", body: { action } });
      await refresh();
    }, t("Request sent"));
    setBusy(null);
  };

  const createSnapshot = async () => {
    const name = snapshotName().trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(name)) return notify("danger", t("Use 1 to 48 lowercase letters, digits or hyphens."));
    await run(async () => {
      await lxc(`${path()}/snapshots`, { method: "POST", body: { name } });
      setSnapshotName("");
      await refresh();
    }, t("Snapshot created"));
  };

  const restore = async (name: string) => {
    if (!(await confirm(t("Restore {name}?", { name }), t("The server goes back to this snapshot. Changes made since then are lost."), t("Restore"), t("Cancel"), true))) return;
    await run(async () => { await lxc(`${path()}/snapshots`, { method: "PUT", body: { name } }); await refresh(); }, t("Snapshot restored"));
  };

  const remove = async (name: string) => {
    if (!(await confirm(t("Delete {name}?", { name }), t("This snapshot is deleted for good."), t("Delete"), t("Cancel"), true))) return;
    await run(async () => { await lxc(`${path()}/snapshots`, { method: "DELETE", body: { name } }); await refresh(); }, t("Snapshot deleted"));
  };

  const changePassword = async () => {
    if (password().length < 10) return notify("danger", t("Use at least 10 characters."));
    if (!(await confirm(t("Change the root password?"), t("The new password works for SSH and the console right away."), t("Change"), t("Cancel")))) return;
    await run(async () => { await lxc(`${path()}/root-password`, { method: "PATCH", body: { password: password() } }); setPassword(""); }, t("Root password changed"));
  };

  const openWeb = () => run(async () => openExternal(await lxcWebUrl(`/dashboard/instances/${encodeURIComponent(id())}`)));

  return (
    <Page title={instance()?.hostname ?? t("Server")} back onRefresh={() => Promise.all([detail.refetch(), metrics.refetch()])}>
      <Show when={instance()} fallback={<Show when={detail.error()} fallback={<Loading />}><ErrorView error={detail.error()} onRetry={() => void detail.refetch()} /></Show>}>
        {(server) => {
          const ssh = () => (server().sshHost ? `ssh -p ${server().sshPort ?? 22} root@${server().sshHost}` : server().ipv4 ? `ssh root@${server().ipv4}` : null);
          const memory = () => (runtime()?.memoryUsed != null && runtime()?.memoryTotal ? percent(runtime()!.memoryUsed, runtime()!.memoryTotal) : null);
          return (
            <>
              <Card class="stack">
                <div class="inline between">
                  <div class="grow stack-tight">
                    <strong class="card-title ellipsis">{server().hostname}</strong>
                    <span class="muted small">{[server().planName, server().distribution, server().region].filter(Boolean).join(" · ")}</span>
                  </div>
                  <StatusPill status={status()} />
                </div>
                <Inline wrap>
                  <Show when={!running()}><Button compact block={false} icon="play" label={t("Start")} loading={busy() === "start"} disabled={!!busy()} onClick={() => act("start")} /></Show>
                  <Show when={running()}>
                    <Button compact block={false} variant="secondary" icon="restart" label={t("Restart")} loading={busy() === "restart"} disabled={!!busy()} onClick={() => act("restart")} />
                    <Button compact block={false} variant="secondary" icon="pause" label={t("Freeze")} loading={busy() === "freeze"} disabled={!!busy()} onClick={() => act("freeze")} />
                  </Show>
                  <Show when={running() || status() === "frozen"}><Button compact block={false} variant="danger" icon="stop" label={t("Stop")} loading={busy() === "stop"} disabled={!!busy()} onClick={() => act("stop")} /></Show>
                </Inline>
                <Button icon="terminal" label={t("Open the terminal")} disabled={!running()} onClick={() => navigate(`/lxc/${encodeURIComponent(id())}/terminal`)} />
              </Card>

              <Section title={t("Connection")}>
                <Card>
                  <Show when={server().ipv4}><KeyValue label="IPv4" value={server().ipv4!} mono onCopy={() => void copy(server().ipv4!)} /></Show>
                  <Show when={server().ipv6}><KeyValue label="IPv6" value={server().ipv6!} mono onCopy={() => void copy(server().ipv6!)} /></Show>
                  <Show when={ssh()}><KeyValue label="SSH" value={ssh()!} mono onCopy={() => void copy(ssh()!)} /></Show>
                </Card>
              </Section>

              <Section title={t("Usage")} action={<div class="segmented-small"><Segmented<Range> value={range()} onChange={setRange} options={[{ value: "1h", label: "1h" }, { value: "6h", label: "6h" }, { value: "24h", label: "24h" }]} /></div>}>
                <Card class="stack">
                  <div class="stack-tight">
                    <div class="inline between"><span class="muted small">CPU</span><span class="small strong">{last()?.cpuPercent != null ? `${last()!.cpuPercent!.toFixed(1)} %` : "—"}</span></div>
                    <Sparkline values={series().map((point) => point.cpuPercent)} max={100} />
                  </div>
                  <Meter label={t("Memory")} used={bytes(runtime()?.memoryUsed)} total={bytes(runtime()?.memoryTotal)} value={memory()} />
                  <Show when={last()?.diskTotalBytes}><Meter label={t("Disk")} used={bytes(last()!.diskUsedBytes)} total={bytes(last()!.diskTotalBytes)} value={percent(last()!.diskUsedBytes, last()!.diskTotalBytes)} /></Show>
                  <KeyValue label={t("Resources")} value={[server().vcpu ? `${server().vcpu} vCPU` : null, server().ramMb ? `${Math.round((server().ramMb! / 1024) * 10) / 10} GB RAM` : null, server().diskGb ? `${server().diskGb} GB` : null].filter(Boolean).join(" · ") || "—"} />
                  <Show when={runtime()?.processes}><KeyValue label={t("Processes")} value={String(runtime()!.processes)} /></Show>
                  <Show when={last()}><KeyValue label={t("Network")} value={`↓ ${bytes(last()!.networkRxBps)}/s · ↑ ${bytes(last()!.networkTxBps)}/s`} /></Show>
                </Card>
              </Section>

              <Section title={t("Billing")}>
                <List>
                  <Row icon="calendar" title={t("Renews on {date}", { date: formatDate(server().renewsAt, locale()) })} subtitle={server().price != null ? t("{amount} per period", { amount: usd(server().price, locale()) }) : undefined} />
                  <Show when={renewal()}>
                    {(item) => (
                      <ToggleRow
                        icon="repeat"
                        title={t("Automatic renewal")}
                        subtitle={!item().canToggle && item().toggleBlockedReason ? item().toggleBlockedReason! : t("Paid from your account credit")}
                        value={item().autoRenew}
                        disabled={!item().canToggle}
                        onChange={(enabled) =>
                          run(async () => {
                            await renewalsApi("/set", { source: item().source, serviceId: item().serviceId, enabled });
                            await invalidate("renewals");
                          }, enabled ? t("Automatic renewal on") : t("Automatic renewal off"))
                        }
                      />
                    )}
                  </Show>
                </List>
              </Section>

              <Section title={t("Snapshots")}>
                <Card class="stack">
                  <Show when={(detail.data()?.snapshots ?? []).length} fallback={<span class="muted small">{t("No snapshot yet. A snapshot saves the server's disk so you can go back to it.")}</span>}>
                    <For each={detail.data()?.snapshots ?? []}>
                      {(snapshot) => (
                        <div class="inline">
                          <div class="grow stack-tight">
                            <span class="strong">{snapshot.name}</span>
                            <span class="muted small">{formatDateTime(snapshot.createdAt, locale())}</span>
                          </div>
                          <Button compact block={false} variant="secondary" label={t("Restore")} onClick={() => restore(snapshot.name)} />
                          <Button compact block={false} variant="danger" icon="trash" label="" onClick={() => remove(snapshot.name)} />
                        </div>
                      )}
                    </For>
                  </Show>
                  <div class="inline end">
                    <div class="grow"><Field placeholder={t("snapshot-name")} value={snapshotName()} onValue={setSnapshotName} autocapitalize="none" autocorrect="off" /></div>
                    <Button block={false} label={t("Create")} disabled={!snapshotName().trim()} onClick={createSnapshot} />
                  </div>
                </Card>
              </Section>

              <Section title={t("Root password")}>
                <Card class="stack">
                  <Field value={password()} onValue={setPassword} secure placeholder={t("New password (10 characters or more)")} autocomplete="new-password" />
                  <Button variant="secondary" label={t("Change the root password")} disabled={password().length < 10} onClick={changePassword} />
                </Card>
              </Section>

              <Show when={detail.data()?.events?.length}>
                <Section title={t("Activity")}>
                  <List>
                    <For each={detail.data()!.events!.slice(0, 6)}>
                      {(event) => <Row icon={event.level === "error" ? "error" : "time"} iconTone={event.level === "error" ? "danger" : "info"} title={event.message} subtitle={relativeTime(event.createdAt, language())} wrap />}
                    </For>
                  </List>
                </Section>
              </Show>

              <Section title={t("More options")}>
                <List>
                  <Row icon="grid" title={t("Apps, domains, users and upgrades")} subtitle={t("Opens the VPS portal, already signed in")} onClick={() => void openWeb()} />
                </List>
              </Section>
            </>
          );
        }}
      </Show>
    </Page>
  );
}
