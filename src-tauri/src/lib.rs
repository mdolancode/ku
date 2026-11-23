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
    allow_artwork_cache(&app)?;
    run_engine("scan", json!({ "folder": folder_path })).await
}

/// Thumbnails of embedded cover art live in `~/.ku/artwork_cache`; Tauri's glob
/// scopes skip dot-directories, so the folder is allowed explicitly.
fn allow_artwork_cache(app: &tauri::AppHandle) -> Result<(), String> {
    let home = app.path().home_dir().map_err(|error| format!("No home folder: {error}"))?;
    let cache = home.join(".ku").join("artwork_cache");
    std::fs::create_dir_all(&cache).map_err(|error| format!("Could not create the artwork cache: {error}"))?;
    app.asset_protocol_scope()
        .allow_directory(&cache, true)
        .map_err(|error| format!("Could not allow artwork previews: {error}"))
}

/// Looks up Beatport candidates (with cover art URLs) for `tracks_json`:
/// `[{ "id": "...", "title": "...", "artist": "...", "query": "optional" }]`.
/// Returns `{ ok, results: [{ id, query, provider, candidates, error? }] }`.
#[tauri::command]
async fn match_beatport(tracks_json: String) -> Result<Value, String> {
    let tracks: Value = serde_json::from_str(&tracks_json)
        .map_err(|error| format!("Invalid tracks JSON: {error}"))?;
    if !tracks.is_array() {
        return Err("Invalid tracks JSON: expected an array".to_string());
    }
    run_engine("match", json!({ "tracks": tracks })).await
}

/// Writes staged edits to disk after snapshotting the originals to a rollback
/// log. `updates_json` is `[{ "filePath": "...", "changes": { "genre": "..." },
/// "artworkUrl": "optional https URL", "overwriteArtwork": false }]`.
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
        .setup(|app| {
            // Best-effort: without it covers fall back to the vinyl placeholder.
            if let Err(error) = allow_artwork_cache(app.handle()) {
                eprintln!("{error}");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_folder,
            write_tags,
            undo_last_write,
            match_beatport
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
