"""Vorbis comments (FLAC).

title TITLE | artist ARTIST | genre GENRE | label LABEL (ORGANIZATION, PUBLISHER)
bpm BPM (TEMPO) | key INITIALKEY (KEY) | comments COMMENT (DESCRIPTION)

Reading takes the first populated key; writing updates that same key so the
file keeps using whichever spelling it already had.
"""

from __future__ import annotations

from typing import Any

from tag_common import empty_fields, join_values

KEYS: dict[str, tuple[str, ...]] = {
    "title": ("TITLE",),
    "artist": ("ARTIST",),
    "genre": ("GENRE",),
    "label": ("LABEL", "ORGANIZATION", "PUBLISHER"),
    "bpm": ("BPM", "TEMPO"),
    "key": ("INITIALKEY", "KEY"),
    "comments": ("COMMENT", "DESCRIPTION"),
}


def _present(tags: Any, names: tuple[str, ...]) -> str | None:
    for name in names:
        if name in tags and any(v != "" for v in tags[name]):
            return name
    return None


def read(audio: Any) -> dict[str, str]:
    out = empty_fields()
    tags = audio.tags
    if tags is None:
        return out
    for field, names in KEYS.items():
        found = _present(tags, names)
        if found is not None:
            out[field] = join_values(tags[found], "\n" if field == "comments" else "; ")
    return out


def write(audio: Any, changes: dict[str, str]) -> None:
    if audio.tags is None:
        audio.add_tags()
    tags = audio.tags
    for field, value in changes.items():
        names = KEYS[field]
        if value == "":
            for name in names:
                if name in tags:
                    del tags[name]
            continue
        target = _present(tags, names) or names[0]
        tags[target] = [value]
