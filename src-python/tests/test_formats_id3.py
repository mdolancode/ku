"""ID3 (MP3 / AIFF / WAV) and cross-format round-trip behavior."""

from __future__ import annotations

import unittest

from mutagen.id3 import COMM, ID3, TBPM, TCON, TIT2, TKEY, TPE1, TPUB

from tests.base import SAMPLE, AudioTestCase


class RoundTripTest(AudioTestCase):
    def roundtrip(self, ext: str) -> None:
        path = self.fresh(ext)
        self.write(path, dict(SAMPLE))
        self.assertEqual(self.read(path), SAMPLE)

    def test_mp3(self) -> None:
        self.roundtrip(".mp3")

    def test_aiff(self) -> None:
        self.roundtrip(".aiff")

    def test_wav(self) -> None:
        self.roundtrip(".wav")

    def test_flac(self) -> None:
        self.roundtrip(".flac")

    def test_m4a(self) -> None:
        self.roundtrip(".m4a")


class Id3MappingTest(AudioTestCase):
    def test_writes_native_frames(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        tags = ID3(str(path))
        self.assertEqual(tags["TPUB"].text, [SAMPLE["label"]])
        self.assertEqual(tags["TBPM"].text, ["122"])
        self.assertEqual(tags["TKEY"].text, ["8A"])
        self.assertEqual(tags.getall("COMM")[0].text, [SAMPLE["comments"]])

    def test_reads_all_frames(self) -> None:
        path = self.fresh(".mp3")
        tags = ID3()
        tags.add(TIT2(encoding=3, text=["T"]))
        tags.add(TPE1(encoding=3, text=["A"]))
        tags.add(TCON(encoding=3, text=["Deep House"]))
        tags.add(TPUB(encoding=3, text=["Label X"]))
        tags.add(TBPM(encoding=3, text=["124"]))
        tags.add(TKEY(encoding=3, text=["5A"]))
        tags.add(COMM(encoding=3, lang="eng", desc="", text=["note"]))
        tags.save(str(path))
        self.assertEqual(
            self.read(path),
            {"title": "T", "artist": "A", "genre": "Deep House", "label": "Label X",
             "bpm": "124", "key": "5A", "comments": "note"},
        )

    def test_hidden_itunes_comment_is_not_clobbered(self) -> None:
        path = self.fresh(".mp3")
        tags = ID3()
        tags.add(COMM(encoding=3, lang="eng", desc="iTunNORM", text=[" 00000000 00000000"]))
        tags.save(str(path))
        self.assertEqual(self.read(path)["comments"], "")
        self.write(path, {"comments": "[Peak]"})
        saved = ID3(str(path))
        self.assertEqual(sorted(f.desc for f in saved.getall("COMM")), ["", "iTunNORM"])
        self.assertEqual(saved["COMM::eng"].text, ["[Peak]"])

    def test_v23_files_stay_v23(self) -> None:
        path = self.fresh(".mp3")
        old = ID3()
        old.add(TIT2(encoding=1, text=["Old"]))
        old.save(str(path), v2_version=3)
        self.write(path, {"genre": "Techno"})
        self.assertEqual(ID3(str(path)).version[:2], (2, 3))

    def test_unrelated_frames_survive(self) -> None:
        path = self.fresh(".mp3")
        tags = ID3()
        tags.add(TIT2(encoding=3, text=["Keep me"]))
        tags.save(str(path))
        self.write(path, {"genre": "Techno"})
        self.assertEqual(ID3(str(path))["TIT2"].text, ["Keep me"])

    def test_empty_string_removes_the_tag(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, dict(SAMPLE))
        self.write(path, {"label": "", "comments": ""})
        fields = self.read(path)
        self.assertEqual((fields["label"], fields["comments"]), ("", ""))
        self.assertEqual(fields["genre"], SAMPLE["genre"])

    def test_unicode_survives(self) -> None:
        path = self.fresh(".mp3")
        self.write(path, {"title": "K\u016b \u2013 \u591c\u884c", "comments": "caf\u00e9 \U0001f3a7"})
        fields = self.read(path)
        self.assertEqual((fields["title"], fields["comments"]), ("K\u016b \u2013 \u591c\u884c", "caf\u00e9 \U0001f3a7"))


if __name__ == "__main__":
    unittest.main()
