import { useState } from "react";
import { View } from "react-native";

import { AuthShell } from "@/components/auth-shell";
import { Banner, Button, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";
import { space } from "@/theme";

export default function Mfa() {
  const { t } = useI18n();
  const { verifyMfa, signOut } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await verifyMfa(code);
    } catch (cause) {
      setError(authErrorMessage(cause).message);
    }
  };

  return (
    <AuthShell title={t("Two-step verification")} subtitle={t("Enter the 6-digit code from your authenticator app.")}>
      <View style={{ gap: space.md }}>
        <Field label={t("Code")} value={code} onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus maxLength={6} onSubmitEditing={() => void submit()} />
        {error ? <Banner tone="danger" title={t(error)} /> : null}
        <Button label={t("Verify")} disabled={code.length !== 6} onPress={submit} />
        <Button label={t("Use another account")} variant="ghost" onPress={signOut} />
      </View>
    </AuthShell>
  );
}
