import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";

import { ServiceRow } from "../../components/service.tsx";
import { Async, Button, Card, Empty, Field, List, Page, Section, Segmented, Title } from "../../components/ui.tsx";
import { useSummary } from "../../lib/data.ts";
import { t } from "../../lib/i18n.ts";
import { kindLabel, kindOrder, serviceKind, type ServiceKind } from "../../lib/services.ts";
import type { SummaryService } from "../../lib/types.ts";

type Filter = "all" | "servers" | "web" | "domains" | "email";
const filterKinds: Record<Filter, ServiceKind[]> = {
  all: kindOrder,
  servers: ["lxc", "kvm"],
  web: ["hosting", "reseller"],
  domains: ["domain"],
  email: ["email"],
};
const manage: Partial<Record<ServiceKind, string>> = { lxc: "/lxc", domain: "/domain", hosting: "/hosting", reseller: "/hosting", email: "/email" };

export default function Services() {
  const navigate = useNavigate();
  const summary = useSummary();
  const [filter, setFilter] = createSignal<Filter>("all");
  const [query, setQuery] = createSignal("");

  const groups = createMemo(() => {
    const services: SummaryService[] = summary.data()?.services ?? [];
    const needle = query().trim().toLowerCase();
    const visible = services.filter(
      (service) => filterKinds[filter()].includes(serviceKind(service)) && (!needle || `${service.name} ${service.plan ?? ""} ${service.category}`.toLowerCase().includes(needle)),
    );
    return kindOrder.map((kind) => ({ kind, items: visible.filter((service) => serviceKind(service) === kind) })).filter((group) => group.items.length);
  });

  return (
    <Page onRefresh={() => summary.refetch()}>
      <div class="inline between">
        <Title>{t("Services")}</Title>
        <Button compact block={false} icon="add" label={t("Order")} onClick={() => navigate("/order")} />
      </div>
      <Segmented<Filter>
        value={filter()}
        onChange={setFilter}
        options={[
          { value: "all", label: t("All") },
          { value: "servers", label: t("Servers") },
          { value: "web", label: t("Hosting") },
          { value: "domains", label: t("Domains") },
          { value: "email", label: t("Email") },
        ]}
      />
      <Show when={(summary.data()?.services.length ?? 0) > 6}>
        <Field placeholder={t("Search your services")} value={query()} onValue={setQuery} autocapitalize="off" type="search" />
      </Show>
      <Async query={summary}>
        {() => (
          <Show
            when={groups().length}
            fallback={
              <Card>
                <Empty
                  icon="cube"
                  title={query() ? t("No matching service") : t("No services here yet")}
                  message={query() ? undefined : t("Order a service and it will show up here.")}
                  action={!query() ? <Button block={false} label={t("Order a service")} onClick={() => navigate("/order")} /> : undefined}
                />
              </Card>
            }
          >
            <For each={groups()}>
              {(group) => (
                <Section
                  title={`${t(kindLabel[group.kind])} · ${group.items.length}`}
                  action={manage[group.kind] ? <a class="link small" onClick={() => navigate(manage[group.kind]!)}>{t("Manage")}</a> : undefined}
                >
                  <List><For each={group.items}>{(service) => <ServiceRow service={service} />}</For></List>
                </Section>
              )}
            </For>
          </Show>
        )}
      </Async>
    </Page>
  );
}
