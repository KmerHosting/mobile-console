import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useToast } from "@/components/feedback";
import { Banner, Button, Field, Screen, tap } from "@/components/ui";
import { keys } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { font, radius, space, useColors } from "@/theme";

const departments = [
  { recipient: "support@kmerhosting.com", label: "Technical support" },
  { recipient: "billing@kmerhosting.com", label: "Billing" },
  { recipient: "sales@kmerhosting.com", label: "Sales" },
  { recipient: "migrations@kmerhosting.com", label: "Migrations" },
  { recipient: "hello@kmerhosting.com", label: "General" },
];

export default function NewTicket() {
  const router = useRouter();
  const colors = useColors();
  const { t } = useI18n();
  const notify = useToast();
  const client = useQueryClient();
  const [recipient, setRecipient] = useState(departments[0].recipient);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (subject.trim().length < 3) return setError(t("Subject must be at least 3 characters."));
    if (message.trim().length < 10) return setError(t("Message must be at least 10 characters."));
    try {
      const result = await dash<{ ticketId: string; reference?: string }>("/account/support/tickets", { recipient, subject: subject.trim(), message: message.trim(), attachments: [] });
      await client.invalidateQueries({ queryKey: keys.tickets });
      notify("success", t("Request sent"), result.reference ? t("Reference {reference}", { reference: result.reference }) : undefined);
      router.replace(`/support/${encodeURIComponent(result.ticketId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Something went wrong."));
    }
  };

  return (
    <Screen>
      <Text style={[font.small, { color: colors.textSecondary, fontWeight: "600" }]}>{t("Department")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {departments.map((department) => {
          const active = department.recipient === recipient;
          return (
            <Pressable key={department.recipient} onPress={() => { tap(); setRecipient(department.recipient); }} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: active ? colors.brand : colors.border, backgroundColor: active ? colors.brandTint : colors.surface }}>
              <Text style={[font.small, { color: active ? colors.brand : colors.text, fontWeight: "600" }]}>{t(department.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Field label={t("Subject")} value={subject} onChangeText={setSubject} maxLength={200} />
      <Field label={t("Message")} value={message} onChangeText={setMessage} multiline maxLength={10000} style={{ minHeight: 160, textAlignVertical: "top" }} hint={t("Don't send passwords, keys or card details.")} />
      {error ? <Banner tone="danger" title={error} /> : null}
      <Button label={t("Send")} icon="send" onPress={submit} />
    </Screen>
  );
}
