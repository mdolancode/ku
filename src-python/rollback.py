"""Rollback logs for Kū: JSON snapshots written *before* any file is modified.

Logs live in ``~/.ku/rollback_logs/`` (override the root with ``KU_HOME``,
used by the tests). One log per ``write`` call, named by UTC timestamp so
lexical order is chronological. ``undo`` always restores the newest log that
has not been undone yet, so repeated undos walk backwards through history.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

LOG_VERSION = 1


def ku_home() -> Path:
    override = os.environ.get("KU_HOME")
    return Path(override) if override else Path.home() / ".ku"


def log_dir() -> Path:
    return ku_home() / "rollback_logs"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_log_path() -> Path:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%fZ")
    return log_dir() / f"{stamp}.json"


def ensure_log_dir() -> Path:
    directory = log_dir()
    directory.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(directory, 0o700)  # tags can contain private notes
    except OSError:
        pass
    return directory


def write_json_atomic(path: Path, data: dict[str, Any]) -> None:
    """Write via a temp file + rename so a crash never leaves a half-written log."""
    temporary = path.with_name(path.name + ".tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, path)


def load_log(path: Path) -> dict[str, Any] | None:
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("files"), list):
        return None
    return data


def pending_logs() -> list[Path]:
    """Logs that have not been undone, oldest first."""
    directory = log_dir()
    if not directory.is_dir():
        return []
    pending: list[Path] = []
    for path in sorted(directory.glob("*.json")):
        data = load_log(path)
        if data is not None and not data.get("undoneAt"):
            pending.append(path)
    return pending


def describe_pending() -> dict[str, Any]:
    """What `undo` would act on right now (lets the UI enable Undo across launches)."""
    latest = latest_pending()
    if latest is None:
        return {"available": False, "createdAt": None, "files": 0}
    _, data = latest
    return {"available": True, "createdAt": data.get("createdAt"), "files": len(data["files"])}


def latest_pending() -> tuple[Path, dict[str, Any]] | None:
    logs = pending_logs()
    if not logs:
        return None
    path = logs[-1]
    data = load_log(path)
    return (path, data) if data is not None else None
