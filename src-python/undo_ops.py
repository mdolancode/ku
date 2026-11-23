"""Undo: restore the newest un-undone rollback log back onto disk."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import artwork
import rollback
import tag_formats
from library_scan import build_record


def _restore_entry(entry: dict[str, Any]) -> dict[str, Any]:
    file_path = entry["filePath"]
    try:
        path = Path(file_path)
        if not path.exists():
            entry["restoredAt"] = rollback.utc_now_iso()
            entry["skipped"] = "file no longer exists"
            return {"filePath": file_path, "ok": False, "error": "File no longer exists", "final": True}
        original = entry["original"]
        fields = entry["changedFields"] if "changedFields" in entry else list(original)
        audio, kind = tag_formats.open_audio(path)
        pictures = None
        if entry.get("artworkChanged"):  # restore the exact bytes, or remove art that was added
            pictures = artwork.pictures_from_json(entry.get("originalPictures") or [])
        tag_formats.apply_and_save(audio, kind, {f: original[f] for f in fields}, pictures)
        entry["restoredAt"] = rollback.utc_now_iso()
        return {"filePath": file_path, "ok": True, "record": build_record(path)}
    except Exception as error:
        return {"filePath": file_path, "ok": False, "error": f"{type(error).__name__}: {error}"}


def undo_last_write() -> dict[str, Any]:
    latest = rollback.latest_pending()
    if latest is None:
        return {
            "restored": 0,
            "failed": 0,
            "results": [],
            "logFile": None,
            "nothingToUndo": True,
            "remaining": 0,
        }

    log_path, log = latest
    results: list[dict[str, Any]] = []
    for entry in log["files"]:
        if entry.get("restoredAt") or entry.get("status") == "failed":
            continue  # already restored, or the write never touched this file
        results.append(_restore_entry(entry))

    # Keep the log pending while any file is still retryable, so a transient
    # error (e.g. a disconnected drive) never costs the user their rollback.
    retryable = any(not r["ok"] and not r.get("final") for r in results)
    if not retryable:
        log["undoneAt"] = rollback.utc_now_iso()
    rollback.write_json_atomic(log_path, log)

    return {
        "restored": sum(1 for r in results if r["ok"]),
        "failed": sum(1 for r in results if not r["ok"]),
        "results": results,
        "logFile": str(log_path),
        "nothingToUndo": False,
        "remaining": len(rollback.pending_logs()),
    }
