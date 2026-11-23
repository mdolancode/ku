#!/usr/bin/env python3
"""Kū tag engine: a small JSON-in / JSON-out CLI around mutagen.

Usage:  tag_engine.py <scan|write|undo|match>   (JSON payload on stdin)

  scan   {"folder": "/path/to/music"}
  write  {"updates": [{"filePath": "/abs/file.mp3", "changes": {"genre": "..."},
                       "artworkUrl": "https://...", "overwriteArtwork": false}]}
  undo   {}
  match  {"tracks": [{"id": "...", "title": "...", "artist": "...", "query": "optional"}]}

stdout is always exactly one JSON object: ``{"ok": true, ...}`` or
``{"ok": false, "error": "..."}``. The process exits 0 for both; a non-zero
exit means the engine itself crashed.
"""

from __future__ import annotations

import json
import sys
from typing import Any

COMMANDS = ("scan", "write", "undo", "match")


def read_payload() -> dict[str, Any]:
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")
    return payload


def run(command: str, payload: dict[str, Any]) -> dict[str, Any]:
    if command == "scan":
        from library_scan import scan_folder

        folder = payload.get("folder")
        if not isinstance(folder, str) or not folder:
            raise ValueError("scan needs a 'folder' string")
        return scan_folder(folder)
    if command == "write":
        from write_ops import write_updates

        return write_updates(payload.get("updates"))
    if command == "match":
        from beatport_search import match_beatport

        return match_beatport(payload.get("tracks"))
    from undo_ops import undo_last_write

    return undo_last_write()


def main(argv: list[str]) -> int:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")

    if len(argv) != 2 or argv[1] not in COMMANDS:
        print(json.dumps({"ok": False, "error": f"usage: tag_engine.py <{'|'.join(COMMANDS)}>"}))
        return 0
    try:
        result = run(argv[1], read_payload())
        output: dict[str, Any] = {"ok": True, **result}
    except Exception as error:
        output = {"ok": False, "error": f"{type(error).__name__}: {error}"}
    sys.stdout.write(json.dumps(output, ensure_ascii=False))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
