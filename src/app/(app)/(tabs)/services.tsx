import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { ServiceRow } from "@/components/service-row";
import { Button, Card, Empty, ErrorView, Field, List, Loading, Screen, Section, Segmented, Title } from "@/components/ui";
import { useSummary } from "@/hooks/queries";
import { useI18n } from "@/lib/i18n";
import { kindLabel, kindOrder, serviceKind, type ServiceKind } from "@/lib/services";
import { font, space, useColors } from "@/theme";

type Filter = "all" | "servers" | "web" | "domains" | "email";
const filterKinds: Record<Filter, ServiceKind[]> = {
  all: kindOrder,
  servers: ["lxc", "kvm"],
  web: ["hosting", "reseller"],
  domains: ["domain"],
  email: ["email"],
};

export default function Services() {
  const router = useRouter();
  const colors = useColors();
  const { t } = useI18n();
  const summary = useSummary();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const services = summary.data?.services ?? [];
    const needle = query.trim().toLowerCase();
    const visible = services.filter((service) =>
      filterKinds[filter].includes(serviceKind(service))
      && (!needle || `${service.name} ${service.plan ?? ""} ${service.category}`.toLowerCase().includes(needle)));
    return kindOrder
      .map((kind) => ({ kind, items: visible.filter((service) => serviceKind(service) === kind) }))
      .filter((group) => group.items.length);
  }, [summary.data, filter, query]);

  return (
    <Screen edges={["top"]} refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <Title>{t("Services")}</Title>
        <Button compact icon="add" label={t("Order")} onPress={() => router.push("/order")} style={{ marginBottom: space.sm }} />
      </View>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t("All") },
          { value: "servers", label: t("Servers") },
          { value: "web", label: t("Hosting") },
          { value: "domains", label: t("Domains") },
          { value: "email", label: t("Email") },
        ]}
      />
      {(summary.data?.services.length ?? 0) > 6 ? <Field placeholder={t("Search your services")} value={query} onChangeText={setQuery} autoCapitalize="none" /> : null}
      {summary.isPending ? <Loading /> : summary.isError ? <ErrorView error={summary.error} onRetry={() => void summary.refetch()} /> : groups.length ? (
        groups.map((group) => (
          <Section
            key={group.kind}
            title={`${t(kindLabel[group.kind])} · ${group.items.length}`}
            action={group.kind === "lxc" || group.kind === "domain" || group.kind === "hosting" || group.kind === "email" ? (
              <Text
                onPress={() => router.push(({ lxc: "/lxc", domain: "/domain", hosting: "/hosting", email: "/email" } as Record<string, string>)[group.kind] as never)}
                style={[font.small, { color: colors.brand, fontWeight: "600" }]}
              >
                {t("Manage")}
              </Text>
            ) : undefined}
          >
            <List>{group.items.map((service) => <ServiceRow key={service.id} service={service} />)}</List>
          </Section>
        ))
      ) : (
        <Card>
          <Empty icon="cube-outline" title={query ? t("No matching service") : t("No services here yet")} message={query ? undefined : t("Order a service and it will show up here.")} action={!query ? <Button label={t("Order a service")} onPress={() => router.push("/order")} /> : undefined} />
        </Card>
      )}
    </Screen>
  );
}
