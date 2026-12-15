/** A plain message for a Supabase Auth error, in English; screens translate it. */
export function authErrorMessage(error: unknown): { message: string; code: string | null } {
  const raw = error as { message?: string; code?: string; status?: number } | null;
  const code = raw?.code ?? null;
  const text = String(raw?.message || "").toLowerCase();
  if (code === "invalid_credentials" || text.includes("invalid login credentials")) return { code, message: "The email or password is incorrect." };
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) return { code: "email_not_confirmed", message: "Confirm your email address first. Check your inbox for the confirmation link." };
  if (code === "user_already_exists" || text.includes("already registered")) return { code, message: "An account already exists with this email. Sign in instead." };
  if (code === "weak_password" || text.includes("password should")) return { code, message: "Choose a stronger password: at least 10 characters with lowercase and uppercase letters, a digit and a symbol." };
  if (code === "captcha_failed" || text.includes("captcha")) return { code, message: "The security check failed. Complete it again and retry." };
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || raw?.status === 429) return { code, message: "Too many attempts. Wait a minute and try again." };
  if (code === "mfa_verification_failed" || text.includes("invalid totp")) return { code, message: "This code is not valid. Enter the current code from your authenticator app." };
  if (text.includes("network") || text.includes("fetch")) return { code, message: "KmerHosting could not be reached. Check your connection and try again." };
  return { code, message: raw?.message || "Something went wrong." };
}
