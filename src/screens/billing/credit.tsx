import { useNavigate } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { Async, Button, Card, Empty, List, Page, Pill, Row } from "../../components/ui.tsx";
import { useCreditHistory, useSummary } from "../../lib/data.ts";
import { formatDateTime, usdFromMicros } from "../../lib/format.ts";
import { locale, t } from "../../lib/i18n.ts";

const types: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "manual_credit", label: "Top-ups" },
  { value: "service_debit", label: "Purchases" },
  { value: "service_refund", label: "Refunds" },
  { value: "adjustment", label: "Adjustments" },
  { value: "reseller_hold", label: "Reseller holds" },
];
const typeLabel: Record<string, string> = {
  manual_credit: "Top-up",
  service_debit: "Purchase",
  service_refund: "Refund",
  adjustment: "Adjustment",
  opening_balance: "Opening balance",
  reseller_hold: "Reseller hold",
  reseller_hold_release: "Hold released",
};
const productLabel: Record<string, string> = { hosting: "Web hosting", domain: "Domains", email: "Email hosting", lxc: "LXC servers", kvm: "KVM servers", account: "Account" };

export default function Credit() {
  const navigate = useNavigate();
  const [type, setType] = createSignal("");
  const summary = useSummary();
  const history = useCreditHistory(type);

  return (
    <Page title={t("Credit history")} back onRefresh={() => Promise.all([history.refetch(), summary.refetch()])}>
      <Card class="inline">
        <span class="grow stack-tight">
          <span class="muted small">{t("Account credit")}</span>
          <strong class="card-title">{summary.data() ? usdFromMicros(summary.data()!.credit.balanceMicros, locale()) : "—"}</strong>
        </span>
        <Button compact block={false} label={t("Add credit")} icon="add" onClick={() => navigate("/topup")} />
      </Card>
      <div class="chips">
        <For each={types}>{(option) => <button class={`chip ${option.value === type() ? "active" : ""}`} onClick={() => setType(option.value)}>{t(option.label)}</button>}</For>
      </div>
      <Async query={history}>
        {(data) => (
          <>
            <Show when={data.entries.length} fallback={<Empty icon="swap" title={t("No movements yet")} message={t("Top-ups, purchases and refunds appear here.")} />}>
              <List>
                <For each={data.entries}>
                  {(entry) => {
                    const positive = entry.amountMicros > 0;
                    return (
                      <Row
                        icon={positive ? "arrow-down" : "arrow-up"}
                        iconTone={positive ? "success" : "neutral"}
                        title={entry.description || t(productLabel[entry.product ?? ""] ?? entry.product ?? typeLabel[entry.type] ?? entry.type)}
                        subtitle={`${formatDateTime(entry.createdAt, locale())} · ${t("Balance {amount}", { amount: usdFromMicros(entry.balanceAfterMicros, locale()) })}`}
                        right={
                          <span class="stack-tight end-align">
                            <strong class={positive ? "tone-text-success" : ""}>{positive ? "+" : "−"}{usdFromMicros(Math.abs(entry.amountMicros), locale())}</strong>
                            <Pill label={t(typeLabel[entry.type] ?? entry.type)} tone={positive ? "success" : "neutral"} />
                          </span>
                        }
                        wrap
                      />
                    );
                  }}
                </For>
              </List>
            </Show>
            <Show when={data.total > data.entries.length}>
              <p class="faint small center-text">{t("Showing the latest {count} of {total} movements.", { count: data.entries.length, total: data.total })}</p>
            </Show>
          </>
        )}
      </Async>
    </Page>
  );
}
