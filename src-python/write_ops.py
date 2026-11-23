"""Staged-write and rollback operations for Kū.

Safety order for ``write_updates``:
1. read every targeted file and compute what would really change,
2. write the rollback log (atomically) containing the originals,
3. only then modify files, recording each file's outcome in the log.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import artwork
import rollback
import tag_formats
from library_scan import build_record
from tag_common import FIELDS, UnsupportedFormat

BPM_PATTERN = re.compile(r"^\d{2,3}(\.\d{1,2})?$")


def validate_changes(changes: Any, allow_empty: bool = False) -> dict[str, str]:
    if changes is None and allow_empty:
        return {}
    if not isinstance(changes, dict) or (not changes and not allow_empty):
        raise ValueError("changes must be a non-empty object")
    clean: dict[str, str] = {}
    for field, value in changes.items():
        if field not in FIELDS:
            raise ValueError(f"unknown field: {field}")
        if not isinstance(value, str):
            raise ValueError(f"{field} must be a string")
        if "\x00" in value:
            raise ValueError(f"{field} contains an invalid character")
        value = value.strip()
        if field == "bpm" and value and not BPM_PATTERN.match(value):
            raise ValueError("bpm must look like 124 or 128.5")
        clean[field] = value
    return clean


def _failure(file_path: str, error: Exception | str) -> dict[str, Any]:
    message = error if isinstance(error, str) else f"{type(error).__name__}: {error}"
    return {"filePath": file_path, "ok": False, "error": message}


def _plan_file(update: Any) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Returns (plan, immediate_result). Exactly one is not None."""
    if not isinstance(update, dict) or not isinstance(update.get("filePath"), str):
        return None, _failure(str(update), "update needs a filePath")
    file_path = update["filePath"]
    try:
        path = Path(file_path)
        if not path.is_absolute():
            raise ValueError("filePath must be absolute")
        if not tag_formats.is_supported(path):
            raise UnsupportedFormat(f"Unsupported file type: {path.suffix or '(none)'}")
        artwork_url = update.get("artworkUrl")
        if artwork_url is not None and (not isinstance(artwork_url, str) or not artwork_url):
            raise ValueError("artworkUrl must be a non-empty string")
        changes = validate_changes(update.get("changes"), allow_empty=artwork_url is not None)
        audio, kind = tag_formats.open_audio(path)
        original = tag_formats.read_fields(audio, kind)
        original_pictures = artwork.read_pictures(audio, kind)
        new_picture = None
        # Blank-First: existing cover art is only replaced when explicitly allowed.
        if artwork_url and (not original_pictures or update.get("overwriteArtwork") is True):
            new_picture = artwork.download_image(artwork_url)
    except Exception as error:
        return None, _failure(file_path, error)

    effective = {f: v for f, v in changes.items() if original[f] != v}
    if not effective and new_picture is None:
        return None, {"filePath": file_path, "ok": True, "skipped": True, "record": build_record(path)}
    return {
        "filePath": file_path,
        "path": path,
        "original": original,
        "changes": effective,
        "originalPictures": original_pictures,
        "newPicture": new_picture,
    }, None


def _apply(plan: dict[str, Any]) -> dict[str, Any]:
    path: Path = plan["path"]
    audio, kind = tag_formats.open_audio(path)
    picture = plan["newPicture"]
    tag_formats.apply_and_save(audio, kind, plan["changes"], None if picture is None else [picture])
    record = build_record(path)
    mismatched = [f for f, v in plan["changes"].items() if record[f] != v]
    if picture is not None and not record["hasArtwork"]:
        mismatched.append("artwork")
    result: dict[str, Any] = {"filePath": plan["filePath"], "ok": True, "record": record}
    if mismatched:
        result["warning"] = "Saved, but read-back differs for: " + ", ".join(mismatched)
    return result


def write_updates(updates: Any) -> dict[str, Any]:
    if not isinstance(updates, list):
        raise ValueError("updates must be a list")

    merged: dict[str, dict[str, Any]] = {}
    for update in updates:
        if isinstance(update, dict) and (update.get("changes") is None or isinstance(update["changes"], dict)):
            slot = merged.setdefault(str(update.get("filePath")), {**update, "changes": {}})
            slot["changes"].update(update.get("changes") or {})
            for key in ("artworkUrl", "overwriteArtwork"):
                if key in update:
                    slot[key] = update[key]
        else:
            merged[str(update)] = update
    results: dict[str, dict[str, Any]] = {}
    plans: list[dict[str, Any]] = []
    for key, update in merged.items():
        plan, immediate = _plan_file(update)
        if plan is not None:
            plans.append(plan)
        elif immediate is not None:
            results[key] = immediate

    log_path: Path | None = None
    log: dict[str, Any] = {}
    if plans:
        rollback.ensure_log_dir()
        log_path = rollback.new_log_path()
        log = {
            "version": rollback.LOG_VERSION,
            "createdAt": rollback.utc_now_iso(),
            "undoneAt": None,
            "files": [
                {
                    "filePath": p["filePath"],
                    "original": p["original"],
                    "changedFields": sorted(p["changes"]),
                    "artworkChanged": p["newPicture"] is not None,
                    "originalPictures": artwork.pictures_to_json(p["originalPictures"]),
                    "status": "pending",
                }
                for p in plans
            ],
        }
        rollback.write_json_atomic(log_path, log)  # snapshot is on disk before any file changes

    for plan, entry in zip(plans, log.get("files", [])):
        try:
            results[plan["filePath"]] = _apply(plan)
            entry["status"] = "written"
        except Exception as error:
            results[plan["filePath"]] = _failure(plan["filePath"], error)
            entry["status"] = "failed"
    if log_path is not None:
        rollback.write_json_atomic(log_path, log)

    ordered = [results[key] for key in merged]
    written = sum(1 for r in ordered if r["ok"] and not r.get("skipped"))
    return {
        "results": ordered,
        "written": written,
        "failed": sum(1 for r in ordered if not r["ok"]),
        "logFile": str(log_path) if log_path and written else None,
    }
