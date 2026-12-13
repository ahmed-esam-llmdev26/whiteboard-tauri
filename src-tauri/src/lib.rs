use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::Write;
use std::process::Command;
use tauri::menu::{Menu, MenuItem};
use tauri::path::BaseDirectory;
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, WebviewWindow};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
struct InkResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

fn fail(reason: impl Into<String>) -> InkResult {
    InkResult { ok: false, text: None, reason: Some(reason.into()) }
}

/// Runs the Windows Ink recogniser on a set of strokes. Offline: the script
/// talks to the recogniser that ships with Windows, nothing leaves the machine.
#[tauri::command]
fn recognize_ink(app: tauri::AppHandle, payload: Value) -> InkResult {
    if !cfg!(windows) {
        return fail("windows ink is only available on windows");
    }

    let strokes = payload.get("strokes").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    if strokes.is_empty() {
        return fail("no strokes");
    }

    let script = match app.path().resolve("ink-recognize.ps1", BaseDirectory::Resource) {
        Ok(path) => path,
        Err(error) => return fail(format!("recogniser script: {error}")),
    };

    let input = std::env::temp_dir().join(format!("wb-ink-{}.json", std::process::id()));
    let body = match serde_json::to_vec(&serde_json::json!({ "strokes": strokes })) {
        Ok(bytes) => bytes,
        Err(error) => return fail(format!("payload: {error}")),
    };
    if let Err(error) = std::fs::File::create(&input).and_then(|mut file| file.write_all(&body)) {
        return fail(format!("temp file: {error}"));
    }

    let output = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
        ])
        .arg(&script)
        .arg("-InputFile")
        .arg(&input)
        .output();
    let _ = std::fs::remove_file(&input);

    let output = match output {
        Ok(output) => output,
        Err(error) => return fail(format!("powershell: {error}")),
    };
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return fail(format!("recogniser exited: {}", stderr.trim()));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let line = match stdout.lines().filter(|line| !line.trim().is_empty()).last() {
        Some(line) => line,
        None => return fail("recogniser produced no output"),
    };
    match serde_json::from_str::<Value>(line) {
        Ok(parsed) => InkResult {
            ok: parsed.get("ok").and_then(Value::as_bool).unwrap_or(false),
            text: parsed.get("text").and_then(Value::as_str).map(str::to_string),
            reason: parsed.get("reason").and_then(Value::as_str).map(str::to_string),
        },
        Err(error) => fail(format!("recogniser output: {error}")),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CopyImageArgs {
    data_url: String,
}

/// Puts a PNG data URL on the OS clipboard as an image.
#[tauri::command]
fn copy_image(app: tauri::AppHandle, args: CopyImageArgs) -> bool {
    let encoded = match args.data_url.split_once(',') {
        Some((_, encoded)) => encoded,
        None => return false,
    };
    let bytes = match base64::engine::general_purpose::STANDARD.decode(encoded) {
        Ok(bytes) => bytes,
        Err(_) => return false,
    };
    let image = match image::load_from_memory(&bytes) {
        Ok(image) => image.to_rgba8(),
        Err(_) => return false,
    };
    let (width, height) = image.dimensions();
    let rgba = tauri::image::Image::new_owned(image.into_raw(), width, height);
    match app.clipboard().write_image(&rgba) {
        Ok(()) => true,
        Err(_) => false,
    }
}

/// Writes an export to a path the user picks. Base64 in, because the IPC
/// payload is JSON and a multi-megabyte array of numbers is slower than a string.
#[tauri::command]
async fn save_file(app: tauri::AppHandle, name: String, base64_data: String) -> Option<String> {
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64_data).ok()?;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog().file().set_file_name(name).blocking_save_file()
    })
    .await
    .ok()??;
    let path = picked.into_path().ok()?;
    std::fs::write(&path, bytes).ok()?;
    Some(path.to_string_lossy().to_string())
}

/// WebView2 owns the print dialog; ask the window to open it.
#[tauri::command]
fn print_window(window: WebviewWindow) -> Result<(), String> {
    window.print().map_err(|error| error.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![recognize_ink, copy_image, print_window, save_file])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show Whiteboard", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;

            TrayIconBuilder::with_id("whiteboard")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Whiteboard")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the whiteboard");
}
