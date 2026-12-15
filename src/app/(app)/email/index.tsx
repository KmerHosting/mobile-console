import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";

import { StatusPill } from "@/components/service-row";
import { Card, Empty, ErrorView, List, Loading, Row, Screen } from "@/components/ui";
import { useEmail } from "@/hooks/queries";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { sameName } from "@/lib/services";

export default function EmailList() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const email = useEmail();
  const opened = useRef(false);
  const services = email.data?.services ?? [];

  useEffect(() => {
    if (opened.current || !name || !email.data) return;
    const match = email.data.services.find((service) => sameName(service.domain_name, name)) ?? (email.data.services.length === 1 ? email.data.services[0] : undefined);
    if (match) {
      opened.current = true;
      router.replace(`/email/${encodeURIComponent(match.id)}`);
    }
  }, [name, email.data, router]);

  return (
    <Screen refreshing={email.isRefetching} onRefresh={() => void email.refetch()}>
      {email.isPending ? <Loading /> : email.isError ? <ErrorView error={email.error} onRetry={() => void email.refetch()} /> : services.length ? (
        <List>
          {services.map((service) => {
            const count = (email.data?.mailboxes ?? []).filter((mailbox) => mailbox.service_id === service.id).length;
            return (
              <Row
                key={service.id}
                icon="mail-outline"
                title={service.domain_name}
                subtitle={`${t("{count} of {limit} mailboxes", { count, limit: service.mailbox_limit ?? "∞" })}${service.renews_at ? ` · ${t("Renews {date}", { date: formatDate(service.renews_at, locale) })}` : ""}`}
                right={<StatusPill status={service.status} />}
                onPress={() => router.push(`/email/${encodeURIComponent(service.id)}`)}
              />
            );
          })}
        </List>
      ) : <Card><Empty icon="mail-outline" title={t("No email hosting yet")} message={t("Order professional email from the web dashboard.")} /></Card>}
    </Screen>
  );
}
