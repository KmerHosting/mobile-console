import { createSignal, For, Show } from "solid-js";

import { run } from "../../components/feedback.tsx";
import { Async, Banner, Empty, List, Page, Pill, Row, Section, Segmented, Spinner, Switch } from "../../components/ui.tsx";
import { renewalsApi } from "../../lib/api.ts";
import { useRenewals } from "../../lib/data.ts";
import { daysUntil, formatDate, usd } from "../../lib/format.ts";
import type { IconName } from "../../lib/icons.ts";
import { locale, t } from "../../lib/i18n.ts";
import { invalidate } from "../../lib/query.ts";
import type { RenewalItem } from "../../lib/types.ts";

const sourceLabel: Record<string, string> = { hosting: "Web hosting", domain: "Domains", email: "Email hosting", lxc: "LXC servers", kvm: "KVM servers" };
const sourceIcon: Record<string, IconName> = { hosting: "globe", domain: "at", email: "mail", lxc: "server", kvm: "chip" };
type Filter = "all" | "soon" | "manual";

function RenewalRow(props: { item: RenewalItem }) {
  const [busy, setBusy] = createSignal(false);
  const days = () => daysUntil(props.item.renewsAt);
  const parts = () =>
    [
      props.item.renewsAt ? t("Renews on {date}", { date: formatDate(props.item.renewsAt, locale()) }) : null,
      props.item.renewalPriceUsd != null ? usd(props.item.renewalPriceUsd, locale()) : null,
      props.item.plan,
    ].filter(Boolean).join(" · ");
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    await run(async () => {
      await renewalsApi("/set", { source: props.item.source, serviceId: props.item.serviceId, enabled });
      await invalidate("renewals");
    }, enabled ? t("Automatic renewal turned on") : t("Automatic renewal turned off"));
    setBusy(false);
  };
  return (
    <Row
      icon={sourceIcon[props.item.source] ?? "refresh"}
      iconTone={days() != null && days()! <= 7 ? "warning" : "info"}
      title={props.item.name}
      subtitle={
        <span class="stack-tight">
          <span>{parts()}</span>
          <Show when={!props.item.canToggle && props.item.toggleBlockedReason}><span class="faint">{t(props.item.toggleBlockedReason!)}</span></Show>
        </span>
      }
      right={
        <Show when={props.item.canToggle} fallback={<Pill label={props.item.autoRenew ? t("Auto") : t("Manual")} tone={props.item.autoRenew ? "success" : "neutral"} />}>
          <Show when={!busy()} fallback={<Spinner />}><Switch checked={props.item.autoRenew} onChange={(next) => void toggle(next)} /></Show>
        </Show>
      }
    />
  );
}

export default function Renewals() {
  const renewals = useRenewals();
  const [filter, setFilter] = createSignal<Filter>("all");

  return (
    <Page title={t("Renewals")} back onRefresh={() => renewals.refetch()}>
      <Async query={renewals}>
        {(data) => {
          const manual = () => data.items.filter((item) => !item.autoRenew).length;
          const groups = () => {
            let list = [...data.items].sort((a, b) => (a.renewsAt ?? "9").localeCompare(b.renewsAt ?? "9"));
            if (filter() === "soon") list = list.filter((item) => { const days = daysUntil(item.renewsAt); return days != null && days <= 30; });
            if (filter() === "manual") list = list.filter((item) => !item.autoRenew);
            const map = new Map<string, RenewalItem[]>();
            for (const item of list) map.set(item.source, [...(map.get(item.source) ?? []), item]);
            return [...map.entries()];
          };
          return (
            <>
              <Banner tone={manual() ? "warning" : "success"} title={manual() ? t("{count} services renew manually", { count: manual() }) : t("Everything renews automatically")} message={t("With automatic renewal, your account credit pays each renewal on time. Keep enough credit before the dates below.")} />
              <Segmented value={filter()} onChange={setFilter} options={[{ value: "all", label: t("All") }, { value: "soon", label: t("Next 30 days") }, { value: "manual", label: t("Manual") }]} />
              <Show when={groups().length} fallback={<Empty icon="refresh" title={t("Nothing to show")} message={t("No service matches this filter.")} />}>
                <For each={groups()}>
                  {([source, list]) => (
                    <Section title={t(sourceLabel[source] ?? source)}>
                      <List><For each={list}>{(item) => <RenewalRow item={item} />}</For></List>
                    </Section>
                  )}
                </For>
              </Show>
            </>
          );
        }}
      </Async>
    </Page>
  );
}
