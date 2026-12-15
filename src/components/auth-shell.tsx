import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { tap } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { font, radius, space, useColors, useIsDark } from "@/theme";

export function AuthShell({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose?: () => void }) {
  const colors = useColors();
  const dark = useIsDark();
  const { language, setLanguage } = useI18n();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            {onClose ? (
              <Pressable hitSlop={12} onPress={onClose} accessibilityRole="button"><Ionicons name="close" size={26} color={colors.text} /></Pressable>
            ) : <View />}
            <Pressable
              onPress={() => { tap(); setLanguage(language === "fr" ? "en" : "fr"); }}
              style={[styles.lang, { borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityRole="button"
            >
              <Ionicons name="language-outline" size={16} color={colors.textSecondary} />
              <Text style={[font.small, { color: colors.text, fontWeight: "600" }]}>{language === "fr" ? "Français" : "English"}</Text>
            </Pressable>
          </View>
          <Image source={dark ? require("@/assets/images/logo-white.png") : require("@/assets/images/logo-blue.png")} style={styles.logo} contentFit="contain" />
          <View style={{ gap: 6 }}>
            <Text style={[font.title, { color: colors.text }]}>{title}</Text>
            {subtitle ? <Text style={[font.body, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function ProviderButton({ provider, onPress, disabled }: { provider: "google" | "github"; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  const { t } = useI18n();
  return (
    <Pressable
      disabled={disabled}
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.provider, { backgroundColor: colors.surface, borderColor: colors.border }, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Ionicons name={provider === "google" ? "logo-google" : "logo-github"} size={20} color={provider === "google" ? "#4285F4" : colors.text} />
      <Text style={[font.h3, { color: colors.text }]}>{provider === "google" ? t("Continue with Google") : t("Continue with GitHub")}</Text>
    </Pressable>
  );
}

export function OrDivider() {
  const colors = useColors();
  const { t } = useI18n();
  return (
    <View style={styles.or}>
      <View style={[styles.line, { backgroundColor: colors.border }]} />
      <Text style={[font.small, { color: colors.textMuted }]}>{t("or with your email")}</Text>
      <View style={[styles.line, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.xl, gap: space.xl, flexGrow: 1, maxWidth: 520, width: "100%", alignSelf: "center" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  lang: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  logo: { width: 190, height: 35 },
  provider: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md, minHeight: 50, borderRadius: radius.md, borderWidth: 1 },
  or: { flexDirection: "row", alignItems: "center", gap: space.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
