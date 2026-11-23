"""Blank-First cover embedding and lossless Undo across MP3, AIFF, FLAC, WAV and M4A."""

from __future__ import annotations

import json
import unittest

import artwork
from tests.artwork_base import BLUE, FORMATS, RED, ArtworkTestCase
from tests.base import SAMPLE


def datas(pictures: list[dict]) -> list[bytes]:
    return [p["data"] for p in pictures]


class WriteArtworkTest(ArtworkTestCase):
    def test_embeds_front_cover_on_every_format(self) -> None:
        url = self.serve(RED)
        for ext in FORMATS:
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                out = self.write_art(path, url)
                self.assertEqual((out["written"], out["failed"]), (1, 0), out)
                self.assertTrue(out["results"][0]["record"]["hasArtwork"])
                pictures = self.pictures(path)
                self.assertEqual(datas(pictures), [RED])
                self.assertEqual(pictures[0]["type"], 3)

    def test_artwork_and_tags_are_written_together(self) -> None:
        path = self.fresh(".mp3")
        update = {**self.update(path, genre="Afro House"), "artworkUrl": self.serve(RED)}
        out = self.engine("write", {"updates": [update]})
        self.assertEqual(out["written"], 1)
        self.assertEqual(self.read(path)["genre"], "Afro House")
        self.assertEqual(len(self.pictures(path)), 1)

    def test_existing_cover_is_kept_unless_overwrite_is_allowed(self) -> None:
        for ext in FORMATS:
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                self.embed(path, RED)
                out = self.write_art(path, self.serve(BLUE))
                self.assertTrue(out["results"][0].get("skipped"), out)
                self.assertEqual(datas(self.pictures(path)), [RED])
                out = self.write_art(path, self.serve(BLUE), overwriteArtwork=True)
                self.assertEqual(out["written"], 1)
                pictures = self.pictures(path)
                self.assertEqual(datas(pictures), [BLUE])
                self.assertEqual(pictures[0]["mime"], "image/png")

    def test_bad_downloads_fail_that_file_only(self) -> None:
        good, bad = self.fresh(".mp3"), self.fresh(".flac")
        updates = [
            {"filePath": str(good), "artworkUrl": self.serve(RED)},
            {"filePath": str(bad), "artworkUrl": self.serve(b"<html>not an image</html>")},
            {"filePath": str(self.root / "x.mp3"), "artworkUrl": "file:///etc/passwd"},
        ]
        out = self.engine("write", {"updates": updates})
        self.assertEqual((out["written"], out["failed"]), (1, 2))
        self.assertEqual(self.pictures(bad), [])


class UndoArtworkTest(ArtworkTestCase):
    def test_undo_removes_newly_added_art_on_every_format(self) -> None:
        for ext in FORMATS:
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                update = {**self.update(path, genre="Afro House"), "artworkUrl": self.serve(RED)}
                self.engine("write", {"updates": [update]})
                out = self.engine("undo")
                self.assertEqual((out["restored"], out["failed"]), (1, 0), out)
                self.assertFalse(out["results"][0]["record"]["hasArtwork"])
                self.assertEqual(self.pictures(path), [])
                self.assertEqual(self.read(path)["genre"], "")

    def test_undo_restores_replaced_art_byte_for_byte_on_every_format(self) -> None:
        for ext in FORMATS:
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                self.embed(path, RED)
                before = self.pictures(path)
                self.write_art(path, self.serve(BLUE), overwriteArtwork=True)
                self.assertEqual(datas(self.pictures(path)), [BLUE])
                self.engine("undo")
                after = self.pictures(path)
                self.assertEqual(datas(after), datas(before))
                self.assertEqual([p["mime"] for p in after], [p["mime"] for p in before])

    def test_tag_only_write_never_touches_art_on_undo(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        self.embed(path, RED)
        self.engine("write", {"updates": [self.update(path, genre="Afro House")]})
        self.embed(path, BLUE)  # changed elsewhere after Kū's write
        self.engine("undo")
        self.assertEqual(datas(self.pictures(path)), [BLUE])

    def test_rollback_log_snapshots_original_art(self) -> None:
        path = self.fresh(".mp3")
        self.embed(path, RED)
        self.write_art(path, self.serve(BLUE), overwriteArtwork=True)
        entry = json.loads(self.logs()[0].read_text())["files"][0]
        self.assertTrue(entry["artworkChanged"])
        self.assertEqual(datas(artwork.pictures_from_json(entry["originalPictures"])), [RED])


if __name__ == "__main__":
    unittest.main()
