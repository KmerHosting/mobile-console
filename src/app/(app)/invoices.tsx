import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { ActivityIndicator } from "react-native";

import { useToast } from "@/components/feedback";
import { StatusPill } from "@/components/service-row";
import { Empty, ErrorView, List, Loading, Row, Screen, Segmented } from "@/components/ui";
import { useDocuments } from "@/hooks/queries";
import { download } from "@/lib/api";
import { formatDate, usdFromMicros } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { BillingDocument } from "@/lib/types";
import { useColors } from "@/theme";

export default function Invoices() {
  const colors = useColors();
  const { t, locale } = useI18n();
  const notify = useToast();
  const documents = useDocuments();
  const [kind, setKind] = useState<"all" | "invoice" | "receipt">("all");
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (document: BillingDocument) => {
    setOpening(document.id);
    try {
      const { bytes, filename } = await download("/account/billing-documents/download", { documentId: document.id });
      const file = new File(Paths.cache, filename.replace(/[^\w.-]+/g, "-"));
      file.create({ overwrite: true });
      file.write(bytes);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: document.number });
    } catch (error) {
      notify("danger", t("Unable to download this document"), error instanceof Error ? t(error.message) : undefined);
    } finally {
      setOpening(null);
    }
  };

  if (documents.isPending) return <Loading />;
  if (documents.error) return <ErrorView error={documents.error} onRetry={() => documents.refetch()} />;
  const list = documents.data.filter((document) => kind === "all" || document.kind === kind);

  return (
    <Screen refreshing={documents.isRefetching} onRefresh={() => documents.refetch()}>
      <Segmented value={kind} onChange={setKind} options={[{ value: "all", label: t("All") }, { value: "invoice", label: t("Invoices") }, { value: "receipt", label: t("Receipts") }]} />
      {list.length === 0 ? <Empty icon="document-text-outline" title={t("No documents yet")} message={t("Invoices and receipts appear here after a payment or an order.")} /> : (
        <List>
          {list.map((document) => (
            <Row
              key={document.id}
              icon={document.kind === "receipt" ? "receipt-outline" : "document-text-outline"}
              title={`${document.number} · ${usdFromMicros(document.amount_usd_micros, locale)}`}
              subtitle={`${formatDate(document.issued_at, locale)}${document.description ? ` · ${document.description}` : ""}`}
              right={opening === document.id ? <ActivityIndicator color={colors.brand} /> : <StatusPill status={document.status} />}
              onPress={() => { if (!opening) void open(document); }}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
