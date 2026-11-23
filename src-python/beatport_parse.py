"""Pure parsing and ranking of Beatport search data (no network, easy to test).

Beatport's search page is a Next.js app: the track results ride along in a
``<script id="__NEXT_DATA__">`` JSON blob. Its exact nesting changes between
deploys, so instead of hard-coding a path we walk the JSON and pick out every
object that *looks like* a track (has a track id, a name and artists).
"""

from __future__ import annotations

import json
import re
from difflib import SequenceMatcher
from typing import Any

NEXT_DATA = re.compile(r'<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.DOTALL)
IMAGE_SIZE = re.compile(r"image_size/(?:\d+|\{w\})x(?:\d+|\{h\})/")
COVER_SIZE = "500x500"

CAMELOT = {
    ("C", "major"): "8B", ("A", "minor"): "8A", ("G", "major"): "9B", ("E", "minor"): "9A",
    ("D", "major"): "10B", ("B", "minor"): "10A", ("A", "major"): "11B", ("F#", "minor"): "11A",
    ("E", "major"): "12B", ("C#", "minor"): "12A", ("B", "major"): "1B", ("G#", "minor"): "1A",
    ("F#", "major"): "2B", ("D#", "minor"): "2A", ("C#", "major"): "3B", ("A#", "minor"): "3A",
    ("G#", "major"): "4B", ("F", "minor"): "4A", ("D#", "major"): "5B", ("C", "minor"): "5A",
    ("A#", "major"): "6B", ("G", "minor"): "6A", ("F", "major"): "7B", ("D", "minor"): "7A",
}
FLATS = {"DB": "C#", "EB": "D#", "GB": "F#", "AB": "G#", "BB": "A#"}


def extract_next_data(html: str) -> dict[str, Any] | None:
    match = NEXT_DATA.search(html)
    if match is None:
        return None
    try:
        data = json.loads(match.group(1))
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def camelot_key(name: Any) -> str:
    """'A Minor' / 'Eb Major' / 'F# min' -> Camelot ('8A'). Unknown input -> ''."""
    if not isinstance(name, str):
        return ""
    parts = name.replace("♯", "#").replace("♭", "b").split()
    if len(parts) < 2:
        return ""
    note = parts[0].upper()  # "Eb" -> "EB", "F#" -> "F#"
    note = FLATS.get(note, note)
    mode = "minor" if parts[1].lower().startswith("min") else "major"
    return CAMELOT.get((note, mode), "")


def cover_url(uri: Any) -> str:
    """Normalise any Beatport image URI to the 500x500 CDN variant."""
    if not isinstance(uri, str) or not uri.startswith("http"):
        return ""
    if IMAGE_SIZE.search(uri):
        return IMAGE_SIZE.sub(f"image_size/{COVER_SIZE}/", uri)
    return uri


def _name(value: Any, *keys: str) -> str:
    if isinstance(value, dict):
        for key in keys:
            if isinstance(value.get(key), str):
                return value[key].strip()
    return value.strip() if isinstance(value, str) else ""


def _names(items: Any, *keys: str) -> list[str]:
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        return []
    names = [n for n in (_name(item, *keys) for item in items) if n]
    # Beatport lists an artist once per role (Artist, Remixer...): keep first occurrence only.
    return list(dict.fromkeys(names))


def _looks_like_track(node: dict[str, Any]) -> bool:
    has_id = node.get("track_id") is not None or (node.get("id") is not None and "mix_name" in node)
    has_name = isinstance(node.get("track_name") or node.get("name"), str)
    return has_id and has_name and isinstance(node.get("artists"), list)


def find_track_nodes(data: Any) -> list[dict[str, Any]]:
    """Every track-shaped object in the JSON, de-duplicated by id, in page order."""
    found: dict[str, dict[str, Any]] = {}

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            if _looks_like_track(node):
                found.setdefault(str(node.get("track_id", node.get("id"))), node)
                return
            for child in node.values():
                walk(child)
        elif isinstance(node, list):
            for child in node:
                walk(child)

    walk(data)
    return list(found.values())


def _year(node: dict[str, Any]) -> str:
    release = node.get("release") if isinstance(node.get("release"), dict) else {}
    for value in (node.get("publish_date"), node.get("new_release_date"), release.get("release_date")):
        if isinstance(value, str) and re.match(r"^\d{4}", value):
            return value[:4]
    return ""


def _bpm(value: Any) -> str:
    if isinstance(value, (int, float)) and value > 0:
        return str(int(value)) if float(value).is_integer() else f"{value:g}"
    return ""


def to_candidate(node: dict[str, Any]) -> dict[str, Any]:
    release = node.get("release") if isinstance(node.get("release"), dict) else {}
    image = node.get("image") if isinstance(node.get("image"), dict) else {}
    # Real pages: `track_image_uri` is a wide 1500x250 banner (not cover art), while
    # `release.release_image_uri` is the square release cover. Prefer the cover.
    art = release.get("release_image_uri") or image.get("uri") or node.get("track_image_uri")
    genres = _names(node.get("genre"), "genre_name", "name")
    return {
        "beatportId": str(node.get("track_id", node.get("id"))),
        "title": _name(node.get("track_name") or node.get("name"), "name"),
        "mixName": _name(node.get("mix_name"), "name"),
        "artists": _names(node.get("artists"), "artist_name", "name"),
        "genre": genres[0] if genres else "",
        "label": _name(node.get("label"), "label_name", "name"),
        "bpm": _bpm(node.get("bpm")),
        "key": camelot_key(_name(node.get("key"), "name") or node.get("key_name")),
        "releaseYear": _year(node),
        "artworkUrl": cover_url(art),
        "score": 0,
    }


MIX_NOISE = re.compile(r"\b(original|extended|radio|club|edit|mix|version)\b", re.IGNORECASE)
BRACKETS = re.compile(r"[\(\[]([^\)\]]*)[\)\]]")


def _norm(text: str) -> str:
    text = text.lower().replace("&", " and ")
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", text).split())


def split_title(title: str) -> tuple[str, str]:
    """'Glasshouse Sunrise (Original Mix)' -> ('Glasshouse Sunrise', 'Original Mix')."""
    mixes = BRACKETS.findall(title)
    base = BRACKETS.sub(" ", title)
    return " ".join(base.split()), (mixes[-1].strip() if mixes else "")


def _ratio(a: str, b: str) -> float:
    return SequenceMatcher(None, _norm(a), _norm(b)).ratio() if a and b else 0.0


def _artist_ratio(wanted: str, candidate: list[str]) -> float:
    if not wanted or not candidate:
        return 0.5  # no information either way: neutral, never a penalty
    return max(_ratio(wanted, " ".join(candidate)), *(_ratio(wanted, name) for name in candidate))


def score_candidate(track: dict[str, Any], candidate: dict[str, Any]) -> int:
    """0-100 similarity: title 55%, artist 30%, mix name 15% (only when the file names a mix)."""
    base, mix = split_title(str(track.get("title") or ""))
    title = _ratio(base, candidate["title"])
    artist = _artist_ratio(str(track.get("artist") or ""), candidate["artists"])
    wanted_mix = _norm(MIX_NOISE.sub("", mix)) or ("original" if _norm(mix) else "")
    got_mix = _norm(candidate["mixName"])
    if not mix:
        mix_score = 1.0 if "original" in got_mix or not got_mix else 0.6
    elif _norm(mix) == got_mix:
        mix_score = 1.0
    else:
        mix_score = max(_ratio(mix, candidate["mixName"]), 0.3 if wanted_mix else 0.0)
    return round(100 * (0.55 * title + 0.30 * artist + 0.15 * mix_score))


def rank_candidates(track: dict[str, Any], candidates: list[dict[str, Any]], limit: int = 5) -> list[dict[str, Any]]:
    """Best first. Ties keep Beatport's own order (sort is stable)."""
    scored = [{**c, "score": score_candidate(track, c)} for c in candidates]
    scored.sort(key=lambda c: -c["score"])
    return scored[:limit]


def parse_search_html(html: str) -> list[dict[str, Any]]:
    """All track candidates on a Beatport search page (empty if the page has no data)."""
    data = extract_next_data(html)
    return [to_candidate(node) for node in find_track_nodes(data)] if data else []
