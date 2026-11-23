"""http_get: curl_cffi browser impersonation, target rotation, urllib fallback (all mocked, offline)."""

from __future__ import annotations

import builtins
import unittest
from types import SimpleNamespace
from unittest import mock

import beatport_search as bs

URL = "https://www.beatport.com/search?q=x"


def reply(status: int, text: str = "") -> SimpleNamespace:
    return SimpleNamespace(status_code=status, text=text)


class FakeCurl:
    """Stands in for `curl_cffi.requests`: answers per impersonation target."""

    def __init__(self, answers: dict[str, object]) -> None:
        self.answers = answers
        self.calls: list[tuple[str, float]] = []

    def get(self, url: str, impersonate: str, timeout: float) -> SimpleNamespace:
        self.calls.append((impersonate, timeout))
        answer = self.answers[impersonate]
        if isinstance(answer, Exception):
            raise answer
        return answer  # type: ignore[return-value]


class CurlFetchTest(unittest.TestCase):
    def setUp(self) -> None:
        bs._working_target = None
        self.addCleanup(setattr, bs, "_working_target", None)

    def test_rotates_past_blocked_fingerprints_and_remembers_the_winner(self) -> None:
        fake = FakeCurl({"safari": reply(403), "firefox": reply(200, "<html>ok"), "chrome": reply(403)})
        self.assertEqual(bs._curl_get(fake, URL, 12), "<html>ok")
        self.assertEqual([c[0] for c in fake.calls], ["safari", "firefox"])
        fake.calls.clear()
        self.assertEqual(bs._curl_get(fake, URL, 12), "<html>ok")
        self.assertEqual([c[0] for c in fake.calls], ["firefox"])  # winner tried first now

    def test_timeout_is_passed_through(self) -> None:
        fake = FakeCurl({"safari": reply(200, "x")})
        bs._curl_get(fake, URL, 12)
        self.assertEqual(fake.calls, [("safari", 12)])

    def test_all_fingerprints_challenged_reports_a_refusal(self) -> None:
        fake = FakeCurl({t: reply(403) for t in bs.IMPERSONATE_TARGETS})
        with self.assertRaisesRegex(bs.ProviderError, "refused the search \\(HTTP 403\\)"):
            bs._curl_get(fake, URL, 12)
        self.assertEqual(len(fake.calls), len(bs.IMPERSONATE_TARGETS))

    def test_other_http_errors_stop_immediately(self) -> None:
        fake = FakeCurl({"safari": reply(500)})
        with self.assertRaisesRegex(bs.ProviderError, "HTTP 500"):
            bs._curl_get(fake, URL, 12)
        self.assertEqual(len(fake.calls), 1)

    def test_network_errors_become_provider_errors(self) -> None:
        fake = FakeCurl({"safari": TimeoutError("timed out")})
        with self.assertRaisesRegex(bs.ProviderError, "unreachable: timed out"):
            bs._curl_get(fake, URL, 12)

    def test_http_get_uses_curl_cffi_when_installed(self) -> None:
        fake = FakeCurl({"safari": reply(200, "page")})
        with mock.patch.dict("sys.modules", {"curl_cffi": SimpleNamespace(requests=fake)}):
            self.assertEqual(bs.http_get(URL), "page")
        self.assertEqual(fake.calls, [("safari", bs.SEARCH_TIMEOUT)])

    def test_http_get_falls_back_to_urllib_when_curl_cffi_is_missing(self) -> None:
        real_import = builtins.__import__

        def no_curl(name: str, *args: object, **kwargs: object) -> object:
            if name.startswith("curl_cffi"):
                raise ImportError("no curl_cffi")
            return real_import(name, *args, **kwargs)

        with mock.patch("builtins.__import__", side_effect=no_curl), \
                mock.patch.object(bs, "_urllib_get", return_value="via urllib") as fallback:
            self.assertEqual(bs.http_get(URL), "via urllib")
        fallback.assert_called_once_with(URL, bs.SEARCH_TIMEOUT)


if __name__ == "__main__":
    unittest.main()
