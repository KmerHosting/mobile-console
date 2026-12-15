import type { Session } from "@supabase/supabase-js";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { config } from "@/config";
import { dash, resetProductWarmup } from "@/lib/api";
import { closeLxcSession } from "@/lib/lxc";
import { parseAuthRedirect } from "@/lib/text";
import { supabase } from "@/lib/supabase";

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = "google" | "github";
type MfaState = { required: boolean; factorId: string | null };

type Auth = {
  ready: boolean;
  session: Session | null;
  mfa: MfaState;
  signInWithProvider: (provider: OAuthProvider) => Promise<"signed_in" | "cancelled">;
  completeOAuth: (url: string) => Promise<boolean>;
  signInWithPassword: (email: string, password: string, captchaToken: string) => Promise<void>;
  signUp: (input: { fullName: string; email: string; password: string; captchaToken: string; language: string }) => Promise<"confirm_email" | "signed_in">;
  resendConfirmation: (email: string, captchaToken: string) => Promise<void>;
  sendPasswordReset: (email: string, captchaToken: string) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

/** Reads the code (or the error) that Supabase put on the OAuth redirect. */

async function mfaState(): Promise<MfaState> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!data || data.nextLevel !== "aal2" || data.currentLevel === "aal2") return { required: false, factorId: null };
  const factors = await supabase.auth.mfa.listFactors();
  const factor = factors.data?.totp?.find((item) => item.status === "verified") ?? null;
  return { required: !!factor, factorId: factor?.id ?? null };
}

export function AuthProvider({ children, onSignedOut }: { children: ReactNode; onSignedOut?: () => void }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [mfa, setMfa] = useState<MfaState>({ required: false, factorId: null });
  const exchanging = useRef<Promise<boolean> | null>(null);
  const signedOutRef = useRef(onSignedOut);
  signedOutRef.current = onSignedOut;

  const refreshMfa = useCallback(async (next: Session | null) => {
    setMfa(next ? await mfaState().catch(() => ({ required: false, factorId: null })) : { required: false, factorId: null });
  }, []);

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      await refreshMfa(data.session);
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "SIGNED_OUT") {
        setMfa({ required: false, factorId: null });
        resetProductWarmup();
        void closeLxcSession();
        signedOutRef.current?.();
      }
      if (event === "SIGNED_IN" || event === "MFA_CHALLENGE_VERIFIED") void refreshMfa(next);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [refreshMfa]);

  const afterSignIn = useCallback(async () => {
    // Creates or links the dashboard profile, as the web dashboard does after each sign-in.
    await dash("/auth/profile/ensure", {}).catch(() => undefined);
    const { data } = await supabase.auth.getSession();
    await refreshMfa(data.session);
    setSession(data.session);
  }, [refreshMfa]);

  const completeOAuth = useCallback(async (url: string) => {
    if (exchanging.current) return exchanging.current;
    const run = (async () => {
      const { code, error } = parseAuthRedirect(url);
      if (error) throw new Error(error);
      if (!code) return false;
      const result = await supabase.auth.exchangeCodeForSession(code);
      if (result.error) {
        // The other path (the router or the auth session) may have used the code already.
        const current = await supabase.auth.getSession();
        if (current.data.session) return true;
        throw result.error;
      }
      await afterSignIn();
      return true;
    })();
    exchanging.current = run;
    try {
      return await run;
    } finally {
      exchanging.current = null;
    }
  }, [afterSignIn]);

  const signInWithProvider = useCallback(async (provider: OAuthProvider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: config.oauthRedirect, skipBrowserRedirect: true },
    });
    if (error || !data.url) throw error ?? new Error("Unable to start the sign-in.");
    const result = await WebBrowser.openAuthSessionAsync(data.url, config.oauthRedirect, { preferEphemeralSession: false });
    if (result.type !== "success") {
      const current = await supabase.auth.getSession();
      return current.data.session ? "signed_in" : "cancelled";
    }
    return (await completeOAuth(result.url)) ? "signed_in" : "cancelled";
  }, [completeOAuth]);

  const signInWithPassword = useCallback(async (email: string, password: string, captchaToken: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } });
    if (error) throw error;
    await afterSignIn();
  }, [afterSignIn]);

  const signUp = useCallback<Auth["signUp"]>(async ({ fullName, email, password, captchaToken, language }) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: config.emailRedirect,
        captchaToken,
        data: { full_name: fullName.trim(), source: "mobile-console", preferred_language: language },
      },
    });
    if (error) throw error;
    if (data.session) {
      await afterSignIn();
      return "signed_in";
    }
    return "confirm_email";
  }, [afterSignIn]);

  const resendConfirmation = useCallback(async (email: string, captchaToken: string) => {
    const { error } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: config.emailRedirect, captchaToken } });
    if (error) throw error;
  }, []);

  const sendPasswordReset = useCallback(async (email: string, captchaToken: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: config.passwordResetRedirect, captchaToken });
    if (error) throw error;
  }, []);

  const verifyMfa = useCallback(async (code: string) => {
    if (!mfa.factorId) throw new Error("No authenticator app is set up on this account.");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfa.factorId, code: code.replace(/\s+/g, "") });
    if (error) throw error;
    await afterSignIn();
  }, [mfa.factorId, afterSignIn]);

  const signOut = useCallback(async () => {
    await closeLxcSession().catch(() => undefined);
    await supabase.auth.signOut({ scope: "local" });
  }, []);

  const value = useMemo<Auth>(() => ({
    ready, session, mfa, signInWithProvider, completeOAuth, signInWithPassword, signUp, resendConfirmation, sendPasswordReset, verifyMfa, signOut,
  }), [ready, session, mfa, signInWithProvider, completeOAuth, signInWithPassword, signUp, resendConfirmation, sendPasswordReset, verifyMfa, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth outside AuthProvider");
  return value;
}

export { parseAuthRedirect };
