import { useRouter } from "expo-router";
import { Text } from "react-native";

import { StatusPill } from "@/components/service-row";
import { Banner, Button, Card, Inline, List, Row, Screen, Section, Title } from "@/components/ui";
import { useDocuments, useRenewals, useSummary } from "@/hooks/queries";
import { daysUntil, formatDate, usdFromMicros } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

export default function Billing() {
  const router = useRouter();
  const colors = useColors();
  const { t, locale } = useI18n();
  const summary = useSummary();
  const renewals = useRenewals();
  const documents = useDocuments();
  const debt = summary.data?.debt && summary.data.debt.balanceMicros > 0 ? summary.data.debt : null;
  const items = renewals.data?.items ?? [];
  const autoOn = items.filter((item) => item.autoRenew).length;
  const dueSoon = items.filter((item) => {
    const days = daysUntil(item.renewsAt);
    return days != null && days <= 30;
  }).length;

  return (
    <Screen
      edges={["top"]}
      refreshing={summary.isRefetching || renewals.isRefetching || documents.isRefetching}
      onRefresh={() => { void summary.refetch(); void renewals.refetch(); void documents.refetch(); }}
    >
      <Title>{t("Billing")}</Title>
      <Card style={{ gap: space.md }}>
        <Text style={[font.small, { color: colors.textSecondary }]}>{t("Account credit")}</Text>
        <Text style={{ fontSize: 32, fontWeight: "800", color: colors.text }}>{summary.data ? usdFromMicros(summary.data.credit.balanceMicros, locale) : "—"}</Text>
        <Text style={[font.small, { color: colors.textSecondary }]}>{t("Your credit pays renewals and orders across all KmerHosting services.")}</Text>
        <Inline>
          <Button label={t("Add credit")} icon="add" onPress={() => router.push("/topup")} style={{ flex: 1 }} />
        </Inline>
      </Card>
      {debt ? <Banner tone="danger" title={t("Balance due: {amount}", { amount: usdFromMicros(debt.balanceMicros, locale) })} message={debt.dueDate ? t("Due on {date}. Add credit to settle it.", { date: formatDate(debt.dueDate, locale) }) : t("Add credit to settle it.")} /> : null}
      <List>
        <Row icon="refresh-outline" title={t("Renewals")} subtitle={renewals.data ? t("{on} of {total} on automatic renewal · {soon} due within 30 days", { on: autoOn, total: items.length, soon: dueSoon }) : undefined} onPress={() => router.push("/renewals")} />
        <Row icon="document-text-outline" title={t("Invoices and receipts")} subtitle={documents.data ? t("{count} documents", { count: documents.data.length }) : undefined} onPress={() => router.push("/invoices")} />
        <Row icon="swap-vertical-outline" title={t("Credit history")} subtitle={t("Top-ups, purchases and refunds")} onPress={() => router.push("/credit")} />
      </List>
      {documents.data?.length ? (
        <Section title={t("Latest documents")}>
          <List>
            {documents.data.slice(0, 4).map((document) => (
              <Row
                key={document.id}
                icon={document.kind === "receipt" ? "receipt-outline" : "document-outline"}
                title={`${document.number} · ${usdFromMicros(document.amount_usd_micros, locale)}`}
                subtitle={`${formatDate(document.issued_at, locale)}${document.description ? ` · ${document.description}` : ""}`}
                right={<StatusPill status={document.status} />}
                onPress={() => router.push("/invoices")}
                chevron={false}
              />
            ))}
          </List>
        </Section>
      ) : null}
    </Screen>
  );
}
