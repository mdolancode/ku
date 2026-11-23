"""MP4 / M4A atoms.

title ©nam | artist ©ART | genre ©gen (legacy gnre read as fallback)
label ©pub, else iTunes freeform LABEL / PUBLISHER
bpm   iTunes freeform BPM (exact), else tmpo (whole numbers only)
key   iTunes freeform initialkey / KEY
comments ©cmt
"""

from __future__ import annotations

from typing import Any

from mutagen._constants import GENRES  # ID3v1 genre list; also used by MP4's legacy gnre atom
from mutagen.mp4 import AtomDataType, MP4FreeForm

from tag_common import empty_fields, to_str

ITUNES = "----:com.apple.iTunes:"

KEYS: dict[str, tuple[str, ...]] = {
    "title": ("\u00a9nam",),
    "artist": ("\u00a9ART",),
    "genre": ("\u00a9gen",),
    "label": ("\u00a9pub", ITUNES + "LABEL", ITUNES + "PUBLISHER"),
    "key": (ITUNES + "initialkey", ITUNES + "KEY"),
    "comments": ("\u00a9cmt",),
}
BPM_FREEFORM = ITUNES + "BPM"


def _values(tags: Any, key: str) -> list[str]:
    if key not in tags:
        return []
    return [to_str(v) for v in tags[key]]


def _present(tags: Any, names: tuple[str, ...]) -> str | None:
    for name in names:
        if any(v != "" for v in _values(tags, name)):
            return name
    return None


def _freeform(value: str) -> MP4FreeForm:
    return MP4FreeForm(value.encode("utf-8"), dataformat=AtomDataType.UTF8)


def read(audio: Any) -> dict[str, str]:
    out = empty_fields()
    tags = audio.tags
    if tags is None:
        return out
    for field, names in KEYS.items():
        found = _present(tags, names)
        if found is not None:
            out[field] = "; ".join(_values(tags, found))
    if not out["genre"] and "gnre" in tags and tags["gnre"]:
        index = int(tags["gnre"][0]) - 1
        if 0 <= index < len(GENRES):
            out["genre"] = GENRES[index]
    exact = _values(tags, BPM_FREEFORM)
    if exact and exact[0]:
        out["bpm"] = exact[0]
    elif "tmpo" in tags and tags["tmpo"]:
        out["bpm"] = str(tags["tmpo"][0])
    return out


def _write_bpm(tags: Any, value: str) -> None:
    if value == "":
        for key in ("tmpo", BPM_FREEFORM):
            if key in tags:
                del tags[key]
        return
    number = float(value)
    tags["tmpo"] = [int(round(number))]  # tmpo can only hold whole numbers
    if number != int(number) or BPM_FREEFORM in tags:
        tags[BPM_FREEFORM] = [_freeform(value)]  # keep the exact value alongside


def write(audio: Any, changes: dict[str, str]) -> None:
    if audio.tags is None:
        audio.add_tags()
    tags = audio.tags
    for field, value in changes.items():
        if field == "bpm":
            _write_bpm(tags, value)
            continue
        names = KEYS[field]
        if field == "genre" and "gnre" in tags:
            del tags["gnre"]  # a stale legacy genre would contradict the new one
        if value == "":
            for name in names:
                if name in tags:
                    del tags[name]
            continue
        target = _present(tags, names) or names[0]
        tags[target] = [_freeform(value)] if target.startswith("----:") else [value]
