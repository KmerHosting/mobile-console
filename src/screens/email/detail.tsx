import { useParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { confirm, run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Banner, Button, Card, Empty, Field, KeyValue, List, Page, Progress, Row, Section, Sheet, ToggleRow } from "../../components/ui.tsx";
import { product } from "../../lib/api.ts";
import { useEmail, useRenewals } from "../../lib/data.ts";
import { bytes, formatDate, percent, usd } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { invalidate } from "../../lib/query.ts";
import { sameName } from "../../lib/services.ts";
import type { Mailbox } from "../../lib/types.ts";

const emailApi = (payload: Record<string, unknown>) => product("emails", "api", "/", payload);
const emptyForm = { localPart: "", displayName: "", password: "" };

export default function EmailDetail() {
  const params = useParams<{ id: string }>();
  const id = () => params.id;
  const email = useEmail();
  const renewals = useRenewals();
  const [passwordFor, setPasswordFor] = createSignal<Mailbox | null>(null);
  const [creating, setCreating] = createSignal(false);
  const [form, setForm] = createSignal({ ...emptyForm });
  const service = () => email.data()?.services.find((item) => item.id === id());
  const reload = () => invalidate("email");
  const closeSheet = () => { setCreating(false); setPasswordFor(null); setForm({ ...emptyForm }); };
  const edit = (patch: Partial<typeof emptyForm>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <Page title={service()?.domain_name ?? t("Email hosting")} back onRefresh={() => email.refetch()}>
      <Async query={email}>
        {(data) => (
          <Show when={service()} fallback={<Empty icon="mail" title={t("Email service not found")} />}>
            {(current) => {
              const mailboxes = () => data.mailboxes.filter((mailbox) => mailbox.service_id === id());
              const full = () => current().mailbox_limit != null && mailboxes().length >= current().mailbox_limit!;
              const renewal = () => (renewals.data()?.items ?? []).find((item) => item.source === "email" && sameName(item.name, current().domain_name));
              const scheduled = () => !!current().cancel_at;

              const deleteMailbox = async (mailbox: Mailbox) => {
                if (!(await confirm(t("Delete {email}?", { email: mailbox.email }), t("The mailbox and all its mail are deleted for good."), t("Delete"), t("Cancel"), true))) return;
                await run(async () => { await emailApi({ action: "delete_mailbox", mailboxId: mailbox.id }); await reload(); }, t("Mailbox deleted"));
              };

              const renew = async () => {
                const price = renewal()?.renewalPriceUsd;
                if (!price) return;
                if (!(await confirm(t("Renew {name}?", { name: current().domain_name }), t("{amount} is taken from your account credit.", { amount: usd(price, locale()) }), t("Renew"), t("Cancel")))) return;
                await run(async () => { await emailApi({ action: "renew_service", serviceId: id() }); await Promise.all([reload(), invalidate("summary", "renewals")]); }, t("Service renewed"));
              };

              const cancel = async () => {
                if (!(await confirm(t("Cancel at the end of the period?"), t("The service and its mailboxes stay active until {date}, then they are removed.", { date: formatDate(current().renews_at, locale()) }), t("Request cancellation"), t("Keep it"), true))) return;
                await run(async () => { await emailApi({ action: "request_service_cancellation", serviceId: id() }); await reload(); }, t("Cancellation scheduled"));
              };

              return (
                <>
                  <Card class="stack">
                    <div class="inline between">
                      <strong class="card-title ellipsis grow">{current().domain_name}</strong>
                      <StatusPill status={current().status} />
                    </div>
                    <KeyValue label={t("Mailboxes")} value={`${mailboxes().length} / ${current().mailbox_limit ?? "∞"}`} />
                    <KeyValue label={t("Storage per mailbox")} value={bytes(current().storage_bytes_per_mailbox)} />
                    <Button icon="open" label={t("Open webmail")} onClick={() => openExternal("https://mail.kmerhosting.com")} />
                  </Card>
                  <Show when={scheduled()}><Banner tone="warning" title={t("Cancellation scheduled")} message={t("The service ends on {date}.", { date: formatDate(current().cancel_at, locale()) })} /></Show>

                  <Section title={t("Mailboxes")} action={<Show when={!full()}><button class="link small" onClick={() => setCreating(true)}>{t("Add")}</button></Show>}>
                    <Show when={mailboxes().length} fallback={<Card><Empty icon="mail-open" title={t("No mailbox yet")} action={<Button block={false} label={t("Create a mailbox")} onClick={() => setCreating(true)} />} /></Card>}>
                      <List>
                        <For each={mailboxes()}>
                          {(mailbox) => (
                            <Row
                              icon="person-circle"
                              title={mailbox.email}
                              subtitle={<span class="stack-tight"><span>{bytes(mailbox.used_bytes)} / {bytes(mailbox.quota_bytes)}</span><Progress value={percent(mailbox.used_bytes, mailbox.quota_bytes)} /></span>}
                              right={
                                <span class="inline tight">
                                  <Button compact block={false} variant="ghost" icon="key" label="" onClick={() => { setForm({ ...emptyForm }); setPasswordFor(mailbox); }} />
                                  <Button compact block={false} variant="ghost" icon="trash" label="" onClick={() => deleteMailbox(mailbox)} />
                                </span>
                              }
                            />
                          )}
                        </For>
                      </List>
                    </Show>
                  </Section>

                  <Section title={t("Billing")}>
                    <List>
                      <Row icon="calendar" title={t("Renews on {date}", { date: formatDate(current().renews_at, locale()) })} subtitle={renewal()?.renewalPriceUsd ? usd(renewal()!.renewalPriceUsd, locale()) : undefined} />
                      <ToggleRow icon="repeat" title={t("Automatic renewal")} subtitle={t("Paid from your account credit")} value={!!current().auto_renew} disabled={scheduled()}
                        onChange={(enabled) => run(async () => { await emailApi({ action: "set_service_auto_renew", serviceId: id(), enabled }); await Promise.all([reload(), invalidate("renewals")]); }, enabled ? t("Automatic renewal on") : t("Automatic renewal off"))} />
                      <Show when={renewal()?.renewalPriceUsd && !scheduled()}>
                        <Row icon="wallet" title={t("Renew now")} subtitle={t("{amount} from your account credit", { amount: usd(renewal()!.renewalPriceUsd, locale()) })} onClick={() => void renew()} />
                      </Show>
                    </List>
                  </Section>

                  <List>
                    <Row icon="refresh" title={t("Repair DNS records")} subtitle={t("Sets the MX, SPF and DKIM records again when the domain is with KmerHosting")} onClick={() => void run(async () => { await emailApi({ action: "sync_dns", serviceId: id() }); }, t("DNS records updated"))} chevron={false} />
                    <Show when={scheduled()} fallback={<Row icon="close-circle" title={t("Cancel this service")} destructive onClick={() => void cancel()} chevron={false} />}>
                      <Row icon="undo" title={t("Keep this service")} subtitle={t("Revoke the scheduled cancellation")} onClick={() => void run(async () => { await emailApi({ action: "revoke_service_cancellation", serviceId: id() }); await reload(); }, t("Cancellation revoked"))} chevron={false} />
                    </Show>
                  </List>

                  <Sheet open={creating() || !!passwordFor()} onClose={closeSheet} title={passwordFor() ? t("New password for {email}", { email: passwordFor()!.email }) : t("New mailbox")}>
                    <form class="stack" onSubmit={(event) => event.preventDefault()}>
                      <Show when={!passwordFor()}>
                        <Field label={t("Address")} value={form().localPart} onValue={(localPart) => edit({ localPart })} autocapitalize="none" autocorrect="off" hint={`${form().localPart || "contact"}@${current().domain_name}`} />
                        <Field label={t("Display name")} value={form().displayName} onValue={(displayName) => edit({ displayName })} />
                      </Show>
                      <Field label={t("Password")} value={form().password} onValue={(password) => edit({ password })} secure autocomplete="new-password" hint={t("At least 10 characters.")} />
                      <Button
                        label={passwordFor() ? t("Change password") : t("Create mailbox")}
                        disabled={form().password.length < 10 || (!passwordFor() && !form().localPart.trim())}
                        onClick={async () => {
                          const target = passwordFor();
                          const values = form();
                          const ok = target
                            ? await run(() => emailApi({ action: "change_mailbox_password", mailboxId: target.id, password: values.password }), t("Password changed"))
                            : await run(async () => {
                                await emailApi({ action: "create_mailbox", serviceId: id(), localPart: values.localPart.trim().toLowerCase(), displayName: values.displayName.trim(), password: values.password });
                                await reload();
                              }, t("Mailbox created"));
                          if (ok) closeSheet();
                        }}
                      />
                      <Button variant="ghost" label={t("Cancel")} onClick={closeSheet} />
                    </form>
                  </Sheet>
                </>
              );
            }}
          </Show>
        )}
      </Async>
    </Page>
  );
}
