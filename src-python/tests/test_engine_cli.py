"""End-to-end tests that drive tag_engine.py exactly like the Rust bridge does."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from tests.base import SAMPLE, AudioTestCase

ENGINE = Path(__file__).resolve().parent.parent / "tag_engine.py"


class EngineTestCase(AudioTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.ku_home = self.root / "ku_home"  # never touch the real ~/.ku in tests

    def engine(self, command: str, payload: dict | None = None) -> dict:
        env = {**os.environ, "KU_HOME": str(self.ku_home)}
        proc = subprocess.run(
            [sys.executable, str(ENGINE), command],
            input=json.dumps(payload or {}),
            capture_output=True,
            text=True,
            env=env,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        lines = proc.stdout.strip().splitlines()
        self.assertEqual(len(lines), 1, f"stdout must be one JSON line, got: {proc.stdout!r}")
        return json.loads(lines[0])

    def logs(self) -> list[Path]:
        directory = self.ku_home / "rollback_logs"
        return sorted(directory.glob("*.json")) if directory.is_dir() else []

    def update(self, path: Path, **changes: str) -> dict:
        return {"filePath": str(path), "changes": changes}


class ScanTest(EngineTestCase):
    def test_scan_returns_records_for_every_format(self) -> None:
        folder = self.root / "audio"
        made = {}
        for ext in (".mp3", ".wav", ".aiff", ".flac", ".m4a"):
            made[ext] = self.fresh(ext)
        self.write(made[".mp3"], dict(SAMPLE))
        out = self.engine("scan", {"folder": str(folder)})
        self.assertTrue(out["ok"])
        self.assertEqual(out["errors"], [])
        self.assertGreaterEqual(len(out["tracks"]), 3)
        mp3 = next(t for t in out["tracks"] if t["fileName"] == "tone.mp3")
        for key in ("id", "filePath", "fileName", "title", "artist", "genre", "label",
                    "bpm", "key", "comments", "durationSec", "modifiedAt"):
            self.assertIn(key, mp3)
        self.assertEqual(mp3["id"], mp3["filePath"])
        self.assertEqual(mp3["label"], SAMPLE["label"])
        self.assertGreater(mp3["durationSec"], 1)
        self.assertGreater(mp3["modifiedAt"], 0)

    def test_scan_is_recursive_and_skips_junk(self) -> None:
        folder = self.root / "audio"
        mp3 = self.fresh(".mp3")
        nested = folder / "sets" / "deep"
        nested.mkdir(parents=True)
        (nested / "inner.mp3").write_bytes(mp3.read_bytes())
        (folder / "._tone.mp3").write_bytes(b"appledouble")
        (folder / "notes.txt").write_text("hi")
        (folder / ".hidden").mkdir()
        (folder / ".hidden" / "ghost.mp3").write_bytes(mp3.read_bytes())
        names = {t["fileName"] for t in self.engine("scan", {"folder": str(folder)})["tracks"]}
        self.assertIn("inner.mp3", names)
        self.assertNotIn("._tone.mp3", names)
        self.assertNotIn("ghost.mp3", names)
        self.assertNotIn("notes.txt", names)

    def test_corrupt_file_is_reported_not_fatal(self) -> None:
        folder = self.root / "audio"
        self.fresh(".mp3")
        (folder / "broken.flac").write_bytes(b"not really flac")
        out = self.engine("scan", {"folder": str(folder)})
        self.assertTrue(out["ok"])
        self.assertTrue(any(t["fileName"] == "tone.mp3" for t in out["tracks"]))
        self.assertEqual([e["filePath"] for e in out["errors"]], [str(folder / "broken.flac")])

    def test_bad_folder_is_an_error(self) -> None:
        out = self.engine("scan", {"folder": str(self.root / "missing")})
        self.assertFalse(out["ok"])
        self.assertIn("Not a folder", out["error"])

    def test_bad_usage_and_payload(self) -> None:
        self.assertFalse(self.engine("scan", {})["ok"])
        env = {**os.environ, "KU_HOME": str(self.ku_home)}
        proc = subprocess.run([sys.executable, str(ENGINE), "bogus"], capture_output=True, text=True, env=env)
        self.assertFalse(json.loads(proc.stdout)["ok"])
        proc = subprocess.run([sys.executable, str(ENGINE), "scan"], input="not json",
                              capture_output=True, text=True, env=env)
        self.assertFalse(json.loads(proc.stdout)["ok"])
