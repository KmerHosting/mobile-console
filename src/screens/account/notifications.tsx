import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";

import { choose, run } from "../../components/feedback.tsx";
import { Async, Button, Empty, List, Page, Row } from "../../components/ui.tsx";
import { dash } from "../../lib/api.ts";
import { useNotifications } from "../../lib/data.ts";
import { relativeTime } from "../../lib/format.ts";
import type { IconName } from "../../lib/icons.ts";
import { language, t } from "../../lib/i18n.ts";
import { openExternal } from "../../lib/open.ts";
import { invalidate } from "../../lib/query.ts";
import { destination } from "../../lib/routes.ts";
import type { AccountEvent } from "../../lib/types.ts";

const productIcon: Record<string, IconName> = { hosting: "globe", domain: "at", email: "mail", lxc: "server", kvm: "chip", billing: "wallet", support: "chat" };

export default function Notifications() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const refresh = () => invalidate("notifications", "summary");

  const open = async (event: AccountEvent) => {
    if (!event.readAt) void dash("/account/notifications/mark-read", { id: event.id }).then(refresh).catch(() => undefined);
    const target = destination(event.actionUrl);
    if (target.route) navigate(target.route);
    else if (target.web) await openExternal(target.web);
  };

  const more = async (event: AccountEvent) => {
    const choice = await choose(event.title, [
      ...(event.readAt ? [] : [{ label: t("Mark as read"), value: "read" }]),
      { label: t("Delete"), value: "delete", destructive: true },
    ]);
    if (choice === "read") await run(async () => { await dash("/account/notifications/mark-read", { id: event.id }); await refresh(); });
    if (choice === "delete") await run(async () => { await dash("/account/notifications/delete", { id: event.id }); await refresh(); });
  };

  return (
    <Page title={t("Notifications")} back onRefresh={() => notifications.refetch()}>
      <Async query={notifications}>
        {(data) => {
          const events = () => data.events ?? [];
          const unread = () => events().filter((event) => !event.readAt).length;
          return (
            <>
              <Show when={unread()}>
                <Button label={t("Mark all as read")} icon="checkmark-done" variant="secondary" onClick={() => run(async () => { await dash("/account/notifications/mark-all-read"); await refresh(); })} />
              </Show>
              <Show when={events().length} fallback={<Empty icon="notification" title={t("You're all caught up")} message={t("Service alerts, renewals and support replies appear here.")} />}>
                <List>
                  <For each={events()}>
                    {(event) => (
                      <Row
                        icon={productIcon[event.product ?? ""] ?? "notification"}
                        iconTone={event.severity === "error" || event.severity === "critical" ? "danger" : event.severity === "warning" ? "warning" : "info"}
                        title={<span class={`inline tight ${event.readAt ? "" : "strong"}`}><Show when={!event.readAt}><span class="dot brand" /></Show><span class="ellipsis">{event.title}</span></span>}
                        subtitle={<span class="stack-tight"><span class="clamp-3">{event.message}</span><span class="faint">{relativeTime(event.occurredAt, language())}</span></span>}
                        onClick={() => void open(event)}
                        chevron={false}
                        right={<Button label="" icon="more" variant="ghost" compact block={false} onClick={() => more(event)} />}
                      />
                    )}
                  </For>
                </List>
              </Show>
            </>
          );
        }}
      </Async>
    </Page>
  );
}
