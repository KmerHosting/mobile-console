import { useGlobalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Banner, Button, Loading } from "@/components/ui";
import { config } from "@/config";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { space, useColors } from "@/theme";

/** kmerhosting://auth/callback, reached when the system opens the OAuth redirect in the app. */
export default function AuthCallback() {
  const params = useGlobalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const { completeOAuth } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const colors = useColors();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams();
    if (params.code) query.set("code", String(params.code));
    if (params.error) query.set("error", String(params.error));
    if (params.error_description) query.set("error_description", String(params.error_description));
    completeOAuth(`${config.oauthRedirect}?${query.toString()}`)
      .then(() => router.replace("/"))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Something went wrong."));
  }, [params.code, params.error, params.error_description, completeOAuth, router]);

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: space.xl, gap: space.lg, backgroundColor: colors.background }}>
      {error ? (
        <>
          <Banner tone="danger" title={t("Sign-in didn't finish")} message={t(error)} />
          <Button label={t("Back to sign in")} onPress={() => router.replace("/sign-in")} />
        </>
      ) : <Loading label={t("Signing you in…")} />}
    </View>
  );
}
