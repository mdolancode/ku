"""Hosted relay (KU_BEATPORT_ENDPOINT): used first, automatic fallback on any failure (offline)."""

from __future__ import annotations

import unittest

import beatport_search as bs
from tests.beatport_base import ENDPOINT, SearchTestCase


class RelayTest(SearchTestCase):
    def test_relay_answers_first_and_public_search_is_skipped(self) -> None:
        self.use_relay()
        result = self.match()
        self.assertEqual(result["provider"], "relay")
        self.assertEqual([c["beatportId"] for c in result["candidates"]], ["777"])
        self.assertIn("/image_size/500x500/", result["candidates"][0]["artworkUrl"])
        self.assertNotIn("warning", result)
        self.get.assert_not_called()
        self.assertEqual(self.post.call_args.args[0], ENDPOINT)
        self.assertEqual(self.post.call_args.args[1]["artist"], "Lumen Arc")

    def test_relay_error_falls_back_to_public_search(self) -> None:
        self.use_relay()
        self.post.side_effect = bs.ProviderError("Beatport relay failed: timed out")
        result = self.match()
        self.assertEqual(result["provider"], "public")
        self.assertEqual(result["candidates"][0]["beatportId"], "16001002")
        self.assertIn("timed out", result["warning"])

    def test_empty_or_malformed_relay_answer_falls_back(self) -> None:
        self.use_relay()
        for answer in ({"candidates": []}, {"nope": 1}, ["x"], {"candidates": [{"title": "no id"}]}):
            with self.subTest(answer=answer):
                bs._memory.clear()
                self.post.return_value = answer
                self.assertEqual(self.match()["provider"], "public")

    def test_both_providers_failing_reports_one_error(self) -> None:
        self.use_relay()
        self.post.side_effect = bs.ProviderError("relay down")
        self.get.side_effect = bs.ProviderError("Beatport refused the search (HTTP 403)")
        result = self.match()
        self.assertEqual(result["candidates"], [])
        self.assertIn("403", result["error"])

    def test_relay_results_are_cached(self) -> None:
        self.use_relay()
        self.match()
        self.match()
        self.assertEqual(self.post.call_count, 1)


if __name__ == "__main__":
    unittest.main()
