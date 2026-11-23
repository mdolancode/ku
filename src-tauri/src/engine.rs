//! Bridge to Kū's Python (`mutagen`) tag engine.
//!
//! Runs `src-python/.venv/bin/python src-python/tag_engine.py <command>` with a
//! JSON payload on stdin and parses the single JSON object it prints.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde_json::Value;

/// Overrides where `src-python/` lives (used by packaged builds and tests).
const PYTHON_DIR_ENV: &str = "KU_PYTHON_DIR";
const MAX_ERROR_CHARS: usize = 800;

fn python_dir() -> PathBuf {
    match std::env::var_os(PYTHON_DIR_ENV) {
        Some(dir) => PathBuf::from(dir),
        // Development layout: <repo>/src-tauri/../src-python
        None => Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("src-python"),
    }
}

fn interpreter(dir: &Path) -> PathBuf {
    if cfg!(windows) {
        dir.join(".venv").join("Scripts").join("python.exe")
    } else {
        dir.join(".venv").join("bin").join("python")
    }
}

fn truncate(text: &str) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= MAX_ERROR_CHARS {
        return trimmed.to_string();
    }
    let head: String = trimmed.chars().take(MAX_ERROR_CHARS).collect();
    format!("{head}…")
}

/// Turns the engine's raw process output into a `Result`.
///
/// The engine always prints exactly one JSON object and exits 0, even for
/// expected failures (`{"ok": false, "error": ...}`), so anything else means
/// the engine itself crashed and stderr is the best diagnostic.
pub fn interpret_output(exit_ok: bool, stdout: &[u8], stderr: &[u8]) -> Result<Value, String> {
    let parsed: Option<Value> = serde_json::from_slice(stdout).ok();
    match parsed {
        Some(value) if value.get("ok").and_then(Value::as_bool) == Some(true) => Ok(value),
        Some(value) if value.get("ok").and_then(Value::as_bool) == Some(false) => Err(value
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("Tag engine reported an unknown error")
            .to_string()),
        _ => {
            let detail = String::from_utf8_lossy(stderr);
            let detail = if detail.trim().is_empty() {
                String::from_utf8_lossy(stdout).into_owned()
            } else {
                detail.into_owned()
            };
            let status = if exit_ok { "returned unreadable output" } else { "crashed" };
            Err(format!("Tag engine {status}: {}", truncate(&detail)))
        }
    }
}

/// Runs one engine command to completion. Blocking: call from a worker thread.
pub fn run(command: &str, payload: &Value) -> Result<Value, String> {
    run_with_env(command, payload, &[])
}

/// Like [`run`], with extra environment variables for the child process only
/// (the tests use this to point `KU_HOME` at a throwaway directory).
fn run_with_env(command: &str, payload: &Value, envs: &[(&str, &Path)]) -> Result<Value, String> {
    let dir = python_dir();
    let python = interpreter(&dir);
    let script = dir.join("tag_engine.py");

    if !python.is_file() {
        return Err(format!(
            "Python environment not found at {}. Create it with: python3 -m venv src-python/.venv && src-python/.venv/bin/pip install -r src-python/requirements.txt",
            python.display()
        ));
    }
    if !script.is_file() {
        return Err(format!("Tag engine script not found at {}", script.display()));
    }

    let mut process = Command::new(&python);
    process.arg(&script).arg(command).env("PYTHONIOENCODING", "utf-8");
    for (key, value) in envs {
        process.env(key, value);
    }
    let mut child = process
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Could not start the tag engine: {error}"))?;

    {
        // Dropping stdin at the end of this block closes it, which the engine needs to start work.
        let mut stdin = child.stdin.take().ok_or("Could not open the tag engine's input")?;
        let body = serde_json::to_vec(payload).map_err(|error| error.to_string())?;
        stdin
            .write_all(&body)
            .map_err(|error| format!("Could not send data to the tag engine: {error}"))?;
    }

    let output = child
        .wait_with_output()
        .map_err(|error| format!("Tag engine did not finish: {error}"))?;
    interpret_output(output.status.success(), &output.stdout, &output.stderr)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ok_output_is_returned() {
        let out = interpret_output(true, br#"{"ok": true, "written": 2}"#, b"").unwrap();
        assert_eq!(out["written"], 2);
    }

    #[test]
    fn engine_reported_error_becomes_err() {
        let err = interpret_output(true, br#"{"ok": false, "error": "Not a folder: /x"}"#, b"").unwrap_err();
        assert_eq!(err, "Not a folder: /x");
    }

    #[test]
    fn crash_surfaces_stderr() {
        let err = interpret_output(false, b"", b"Traceback: boom").unwrap_err();
        assert!(err.contains("crashed") && err.contains("boom"), "{err}");
    }

    #[test]
    fn garbage_stdout_is_reported() {
        let err = interpret_output(true, b"hello", b"").unwrap_err();
        assert!(err.contains("unreadable output") && err.contains("hello"), "{err}");
    }

    #[test]
    fn long_errors_are_truncated() {
        let long = "x".repeat(5000);
        let err = interpret_output(false, b"", long.as_bytes()).unwrap_err();
        assert!(err.chars().count() < 900);
    }

    use serde_json::json;
    use std::fs;

    /// A unique scratch directory under the system temp dir, removed on drop.
    struct Scratch(PathBuf);

    impl Scratch {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let path = std::env::temp_dir().join(format!("ku-test-{name}-{}-{nanos}", std::process::id()));
            fs::create_dir_all(&path).unwrap();
            Scratch(path)
        }
    }

    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// 1 second of valid silent MPEG-1 Layer III frames (128 kbps, 44.1 kHz).
    fn silent_mp3() -> Vec<u8> {
        let mut frame = vec![0u8; 417];
        frame[..4].copy_from_slice(&[0xFF, 0xFB, 0x90, 0x00]);
        frame.repeat(39)
    }

    fn engine_available() -> bool {
        interpreter(&python_dir()).is_file()
    }

    #[test]
    fn scan_write_and_undo_round_trip_through_the_real_engine() {
        if !engine_available() {
            eprintln!("skipping: src-python/.venv is not set up");
            return;
        }
        let music = Scratch::new("music");
        let home = Scratch::new("home");
        let file = music.0.join("song.mp3");
        fs::write(&file, silent_mp3()).unwrap();
        let envs: [(&str, &Path); 1] = [("KU_HOME", home.0.as_path())];

        let scan = run_with_env("scan", &json!({ "folder": music.0 }), &envs).unwrap();
        assert_eq!(scan["tracks"].as_array().unwrap().len(), 1);
        assert_eq!(scan["tracks"][0]["fileName"], "song.mp3");
        assert_eq!(scan["undo"]["available"], false);

        let updates = json!([{ "filePath": file, "changes": { "genre": "Afro House", "bpm": "124" } }]);
        let written = run_with_env("write", &json!({ "updates": updates }), &envs).unwrap();
        assert_eq!(written["written"], 1);
        assert_eq!(written["results"][0]["record"]["genre"], "Afro House");
        assert!(home.0.join("rollback_logs").is_dir(), "snapshot log must exist");

        let undone = run_with_env("undo", &json!({}), &envs).unwrap();
        assert_eq!(undone["restored"], 1);
        assert_eq!(undone["results"][0]["record"]["genre"], "");
    }

    #[test]
    fn match_command_round_trips_without_touching_the_network() {
        if !engine_available() {
            return;
        }
        let home = Scratch::new("home-match");
        let envs: [(&str, &Path); 1] = [("KU_HOME", home.0.as_path())];
        // A track with nothing to search for is answered locally, so no request is made.
        let tracks = json!([{ "id": "a", "title": "", "artist": "" }]);
        let out = run_with_env("match", &json!({ "tracks": tracks }), &envs).unwrap();
        assert_eq!(out["results"][0]["id"], "a");
        assert_eq!(out["results"][0]["candidates"].as_array().unwrap().len(), 0);
        assert_eq!(out["results"][0]["error"], "Nothing to search for");
    }

    #[test]
    fn engine_errors_come_back_as_err() {
        if !engine_available() {
            return;
        }
        let home = Scratch::new("home-err");
        let envs: [(&str, &Path); 1] = [("KU_HOME", home.0.as_path())];
        let missing = home.0.join("does-not-exist");
        let error = run_with_env("scan", &json!({ "folder": missing }), &envs).unwrap_err();
        assert!(error.contains("Not a folder"), "{error}");
    }
}
