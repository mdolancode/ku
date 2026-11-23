"""Recursive folder scanning for Kū."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import artwork
import rollback
import tag_formats


def build_record(path: Path) -> dict[str, Any]:
    """Read one audio file into the record shape the frontend uses.

    ``id`` is the absolute file path, so it is stable across scans and is what
    staged edits, rollback logs and the NEW-file highlight key on.
    """
    audio, kind = tag_formats.open_audio(path)
    fields = tag_formats.read_fields(audio, kind)
    stat = path.stat()
    return {
        "id": str(path),
        "filePath": str(path),
        "fileName": path.name,
        **fields,
        **artwork.describe(audio, kind),
        "durationSec": tag_formats.duration_seconds(audio),
        "modifiedAt": round(stat.st_mtime, 3),
    }


def iter_audio_files(folder: Path) -> list[Path]:
    """All supported audio files under ``folder``, sorted, skipping hidden entries.

    Hidden entries include macOS ``._*`` AppleDouble sidecars, which carry
    audio extensions but are not audio.
    """
    found: list[Path] = []
    for root, dirs, files in os.walk(folder, followlinks=False):
        dirs[:] = sorted(d for d in dirs if not d.startswith("."))
        for name in sorted(files):
            if name.startswith("."):
                continue
            path = Path(root) / name
            if tag_formats.is_supported(path):
                found.append(path)
    return found


def scan_folder(folder_path: str) -> dict[str, Any]:
    folder = Path(folder_path).expanduser()
    if not folder.is_dir():
        raise ValueError(f"Not a folder: {folder_path}")

    tracks: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for path in iter_audio_files(folder):
        try:
            tracks.append(build_record(path))
        except Exception as error:  # one unreadable file must not abort the scan
            errors.append({"filePath": str(path), "error": f"{type(error).__name__}: {error}"})
    return {
        "folder": str(folder),
        "tracks": tracks,
        "errors": errors,
        "undo": rollback.describe_pending(),
    }
