//! Commands the UI calls. Each answers JSON, or an error `{ message, code, status }`.

use std::sync::Arc;

use kmerhosting_core::{AppError, AuthState};
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, State};

use crate::native::Native;
use crate::net;

type Net<'a> = State<'a, Arc<net::State>>;

/// Tells the UI that the signed-in user changed (sign-in, sign-out, or a session that ended).
fn changed(app: &AppHandle, state: &AuthState) {
    let _ = app.emit("auth-changed", state);
}

#[tauri::command]
pub async fn auth_state(net: Net<'_>) -> Result<AuthState, AppError> {
    Ok(net.auth_state().await)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignIn {
    email: String,
    password: String,
    captcha_token: String,
}

#[tauri::command]
pub async fn auth_sign_in(app: AppHandle, net: Net<'_>, input: SignIn) -> Result<AuthState, AppError> {
    let state = net.sign_in(&input.email, &input.password, &input.captcha_token).await?;
    changed(&app, &state);
    Ok(state)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignUp {
    full_name: String,
    email: String,
    password: String,
    captcha_token: String,
    language: String,
}

#[tauri::command]
pub async fn auth_sign_up(app: AppHandle, net: Net<'_>, input: SignUp) -> Result<Value, AppError> {
    let language = if input.language == "fr" { "fr" } else { "en" };
    let (status, state) = net.sign_up(&input.full_name, &input.email, &input.password, &input.captcha_token, language).await?;
    if state.signed_in {
        changed(&app, &state);
    }
    Ok(json!({ "status": status, "state": state }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailCaptcha {
    email: String,
    captcha_token: String,
}

#[tauri::command]
pub async fn auth_resend(net: Net<'_>, input: EmailCaptcha) -> Result<(), AppError> {
    net.resend(&input.email, &input.captcha_token).await
}

#[tauri::command]
pub async fn auth_recover(net: Net<'_>, input: EmailCaptcha) -> Result<(), AppError> {
    net.recover(&input.email, &input.captcha_token).await
}

#[tauri::command]
pub async fn auth_oauth_url(net: Net<'_>, provider: String) -> Result<String, AppError> {
    net.oauth_url(&provider).await
}

#[tauri::command]
pub async fn auth_oauth_finish(app: AppHandle, net: Net<'_>, url: String) -> Result<AuthState, AppError> {
    let state = net.oauth_finish(&url).await?;
    changed(&app, &state);
    Ok(state)
}

#[tauri::command]
pub async fn auth_mfa_verify(app: AppHandle, net: Net<'_>, factor_id: String, code: String) -> Result<AuthState, AppError> {
    let state = net.mfa_verify(&factor_id, &code).await?;
    changed(&app, &state);
    Ok(state)
}

#[tauri::command]
pub async fn auth_sign_out(app: AppHandle, net: Net<'_>) -> Result<(), AppError> {
    net.sign_out().await;
    changed(&app, &AuthState::signed_out());
    Ok(())
}

/// Reports a session that ended during a call, so the UI returns to sign-in.
async fn watch<T>(app: &AppHandle, net: &net::State, result: Result<T, AppError>) -> Result<T, AppError> {
    if let Err(error) = &result {
        if error.status == Some(401) && net.session().await.is_none() {
            changed(app, &AuthState::signed_out());
        }
    }
    result
}

#[tauri::command]
pub async fn call_function(app: AppHandle, net: Net<'_>, function: String, path: String, body: Value) -> Result<Value, AppError> {
    let result = net.function(&function, &path, body).await;
    watch(&app, &net, result).await
}

#[tauri::command]
pub async fn lxc_request(app: AppHandle, net: Net<'_>, method: String, path: String, query: Option<Value>, body: Option<Value>) -> Result<Value, AppError> {
    let result = net.lxc(&method, &path, query, body).await;
    watch(&app, &net, result).await
}

/// Downloads a document and saves it where the user finds it (Downloads on Android).
#[tauri::command]
pub async fn download_document(app: AppHandle, net: Net<'_>, native: State<'_, Native<tauri::Wry>>, path: String, body: Value) -> Result<Value, AppError> {
    let result = net.download(&path, body).await;
    let (bytes, name) = watch(&app, &net, result).await?;
    #[cfg(target_os = "android")]
    {
        let _ = &app;
        let saved: Value = native
            .call("saveDocument", json!({ "name": name, "mime": "application/pdf", "data": kmerhosting_core::base64(&bytes) }))
            .await?;
        Ok(json!({ "name": name, "location": saved.get("location").cloned().unwrap_or(Value::Null) }))
    }
    #[cfg(not(target_os = "android"))]
    {
        use tauri::Manager;
        let _ = &native;
        let dir = app
            .path()
            .download_dir()
            .or_else(|_| app.path().document_dir())
            .map_err(|_| AppError::new("save_failed", "Unable to save this document."))?;
        let _ = std::fs::create_dir_all(&dir);
        let file = dir.join(&name);
        std::fs::write(&file, bytes).map_err(|_| AppError::new("save_failed", "Unable to save this document."))?;
        Ok(json!({ "name": name, "location": file.to_string_lossy() }))
    }
}

/// The Turnstile token Supabase Auth asks for, from a check shown by Android.
#[tauri::command]
pub async fn captcha(native: State<'_, Native<tauri::Wry>>, language: String, dark: bool) -> Result<String, AppError> {
    let answer: Value = native
        .call(
            "captcha",
            json!({
                "siteKey": "0x4AAAAAAFAUaDQvnWWmZ0E1",
                "baseUrl": format!("{}/", kmerhosting_core::config::DASH_URL),
                "language": if language == "fr" { "fr" } else { "en" },
                "theme": if dark { "dark" } else { "light" },
            }),
        )
        .await?;
    answer
        .get("token")
        .and_then(Value::as_str)
        .map(String::from)
        .ok_or_else(|| AppError::new("captcha_failed", "The security check failed. Complete it again and retry."))
}
