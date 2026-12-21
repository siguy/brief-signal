#!/usr/bin/env python3
"""Tests for scripts/extract-rss-podcasts.py crash safety.

Why this file exists: on 2026-12-06 one malformed quote from the model
(`KeyError: 'quote'`) crashed the KB formatter after ~50 minutes of downloads
and whisper transcription. Every extraction was in memory, so all 15 RSS
episodes (6 HIGH) were lost and the edition first shipped without them.

These tests pin the four guarantees that prevent a repeat:
  1. A malformed item is skipped or defaulted; every episode still lands.
  2. Raw JSON (which drives next run's dedup) is written LAST.
  3. Rerunning after a crash between writes adds no duplicates.
  4. A rerun reuses cached transcripts/extractions: zero whisper calls.

Run: python3 scripts/extract-rss-podcasts.test.py   (also wired into `npm test`)
"""

import importlib.util
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

# Point every output dir at a scratch folder BEFORE the module reads them at
# import time, so no test can touch the live ~/skills or ~/info-agg files.
SCRATCH = Path(tempfile.mkdtemp(prefix="rss-test-"))
os.environ["RSS_SKILLS_DIR"] = str(SCRATCH / "skills")
os.environ["RSS_RAW_DIR"] = str(SCRATCH / "raw")
os.environ["RSS_CACHE_DIR"] = str(SCRATCH / "cache")

# The CI runner (GitHub Actions) has no Python packages installed, and these
# tests never touch the network. Stand in for the two network libraries when
# they are missing so `npm test` passes there; locally the real ones load.
import types
for _name in ("feedparser", "requests"):
    try:
        __import__(_name)
    except ModuleNotFoundError:
        sys.modules[_name] = types.ModuleType(_name)
# main() imports google.genai lazily and builds a Client; the cached-rerun
# test never calls it, so an inert stand-in is enough on the runner.
try:
    from google import genai  # noqa: F401
except ImportError:
    _google = sys.modules.get("google") or types.ModuleType("google")
    _genai = types.ModuleType("google.genai")
    _genai.Client = lambda *a, **k: object()
    _google.genai = _genai
    sys.modules["google"] = _google
    sys.modules["google.genai"] = _genai

# The filename has hyphens, so a plain `import` can't load it.
SCRIPT = Path(__file__).resolve().parent / "extract-rss-podcasts.py"
spec = importlib.util.spec_from_file_location("extract_rss_podcasts", SCRIPT)
rss = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rss)

TODAY = "2026-12-06"


def clean_scratch():
    for sub in ("skills", "raw", "cache"):
        d = SCRATCH / sub
        if d.exists():
            for f in d.iterdir():
                f.unlink()


def good_episode(n: int, rating: str = "MEDIUM") -> dict:
    return {
        "episode_url": f"https://example.com/ep{n}",
        "podcast_name": "Test Pod",
        "episode_title": f"Episode {n}",
        "date": "2026-12-03",
        "duration_min": 40,
        "signal_rating": rating,
        "notable_quotes": [{"quote": f"good quote {n}", "speaker": "A", "timestamp": "1:00"}],
        "consensus_signals": [{"signal": "consensus"}],
        "gcp_intelligence": {"relevance": "HIGH", "relevance_reason": "why"},
    }


def malformed_episode() -> dict:
    """Every shape the model has returned (or plausibly could) that a bare
    item["key"] would crash on."""
    return {
        "episode_url": "https://example.com/bad",
        "podcast_name": "Bad Pod",
        # no episode_title at all
        "signal_rating": "HIGH",
        "notable_quotes": [
            {"speaker": "No Quote Key", "timestamp": "2:00"},   # L1 quote missing "quote"
            "a bare string quote",                               # not a dict
            {"quote": "kept quote"},                             # missing speaker
        ],
        "consensus_signals": [{}, "bare consensus"],
        "debate_points": [{"positions": [{"speaker": "X"}]}, {"topic": "real debate", "positions": ["bad"]}],
        "intent_signals": [{"nope": 1}],
        "gcp_intelligence": "not a dict",
    }


MALFORMED_DEEP_DIVE = {
    "timestamped_segments": [
        {"start": "0:00", "end": "5:00"},                        # missing title
        {"title": "Seg", "expanded": {"key_quotes": [{"speaker": "Q"}, {"text": "alt key quote"}]}},
    ],
    "companies_products_mentioned": [{"name": "Acme"}, {}, "BareCo"],
    "key_numbers": [{"context": "no figure"}, {"figure": "42", "context": "answer"}],
}


class MalformedItems(unittest.TestCase):
    def test_every_episode_lands_in_kb_and_table(self):
        eps = [good_episode(1), malformed_episode(), good_episode(2, "LOW")]
        kb = rss.format_knowledge_base_entries(eps, {"https://example.com/bad": MALFORMED_DEEP_DIVE})
        for url in ("https://example.com/ep1", "https://example.com/bad", "https://example.com/ep2"):
            self.assertIn(f"]({url})", kb)
        # usable items survive, unusable ones are skipped
        self.assertIn('"kept quote"', kb)
        self.assertIn('"a bare string quote"', kb)
        self.assertIn("alt key quote", kb)
        self.assertIn("real debate", kb)
        self.assertIn("BareCo", kb)
        self.assertIn('"42"', kb)
        self.assertNotIn("No Quote Key", kb)
        self.assertIn('"Untitled"', kb)

        table = rss.format_organized_table_entries(eps)
        self.assertEqual(table.count("[Listen]"), 3)
        self.assertIn("**Untitled**", table)


class WriteOrderAndIdempotency(unittest.TestCase):
    def setUp(self):
        clean_scratch()

    def raw_entries(self, eps):
        return [{"episode_url": e["episode_url"], "url": e["episode_url"]} for e in eps]

    def test_raw_json_not_written_if_kb_write_fails(self):
        eps = [good_episode(1)]
        original = rss.merge_knowledge_base

        def boom(*a, **k):
            raise OSError("disk full")

        rss.merge_knowledge_base = boom
        try:
            with self.assertRaises(OSError):
                rss.write_outputs(eps, {}, self.raw_entries(eps), TODAY)
        finally:
            rss.merge_knowledge_base = original
        # The raw file drives dedup; if it existed, a rerun would skip ep1 forever.
        self.assertFalse((rss.RAW_DIR / f"podcasts-raw-{TODAY}.json").exists())

    def test_rerun_adds_no_duplicates(self):
        eps = [good_episode(1), good_episode(2)]
        rss.write_outputs(eps, {}, self.raw_entries(eps), TODAY)
        rss.write_outputs(eps, {}, self.raw_entries(eps), TODAY)

        kb = (rss.SKILLS_DIR / f"podcasts-knowledge-base-{TODAY}.md").read_text()
        table = (rss.SKILLS_DIR / f"podcasts-organized-{TODAY}.md").read_text()
        raw = json.loads((rss.RAW_DIR / f"podcasts-raw-{TODAY}.json").read_text())
        for n in (1, 2):
            url = f"https://example.com/ep{n}"
            self.assertEqual(kb.count(f"]({url})"), 1)
            self.assertEqual(table.count(f"]({url})"), 1)
        self.assertEqual(len(raw), 2)

    def test_raw_merge_keeps_other_stages_entries(self):
        raw_path = rss.RAW_DIR / f"podcasts-raw-{TODAY}.json"
        rss.RAW_DIR.mkdir(parents=True, exist_ok=True)
        raw_path.write_text(json.dumps([{"id": "1", "video_id": "yt1", "url": "https://youtube.com/watch?v=yt1"}]))
        rss.merge_raw_json([{"episode_url": "https://example.com/ep1"}], TODAY)
        rss.merge_raw_json([{"episode_url": "https://example.com/ep1"}], TODAY)
        raw = json.loads(raw_path.read_text())
        self.assertEqual(len(raw), 2)  # YouTube entry kept, RSS entry not duplicated
        self.assertEqual(raw[0]["video_id"], "yt1")


class WarmCacheRerun(unittest.TestCase):
    """main() end to end with every network call stubbed."""

    def setUp(self):
        clean_scratch()
        self.calls = {"transcribe": 0, "extract": 0, "deep_dive": 0}
        self.saved = {name: getattr(rss, name) for name in
                      ("load_config", "fetch_recent_episodes", "transcribe_mp3",
                       "extract_intelligence", "deep_dive")}
        os.environ["GOOGLE_API_KEY"] = os.environ.get("GOOGLE_API_KEY") or "test-key"
        rss.GEMINI_DELAY_SEC = 0

        podcast = {"name": "Test Pod", "source": "rss", "enabled": True}
        episodes = [
            {"episode_url": f"https://example.com/ep{n}", "title": f"Episode {n}",
             "mp3_url": f"https://example.com/ep{n}.mp3", "date": "2026-12-03", "duration_min": 40}
            for n in (1, 2)
        ]
        rss.load_config = lambda: [podcast]
        rss.fetch_recent_episodes = lambda p: episodes

        def transcribe(*a):
            self.calls["transcribe"] += 1
            return "transcript " * 50

        def extract(client, prompt, podcast, episode, transcript, labels):
            self.calls["extract"] += 1
            return {"signal_rating": "HIGH", "notable_quotes": [{"quote": "q", "speaker": "s"}]}

        def dive(client, prompt, ep, transcript):
            self.calls["deep_dive"] += 1
            return {"timestamped_segments": [{"title": "seg"}]}

        rss.transcribe_mp3 = transcribe
        rss.extract_intelligence = extract
        rss.deep_dive = dive

    def tearDown(self):
        for name, fn in self.saved.items():
            setattr(rss, name, fn)

    def test_rerun_after_lost_outputs_uses_cache(self):
        rss.main()
        self.assertEqual(self.calls, {"transcribe": 2, "extract": 2, "deep_dive": 2})

        # Simulate the 2026-12-06 failure: the run died before any output
        # survived. Remove the dated outputs; the cache stays.
        for d in (rss.SKILLS_DIR, rss.RAW_DIR):
            for f in d.glob("podcasts-*"):
                f.unlink()

        rss.main()
        self.assertEqual(self.calls, {"transcribe": 2, "extract": 2, "deep_dive": 2},
                         "second run must reuse the cache, not re-transcribe")
        kbs = list(rss.SKILLS_DIR.glob("podcasts-knowledge-base-*.md"))
        self.assertEqual(len(kbs), 1)
        kb = kbs[0].read_text()
        self.assertIn("](https://example.com/ep1)", kb)
        self.assertIn("](https://example.com/ep2)", kb)
        self.assertIn('"Episode 1"', kb)  # title backfilled from RSS metadata


class EpisodeLinkTests(unittest.TestCase):
    """2026-11-30: an RSS item with no <link> was recorded with episode_url "",
    the KB wrote "[Invest Like the Best (RSS)]()", and the briefing draft
    invented a URL to fill the empty link."""

    # A real RSS document, so the tests see feedparser's actual entry shape.
    FEED = """<?xml version="1.0"?>
<rss version="2.0"><channel><title>T</title><link>https://colossus.com/</link>
<item><title>EP.501 has a link</title>
  <link>https://colossus.com/episode/restoring-the-american-dream/</link>
  <guid isPermaLink="false">45532d30</guid>
  <enclosure url="https://traffic.megaphone.fm/CLS6783435309.mp3" type="audio/mpeg" length="0"/></item>
<item><title>EP.502 enclosure only</title>
  <guid isPermaLink="false">9a5d37c6</guid>
  <enclosure url="https://traffic.megaphone.fm/CLS5759445410.mp3" type="audio/mpeg" length="0"/></item>
<item><title>Permalink guid</title>
  <guid isPermaLink="true">https://example.com/ep/7</guid></item>
<item><title>Nothing at all</title><guid isPermaLink="false">abc</guid></item>
</channel></rss>"""

    LINKLESS = {
        "podcast_name": "Invest Like the Best",
        "episode_title": "Scott Wu",
        "episode_number": "502",
        "date": "2026-11-24",
        "signal_rating": "HIGH",
        "episode_url": "",
        "url": "",
    }

    def test_get_episode_url_fallback_order(self):
        import feedparser
        e501, e502, eguid, enone = feedparser.parse(self.FEED).entries
        self.assertEqual(rss.get_episode_url(e501), "https://colossus.com/episode/restoring-the-american-dream/")
        self.assertEqual(rss.get_episode_url(e502), "https://traffic.megaphone.fm/CLS5759445410.mp3")
        self.assertEqual(rss.get_episode_url(eguid), "https://example.com/ep/7")
        self.assertEqual(rss.get_episode_url(enone), "", "a non-permalink guid is never a URL")

    def test_source_link(self):
        self.assertEqual(rss.source_link("ILTB (RSS)", "https://a.b/c"), "[ILTB (RSS)](https://a.b/c)")
        self.assertEqual(rss.source_link("ILTB (RSS)", ""), "ILTB (RSS) (no episode link in feed)")

    def test_kb_and_table_never_write_empty_link(self):
        kb = rss.format_knowledge_base_entries([self.LINKLESS], {})
        self.assertNotIn("]()", kb)
        self.assertIn("**Source:** Invest Like the Best (RSS) (no episode link in feed)", kb)
        self.assertNotIn("]()", rss.format_organized_table_entries([self.LINKLESS]))

    def test_kb_keeps_a_real_link(self):
        ep = {**self.LINKLESS, "episode_url": "https://colossus.com/episode/x/"}
        kb = rss.format_knowledge_base_entries([ep], {})
        self.assertIn("**Source:** [Invest Like the Best (RSS)](https://colossus.com/episode/x/)", kb)


if __name__ == "__main__":
    result = unittest.main(exit=False, verbosity=1).result
    sys.exit(0 if result.wasSuccessful() else 1)
