mod engine;

use std::path::PathBuf;

use serde_json::{json, Value};
use tauri::Manager;

/// Runs a blocking engine call off the async runtime's worker threads.
async fn run_engine(command: &'static str, payload: Value) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || engine::run(command, &payload))
        .await
        .map_err(|error| format!("Tag engine task failed: {error}"))?
}

/// Recursively scans `folder_path` for MP3/AIFF/FLAC/WAV/M4A files and returns
/// `{ ok, folder, tracks: [...], errors: [...] }`.
///
/// The folder is also granted to the asset protocol so the webview can stream
/// its audio, including folders that were remembered from a previous launch.
#[tauri::command]
async fn scan_folder(app: tauri::AppHandle, folder_path: String) -> Result<Value, String> {
    let folder = PathBuf::from(&folder_path);
    if !folder.is_dir() {
        return Err(format!("Not a folder: {folder_path}"));
    }
    app.asset_protocol_scope()
        .allow_directory(&folder, true)
        .map_err(|error| format!("Could not allow playback from that folder: {error}"))?;
    run_engine("scan", json!({ "folder": folder_path })).await
}

/// Writes staged edits to disk after snapshotting the originals to a rollback
/// log. `updates_json` is `[{ "filePath": "...", "changes": { "genre": "..." } }]`.
#[tauri::command]
async fn write_tags(updates_json: String) -> Result<Value, String> {
    let updates: Value = serde_json::from_str(&updates_json)
        .map_err(|error| format!("Invalid updates JSON: {error}"))?;
    if !updates.is_array() {
        return Err("Invalid updates JSON: expected an array".to_string());
    }
    run_engine("write", json!({ "updates": updates })).await
}

/// Restores the most recent rollback log that has not been undone yet.
#[tauri::command]
async fn undo_last_write() -> Result<Value, String> {
    run_engine("undo", json!({})).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![scan_folder, write_tags, undo_last_write])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
