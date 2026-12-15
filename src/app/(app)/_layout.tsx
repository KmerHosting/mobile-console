import { Stack } from "expo-router";

import { useI18n } from "@/lib/i18n";
import { useColors } from "@/theme";

export default function AppLayout() {
  const colors = useColors();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.brand,
        headerTitleStyle: { color: colors.text },
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("Home") }} />
      <Stack.Screen name="lxc/index" options={{ title: t("LXC servers") }} />
      <Stack.Screen name="lxc/[id]/index" options={{ title: t("Server") }} />
      <Stack.Screen name="lxc/[id]/terminal" options={{ title: t("Terminal"), headerStyle: { backgroundColor: colors.terminal }, headerTitleStyle: { color: "#e6edf3" }, headerTintColor: "#e6edf3" }} />
      <Stack.Screen name="kvm/[id]" options={{ title: t("KVM server") }} />
      <Stack.Screen name="domain/index" options={{ title: t("Domains") }} />
      <Stack.Screen name="domain/[id]" options={{ title: t("Domain") }} />
      <Stack.Screen name="domain/search" options={{ title: t("Find a domain") }} />
      <Stack.Screen name="hosting/index" options={{ title: t("Web hosting") }} />
      <Stack.Screen name="hosting/[id]" options={{ title: t("Hosting") }} />
      <Stack.Screen name="email/index" options={{ title: t("Email hosting") }} />
      <Stack.Screen name="email/[id]" options={{ title: t("Email") }} />
      <Stack.Screen name="service/[id]" options={{ title: t("Service") }} />
      <Stack.Screen name="notifications" options={{ title: t("Notifications") }} />
      <Stack.Screen name="topup" options={{ title: t("Add credit"), presentation: "modal" }} />
      <Stack.Screen name="renewals" options={{ title: t("Renewals") }} />
      <Stack.Screen name="invoices" options={{ title: t("Invoices and receipts") }} />
      <Stack.Screen name="credit" options={{ title: t("Credit history") }} />
      <Stack.Screen name="support/[id]" options={{ title: t("Ticket") }} />
      <Stack.Screen name="support/new" options={{ title: t("New ticket"), presentation: "modal" }} />
      <Stack.Screen name="sessions" options={{ title: t("Signed-in devices") }} />
      <Stack.Screen name="profile" options={{ title: t("Profile") }} />
      <Stack.Screen name="order" options={{ title: t("Order a service") }} />
    </Stack>
  );
}
