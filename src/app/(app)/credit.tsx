import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button, Card, Empty, ErrorView, List, Loading, Pill, Row, Screen } from "@/components/ui";
import { useCreditHistory, useSummary } from "@/hooks/queries";
import { formatDateTime, usdFromMicros } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

const types: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "manual_credit", label: "Top-ups" },
  { value: "service_debit", label: "Purchases" },
  { value: "service_refund", label: "Refunds" },
  { value: "adjustment", label: "Adjustments" },
  { value: "reseller_hold", label: "Reseller holds" },
];
const typeLabel: Record<string, string> = {
  manual_credit: "Top-up",
  service_debit: "Purchase",
  service_refund: "Refund",
  adjustment: "Adjustment",
  opening_balance: "Opening balance",
  reseller_hold: "Reseller hold",
  reseller_hold_release: "Hold released",
};
const productLabel: Record<string, string> = { hosting: "Web hosting", domain: "Domains", email: "Email hosting", lxc: "LXC servers", kvm: "KVM servers", account: "Account" };

export default function Credit() {
  const router = useRouter();
  const colors = useColors();
  const { t, locale } = useI18n();
  const [type, setType] = useState("");
  const summary = useSummary();
  const history = useCreditHistory(type);

  return (
    <Screen refreshing={history.isRefetching} onRefresh={() => { void history.refetch(); void summary.refetch(); }}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text style={[font.small, { color: colors.textSecondary }]}>{t("Account credit")}</Text>
          <Text style={[font.h2, { color: colors.text }]}>{summary.data ? usdFromMicros(summary.data.credit.balanceMicros, locale) : "—"}</Text>
        </View>
        <Button label={t("Add credit")} icon="add" compact onPress={() => router.push("/topup")} />
      </Card>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {types.map((option) => (
          <Button key={option.value} label={t(option.label)} compact variant={option.value === type ? "primary" : "secondary"} onPress={() => setType(option.value)} />
        ))}
      </ScrollView>
      {history.isPending ? <Loading /> : history.error ? <ErrorView error={history.error} onRetry={() => history.refetch()} /> : history.data.entries.length === 0 ? (
        <Empty icon="swap-vertical-outline" title={t("No movements yet")} message={t("Top-ups, purchases and refunds appear here.")} />
      ) : (
        <List>
          {history.data.entries.map((entry) => {
            const positive = entry.amountMicros > 0;
            return (
              <Row
                key={entry.id}
                icon={positive ? "arrow-down-outline" : "arrow-up-outline"}
                iconTone={positive ? "success" : "neutral"}
                title={entry.description || t(productLabel[entry.product ?? ""] ?? entry.product ?? typeLabel[entry.type] ?? entry.type)}
                subtitle={`${formatDateTime(entry.createdAt, locale)} · ${t("Balance {amount}", { amount: usdFromMicros(entry.balanceAfterMicros, locale) })}`}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text style={[font.body, { fontWeight: "700", color: positive ? colors.success : colors.text }]}>{positive ? "+" : "−"}{usdFromMicros(Math.abs(entry.amountMicros), locale)}</Text>
                    <Pill label={t(typeLabel[entry.type] ?? entry.type)} tone={positive ? "success" : "neutral"} />
                  </View>
                }
                numberOfLines={2}
              />
            );
          })}
        </List>
      )}
      {history.data && history.data.total > history.data.entries.length ? (
        <Text style={[font.small, { color: colors.textMuted, textAlign: "center" }]}>{t("Showing the latest {count} of {total} movements.", { count: history.data.entries.length, total: history.data.total })}</Text>
      ) : null}
    </Screen>
  );
}
