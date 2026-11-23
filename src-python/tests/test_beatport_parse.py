"""Beatport parsing + ranking against saved fixtures (offline)."""

from __future__ import annotations

import unittest
from pathlib import Path

import beatport_parse as bp

DATA = Path(__file__).resolve().parent / "data"
SEARCH_HTML = (DATA / "beatport_search.html").read_text(encoding="utf-8")
CHALLENGE_HTML = (DATA / "beatport_challenge.html").read_text(encoding="utf-8")
TRACK = {"title": "Glasshouse Sunrise (Original Mix)", "artist": "Lumen Arc"}


class ParseTest(unittest.TestCase):
    def test_extracts_every_track_with_all_fields(self) -> None:
        found = bp.parse_search_html(SEARCH_HTML)
        self.assertEqual([c["beatportId"] for c in found],
                         ["16001001", "16001002", "16001003", "16009009"])
        original = found[1]
        self.assertEqual(
            {k: original[k] for k in ("title", "mixName", "artists", "genre", "label",
                                      "bpm", "key", "releaseYear")},
            {"title": "Glasshouse Sunrise", "mixName": "Original Mix", "artists": ["Lumen Arc"],
             "genre": "Organic House", "label": "Hollow Tide Records", "bpm": "122",
             "key": "8A", "releaseYear": "2024"},
        )

    def test_cover_urls_are_normalised_to_500x500(self) -> None:
        found = bp.parse_search_html(SEARCH_HTML)
        self.assertEqual(found[0]["artworkUrl"],
                         "https://geo-media.beatport.com/image_size/500x500/aa/bb/cover-one.jpg")
        self.assertIn("/image_size/500x500/cc/dd/cover-two.jpg", found[2]["artworkUrl"])

    def test_decimal_bpm_flat_key_and_multiple_artists(self) -> None:
        remix = bp.parse_search_html(SEARCH_HTML)[2]
        self.assertEqual((remix["bpm"], remix["key"]), ("124.5", "5B"))
        self.assertEqual(remix["artists"], ["Lumen Arc", "Northern Lanterns"])

    def test_missing_key_and_artwork_are_blank_not_errors(self) -> None:
        last = bp.parse_search_html(SEARCH_HTML)[3]
        self.assertEqual((last["key"], last["artworkUrl"]), ("", ""))

    def test_pages_without_data_yield_nothing(self) -> None:
        self.assertEqual(bp.parse_search_html(CHALLENGE_HTML), [])
        self.assertEqual(bp.parse_search_html('<script id="__NEXT_DATA__">{oops</script>'), [])

    def test_camelot_conversion(self) -> None:
        cases = {"A Minor": "8A", "C Major": "8B", "F# Minor": "11A", "Bb Major": "6B",
                 "D♭ Major": "3B", "nonsense": "", "": ""}
        for name, expected in cases.items():
            self.assertEqual(bp.camelot_key(name), expected, name)
        self.assertEqual(bp.camelot_key(None), "")


class RankTest(unittest.TestCase):
    def ranked(self, track: dict) -> list[dict]:
        return bp.rank_candidates(track, bp.parse_search_html(SEARCH_HTML))

    def test_exact_original_mix_ranks_first_with_a_high_score(self) -> None:
        best = self.ranked(TRACK)[0]
        self.assertEqual(best["beatportId"], "16001002")
        self.assertGreaterEqual(best["score"], 95)

    def test_requested_remix_beats_the_original(self) -> None:
        track = {"title": "Glasshouse Sunrise (Northern Lanterns Remix)", "artist": "Lumen Arc"}
        self.assertEqual(self.ranked(track)[0]["beatportId"], "16001003")

    def test_unrelated_track_scores_low_and_sorts_last(self) -> None:
        ranked = self.ranked(TRACK)
        self.assertEqual(ranked[-1]["beatportId"], "16009009")
        self.assertLess(ranked[-1]["score"], 60)

    def test_scores_stay_in_range_and_descend(self) -> None:
        scores = [c["score"] for c in self.ranked(TRACK)]
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertTrue(all(0 <= s <= 100 for s in scores))

    def test_missing_artist_is_neutral_not_fatal(self) -> None:
        ranked = self.ranked({"title": "Glasshouse Sunrise", "artist": ""})
        self.assertEqual(ranked[0]["title"], "Glasshouse Sunrise")

    def test_limit_is_respected(self) -> None:
        found = bp.parse_search_html(SEARCH_HTML)
        self.assertEqual(len(bp.rank_candidates(TRACK, found, limit=2)), 2)


if __name__ == "__main__":
    unittest.main()
