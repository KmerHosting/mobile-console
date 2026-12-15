import { useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";

import { useRun } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Button, Card, ErrorView, Field, Inline, Loading, Screen, confirm } from "@/components/ui";
import { keys, useTicket } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, radius, space, useColors } from "@/theme";

export default function Ticket() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const run = useRun();
  const client = useQueryClient();
  const thread = useTicket(id);
  const [reply, setReply] = useState("");

  if (thread.isPending) return <Screen><Loading /></Screen>;
  if (thread.isError) return <Screen><ErrorView error={thread.error} onRetry={() => void thread.refetch()} /></Screen>;
  const { ticket, messages } = thread.data;
  const closed = ticket.status === "closed";

  const update = (next: unknown) => {
    client.setQueryData(keys.ticket(id), next);
    void client.invalidateQueries({ queryKey: keys.tickets });
  };

  const send = async () => {
    if (reply.trim().length < 2) return;
    await run(async () => {
      update(await dash("/account/support/reply", { ticketId: id, message: reply.trim(), attachments: [] }));
      setReply("");
    }, t("Reply sent"));
  };

  const close = async () => {
    if (!(await confirm(t("Close this ticket?"), t("You can still open a new ticket later."), t("Close"), t("Cancel")))) return;
    await run(async () => update(await dash("/account/support/close", { ticketId: id })), t("Ticket closed"));
  };

  const rate = (rating: "up" | "down") => run(async () => update(await dash("/account/support/rate", { ticketId: id, rating, comment: "" })), t("Thanks for your feedback"));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Screen refreshing={thread.isRefetching} onRefresh={() => void thread.refetch()}>
        <Stack.Screen options={{ title: `#${ticket.reference}` }} />
        <View style={{ gap: 6 }}>
          <Text style={[font.h2, { color: colors.text }]}>{ticket.subject}</Text>
          <Inline><StatusPill status={ticket.status} /><Text style={[font.small, { color: colors.textSecondary }]}>{ticket.department}</Text></Inline>
        </View>
        {messages.map((message) => {
          const mine = message.author === "customer";
          return (
            <View key={message.id} style={{ alignItems: mine ? "flex-end" : "flex-start" }}>
              <View style={{ maxWidth: "88%", backgroundColor: mine ? colors.brand : colors.surface, borderColor: colors.border, borderWidth: mine ? 0 : 1, borderRadius: radius.lg, padding: space.md, gap: 6 }}>
                {!mine ? <Text style={[font.tiny, { color: colors.brand }]}>{message.authorName || t("KmerHosting support")}</Text> : null}
                <Text selectable style={[font.body, { color: mine ? colors.onBrand : colors.text }]}>{message.body}</Text>
                {message.attachments.length ? <Text style={[font.small, { color: mine ? colors.onBrand : colors.textSecondary }]}>📎 {message.attachments.map((file) => file.name).join(", ")}</Text> : null}
              </View>
              <Text style={[font.small, { color: colors.textMuted, marginTop: 4 }]}>{formatDateTime(message.createdAt, locale)}</Text>
            </View>
          );
        })}
        {ticket.status === "answered" || closed ? (
          <Card style={{ gap: space.sm }}>
            <Text style={[font.small, { color: colors.textSecondary }]}>{t("Was this answer helpful?")}</Text>
            <Inline>
              <Button compact variant={ticket.rating === "up" ? "primary" : "secondary"} icon="thumbs-up-outline" label={t("Yes")} onPress={() => rate("up")} />
              <Button compact variant={ticket.rating === "down" ? "primary" : "secondary"} icon="thumbs-down-outline" label={t("No")} onPress={() => rate("down")} />
            </Inline>
          </Card>
        ) : null}
        {!closed ? (
          <View style={{ gap: space.sm }}>
            <Field value={reply} onChangeText={setReply} placeholder={t("Write a reply")} multiline style={{ minHeight: 90, textAlignVertical: "top" }} />
            <Button icon="send" label={t("Send reply")} disabled={reply.trim().length < 2} onPress={send} />
            <Button variant="ghost" label={t("Close the ticket")} onPress={close} />
          </View>
        ) : (
          <Text style={[font.small, { color: colors.textSecondary, textAlign: "center" }]}>{t("This ticket is closed.")}</Text>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
