"""Write + Undo safety: snapshot-before-write, exact restore, history, failure handling."""

from __future__ import annotations

import json
import unittest

from tests.base import BLANK, SAMPLE
from tests.test_engine_cli import EngineTestCase


class WriteTest(EngineTestCase):
    def test_write_changes_file_and_returns_record(self) -> None:
        path = self.fresh(".mp3")
        out = self.engine("write", {"updates": [self.update(path, genre="Afro House", bpm="124")]})
        self.assertTrue(out["ok"])
        self.assertEqual((out["written"], out["failed"]), (1, 0))
        record = out["results"][0]["record"]
        self.assertEqual((record["genre"], record["bpm"]), ("Afro House", "124"))
        self.assertEqual(self.read(path)["genre"], "Afro House")

    def test_snapshot_is_on_disk_with_originals(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        out = self.engine("write", {"updates": [self.update(path, genre="Afro House")]})
        logs = self.logs()
        self.assertEqual(len(logs), 1)
        self.assertEqual(out["logFile"], str(logs[0]))
        data = json.loads(logs[0].read_text())
        entry = data["files"][0]
        self.assertEqual(entry["filePath"], str(path))
        self.assertEqual(entry["original"], SAMPLE)
        self.assertEqual(entry["changedFields"], ["genre"])
        self.assertEqual(entry["status"], "written")
        self.assertIsNone(data["undoneAt"])

    def test_log_is_written_before_files_change(self) -> None:
        # Make the second file unwritable; the log must already hold both originals.
        good = self.fresh(".mp3")
        bad = self.root / "audio" / "missing.mp3"
        out = self.engine("write", {"updates": [self.update(good, genre="X"), self.update(bad, genre="Y")]})
        self.assertEqual((out["written"], out["failed"]), (1, 1))
        self.assertEqual(len(self.logs()), 1)

    def test_unchanged_values_are_skipped_and_leave_no_log(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        before = path.stat().st_mtime_ns
        out = self.engine("write", {"updates": [self.update(path, genre=SAMPLE["genre"])]})
        self.assertEqual(out["written"], 0)
        self.assertTrue(out["results"][0]["skipped"])
        self.assertEqual(self.logs(), [])
        self.assertEqual(path.stat().st_mtime_ns, before)

    def test_invalid_input_is_rejected_per_file(self) -> None:
        path = self.fresh(".mp3")
        cases = [
            self.update(path, bpm="fast"),
            self.update(path, nope="x"),
            {"filePath": "relative/file.mp3", "changes": {"genre": "x"}},
            {"filePath": str(self.root / "a.txt"), "changes": {"genre": "x"}},
            {"filePath": str(path), "changes": {}},
        ]
        for case in cases:
            out = self.engine("write", {"updates": [case]})
            self.assertTrue(out["ok"])
            self.assertEqual(out["failed"], 1, case)
        self.assertEqual(self.read(path)["genre"], "")
        self.assertEqual(self.logs(), [])

    def test_duplicate_entries_for_one_file_are_merged(self) -> None:
        path = self.fresh(".mp3")
        out = self.engine("write", {"updates": [self.update(path, genre="A"), self.update(path, label="B")]})
        self.assertEqual(out["written"], 1)
        fields = self.read(path)
        self.assertEqual((fields["genre"], fields["label"]), ("A", "B"))
        self.assertEqual(len(json.loads(self.logs()[0].read_text())["files"]), 1)

    def test_every_format_writes_and_undoes(self) -> None:
        for ext in (".mp3", ".aiff", ".wav", ".flac", ".m4a"):
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                self.engine("write", {"updates": [self.update(path, **SAMPLE)]})
                self.assertEqual(self.read(path), SAMPLE)
                self.assertEqual(self.engine("undo")["restored"], 1)
                self.assertEqual(self.read(path), BLANK)


if __name__ == "__main__":
    unittest.main()
