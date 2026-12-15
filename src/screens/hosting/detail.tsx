import { useParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { confirm, copy, run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Banner, Button, Card, Empty, KeyValue, List, Loading, Meter, Page, Row, Section, Segmented, ToggleRow } from "../../components/ui.tsx";
import { idempotencyKey, product } from "../../lib/api.ts";
import { useHosting, useHostingStats } from "../../lib/data.ts";
import { formatDate, percent, usdFromMicros } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { invalidate } from "../../lib/query.ts";

function mb(value: number | string | null | undefined, unlimited: string) {
  const number = typeof value === "string" ? Number(value) : value;
  if (number == null || !Number.isFinite(number)) return unlimited;
  return number >= 1024 ? `${(number / 1024).toFixed(1)} GB` : `${Math.round(number)} MB`;
}

export default function HostingDetail() {
  const params = useParams<{ id: string }>();
  const id = () => params.id;
  const hosting = useHosting();
  const stats = useHostingStats(() => id());
  const [months, setMonths] = createSignal<string | null>(null);
  const service = () => hosting.data()?.services.find((item) => item.id === id());
  const reload = () => invalidate("hosting");

  const open = (target: "panel" | "filemanager") =>
    run(async () => {
      const result = await product<{ url: string }>("hosting", "api", "/service/login", { serviceId: id(), target });
      await openExternal(result.url);
    });

  return (
    <Page title={service()?.primary_domain || service()?.plan_name || t("Web hosting")} back onRefresh={() => Promise.all([hosting.refetch(), stats.refetch()])}>
      <Async query={hosting}>
        {(data) => (
          <Show when={service()} fallback={<Empty icon="globe" title={t("Hosting not found")} />}>
            {(current) => {
              const panel = () => (current().control_panel === "cpanel" ? "cPanel" : "DirectAdmin");
              const account = () => stats.data()?.account;
              const cancellation = () => data.cancellations[id()];
              const scheduled = () => !!(cancellation()?.cancellationScheduled || current().cancellation_requested_at);
              const quotes = () => data.quotes[id()] ?? {};
              const periods = () => (data.billingPeriods[id()] ?? []).filter((period) => Number(quotes()[String(period)] || 0) > 0);
              const chosen = () => months() ?? (periods().includes(current().billing_months) ? String(current().billing_months) : periods()[0] != null ? String(periods()[0]) : null);
              const unlimited = () => t("Unlimited");
              const ns = () => current().dns?.nameservers ?? stats.data()?.server?.nameservers ?? [];
              const ip = () => current().dns?.ipv4 ?? stats.data()?.server?.ip ?? null;

              const renew = async () => {
                const period = chosen();
                if (!period) return;
                const charge = usdFromMicros(Number(quotes()[period] || 0), locale());
                if (!(await confirm(t("Renew for {amount}?", { amount: charge }), t("{months} month(s) are added. The amount is taken from your account credit.", { months: period }), t("Renew"), t("Cancel")))) return;
                await run(async () => {
                  await product("hosting", "management", "/renew", { serviceId: id(), billingMonths: Number(period), idempotencyKey: idempotencyKey("hosting-renew") });
                  await Promise.all([reload(), invalidate("summary", "renewals")]);
                }, t("Service renewed"));
              };

              const cancel = async () => {
                if (!(await confirm(t("Cancel this hosting?"), t("It stays active until the end of the paid period, then it is deleted with its files, databases and mailboxes."), t("Request cancellation"), t("Keep it"), true))) return;
                await run(async () => { await product("hosting", "cancellation", "/request", { serviceId: id() }); await reload(); }, t("Cancellation scheduled"));
              };

              return (
                <>
                  <Card class="stack">
                    <div class="inline between">
                      <div class="grow stack-tight">
                        <strong class="card-title ellipsis">{current().primary_domain || current().plan_name}</strong>
                        <span class="muted small">{[current().plan_name, panel(), current().reseller ? t("Reseller") : null].filter(Boolean).join(" · ")}</span>
                      </div>
                      <StatusPill status={current().status} />
                    </div>
                    <Button icon="open" label={t("Open {panel}", { panel: panel() })} onClick={() => open("panel")} />
                    <Button variant="secondary" icon="folder-open" label={t("File manager")} onClick={() => open("filemanager")} />
                  </Card>
                  <Show when={scheduled()}>
                    <Banner tone="warning" title={t("Cancellation scheduled")} message={cancellation()?.cancelAt || current().cancel_at ? t("The service ends on {date}.", { date: formatDate(cancellation()?.cancelAt || current().cancel_at, locale()) }) : undefined} />
                  </Show>

                  <Section title={t("Usage")}>
                    <Card class="stack">
                      <Show when={!stats.pending()} fallback={<Loading />}>
                        <Show when={account()} fallback={<span class="muted small">{t("Usage is not available right now.")}</span>}>
                          {(usage) => (
                            <>
                              <Meter label={t("Disk")} used={mb(usage().diskUsedMb, "—")} total={mb(usage().diskLimitMb, unlimited())} value={percent(usage().diskUsedMb, usage().diskLimitMb)} />
                              <Meter label={t("Bandwidth")} used={mb(usage().bandwidthUsedMb, "—")} total={mb(usage().bandwidthLimitMb, unlimited())} value={percent(usage().bandwidthUsedMb, usage().bandwidthLimitMb)} />
                              <KeyValue label={t("Email accounts")} value={`${usage().emailsUsed ?? 0} / ${usage().emailsLimit ?? unlimited()}`} />
                              <KeyValue label={t("Databases")} value={`${usage().databasesUsed ?? 0} / ${usage().databasesLimit ?? unlimited()}`} />
                            </>
                          )}
                        </Show>
                      </Show>
                    </Card>
                  </Section>

                  <Show when={ns().length || ip()}>
                    <Section title={t("Connect your domain")}>
                      <Card>
                        <For each={ns()}>{(value, index) => <KeyValue label={`NS${index() + 1}`} value={value} mono onCopy={() => void copy(value)} />}</For>
                        <Show when={ip()}><KeyValue label={t("A record (IPv4)")} value={ip()!} mono onCopy={() => void copy(ip()!)} /></Show>
                      </Card>
                    </Section>
                  </Show>

                  <Section title={t("Billing")}>
                    <List>
                      <Row icon="calendar" title={t("Renews on {date}", { date: formatDate(current().renews_at, locale()) })} subtitle={t("Billed every {months} month(s)", { months: current().billing_months })} />
                      <ToggleRow
                        icon="repeat"
                        title={t("Automatic renewal")}
                        subtitle={t("Paid from your account credit")}
                        value={!!current().auto_renew}
                        disabled={scheduled()}
                        onChange={(enabled) => run(async () => { await product("hosting", "management", "/auto-renew", { serviceId: id(), enabled }); await Promise.all([reload(), invalidate("renewals")]); }, enabled ? t("Automatic renewal on") : t("Automatic renewal off"))}
                      />
                    </List>
                    <Show when={periods().length && chosen()}>
                      <Card class="stack">
                        <strong>{t("Renew now")}</strong>
                        <Segmented value={chosen()!} onChange={setMonths} options={periods().map((period) => ({ value: String(period), label: t("{n} mo", { n: period }) }))} />
                        <Button label={t("Renew for {amount}", { amount: usdFromMicros(Number(quotes()[chosen()!] || 0), locale()) })} onClick={renew} />
                      </Card>
                    </Show>
                  </Section>

                  <List>
                    <Show when={scheduled()} fallback={<Row icon="close-circle" title={t("Cancel this hosting")} destructive onClick={() => void cancel()} chevron={false} />}>
                      <Row icon="undo" title={t("Keep this hosting")} subtitle={t("Revoke the scheduled cancellation")} onClick={() => void run(async () => { await product("hosting", "cancellation", "/revoke", { serviceId: id() }); await reload(); }, t("Cancellation revoked"))} chevron={false} />
                    </Show>
                  </List>
                </>
              );
            }}
          </Show>
        )}
      </Async>
    </Page>
  );
}
