import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Text, View } from "react-native";

import { useRun } from "@/components/feedback";
import { Button, Empty, ErrorView, List, Loading, Row, Screen } from "@/components/ui";
import { config } from "@/config";
import { keys, useNotifications } from "@/hooks/queries";
import { dash } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { AccountEvent } from "@/lib/types";
import { font, useColors } from "@/theme";

const productIcon = { hosting: "server-outline", domain: "globe-outline", email: "mail-outline", lxc: "cube-outline", kvm: "hardware-chip-outline", billing: "card-outline", support: "chatbubbles-outline" } as const;

/** In-app screen for a notification link, or a KmerHosting web page; anything else is ignored. */
function destination(url: string | null): { route?: string; web?: string } {
  if (!url) return {};
  if (url.startsWith("/support/") || url.includes("/support?ticket=")) {
    const id = url.match(/ticket=([\w-]+)/)?.[1] ?? url.split("/").pop();
    if (id) return { route: `/support/${id}` };
  }
  if (url.startsWith("/billing") || url.startsWith("/credit")) return { route: "/billing" };
  if (url.startsWith("/")) return { web: `${config.dashUrl}${url}` };
  try {
    const host = new URL(url).hostname;
    if (url.startsWith("https://") && (host === "kmerhosting.com" || host.endsWith(".kmerhosting.com"))) return { web: url };
  } catch {}
  return {};
}

export default function Notifications() {
  const router = useRouter();
  const colors = useColors();
  const { t, language } = useI18n();
  const client = useQueryClient();
  const run = useRun();
  const notifications = useNotifications();
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: keys.notifications });
    await client.invalidateQueries({ queryKey: keys.summary });
  };

  const open = async (event: AccountEvent) => {
    if (!event.readAt) void dash("/account/notifications/mark-read", { id: event.id }).then(refresh).catch(() => undefined);
    const target = destination(event.actionUrl);
    if (target.route) router.push(target.route as never);
    else if (target.web) await WebBrowser.openBrowserAsync(target.web);
  };

  const remove = (event: AccountEvent) => {
    Alert.alert(event.title, undefined, [
      ...(event.readAt ? [] : [{ text: t("Mark as read"), onPress: () => void run(async () => { await dash("/account/notifications/mark-read", { id: event.id }); await refresh(); }) }]),
      { text: t("Delete"), style: "destructive" as const, onPress: () => void run(async () => { await dash("/account/notifications/delete", { id: event.id }); await refresh(); }) },
      { text: t("Cancel"), style: "cancel" as const },
    ]);
  };

  if (notifications.isPending) return <Loading />;
  if (notifications.error) return <ErrorView error={notifications.error} onRetry={() => notifications.refetch()} />;
  const events = notifications.data.events ?? [];
  const unread = events.filter((event) => !event.readAt).length;

  return (
    <Screen refreshing={notifications.isRefetching} onRefresh={() => notifications.refetch()}>
      {unread ? <Button label={t("Mark all as read")} icon="checkmark-done-outline" variant="secondary" onPress={() => run(async () => { await dash("/account/notifications/mark-all-read"); await refresh(); })} /> : null}
      {events.length === 0 ? <Empty icon="notifications-outline" title={t("You're all caught up")} message={t("Service alerts, renewals and support replies appear here.")} /> : (
        <List>
          {events.map((event) => (
            <Row
              key={event.id}
              icon={productIcon[event.product as keyof typeof productIcon] ?? "notifications-outline"}
              iconTone={event.severity === "error" || event.severity === "critical" ? "danger" : event.severity === "warning" ? "warning" : "info"}
              title={
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {!event.readAt ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand }} /> : null}
                  <Text numberOfLines={1} style={[font.body, { flex: 1, color: colors.text, fontWeight: event.readAt ? "500" : "700" }]}>{event.title}</Text>
                </View>
              }
              subtitle={
                <View style={{ gap: 2 }}>
                  <Text numberOfLines={3} style={[font.small, { color: colors.textSecondary }]}>{event.message}</Text>
                  <Text style={[font.small, { color: colors.textMuted }]}>{relativeTime(event.occurredAt, language)}</Text>
                </View>
              }
              onPress={() => { void open(event); }}
              chevron={!!event.actionUrl}
              right={<Button label="" icon="ellipsis-horizontal" variant="ghost" compact onPress={() => remove(event)} />}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
