import { useRouter } from "expo-router";

import { StatusPill } from "@/components/service-row";
import { Button, Card, Empty, ErrorView, List, Loading, Row, Screen } from "@/components/ui";
import { useDomains } from "@/hooks/queries";
import { daysUntil, formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function Domains() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const domains = useDomains();
  const rows = [...(domains.data?.domains ?? [])].sort((a, b) => a.domain_name.localeCompare(b.domain_name));

  return (
    <Screen refreshing={domains.isRefetching} onRefresh={() => void domains.refetch()}>
      <Button icon="search" label={t("Find a new domain")} variant="secondary" onPress={() => router.push("/domain/search")} />
      {domains.isPending ? <Loading /> : domains.isError ? <ErrorView error={domains.error} onRetry={() => void domains.refetch()} /> : rows.length ? (
        <List>
          {rows.map((domain) => {
            const days = daysUntil(domain.expires_at);
            return (
              <Row
                key={domain.id}
                icon="at-outline"
                iconTone={days != null && days < 0 ? "danger" : days != null && days <= 30 ? "warning" : "info"}
                title={domain.domain_name}
                subtitle={`${t("Expires {date}", { date: formatDate(domain.expires_at, locale) })}${domain.auto_renew ? ` · ${t("Auto-renew")}` : ""}`}
                right={<StatusPill status={domain.status} />}
                onPress={() => router.push(`/domain/${encodeURIComponent(domain.id)}`)}
              />
            );
          })}
        </List>
      ) : (
        <Card><Empty icon="at-outline" title={t("No domain yet")} message={t("Search for a name and register it in a few steps.")} /></Card>
      )}
    </Screen>
  );
}
