import { Link, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { AuthShell, OrDivider, ProviderButton } from "@/components/auth-shell";
import { Turnstile, type TurnstileHandle } from "@/components/turnstile";
import { Banner, Button, Field } from "@/components/ui";
import { config } from "@/config";
import { useAuth, type OAuthProvider } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";
import { font, space, useColors } from "@/theme";

export default function SignUp() {
  const { t, language } = useI18n();
  const colors = useColors();
  const router = useRouter();
  const { signInWithProvider, signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<OAuthProvider | "email" | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const oauth = async (provider: OAuthProvider) => {
    setError(null);
    setBusy(provider);
    try {
      await signInWithProvider(provider);
    } catch (cause) {
      setError(authErrorMessage(cause).message);
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setError(null);
    if (fullName.trim().length < 2) return setError("Enter your full name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!strongPassword(password)) return setError("Choose a stronger password: at least 10 characters with lowercase and uppercase letters, a digit and a symbol.");
    if (!captcha) return setError("Complete the security check first.");
    setBusy("email");
    try {
      const result = await signUp({ fullName, email, password, captchaToken: captcha, language });
      if (result === "confirm_email") setSentTo(email.trim());
    } catch (cause) {
      setError(authErrorMessage(cause).message);
    } finally {
      turnstile.current?.reset();
      setBusy(null);
    }
  };

  if (sentTo) {
    return (
      <AuthShell title={t("Check your inbox")} subtitle={t("We sent a confirmation link to {email}. Open it, then come back to sign in.", { email: sentTo })} onClose={() => router.back()}>
        <Button label={t("Back to sign in")} onPress={() => router.back()} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("Create your account")} subtitle={t("One account for domains, hosting, email and servers.")} onClose={() => router.back()}>
      <View style={{ gap: space.md }}>
        <ProviderButton provider="google" disabled={busy !== null} onPress={() => void oauth("google")} />
        <ProviderButton provider="github" disabled={busy !== null} onPress={() => void oauth("github")} />
      </View>
      <OrDivider />
      <View style={{ gap: space.md }}>
        <Field label={t("Full name")} value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" />
        <Field label={t("Email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field label={t("Password")} value={password} onChangeText={setPassword} secure autoComplete="new-password" textContentType="newPassword" hint={t("10+ characters, upper and lower case, a digit and a symbol.")} />
        <Turnstile ref={turnstile} language={language} onToken={setCaptcha} />
        {error ? <Banner tone="danger" title={t(error)} /> : null}
        <Button label={t("Create account")} loading={busy === "email"} disabled={busy !== null && busy !== "email"} onPress={submit} />
        <Text style={[font.small, { color: colors.textMuted, textAlign: "center" }]}>
          {t("By creating an account you accept the")}{" "}
          <Text style={{ color: colors.brand }} onPress={() => void WebBrowser.openBrowserAsync(`${config.websiteUrl}/legal/terms`)}>{t("terms of service")}</Text>.
        </Text>
      </View>
      <Link href="/sign-in" replace style={[font.body, { color: colors.brand, fontWeight: "600", textAlign: "center" }]}>{t("I already have an account")}</Link>
    </AuthShell>
  );
}

/** The same rule as Supabase Auth: 10 characters or more with lower and upper case, a digit and a symbol. */
function strongPassword(value: string) {
  return value.length >= 10 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}
