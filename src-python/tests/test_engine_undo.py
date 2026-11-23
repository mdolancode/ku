"""Undo behavior: exact restore, history walking, partial failure, no-op cases."""

from __future__ import annotations

import json
import unittest

from tests.base import SAMPLE
from tests.test_engine_cli import EngineTestCase


class UndoTest(EngineTestCase):
    def test_nothing_to_undo(self) -> None:
        out = self.engine("undo")
        self.assertTrue(out["ok"])
        self.assertTrue(out["nothingToUndo"])
        self.assertEqual(out["restored"], 0)

    def test_undo_restores_originals_exactly(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        self.engine("write", {"updates": [self.update(path, genre="Afro House", label="", comments="[Peak]")]})
        out = self.engine("undo")
        self.assertEqual((out["restored"], out["failed"]), (1, 0))
        self.assertEqual(self.read(path), SAMPLE)
        self.assertEqual(out["results"][0]["record"]["label"], SAMPLE["label"])

    def test_undo_only_touches_fields_that_were_changed(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        self.engine("write", {"updates": [self.update(path, genre="Afro House")]})
        # The user fixes the title by hand in another app after Kū's write...
        self.write(path, {"title": "Edited elsewhere"})
        self.engine("undo")
        fields = self.read(path)
        self.assertEqual(fields["genre"], SAMPLE["genre"])  # ...undo reverts Kū's change only
        self.assertEqual(fields["title"], "Edited elsewhere")

    def test_undo_walks_back_through_history(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="One")]})
        self.engine("write", {"updates": [self.update(path, genre="Two")]})
        self.assertEqual(self.read(path)["genre"], "Two")
        self.engine("undo")
        self.assertEqual(self.read(path)["genre"], "One")
        self.engine("undo")
        self.assertEqual(self.read(path)["genre"], "")
        self.assertTrue(self.engine("undo")["nothingToUndo"])

    def test_undo_marks_log_and_is_not_repeatable(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="One")]})
        self.engine("undo")
        data = json.loads(self.logs()[0].read_text())
        self.assertIsNotNone(data["undoneAt"])
        self.assertIsNotNone(data["files"][0]["restoredAt"])
        self.write(path, {"genre": "Manual"})
        self.assertTrue(self.engine("undo")["nothingToUndo"])
        self.assertEqual(self.read(path)["genre"], "Manual")

    def test_multi_file_undo_restores_all(self) -> None:
        mp3 = self.fresh(".mp3")
        wav = self.fresh(".wav")
        self.engine("write", {"updates": [self.update(mp3, genre="A"), self.update(wav, genre="B")]})
        out = self.engine("undo")
        self.assertEqual(out["restored"], 2)
        self.assertEqual((self.read(mp3)["genre"], self.read(wav)["genre"]), ("", ""))

    def test_file_deleted_before_undo_is_reported_and_log_closes(self) -> None:
        keep = self.fresh(".mp3")
        gone = self.fresh(".wav")
        self.engine("write", {"updates": [self.update(keep, genre="A"), self.update(gone, genre="B")]})
        gone.unlink()
        out = self.engine("undo")
        self.assertEqual((out["restored"], out["failed"]), (1, 1))
        self.assertEqual(self.read(keep)["genre"], "")
        self.assertIsNotNone(json.loads(self.logs()[0].read_text())["undoneAt"])

    def test_failed_restore_keeps_log_pending_for_retry(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="A")]})
        backup = path.read_bytes()
        path.write_bytes(b"\x00" * 10)  # unreadable, as if a drive glitched
        out = self.engine("undo")
        self.assertEqual(out["failed"], 1)
        self.assertIsNone(json.loads(self.logs()[0].read_text())["undoneAt"])
        path.write_bytes(backup)  # drive is back
        retry = self.engine("undo")
        self.assertEqual(retry["restored"], 1)
        self.assertEqual(self.read(path)["genre"], "")

    def test_corrupt_log_files_are_ignored(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="A")]})
        (self.ku_home / "rollback_logs" / "99999999T999999_999999Z.json").write_text("{ broken")
        self.assertEqual(self.engine("undo")["restored"], 1)
        self.assertEqual(self.read(path)["genre"], "")

    def test_scan_reports_whether_undo_is_available(self) -> None:
        path = self.fresh(".mp3")
        folder = str(path.parent)
        self.assertFalse(self.engine("scan", {"folder": folder})["undo"]["available"])
        self.engine("write", {"updates": [self.update(path, genre="A")]})
        info = self.engine("scan", {"folder": folder})["undo"]
        self.assertTrue(info["available"])
        self.assertEqual(info["files"], 1)
        self.assertTrue(info["createdAt"])
        self.engine("undo")
        self.assertFalse(self.engine("scan", {"folder": folder})["undo"]["available"])

    def test_undo_reports_remaining_history(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="One")]})
        self.engine("write", {"updates": [self.update(path, genre="Two")]})
        self.assertEqual(self.engine("undo")["remaining"], 1)
        self.assertEqual(self.engine("undo")["remaining"], 0)

    def test_log_dir_is_private(self) -> None:
        path = self.fresh(".mp3")
        self.engine("write", {"updates": [self.update(path, genre="A")]})
        mode = (self.ku_home / "rollback_logs").stat().st_mode & 0o777
        self.assertEqual(mode, 0o700)


if __name__ == "__main__":
    unittest.main()
