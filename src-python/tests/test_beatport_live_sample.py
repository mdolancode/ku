"""Parser checks against a trimmed capture of a REAL Beatport search page (saved offline).

`data/beatport_live_sample.html` was captured from beatport.com for the query
"Maceo Plex Solar Detroit" and trimmed to three tracks. These tests pin the real
field names (key_name, per-role artists, release_image_uri) so a parser change
that only works on hand-built fixtures is caught.
"""

from __future__ import annotations

import unittest
from pathlib import Path

import beatport_parse as bp

HTML = (Path(__file__).resolve().parent / "data" / "beatport_live_sample.html").read_text(encoding="utf-8")
BY_ID = {c["beatportId"]: c for c in bp.parse_search_html(HTML)}
CDN = "https://geo-media.beatport.com/image_size/500x500/"


class LiveSampleTest(unittest.TestCase):
    def test_every_track_is_found(self) -> None:
        self.assertEqual(sorted(BY_ID), ["12161015", "14127087", "14987162"])

    def test_all_fields_for_a_real_track(self) -> None:
        self.assertEqual(BY_ID["12161015"], {
            "beatportId": "12161015", "title": "Solar Detroit", "mixName": "Original Mix",
            "artists": ["Maceo Plex"], "genre": "Tech House", "label": "Ellum", "bpm": "121",
            "key": "3A", "releaseYear": "2015", "score": 0,
            "artworkUrl": CDN + "d333ba69-fa60-43a1-8eca-8bc561e73d94.jpg",
        })

    def test_artists_listed_once_per_role_are_deduplicated(self) -> None:
        # Real data lists "Maceo Plex" twice (Artist + Remixer).
        self.assertEqual(BY_ID["14987162"]["artists"], ["Maceo Plex", "Chromatics"])

    def test_cover_is_the_square_release_cover_not_the_track_banner(self) -> None:
        for candidate in BY_ID.values():
            self.assertTrue(candidate["artworkUrl"].startswith(CDN), candidate["artworkUrl"])
            self.assertTrue(candidate["artworkUrl"].endswith(".jpg"))

    def test_real_key_names_convert_to_camelot(self) -> None:
        # D Major -> 10B, A Minor-equivalents etc. come from `key_name`, not a nested object.
        self.assertEqual(BY_ID["14987162"]["key"], "10B")
        self.assertEqual(BY_ID["14127087"]["key"], "5A")

    def test_exact_title_and_artist_ranks_first(self) -> None:
        track = {"title": "Solar Detroit", "artist": "Maceo Plex"}
        ranked = bp.rank_candidates(track, list(BY_ID.values()))
        self.assertEqual(ranked[0]["beatportId"], "12161015")
        self.assertEqual(ranked[0]["score"], 100)
        self.assertLess(ranked[-1]["score"], 70)


if __name__ == "__main__":
    unittest.main()
