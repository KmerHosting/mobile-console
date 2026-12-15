//! The app's network state: the Supabase session (kept in the app's private data
//! folder), calls to KmerHosting's functions, and the VPS portal's own session.

use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use kmerhosting_core::{api_error, config, ends_session, lxc_error, session_cookie, ticket_from_authorize_url, AppError, Session};
use serde_json::{json, Value};
use tokio::sync::Mutex;

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

#[derive(serde::Serialize, serde::Deserialize)]
struct LxcCookie {
    owner: String,
    cookie: String,
}

pub struct State {
    pub http: reqwest::Client,
    dir: PathBuf,
    session: Mutex<Option<Session>>,
    /// Held while a refresh runs, so two calls never spend the same refresh token.
    refreshing: Mutex<()>,
    pub pkce_verifier: Mutex<Option<String>>,
    lxc: Mutex<Option<LxcCookie>>,
    /// Products the gateway has signed the user in to (the first call creates their account there).
    warm: Mutex<std::collections::HashSet<String>>,
    warming: Mutex<()>,
}

impl State {
    pub fn new(dir: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&dir);
        let http = reqwest::Client::builder()
            .user_agent(concat!("KmerHosting-Mobile/", env!("CARGO_PKG_VERSION")))
            .timeout(Duration::from_secs(45))
            .connect_timeout(Duration::from_secs(15))
            .build()
            .expect("http client");
        let session = std::fs::read(dir.join("session.json")).ok().and_then(|b| serde_json::from_slice(&b).ok());
        let lxc = std::fs::read(dir.join("lxc.json")).ok().and_then(|b| serde_json::from_slice(&b).ok());
        Self {
            http,
            dir,
            session: Mutex::new(session),
            refreshing: Mutex::new(()),
            pkce_verifier: Mutex::new(None),
            lxc: Mutex::new(lxc),
            warm: Mutex::new(Default::default()),
            warming: Mutex::new(()),
        }
    }

    fn write(&self, name: &str, value: Option<&impl serde::Serialize>) {
        let path = self.dir.join(name);
        match value {
            Some(v) => {
                if let Ok(bytes) = serde_json::to_vec(v) {
                    let tmp = path.with_extension("tmp");
                    if std::fs::write(&tmp, bytes).is_ok() {
                        let _ = std::fs::rename(tmp, path);
                    }
                }
            }
            None => {
                let _ = std::fs::remove_file(path);
            }
        }
    }

    pub async fn session(&self) -> Option<Session> {
        self.session.lock().await.clone()
    }

    pub async fn set_session(&self, session: Option<Session>) {
        let mut guard = self.session.lock().await;
        let owner_changed = guard.as_ref().map(|s| s.user.get("id").cloned()) != session.as_ref().map(|s| s.user.get("id").cloned());
        self.write("session.json", session.as_ref());
        *guard = session;
        drop(guard);
        if owner_changed {
            self.forget_lxc().await;
            self.warm.lock().await.clear();
        }
    }

    // ------------------------------------------------------------ Supabase Auth

    /// A request to Supabase Auth; `token` adds the user's access token.
    pub async fn auth_request(&self, method: reqwest::Method, path: &str, body: Option<Value>, token: Option<&str>) -> Result<Value, AppError> {
        let mut request = self
            .http
            .request(method, format!("{}/auth/v1{}", config::SUPABASE_URL, path))
            .header("apikey", config::SUPABASE_PUBLISHABLE_KEY)
            .header("Accept", "application/json");
        if let Some(token) = token {
            request = request.bearer_auth(token);
        }
        if let Some(body) = body {
            request = request.json(&body);
        }
        let response = request.send().await.map_err(|_| AppError::network())?;
        let status = response.status().as_u16();
        let payload: Value = response.json().await.unwrap_or(Value::Null);
        if status >= 400 {
            return Err(kmerhosting_core::auth_error(status, &payload));
        }
        Ok(payload)
    }

    /// A valid access token, refreshed when it is about to expire. A refused refresh ends the session.
    pub async fn access_token(&self) -> Result<String, AppError> {
        let current = self.session().await.ok_or_else(AppError::session_required)?;
        if !current.needs_refresh(now()) {
            return Ok(current.access_token);
        }
        let _lock = self.refreshing.lock().await;
        // Another call may have refreshed it while this one waited.
        let current = self.session().await.ok_or_else(AppError::session_required)?;
        if !current.needs_refresh(now()) {
            return Ok(current.access_token);
        }
        match self
            .auth_request(reqwest::Method::POST, "/token?grant_type=refresh_token", Some(json!({ "refresh_token": current.refresh_token })), None)
            .await
        {
            Ok(body) => {
                let session = Session::from_token_response(&body, now()).ok_or_else(AppError::session_required)?;
                let token = session.access_token.clone();
                self.set_session(Some(session)).await;
                Ok(token)
            }
            Err(error) if error.code == "network_error" => Err(error),
            Err(error) => {
                log::info!("refresh refused: {}", error.code);
                self.set_session(None).await;
                Err(AppError::session_required())
            }
        }
    }

    // ------------------------------------------------------------ KmerHosting functions

    async fn post_function(&self, function: &str, path: &str, body: &Value) -> Result<reqwest::Response, AppError> {
        kmerhosting_core::guard_request(function, path, body)?;
        let token = self.access_token().await.ok();
        let mut request = self
            .http
            .post(format!("{}/functions/v1/{}{}", config::SUPABASE_URL, function, path))
            .header("apikey", config::SUPABASE_PUBLISHABLE_KEY)
            .json(body);
        if let Some(token) = token {
            request = request.bearer_auth(token);
        }
        request.send().await.map_err(|_| AppError::network())
    }

    async fn check(&self, response: reqwest::Response) -> Result<Value, AppError> {
        let status = response.status().as_u16();
        let payload: Value = response.json().await.unwrap_or_else(|_| json!({}));
        if status >= 400 {
            let error = api_error(status, &payload);
            if ends_session(status, &error.code) {
                self.set_session(None).await;
            }
            return Err(error);
        }
        Ok(payload)
    }

    /// A call to a KmerHosting function as the signed-in user.
    pub async fn function(&self, function: &str, path: &str, body: Value) -> Result<Value, AppError> {
        // The product gateway signs the user in to the product on each call and creates their
        // local account on the first one: the first call to a product finishes before the others.
        let product = (function == "dashboard-product-gateway").then(|| body.get("product").and_then(Value::as_str).unwrap_or("").to_string());
        if let Some(product) = &product {
            if !self.warm.lock().await.contains(product) {
                let _first = self.warming.lock().await;
                if !self.warm.lock().await.contains(product) {
                    let result = match self.post_function(function, path, &body).await {
                        Ok(r) => self.check(r).await,
                        Err(e) => Err(e),
                    };
                    if result.is_ok() {
                        self.warm.lock().await.insert(product.clone());
                    }
                    return result;
                }
            }
        }
        let response = self.post_function(function, path, &body).await?;
        self.check(response).await
    }

    /// A document (PDF) from the account function, with its file name.
    pub async fn download(&self, path: &str, body: Value) -> Result<(Vec<u8>, String), AppError> {
        let response = self.post_function("dashboard-auth-v2", path, &body).await?;
        if !response.status().is_success() {
            let error = self.check(response).await.err().unwrap_or_else(|| AppError::new("download_failed", "Unable to download this document."));
            return Err(error);
        }
        let name = kmerhosting_core::content_disposition_filename(response.headers().get("content-disposition").and_then(|v| v.to_str().ok()));
        let bytes = response.bytes().await.map_err(|_| AppError::network())?;
        Ok((bytes.to_vec(), name))
    }

    // ------------------------------------------------------------ VPS portal

    async fn forget_lxc(&self) {
        let previous = self.lxc.lock().await.take();
        self.write("lxc.json", None::<&LxcCookie>);
        if let Some(previous) = previous {
            let _ = self
                .http
                .post(format!("{}/api/auth/logout", config::LXC_URL))
                .header("Cookie", previous.cookie)
                .timeout(Duration::from_secs(8))
                .send()
                .await;
        }
    }

    pub async fn close_lxc(&self) {
        self.forget_lxc().await;
    }

    /// The portal's cookie, opened with a one-time ticket from the central account (as the
    /// web dashboard does). No password or Supabase token reaches the portal.
    async fn lxc_cookie(&self, force: bool) -> Result<String, AppError> {
        let session = self.session().await.ok_or_else(AppError::session_required)?;
        let owner = session.user.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        if !force {
            if let Some(saved) = self.lxc.lock().await.as_ref().filter(|c| c.owner == owner) {
                return Ok(saved.cookie.clone());
            }
        }
        let launch = self.function("dashboard-auth-v2", "/sso/launch", json!({ "product": "lxc", "returnPath": "/dashboard" })).await?;
        let ticket = launch
            .get("authorizeUrl")
            .and_then(Value::as_str)
            .and_then(ticket_from_authorize_url)
            .ok_or_else(|| AppError::new("sso_failed", "Unable to open your VPS servers."))?;
        let response = self
            .http
            .post(format!("{}/api/auth/kmerhosting", config::LXC_URL))
            .header("Accept", "application/json")
            .json(&json!({ "ticket": ticket }))
            .send()
            .await
            .map_err(|_| AppError::new("network_error", "The VPS service could not be reached."))?;
        let status = response.status().as_u16();
        let cookie = session_cookie(response.headers().get_all("set-cookie").iter().filter_map(|v| v.to_str().ok()));
        let payload: Value = response.json().await.unwrap_or_else(|_| json!({}));
        if status >= 400 {
            let mut error = lxc_error(status, &payload);
            error.code = "lxc_sso_failed".into();
            return Err(error);
        }
        let cookie = cookie.ok_or_else(|| AppError::new("lxc_sso_failed", "Unable to open your VPS servers."))?;
        let saved = LxcCookie { owner, cookie: cookie.clone() };
        self.write("lxc.json", Some(&saved));
        *self.lxc.lock().await = Some(saved);
        Ok(cookie)
    }

    /// A call to the VPS portal API as the signed-in customer. Sends no Origin header: the
    /// portal refuses cross-site mutations that carry one.
    pub async fn lxc(&self, method: &str, path: &str, query: Option<Value>, body: Option<Value>) -> Result<Value, AppError> {
        if !path.starts_with("/api/") || path.contains("..") {
            return Err(AppError::new("not_available", "This option is not available in the app."));
        }
        let method = reqwest::Method::from_bytes(method.as_bytes()).map_err(|_| AppError::new("bad_request", "Unknown method."))?;
        let mut retried = false;
        loop {
            let cookie = self.lxc_cookie(retried).await?;
            let mut request = self.http.request(method.clone(), format!("{}{}", config::LXC_URL, path)).header("Accept", "application/json").header("Cookie", cookie);
            if let Some(Value::Object(map)) = &query {
                let pairs: Vec<(String, String)> = map
                    .iter()
                    .filter(|(_, v)| !v.is_null())
                    .map(|(k, v)| (k.clone(), v.as_str().map(String::from).unwrap_or_else(|| v.to_string())))
                    .collect();
                request = request.query(&pairs);
            }
            if let Some(body) = &body {
                request = request.json(body);
            }
            let response = request.send().await.map_err(|_| AppError::new("network_error", "The VPS service could not be reached."))?;
            let status = response.status().as_u16();
            if status == 401 && !retried {
                retried = true;
                continue;
            }
            let payload: Value = response.json().await.unwrap_or_else(|_| json!({}));
            if status >= 400 {
                return Err(lxc_error(status, &payload));
            }
            return Ok(payload);
        }
    }
}
