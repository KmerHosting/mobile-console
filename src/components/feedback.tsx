import Ionicons from "@expo/vector-icons/Ionicons";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { toneColors } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { font, radius, space, useColors } from "@/theme";

type Toast = { id: number; tone: "success" | "danger" | "info"; title: string; message?: string };
type Notify = (tone: Toast["tone"], title: string, message?: string) => void;

const ToastContext = createContext<Notify>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const colors = useColors();

  const notify = useCallback<Notify>((tone, title, message) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), tone, title, message });
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setToast(null));
    }, tone === "danger" ? 5000 : 3000);
  }, [opacity]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const c = toast ? toneColors(colors, toast.tone) : null;
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {toast && c ? (
        <Animated.View pointerEvents="none" style={[styles.wrap, { top: insets.top + space.sm, opacity }]}>
          <View style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name={toast.tone === "success" ? "checkmark-circle" : toast.tone === "danger" ? "alert-circle" : "information-circle"} size={20} color={c.fg} />
            <View style={{ flex: 1 }}>
              <Text style={[font.h3, { color: colors.text }]}>{toast.title}</Text>
              {toast.message ? <Text style={[font.small, { color: colors.textSecondary }]} numberOfLines={3}>{toast.message}</Text> : null}
            </View>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/** Runs an action, then says whether it worked. Returns true on success. */
export function useRun() {
  const notify = useToast();
  const { t } = useI18n();
  return useCallback(async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action();
      if (success) notify("success", success);
      return true;
    } catch (error) {
      notify("danger", t("That didn't work"), error instanceof Error ? t(error.message) : undefined);
      return false;
    }
  }, [notify, t]);
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.lg, right: space.lg, zIndex: 1000 },
  toast: { flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
});
