import { useParams } from "@solidjs/router";
import { createEffect, createSignal, For, Show } from "solid-js";

import { confirm, run } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Button, Card, Empty, Field, KeyValue, List, Page, Row, Section, Segmented, Sheet, ToggleRow } from "../../components/ui.tsx";
import { product } from "../../lib/api.ts";
import { useDns, useDomains } from "../../lib/data.ts";
import { formatDate } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";
import type { DnsRecord } from "../../lib/types.ts";

const recordTypes = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV", "CAA"] as const;
type Draft = { id: string | null; type: string; name: string; contents: string; ttl: string };

export default function DomainDetail() {
  const params = useParams<{ id: string }>();
  const id = () => params.id;
  const domains = useDomains();
  const dns = useDns(id);
  const [tab, setTab] = createSignal<"overview" | "dns">("overview");
  const [nameservers, setNameservers] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal<Draft | null>(null);

  const domain = () => domains.data()?.domains.find((row) => row.id === id());
  createEffect(() => {
    const current = domain();
    if (current && nameservers() === null) setNameservers(current.nameservers.join("\n"));
  });

  const base = () => `/domains/${encodeURIComponent(id())}`;
  const reload = () => invalidate("domains");
  const toggle = (service: string, path: string, label: () => string) => (enabled: boolean) =>
    run(async () => { await product("domain", service, `${base()}${path}`, { enabled }, "PUT"); await reload(); }, label());

  const saveNameservers = async () => {
    const values = (nameservers() ?? "").split(/[\s,]+/).map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (values.length < 2) return run(async () => { throw new Error("Enter at least two nameservers."); });
    if (!(await confirm(t("Change the nameservers?"), t("Websites and email follow the new nameservers within a few hours. A wrong value can take the domain offline."), t("Save"), t("Cancel")))) return;
    await run(async () => { await product("domain", "dns", `${base()}/nameservers`, { nameservers: values }, "PUT"); await reload(); }, t("Nameservers updated"));
  };

  const saveRecord = async () => {
    const current = draft();
    if (!current) return;
    const contents = current.contents.split("\n").map((value) => value.trim()).filter(Boolean);
    if (!contents.length) return run(async () => { throw new Error("Enter a value for the record."); });
    const payload = { type: current.type, name: current.name.trim() || "@", contents, ttl: Number(current.ttl) || 3600 };
    const ok = await run(async () => {
      if (current.id) await product("domain", "dns", `${base()}/dns/${encodeURIComponent(current.id)}`, payload, "PUT");
      else await product("domain", "dns", `${base()}/dns`, payload, "POST");
      await invalidate(`domains:${id()}:dns`);
    }, current.id ? t("Record updated") : t("Record added"));
    if (ok) setDraft(null);
  };

  const deleteRecord = async (record: DnsRecord) => {
    if (!(await confirm(t("Delete this {type} record?", { type: record.type }), `${record.name} → ${record.contents.join(", ")}`, t("Delete"), t("Cancel"), true))) return;
    await run(async () => { await product("domain", "dns", `${base()}/dns/${encodeURIComponent(record.id)}`, {}, "DELETE"); await invalidate(`domains:${id()}:dns`); }, t("Record deleted"));
  };

  const edit = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  return (
    <Page title={domain()?.domain_name ?? t("Domain")} back onRefresh={() => Promise.all([domains.refetch(), dns.refetch()])}>
      <Async query={domains}>
        {() => (
          <Show when={domain()} fallback={<Empty icon="at" title={t("Domain not found")} message={t("It may belong to another account or be managed by our team.")} />}>
            {(current) => (
              <>
                <Card class="stack-tight">
                  <div class="inline between">
                    <strong class="card-title ellipsis grow">{current().domain_name}</strong>
                    <StatusPill status={current().status} />
                  </div>
                  <KeyValue label={t("Expires")} value={formatDate(current().expires_at, locale())} />
                  <KeyValue label={t("Registered")} value={formatDate(current().registered_at, locale())} />
                </Card>
                <Segmented value={tab()} onChange={setTab} options={[{ value: "overview", label: t("Settings") }, { value: "dns", label: t("DNS records") }]} />

                <Show when={tab() === "overview"}>
                  <List>
                    <ToggleRow icon="repeat" title={t("Automatic renewal")} subtitle={t("Paid from your account credit")} value={current().auto_renew} onChange={toggle("api", "/auto-renew", () => (current().auto_renew ? t("Automatic renewal off") : t("Automatic renewal on")))} />
                    <ToggleRow icon="lock" title={t("Transfer lock")} subtitle={t("Blocks transfers to another registrar")} value={current().locked} onChange={toggle("customer", "/lock", () => t("Saved"))} />
                    <ToggleRow icon="eye-off" title={t("WHOIS privacy")} subtitle={t("Hides your contact details from public lookups")} value={current().privacy_enabled} onChange={toggle("customer", "/privacy", () => t("Saved"))} />
                  </List>
                  <Section title={t("Nameservers")}>
                    <Card class="stack">
                      <Field value={nameservers() ?? ""} onValue={setNameservers} multiline rows={4} autocapitalize="none" autocorrect="off" hint={t("One per line, at least two.")} />
                      <Button variant="secondary" label={t("Save nameservers")} disabled={(nameservers() ?? "") === current().nameservers.join("\n")} onClick={saveNameservers} />
                    </Card>
                  </Section>
                  <List>
                    <Row icon="refresh" title={t("Sync with the registry")} subtitle={current().last_synced_at ? t("Last synced {date}", { date: formatDate(current().last_synced_at, locale()) }) : undefined} onClick={() => void run(async () => { await product("domain", "customer", `${base()}/sync`, {}, "POST"); await reload(); }, t("Domain synced"))} chevron={false} />
                  </List>
                </Show>

                <Show when={tab() === "dns"}>
                  <Button icon="add" label={t("Add a record")} onClick={() => setDraft({ id: null, type: "A", name: "@", contents: "", ttl: "3600" })} />
                  <Async query={dns}>
                    {(data) => (
                      <Show when={(data.records ?? []).length} fallback={<Card><Empty icon="list" title={t("No DNS records")} /></Card>}>
                        <List>
                          <For each={data.records}>
                            {(record) => (
                              <Row
                                title={<><span class="brand-text">{record.type}</span>  {record.name}</>}
                                subtitle={<span class="mono pre">{record.contents.join("\n")}</span>}
                                right={<Button compact block={false} variant="ghost" icon="trash" label="" onClick={() => deleteRecord(record)} />}
                                onClick={() => setDraft({ id: record.id, type: record.type, name: record.name, contents: record.contents.join("\n"), ttl: String(record.ttl) })}
                                chevron={false}
                              />
                            )}
                          </For>
                        </List>
                      </Show>
                    )}
                  </Async>
                  <Button variant="ghost" label={t("Sync DNS with the registry")} onClick={() => run(async () => { await product("domain", "dns", `${base()}/dns/sync`, {}, "POST"); await dns.refetch(); }, t("DNS synced"))} />
                </Show>
              </>
            )}
          </Show>
        )}
      </Async>

      <Sheet open={!!draft()} onClose={() => setDraft(null)} title={draft()?.id ? t("Edit record") : t("New record")}>
        <Show when={draft()}>
          {(current) => (
            <form class="stack" onSubmit={(event) => event.preventDefault()}>
              <div class="inline wrap">
                <For each={recordTypes}>{(type) => <Button compact block={false} variant={current().type === type ? "primary" : "secondary"} label={type} disabled={!!current().id} onClick={() => edit({ type })} />}</For>
              </div>
              <Field label={t("Name")} value={current().name} onValue={(name) => edit({ name })} autocapitalize="none" autocorrect="off" hint={t("@ for the domain itself, or a subdomain like www.")} />
              <Field label={t("Value")} value={current().contents} onValue={(contents) => edit({ contents })} autocapitalize="none" autocorrect="off" multiline rows={3} hint={current().type === "MX" ? t("Priority then host, e.g. 10 mail.example.com") : t("One value per line.")} />
              <Field label="TTL" value={current().ttl} onValue={(ttl) => edit({ ttl: ttl.replace(/\D/g, "") })} inputMode="numeric" />
              <Button label={t("Save")} onClick={saveRecord} />
              <Button variant="ghost" label={t("Cancel")} onClick={() => setDraft(null)} />
            </form>
          )}
        </Show>
      </Sheet>
    </Page>
  );
}
