"""Zero-config public Beatport search: URL, caching, pacing, failure reporting (offline)."""

from __future__ import annotations

import os
import unittest
from unittest import mock

import beatport_search as bs
from tests.beatport_base import CHALLENGE_HTML, TRACK, SearchTestCase


class PublicSearchTest(SearchTestCase):
    def test_zero_config_uses_public_search_with_the_query_in_the_url(self) -> None:
        result = self.match()
        self.assertEqual(result["provider"], "public")
        self.assertEqual(result["candidates"][0]["beatportId"], "16001002")
        url = self.get.call_args.args[0]
        self.assertTrue(url.startswith("https://www.beatport.com/search?q="))
        self.assertIn("Lumen%20Arc%20Glasshouse%20Sunrise", url)
        self.post.assert_not_called()

    def test_query_override_is_used_verbatim(self) -> None:
        self.match({**TRACK, "query": "lumen arc glasshouse"})
        self.assertTrue(self.get.call_args.args[0].endswith("lumen%20arc%20glasshouse"))

    def test_second_lookup_is_served_from_memory(self) -> None:
        self.match()
        self.match()
        self.assertEqual(self.get.call_count, 1)

    def test_second_process_is_served_from_disk_cache(self) -> None:
        self.match()
        bs._memory.clear()  # as if Kū restarted
        self.assertEqual(self.match()["candidates"][0]["beatportId"], "16001002")
        self.assertEqual(self.get.call_count, 1)

    def test_challenge_page_is_reported_as_an_error_not_a_crash(self) -> None:
        self.get.return_value = CHALLENGE_HTML
        result = self.match()
        self.assertEqual(result["candidates"], [])
        self.assertIn("blocked", result["error"])

    def test_http_refusal_is_reported(self) -> None:
        self.get.side_effect = bs.ProviderError("Beatport refused the search (HTTP 403)")
        self.assertIn("403", self.match()["error"])

    def test_failed_lookups_are_not_cached(self) -> None:
        self.get.side_effect = bs.ProviderError("down")
        self.match()
        self.get.side_effect = None
        self.assertEqual(len(self.match()["candidates"]), 4)

    def test_pacing_waits_between_requests(self) -> None:
        os.environ["KU_BEATPORT_DELAY"] = "0.2"
        sleeps: list[float] = []
        self.patch("_last_request", new=bs.time.monotonic())
        with mock.patch.object(bs.time, "sleep", side_effect=sleeps.append):
            self.match()
        self.assertTrue(sleeps and 0 < sleeps[0] <= 0.2)

    def test_blank_track_and_bad_input(self) -> None:
        blank = self.match({"id": "x", "title": "", "artist": ""})
        self.assertEqual(blank["error"], "Nothing to search for")
        with self.assertRaises(ValueError):
            bs.match_beatport("nope")
        self.get.assert_not_called()


if __name__ == "__main__":
    unittest.main()
