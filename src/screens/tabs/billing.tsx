import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";

import { StatusPill } from "../../components/service.tsx";
import { Banner, Button, Card, List, Page, Row, Section, Title } from "../../components/ui.tsx";
import { useDocuments, useRenewals, useSummary } from "../../lib/data.ts";
import { daysUntil, formatDate, usdFromMicros } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";

export default function Billing() {
  const navigate = useNavigate();
  const summary = useSummary();
  const renewals = useRenewals();
  const documents = useDocuments();
  const debt = () => {
    const value = summary.data()?.debt;
    return value && value.balanceMicros > 0 ? value : null;
  };
  const items = () => renewals.data()?.items ?? [];
  const autoOn = () => items().filter((item) => item.autoRenew).length;
  const dueSoon = () =>
    items().filter((item) => {
      const days = daysUntil(item.renewsAt);
      return days != null && days <= 30;
    }).length;

  return (
    <Page onRefresh={() => Promise.all([summary.refetch(), renewals.refetch(), documents.refetch()])}>
      <Title>{t("Billing")}</Title>
      <Card class="stack">
        <span class="muted small">{t("Account credit")}</span>
        <span class="balance">{summary.data() ? usdFromMicros(summary.data()!.credit.balanceMicros, locale()) : "—"}</span>
        <span class="muted small">{t("Your credit pays renewals and orders across all KmerHosting services.")}</span>
        <Button label={t("Add credit")} icon="add" onClick={() => navigate("/topup")} />
      </Card>
      <Show when={debt()}>
        {(current) => (
          <Banner
            tone="danger"
            title={t("Balance due: {amount}", { amount: usdFromMicros(current().balanceMicros, locale()) })}
            message={current().dueDate ? t("Due on {date}. Add credit to settle it.", { date: formatDate(current().dueDate, locale()) }) : t("Add credit to settle it.")}
          />
        )}
      </Show>
      <List>
        <Row
          icon="refresh"
          title={t("Renewals")}
          subtitle={renewals.data() ? t("{on} of {total} on automatic renewal · {soon} due within 30 days", { on: autoOn(), total: items().length, soon: dueSoon() }) : undefined}
          onClick={() => navigate("/renewals")}
        />
        <Row icon="document-text" title={t("Invoices and receipts")} subtitle={documents.data() ? t("{count} documents", { count: documents.data()!.length }) : undefined} onClick={() => navigate("/invoices")} />
        <Row icon="swap" title={t("Credit history")} subtitle={t("Top-ups, purchases and refunds")} onClick={() => navigate("/credit")} />
      </List>
      <Show when={documents.data()?.length}>
        <Section title={t("Latest documents")}>
          <List>
            <For each={documents.data()!.slice(0, 4)}>
              {(document) => (
                <Row
                  icon={document.kind === "receipt" ? "receipt" : "document"}
                  title={`${document.number} · ${usdFromMicros(document.amount_usd_micros, locale())}`}
                  subtitle={`${formatDate(document.issued_at, locale())}${document.description ? ` · ${document.description}` : ""}`}
                  right={<StatusPill status={document.status} />}
                  onClick={() => navigate("/invoices")}
                  chevron={false}
                />
              )}
            </For>
          </List>
        </Section>
      </Show>
    </Page>
  );
}
