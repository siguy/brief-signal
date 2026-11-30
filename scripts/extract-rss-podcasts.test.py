#!/usr/bin/env python3
"""Tests for extract-rss-podcasts.py's episode-link handling.

Run: python3 scripts/extract-rss-podcasts.test.py

Covers the 2026-11-30 failure: an RSS item with no <link> was recorded with
episode_url "", the KB wrote "[Invest Like the Best (RSS)]()", and the briefing
draft invented a URL to fill the empty link.
"""
import importlib.util
import sys
from pathlib import Path

import feedparser

SPEC = importlib.util.spec_from_file_location(
    "extract_rss_podcasts", Path(__file__).resolve().parent / "extract-rss-podcasts.py"
)
x = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(x)

failures = []


def check(name, actual, expected):
    if actual == expected:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name}: expected {expected!r}, got {actual!r}")
        failures.append(name)


# Parse a real RSS document so the tests see feedparser's actual entry shape,
# not a hand-built dict that might drift from it.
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
e501, e502, eguid, enone = feedparser.parse(FEED).entries

check("<link> wins", x.get_episode_url(e501), "https://colossus.com/episode/restoring-the-american-dream/")
check("enclosure-only item falls back to the MP3", x.get_episode_url(e502), "https://traffic.megaphone.fm/CLS5759445410.mp3")
check("permalink guid is used", x.get_episode_url(eguid), "https://example.com/ep/7")
check("non-permalink guid is never used as a URL", x.get_episode_url(enone), "")

check("source_link with url", x.source_link("ILTB (RSS)", "https://a.b/c"), "[ILTB (RSS)](https://a.b/c)")
check("source_link without url has no empty ()", x.source_link("ILTB (RSS)", ""), "ILTB (RSS) (no episode link in feed)")

EP = {
    "podcast_name": "Invest Like the Best",
    "episode_title": "Scott Wu",
    "episode_number": "502",
    "date": "2026-11-24",
    "signal_rating": "HIGH",
    "episode_url": "",
    "url": "",
}
kb = x.format_knowledge_base_entries([EP], {})
check("KB entry never writes an empty link", "]()" in kb, False)
check("KB Source line says the link is missing", "**Source:** Invest Like the Best (RSS) (no episode link in feed)" in kb, True)
table = x.format_organized_table_entries([EP])
check("table row never writes an empty link", "]()" in table, False)

kb_linked = x.format_knowledge_base_entries([{**EP, "episode_url": "https://colossus.com/episode/x/"}], {})
check("KB entry keeps a real link", "**Source:** [Invest Like the Best (RSS)](https://colossus.com/episode/x/)" in kb_linked, True)

if failures:
    print(f"\n{len(failures)} FAILED")
    sys.exit(1)
print("\nall passed")
