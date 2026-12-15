import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ServiceRow } from "@/components/service-row";
import { Banner, Button, Card, Empty, ErrorView, Inline, List, Loading, Row, Screen, Section, Stat, tap } from "@/components/ui";
import { useRenewals, useSummary } from "@/hooks/queries";
import { daysUntil, formatDate, initials, relativeTime, usdFromMicros } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { isActive } from "@/lib/services";
import { font, radius, space, useColors } from "@/theme";

export default function Home() {
  const router = useRouter();
  const colors = useColors();
  const { t, locale, language } = useI18n();
  const summary = useSummary();
  const renewals = useRenewals();

  if (summary.isPending) return <Screen edges={["top"]}><Loading /></Screen>;
  if (summary.isError) return <Screen edges={["top"]}><ErrorView error={summary.error} onRetry={() => void summary.refetch()} /></Screen>;

  const data = summary.data;
  const firstName = (data.profile.firstName || data.profile.fullName || "").trim().split(/\s+/)[0];
  const active = data.services.filter((service) => isActive(service.status)).length;
  const soon = (renewals.data?.items ?? [])
    .filter((item) => {
      const days = daysUntil(item.renewsAt);
      return days != null && days <= 30;
    })
    .sort((a, b) => String(a.renewsAt).localeCompare(String(b.renewsAt)));
  const unread = data.unreadNotificationCount ?? data.events.filter((event) => !event.readAt).length;
  const debt = data.debt && data.debt.balanceMicros > 0 ? data.debt : null;
  const attention = data.services.filter((service) => ["suspended", "expired", "overdue"].includes(service.status.toLowerCase()));

  return (
    <Screen edges={["top"]} refreshing={summary.isRefetching} onRefresh={() => { void summary.refetch(); void renewals.refetch(); }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[font.small, { color: colors.textSecondary }]}>{t("Hello")}</Text>
          <Text style={[font.title, { color: colors.text }]} numberOfLines={1}>{firstName || t("Welcome")}</Text>
        </View>
        <Pressable onPress={() => { tap(); router.push("/notifications"); }} style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityLabel={t("Notifications")}>
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {unread > 0 ? <View style={[styles.badge, { backgroundColor: colors.danger }]}><Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text></View> : null}
        </Pressable>
        <Pressable onPress={() => { tap(); router.push("/account"); }} style={[styles.avatar, { backgroundColor: colors.brandTint }]}>
          <Text style={[font.h3, { color: colors.brand }]}>{initials(data.profile.fullName)}</Text>
        </Pressable>
      </View>

      <Card style={{ backgroundColor: colors.brand, borderColor: colors.brand, gap: space.md }}>
        <Text style={[font.small, { color: colors.onBrand, opacity: 0.85 }]}>{t("Account credit")}</Text>
        <Text style={[styles.balance, { color: colors.onBrand }]}>{usdFromMicros(data.credit.balanceMicros, locale)}</Text>
        <Inline>
          <Button compact label={t("Add credit")} icon="add" variant="secondary" onPress={() => router.push("/topup")} />
          <Button compact label={t("History")} variant="ghost" style={{ borderColor: "transparent" }} onPress={() => router.push("/credit")} />
        </Inline>
      </Card>

      {debt ? (
        <Banner
          tone="danger"
          title={t("Balance due: {amount}", { amount: usdFromMicros(debt.balanceMicros, locale) })}
          message={debt.dueDate ? t("Due on {date}. Add credit to settle it.", { date: formatDate(debt.dueDate, locale) }) : t("Add credit to settle it.")}
          action={<Button compact variant="ghost" label={t("Add credit")} onPress={() => router.push("/topup")} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} />}
        />
      ) : null}
      {attention.length ? (
        <Banner tone="warning" title={t("{count} service(s) need attention", { count: attention.length })} message={attention.map((service) => service.name).join(", ")} />
      ) : null}

      <View style={styles.stats}>
        <Stat icon="cube-outline" label={t("Active services")} value={`${active}/${data.services.length}`} onPress={() => router.push("/services")} />
        <Stat icon="refresh-outline" tone={soon.length ? "warning" : "success"} label={t("Renewals in 30 days")} value={String(soon.length)} onPress={() => router.push("/renewals")} />
      </View>

      <Section title={t("Quick actions")}>
        <View style={styles.actions}>
          {[
            { icon: "server-outline" as const, label: t("Servers"), href: "/lxc" },
            { icon: "at-outline" as const, label: t("Domains"), href: "/domain" },
            { icon: "search-outline" as const, label: t("Find a domain"), href: "/domain/search" },
            { icon: "chatbubble-ellipses-outline" as const, label: t("Get help"), href: "/support/new" },
          ].map((action) => (
            <Pressable key={action.href} onPress={() => { tap(); router.push(action.href as never); }} style={({ pressed }) => [styles.action, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.8 }]}>
              <Ionicons name={action.icon} size={22} color={colors.brand} />
              <Text style={[font.small, { color: colors.text, textAlign: "center", fontWeight: "600" }]} numberOfLines={2}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      {soon.length ? (
        <Section title={t("Renewing soon")} action={<Text onPress={() => router.push("/renewals")} style={[font.small, { color: colors.brand, fontWeight: "600" }]}>{t("See all")}</Text>}>
          <List>
            {soon.slice(0, 3).map((item) => {
              const days = daysUntil(item.renewsAt) ?? 0;
              return (
                <Row
                  key={item.key}
                  icon="calendar-outline"
                  iconTone={days < 0 ? "danger" : days <= 7 ? "warning" : "info"}
                  title={item.name}
                  subtitle={`${formatDate(item.renewsAt, locale)} · ${item.autoRenew ? t("Automatic renewal on") : t("Automatic renewal off")}`}
                />
              );
            })}
          </List>
        </Section>
      ) : null}

      <Section title={t("Your services")} action={data.services.length ? <Text onPress={() => router.push("/services")} style={[font.small, { color: colors.brand, fontWeight: "600" }]}>{t("See all")}</Text> : undefined}>
        {data.services.length ? (
          <List>{data.services.slice(0, 5).map((service) => <ServiceRow key={service.id} service={service} />)}</List>
        ) : (
          <Card>
            <Empty icon="rocket-outline" title={t("No services yet")} message={t("Order a domain, hosting, email or a server to get started.")} action={<Button label={t("Order a service")} onPress={() => router.push("/order")} />} />
          </Card>
        )}
      </Section>

      {data.events.length ? (
        <Section title={t("Recent activity")} action={<Text onPress={() => router.push("/notifications")} style={[font.small, { color: colors.brand, fontWeight: "600" }]}>{t("See all")}</Text>}>
          <List>
            {data.events.slice(0, 3).map((event) => (
              <Row key={event.id} icon={event.readAt ? "notifications-outline" : "notifications"} iconTone={event.severity === "error" ? "danger" : event.severity === "warning" ? "warning" : "info"} title={event.title} subtitle={`${relativeTime(event.occurredAt, language)} · ${event.message}`} />
            ))}
          </List>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: space.md },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  balance: { fontSize: 34, fontWeight: "800", letterSpacing: -0.6 },
  stats: { flexDirection: "row", gap: space.md },
  actions: { flexDirection: "row", gap: space.sm },
  action: { flex: 1, alignItems: "center", gap: 6, paddingVertical: space.md, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
