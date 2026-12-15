import { useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Text, View } from "react-native";

import { useRun } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Button, Card, Empty, ErrorView, Field, KeyValue, List, Loading, Row, Screen, Section, Segmented, ToggleRow, confirm } from "@/components/ui";
import { keys, useDns, useDomains } from "@/hooks/queries";
import { product } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { DnsRecord } from "@/lib/types";
import { font, space, useColors } from "@/theme";

const recordTypes = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV", "CAA"] as const;
type Draft = { id: string | null; type: string; name: string; contents: string; ttl: string };

export default function DomainDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const run = useRun();
  const client = useQueryClient();
  const domains = useDomains();
  const dns = useDns(id);
  const [tab, setTab] = useState<"overview" | "dns">("overview");
  const [nameservers, setNameservers] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const domain = domains.data?.domains.find((row) => row.id === id);
  useEffect(() => {
    if (domain && nameservers === null) setNameservers(domain.nameservers.join("\n"));
  }, [domain, nameservers]);

  if (domains.isPending) return <Screen><Loading /></Screen>;
  if (domains.isError) return <Screen><ErrorView error={domains.error} onRetry={() => void domains.refetch()} /></Screen>;
  if (!domain) return <Screen><Empty icon="at-outline" title={t("Domain not found")} message={t("It may belong to another account or be managed by our team.")} /></Screen>;

  const base = `/domains/${encodeURIComponent(id)}`;
  const reload = () => client.invalidateQueries({ queryKey: keys.domains });
  const toggle = (service: string, path: string, label: string) => async (enabled: boolean) => {
    await run(async () => { await product("domain", service, `${base}${path}`, { enabled }, "PUT"); await reload(); }, label);
  };

  const saveNameservers = async () => {
    const values = (nameservers ?? "").split(/[\s,]+/).map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (values.length < 2) return run(async () => { throw new Error("Enter at least two nameservers."); });
    if (!(await confirm(t("Change the nameservers?"), t("Websites and email follow the new nameservers within a few hours. A wrong value can take the domain offline."), t("Save"), t("Cancel")))) return;
    await run(async () => { await product("domain", "dns", `${base}/nameservers`, { nameservers: values }, "PUT"); await reload(); }, t("Nameservers updated"));
  };

  const saveRecord = async () => {
    if (!draft) return;
    const contents = draft.contents.split("\n").map((value) => value.trim()).filter(Boolean);
    if (!contents.length) return run(async () => { throw new Error("Enter a value for the record."); });
    const payload = { type: draft.type, name: draft.name.trim() || "@", contents, ttl: Number(draft.ttl) || 3600 };
    const ok = await run(async () => {
      if (draft.id) await product("domain", "dns", `${base}/dns/${encodeURIComponent(draft.id)}`, payload, "PUT");
      else await product("domain", "dns", `${base}/dns`, payload, "POST");
      await client.invalidateQueries({ queryKey: keys.dns(id) });
    }, draft.id ? t("Record updated") : t("Record added"));
    if (ok) setDraft(null);
  };

  const deleteRecord = async (record: DnsRecord) => {
    if (!(await confirm(t("Delete this {type} record?", { type: record.type }), `${record.name} → ${record.contents.join(", ")}`, t("Delete"), t("Cancel"), true))) return;
    await run(async () => { await product("domain", "dns", `${base}/dns/${encodeURIComponent(record.id)}`, {}, "DELETE"); await client.invalidateQueries({ queryKey: keys.dns(id) }); }, t("Record deleted"));
  };

  const records = dns.data?.records ?? [];

  return (
    <Screen refreshing={domains.isRefetching || dns.isRefetching} onRefresh={() => { void domains.refetch(); void dns.refetch(); }}>
      <Stack.Screen options={{ title: domain.domain_name }} />
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md }}>
          <Text style={[font.h2, { color: colors.text, flex: 1 }]} numberOfLines={1}>{domain.domain_name}</Text>
          <StatusPill status={domain.status} />
        </View>
        <KeyValue label={t("Expires")} value={formatDate(domain.expires_at, locale)} />
        <KeyValue label={t("Registered")} value={formatDate(domain.registered_at, locale)} />
      </Card>
      <Segmented value={tab} onChange={setTab} options={[{ value: "overview", label: t("Settings") }, { value: "dns", label: t("DNS records") }]} />

      {tab === "overview" ? (
        <>
          <List>
            <ToggleRow icon="repeat-outline" title={t("Automatic renewal")} subtitle={t("Paid from your account credit")} value={domain.auto_renew} onChange={toggle("api", "/auto-renew", domain.auto_renew ? t("Automatic renewal off") : t("Automatic renewal on"))} />
            <ToggleRow icon="lock-closed-outline" title={t("Transfer lock")} subtitle={t("Blocks transfers to another registrar")} value={domain.locked} onChange={toggle("customer", "/lock", t("Saved"))} />
            <ToggleRow icon="eye-off-outline" title={t("WHOIS privacy")} subtitle={t("Hides your contact details from public lookups")} value={domain.privacy_enabled} onChange={toggle("customer", "/privacy", t("Saved"))} />
          </List>
          <Section title={t("Nameservers")}>
            <Card style={{ gap: space.md }}>
              <Field value={nameservers ?? ""} onChangeText={setNameservers} multiline autoCapitalize="none" autoCorrect={false} hint={t("One per line, at least two.")} style={{ minHeight: 90, textAlignVertical: "top" }} />
              <Button variant="secondary" label={t("Save nameservers")} disabled={(nameservers ?? "") === domain.nameservers.join("\n")} onPress={saveNameservers} />
            </Card>
          </Section>
          <List>
            <Row icon="sync-outline" title={t("Sync with the registry")} subtitle={domain.last_synced_at ? t("Last synced {date}", { date: formatDate(domain.last_synced_at, locale) }) : undefined} onPress={() => void run(async () => { await product("domain", "customer", `${base}/sync`, {}, "POST"); await reload(); }, t("Domain synced"))} chevron={false} />
          </List>
        </>
      ) : (
        <>
          <Button icon="add" label={t("Add a record")} onPress={() => setDraft({ id: null, type: "A", name: "@", contents: "", ttl: "3600" })} />
          {dns.isPending ? <Loading /> : dns.isError ? <ErrorView error={dns.error} onRetry={() => void dns.refetch()} /> : records.length ? (
            <List>
              {records.map((record) => (
                <Row
                  key={record.id}
                  title={<Text style={[font.body, { color: colors.text, fontWeight: "600" }]} numberOfLines={1}><Text style={{ color: colors.brand }}>{record.type}</Text>  {record.name}</Text>}
                  subtitle={<Text style={[font.mono, { color: colors.textSecondary }]} numberOfLines={3}>{record.contents.join("\n")}</Text>}
                  right={<Button compact variant="ghost" icon="trash-outline" label="" onPress={() => deleteRecord(record)} />}
                  onPress={() => setDraft({ id: record.id, type: record.type, name: record.name, contents: record.contents.join("\n"), ttl: String(record.ttl) })}
                  chevron={false}
                />
              ))}
            </List>
          ) : <Card><Empty icon="list-outline" title={t("No DNS records")} /></Card>}
          <Button variant="ghost" label={t("Sync DNS with the registry")} onPress={() => run(async () => { await product("domain", "dns", `${base}/dns/sync`, {}, "POST"); await dns.refetch(); }, t("DNS synced"))} />
        </>
      )}

      <Modal visible={!!draft} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDraft(null)}>
        {draft ? (
          <Screen edges={["top", "bottom"]}>
            <Text style={[font.h2, { color: colors.text }]}>{draft.id ? t("Edit record") : t("New record")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {recordTypes.map((type) => (
                <Button key={type} compact variant={draft.type === type ? "primary" : "secondary"} label={type} disabled={!!draft.id} onPress={() => setDraft({ ...draft, type })} />
              ))}
            </View>
            <Field label={t("Name")} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} autoCapitalize="none" autoCorrect={false} hint={t("@ for the domain itself, or a subdomain like www.")} />
            <Field label={t("Value")} value={draft.contents} onChangeText={(contents) => setDraft({ ...draft, contents })} autoCapitalize="none" autoCorrect={false} multiline style={{ minHeight: 80, textAlignVertical: "top" }} hint={draft.type === "MX" ? t("Priority then host, e.g. 10 mail.example.com") : t("One value per line.")} />
            <Field label="TTL" value={draft.ttl} onChangeText={(ttl) => setDraft({ ...draft, ttl: ttl.replace(/\D/g, "") })} keyboardType="number-pad" />
            <Button label={t("Save")} onPress={saveRecord} />
            <Button variant="ghost" label={t("Cancel")} onPress={() => setDraft(null)} />
          </Screen>
        ) : null}
      </Modal>
    </Screen>
  );
}
