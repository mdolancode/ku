"""Scan reports embedded cover art and caches thumbnails (ID3, FLAC, M4A)."""

from __future__ import annotations

import unittest
from pathlib import Path

from PIL import Image

import artwork
from tests.artwork_base import BLUE, FORMATS, RED, ArtworkTestCase


class ScanArtworkTest(ArtworkTestCase):
    def test_scan_reports_and_caches_embedded_art_for_every_format(self) -> None:
        for ext in FORMATS:
            with self.subTest(ext=ext):
                path = self.fresh(ext)
                bare = self.record(path)
                self.assertEqual((bare["hasArtwork"], bare["artworkCachePath"]), (False, None))
                self.embed(path, RED)
                record = self.record(path)
                self.assertTrue(record["hasArtwork"])
                thumb = Path(record["artworkCachePath"])
                self.assertEqual(thumb.parent, self.ku_home / "artwork_cache")
                self.assertEqual(thumb.suffix, ".jpg")
                with Image.open(thumb) as image:
                    self.assertLessEqual(max(image.size), artwork.THUMB_PX)

    def test_png_cover_gets_a_jpeg_thumbnail(self) -> None:
        path = self.fresh(".flac")
        self.embed(path, BLUE)
        with Image.open(self.record(path)["artworkCachePath"]) as image:
            self.assertEqual(image.format, "JPEG")

    def test_identical_covers_share_one_cached_thumbnail(self) -> None:
        mp3, flac = self.fresh(".mp3"), self.fresh(".flac")
        self.embed(mp3, RED)
        self.embed(flac, RED)
        self.assertEqual(self.record(mp3)["artworkCachePath"], self.record(flac)["artworkCachePath"])

    def test_undecodable_cover_still_reports_has_artwork(self) -> None:
        path = self.fresh(".mp3")
        self.embed(path, b"\xff\xd8\xff" + b"garbage")
        record = self.record(path)
        self.assertTrue(record["hasArtwork"])
        self.assertIsNone(record["artworkCachePath"])


if __name__ == "__main__":
    unittest.main()
