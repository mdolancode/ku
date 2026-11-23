"""Beatport lookup for Kū: ``match_beatport(tracks)``.

Providers, tried in order for every track:
1. A hosted relay, only when ``KU_BEATPORT_ENDPOINT`` is set. It receives
   ``POST {"query", "artist", "title"}`` and answers ``{"candidates": [...]}``.
   Any error, timeout or empty answer falls through to the next provider.
2. Beatport's public search page (zero config), parsed from ``__NEXT_DATA__``.
   Cloudflare fingerprints TLS, so the page is fetched with ``curl_cffi``
   browser impersonation, falling back to plain ``urllib`` if it isn't installed.

Results are cached in memory and in ``<KU_HOME>/beatport_cache`` so repeat
lookups are instant and Beatport is not hit twice for the same query. Requests
to Beatport are paced (``KU_BEATPORT_DELAY`` seconds, default 1.0).
"""

from __future__ import annotations

import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

import beatport_parse
import rollback
from artwork import USER_AGENT

SEARCH_URL = "https://www.beatport.com/search?q="
ENDPOINT_ENV = "KU_BEATPORT_ENDPOINT"
RELAY_TIMEOUT = 8.0
SEARCH_TIMEOUT = 12.0
# curl_cffi browser fingerprints, best first (see _curl_get).
IMPERSONATE_TARGETS = ("safari", "firefox", "chrome")
_working_target: str | None = None
CACHE_TTL_SECONDS = 7 * 24 * 3600
MAX_TRACKS = 200

_memory: dict[str, list[dict[str, Any]]] = {}
_last_request = 0.0


class ProviderError(Exception):
    """A provider could not answer (blocked, offline, malformed...)."""


def build_query(track: dict[str, Any]) -> str:
    base, _mix = beatport_parse.split_title(str(track.get("title") or ""))
    return " ".join(f"{track.get('artist') or ''} {base}".split())


def _delay() -> float:
    try:
        return max(0.0, float(os.environ.get("KU_BEATPORT_DELAY", "1.0")))
    except ValueError:
        return 1.0


def _pace() -> None:
    global _last_request
    wait = _last_request + _delay() - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _last_request = time.monotonic()


def _curl_get(curl_requests: Any, url: str, timeout: float) -> str:
    """Fetch with a real browser TLS/HTTP2 fingerprint (Cloudflare blocks plain urllib/curl).

    Targets are tried in order; the one that last worked goes first next time. As
    of writing Beatport challenges the ``chrome``/``edge`` fingerprints but lets
    ``safari`` and ``firefox`` through, so Chrome is kept only as a last resort.
    """
    global _working_target
    order = ([_working_target] if _working_target else []) + [
        t for t in IMPERSONATE_TARGETS if t != _working_target
    ]
    refused = 0
    for target in order:
        try:
            response = curl_requests.get(url, impersonate=target, timeout=timeout)
        except Exception as error:  # curl_cffi raises its own error types (timeout, DNS, TLS...)
            raise ProviderError(f"Beatport is unreachable: {error}") from error
        if response.status_code == 200:
            _working_target = target
            return response.text
        if response.status_code not in (403, 429, 503):
            raise ProviderError(f"Beatport search failed (HTTP {response.status_code})")
        refused = response.status_code
    raise ProviderError(f"Beatport refused the search (HTTP {refused})")


def http_get(url: str, timeout: float = SEARCH_TIMEOUT) -> str:
    try:
        from curl_cffi import requests as curl_requests
    except ImportError:  # optional dependency missing: degrade to plain urllib
        return _urllib_get(url, timeout)
    return _curl_get(curl_requests, url, timeout)


def _urllib_get(url: str, timeout: float) -> str:
    request = urllib.request.Request(url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
    })
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 (fixed https URL)
            return response.read(4_000_000).decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        if error.code in (403, 429, 503):
            raise ProviderError(f"Beatport refused the search (HTTP {error.code})") from error
        raise ProviderError(f"Beatport search failed (HTTP {error.code})") from error
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        raise ProviderError(f"Beatport is unreachable: {error}") from error


def http_post_json(url: str, body: dict[str, Any], timeout: float) -> Any:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": USER_AGENT},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 (user-configured)
            return json.loads(response.read(4_000_000).decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        raise ProviderError(f"Beatport relay failed: {error}") from error


def normalize_candidate(raw: Any) -> dict[str, Any] | None:
    """Coerce one relay candidate into the shared shape; drop anything unusable."""
    if not isinstance(raw, dict) or not raw.get("beatportId") or not isinstance(raw.get("title"), str):
        return None
    artists = raw.get("artists")
    text_keys = ("mixName", "genre", "label", "bpm", "key", "releaseYear")
    out: dict[str, Any] = {k: str(raw.get(k) or "") for k in text_keys}
    return {
        **out,
        "beatportId": str(raw["beatportId"]),
        "title": raw["title"],
        "artists": [str(a) for a in artists] if isinstance(artists, list) else [],
        "artworkUrl": beatport_parse.cover_url(raw.get("artworkUrl")),
        "score": 0,
    }


def _from_relay(endpoint: str, track: dict[str, Any], query: str) -> list[dict[str, Any]]:
    answer = http_post_json(endpoint, {
        "query": query,
        "artist": str(track.get("artist") or ""),
        "title": str(track.get("title") or ""),
    }, RELAY_TIMEOUT)
    items = answer.get("candidates") if isinstance(answer, dict) else None
    if not isinstance(items, list):
        raise ProviderError("Beatport relay returned an unexpected answer")
    found = [c for c in (normalize_candidate(item) for item in items) if c]
    if not found:
        raise ProviderError("Beatport relay had no matches")
    return found


def _from_public_search(query: str) -> list[dict[str, Any]]:
    _pace()
    html = http_get(SEARCH_URL + urllib.parse.quote(query), SEARCH_TIMEOUT)
    if "__NEXT_DATA__" not in html:
        raise ProviderError("Beatport returned no search data (blocked or page changed)")
    return beatport_parse.parse_search_html(html)


def cache_file(key: str) -> Path:
    digest = hashlib.sha1(key.encode("utf-8")).hexdigest()[:24]
    return rollback.ku_home() / "beatport_cache" / f"{digest}.json"


def _cache_get(key: str) -> list[dict[str, Any]] | None:
    if key in _memory:
        return _memory[key]
    path = cache_file(key)
    try:
        if time.time() - path.stat().st_mtime > CACHE_TTL_SECONDS:
            return None
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, list):
        return None
    _memory[key] = data
    return data


def _cache_put(key: str, candidates: list[dict[str, Any]]) -> None:
    _memory[key] = candidates
    try:
        path = cache_file(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(candidates, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass  # caching is best-effort


def search_candidates(track: dict[str, Any], query: str) -> tuple[list[dict[str, Any]], str, str | None]:
    """Returns (candidates, provider, warning). Raises ProviderError if every provider failed."""
    endpoint = os.environ.get(ENDPOINT_ENV, "").strip()
    warning: str | None = None
    if endpoint:
        cached = _cache_get(f"relay|{endpoint}|{query}")
        if cached:
            return cached, "relay", None
        try:
            found = _from_relay(endpoint, track, query)
            _cache_put(f"relay|{endpoint}|{query}", found)
            return found, "relay", None
        except ProviderError as error:
            warning = f"{error}; used Beatport public search instead"
    cached = _cache_get(f"public|{query}")
    if cached is not None:
        return cached, "public", warning
    found = _from_public_search(query)
    _cache_put(f"public|{query}", found)
    return found, "public", warning


def match_one(track: dict[str, Any]) -> dict[str, Any]:
    track_id = str(track.get("id") or track.get("filePath") or "")
    query = str(track.get("query") or "").strip() or build_query(track)
    if not query:
        return {"id": track_id, "query": "", "candidates": [], "error": "Nothing to search for"}
    try:
        found, provider, warning = search_candidates(track, query)
    except ProviderError as error:
        return {"id": track_id, "query": query, "candidates": [], "error": str(error)}
    ranked = beatport_parse.rank_candidates(track, found)
    result: dict[str, Any] = {"id": track_id, "query": query, "provider": provider, "candidates": ranked}
    if warning:
        result["warning"] = warning
    return result


def match_beatport(tracks: Any) -> dict[str, Any]:
    """Look up each ``{"id", "title", "artist", "query"?}``; one result per track, in order."""
    if not isinstance(tracks, list):
        raise ValueError("tracks must be a list")
    if len(tracks) > MAX_TRACKS:
        raise ValueError(f"Too many tracks in one lookup (max {MAX_TRACKS})")
    results = [match_one(t) if isinstance(t, dict) else {"id": "", "query": "", "candidates": [],
                                                         "error": "invalid track"} for t in tracks]
    return {"results": results}
