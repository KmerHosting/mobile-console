import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Text } from "react-native";

import { StatusPill } from "@/components/service-row";
import { Button, Card, Empty, ErrorView, KeyValue, Loading, Screen, Section } from "@/components/ui";
import { config } from "@/config";
import { useSummary } from "@/hooks/queries";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { canonicalId, kindLabel, serviceKind } from "@/lib/services";
import { font, space, useColors } from "@/theme";

const webPath: Record<string, string> = { domain: "/domains", hosting: "/shared-hosting", reseller: "/reseller-hosting", email: "/email-hosting" };

/** Fallback detail for a service that has no dedicated screen yet. */
export default function ServiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { t, locale } = useI18n();
  const summary = useSummary();

  if (summary.isPending) return <Loading />;
  if (summary.error) return <ErrorView error={summary.error} onRetry={() => summary.refetch()} />;
  const service = summary.data.services.find((item) => canonicalId(item.id) === id || item.id === id);
  if (!service) return <Empty icon="help-circle-outline" title={t("Service not found")} message={t("It may have been cancelled or moved to another account.")} />;
  const kind = serviceKind(service);

  return (
    <Screen>
      <Stack.Screen options={{ title: service.name }} />
      <Card style={{ gap: space.md }}>
        <Text style={[font.h2, { color: colors.text }]}>{service.name}</Text>
        <StatusPill status={service.status} />
        <KeyValue label={t("Type")} value={t(kindLabel[kind])} />
        {service.plan ? <KeyValue label={t("Plan")} value={service.plan} /> : null}
        {service.renewsAt ? <KeyValue label={t("Renews on")} value={formatDate(service.renewsAt, locale)} /> : null}
      </Card>
      {service.features?.length ? (
        <Section title={t("Included")}>
          <Card style={{ gap: space.xs }}>{service.features.map((feature) => <Text key={feature} style={[font.body, { color: colors.text }]}>• {feature}</Text>)}</Card>
        </Section>
      ) : null}
      <Button label={t("Manage on the web dashboard")} icon="open-outline" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(`${config.dashUrl}${webPath[kind] ?? "/"}`)} />
    </Screen>
  );
}
