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


class FeedUrlAndAtomDates(unittest.TestCase):
    """PR 2D-2: rssUrlEnv must override rssUrl, Atom updated_parsed must work,
    and config/podcasts.json must stay valid and token-free."""

    def setUp(self):
        self.had_parse = hasattr(rss.feedparser, "parse")
        self.orig_parse = getattr(rss.feedparser, "parse", None)
        self.orig_get_entry_body = rss.get_entry_body
        self.seen_urls = []
        self.now_tuple = (2027, 1, 1, 12, 0, 0, 4, 1, 0)

        def fake_parse(url):
            self.seen_urls.append(url)
            entry = {
                "title": "Atom-only Entry",
                "link": "https://example.com/atom-1",
                "updated_parsed": self.now_tuple,
                "content": [{"value": "<p>" + ("word " * 800) + "</p>"}],
            }
            return types.SimpleNamespace(bozo=False, entries=[entry], bozo_exception=None)

        rss.feedparser.parse = fake_parse
        rss.get_entry_body = lambda entry: "word " * 800

    def tearDown(self):
        if self.had_parse:
            rss.feedparser.parse = self.orig_parse
        elif hasattr(rss.feedparser, "parse"):
            delattr(rss.feedparser, "parse")
        rss.get_entry_body = self.orig_get_entry_body
        for k in ("PRAGMATIC_ENGINEER_FEED",):
            os.environ.pop(k, None)

    def test_rss_url_env_overrides_rss_url_when_set(self):
        os.environ["PRAGMATIC_ENGINEER_FEED"] = "https://subscriber.example.com/private-feed"
        eps = rss.fetch_recent_episodes({
            "name": "The Pragmatic Engineer (Gergely Orosz)",
            "source": "rss",
            "rssUrl": "https://public.example.com/feed",
            "rssUrlEnv": "PRAGMATIC_ENGINEER_FEED",
            "textFeed": True,
        })
        self.assertEqual(self.seen_urls, ["https://subscriber.example.com/private-feed"])
        self.assertEqual(len(eps), 1)

    def test_falls_back_to_rss_url_when_env_unset_or_empty(self):
        os.environ["PRAGMATIC_ENGINEER_FEED"] = ""
        eps = rss.fetch_recent_episodes({
            "name": "The Pragmatic Engineer (Gergely Orosz)",
            "source": "rss",
            "rssUrl": "https://public.example.com/feed",
            "rssUrlEnv": "PRAGMATIC_ENGINEER_FEED",
            "textFeed": True,
        })
        self.assertEqual(self.seen_urls, ["https://public.example.com/feed"])
        self.assertEqual(len(eps), 1)

    def test_atom_entry_with_updated_parsed_only_is_accepted(self):
        eps = rss.fetch_recent_episodes({
            "name": "Atom Feed",
            "source": "rss",
            "rssUrl": "https://atom.example.com/feed",
            "textFeed": True,
        })
        self.assertEqual(len(eps), 1)
        self.assertEqual(eps[0]["date"], "2027-01-01")
        self.assertEqual(eps[0]["episode_url"], "https://example.com/atom-1")

    def test_podcasts_config_has_expected_rss_sources_and_no_tokens(self):
        cfg_path = Path(__file__).resolve().parent.parent / "config" / "podcasts.json"
        raw = cfg_path.read_text(encoding="utf-8")
        self.assertNotIn("access_token=", raw)
        self.assertNotIn("token=", raw.lower())
        data = json.loads(raw)
        by_name = {p["name"]: p for p in data}

        interconnects = by_name["Interconnects (Nathan Lambert)"]
        self.assertEqual(interconnects["source"], "rss")
        self.assertEqual(interconnects["rssUrl"], "https://www.interconnects.ai/feed")
        self.assertTrue(interconnects["textFeed"])
        self.assertTrue(interconnects["enabled"])

        ken = by_name["Ken Huang (Agentic AI Security)"]
        self.assertEqual(ken["source"], "rss")
        self.assertEqual(ken["rssUrl"], "https://kenhuangus.substack.com/feed")
        self.assertTrue(ken["textFeed"])
        self.assertTrue(ken["enabled"])

        pragmatic = by_name["The Pragmatic Engineer (Gergely Orosz)"]
        self.assertEqual(pragmatic["source"], "rss")
        self.assertEqual(pragmatic["rssUrl"], "https://newsletter.pragmaticengineer.com/feed")
        self.assertEqual(pragmatic["rssUrlEnv"], "PRAGMATIC_ENGINEER_FEED")
        self.assertTrue(pragmatic["textFeed"])
        self.assertTrue(pragmatic["enabled"])

        the_info = by_name["The Information AM"]
        self.assertEqual(the_info["source"], "rss")
        self.assertEqual(the_info["rssUrlEnv"], "THE_INFORMATION_FEED")
        self.assertTrue(the_info["textFeed"])
        self.assertFalse(the_info["enabled"])
        self.assertNotIn("rssUrl", the_info)


class ModelConfigLoader(unittest.TestCase):
    """PR 2A-2: stdlib model config loader reading config/models.json + .env."""

    def test_loads_extract_roles_with_snake_case_thinking_level(self):
        l1 = rss.load_model_config("extractL1", env={})
        l2 = rss.load_model_config("extractL2", env={})
        self.assertEqual(l1["model"], "gemini-3.8-flash")
        self.assertEqual(l1["thinking_level"], "HIGH")
        self.assertEqual(l2["model"], "gemini-3.8-flash")
        self.assertEqual(l2["thinking_level"], "HIGH")

    def test_env_overrides_config_and_thinking_level(self):
        cfg = rss.load_model_config(
            "extractL1",
            env={"MODEL_EXTRACT_L1": "gemini-4-argon", "MODEL_EXTRACT_L1_THINKING": "MEDIUM"},
        )
        self.assertEqual(cfg["model"], "gemini-4-argon")
        self.assertEqual(cfg["thinking_level"], "MEDIUM")

    def test_empty_env_falls_back_to_default_and_invalid_thinking_raises(self):
        cfg = rss.load_model_config("extractL1", env={"MODEL_EXTRACT_L1": ""})
        self.assertEqual(cfg["model"], "gemini-3.8-flash")
        with self.assertRaises(ValueError):
            rss.load_model_config("extractL1", env={"MODEL_EXTRACT_L1_THINKING": "XHIGH"})
        with self.assertRaises(ValueError):
            rss.load_model_config("extractL1", env={"MODEL_EXTRACT_L1": "   "})

    def test_dotenv_fallback_without_overriding_explicit_env(self):
        dotenv_file = SCRATCH / "test.env"
        dotenv_file.write_text(
            "MODEL_EXTRACT_L1=gemini-from-dotenv\nMODEL_EXTRACT_L2=gemini-from-dotenv-2\n",
            encoding="utf-8",
        )
        c1 = rss.load_model_config(
            "extractL1",
            env={"MODEL_EXTRACT_L1": "gemini-explicit"},
            dotenv_path=dotenv_file,
        )
        c2 = rss.load_model_config("extractL2", env={}, dotenv_path=dotenv_file)
        self.assertEqual(c1["model"], "gemini-explicit")
        self.assertEqual(c2["model"], "gemini-from-dotenv-2")

    def test_unknown_role_raises_key_error_or_value_error(self):
        with self.assertRaises((KeyError, ValueError)):
            rss.load_model_config("doesNotExist", env={})

    def test_no_hardcoded_gemini_model_in_script(self):
        src = SCRIPT.read_text(encoding="utf-8")
        self.assertNotIn('model="gemini-', src)


class DeepDiveRankingAndFlags(unittest.TestCase):
    """PR 2B: deterministic deep-dive ranking and optional grading flags."""

    def test_ranks_marquee_and_launch_ahead_of_scan_order(self):
        def mk(title, date, **extra):
            ep = good_episode(1, "HIGH")
            ep.update(episode_title=title, date=date, gcp_intelligence={"relevance": "MEDIUM"})
            ep.update(extra)
            return ep

        eps = [
            mk("Generic 1", "2026-12-26"),
            mk("Generic 2", "2026-12-25"),
            mk("Jensen Huang", "2026-12-22", marquee_guest=True, notable_quotes=[{}, {}, {}, {}]),
            mk("HF CEO Launch", "2026-12-24", marquee_guest=True, primary_launch=True),
            mk("Ignored Low", "2026-12-27", signal_rating="LOW", marquee_guest=True),
        ]
        ranked = rss.rank_deep_dive_candidates(eps)
        self.assertEqual([e["episode_title"] for e in ranked[:2]], ["HF CEO Launch", "Jensen Huang"])
        self.assertNotIn("Ignored Low", [e["episode_title"] for e in ranked])

    def test_handles_missing_and_malformed_cached_flags(self):
        eps = [
            {"episode_title": "Beta", "date": "2026-12-20", "signal_rating": "HIGH", "marquee_guest": "yes"},
            {"episode_title": "Alpha", "date": "2026-12-20", "signal_rating": "HIGH", "marquee_guest": None},
        ]
        ranked = rss.rank_deep_dive_candidates(eps)
        self.assertEqual([e["episode_title"] for e in ranked], ["Alpha", "Beta"])

    def test_format_episode_entry_emits_optional_flags_and_event_date(self):
        ep = good_episode(1, "HIGH")
        ep["marquee_guest"] = True
        ep["primary_launch"] = True
        ep["event_date"] = "2026-12-22"
        md = rss.format_episode_entry(ep, None)
        self.assertIn("**Editorial Signal:** HIGH", md)
        self.assertIn("**Flags:** marquee_guest, primary_launch", md)
        self.assertIn("**Event Date:** 2026-12-22", md)


if __name__ == "__main__":
    result = unittest.main(exit=False, verbosity=1).result
    sys.exit(0 if result.wasSuccessful() else 1)
