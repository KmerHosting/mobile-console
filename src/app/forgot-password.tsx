import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";

import { AuthShell } from "@/components/auth-shell";
import { Turnstile, type TurnstileHandle } from "@/components/turnstile";
import { Banner, Button, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";
import { space } from "@/theme";

export default function ForgotPassword() {
  const { t, language } = useI18n();
  const router = useRouter();
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const turnstile = useRef<TurnstileHandle>(null);

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!captcha) return setError("Complete the security check first.");
    try {
      await sendPasswordReset(email, captcha);
      setSent(true);
    } catch (cause) {
      setError(authErrorMessage(cause).message);
    } finally {
      turnstile.current?.reset();
    }
  };

  return (
    <AuthShell title={t("Reset your password")} subtitle={t("We'll email you a link to choose a new password.")} onClose={() => router.back()}>
      {sent ? (
        <View style={{ gap: space.md }}>
          <Banner tone="success" title={t("Check your inbox")} message={t("If an account exists for {email}, a reset link is on its way.", { email: email.trim() })} />
          <Button label={t("Back to sign in")} onPress={() => router.back()} />
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          <Field label={t("Email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
          <Turnstile ref={turnstile} language={language} onToken={setCaptcha} />
          {error ? <Banner tone="danger" title={t(error)} /> : null}
          <Button label={t("Send reset link")} onPress={submit} />
        </View>
      )}
    </AuthShell>
  );
}
