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

#[cfg(target_os = "macos")]
#[tauri::command]
async fn mac_evidence(data: String, page: u32) -> Result<String, String> {
    use std::ffi::{c_char, CStr, CString};
    extern "C" {
        fn openaudit_evidence(input: *const c_char, page: u32) -> *mut c_char;
        fn openaudit_free_result(output: *mut c_char);
    }
    if data.len() > 43_000_000 {
        return Err("Use the standard renderer for this file".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let input = CString::new(data).map_err(|e| e.to_string())?;
        // Swift only borrows input during the call and returns a strdup allocation.
        unsafe {
            let output = openaudit_evidence(input.as_ptr(), page);
            if output.is_null() {
                return Err(String::from("Native preview unavailable"));
            }
            let result = CStr::from_ptr(output).to_string_lossy().into_owned();
            openaudit_free_result(output);
            Ok(result)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

mod placement;
fn screen_key(m: &tauri::Monitor) -> String {
    let area = m.work_area();
    format!(
        "{}:{}:{}:{}:{}",
        area.position.x,
        area.position.y,
        area.size.width,
        area.size.height,
        m.scale_factor()
    )
}

#[tauri::command]
async fn workspace_displays(window: tauri::WebviewWindow) -> Result<Vec<(String, String)>, String> {
    if window.label() != "main" {
        return Err("Use the main workspace".into());
    }
    let monitors = window.available_monitors().map_err(|e| e.to_string())?;
    Ok(monitors
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let size = m.size();
            (
                screen_key(m),
                format!(
                    "Display {} · {} × {} · {:.0}%",
                    i + 1,
                    size.width,
                    size.height,
                    m.scale_factor() * 100.
                ),
            )
        })
        .collect())
}

#[tauri::command]
async fn companion(window: tauri::WebviewWindow, display: Option<String>) -> Result<(), String> {
    use tauri::Manager;
    if window.label() != "main" {
        return Err("Use the main workspace".into());
    }
    let app = window.app_handle();
    let error = |e: tauri::Error| e.to_string();
    // Only use live work areas. Never accept desktop coordinates from web content.
    let bounds = if let Some(key) = display {
        let monitor = if key == "here" {
            window.current_monitor().map_err(error)?
        } else {
            window
                .available_monitors()
                .map_err(error)?
                .into_iter()
                .find(|m| screen_key(m) == key)
        }
        .ok_or("Display unavailable")?;
        let area = monitor.work_area();
        Some(
            placement::placement(
                (area.position.x, area.position.y),
                (area.size.width, area.size.height),
                monitor.scale_factor(),
            )
            .ok_or("Display too small")?,
        )
    } else {
        None
    };
    let second = match app.get_webview_window("companion") {
        Some(w) => w,
        None => tauri::WebviewWindowBuilder::new(
            app,
            "companion",
            tauri::WebviewUrl::App("index.html#companion".into()),
        )
        .title("OpenAudit · Second workspace")
        .inner_size(1120., 800.)
        .min_inner_size(380., 580.)
        .build()
        .map_err(error)?,
    };
    second.show().map_err(error)?;
    second.unminimize().map_err(error)?;
    if let Some((x, y, w, h)) = bounds {
        if second.is_maximized().map_err(error)? {
            second.unmaximize().map_err(error)?;
        }
        second
            .set_position(tauri::PhysicalPosition::new(x, y))
            .map_err(error)?;
        second
            .set_size(tauri::PhysicalSize::new(w, h))
            .map_err(error)?;
    }
    second.set_focus().map_err(error)
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.invoke_handler(tauri::generate_handler![
        mac_shell,
        mac_evidence,
        companion,
        workspace_displays
    ]);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.invoke_handler(tauri::generate_handler![companion, workspace_displays]);
    builder
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("OpenAudit failed to start");
}
