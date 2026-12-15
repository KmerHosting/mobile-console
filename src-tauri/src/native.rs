//! Bridge to the Kotlin `NativePlugin` (gen/android). It does what needs Android
//! itself: the Turnstile security check in a WebView that presents the dashboard's
//! origin, and saving a document to Downloads. Elsewhere calls fail with a clear error.

use kmerhosting_core::AppError;
use serde::{de::DeserializeOwned, Serialize};
use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub struct Native<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: tauri::plugin::PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _r: std::marker::PhantomData<fn() -> R>,
}

impl<R: Runtime> Native<R> {
    #[cfg(target_os = "android")]
    pub async fn call<T: DeserializeOwned>(&self, command: &str, payload: impl Serialize) -> Result<T, AppError> {
        self.handle.run_mobile_plugin_async(command, payload).await.map_err(|e| {
            let msg = e.to_string();
            log::warn!("native.{command}: {msg}");
            if msg.contains("cancelled") {
                AppError::new("cancelled", "Cancelled.")
            } else {
                AppError::new("native_error", &msg)
            }
        })
    }

    #[cfg(not(target_os = "android"))]
    pub async fn call<T: DeserializeOwned>(&self, command: &str, _payload: impl Serialize) -> Result<T, AppError> {
        log::info!("native.{command} is only on Android");
        Err(AppError::new("not_available", "This step is only available in the Android app for now."))
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("native")
        .setup(|app, _api| {
            #[cfg(target_os = "android")]
            let native = Native { handle: _api.register_android_plugin("com.kmerhosting.console", "NativePlugin")? };
            #[cfg(not(target_os = "android"))]
            let native: Native<R> = Native { _r: std::marker::PhantomData };
            app.manage(native);
            Ok(())
        })
        .build()
}
