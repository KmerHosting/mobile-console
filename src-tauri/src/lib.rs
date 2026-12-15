//! KmerHosting mobile console. The UI (SolidJS) calls these Rust commands. Rust keeps
//! the Supabase session, talks to KmerHosting's services and the VPS terminal, and
//! asks the Kotlin side (`NativePlugin`) only for what needs Android itself.

mod auth;
mod commands;
mod native;
mod net;
mod terminal;

use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "android")]
    android_logger::init_once(android_logger::Config::default().with_max_level(log::LevelFilter::Info).with_tag("KmerHosting"));

    // One TLS provider for reqwest and the terminal WebSocket.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();

    tauri::Builder::default()
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(native::init())
        .setup(|app| {
            use tauri::Manager;
            let dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("kmerhosting"));
            let state = Arc::new(net::State::new(dir));
            app.manage(state);
            app.manage(terminal::Terminals::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::auth_state,
            commands::auth_sign_in,
            commands::auth_sign_up,
            commands::auth_resend,
            commands::auth_recover,
            commands::auth_oauth_url,
            commands::auth_oauth_finish,
            commands::auth_mfa_verify,
            commands::auth_sign_out,
            commands::call_function,
            commands::download_document,
            commands::lxc_request,
            commands::captcha,
            terminal::terminal_open,
            terminal::terminal_send,
            terminal::terminal_resize,
            terminal::terminal_close,
        ])
        .run(tauri::generate_context!())
        .expect("error while running KmerHosting");
}
