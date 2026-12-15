import { useParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { confirm, copy, run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Banner, Button, Card, ErrorView, Field, Inline, KeyValue, List, Loading, Page, Row, Section, ToggleRow } from "../../components/ui.tsx";
import { idempotencyKey, kvmApi, renewalsApi } from "../../lib/api.ts";
import { useKvm, useKvmSnapshots, useRenewals } from "../../lib/data.ts";
import { formatDate, formatDateTime, usd } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";

type Action = "start" | "shutdown" | "restart" | "stop";

// Existing KVM servers stay manageable. Ordering a new one is not offered while KVM is out of stock.
export default function KvmDetail() {
  const params = useParams<{ id: string }>();
  const id = () => params.id;
  const details = useKvm(id);
  const snapshots = useKvmSnapshots(id, () => !!details.data()?.actions.snapshots);
  const renewals = useRenewals();
  const [password, setPassword] = createSignal("");
  const [snapshotName, setSnapshotName] = createSignal("");
  const refresh = () => invalidate(`kvm:${id()}`);
  const name = () => details.data()?.instance.hostname || details.data()?.service.name || t("Server");

  const act = async (action: Action) => {
    const labels: Record<Action, string> = { start: t("Start"), shutdown: t("Shut down"), restart: t("Restart"), stop: t("Force stop") };
    const message = action === "stop" ? t("Like pulling the plug: unsaved data can be lost.") : t("The server is unreachable until it is running again.");
    if (action !== "start" && !(await confirm(t("{action} {name}?", { action: labels[action], name: name() }), message, labels[action], t("Cancel"), action === "stop"))) return;
    await run(async () => { await kvmApi("/action", { serviceId: id(), action }); await refresh(); }, t("Request sent"));
  };

  const renew = async () => {
    const amount = usd(details.data()?.service.renewalPriceUsd, locale());
    if (!(await confirm(t("Renew now?"), t("{amount} is taken from your account credit.", { amount }), t("Renew"), t("Cancel")))) return;
    await run(async () => {
      await kvmApi("/renew", { serviceId: id(), idempotencyKey: idempotencyKey("kvm-renew") });
      await Promise.all([refresh(), invalidate("summary", "renewals")]);
    }, t("Service renewed"));
  };

  return (
    <Page title={name()} back onRefresh={() => Promise.all([details.refetch(), snapshots.refetch()])}>
      <Show when={details.data()} fallback={<Show when={details.error()} fallback={<Loading />}><ErrorView error={details.error()} onRetry={() => void details.refetch()} /></Show>}>
        {(data) => {
          const service = () => data().service;
          const instance = () => data().instance;
          const actions = () => data().actions;
          const renewal = () => (renewals.data()?.items ?? []).find((item) => item.serviceId === id());
          const ssh = () => (instance().ipv4 ? `ssh ${instance().defaultUser || "root"}@${instance().ipv4}` : null);
          return (
            <>
              <Card class="stack">
                <div class="inline between">
                  <div class="grow stack-tight">
                    <strong class="card-title ellipsis">{name()}</strong>
                    <span class="muted small">{[service().plan, instance().osType, instance().region].filter(Boolean).join(" · ")}</span>
                  </div>
                  <StatusPill status={instance().status || service().status} />
                </div>
                <Inline wrap>
                  <Show when={actions().start}><Button compact block={false} icon="play" label={t("Start")} onClick={() => act("start")} /></Show>
                  <Show when={actions().restart}><Button compact block={false} variant="secondary" icon="restart" label={t("Restart")} onClick={() => act("restart")} /></Show>
                  <Show when={actions().shutdown}><Button compact block={false} variant="secondary" icon="power" label={t("Shut down")} onClick={() => act("shutdown")} /></Show>
                  <Show when={actions().stop}><Button compact block={false} variant="danger" icon="stop" label={t("Force stop")} onClick={() => act("stop")} /></Show>
                </Inline>
              </Card>
              <Show when={service().billingHold}><Banner tone="warning" title={t("This service is on billing hold")} message={t("Renew it to keep it running.")} /></Show>
              <Show when={service().cancellationScheduled}><Banner tone="warning" title={t("Cancellation scheduled")} message={service().cancelAt ? t("The service ends on {date}.", { date: formatDate(service().cancelAt, locale()) }) : undefined} /></Show>

              <Section title={t("Connection")}>
                <Card>
                  <KeyValue label="IPv4" value={instance().ipv4 || "—"} mono onCopy={instance().ipv4 ? () => void copy(instance().ipv4!) : undefined} />
                  <Show when={instance().ipv6}><KeyValue label="IPv6" value={instance().ipv6!} mono onCopy={() => void copy(instance().ipv6!)} /></Show>
                  <Show when={ssh()}><KeyValue label="SSH" value={ssh()!} mono onCopy={() => void copy(ssh()!)} /></Show>
                  <KeyValue label={t("Resources")} value={[instance().cpuCores ? `${instance().cpuCores} vCPU` : null, instance().ramGb ? `${instance().ramGb} GB RAM` : null, instance().diskGb ? `${instance().diskGb} GB` : null].filter(Boolean).join(" · ") || "—"} />
                </Card>
              </Section>

              <Section title={t("Billing")}>
                <List>
                  <Row icon="calendar" title={t("Renews on {date}", { date: formatDate(service().renewsAt, locale()) })} subtitle={t("{amount} every {months} month(s)", { amount: usd(service().renewalPriceUsd, locale()), months: service().billingMonths })} />
                  <Show when={actions().autoRenew && renewal()}>
                    {(item) => (
                      <ToggleRow
                        icon="repeat"
                        title={t("Automatic renewal")}
                        subtitle={t("Paid from your account credit")}
                        value={item().autoRenew}
                        disabled={!item().canToggle}
                        onChange={(enabled) => run(async () => { await renewalsApi("/set", { source: item().source, serviceId: item().serviceId, enabled }); await invalidate("renewals"); })}
                      />
                    )}
                  </Show>
                  <Show when={actions().renew}><Row icon="wallet" title={t("Renew now")} subtitle={t("Paid from your account credit")} onClick={() => void renew()} /></Show>
                </List>
              </Section>

              <Show when={actions().snapshots}>
                <Section title={t("Snapshots")}>
                  <Card class="stack">
                    <For each={snapshots.data() ?? []}>
                      {(snapshot) => (
                        <div class="inline">
                          <div class="grow stack-tight">
                            <span class="strong">{snapshot.name}</span>
                            <span class="muted small">{formatDateTime(snapshot.createdDate, locale())}</span>
                          </div>
                          <Button compact block={false} variant="secondary" label={t("Restore")} onClick={async () => {
                            if (!(await confirm(t("Restore {name}?", { name: snapshot.name }), t("The server goes back to this snapshot. Changes made since then are lost."), t("Restore"), t("Cancel"), true))) return;
                            await run(async () => { await kvmApi("/snapshots/rollback", { serviceId: id(), snapshotId: snapshot.snapshotId }); await refresh(); }, t("Snapshot restored"));
                          }} />
                          <Button compact block={false} variant="danger" icon="trash" label="" onClick={async () => {
                            if (!(await confirm(t("Delete {name}?", { name: snapshot.name }), t("This snapshot is deleted for good."), t("Delete"), t("Cancel"), true))) return;
                            await run(async () => { await kvmApi("/snapshots/delete", { serviceId: id(), snapshotId: snapshot.snapshotId }); await snapshots.refetch(); }, t("Snapshot deleted"));
                          }} />
                        </div>
                      )}
                    </For>
                    <Show when={snapshots.data() && !snapshots.data()!.length}><span class="muted small">{t("No snapshot yet. A snapshot saves the server's disk so you can go back to it.")}</span></Show>
                    <div class="inline end">
                      <div class="grow"><Field placeholder={t("Snapshot name")} value={snapshotName()} onValue={setSnapshotName} /></div>
                      <Button block={false} label={t("Create")} disabled={!snapshotName().trim()} onClick={() => run(async () => { await kvmApi("/snapshots/create", { serviceId: id(), name: snapshotName().trim(), description: "" }); setSnapshotName(""); await snapshots.refetch(); }, t("Snapshot requested"))} />
                    </div>
                  </Card>
                </Section>
              </Show>

              <Show when={actions().resetPassword}>
                <Section title={t("Root password")}>
                  <Card class="stack">
                    <Field value={password()} onValue={setPassword} secure placeholder={t("New password (10 characters or more)")} autocomplete="new-password" />
                    <Button variant="secondary" label={t("Change the root password")} disabled={password().length < 10} onClick={async () => {
                      if (!(await confirm(t("Change the root password?"), t("The server may restart to apply it."), t("Change"), t("Cancel")))) return;
                      await run(async () => { await kvmApi("/reset-password", { serviceId: id(), password: password() }); setPassword(""); }, t("Root password changed"));
                    }} />
                  </Card>
                </Section>
              </Show>
            </>
          );
        }}
      </Show>
    </Page>
  );
}
