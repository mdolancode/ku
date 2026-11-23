"""Shared scaffolding for offline match_beatport tests: isolated KU_HOME, mocked HTTP."""

from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import beatport_search as bs

DATA = Path(__file__).resolve().parent / "data"
SEARCH_HTML = (DATA / "beatport_search.html").read_text(encoding="utf-8")
CHALLENGE_HTML = (DATA / "beatport_challenge.html").read_text(encoding="utf-8")
RELAY_JSON = json.loads((DATA / "beatport_relay.json").read_text(encoding="utf-8"))
TRACK = {"id": "/m/a.mp3", "title": "Glasshouse Sunrise (Original Mix)", "artist": "Lumen Arc"}
ENDPOINT = "https://relay.example.test/match"


class SearchTestCase(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        patcher = mock.patch.dict(os.environ, {"KU_HOME": tmp.name, "KU_BEATPORT_DELAY": "0"})
        patcher.start()
        self.addCleanup(patcher.stop)
        os.environ.pop(bs.ENDPOINT_ENV, None)
        bs._memory.clear()
        self.addCleanup(bs._memory.clear)
        self.get = self.patch("http_get", return_value=SEARCH_HTML)
        self.post = self.patch("http_post_json", return_value=RELAY_JSON)

    def patch(self, name: str, **kwargs: object) -> mock.MagicMock:
        patcher = mock.patch.object(bs, name, **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def use_relay(self) -> None:
        os.environ[bs.ENDPOINT_ENV] = ENDPOINT

    def match(self, track: dict | None = None) -> dict:
        return bs.match_beatport([track or TRACK])["results"][0]
