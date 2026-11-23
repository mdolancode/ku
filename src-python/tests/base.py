"""Shared test scaffolding: fresh per-test audio files in a temp folder."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import tag_formats
from tests.fixtures import build_all

SAMPLE = {
    "title": "Glasshouse Sunrise (Original Mix)",
    "artist": "Lumen Arc",
    "genre": "Organic House",
    "label": "Hollow Tide Records",
    "bpm": "122",
    "key": "8A",
    "comments": "Great opener [Warmup] [Hypnotic]",
}

BLANK = {field: "" for field in SAMPLE}


class AudioTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name)

    def fresh(self, ext: str) -> Path:
        """A clean, untagged file of the given extension (skips if no encoder)."""
        made = build_all(self.root / "audio")
        if ext not in made:
            self.skipTest(f"no encoder available for {ext}")
        return made[ext]

    def read(self, path: Path) -> dict[str, str]:
        audio, kind = tag_formats.open_audio(path)
        return tag_formats.read_fields(audio, kind)

    def write(self, path: Path, changes: dict[str, str]) -> None:
        audio, kind = tag_formats.open_audio(path)
        tag_formats.apply_and_save(audio, kind, changes)
