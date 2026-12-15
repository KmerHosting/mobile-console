import { Link, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { AuthShell, OrDivider, ProviderButton } from "@/components/auth-shell";
import { Turnstile, type TurnstileHandle } from "@/components/turnstile";
import { Banner, Button, Field } from "@/components/ui";
import { useAuth, type OAuthProvider } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

export default function SignIn() {
  const { t, language } = useI18n();
  const colors = useColors();
  const router = useRouter();
  const { signInWithProvider, signInWithPassword, resendConfirmation } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; code: string | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<OAuthProvider | "email" | "resend" | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const oauth = async (provider: OAuthProvider) => {
    setError(null);
    setBusy(provider);
    try {
      await signInWithProvider(provider);
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) return setError({ code: null, message: "Enter your email and password." });
    if (!captcha) return setError({ code: null, message: "Complete the security check first." });
    setBusy("email");
    try {
      await signInWithPassword(email, password, captcha);
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      turnstile.current?.reset();
      setBusy(null);
    }
  };

  const resend = async () => {
    if (!captcha) return setError({ code: "email_not_confirmed", message: "Complete the security check first." });
    setBusy("resend");
    try {
      await resendConfirmation(email, captcha);
      setError(null);
      setNotice(t("A new confirmation link is on its way to {email}.", { email: email.trim() }));
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      turnstile.current?.reset();
      setBusy(null);
    }
  };

  return (
    <AuthShell title={t("Sign in")} subtitle={t("Manage all your KmerHosting services in one place.")}>
      <View style={{ gap: space.md }}>
        <ProviderButton provider="google" disabled={busy !== null} onPress={() => void oauth("google")} />
        <ProviderButton provider="github" disabled={busy !== null} onPress={() => void oauth("github")} />
      </View>
      <OrDivider />
      <View style={{ gap: space.md }}>
        <Field label={t("Email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com" />
        <Field label={t("Password")} value={password} onChangeText={setPassword} secure autoComplete="current-password" textContentType="password" onSubmitEditing={() => void submit()} returnKeyType="go" />
        <Link href="/forgot-password" style={[font.small, { color: colors.brand, fontWeight: "600", alignSelf: "flex-end" }]}>{t("Forgot password?")}</Link>
        <Turnstile ref={turnstile} language={language} onToken={setCaptcha} />
        {error ? (
          <Banner
            tone="danger"
            title={t(error.message)}
            action={error.code === "email_not_confirmed" ? <Button compact variant="ghost" label={t("Send the link again")} loading={busy === "resend"} onPress={resend} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} /> : undefined}
          />
        ) : null}
        {notice ? <Banner tone="success" title={notice} /> : null}
        <Button label={t("Sign in")} loading={busy === "email"} disabled={busy !== null && busy !== "email"} onPress={submit} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
        <Text style={[font.body, { color: colors.textSecondary }]}>{t("New to KmerHosting?")}</Text>
        <Text onPress={() => router.push("/sign-up")} style={[font.body, { color: colors.brand, fontWeight: "600" }]}>{t("Create an account")}</Text>
      </View>
    </AuthShell>
  );
}
