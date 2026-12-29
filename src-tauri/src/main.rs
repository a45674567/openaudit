#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "macos")]
#[tauri::command]
fn mac_shell(window: tauri::WebviewWindow, state: String) -> Result<(), String> {
    use std::ffi::{c_char, c_void, CString};
    extern "C" {
        fn openaudit_update(webview: *mut c_void, state: *const c_char);
    }

    let json = CString::new(state).map_err(|e| e.to_string())?;
    window
        .with_webview(move |webview| {
            // Tauri runs this closure on the main thread. Swift borrows the
            // WKWebView and decodes the string before the closure returns.
            unsafe { openaudit_update(webview.inner() as *mut c_void, json.as_ptr()) };
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn companion(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::Manager;
    if let Some(window) = app.get_webview_window("companion") {
        return window.set_focus().map_err(|e| e.to_string());
    }
    tauri::WebviewWindowBuilder::new(
        &app, "companion", tauri::WebviewUrl::App("index.html#companion".into()),
    )
    .title("OpenAudit · Second workspace")
    .inner_size(1120.0, 800.0)
    .min_inner_size(380.0, 580.0)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.invoke_handler(tauri::generate_handler![mac_shell, companion]);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.invoke_handler(tauri::generate_handler![companion]);
    builder
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("OpenAudit failed to start");
}
