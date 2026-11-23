"""Embedded cover art for Kū: read, embed, snapshot (for undo) and thumbnail-cache.

A "picture" is a plain dict ``{"data": bytes, "mime": str, "type": int, "desc": str}``
so every format (ID3 ``APIC``, FLAC ``Picture``, MP4 ``covr``) shares one shape.
Thumbnails live in ``<KU_HOME>/artwork_cache/<hash>.jpg``; the hash is of the
image bytes, so identical covers share one thumbnail and re-scans are cheap.
"""

from __future__ import annotations

import base64
import hashlib
import io
import os
import urllib.request
from pathlib import Path
from typing import Any

from mutagen.flac import Picture
from mutagen.id3 import APIC
from mutagen.mp4 import MP4Cover

import rollback

THUMB_PX = 112  # 2x of the 56px UI slot, so it stays crisp on retina
MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
FRONT_COVER = 3

Pic = dict[str, Any]


def cache_dir() -> Path:
    return rollback.ku_home() / "artwork_cache"


def sniff_mime(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    return None


def image_size(data: bytes) -> tuple[int, int]:
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as image:
            return image.size
    except Exception:
        return (0, 0)


def download_image(url: str, timeout: float = 15.0) -> Pic:
    """Fetch a JPEG/PNG as a front-cover picture. Only http(s) URLs are allowed."""
    if not url.lower().startswith(("http://", "https://")):
        raise ValueError("artworkUrl must be an http(s) URL")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 (scheme checked)
        data = response.read(MAX_DOWNLOAD_BYTES + 1)
    if len(data) > MAX_DOWNLOAD_BYTES:
        raise ValueError("artwork image is too large")
    mime = sniff_mime(data)
    if mime is None:
        raise ValueError("artwork download is not a JPEG or PNG image")
    return {"data": data, "mime": mime, "type": FRONT_COVER, "desc": ""}


def read_pictures(audio: Any, kind: str) -> list[Pic]:
    """Every embedded picture, in file order."""
    if kind == "vorbis":
        return [
            {"data": p.data, "mime": p.mime, "type": int(p.type), "desc": p.desc}
            for p in audio.pictures
        ]
    tags = audio.tags
    if tags is None:
        return []
    if kind == "id3":
        return [
            {"data": f.data, "mime": f.mime, "type": int(f.type), "desc": f.desc}
            for f in tags.getall("APIC")
        ]
    out: list[Pic] = []
    for cover in tags.get("covr", []):
        mime = "image/png" if cover.imageformat == MP4Cover.FORMAT_PNG else "image/jpeg"
        out.append({"data": bytes(cover), "mime": mime, "type": FRONT_COVER, "desc": ""})
    return out


def primary(pictures: list[Pic]) -> Pic | None:
    for picture in pictures:
        if picture["type"] == FRONT_COVER:
            return picture
    return pictures[0] if pictures else None


def set_pictures(audio: Any, kind: str, pictures: list[Pic], id3_encoding: int = 3) -> None:
    """Replace all embedded pictures (an empty list removes them). Caller saves."""
    if kind == "vorbis":
        audio.clear_pictures()
        for item in pictures:
            flac_picture = Picture()
            flac_picture.type, flac_picture.mime = item["type"], item["mime"]
            flac_picture.desc, flac_picture.data = item["desc"], item["data"]
            flac_picture.width, flac_picture.height = image_size(item["data"])
            audio.add_picture(flac_picture)
        return
    if audio.tags is None:
        if not pictures:
            return
        audio.add_tags()
    tags = audio.tags
    if kind == "id3":
        tags.delall("APIC")
        for item in pictures:
            tags.add(APIC(encoding=id3_encoding, mime=item["mime"], type=item["type"],
                          desc=item["desc"], data=item["data"]))
        return
    if not pictures:
        if "covr" in tags:
            del tags["covr"]
        return
    tags["covr"] = [
        MP4Cover(
            item["data"],
            imageformat=MP4Cover.FORMAT_PNG if item["mime"] == "image/png" else MP4Cover.FORMAT_JPEG,
        )
        for item in pictures
    ]


def pictures_to_json(pictures: list[Pic]) -> list[dict[str, Any]]:
    return [{**p, "data": base64.b64encode(p["data"]).decode("ascii")} for p in pictures]


def pictures_from_json(items: list[dict[str, Any]]) -> list[Pic]:
    return [{**p, "data": base64.b64decode(p["data"])} for p in items]


def thumbnail_path(data: bytes) -> Path:
    return cache_dir() / f"{hashlib.sha1(data).hexdigest()[:24]}.jpg"


def cache_thumbnail(data: bytes) -> str | None:
    """Write (once) a small JPEG thumbnail for ``data``; returns its path or None on failure."""
    target = thumbnail_path(data)
    if target.is_file():
        return str(target)
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as image:
            image = image.convert("RGB")
            image.thumbnail((THUMB_PX, THUMB_PX))
            cache_dir().mkdir(parents=True, exist_ok=True)
            temporary = target.with_name(target.name + f".{os.getpid()}.tmp")
            image.save(temporary, "JPEG", quality=85)
            os.replace(temporary, target)
        return str(target)
    except Exception:
        return None  # an undecodable cover must never break a scan


def describe(audio: Any, kind: str) -> dict[str, Any]:
    """The ``hasArtwork`` / ``artworkCachePath`` pair for a scan record."""
    picture = primary(read_pictures(audio, kind))
    if picture is None:
        return {"hasArtwork": False, "artworkCachePath": None}
    return {"hasArtwork": True, "artworkCachePath": cache_thumbnail(picture["data"])}

