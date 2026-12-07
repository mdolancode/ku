<div align="center">

# Kū

**A zero-bloat native macOS DJ library & metadata workstation** built for fast crate prep, waveform auditioning, Beatport catalog/artwork matching, and non-destructive file tagging.

*by Godai Tribe Audio*

![Kū Workspace](docs/screenshot1.png)

![Kū Beatport Match & Diff Inspector](docs/screenshot2.png)

</div>

---

## Why Kū Exists

Preparing a crate shouldn't mean launching a heavyweight Electron app, or committing your library to one vendor's database.

- **Heavy tooling for a small job.** Most tag editors are either generic (no waveform, no DJ vocabulary) or part of a full DJ suite.
- **Database lock-in.** Cue points and tags that live in `collection.nml`, Rekordbox's database, or Serato crates don't travel. Kū never reads or writes those databases.

Kū writes **standard tags and embedded cover art directly into the audio files** (`MP3`, `AIFF`, `FLAC`, `WAV`, `M4A`). Because the metadata lives in the files themselves, the same `[Warmup] [Hypnotic]` comments, key, BPM, and artwork are available to Rekordbox, Traktor, Serato, and CDJs through their normal tag import. There is no export step and no sync service.

Kū is local-first: no accounts, no cloud, and no settings screen.

## Core Features

### Waveform auditioning
- Real-time **WaveSurfer.js** waveform with click-to-scrub, play/pause directly under the waveform, and **16-bar phrase skips** (`<< 16` / `16 >>`). Bar length is derived from the track's BPM.
- Keyboard shortcuts (ignored while typing in a field): `Space` play/pause, `[` back 16 bars, `]` forward 16 bars.
- Playback goes through the OS default audio output. There is no audio-device picker.

### Library grid & tagging
- Virtualized `@tanstack/react-table` grid (fixed row height, overscan) with inline cell editing, multi-select, and a floating batch-edit bar when 2+ rows are selected.
- Sidebar chips for **`[Set Time]`**, **`[Energy]`**, and **`[Vibe]`**, with inline `+ Add Tag` / `+ Add Category` for custom ones.
- Chips write bracketed tags to the universal `Comments` field. The default is **append-only** and de-duplicated. Existing notes are replaced only when a track's `Override Comments` checkbox is ticked.
- First launch shows a folder picker. Later launches auto-scan the remembered folder for newly added files.

### Beatport Match & Diff Inspector
- Side-by-side metadata and **500×500 release artwork** comparison against your current file, with Beatport keys converted to **Camelot** notation (e.g. `A Minor` → `8A`).
- **Blank-First overwrite protection:** empty fields start checked and populated fields start unchecked. Nothing existing is overwritten unless you tick that field.
- **Primary path:** an optional API relay, enabled by setting `KU_BEATPORT_ENDPOINT`.
- **Fallback:** a direct Beatport search page fetch using **`curl_cffi`** browser TLS/HTTP2 impersonation, which gets past Cloudflare's TLS fingerprinting. If `curl_cffi` isn't installed, it degrades to plain `urllib`. Results are cached on disk for 7 days.

### Non-destructive writes & lossless undo
- Edits stay **staged** until you click `Write Tags (N pending)`. Nothing touches disk before that.
- Before any audio file is modified, Kū writes a **rollback log** to `~/.ku/rollback_logs/`. The log is written atomically (temp file, `fsync`, `os.replace`) and holds the original tag values plus **base64-encoded original cover art**.
- `Undo` restores the newest log that hasn't been undone yet. Repeated undos walk back through history.

### Themes
Five low-glare studio themes (`Club Dark`, `Daylight Studio`, `Midnight Ultraviolet`, `Afterhours Sunset`, `Pioneer Amber`) built on CSS variables with a single-accent visual discipline. There is no per-row or per-tag color coding. The choice is persisted in `localStorage`.

## System Architecture

Three layers, each with one job, communicating only through narrow, serializable contracts.

```
┌──────────────────────────────────────────────────────────────────────┐
│  UI  ·  React 19 + TypeScript + Tailwind CSS v4          (src/)      │
│  WaveformPlayer · TrackTable · TagSidebar · BeatportDrawer ·         │
│  FolderModal   |  state hooks: useLibrary, usePlayback, ...          │
└───────────────┬──────────────────────────────────▲───────────────────┘
   invoke() IPC │ JSON strings                     │ asset:// stream
                │                                  │ (audio + cover thumbs)
┌───────────────▼──────────────────────────────────┴───────────────────┐
│  Native shell  ·  Tauri v2 + Rust                    (src-tauri/)    │
│  Commands: scan_folder · match_beatport · write_tags · undo_last_write│
│  Asset-protocol scope management · spawn_blocking sidecar runner     │
└───────────────┬──────────────────────────────────────────────────────┘
                │ spawn `python tag_engine.py <cmd>`
                │ JSON on stdin  →  exactly one JSON object on stdout
┌───────────────▼──────────────────────────────────────────────────────┐
│  Sidecar  ·  Python (Mutagen · Pillow · curl_cffi)   (src-python/)   │
│  scan · write · undo · match                                         │
│  ID3v2 | FLAC Vorbis + Picture | MP4 atoms  ·  rollback logs         │
└───────────────┬───────────────────────────────┬──────────────────────┘
                │                               │
        audio files on disk          ~/.ku/{rollback_logs, artwork_cache,
        (tags + embedded art)                   beatport_cache}
```

### Key engineering decisions

- **Blank-First guardrails live in the diff model, not in UI convention.** `src/lib/beatportDiff.ts` computes per-field `blank` state and the initial checkbox state. Only ticked rows are staged, and artwork overwrite is passed to the sidecar explicitly as `overwriteArtwork`.
- **Write ordering is the safety property.** `write_ops.py` reads every target and computes the real change set. It then persists the rollback log atomically, and only after that modifies files. Per-file outcomes (`written` / `failed`) are recorded back into the log, so one bad file doesn't abort the batch or corrupt undo.
- **Cross-format tag mapping behind one record shape.** `fmt_id3.py` (MP3/AIFF/WAV: `TIT2`, `TPE1`, `TCON`, `TPUB`, `TBPM`, `TKEY`, `COMM`, `APIC`), `fmt_vorbis.py` (FLAC: Vorbis comments + `Picture` blocks), and `fmt_mp4.py` (M4A: iTunes atoms + `covr`). The UI never sees format differences.
- **Dot-directory asset protocol scoping.** Tauri's glob scopes skip dot-directories, so `~/.ku/artwork_cache` isn't reachable through `$HOME/**`. Rust allow-lists it explicitly at startup and on every scan. The music folder is granted at scan time, so a remembered folder keeps working after relaunch.
- **A sidecar contract that can't half-fail.** The engine reads one JSON payload from stdin and prints exactly one JSON object to stdout (`{"ok": true, ...}` or `{"ok": false, "error": "..."}`). Rust distinguishes engine-reported errors, crashes (stderr surfaced and truncated), and unreadable output. Blocking work runs under `spawn_blocking`, off the async runtime.
- **Defensive network surface.** Artwork downloads accept only `http(s)` URLs, are size-capped (12 MiB), and are verified as JPEG/PNG by magic bytes. The CSP limits `img-src` to self, `asset:`, and `*.beatport.com`.
- **Offline test isolation.** Engine and Beatport tests point `KU_HOME` at a throwaway directory, so they never touch your real `~/.ku`. Beatport parsing and relay tests run on recorded HTML/JSON fixtures instead of the network, and the Rust `match` round-trip test runs without network access.

### Tests

| Suite | Count | Scope |
|---|---|---|
| `pytest` (`src-python/tests/`) | **94** | Tag read/write per format, artwork write/undo, rollback/undo, engine CLI, Beatport parse/relay/fetch against fixtures |
| `cargo test` (`src-tauri/src/engine.rs`) | **8** | Sidecar output handling (ok / reported error / crash / garbage / truncation), plus scan→write→undo and match round-trips through the real Python engine |

## Repository Layout

```
src/            React UI: components/, state/ (hooks), lib/ (pure logic: diffing, comments, themes)
src-tauri/      Rust shell: lib.rs (commands, asset scope), engine.rs (sidecar runner + tests)
src-python/     Python engine: tag_engine.py (CLI), fmt_*.py, write_ops.py, undo_ops.py,
                rollback.py, artwork.py, beatport_*.py, tests/
```

## Local Development & Testing

### Prerequisites

- **Node.js** 20+ (developed on 22) and npm
- **Rust** via [rustup](https://rustup.rs) (the crate uses edition 2024, so Rust 1.85+) and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) (Xcode Command Line Tools on macOS)
- **Python 3.11+**

### Setup

```bash
# 1. Frontend dependencies
npm install

# 2. Python sidecar environment (the Rust shell looks for src-python/.venv)
python3 -m venv src-python/.venv
src-python/.venv/bin/pip install -r src-python/requirements-dev.txt
```

### Run

```bash
npm run tauri dev      # starts Vite on :1420 and opens the native Tauri window
```

### Test & type-check

```bash
# Python sidecar (94 tests)
(cd src-python && .venv/bin/python -m pytest -q)

# Rust shell (8 tests; the round-trip tests skip if src-python/.venv is missing)
(cd src-tauri && cargo test)

# TypeScript
npx tsc --noEmit

# Rust compile check
(cd src-tauri && cargo check)
```

### Configuration (environment variables)

| Variable | Purpose |
|---|---|
| `KU_BEATPORT_ENDPOINT` | Optional hosted Beatport relay, tried before the direct fallback |
| `KU_BEATPORT_DELAY` | Seconds between Beatport requests (default `1.0`) |
| `KU_HOME` | Overrides `~/.ku` (used by tests) |
| `KU_PYTHON_DIR` | Overrides where the Rust shell finds `src-python/` |

### Current limitations

- Developed and tested on macOS. The sidecar runs from the repo's `src-python/.venv`, so a self-contained `tauri build` bundle that embeds the Python runtime is not set up yet.
- The fallback path scrapes Beatport's search page, so it can break if Beatport changes its markup. The relay is the stable route.

---

<div align="center">

**Kū** · Godai Tribe Audio

</div>

