// Public values only. This repository is public: no secret, service key or token belongs here.
// The Supabase publishable key is meant to ship in clients; every call is authorised by the
// signed-in user's own session on the server.

export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || "https://igihzeyfgwhnuiflamvn.supabase.co",
  supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_DA_Z7P8cQ0CNAA26nekJTg_Tm0LLaO8",
  // Cloudflare Turnstile site key of the dashboard (public). Supabase Auth requires a captcha
  // token for email sign-in, sign-up and password recovery.
  turnstileSiteKey: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAFAUaDQvnWWmZ0E1",
  // The captcha widget runs in a WebView that presents this origin, a domain the site key allows.
  turnstileOrigin: "https://dash.kmerhosting.com",
  dashUrl: "https://dash.kmerhosting.com",
  lxcUrl: process.env.EXPO_PUBLIC_LXC_URL || "https://lxc.kmerhosting.com",
  websiteUrl: "https://kmerhosting.com",
  webmailUrl: "https://mail.kmerhosting.com",
  // OAuth returns here. It must be listed in Supabase Auth > URL Configuration > Redirect URLs.
  oauthRedirect: "kmerhosting://auth/callback",
  // Confirmation and recovery emails open the web dashboard, which already handles them.
  emailRedirect: "https://dash.kmerhosting.com/auth/callback/",
  passwordResetRedirect: "https://dash.kmerhosting.com/reset-password/",
  supportEmail: "support@kmerhosting.com",
} as const;
