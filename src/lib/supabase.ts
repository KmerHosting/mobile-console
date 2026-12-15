import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

import { config } from "@/config";
import { secureStorage } from "@/lib/secure-storage";

export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: {
    storage: secureStorage,
    storageKey: "kh-auth",
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export async function accessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  const expiresAt = Number(session?.expires_at || 0) * 1000;
  if (session?.access_token && (!expiresAt || expiresAt > Date.now() + 30_000)) return session.access_token;
  const refreshed = await supabase.auth.refreshSession();
  return refreshed.data.session?.access_token ?? null;
}
