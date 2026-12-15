//! Sign-in with Supabase Auth over its REST API: email and password (with the Turnstile
//! token Supabase asks for), Google and GitHub with PKCE through the system browser,
//! TOTP verification, sign-up, confirmation and recovery emails.

use kmerhosting_core::{authorize_url, config, parse_redirect, pkce_pair, AppError, AuthState, Session};
use rand::RngCore;
use reqwest::Method;
use serde_json::{json, Value};

use crate::net::{now, State};

fn captcha(token: &str) -> Value {
    json!({ "captcha_token": token })
}

fn redirect_query(target: &str) -> String {
    let encoded: String = url_encode(target);
    format!("?redirect_to={encoded}")
}

fn url_encode(value: &str) -> String {
    value
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

impl State {
    async fn start_session(&self, body: &Value) -> Result<AuthState, AppError> {
        let session = Session::from_token_response(body, now()).ok_or_else(|| AppError::new("auth_error", "Unable to sign in."))?;
        self.set_session(Some(session.clone())).await;
        // Creates or links the dashboard profile, as the web dashboard does after each sign-in.
        if session.mfa_factor_needed().is_none() {
            let _ = self.function("dashboard-auth-v2", "/auth/profile/ensure", json!({})).await;
        }
        Ok(AuthState::from_session(&session))
    }

    pub async fn auth_state(&self) -> AuthState {
        if self.session().await.is_none() {
            return AuthState::signed_out();
        }
        // Refreshes an old token now, so the first screen does not start with an expired one.
        if let Err(error) = self.access_token().await {
            if error.code != "network_error" {
                return AuthState::signed_out();
            }
        }
        match self.session().await {
            Some(session) => AuthState::from_session(&session),
            None => AuthState::signed_out(),
        }
    }

    pub async fn sign_in(&self, email: &str, password: &str, captcha_token: &str) -> Result<AuthState, AppError> {
        let body = json!({ "email": email.trim(), "password": password, "gotrue_meta_security": captcha(captcha_token) });
        let answer = self.auth_request(Method::POST, "/token?grant_type=password", Some(body), None).await?;
        self.start_session(&answer).await
    }

    /// "signed_in" when Supabase returns a session, "confirm_email" when it sent a confirmation email.
    pub async fn sign_up(&self, full_name: &str, email: &str, password: &str, captcha_token: &str, language: &str) -> Result<(String, AuthState), AppError> {
        let body = json!({
            "email": email.trim(),
            "password": password,
            "data": { "full_name": full_name.trim(), "source": "mobile-console", "preferred_language": language },
            "gotrue_meta_security": captcha(captcha_token),
        });
        let path = format!("/signup{}", redirect_query(config::EMAIL_REDIRECT));
        let answer = self.auth_request(Method::POST, &path, Some(body), None).await?;
        if answer.get("access_token").is_some() {
            let state = self.start_session(&answer).await?;
            return Ok(("signed_in".into(), state));
        }
        Ok(("confirm_email".into(), AuthState::signed_out()))
    }

    pub async fn resend(&self, email: &str, captcha_token: &str) -> Result<(), AppError> {
        let body = json!({ "type": "signup", "email": email.trim(), "gotrue_meta_security": captcha(captcha_token) });
        let path = format!("/resend{}", redirect_query(config::EMAIL_REDIRECT));
        self.auth_request(Method::POST, &path, Some(body), None).await.map(|_| ())
    }

    pub async fn recover(&self, email: &str, captcha_token: &str) -> Result<(), AppError> {
        let body = json!({ "email": email.trim(), "gotrue_meta_security": captcha(captcha_token) });
        let path = format!("/recover{}", redirect_query(config::PASSWORD_RESET_REDIRECT));
        self.auth_request(Method::POST, &path, Some(body), None).await.map(|_| ())
    }

    /// The address to open in the browser for a Google or GitHub sign-in.
    pub async fn oauth_url(&self, provider: &str) -> Result<String, AppError> {
        let mut random = [0u8; 32];
        rand::rngs::OsRng.fill_bytes(&mut random);
        let (verifier, challenge) = pkce_pair(&random);
        let url = authorize_url(provider, &challenge)?;
        *self.pkce_verifier.lock().await = Some(verifier);
        Ok(url)
    }

    /// Finishes a Google or GitHub sign-in from the address the browser returned to the app.
    pub async fn oauth_finish(&self, url: &str) -> Result<AuthState, AppError> {
        if !kmerhosting_core::is_oauth_redirect(url) {
            return Err(AppError::new("bad_redirect", "This sign-in link is not for KmerHosting."));
        }
        let redirect = parse_redirect(url);
        if let Some(error) = redirect.error {
            return Err(AppError::new("oauth_failed", &error));
        }
        let code = redirect.code.ok_or_else(|| AppError::new("oauth_failed", "The sign-in did not finish. Try again."))?;
        let verifier = self.pkce_verifier.lock().await.take();
        let Some(verifier) = verifier else {
            // The same link may arrive twice (cold start and live event).
            if let Some(session) = self.session().await {
                return Ok(AuthState::from_session(&session));
            }
            return Err(AppError::new("oauth_expired", "This sign-in link has expired. Start the sign-in again."));
        };
        let body = json!({ "auth_code": code, "code_verifier": verifier });
        let answer = self.auth_request(Method::POST, "/token?grant_type=pkce", Some(body), None).await?;
        self.start_session(&answer).await
    }

    pub async fn mfa_verify(&self, factor_id: &str, code: &str) -> Result<AuthState, AppError> {
        if !factor_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            return Err(AppError::new("bad_request", "No authenticator app is set up on this account."));
        }
        let token = self.access_token().await?;
        let challenge = self.auth_request(Method::POST, &format!("/factors/{factor_id}/challenge"), Some(json!({})), Some(&token)).await?;
        let challenge_id = challenge.get("id").and_then(Value::as_str).unwrap_or_default().to_string();
        let code: String = code.chars().filter(|c| !c.is_whitespace()).collect();
        let answer = self
            .auth_request(Method::POST, &format!("/factors/{factor_id}/verify"), Some(json!({ "challenge_id": challenge_id, "code": code })), Some(&token))
            .await?;
        self.start_session(&answer).await
    }

    pub async fn sign_out(&self) {
        self.close_lxc().await;
        if let Some(session) = self.session().await {
            let _ = self.auth_request(Method::POST, "/logout?scope=local", None, Some(&session.access_token)).await;
        }
        self.set_session(None).await;
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn redirect_query_is_encoded() {
        assert_eq!(super::redirect_query("https://dash.kmerhosting.com/a/"), "?redirect_to=https%3A%2F%2Fdash.kmerhosting.com%2Fa%2F");
    }
}
