import { A, useNavigate } from "@solidjs/router";
import { createSignal, Show, type ParentProps } from "solid-js";

import { GoogleMark, Icon } from "../components/icon.tsx";
import { Banner, Button, Field, tap } from "../components/ui.tsx";
import { ApiError } from "../lib/api.ts";
import { oauthBusy, oauthError, resendConfirmation, sendPasswordReset, signInWithPassword, signInWithProvider, signOut, signUp, verifyMfa } from "../lib/auth.ts";
import { errorText, language, setLanguage, t } from "../lib/i18n.ts";
import { openExternal } from "../lib/open.ts";

type Problem = { message: string; code: string | null };

function problem(cause: unknown): Problem | null {
  if (cause instanceof ApiError && cause.code === "cancelled") return null;
  return { message: errorText(cause), code: cause instanceof ApiError ? cause.code : null };
}

export function AuthShell(props: ParentProps<{ title: string; subtitle?: string; onClose?: () => void }>) {
  return (
    <div class="auth">
      <div class="auth-inner">
        <div class="auth-top">
          <Show when={props.onClose} fallback={<span />}>
            <button class="icon-button" aria-label={t("Close")} onClick={() => props.onClose?.()}><Icon name="close" size={24} /></button>
          </Show>
          <button class="lang-button" onClick={() => { tap(); setLanguage(language() === "fr" ? "en" : "fr"); }}>
            <Icon name="language" size={16} />
            {language() === "fr" ? "Français" : "English"}
          </button>
        </div>
        <picture>
          <source srcset="/logo-white.png" media="(prefers-color-scheme: dark)" />
          <img class="auth-logo" src="/logo-blue.png" alt="KmerHosting" />
        </picture>
        <div class="title-block">
          <h2 class="title">{props.title}</h2>
          <Show when={props.subtitle}><p class="muted">{props.subtitle}</p></Show>
        </div>
        {props.children}
      </div>
    </div>
  );
}

function ProviderButtons(props: { disabled: boolean; onError: (problem: Problem | null) => void }) {
  const [busy, setBusy] = createSignal<string | null>(null);
  const start = async (provider: "google" | "github") => {
    props.onError(null);
    setBusy(provider);
    try {
      await signInWithProvider(provider);
    } catch (cause) {
      props.onError(problem(cause));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div class="stack">
      <Button variant="secondary" leading={<GoogleMark />} label={t("Continue with Google")} loading={busy() === "google"} disabled={props.disabled || oauthBusy()} onClick={() => start("google")} />
      <Button variant="secondary" icon="github" label={t("Continue with GitHub")} loading={busy() === "github"} disabled={props.disabled || oauthBusy()} onClick={() => start("github")} />
    </div>
  );
}

function OrDivider() {
  return <div class="or"><span />{t("or with your email")}<span /></div>;
}

const validEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

/** The same rule as Supabase Auth: 10 characters or more with lower and upper case, a digit and a symbol. */
export function strongPassword(value: string) {
  return value.length >= 10 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}

export function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal<Problem | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [busy, setBusy] = createSignal<"email" | "resend" | null>(null);

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email().trim() || !password()) return setError({ code: null, message: t("Enter your email and password.") });
    setBusy("email");
    try {
      await signInWithPassword(email(), password());
    } catch (cause) {
      setError(problem(cause));
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy("resend");
    try {
      await resendConfirmation(email());
      setError(null);
      setNotice(t("A new confirmation link is on its way to {email}.", { email: email().trim() }));
    } catch (cause) {
      setError(problem(cause));
    } finally {
      setBusy(null);
    }
  };

  const shown = () => error() ?? (oauthError() ? { message: t(oauthError()!), code: null } : null);

  return (
    <AuthShell title={t("Sign in")} subtitle={t("Manage all your KmerHosting services in one place.")}>
      <ProviderButtons disabled={busy() !== null} onError={setError} />
      <Show when={oauthBusy()}><Banner tone="info" title={t("Finishing the sign-in…")} /></Show>
      <OrDivider />
      <form class="stack" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Field label={t("Email")} value={email()} onValue={setEmail} type="email" autocomplete="email" autocapitalize="off" inputmode="email" placeholder="you@example.com" />
        <Field label={t("Password")} value={password()} onValue={setPassword} secure autocomplete="current-password" enterkeyhint="go" />
        <A class="link end" href="/forgot-password">{t("Forgot password?")}</A>
        <Show when={shown()}>
          {(current) => (
            <Banner
              tone="danger"
              title={current().message}
              action={current().code === "email_not_confirmed" ? <Button compact block={false} variant="ghost" label={t("Send the link again")} loading={busy() === "resend"} onClick={resend} /> : undefined}
            />
          )}
        </Show>
        <Show when={notice()}><Banner tone="success" title={notice()!} /></Show>
        <Button type="submit" label={t("Sign in")} loading={busy() === "email"} disabled={busy() !== null && busy() !== "email"} onClick={() => undefined} />
        <p class="muted small center-text">{t("A short security check opens before you sign in with your email.")}</p>
      </form>
      <p class="center-text">
        <span class="muted">{t("New to KmerHosting?")} </span>
        <a class="link" onClick={() => navigate("/sign-up")}>{t("Create an account")}</a>
      </p>
    </AuthShell>
  );
}

export function SignUp() {
  const navigate = useNavigate();
  const [fullName, setFullName] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal<Problem | null>(null);
  const [sentTo, setSentTo] = createSignal<string | null>(null);

  const submit = async () => {
    setError(null);
    if (fullName().trim().length < 2) return setError({ code: null, message: t("Enter your full name.") });
    if (!validEmail(email())) return setError({ code: null, message: t("Enter a valid email address.") });
    if (!strongPassword(password())) return setError({ code: null, message: t("Choose a stronger password: at least 10 characters with lowercase and uppercase letters, a digit and a symbol.") });
    try {
      const result = await signUp({ fullName: fullName(), email: email(), password: password() });
      if (result === "confirm_email") setSentTo(email().trim());
    } catch (cause) {
      setError(problem(cause));
    }
  };

  return (
    <Show
      when={!sentTo()}
      fallback={
        <AuthShell title={t("Check your inbox")} subtitle={t("We sent a confirmation link to {email}. Open it, then come back to sign in.", { email: sentTo()! })} onClose={() => navigate("/sign-in", { replace: true })}>
          <Button label={t("Back to sign in")} onClick={() => navigate("/sign-in", { replace: true })} />
        </AuthShell>
      }
    >
      <AuthShell title={t("Create your account")} subtitle={t("One account for domains, hosting, email and servers.")} onClose={() => history.back()}>
        <ProviderButtons disabled={false} onError={setError} />
        <OrDivider />
        <form class="stack" onSubmit={(event) => event.preventDefault()}>
          <Field label={t("Full name")} value={fullName()} onValue={setFullName} autocomplete="name" />
          <Field label={t("Email")} value={email()} onValue={setEmail} type="email" autocomplete="email" autocapitalize="off" inputmode="email" />
          <Field label={t("Password")} value={password()} onValue={setPassword} secure autocomplete="new-password" hint={t("10+ characters, upper and lower case, a digit and a symbol.")} />
          <Show when={error()}><Banner tone="danger" title={error()!.message} /></Show>
          <Button label={t("Create account")} onClick={submit} />
          <p class="muted small center-text">
            {t("By creating an account you accept the")}{" "}
            <a class="link" onClick={() => void openExternal("https://kmerhosting.com/legal/terms")}>{t("terms of service")}</a>.
          </p>
        </form>
        <a class="link center-text" onClick={() => navigate("/sign-in", { replace: true })}>{t("I already have an account")}</a>
      </AuthShell>
    </Show>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const [sent, setSent] = createSignal(false);

  const submit = async () => {
    setError(null);
    if (!validEmail(email())) return setError(t("Enter a valid email address."));
    try {
      await sendPasswordReset(email());
      setSent(true);
    } catch (cause) {
      const found = problem(cause);
      if (found) setError(found.message);
    }
  };

  return (
    <AuthShell title={t("Reset your password")} subtitle={t("We'll email you a link to choose a new password.")} onClose={() => history.back()}>
      <Show
        when={!sent()}
        fallback={
          <div class="stack">
            <Banner tone="success" title={t("Check your inbox")} message={t("If an account exists for {email}, a reset link is on its way.", { email: email().trim() })} />
            <Button label={t("Back to sign in")} onClick={() => history.back()} />
          </div>
        }
      >
        <form class="stack" onSubmit={(event) => event.preventDefault()}>
          <Field label={t("Email")} value={email()} onValue={setEmail} type="email" autocomplete="email" autocapitalize="off" inputmode="email" />
          <Show when={error()}><Banner tone="danger" title={error()!} /></Show>
          <Button label={t("Send reset link")} onClick={submit} />
        </form>
      </Show>
    </AuthShell>
  );
}

export function Mfa() {
  const [code, setCode] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await verifyMfa(code());
    } catch (cause) {
      setError(errorText(cause));
    }
  };

  return (
    <AuthShell title={t("Two-step verification")} subtitle={t("Enter the 6-digit code from your authenticator app.")}>
      <form class="stack" onSubmit={(event) => event.preventDefault()}>
        <Field label={t("Code")} value={code()} onValue={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))} inputmode="numeric" autocomplete="one-time-code" maxLength={6} autofocus />
        <Show when={error()}><Banner tone="danger" title={error()!} /></Show>
        <Button label={t("Verify")} disabled={code().length !== 6} onClick={submit} />
        <Button label={t("Use another account")} variant="ghost" onClick={signOut} />
      </form>
    </AuthShell>
  );
}
