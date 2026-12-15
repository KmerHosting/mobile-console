// The app starts from MainActivity on Android and from the iOS shell; this entry
// point only lets `cargo build` and `tauri dev` run on a desktop for quick checks.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    kmerhosting_lib::run()
}
