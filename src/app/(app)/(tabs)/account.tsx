import * as Application from "expo-application";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { StyleSheet, Text, View } from "react-native";

import { Card, List, Row, Screen, Section, Segmented, Title, confirm } from "@/components/ui";
import { config } from "@/config";
import { useSummary } from "@/hooks/queries";
import { useAuth } from "@/lib/auth";
import { initials } from "@/lib/format";
import { useI18n, type Language } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

export default function Account() {
  const router = useRouter();
  const colors = useColors();
  const { t, language, setLanguage } = useI18n();
  const { session, signOut } = useAuth();
  const summary = useSummary();
  const profile = summary.data?.profile;
  const provider = String(session?.user.app_metadata?.provider || "email");

  const leave = async () => {
    if (await confirm(t("Sign out?"), t("You'll need to sign in again to manage your services."), t("Sign out"), t("Cancel"), true)) await signOut();
  };

  return (
    <Screen edges={["top"]} refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()}>
      <Title>{t("Account")}</Title>
      <Card onPress={() => router.push("/profile")} style={styles.profile}>
        <View style={[styles.avatar, { backgroundColor: colors.brandTint }]}>
          <Text style={[font.h2, { color: colors.brand }]}>{initials(profile?.fullName)}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[font.h3, { color: colors.text }]} numberOfLines={1}>{profile?.fullName || "—"}</Text>
          <Text style={[font.small, { color: colors.textSecondary }]} numberOfLines={1}>{profile?.email || session?.user.email}</Text>
          {profile?.customerId ? <Text style={[font.small, { color: colors.textMuted }]}>{t("Customer ID")} {profile.customerId}</Text> : null}
        </View>
      </Card>

      <Section title={t("Security")}>
        <List>
          <Row icon="person-outline" title={t("Profile")} subtitle={t("Name, phone and address")} onPress={() => router.push("/profile")} />
          <Row icon="phone-portrait-outline" title={t("Signed-in devices")} subtitle={t("See and sign out other sessions")} onPress={() => router.push("/sessions")} />
          <Row icon="key-outline" title={t("Sign-in method")} subtitle={provider === "google" ? "Google" : provider === "github" ? "GitHub" : t("Email and password")} />
        </List>
      </Section>

      <Section title={t("Language")}>
        <Segmented<Language> value={language} onChange={setLanguage} options={[{ value: "fr", label: "Français" }, { value: "en", label: "English" }]} />
      </Section>

      <Section title={t("More")}>
        <List>
          <Row icon="notifications-outline" title={t("Notifications")} onPress={() => router.push("/notifications")} />
          <Row icon="desktop-outline" title={t("Open the web dashboard")} subtitle="dash.kmerhosting.com" onPress={() => void WebBrowser.openBrowserAsync(config.dashUrl)} />
          <Row icon="document-lock-outline" title={t("Terms and privacy")} onPress={() => void WebBrowser.openBrowserAsync(`${config.websiteUrl}/legal/privacy`)} />
          <Row icon="log-out-outline" title={t("Sign out")} destructive onPress={() => void leave()} chevron={false} />
        </List>
      </Section>
      <Text style={[font.small, { color: colors.textMuted, textAlign: "center" }]}>
        KmerHosting {Application.nativeApplicationVersion ?? ""} ({Application.nativeBuildVersion ?? ""})
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: space.lg },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
