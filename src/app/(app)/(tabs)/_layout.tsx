import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";

import type { ColorValue } from "react-native";
import { useSummary, useTickets } from "@/hooks/queries";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/theme";

type Icon = keyof typeof Ionicons.glyphMap;

function icon(name: Icon, active: Icon) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => <Ionicons name={focused ? active : name} size={size} color={(color ?? undefined) as string | undefined} />;
}

export default function TabsLayout() {
  const colors = useColors();
  const { t } = useI18n();
  const summary = useSummary();
  const tickets = useTickets();
  const answered = (tickets.data ?? []).filter((ticket) => ticket.status === "answered").length;
  const debt = (summary.data?.debt?.balanceMicros ?? 0) > 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("Home"), tabBarIcon: icon("home-outline", "home") }} />
      <Tabs.Screen name="services" options={{ title: t("Services"), tabBarIcon: icon("grid-outline", "grid") }} />
      <Tabs.Screen name="billing" options={{ title: t("Billing"), tabBarIcon: icon("wallet-outline", "wallet"), tabBarBadge: debt ? "!" : undefined }} />
      <Tabs.Screen name="support" options={{ title: t("Support"), tabBarIcon: icon("chatbubbles-outline", "chatbubbles"), tabBarBadge: answered || undefined }} />
      <Tabs.Screen name="account" options={{ title: t("Account"), tabBarIcon: icon("person-circle-outline", "person-circle") }} />
    </Tabs>
  );
}
