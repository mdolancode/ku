"""ID3 tags (MP3, AIFF, WAV).

title TIT2 | artist TPE1 | genre TCON | label TPUB | bpm TBPM | key TKEY | comments COMM
"""

from __future__ import annotations

from typing import Any

from mutagen.id3 import COMM, TBPM, TCON, TIT2, TKEY, TPE1, TPUB

from tag_common import empty_fields, join_values

FRAMES: dict[str, Any] = {
    "title": TIT2,
    "artist": TPE1,
    "genre": TCON,
    "label": TPUB,
    "bpm": TBPM,
    "key": TKEY,
}


def primary_comm(tags: Any) -> Any:
    """The COMM frame Kū treats as "the" comment (empty description preferred).

    iTunes-style hidden frames (iTunNORM, iTunSMPB, ...) are never touched.
    """
    if tags is None:
        return None
    frames = tags.getall("COMM")
    for frame in frames:
        if frame.desc == "":
            return frame
    for frame in frames:
        if not frame.desc.lower().startswith("itun"):
            return frame
    return None


def read(audio: Any) -> dict[str, str]:
    out = empty_fields()
    tags = audio.tags
    if tags is None:
        return out
    for field in ("title", "artist", "label", "bpm", "key"):
        frames = tags.getall(FRAMES[field].__name__)
        if frames:
            out[field] = join_values(frames[0].text)
    genre = tags.getall("TCON")
    if genre:
        out["genre"] = join_values(genre[0].genres)
    comm = primary_comm(tags)
    if comm is not None:
        out["comments"] = join_values(comm.text, "\n")
    return out


def write(audio: Any, changes: dict[str, str]) -> int:
    """Apply changes to an ID3 file object; returns the ID3v2 version to save with."""
    if audio.tags is None:
        audio.add_tags()
    tags = audio.tags
    v2_version = 3 if tuple(tags.version[:2]) == (2, 3) else 4
    encoding = 1 if v2_version == 3 else 3  # UTF-16 for v2.3, UTF-8 for v2.4

    for field, value in changes.items():
        if field == "comments":
            frame = primary_comm(tags)
            if value == "":
                if frame is not None:
                    tags.delall(frame.HashKey)
            elif frame is not None:
                frame.encoding = encoding
                frame.text = [value]
            else:
                tags.add(COMM(encoding=encoding, lang="eng", desc="", text=[value]))
            continue
        frame_cls = FRAMES[field]
        frame_id = frame_cls.__name__
        if value == "":
            tags.delall(frame_id)
        else:
            tags.setall(frame_id, [frame_cls(encoding=encoding, text=[value])])
    return v2_version
