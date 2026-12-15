import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";

import { Icon } from "../../components/icon.tsx";
import { ServiceRow } from "../../components/service.tsx";
import { Async, Banner, Button, Card, Empty, List, Page, Row, Section, Stat, tap } from "../../components/ui.tsx";
import { useRenewals, useSummary } from "../../lib/data.ts";
import { daysUntil, formatDate, initials, relativeTime, usdFromMicros } from "../../lib/format.ts";
import { language, locale, t } from "../../lib/i18n.ts";
import type { IconName } from "../../lib/icons.ts";
import { isActive } from "../../lib/services.ts";

export default function Home() {
  const navigate = useNavigate();
  const summary = useSummary();
  const renewals = useRenewals();

  const soon = () =>
    (renewals.data()?.items ?? [])
      .filter((item) => {
        const days = daysUntil(item.renewsAt);
        return days != null && days <= 30;
      })
      .sort((a, b) => String(a.renewsAt).localeCompare(String(b.renewsAt)));

  return (
    <Page onRefresh={() => Promise.all([summary.refetch(), renewals.refetch()])}>
      <Async query={summary}>
        {(data) => {
          const firstName = () => (data.profile.firstName || data.profile.fullName || "").trim().split(/\s+/)[0];
          const active = () => data.services.filter((service) => isActive(service.status)).length;
          const unread = () => data.unreadNotificationCount ?? data.events.filter((event) => !event.readAt).length;
          const debt = () => (data.debt && data.debt.balanceMicros > 0 ? data.debt : null);
          const attention = () => data.services.filter((service) => ["suspended", "expired", "overdue"].includes(service.status.toLowerCase()));
          const actions: Array<{ icon: IconName; label: string; href: string }> = [
            { icon: "server", label: "Servers", href: "/lxc" },
            { icon: "at", label: "Domains", href: "/domain" },
            { icon: "search", label: "Find a domain", href: "/domain/search" },
            { icon: "chat", label: "Get help", href: "/support/new" },
          ];
          return (
            <>
              <div class="home-header">
                <div class="grow">
                  <span class="muted small">{t("Hello")}</span>
                  <h2 class="title ellipsis">{firstName() || t("Welcome")}</h2>
                </div>
                <button class="round-button" aria-label={t("Notifications")} onClick={() => { tap(); navigate("/notifications"); }}>
                  <Icon name="notification" size={22} />
                  <Show when={unread() > 0}><span class="badge">{unread() > 9 ? "9+" : unread()}</span></Show>
                </button>
                <button class="avatar" onClick={() => { tap(); navigate("/account"); }}>{initials(data.profile.fullName)}</button>
              </div>

              <div class="card brand-card">
                <span class="small">{t("Account credit")}</span>
                <span class="balance">{usdFromMicros(data.credit.balanceMicros, locale())}</span>
                <div class="inline">
                  <Button compact block={false} label={t("Add credit")} icon="add" variant="secondary" onClick={() => navigate("/topup")} />
                  <Button compact block={false} label={t("History")} variant="ghost" onClick={() => navigate("/credit")} />
                </div>
              </div>

              <Show when={debt()}>
                {(current) => (
                  <Banner
                    tone="danger"
                    title={t("Balance due: {amount}", { amount: usdFromMicros(current().balanceMicros, locale()) })}
                    message={current().dueDate ? t("Due on {date}. Add credit to settle it.", { date: formatDate(current().dueDate, locale()) }) : t("Add credit to settle it.")}
                    action={<Button compact block={false} variant="ghost" label={t("Add credit")} onClick={() => navigate("/topup")} />}
                  />
                )}
              </Show>
              <Show when={attention().length}>
                <Banner tone="warning" title={t("{count} service(s) need attention", { count: attention().length })} message={attention().map((service) => service.name).join(", ")} />
              </Show>

              <div class="stats">
                <Stat icon="cube" label={t("Active services")} value={`${active()}/${data.services.length}`} onClick={() => navigate("/services")} />
                <Stat icon="refresh" tone={soon().length ? "warning" : "success"} label={t("Renewals in 30 days")} value={String(soon().length)} onClick={() => navigate("/renewals")} />
              </div>

              <Section title={t("Quick actions")}>
                <div class="quick-actions">
                  <For each={actions}>
                    {(action) => (
                      <button class="quick-action" onClick={() => { tap(); navigate(action.href); }}>
                        <Icon name={action.icon} size={22} />
                        <span>{t(action.label)}</span>
                      </button>
                    )}
                  </For>
                </div>
              </Section>

              <Show when={soon().length}>
                <Section title={t("Renewing soon")} action={<a class="link small" onClick={() => navigate("/renewals")}>{t("See all")}</a>}>
                  <List>
                    <For each={soon().slice(0, 3)}>
                      {(item) => {
                        const days = daysUntil(item.renewsAt) ?? 0;
                        return (
                          <Row
                            icon="calendar"
                            iconTone={days < 0 ? "danger" : days <= 7 ? "warning" : "info"}
                            title={item.name}
                            subtitle={`${formatDate(item.renewsAt, locale())} · ${item.autoRenew ? t("Automatic renewal on") : t("Automatic renewal off")}`}
                          />
                        );
                      }}
                    </For>
                  </List>
                </Section>
              </Show>

              <Section title={t("Your services")} action={data.services.length ? <a class="link small" onClick={() => navigate("/services")}>{t("See all")}</a> : undefined}>
                <Show
                  when={data.services.length}
                  fallback={
                    <Card>
                      <Empty icon="rocket" title={t("No services yet")} message={t("Order a domain, hosting, email or a server to get started.")} action={<Button block={false} label={t("Order a service")} onClick={() => navigate("/order")} />} />
                    </Card>
                  }
                >
                  <List><For each={data.services.slice(0, 5)}>{(service) => <ServiceRow service={service} />}</For></List>
                </Show>
              </Section>

              <Show when={data.events.length}>
                <Section title={t("Recent activity")} action={<a class="link small" onClick={() => navigate("/notifications")}>{t("See all")}</a>}>
                  <List>
                    <For each={data.events.slice(0, 3)}>
                      {(event) => (
                        <Row
                          icon="notification"
                          iconTone={event.severity === "error" ? "danger" : event.severity === "warning" ? "warning" : event.readAt ? "neutral" : "info"}
                          title={event.title}
                          subtitle={`${relativeTime(event.occurredAt, language())} · ${event.message}`}
                        />
                      )}
                    </For>
                  </List>
                </Section>
              </Show>
            </>
          );
        }}
      </Async>
    </Page>
  );
}
