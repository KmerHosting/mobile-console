import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Async, Card, Empty, List, Page, Row } from "../../components/ui.tsx";
import { useHosting } from "../../lib/data.ts";
import { formatDate } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { sameName } from "../../lib/services.ts";

export default function HostingList() {
  const navigate = useNavigate();
  const [params] = useSearchParams<{ name?: string }>();
  const hosting = useHosting();
  let opened = false;

  createEffect(() => {
    const data = hosting.data();
    const name = params.name;
    if (opened || !name || !data) return;
    const matches = data.services.filter((service) => sameName(service.primary_domain, name) || sameName(service.plan_name, name));
    if (matches.length === 1 || data.services.length === 1) {
      opened = true;
      navigate(`/hosting/${encodeURIComponent((matches[0] ?? data.services[0]).id)}`, { replace: true });
    }
  });

  return (
    <Page title={t("Web hosting")} back onRefresh={() => hosting.refetch()}>
      <Async query={hosting}>
        {(data) => (
          <Show when={data.services.length} fallback={<Card><Empty icon="globe" title={t("No hosting yet")} message={t("Order shared or reseller hosting from the web dashboard.")} /></Card>}>
            <List>
              <For each={data.services}>
                {(service) => (
                  <Row
                    icon={service.reseller ? "people" : "globe"}
                    title={service.primary_domain || service.plan_name}
                    subtitle={[service.plan_name, service.control_panel === "cpanel" ? "cPanel" : "DirectAdmin", service.renews_at ? t("Renews {date}", { date: formatDate(service.renews_at, locale()) }) : null].filter(Boolean).join(" · ")}
                    right={<StatusPill status={service.status} />}
                    onClick={() => navigate(`/hosting/${encodeURIComponent(service.id)}`)}
                  />
                )}
              </For>
            </List>
          </Show>
        )}
      </Async>
    </Page>
  );
}
