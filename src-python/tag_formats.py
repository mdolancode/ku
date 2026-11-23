"""Format dispatch for Kū's tag engine: opens files and routes to the right codec module."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from mutagen.aiff import AIFF
from mutagen.flac import FLAC
from mutagen.mp3 import MP3
from mutagen.mp4 import MP4
from mutagen.wave import WAVE

import artwork
import fmt_id3
import fmt_mp4
import fmt_vorbis
from tag_common import FIELDS, UnsupportedFormat

__all__ = [
    "EXTENSIONS",
    "FIELDS",
    "UnsupportedFormat",
    "apply_and_save",
    "duration_seconds",
    "is_supported",
    "open_audio",
    "read_fields",
]

CONTAINERS: dict[str, tuple[Any, str]] = {
    ".mp3": (MP3, "id3"),
    ".aiff": (AIFF, "id3"),
    ".aif": (AIFF, "id3"),
    ".wav": (WAVE, "id3"),
    ".flac": (FLAC, "vorbis"),
    ".m4a": (MP4, "mp4"),
}

EXTENSIONS: frozenset[str] = frozenset(CONTAINERS)


def is_supported(path: Path) -> bool:
    return path.suffix.lower() in EXTENSIONS


def open_audio(path: Path) -> tuple[Any, str]:
    """Open a file with the right mutagen class. Returns (audio, kind)."""
    entry = CONTAINERS.get(path.suffix.lower())
    if entry is None:
        raise UnsupportedFormat(f"Unsupported file type: {path.suffix or '(none)'}")
    cls, kind = entry
    return cls(str(path)), kind


def duration_seconds(audio: Any) -> float:
    length = getattr(getattr(audio, "info", None), "length", 0.0) or 0.0
    return round(float(length), 3)


def read_fields(audio: Any, kind: str) -> dict[str, str]:
    if kind == "id3":
        return fmt_id3.read(audio)
    if kind == "vorbis":
        return fmt_vorbis.read(audio)
    return fmt_mp4.read(audio)


def apply_and_save(
    audio: Any,
    kind: str,
    changes: dict[str, str],
    pictures: list[dict[str, Any]] | None = None,
) -> None:
    """Apply `changes` (field -> new string, "" deletes the tag) and save the file.

    `pictures` is None to leave embedded art alone, or the complete replacement
    list (empty removes all art).
    """
    if kind == "id3":
        v2_version = fmt_id3.write(audio, changes)
        if pictures is not None:
            artwork.set_pictures(audio, kind, pictures, 1 if v2_version == 3 else 3)
        audio.save(v2_version=v2_version)
        return
    if kind == "vorbis":
        fmt_vorbis.write(audio, changes)
    else:
        fmt_mp4.write(audio, changes)
    if pictures is not None:
        artwork.set_pictures(audio, kind, pictures)
    audio.save()
