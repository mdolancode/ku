"""Shared constants and helpers for Kū's tag engine.

Only the seven fields Kū edits are ever touched; every other frame, atom or
comment in a file is left exactly as it was.
"""

from __future__ import annotations

from typing import Any

FIELDS: tuple[str, ...] = ("title", "artist", "genre", "label", "bpm", "key", "comments")


class UnsupportedFormat(Exception):
    """Raised for file extensions Kū does not handle."""


def to_str(value: Any) -> str:
    if isinstance(value, bytes):
        return value.decode("utf-8", "replace")
    return str(value)


def join_values(values: Any, sep: str = "; ") -> str:
    return sep.join(to_str(v) for v in values)


def empty_fields() -> dict[str, str]:
    return {field: "" for field in FIELDS}
