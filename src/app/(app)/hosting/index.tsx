import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";

import { StatusPill } from "@/components/service-row";
import { Card, Empty, ErrorView, List, Loading, Row, Screen } from "@/components/ui";
import { useHosting } from "@/hooks/queries";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { sameName } from "@/lib/services";

export default function HostingList() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const hosting = useHosting();
  const opened = useRef(false);
  const services = hosting.data?.services ?? [];

  useEffect(() => {
    if (opened.current || !name || !hosting.data) return;
    const matches = hosting.data.services.filter((service) => sameName(service.primary_domain, name) || sameName(service.plan_name, name));
    if (matches.length === 1 || hosting.data.services.length === 1) {
      opened.current = true;
      router.replace(`/hosting/${encodeURIComponent((matches[0] ?? hosting.data.services[0]).id)}`);
    }
  }, [name, hosting.data, router]);

  return (
    <Screen refreshing={hosting.isRefetching} onRefresh={() => void hosting.refetch()}>
      {hosting.isPending ? <Loading /> : hosting.isError ? <ErrorView error={hosting.error} onRetry={() => void hosting.refetch()} /> : services.length ? (
        <List>
          {services.map((service) => (
            <Row
              key={service.id}
              icon={service.reseller ? "people-outline" : "globe-outline"}
              title={service.primary_domain || service.plan_name}
              subtitle={[service.plan_name, service.control_panel === "cpanel" ? "cPanel" : "DirectAdmin", service.renews_at ? t("Renews {date}", { date: formatDate(service.renews_at, locale) }) : null].filter(Boolean).join(" · ")}
              right={<StatusPill status={service.status} />}
              onPress={() => router.push(`/hosting/${encodeURIComponent(service.id)}`)}
            />
          ))}
        </List>
      ) : <Card><Empty icon="globe-outline" title={t("No hosting yet")} message={t("Order shared or reseller hosting from the web dashboard.")} /></Card>}
    </Screen>
  );
}
