//! Pure logic of the KmerHosting mobile console: PKCE, OAuth redirects, Supabase
//! Auth tokens and errors, KmerHosting API errors, the LXC portal's cookie and
//! ticket, and the rules on what the app may send (payments, KVM orders).
//! Nothing here touches the network, Tauri or Android.

use base64::engine::general_purpose::{URL_SAFE_NO_PAD, STANDARD};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

/// Public values. This repository is public: no secret, service key or token belongs here.
/// The publishable key is meant to ship in clients; the user's own session authorises each call.
pub mod config {
    pub const SUPABASE_URL: &str = "https://igihzeyfgwhnuiflamvn.supabase.co";
    pub const SUPABASE_PUBLISHABLE_KEY: &str = "sb_publishable_DA_Z7P8cQ0CNAA26nekJTg_Tm0LLaO8";
    pub const LXC_URL: &str = "https://lxc.kmerhosting.com";
    pub const LXC_WS_URL: &str = "wss://lxc.kmerhosting.com/terminal-ws";
    pub const DASH_URL: &str = "https://dash.kmerhosting.com";
    /// OAuth returns here; it is listed in Supabase Auth's redirect URLs.
    pub const OAUTH_REDIRECT: &str = "kmerhosting://auth/callback";
    /// Confirmation and recovery emails open the web dashboard, which handles them.
    pub const EMAIL_REDIRECT: &str = "https://dash.kmerhosting.com/auth/callback/";
    pub const PASSWORD_RESET_REDIRECT: &str = "https://dash.kmerhosting.com/reset-password/";
}

/// An error the app shows: a message in English (the UI translates it), a code and the HTTP status.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AppError {
    pub message: String,
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

impl AppError {
    pub fn new(code: &str, message: &str) -> Self {
        Self { message: message.into(), code: code.into(), status: None, details: None }
    }
    pub fn with_status(mut self, status: u16) -> Self {
        self.status = Some(status);
        self
    }
    pub fn network() -> Self {
        Self::new("network_error", "KmerHosting could not be reached. Check your connection and try again.")
    }
    pub fn session_required() -> Self {
        Self::new("session_required", "Sign in again to continue.").with_status(401)
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} ({})", self.message, self.code)
    }
}

// ---------------------------------------------------------------- PKCE

/// The PKCE verifier and its S256 challenge, from 32 random bytes.
pub fn pkce_pair(random: &[u8; 32]) -> (String, String) {
    let verifier = URL_SAFE_NO_PAD.encode(random);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

/// The address that starts a Google or GitHub sign-in with Supabase Auth.
pub fn authorize_url(provider: &str, challenge: &str) -> Result<String, AppError> {
    if provider != "google" && provider != "github" {
        return Err(AppError::new("unsupported_provider", "This sign-in method is not available."));
    }
    let mut url = url::Url::parse(&format!("{}/auth/v1/authorize", config::SUPABASE_URL)).expect("valid base url");
    url.query_pairs_mut()
        .append_pair("provider", provider)
        .append_pair("redirect_to", config::OAUTH_REDIRECT)
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "s256");
    Ok(url.to_string())
}

/// What an OAuth redirect carries: the PKCE code or an error.
#[derive(Debug, Default, PartialEq)]
pub struct Redirect {
    pub code: Option<String>,
    pub error: Option<String>,
}

/// Reads the code (or the error) from the query or the fragment of an OAuth redirect.
pub fn parse_redirect(raw: &str) -> Redirect {
    let query = raw.split_once('?').map(|(_, q)| q.split('#').next().unwrap_or("")).unwrap_or("");
    let fragment = raw.split_once('#').map(|(_, f)| f).unwrap_or("");
    let get = |key: &str| {
        for part in [query, fragment] {
            for (k, v) in url::form_urlencoded::parse(part.as_bytes()) {
                if k == key && !v.is_empty() {
                    return Some(v.into_owned());
                }
            }
        }
        None
    };
    Redirect { code: get("code"), error: get("error_description").or_else(|| get("error")) }
}

/// True for the app's own OAuth return address.
pub fn is_oauth_redirect(raw: &str) -> bool {
    raw.starts_with(config::OAUTH_REDIRECT)
}

// ---------------------------------------------------------------- Tokens and sessions

/// The claims of a JWT, without checking its signature (the server checks it).
pub fn jwt_claims(token: &str) -> Option<Value> {
    let payload = token.split('.').nth(1)?;
    let bytes = URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// A Supabase Auth session as the app keeps it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Session {
    pub access_token: String,
    pub refresh_token: String,
    /// Unix seconds.
    pub expires_at: i64,
    pub user: Value,
}

impl Session {
    /// Builds a session from a token response of Supabase Auth.
    pub fn from_token_response(body: &Value, now: i64) -> Option<Self> {
        let access_token = body.get("access_token")?.as_str()?.to_string();
        let refresh_token = body.get("refresh_token")?.as_str()?.to_string();
        let expires_at = body
            .get("expires_at")
            .and_then(Value::as_i64)
            .or_else(|| body.get("expires_in").and_then(Value::as_i64).map(|s| now + s))
            .unwrap_or(now + 3600);
        let user = body.get("user").cloned().unwrap_or(Value::Null);
        Some(Self { access_token, refresh_token, expires_at, user })
    }

    /// Whether the access token should be refreshed before use (30 seconds of margin).
    pub fn needs_refresh(&self, now: i64) -> bool {
        self.expires_at <= now + 30
    }

    /// The assurance level of the access token: "aal1" or "aal2".
    pub fn assurance(&self) -> String {
        jwt_claims(&self.access_token)
            .and_then(|c| c.get("aal").and_then(Value::as_str).map(String::from))
            .unwrap_or_else(|| "aal1".into())
    }

    /// The verified authenticator app of the user, if any.
    pub fn totp_factor(&self) -> Option<String> {
        self.user.get("factors")?.as_array()?.iter().find_map(|f| {
            let verified = f.get("status").and_then(Value::as_str) == Some("verified");
            let totp = f.get("factor_type").and_then(Value::as_str) == Some("totp");
            if verified && totp { f.get("id").and_then(Value::as_str).map(String::from) } else { None }
        })
    }

    /// The factor to verify when the account has an authenticator app and this session has not used it.
    pub fn mfa_factor_needed(&self) -> Option<String> {
        if self.assurance() == "aal2" { None } else { self.totp_factor() }
    }
}

/// What the UI knows of the signed-in user.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthState {
    pub signed_in: bool,
    pub user_id: Option<String>,
    pub email: Option<String>,
    pub name: Option<String>,
    pub avatar_url: Option<String>,
    pub provider: Option<String>,
    pub mfa_factor_id: Option<String>,
}

impl AuthState {
    pub fn signed_out() -> Self {
        Self { signed_in: false, user_id: None, email: None, name: None, avatar_url: None, provider: None, mfa_factor_id: None }
    }

    pub fn from_session(session: &Session) -> Self {
        let user = &session.user;
        let text = |v: Option<&Value>| v.and_then(Value::as_str).filter(|s| !s.is_empty()).map(String::from);
        let meta = user.get("user_metadata");
        Self {
            signed_in: true,
            user_id: text(user.get("id")),
            email: text(user.get("email")),
            name: text(meta.and_then(|m| m.get("full_name"))).or_else(|| text(meta.and_then(|m| m.get("name")))),
            avatar_url: text(meta.and_then(|m| m.get("avatar_url"))),
            provider: text(user.get("app_metadata").and_then(|m| m.get("provider"))),
            mfa_factor_id: session.mfa_factor_needed(),
        }
    }
}

// ---------------------------------------------------------------- Errors

/// A plain message for a Supabase Auth error, in English; the UI translates it.
pub fn auth_error(status: u16, body: &Value) -> AppError {
    let code = body
        .get("error_code")
        .and_then(Value::as_str)
        .or_else(|| body.get("code").and_then(Value::as_str))
        .or_else(|| body.get("error").and_then(Value::as_str))
        .unwrap_or("auth_error")
        .to_string();
    let raw = body
        .get("msg")
        .and_then(Value::as_str)
        .or_else(|| body.get("error_description").and_then(Value::as_str))
        .or_else(|| body.get("message").and_then(Value::as_str))
        .unwrap_or("Something went wrong.")
        .to_string();
    let text = raw.to_lowercase();
    let (code, message): (&str, String) = if code == "invalid_credentials" || text.contains("invalid login credentials") {
        ("invalid_credentials", "The email or password is incorrect.".into())
    } else if code == "email_not_confirmed" || text.contains("email not confirmed") {
        ("email_not_confirmed", "Confirm your email address first. Check your inbox for the confirmation link.".into())
    } else if code == "user_already_exists" || text.contains("already registered") {
        ("user_already_exists", "An account already exists with this email. Sign in instead.".into())
    } else if code == "weak_password" || text.contains("password should") {
        ("weak_password", "Choose a stronger password: at least 10 characters with lowercase and uppercase letters, a digit and a symbol.".into())
    } else if code == "captcha_failed" || text.contains("captcha") {
        ("captcha_failed", "The security check failed. Complete it again and retry.".into())
    } else if code.starts_with("over_") || status == 429 {
        ("rate_limited", "Too many attempts. Wait a minute and try again.".into())
    } else if code == "mfa_verification_failed" || text.contains("invalid totp") {
        ("mfa_verification_failed", "This code is not valid. Enter the current code from your authenticator app.".into())
    } else if code == "refresh_token_not_found" || code == "session_not_found" || text.contains("refresh token") {
        ("session_expired", "Your session ended. Sign in again.".into())
    } else if code == "bad_code_verifier" || code == "flow_state_not_found" || code == "flow_state_expired" {
        ("oauth_expired", "This sign-in link has expired. Start the sign-in again.".into())
    } else {
        (code.as_str(), raw)
    };
    AppError { message, code: code.to_string(), status: Some(status), details: None }
}

/// The error a KmerHosting function answered with.
pub fn api_error(status: u16, body: &Value) -> AppError {
    let error = body.get("error");
    let code = error
        .and_then(|e| e.get("code").and_then(Value::as_str))
        .or_else(|| error.and_then(Value::as_str))
        .unwrap_or("request_failed")
        .to_string();
    let message = error
        .and_then(Value::as_str)
        .or_else(|| error.and_then(|e| e.get("message")).and_then(Value::as_str))
        .or_else(|| body.get("message").and_then(Value::as_str))
        .unwrap_or("Unable to complete this request.")
        .to_string();
    let details = error.and_then(|e| e.get("details")).filter(|d| d.is_object()).cloned();
    AppError { message, code, status: Some(status), details }
}

/// The error the LXC portal answered with.
pub fn lxc_error(status: u16, body: &Value) -> AppError {
    let message = body
        .get("error")
        .and_then(Value::as_str)
        .or_else(|| body.get("error").and_then(|e| e.get("message")).and_then(Value::as_str))
        .or_else(|| body.get("message").and_then(Value::as_str))
        .unwrap_or("Unable to complete this request.");
    AppError::new("lxc_error", message).with_status(status)
}

/// Codes with which a function says that the session has ended.
pub fn ends_session(status: u16, code: &str) -> bool {
    status == 401 && (code == "session_expired" || code == "session_required")
}

// ---------------------------------------------------------------- LXC portal

/// The `yts_session` cookie in the portal's Set-Cookie headers.
pub fn session_cookie<'a>(headers: impl IntoIterator<Item = &'a str>) -> Option<String> {
    headers.into_iter().find_map(|h| {
        let first = h.split(';').next()?.trim();
        first.strip_prefix("yts_session=").filter(|v| !v.is_empty()).map(|_| first.to_string())
    })
}

/// The one-time SSO ticket in the VPS portal's authorize URL.
pub fn ticket_from_authorize_url(raw: &str) -> Option<String> {
    url::Url::parse(raw).ok()?.query_pairs().find(|(k, _)| k == "kh_sso").map(|(_, v)| v.into_owned())
}

/// The file name a download answered with.
pub fn content_disposition_filename(header: Option<&str>) -> String {
    let fallback = "kmerhosting-document.pdf".to_string();
    let Some(header) = header else { return fallback };
    let Some(start) = header.find("filename=\"") else { return fallback };
    let rest = &header[start + 10..];
    let name: String = rest.split('"').next().unwrap_or("").chars().filter(|c| !matches!(c, '/' | '\\' | '\0')).collect();
    if name.trim().is_empty() { fallback } else { name }
}

// ---------------------------------------------------------------- What the app may send

/// Payment gateways the app offers. The card (Stripe) and PayPal are not offered.
pub const GATEWAYS: [&str; 3] = ["camerpay", "notchpay", "camerpay_momo"];

/// Refuses requests the app must not make: card payments, gateways other than CamerPay and
/// NotchPay, and new KVM servers (out of stock; existing ones stay manageable).
pub fn guard_request(function: &str, path: &str, body: &Value) -> Result<(), AppError> {
    let blocked = || Err(AppError::new("not_available", "This option is not available in the app."));
    if !function.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') || function.is_empty() {
        return blocked();
    }
    if function == "dashboard-stripe" || function.contains("paypal") {
        return blocked();
    }
    if function == "dashboard-camerpay" && path.starts_with("/initiate") {
        let gateway = body.get("gateway").and_then(Value::as_str).unwrap_or("");
        if !GATEWAYS.contains(&gateway) {
            return blocked();
        }
    }
    if function == "dashboard-kvm-provider" {
        let lower = path.to_lowercase();
        if ["order", "create-server", "provision", "deploy", "checkout"].iter().any(|w| lower.contains(w)) {
            return blocked();
        }
    }
    if function == "dashboard-product-gateway" && body.get("product").and_then(Value::as_str) == Some("kvm") {
        return blocked();
    }
    Ok(())
}

/// Bytes as standard base64 (for the native save on Android).
pub fn base64(bytes: &[u8]) -> String {
    STANDARD.encode(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn token(claims: Value) -> String {
        format!("e30.{}.sig", URL_SAFE_NO_PAD.encode(claims.to_string()))
    }

    #[test]
    fn pkce_matches_rfc7636_example() {
        // RFC 7636 appendix B.
        let random: [u8; 32] = [
            116, 24, 223, 180, 151, 153, 224, 37, 79, 250, 96, 125, 216, 173, 187, 186, 22, 212, 37, 77, 105, 214, 191, 240, 91, 88, 5, 88, 83, 132, 141, 121,
        ];
        let (verifier, challenge) = pkce_pair(&random);
        assert_eq!(verifier, "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
        assert_eq!(challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    }

    #[test]
    fn authorize_url_names_the_app_redirect() {
        let url = authorize_url("github", "abc").unwrap();
        assert!(url.starts_with("https://igihzeyfgwhnuiflamvn.supabase.co/auth/v1/authorize?provider=github"));
        assert!(url.contains("redirect_to=kmerhosting%3A%2F%2Fauth%2Fcallback"));
        assert!(url.contains("code_challenge_method=s256"));
        assert!(authorize_url("facebook", "abc").is_err());
    }

    #[test]
    fn redirect_reads_code_and_errors() {
        assert_eq!(parse_redirect("kmerhosting://auth/callback?code=xyz").code.as_deref(), Some("xyz"));
        assert_eq!(parse_redirect("kmerhosting://auth/callback#code=abc").code.as_deref(), Some("abc"));
        let failed = parse_redirect("kmerhosting://auth/callback?error=access_denied&error_description=User+cancelled");
        assert_eq!(failed.error.as_deref(), Some("User cancelled"));
        assert_eq!(failed.code, None);
        assert!(is_oauth_redirect("kmerhosting://auth/callback?code=1"));
        assert!(!is_oauth_redirect("https://evil.example/kmerhosting://auth/callback"));
    }

    #[test]
    fn session_from_token_response_and_mfa() {
        let body = json!({
            "access_token": token(json!({"aal": "aal1"})),
            "refresh_token": "r",
            "expires_in": 3600,
            "user": {"id": "u1", "email": "a@b.c", "user_metadata": {"full_name": "Ada"}, "app_metadata": {"provider": "github"},
                     "factors": [{"id": "f1", "factor_type": "totp", "status": "verified"}]}
        });
        let session = Session::from_token_response(&body, 1000).unwrap();
        assert_eq!(session.expires_at, 4600);
        assert!(!session.needs_refresh(1000));
        assert!(session.needs_refresh(4580));
        assert_eq!(session.mfa_factor_needed().as_deref(), Some("f1"));
        let state = AuthState::from_session(&session);
        assert_eq!(state.name.as_deref(), Some("Ada"));
        assert_eq!(state.provider.as_deref(), Some("github"));

        let mut verified = session.clone();
        verified.access_token = token(json!({"aal": "aal2"}));
        assert_eq!(verified.mfa_factor_needed(), None);
        assert!(Session::from_token_response(&json!({"user": {}}), 0).is_none());
    }

    #[test]
    fn auth_errors_are_plain() {
        let e = auth_error(400, &json!({"code": 400, "error_code": "invalid_credentials", "msg": "Invalid login credentials"}));
        assert_eq!(e.message, "The email or password is incorrect.");
        assert_eq!(auth_error(429, &json!({})).code, "rate_limited");
        assert_eq!(auth_error(400, &json!({"error": "invalid_grant", "error_description": "Invalid Refresh Token: Refresh Token Not Found"})).code, "session_expired");
        assert_eq!(auth_error(400, &json!({"msg": "captcha protection: request disallowed"})).code, "captcha_failed");
    }

    #[test]
    fn api_errors_keep_code_and_details() {
        let e = api_error(402, &json!({"error": {"code": "insufficient_credit", "message": "Not enough credit.", "details": {"missing": 3}}}));
        assert_eq!((e.code.as_str(), e.message.as_str(), e.status), ("insufficient_credit", "Not enough credit.", Some(402)));
        assert_eq!(e.details, Some(json!({"missing": 3})));
        assert_eq!(api_error(500, &json!({"error": "boom"})).message, "boom");
        assert_eq!(api_error(500, &json!({})).code, "request_failed");
        assert!(ends_session(401, "session_expired"));
        assert!(!ends_session(403, "session_expired"));
    }

    #[test]
    fn lxc_cookie_ticket_and_filename() {
        let cookie = session_cookie(["other=1; Path=/", "yts_session=abc123; HttpOnly; Secure"]);
        assert_eq!(cookie.as_deref(), Some("yts_session=abc123"));
        assert_eq!(session_cookie(["yts_session=; Max-Age=0"]), None);
        assert_eq!(ticket_from_authorize_url("https://lxc.kmerhosting.com/sso?kh_sso=T1&x=2").as_deref(), Some("T1"));
        assert_eq!(content_disposition_filename(Some("attachment; filename=\"INV-12.pdf\"")), "INV-12.pdf");
        assert_eq!(content_disposition_filename(Some("attachment; filename=\"../x/y.pdf\"")), "..xy.pdf");
        assert_eq!(content_disposition_filename(None), "kmerhosting-document.pdf");
    }

    #[test]
    fn guard_blocks_card_paypal_and_kvm_orders() {
        assert!(guard_request("dashboard-camerpay", "/initiate", &json!({"gateway": "camerpay"})).is_ok());
        assert!(guard_request("dashboard-camerpay", "/initiate", &json!({"gateway": "notchpay"})).is_ok());
        assert!(guard_request("dashboard-camerpay", "/initiate", &json!({"gateway": "stripe"})).is_err());
        assert!(guard_request("dashboard-camerpay", "/initiate", &json!({})).is_err());
        assert!(guard_request("dashboard-stripe", "/initiate", &json!({})).is_err());
        assert!(guard_request("dashboard-paypal", "/x", &json!({})).is_err());
        assert!(guard_request("dashboard-kvm-provider", "?path=%2Forder", &json!({})).is_err());
        assert!(guard_request("dashboard-kvm-provider", "?path=%2Fdetails", &json!({})).is_ok());
        assert!(guard_request("dashboard-product-gateway", "", &json!({"product": "kvm"})).is_err());
        assert!(guard_request("../auth", "", &json!({})).is_err());
    }
}
