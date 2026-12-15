import { useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Modal, Text, View } from "react-native";

import { useRun } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Banner, Button, Card, Empty, ErrorView, Field, KeyValue, List, Loading, Progress, Row, Screen, Section, ToggleRow, confirm } from "@/components/ui";
import { config } from "@/config";
import { keys, useEmail, useRenewals } from "@/hooks/queries";
import { product } from "@/lib/api";
import { bytes, formatDate, percent, usd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { sameName } from "@/lib/services";
import type { Mailbox } from "@/lib/types";
import { font, space, useColors } from "@/theme";

const emailApi = (payload: Record<string, unknown>) => product("emails", "api", "/", payload);

export default function EmailDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const run = useRun();
  const client = useQueryClient();
  const email = useEmail();
  const renewals = useRenewals();
  const [passwordFor, setPasswordFor] = useState<Mailbox | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ localPart: "", displayName: "", password: "" });

  if (email.isPending) return <Screen><Loading /></Screen>;
  if (email.isError) return <Screen><ErrorView error={email.error} onRetry={() => void email.refetch()} /></Screen>;
  const service = email.data.services.find((item) => item.id === id);
  if (!service) return <Screen><Empty icon="mail-outline" title={t("Email service not found")} /></Screen>;

  const mailboxes = email.data.mailboxes.filter((mailbox) => mailbox.service_id === id);
  const full = service.mailbox_limit != null && mailboxes.length >= service.mailbox_limit;
  const renewal = (renewals.data?.items ?? []).find((item) => item.source === "email" && sameName(item.name, service.domain_name));
  const scheduled = !!service.cancel_at;
  const reload = () => client.invalidateQueries({ queryKey: keys.email });

  const createMailbox = async () => {
    if (!form.localPart.trim() || form.password.length < 10) return;
    const ok = await run(async () => {
      await emailApi({ action: "create_mailbox", serviceId: id, localPart: form.localPart.trim().toLowerCase(), displayName: form.displayName.trim(), password: form.password });
      await reload();
    }, t("Mailbox created"));
    if (ok) {
      setCreating(false);
      setForm({ localPart: "", displayName: "", password: "" });
    }
  };

  const deleteMailbox = async (mailbox: Mailbox) => {
    if (!(await confirm(t("Delete {email}?", { email: mailbox.email }), t("The mailbox and all its mail are deleted for good."), t("Delete"), t("Cancel"), true))) return;
    await run(async () => { await emailApi({ action: "delete_mailbox", mailboxId: mailbox.id }); await reload(); }, t("Mailbox deleted"));
  };

  const changePassword = async () => {
    if (!passwordFor || form.password.length < 10) return;
    const ok = await run(async () => { await emailApi({ action: "change_mailbox_password", mailboxId: passwordFor.id, password: form.password }); }, t("Password changed"));
    if (ok) {
      setPasswordFor(null);
      setForm({ localPart: "", displayName: "", password: "" });
    }
  };

  const renew = async () => {
    if (!renewal?.renewalPriceUsd) return;
    if (!(await confirm(t("Renew {name}?", { name: service.domain_name }), t("{amount} is taken from your account credit.", { amount: usd(renewal.renewalPriceUsd, locale) }), t("Renew"), t("Cancel")))) return;
    await run(async () => { await emailApi({ action: "renew_service", serviceId: id }); await reload(); await client.invalidateQueries({ queryKey: keys.summary }); }, t("Service renewed"));
  };

  const cancel = async () => {
    if (!(await confirm(t("Cancel at the end of the period?"), t("The service and its mailboxes stay active until {date}, then they are removed.", { date: formatDate(service.renews_at, locale) }), t("Request cancellation"), t("Keep it"), true))) return;
    await run(async () => { await emailApi({ action: "request_service_cancellation", serviceId: id }); await reload(); }, t("Cancellation scheduled"));
  };

  return (
    <Screen refreshing={email.isRefetching} onRefresh={() => void email.refetch()}>
      <Stack.Screen options={{ title: service.domain_name }} />
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md }}>
          <Text style={[font.h2, { color: colors.text, flex: 1 }]} numberOfLines={1}>{service.domain_name}</Text>
          <StatusPill status={service.status} />
        </View>
        <KeyValue label={t("Mailboxes")} value={`${mailboxes.length} / ${service.mailbox_limit ?? "∞"}`} />
        <KeyValue label={t("Storage per mailbox")} value={bytes(service.storage_bytes_per_mailbox)} />
        <Button icon="open-outline" label={t("Open webmail")} onPress={() => WebBrowser.openBrowserAsync(config.webmailUrl)} />
      </Card>
      {scheduled ? <Banner tone="warning" title={t("Cancellation scheduled")} message={t("The service ends on {date}.", { date: formatDate(service.cancel_at, locale) })} /> : null}

      <Section title={t("Mailboxes")} action={!full ? <Text onPress={() => setCreating(true)} style={[font.small, { color: colors.brand, fontWeight: "600" }]}>{t("Add")}</Text> : undefined}>
        {mailboxes.length ? (
          <List>
            {mailboxes.map((mailbox) => (
              <Row
                key={mailbox.id}
                icon="person-circle-outline"
                title={mailbox.email}
                subtitle={
                  <View style={{ gap: 4, marginTop: 2 }}>
                    <Text style={[font.small, { color: colors.textSecondary }]}>{bytes(mailbox.used_bytes)} / {bytes(mailbox.quota_bytes)}</Text>
                    <Progress value={percent(mailbox.used_bytes, mailbox.quota_bytes)} />
                  </View>
                }
                right={
                  <View style={{ flexDirection: "row" }}>
                    <Button compact variant="ghost" icon="key-outline" label="" onPress={() => { setForm({ localPart: "", displayName: "", password: "" }); setPasswordFor(mailbox); }} />
                    <Button compact variant="ghost" icon="trash-outline" label="" onPress={() => deleteMailbox(mailbox)} />
                  </View>
                }
              />
            ))}
          </List>
        ) : <Card><Empty icon="mail-open-outline" title={t("No mailbox yet")} action={<Button label={t("Create a mailbox")} onPress={() => setCreating(true)} />} /></Card>}
      </Section>

      <Section title={t("Billing")}>
        <List>
          <Row icon="calendar-outline" title={t("Renews on {date}", { date: formatDate(service.renews_at, locale) })} subtitle={renewal?.renewalPriceUsd ? usd(renewal.renewalPriceUsd, locale) : undefined} />
          <ToggleRow icon="repeat-outline" title={t("Automatic renewal")} subtitle={t("Paid from your account credit")} value={!!service.auto_renew} disabled={scheduled}
            onChange={async (enabled) => { await run(async () => { await emailApi({ action: "set_service_auto_renew", serviceId: id, enabled }); await reload(); await client.invalidateQueries({ queryKey: keys.renewals }); }, enabled ? t("Automatic renewal on") : t("Automatic renewal off")); }} />
          {renewal?.renewalPriceUsd && !scheduled ? <Row icon="card-outline" title={t("Renew now")} subtitle={t("{amount} from your account credit", { amount: usd(renewal.renewalPriceUsd, locale) })} onPress={() => void renew()} /> : null}
        </List>
      </Section>

      <List>
        <Row icon="sync-outline" title={t("Repair DNS records")} subtitle={t("Sets the MX, SPF and DKIM records again when the domain is with KmerHosting")} onPress={() => void run(async () => { await emailApi({ action: "sync_dns", serviceId: id }); }, t("DNS records updated"))} chevron={false} />
        {scheduled ? (
          <Row icon="arrow-undo-outline" title={t("Keep this service")} subtitle={t("Revoke the scheduled cancellation")} onPress={() => void run(async () => { await emailApi({ action: "revoke_service_cancellation", serviceId: id }); await reload(); }, t("Cancellation revoked"))} chevron={false} />
        ) : <Row icon="close-circle-outline" title={t("Cancel this service")} destructive onPress={() => void cancel()} chevron={false} />}
      </List>

      <Modal visible={creating || !!passwordFor} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setCreating(false); setPasswordFor(null); }}>
        <Screen edges={["top", "bottom"]}>
          <Text style={[font.h2, { color: colors.text }]}>{passwordFor ? t("New password for {email}", { email: passwordFor.email }) : t("New mailbox")}</Text>
          {!passwordFor ? (
            <>
              <Field label={t("Address")} value={form.localPart} onChangeText={(localPart) => setForm({ ...form, localPart })} autoCapitalize="none" autoCorrect={false} hint={`${form.localPart || "contact"}@${service.domain_name}`} />
              <Field label={t("Display name")} value={form.displayName} onChangeText={(displayName) => setForm({ ...form, displayName })} />
            </>
          ) : null}
          <Field label={t("Password")} value={form.password} onChangeText={(password) => setForm({ ...form, password })} secure autoComplete="new-password" hint={t("At least 10 characters.")} />
          <Button label={passwordFor ? t("Change password") : t("Create mailbox")} disabled={form.password.length < 10 || (!passwordFor && !form.localPart.trim())} onPress={passwordFor ? changePassword : createMailbox} />
          <Button variant="ghost" label={t("Cancel")} onPress={() => { setCreating(false); setPasswordFor(null); }} />
        </Screen>
      </Modal>
    </Screen>
  );
}
