//! The VPS terminal. The terminal gateway only accepts WebSockets whose Origin is the
//! portal, which a page in the app's WebView cannot send, so Rust holds the socket and
//! relays it to xterm.js in the UI over a channel.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;

use futures_util::{SinkExt, StreamExt};
use kmerhosting_core::{config, AppError};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::State;
use tokio::sync::{mpsc, Mutex};
use tokio_tungstenite::tungstenite::{client::IntoClientRequest, http::HeaderValue, Message};

use crate::net;

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum TerminalEvent {
    Open,
    Output { data: String },
    Closed,
    Error { message: String },
}

#[derive(Default)]
pub struct Terminals {
    next: AtomicU32,
    open: Mutex<HashMap<u32, mpsc::UnboundedSender<Message>>>,
}

fn tls() -> tokio_tungstenite::Connector {
    let mut roots = rustls::RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    #[allow(deprecated)]
    let config = rustls::ClientConfig::builder().with_root_certificates(roots).with_no_client_auth();
    tokio_tungstenite::Connector::Rustls(Arc::new(config))
}

#[tauri::command]
pub async fn terminal_open(
    net: State<'_, Arc<net::State>>,
    terminals: State<'_, Terminals>,
    instance_id: String,
    on_event: Channel<TerminalEvent>,
) -> Result<u32, AppError> {
    if !instance_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') || instance_id.is_empty() {
        return Err(AppError::new("bad_request", "Unknown server."));
    }
    let answer = net.lxc("POST", &format!("/api/instances/{instance_id}/terminal-ticket"), None, Some(json!({}))).await?;
    let ticket = answer.get("ticket").and_then(Value::as_str).ok_or_else(|| AppError::new("terminal_failed", "Unable to open the terminal."))?;

    let mut request = config::LXC_WS_URL.into_client_request().map_err(|_| AppError::new("terminal_failed", "Unable to open the terminal."))?;
    let headers = request.headers_mut();
    headers.insert("Origin", HeaderValue::from_static(config::LXC_URL));
    headers.insert(
        "Sec-WebSocket-Protocol",
        HeaderValue::from_str(ticket).map_err(|_| AppError::new("terminal_failed", "Unable to open the terminal."))?,
    );
    let (socket, _) = tokio_tungstenite::connect_async_tls_with_config(request, None, false, Some(tls())).await.map_err(|e| {
        log::warn!("terminal: {e}");
        AppError::new("terminal_failed", "The terminal connection failed. Another terminal may already be open on this server.")
    })?;

    let id = terminals.next.fetch_add(1, Ordering::Relaxed) + 1;
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
    terminals.open.lock().await.insert(id, tx);
    let (mut sink, mut stream) = socket.split();
    let _ = on_event.send(TerminalEvent::Open);

    tauri::async_runtime::spawn(async move {
        while let Some(message) = rx.recv().await {
            let close = matches!(message, Message::Close(_));
            if sink.send(message).await.is_err() || close {
                break;
            }
        }
        let _ = sink.close().await;
    });

    tauri::async_runtime::spawn(async move {
        while let Some(message) = stream.next().await {
            match message {
                Ok(Message::Text(text)) => match serde_json::from_str::<Value>(text.as_str()) {
                    Ok(value) => match value.get("type").and_then(Value::as_str) {
                        Some("output") => {
                            let data = value.get("data").and_then(Value::as_str).unwrap_or_default().to_string();
                            let _ = on_event.send(TerminalEvent::Output { data });
                        }
                        Some("exit") => break,
                        Some("error") => {
                            let message = value.get("message").and_then(Value::as_str).unwrap_or("The terminal reported an error.").to_string();
                            let _ = on_event.send(TerminalEvent::Error { message });
                        }
                        _ => {}
                    },
                    Err(_) => {
                        let _ = on_event.send(TerminalEvent::Output { data: text.to_string() });
                    }
                },
                Ok(Message::Binary(bytes)) => {
                    let _ = on_event.send(TerminalEvent::Output { data: String::from_utf8_lossy(&bytes).into_owned() });
                }
                Ok(Message::Close(_)) | Err(_) => break,
                _ => {}
            }
        }
        let _ = on_event.send(TerminalEvent::Closed);
    });

    Ok(id)
}

async fn send(terminals: &Terminals, id: u32, value: Value) -> Result<(), AppError> {
    let open = terminals.open.lock().await;
    let tx = open.get(&id).ok_or_else(|| AppError::new("terminal_closed", "The terminal session ended."))?;
    tx.send(Message::Text(value.to_string().into())).map_err(|_| AppError::new("terminal_closed", "The terminal session ended."))
}

#[tauri::command]
pub async fn terminal_send(terminals: State<'_, Terminals>, id: u32, data: String) -> Result<(), AppError> {
    send(&terminals, id, json!({ "type": "input", "data": data })).await
}

#[tauri::command]
pub async fn terminal_resize(terminals: State<'_, Terminals>, id: u32, cols: u16, rows: u16) -> Result<(), AppError> {
    send(&terminals, id, json!({ "type": "resize", "cols": cols.max(10), "rows": rows.max(4) })).await
}

#[tauri::command]
pub async fn terminal_close(terminals: State<'_, Terminals>, id: u32) -> Result<(), AppError> {
    if let Some(tx) = terminals.open.lock().await.remove(&id) {
        let _ = tx.send(Message::Close(None));
    }
    Ok(())
}
