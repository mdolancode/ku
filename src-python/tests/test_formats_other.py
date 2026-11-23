"""Vorbis (FLAC) and MP4 (M4A) mapping, including alternate/legacy keys."""

from __future__ import annotations

import unittest

from mutagen.flac import FLAC
from mutagen.mp4 import MP4, MP4FreeForm

import fmt_mp4
from tests.base import AudioTestCase


class VorbisMappingTest(AudioTestCase):
    def test_alternate_keys_are_read_and_kept(self) -> None:
        path = self.fresh(".flac")
        flac = FLAC(str(path))
        if flac.tags is None:
            flac.add_tags()
        flac["ORGANIZATION"] = ["Old Label"]
        flac["TEMPO"] = ["120"]
        flac["KEY"] = ["1A"]
        flac["DESCRIPTION"] = ["old note"]
        flac.save()
        fields = self.read(path)
        self.assertEqual(
            (fields["label"], fields["bpm"], fields["key"], fields["comments"]),
            ("Old Label", "120", "1A", "old note"),
        )
        self.write(path, {"label": "New Label", "bpm": "126"})
        saved = FLAC(str(path))
        self.assertEqual(saved["ORGANIZATION"], ["New Label"])
        self.assertEqual(saved["TEMPO"], ["126"])
        self.assertNotIn("LABEL", saved)

    def test_canonical_keys_used_for_new_tags(self) -> None:
        path = self.fresh(".flac")
        self.write(path, {"label": "L", "bpm": "124", "key": "8A", "comments": "c"})
        saved = FLAC(str(path))
        for key in ("LABEL", "BPM", "INITIALKEY", "COMMENT"):
            self.assertIn(key, saved)


class Mp4MappingTest(AudioTestCase):
    def test_reads_legacy_atoms(self) -> None:
        path = self.fresh(".m4a")
        mp4 = MP4(str(path))
        mp4["\u00a9pub"] = ["Pub Label"]
        mp4["tmpo"] = [126]
        mp4["\u00a9cmt"] = ["legacy note"]
        mp4["----:com.apple.iTunes:initialkey"] = [MP4FreeForm(b"9A")]
        mp4.save()
        fields = self.read(path)
        self.assertEqual(
            (fields["label"], fields["bpm"], fields["key"], fields["comments"]),
            ("Pub Label", "126", "9A", "legacy note"),
        )

    def test_decimal_bpm_keeps_exact_value(self) -> None:
        path = self.fresh(".m4a")
        self.write(path, {"bpm": "127.5"})
        self.assertEqual(MP4(str(path))["tmpo"], [128])
        self.assertEqual(self.read(path)["bpm"], "127.5")

    def test_whole_bpm_only_writes_tmpo(self) -> None:
        path = self.fresh(".m4a")
        self.write(path, {"bpm": "124"})
        saved = MP4(str(path))
        self.assertEqual(saved["tmpo"], [124])
        self.assertNotIn("----:com.apple.iTunes:BPM", saved)

    def test_clearing_bpm_removes_both_atoms(self) -> None:
        path = self.fresh(".m4a")
        self.write(path, {"bpm": "127.5"})
        self.write(path, {"bpm": ""})
        self.assertEqual(self.read(path)["bpm"], "")

    def test_legacy_gnre_is_read_and_replaced(self) -> None:
        # mutagen can read but not write the legacy `gnre` atom, so a real file
        # can't be built with one; exercise the codec with a stand-in tag dict.
        class FakeAudio:
            def __init__(self) -> None:
                self.tags: dict[str, list[object]] = {"gnre": [18]}  # 1-based ID3v1 index: Rock

        audio = FakeAudio()
        self.assertEqual(fmt_mp4.read(audio)["genre"], "Rock")
        fmt_mp4.write(audio, {"genre": "House"})
        self.assertNotIn("gnre", audio.tags)
        self.assertEqual(fmt_mp4.read(audio)["genre"], "House")


if __name__ == "__main__":
    unittest.main()
