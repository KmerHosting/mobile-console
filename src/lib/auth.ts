import { listen } from "@tauri-apps/api/event";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { createSignal } from "solid-js";

import { call } from "./api.ts";
import { language } from "./i18n.ts";
import { openExternal } from "./open.ts";
import { clearQueries } from "./query.ts";

export type AuthState = {
  signedIn: boolean;
  userId: string | null;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  provider: string | null;
  mfaFactorId: string | null;
};

const signedOut: AuthState = { signedIn: false, userId: null, email: null, name: null, avatarUrl: null, provider: null, mfaFactorId: null };

const [auth, setAuthSignal] = createSignal<AuthState>(signedOut);
const [ready, setReady] = createSignal(false);
/** An OAuth sign-in that came back with an error, for the sign-in screen to show. */
const [oauthError, setOauthError] = createSignal<string | null>(null);
const [oauthBusy, setOauthBusy] = createSignal(false);

export { auth, ready, oauthError, oauthBusy };

function setAuth(next: AuthState) {
  const previous = auth();
  if (previous.userId !== next.userId) clearQueries();
  setAuthSignal(next);
}

async function finishOAuth(urls: string[] | null | undefined) {
  const url = urls?.find((item) => item.startsWith("kmerhosting://auth/callback"));
  if (!url) return;
  setOauthBusy(true);
  setOauthError(null);
  try {
    setAuth(await call<AuthState>("auth_oauth_finish", { url }));
  } catch (error) {
    setOauthError(error instanceof Error ? error.message : "Unable to sign in.");
  } finally {
    setOauthBusy(false);
  }
}

/** Loads the saved session and listens for sign-in returns and ended sessions. */
export async function startAuth() {
  await listen<AuthState>("auth-changed", (event) => setAuth(event.payload)).catch(() => undefined);
  await onOpenUrl((urls) => void finishOAuth(urls)).catch(() => undefined);
  try {
    setAuth(await call<AuthState>("auth_state"));
  } catch {
    setAuth(signedOut);
  }
  // A sign-in that returned while the app was closed.
  await finishOAuth(await getCurrent().catch(() => null));
  setReady(true);
}

export async function signInWithProvider(provider: "google" | "github") {
  setOauthError(null);
  const url = await call<string>("auth_oauth_url", { provider });
  await openExternal(url);
}

/** The Turnstile token Supabase Auth asks for on email sign-in, sign-up and recovery. */
export function captcha() {
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  return call<string>("captcha", { language: language(), dark });
}

export async function signInWithPassword(email: string, password: string) {
  const captchaToken = await captcha();
  setAuth(await call<AuthState>("auth_sign_in", { input: { email, password, captchaToken } }));
}

export async function signUp(input: { fullName: string; email: string; password: string }) {
  const captchaToken = await captcha();
  const result = await call<{ status: "signed_in" | "confirm_email"; state: AuthState }>("auth_sign_up", { input: { ...input, captchaToken, language: language() } });
  if (result.status === "signed_in") setAuth(result.state);
  return result.status;
}

export async function resendConfirmation(email: string) {
  const captchaToken = await captcha();
  await call("auth_resend", { input: { email, captchaToken } });
}

export async function sendPasswordReset(email: string) {
  const captchaToken = await captcha();
  await call("auth_recover", { input: { email, captchaToken } });
}

export async function verifyMfa(code: string) {
  const factorId = auth().mfaFactorId;
  if (!factorId) throw new Error("No authenticator app is set up on this account.");
  setAuth(await call<AuthState>("auth_mfa_verify", { factorId, code }));
}

export async function signOut() {
  await call("auth_sign_out").catch(() => undefined);
  setAuth(signedOut);
}
