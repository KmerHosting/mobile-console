import { useRouter } from "expo-router";

import { Pill, Row, type IconName } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { kindIcon, serviceHref, serviceKind, statusTone } from "@/lib/services";
import type { SummaryService } from "@/lib/types";

/** "in_progress" → "In progress", then translated. */
export function humanStatus(status: string | null | undefined) {
  const text = String(status || "unknown").replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

export function StatusPill({ status }: { status: string | null | undefined }) {
  const { t } = useI18n();
  return <Pill label={t(humanStatus(status))} tone={statusTone(status)} />;
}

export function ServiceRow({ service }: { service: SummaryService }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const kind = serviceKind(service);
  const details = [service.plan, service.renewsAt ? t("Renews {date}", { date: formatDate(service.renewsAt, locale) }) : null].filter(Boolean).join(" · ");
  return (
    <Row
      icon={kindIcon[kind] as IconName}
      iconTone={statusTone(service.status) === "danger" ? "danger" : "info"}
      title={service.name}
      subtitle={details}
      right={<StatusPill status={service.status} />}
      onPress={() => router.push(serviceHref(service) as never)}
    />
  );
}
