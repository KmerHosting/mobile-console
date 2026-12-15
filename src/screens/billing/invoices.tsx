import { createSignal, For, Show } from "solid-js";

import { notify } from "../../components/feedback.tsx";
import { StatusPill } from "../../components/service.tsx";
import { Async, Empty, List, Page, Row, Segmented, Spinner } from "../../components/ui.tsx";
import { downloadDocument } from "../../lib/api.ts";
import { useDocuments } from "../../lib/data.ts";
import { formatDate, usdFromMicros } from "../../lib/format.ts";
import { errorText, locale, t } from "../../lib/i18n.ts";
import type { BillingDocument } from "../../lib/types.ts";

type Kind = "all" | "invoice" | "receipt";

export default function Invoices() {
  const documents = useDocuments();
  const [kind, setKind] = createSignal<Kind>("all");
  const [opening, setOpening] = createSignal<string | null>(null);

  const open = async (document: BillingDocument) => {
    if (opening()) return;
    setOpening(document.id);
    try {
      const saved = await downloadDocument("/account/billing-documents/download", { documentId: document.id });
      notify("success", t("Saved to Downloads"), saved.name);
    } catch (error) {
      notify("danger", t("Unable to download this document"), errorText(error));
    } finally {
      setOpening(null);
    }
  };

  return (
    <Page title={t("Invoices and receipts")} back onRefresh={() => documents.refetch()}>
      <Segmented value={kind()} onChange={setKind} options={[{ value: "all", label: t("All") }, { value: "invoice", label: t("Invoices") }, { value: "receipt", label: t("Receipts") }]} />
      <Async query={documents}>
        {(all) => {
          const list = () => all.filter((document) => kind() === "all" || document.kind === kind());
          return (
            <Show when={list().length} fallback={<Empty icon="document-text" title={t("No documents yet")} message={t("Invoices and receipts appear here after a payment or an order.")} />}>
              <List>
                <For each={list()}>
                  {(document) => (
                    <Row
                      icon={document.kind === "receipt" ? "receipt" : "document-text"}
                      title={`${document.number} · ${usdFromMicros(document.amount_usd_micros, locale())}`}
                      subtitle={`${formatDate(document.issued_at, locale())}${document.description ? ` · ${document.description}` : ""}`}
                      right={<Show when={opening() === document.id} fallback={<StatusPill status={document.status} />}><Spinner /></Show>}
                      onClick={() => void open(document)}
                      chevron={false}
                    />
                  )}
                </For>
              </List>
            </Show>
          );
        }}
      </Async>
    </Page>
  );
}
