import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { type ComponentProps, type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { useI18n } from "@/lib/i18n";
import type { Tone } from "@/lib/services";
import { font, radius, space, useColors, type Palette } from "@/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function tap() {
  if (Platform.OS !== "web") void Haptics.selectionAsync().catch(() => undefined);
}

export function toneColors(colors: Palette, tone: Tone) {
  switch (tone) {
    case "success": return { fg: colors.success, bg: colors.successTint };
    case "warning": return { fg: colors.warning, bg: colors.warningTint };
    case "danger": return { fg: colors.danger, bg: colors.dangerTint };
    case "info": return { fg: colors.info, bg: colors.infoTint };
    default: return { fg: colors.textSecondary, bg: colors.neutralTint };
  }
}

/** A scrolling screen with pull to refresh. */
export function Screen(props: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  scroll?: boolean;
}) {
  const colors = useColors();
  const body = props.scroll === false ? (
    <View style={[styles.content, { flex: 1 }, props.contentStyle]}>{props.children}</View>
  ) : (
    <ScrollView
      contentContainerStyle={[styles.content, props.contentStyle]}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={props.onRefresh ? <RefreshControl refreshing={!!props.refreshing} onRefresh={props.onRefresh} tintColor={colors.brand} colors={[colors.brand]} /> : undefined}
    >
      {props.children}
    </ScrollView>
  );
  return <SafeAreaView edges={props.edges ?? []} style={{ flex: 1, backgroundColor: colors.background }}>{body}</SafeAreaView>;
}

export function Title({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ gap: 4, marginBottom: space.sm }}>
      <Text style={[font.title, { color: colors.text }]}>{children}</Text>
      {subtitle ? <Text style={[font.body, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const colors = useColors();
  const base = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Section({ title, action, children, style }: { title?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <View style={[{ gap: space.sm }, style]}>
      {title || action ? (
        <View style={styles.sectionHeader}>
          {title ? <Text style={[font.tiny, { color: colors.textSecondary, textTransform: "uppercase" }]}>{title}</Text> : <View />}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A grouped list, like a settings table. Children are Row elements. */
export function List({ children }: { children: ReactNode }) {
  const colors = useColors();
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {items.map((child, index) => (
        <View key={index}>
          {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

export function Row(props: {
  icon?: IconName;
  iconTone?: Tone;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  numberOfLines?: number;
}) {
  const colors = useColors();
  const tone = toneColors(colors, props.iconTone ?? "info");
  const content = (
    <View style={[styles.row, props.disabled && { opacity: 0.45 }]}>
      {props.icon ? (
        <View style={[styles.rowIcon, { backgroundColor: props.destructive ? colors.dangerTint : tone.bg }]}>
          <Ionicons name={props.icon} size={18} color={props.destructive ? colors.danger : tone.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof props.title === "string" ? (
          <Text numberOfLines={props.numberOfLines ?? 1} style={[font.body, { color: props.destructive ? colors.danger : colors.text, fontWeight: "500" }]}>{props.title}</Text>
        ) : props.title}
        {props.subtitle != null && props.subtitle !== "" ? (
          typeof props.subtitle === "string" ? <Text numberOfLines={2} style={[font.small, { color: colors.textSecondary }]}>{props.subtitle}</Text> : props.subtitle
        ) : null}
      </View>
      {props.right}
      {props.onPress && props.chevron !== false ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </View>
  );
  if (!props.onPress || props.disabled) return content;
  return (
    <Pressable onPress={() => { tap(); props.onPress?.(); }} style={({ pressed }) => pressed && { backgroundColor: colors.surfaceMuted }}>
      {content}
    </Pressable>
  );
}

export function KeyValue({ label, value, mono, onCopy }: { label: string; value: ReactNode; mono?: boolean; onCopy?: () => void }) {
  const colors = useColors();
  return (
    <Pressable disabled={!onCopy} onPress={onCopy} style={styles.kv}>
      <Text style={[font.small, { color: colors.textSecondary, flexShrink: 0 }]}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
        {typeof value === "string" || typeof value === "number" ? (
          <Text selectable numberOfLines={2} style={[mono ? font.mono : font.body, { color: colors.text, textAlign: "right", flexShrink: 1 }]}>{value}</Text>
        ) : value}
        {onCopy ? <Ionicons name="copy-outline" size={14} color={colors.textMuted} /> : null}
      </View>
    </Pressable>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void | Promise<unknown>;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const colors = useColors();
  const [busy, setBusy] = useState(false);
  const loading = props.loading || busy;
  const variant = props.variant ?? "primary";
  const palette = {
    primary: { bg: colors.brand, fg: colors.onBrand, border: colors.brand },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    danger: { bg: colors.dangerTint, fg: colors.danger, border: colors.dangerTint },
    ghost: { bg: "transparent", fg: colors.brand, border: "transparent" },
  }[variant];
  const press = async () => {
    tap();
    const result = props.onPress();
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setBusy(true);
      try {
        await result;
      } finally {
        setBusy(false);
      }
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled || loading}
      onPress={() => void press()}
      style={({ pressed }) => [
        styles.button,
        props.compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (props.disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        props.style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={palette.fg} /> : props.icon ? <Ionicons name={props.icon} size={18} color={palette.fg} /> : null}
      <Text style={[font.h3, { color: palette.fg, fontSize: props.compact ? 14 : 15 }]} numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

export function Pill({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const colors = useColors();
  const c = toneColors(colors, tone);
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <View style={[styles.dot, { backgroundColor: c.fg }]} />
      <Text style={[font.tiny, { color: c.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function Field(props: TextInputProps & { label?: string; hint?: string; error?: string | null; secure?: boolean }) {
  const colors = useColors();
  const [hidden, setHidden] = useState(true);
  const { label, hint, error, secure, style, ...input } = props;
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={[font.small, { color: colors.textSecondary, fontWeight: "600" }]}>{label}</Text> : null}
      <View style={[styles.field, { backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border }]}>
        <TextInput
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secure && hidden}
          autoCapitalize={secure ? "none" : input.autoCapitalize}
          {...input}
          style={[font.body, { flex: 1, color: colors.text, paddingVertical: Platform.OS === "ios" ? 12 : 8 }, style]}
        />
        {secure ? (
          <Pressable hitSlop={10} onPress={() => setHidden((value) => !value)} accessibilityLabel="Show or hide">
            <Ionicons name={hidden ? "eye-outline" : "eye-off-outline"} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[font.small, { color: colors.danger }]}>{error}</Text> : hint ? <Text style={[font.small, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  const colors = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceMuted }]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable key={option.value} onPress={() => { tap(); onChange(option.value); }} style={[styles.segment, active && { backgroundColor: colors.surface, shadowOpacity: 0.08 }]}>
            <Text numberOfLines={1} style={[font.small, { color: active ? colors.text : colors.textSecondary, fontWeight: active ? "700" : "500" }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ToggleRow({ title, subtitle, value, onChange, disabled, icon }: { title: string; subtitle?: string; value: boolean; onChange: (value: boolean) => void | Promise<unknown>; disabled?: boolean; icon?: IconName }) {
  const colors = useColors();
  const [pending, setPending] = useState<boolean | null>(null);
  const shown = pending ?? value;
  const change = async (next: boolean) => {
    tap();
    setPending(next);
    try {
      await onChange(next);
    } finally {
      setPending(null);
    }
  };
  return (
    <Row
      icon={icon}
      title={title}
      subtitle={subtitle}
      disabled={disabled}
      right={pending !== null ? <ActivityIndicator size="small" color={colors.brand} /> : <Switch value={shown} disabled={disabled} onValueChange={(next) => void change(next)} trackColor={{ true: colors.brand, false: colors.border }} thumbColor={Platform.OS === "android" ? colors.surface : undefined} />}
    />
  );
}

export function Progress({ value, tone = "info" }: { value: number | null; tone?: Tone }) {
  const colors = useColors();
  const ratio = value == null ? 0 : Math.max(0, Math.min(1, value));
  const fg = ratio > 0.9 ? colors.danger : ratio > 0.75 ? colors.warning : toneColors(colors, tone).fg;
  return (
    <View style={[styles.progress, { backgroundColor: colors.surfaceMuted }]}>
      <View style={{ width: `${ratio * 100}%`, height: "100%", backgroundColor: fg, borderRadius: radius.pill }} />
    </View>
  );
}

export function Meter({ label, used, total, value }: { label: string; used: string; total: string; value: number | null }) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.sectionHeader}>
        <Text style={[font.small, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[font.small, { color: colors.text, fontWeight: "600" }]}>{used} / {total}</Text>
      </View>
      <Progress value={value} />
    </View>
  );
}

export function Stat({ label, value, icon, tone = "info", onPress }: { label: string; value: string; icon: IconName; tone?: Tone; onPress?: () => void }) {
  const colors = useColors();
  const c = toneColors(colors, tone);
  return (
    <Card onPress={onPress} style={{ flex: 1, gap: space.sm, minWidth: 140 }}>
      <View style={[styles.rowIcon, { backgroundColor: c.bg }]}><Ionicons name={icon} size={18} color={c.fg} /></View>
      <Text style={[font.h2, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[font.small, { color: colors.textSecondary }]} numberOfLines={1}>{label}</Text>
    </Card>
  );
}

export function Banner({ tone = "info", title, message, action }: { tone?: Tone; title: string; message?: string; action?: ReactNode }) {
  const colors = useColors();
  const c = toneColors(colors, tone);
  const icon: IconName = tone === "danger" ? "alert-circle" : tone === "warning" ? "warning" : tone === "success" ? "checkmark-circle" : "information-circle";
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]}>
      <Ionicons name={icon} size={20} color={c.fg} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[font.h3, { color: c.fg }]}>{title}</Text>
        {message ? <Text style={[font.small, { color: colors.text }]}>{message}</Text> : null}
        {action}
      </View>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const colors = useColors();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.brand} />
      {label ? <Text style={[font.small, { color: colors.textSecondary }]}>{label}</Text> : null}
    </View>
  );
}

export function Empty({ icon = "file-tray-outline", title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.center, { paddingVertical: space.xxl }]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceMuted }]}><Ionicons name={icon} size={28} color={colors.textMuted} /></View>
      <Text style={[font.h3, { color: colors.text, textAlign: "center" }]}>{title}</Text>
      {message ? <Text style={[font.small, { color: colors.textSecondary, textAlign: "center", maxWidth: 300 }]}>{message}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  const message = error instanceof Error ? error.message : t("Something went wrong.");
  return (
    <Empty
      icon="cloud-offline-outline"
      title={t("Unable to load this page")}
      message={t(message)}
      action={onRetry ? <Button label={t("Try again")} variant="secondary" compact onPress={onRetry} /> : undefined}
    />
  );
}

export function confirm(title: string, message: string, action: string, cancel: string, destructive = false) {
  return new Promise<boolean>((resolve) => {
    Alert.alert(title, message, [
      { text: cancel, style: "cancel", onPress: () => resolve(false) },
      { text: action, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export function Gap({ size = space.lg }: { size?: number }) {
  return <View style={{ height: size }} />;
}

export function Inline({ children, gap = space.sm, wrap }: { children: ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap, flexWrap: wrap ? "wrap" : "nowrap" }}>{children}</View>;
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 52 },
  rowIcon: { width: 34, height: 34, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  kv: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.lg, paddingVertical: 6 },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg, minHeight: 48 },
  buttonCompact: { minHeight: 38, paddingHorizontal: space.md },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  field: { flexDirection: "row", alignItems: "center", gap: space.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 48 },
  segmented: { flexDirection: "row", borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.sm, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, shadowOpacity: 0 },
  progress: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  banner: { flexDirection: "row", gap: space.md, padding: space.md, borderRadius: radius.md, alignItems: "flex-start" },
  center: { alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
