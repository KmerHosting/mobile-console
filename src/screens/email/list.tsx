import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Async, Card, Empty, List, Page, Row } from "../../components/ui.tsx";
import { useEmail } from "../../lib/data.ts";
import { formatDate } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";
import { sameName } from "../../lib/services.ts";

export default function EmailList() {
  const navigate = useNavigate();
  const [params] = useSearchParams<{ name?: string }>();
  const email = useEmail();
  let opened = false;

  createEffect(() => {
    const data = email.data();
    const name = params.name;
    if (opened || !name || !data) return;
    const match = data.services.find((service) => sameName(service.domain_name, name)) ?? (data.services.length === 1 ? data.services[0] : undefined);
    if (match) {
      opened = true;
      navigate(`/email/${encodeURIComponent(match.id)}`, { replace: true });
    }
  });

  return (
    <Page title={t("Email hosting")} back onRefresh={() => email.refetch()}>
      <Async query={email}>
        {(data) => (
          <Show when={data.services.length} fallback={<Card><Empty icon="mail" title={t("No email hosting yet")} message={t("Order professional email from the web dashboard.")} /></Card>}>
            <List>
              <For each={data.services}>
                {(service) => {
                  const count = data.mailboxes.filter((mailbox) => mailbox.service_id === service.id).length;
                  return (
                    <Row
                      icon="mail"
                      title={service.domain_name}
                      subtitle={`${t("{count} of {limit} mailboxes", { count, limit: service.mailbox_limit ?? "∞" })}${service.renews_at ? ` · ${t("Renews {date}", { date: formatDate(service.renews_at, locale()) })}` : ""}`}
                      right={<StatusPill status={service.status} />}
                      onClick={() => navigate(`/email/${encodeURIComponent(service.id)}`)}
                    />
                  );
                }}
              </For>
            </List>
          </Show>
        )}
      </Async>
    </Page>
  );
}
