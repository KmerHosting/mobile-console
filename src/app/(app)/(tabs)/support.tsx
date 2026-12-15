import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { View } from "react-native";

import { StatusPill } from "@/components/service-row";
import { Button, Card, Empty, ErrorView, List, Loading, Row, Screen, Section, Title } from "@/components/ui";
import { config } from "@/config";
import { useTickets } from "@/hooks/queries";
import { relativeTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { space } from "@/theme";

export default function Support() {
  const router = useRouter();
  const { t, language } = useI18n();
  const tickets = useTickets();
  const list = tickets.data ?? [];
  const open = list.filter((ticket) => ticket.status !== "closed");
  const closed = list.filter((ticket) => ticket.status === "closed");

  const ticketRow = (ticket: (typeof list)[number]) => (
    <Row
      key={ticket.id}
      icon={ticket.lastReplyBy === "staff" && ticket.status === "answered" ? "chatbubble" : "chatbubble-outline"}
      iconTone={ticket.status === "answered" ? "success" : "info"}
      title={ticket.subject}
      subtitle={`#${ticket.reference} · ${relativeTime(ticket.lastReplyAt || ticket.updatedAt, language)}`}
      right={<StatusPill status={ticket.status} />}
      onPress={() => router.push(`/support/${encodeURIComponent(ticket.id)}`)}
    />
  );

  return (
    <Screen edges={["top"]} refreshing={tickets.isRefetching} onRefresh={() => void tickets.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <Title>{t("Support")}</Title>
        <Button compact icon="create-outline" label={t("New ticket")} onPress={() => router.push("/support/new")} style={{ marginBottom: space.sm }} />
      </View>
      {tickets.isPending ? <Loading /> : tickets.isError ? <ErrorView error={tickets.error} onRetry={() => void tickets.refetch()} /> : list.length ? (
        <>
          {open.length ? <Section title={t("Open")}><List>{open.map(ticketRow)}</List></Section> : null}
          {closed.length ? <Section title={t("Closed")}><List>{closed.slice(0, 20).map(ticketRow)}</List></Section> : null}
        </>
      ) : (
        <Card>
          <Empty icon="chatbubbles-outline" title={t("No tickets yet")} message={t("Our team answers questions about billing, servers, domains and migrations.")} action={<Button label={t("Contact support")} onPress={() => router.push("/support/new")} />} />
        </Card>
      )}
      <Section title={t("Other ways to reach us")}>
        <List>
          <Row icon="mail-outline" title={config.supportEmail} subtitle={t("Write to us by email")} onPress={() => void Linking.openURL(`mailto:${config.supportEmail}`)} />
          <Row icon="globe-outline" title={t("Help center")} subtitle="kmerhosting.com" onPress={() => void Linking.openURL(config.websiteUrl)} />
        </List>
      </Section>
    </Screen>
  );
}
