import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Async, Button, Card, Empty, List, Page, Row } from "../../components/ui.tsx";
import { useDomains } from "../../lib/data.ts";
import { daysUntil, formatDate } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";

export default function Domains() {
  const navigate = useNavigate();
  const domains = useDomains();

  return (
    <Page title={t("Domains")} back onRefresh={() => domains.refetch()}>
      <Button icon="search" label={t("Find a new domain")} variant="secondary" onClick={() => navigate("/domain/search")} />
      <Async query={domains}>
        {(data) => {
          const rows = () => [...(data.domains ?? [])].sort((a, b) => a.domain_name.localeCompare(b.domain_name));
          return (
            <Show when={rows().length} fallback={<Card><Empty icon="at" title={t("No domain yet")} message={t("Search for a name and register it in a few steps.")} /></Card>}>
              <List>
                <For each={rows()}>
                  {(domain) => {
                    const days = daysUntil(domain.expires_at);
                    return (
                      <Row
                        icon="at"
                        iconTone={days != null && days < 0 ? "danger" : days != null && days <= 30 ? "warning" : "info"}
                        title={domain.domain_name}
                        subtitle={`${t("Expires {date}", { date: formatDate(domain.expires_at, locale()) })}${domain.auto_renew ? ` · ${t("Auto-renew")}` : ""}`}
                        right={<StatusPill status={domain.status} />}
                        onClick={() => navigate(`/domain/${encodeURIComponent(domain.id)}`)}
                      />
                    );
                  }}
                </For>
              </List>
            </Show>
          );
        }}
      </Async>
    </Page>
  );
}
