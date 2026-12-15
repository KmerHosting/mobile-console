import { useNavigate } from "@solidjs/router";
import { For } from "solid-js";

import { formatDate } from "../lib/format.ts";
import { locale, t } from "../lib/i18n.ts";
import { kindIcon, serviceHref, serviceKind, statusTone } from "../lib/services.ts";
import type { SummaryService } from "../lib/types.ts";
import { Pill, Row } from "./ui.tsx";

/** "in_progress" → "In progress", then translated. */
export function humanStatus(status: string | null | undefined) {
  const text = String(status || "unknown").replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

export function StatusPill(props: { status: string | null | undefined }) {
  return <Pill label={t(humanStatus(props.status))} tone={statusTone(props.status)} />;
}

export function ServiceRow(props: { service: SummaryService }) {
  const navigate = useNavigate();
  const details = () =>
    [props.service.plan, props.service.renewsAt ? t("Renews {date}", { date: formatDate(props.service.renewsAt, locale()) }) : null].filter(Boolean).join(" · ");
  return (
    <Row
      icon={kindIcon[serviceKind(props.service)]}
      iconTone={statusTone(props.service.status) === "danger" ? "danger" : "info"}
      title={props.service.name}
      subtitle={details()}
      right={<StatusPill status={props.service.status} />}
      onClick={() => navigate(serviceHref(props.service))}
    />
  );
}

/** Bars for a short series of values between 0 and max. */
export function Sparkline(props: { values: Array<number | null>; max?: number; height?: number }) {
  const points = () => props.values.slice(-48);
  const top = () => props.max ?? Math.max(1, ...points().map((value) => value ?? 0));
  const height = () => props.height ?? 44;
  return (
    <div class="sparkline" style={{ height: `${height()}px` }}>
      <For each={points()}>
        {(value, index) => (
          <span
            class={value == null ? "bar empty" : "bar"}
            style={{ height: `${Math.max(2, ((value ?? 0) / top()) * height())}px`, opacity: 0.35 + (0.65 * (index() + 1)) / points().length }}
          />
        )}
      </For>
    </div>
  );
}
