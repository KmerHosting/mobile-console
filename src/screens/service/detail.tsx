import { useParams } from "@solidjs/router";
import { For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Async, Button, Card, Empty, KeyValue, Page, Section } from "../../components/ui.tsx";
import { useSummary } from "../../lib/data.ts";
import { formatDate } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { canonicalId, kindLabel, serviceKind } from "../../lib/services.ts";

const webPath: Record<string, string> = { domain: "/domains", hosting: "/shared-hosting", reseller: "/reseller-hosting", email: "/email-hosting" };

/** Fallback detail for a service that has no dedicated screen yet. */
export default function ServiceDetail() {
  const params = useParams<{ id: string }>();
  const summary = useSummary();
  const service = () => summary.data()?.services.find((item) => canonicalId(item.id) === params.id || item.id === params.id);

  return (
    <Page title={service()?.name ?? t("Service")} back onRefresh={() => summary.refetch()}>
      <Async query={summary}>
        {() => (
          <Show when={service()} fallback={<Empty icon="help" title={t("Service not found")} message={t("It may have been cancelled or moved to another account.")} />}>
            {(current) => {
              const kind = () => serviceKind(current());
              return (
                <>
                  <Card class="stack">
                    <div class="inline between">
                      <strong class="card-title grow">{current().name}</strong>
                      <StatusPill status={current().status} />
                    </div>
                    <KeyValue label={t("Type")} value={t(kindLabel[kind()])} />
                    <Show when={current().plan}><KeyValue label={t("Plan")} value={current().plan!} /></Show>
                    <Show when={current().renewsAt}><KeyValue label={t("Renews on")} value={formatDate(current().renewsAt, locale())} /></Show>
                  </Card>
                  <Show when={current().features?.length}>
                    <Section title={t("Included")}>
                      <Card class="stack-tight"><For each={current().features}>{(feature) => <span>• {feature}</span>}</For></Card>
                    </Section>
                  </Show>
                  <Button label={t("Manage on the web dashboard")} icon="open" variant="secondary" onClick={() => openExternal(`https://dash.kmerhosting.com${webPath[kind()] ?? "/"}`)} />
                </>
              );
            }}
          </Show>
        )}
      </Async>
    </Page>
  );
}
