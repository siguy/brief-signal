#!/usr/bin/env python3
"""
Brief Signal — RSS Podcast Intelligence Extractor

Extracts intelligence from audio-only podcasts via RSS feeds.
Two code paths:
  1. Acquired.fm — scrape speaker-labeled transcripts from their website
  2. All other RSS podcasts — download MP3, transcribe with mlx-whisper, send to Gemini

Output merges into the same knowledge base files the YouTube podcast pipeline writes.

Requires: GOOGLE_API_KEY environment variable, feedparser, requests, mlx_whisper
"""

import hashlib
import json
import os
import re
import shutil
import sys
import time
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path

import feedparser
import requests

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_DIR = SCRIPT_DIR.parent
CONFIG_PATH = PROJECT_DIR / "config" / "podcasts.json"
L1_PROMPT_PATH = SCRIPT_DIR / "podcast-extraction-prompt.md"
L2_PROMPT_PATH = SCRIPT_DIR / "podcast-deep-dive-prompt.md"
# Output dirs can be redirected (RSS_SKILLS_DIR / RSS_RAW_DIR) so tests and
# verification runs never write the live dated files. A live write would make
# next Sunday's dedup skip those episodes as "already extracted".
SKILLS_DIR = Path(os.environ.get("RSS_SKILLS_DIR") or Path.home() / "skills")
RAW_DIR = Path(os.environ.get("RSS_RAW_DIR") or Path.home() / "info-agg" / "prompts")
# Per-episode checkpoint: transcript + extraction + deep dive, keyed by episode
# URL (not by date, so a Monday rerun of a Sunday run still finds it). On
# 2026-12-06 a formatting crash after ~50 min of whisper lost all 15 episodes
# because everything lived in memory; with this cache a rerun takes minutes.
CACHE_DIR = Path(os.environ.get("RSS_CACHE_DIR") or RAW_DIR / "rss-cache")
CACHE_MAX_AGE_DAYS = 21
TMP_DIR = Path("/tmp/brief-signal-rss")

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
MAX_DEEP_DIVES = int(os.environ.get("MAX_DEEP_DIVES", "3"))
# Days back to scan. Default 7 (weekly). Override via the LOOKBACK_DAYS env var for a
# multi-week catch-up (e.g. LOOKBACK_DAYS=21). generate-weekly.sh exports it for the run.
LOOKBACK_DAYS = int(os.environ.get("LOOKBACK_DAYS", "7"))
MIN_DURATION_SEC = 1200  # 20 minutes
# Text feeds have no duration. A full Stratechery Daily Update runs 10-15k chars;
# the feed also carries ~1k-char stubs that only point at a video. 3,000 chars is
# roughly the 20-minute floor above, in reading time.
MIN_TEXT_CHARS = 3000
GEMINI_DELAY_SEC = 2

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

def log(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[rss-podcasts] {ts}  {msg}", flush=True)


def warn(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[rss-podcasts] {ts}  WARN: {msg}", file=sys.stderr, flush=True)


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

def load_config() -> list[dict]:
    """Load podcasts.json, return only enabled RSS entries."""
    with open(CONFIG_PATH) as f:
        all_podcasts = json.load(f)
    return [p for p in all_podcasts if p.get("enabled") and p.get("source") == "rss"]


# ---------------------------------------------------------------------------
# Deduplication
# ---------------------------------------------------------------------------

def load_previous_episode_urls() -> set[str]:
    """Load episode URLs from the last 4 weeks of raw JSON files."""
    urls: set[str] = set()
    if not RAW_DIR.exists():
        return urls
    raw_files = sorted(
        [f for f in RAW_DIR.iterdir() if f.name.startswith("podcasts-raw-") and f.suffix == ".json"],
        reverse=True,
    )
    for f in raw_files[:4]:
        try:
            data = json.loads(f.read_text())
            for entry in data:
                if entry.get("episode_url"):
                    urls.add(entry["episode_url"])
                # Also check url field (YouTube pipeline uses url)
                if entry.get("url"):
                    urls.add(entry["url"])
        except Exception:
            pass
    return urls


# ---------------------------------------------------------------------------
# RSS Feed Reader
# ---------------------------------------------------------------------------

def parse_duration(raw: str | None) -> int | None:
    """Parse itunes_duration into seconds. Returns None if unparseable."""
    if not raw:
        return None
    raw = raw.strip()
    # Pure seconds
    if raw.isdigit():
        return int(raw)
    # HH:MM:SS or MM:SS
    parts = raw.split(":")
    try:
        if len(parts) == 3:
            return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        if len(parts) == 2:
            return int(parts[0]) * 60 + int(parts[1])
    except ValueError:
        pass
    return None


def get_mp3_url(entry) -> str | None:
    """Extract the MP3 URL from an RSS feed entry's enclosures or links."""
    for link in getattr(entry, "enclosures", []) or entry.get("links", []):
        href = link.get("href", "")
        link_type = link.get("type", "")
        if link_type.startswith("audio/") or href.lower().endswith(".mp3"):
            return href
    return None


def get_entry_body(entry) -> str | None:
    """Full article text from a text feed (content:encoded, else description), tags stripped."""
    html = ""
    for c in entry.get("content", []) or []:
        html = c.get("value") or html
    html = html or entry.get("summary", "") or ""
    if not html:
        return None
    from bs4 import BeautifulSoup
    return BeautifulSoup(html, "html.parser").get_text(" ", strip=True)


def fetch_recent_episodes(podcast: dict) -> list[dict]:
    """Fetch episodes from the last LOOKBACK_DAYS days from an RSS feed."""
    # A subscriber feed carries the subscriber's token in its URL, so the config
    # names an env var (rssUrlEnv) and the URL itself lives only in .env. Check
    # rssUrlEnv FIRST so a subscriber feed overrides a public rssUrl when set.
    env_name = podcast.get("rssUrlEnv")
    rss_url = os.environ.get(env_name, "").strip() if env_name else ""
    if not rss_url:
        rss_url = (podcast.get("rssUrl") or "").strip()
    if not rss_url:
        if env_name:
            warn(f"${env_name} is not set in .env — skipping {podcast['name']}")
        else:
            warn(f"No rssUrl for {podcast['name']}")
        return []

    feed = feedparser.parse(rss_url)
    if feed.bozo and not feed.entries:
        warn(f"Failed to parse RSS feed for {podcast['name']}: {feed.bozo_exception}")
        return []

    cutoff = datetime.now(timezone.utc) - timedelta(days=LOOKBACK_DAYS)
    episodes = []

    for entry in feed.entries:
        # Parse published date (fall back to updated_parsed for Atom feeds)
        pub = entry.get("published_parsed") or entry.get("updated_parsed")
        if not pub:
            continue
        pub_dt = datetime(*pub[:6], tzinfo=timezone.utc)
        if pub_dt < cutoff:
            continue

        # Duration filter
        duration_sec = parse_duration(entry.get("itunes_duration"))
        if duration_sec is not None and duration_sec < MIN_DURATION_SEC:
            continue

        # Text feeds: the body is the episode. Skip stubs the way short audio is skipped.
        body = get_entry_body(entry) if podcast.get("textFeed") else None
        if podcast.get("textFeed") and len(body or "") < MIN_TEXT_CHARS:
            continue

        # Get audio URL
        mp3_url = get_mp3_url(entry)
        episode_url = entry.get("link", "")

        episodes.append({
            "title": entry.get("title", "Unknown"),
            "episode_url": episode_url,
            "mp3_url": mp3_url,
            "body": body,
            "date": pub_dt.strftime("%Y-%m-%d"),
            "duration_sec": duration_sec,
            "duration_min": (duration_sec + 59) // 60 if duration_sec else None,
        })

    return episodes


# ---------------------------------------------------------------------------
# Acquired.fm Transcript Scraper
# ---------------------------------------------------------------------------

def scrape_acquired_transcript(episode_url: str) -> str | None:
    """Scrape speaker-labeled transcript from acquired.fm episode page."""
    try:
        resp = requests.get(episode_url, timeout=30)
        resp.raise_for_status()
    except Exception as e:
        warn(f"Failed to fetch Acquired page {episode_url}: {e}")
        return None

    from bs4 import BeautifulSoup
    soup = BeautifulSoup(resp.text, "html.parser")
    block = soup.select_one("div.rich-text-block-6.w-richtext")
    if not block:
        warn(f"Transcript block not found on {episode_url}")
        return None

    paragraphs = [p.get_text(strip=True) for p in block.find_all("p") if p.get_text(strip=True)]
    if not paragraphs:
        warn(f"No transcript paragraphs found on {episode_url}")
        return None

    return "\n\n".join(paragraphs)


# ---------------------------------------------------------------------------
# mlx-whisper Transcription
# ---------------------------------------------------------------------------

def transcribe_mp3(mp3_url: str, podcast_name: str, episode_title: str) -> str | None:
    """Download MP3 and transcribe with mlx-whisper. Returns transcript text."""
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    # Sanitize filename
    safe_name = re.sub(r'[^\w\-]', '_', f"{podcast_name}_{episode_title}")[:80]
    mp3_path = TMP_DIR / f"{safe_name}.mp3"

    # Download MP3
    log(f"  Downloading MP3 ({podcast_name})...")
    try:
        resp = requests.get(mp3_url, timeout=300, stream=True, headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) BriefSignal/1.0",
        })
        resp.raise_for_status()
        with open(mp3_path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=8192):
                f.write(chunk)
        size_mb = mp3_path.stat().st_size / (1024 * 1024)
        log(f"  Downloaded: {size_mb:.1f} MB")
    except Exception as e:
        warn(f"Failed to download MP3 for {episode_title}: {e}")
        _cleanup_mp3(mp3_path)
        return None

    # Transcribe
    log(f"  Transcribing with mlx-whisper...")
    start = time.time()
    try:
        import mlx_whisper
        result = mlx_whisper.transcribe(
            str(mp3_path),
            path_or_hf_repo="mlx-community/whisper-large-v3-turbo",
        )
        elapsed = time.time() - start
        log(f"  Transcription complete in {elapsed:.0f}s")
        return result.get("text", "")
    except Exception as e:
        warn(f"mlx-whisper failed for {episode_title}: {e}")
        traceback.print_exc(file=sys.stderr)
        return None
    finally:
        _cleanup_mp3(mp3_path)


def _cleanup_mp3(mp3_path: Path) -> None:
    try:
        if mp3_path.exists():
            mp3_path.unlink()
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Gemini Extraction
# ---------------------------------------------------------------------------

def strip_code_fences(text: str) -> str:
    """Remove markdown code fences from Gemini response."""
    text = re.sub(r"^```(?:json)?\s*\n?", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\n?```\s*$", "", text)
    return text


MODELS_CONFIG_PATH = PROJECT_DIR / "config" / "models.json"
VALID_THINKING_LEVELS = {"MINIMAL", "LOW", "MEDIUM", "HIGH"}


def _read_dotenv(dotenv_path: Path) -> dict[str, str]:
    """Minimal stdlib .env reader so standalone runs honor MODEL_* overrides."""
    values: dict[str, str] = {}
    if not dotenv_path.exists():
        return values
    for raw in dotenv_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        if key.startswith("export "):
            key = key[7:].strip()
        val = val.strip().strip('"').strip("'")
        if key:
            values[key] = val
    return values


def load_model_config(
    role: str,
    config_path: Path = MODELS_CONFIG_PATH,
    env: dict[str, str] | None = None,
    dotenv_path: Path | None = None,
) -> dict:
    """Read role model/thinkingLevel from config/models.json with .env/env overrides."""
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    roles = cfg.get("roles") or {}
    if role not in roles:
        raise ValueError(f"Unknown model role: {role}")
    role_def = roles[role]
    active_env = dict(os.environ if env is None else env)
    dot_path = PROJECT_DIR / ".env" if dotenv_path is None else Path(dotenv_path)
    for k, v in _read_dotenv(dot_path).items():
        if k not in active_env:
            active_env[k] = v

    env_key = role_def.get("env")
    raw_model = active_env.get(env_key) if env_key else None
    if raw_model is None or raw_model == "":
        model = str(role_def.get("model") or "").strip()
    elif not raw_model.strip():
        raise ValueError(f"Environment override {env_key} for role {role!r} cannot be whitespace-only")
    else:
        model = raw_model.strip()
    if not model:
        raise ValueError(f"Role {role!r} has an empty model name")

    think_key = f"{env_key}_THINKING" if env_key else None
    raw_think = active_env.get(think_key) if think_key else None
    candidate = role_def.get("thinkingLevel") if (raw_think is None or raw_think == "") else raw_think
    if candidate is None:
        thinking_level = None
    else:
        upper = str(candidate).strip().upper()
        if not upper:
            raise ValueError(f"Environment override {think_key} for role {role!r} cannot be whitespace-only")
        if upper in ("NONE", "NULL"):
            thinking_level = None
        elif upper in VALID_THINKING_LEVELS:
            thinking_level = upper
        else:
            raise ValueError(
                f"Invalid thinkingLevel {candidate!r} for role {role!r}; "
                f"allowed: {', '.join(sorted(VALID_THINKING_LEVELS))}, NONE, null"
            )
    return {"role": role, "model": model, "thinking_level": thinking_level}


def _gen_config(prompt: str, model_cfg: dict) -> dict:
    cfg = {
        "system_instruction": prompt,
        "response_mime_type": "application/json",
    }
    if model_cfg.get("thinking_level"):
        cfg["thinking_config"] = {"thinking_level": model_cfg["thinking_level"]}
    return cfg


def extract_intelligence(client, system_prompt: str, podcast: dict, episode: dict, transcript: str, has_speaker_labels: bool) -> dict | None:
    """L1 extraction via Gemini."""
    prompt = system_prompt
    if not has_speaker_labels:
        prompt += "\n\nIMPORTANT: The transcript has no speaker labels. Infer speakers from context — podcast hosts typically introduce themselves and guests. Label uncertain attributions as [unconfirmed]."

    user_message = f"""Podcast: {podcast['name']}
Episode: {episode['title']}
URL: {episode['episode_url']}
Duration: {episode.get('duration_min') or 'unknown'} minutes
Date: {episode.get('date', 'unknown')}

## Full Transcript

{transcript}"""

    model_cfg = load_model_config("extractL1")
    try:
        response = client.models.generate_content(
            model=model_cfg["model"],
            contents=user_message,
            config=_gen_config(prompt, model_cfg),
        )
        return json.loads(strip_code_fences(response.text))
    except json.JSONDecodeError:
        warn(f"Failed to parse Gemini JSON for {episode['title']}")
        warn(f"Response preview: {(response.text or '')[:200]}")
        return None
    except Exception as e:
        warn(f"Gemini extraction failed for {episode['title']}: {e}")
        return None


def deep_dive(client, deep_dive_prompt: str, level1_data: dict, transcript: str) -> dict | None:
    """L2 deep dive extraction for HIGH-rated episodes."""
    user_message = f"""## Level 1 Extraction (already completed)

{json.dumps(level1_data, indent=2)}

## Full Transcript

{transcript}"""

    model_cfg = load_model_config("extractL2")
    try:
        response = client.models.generate_content(
            model=model_cfg["model"],
            contents=user_message,
            config=_gen_config(deep_dive_prompt, model_cfg),
        )
        return json.loads(strip_code_fences(response.text))
    except json.JSONDecodeError:
        warn(f"Failed to parse deep dive JSON for {level1_data.get('episode_title')}")
        warn(f"Response preview: {(response.text or '')[:200]}")
        return None
    except Exception as e:
        warn(f"Deep dive failed for {level1_data.get('episode_title')}: {e}")
        return None


# ---------------------------------------------------------------------------
# Output Formatting — matches JS pipeline exactly
# ---------------------------------------------------------------------------

def _str(v) -> str:
    """Safely stringify a value (handles objects Gemini sometimes returns)."""
    return v if isinstance(v, str) else json.dumps(v)


def _get(obj, key: str, default: str = "?"):
    """Read one field of a model-returned item without trusting its shape.

    Gemini output is not schema-checked: an item can miss a key or be a bare
    string. A bare `item["key"]` raised KeyError on 2026-12-06 and lost the
    whole batch, so every formatter reads through this instead.
    """
    if isinstance(obj, dict):
        v = obj.get(key)
        return default if v is None or v == "" else v
    return default


def _text(obj, *keys: str) -> str:
    """The main text of an item: the item itself if it is a string, else the
    first non-empty key. Empty string means "nothing usable — skip the item"."""
    if isinstance(obj, str):
        return obj.strip()
    for k in keys:
        v = _get(obj, k, "")
        if v:
            return _str(v)
    return ""


def episode_url_of(ep: dict) -> str:
    return ep.get("episode_url") or ep.get("url", "")


def rank_deep_dive_candidates(extractions: list[dict]) -> list[dict]:
    """Deterministically rank HIGH-signal episodes so MAX_DEEP_DIVES picks
    marquee guests and primary launches instead of config scan order."""
    def score(ep: dict) -> int:
        s = 0
        if ep.get("primary_launch") is True:
            s += 4
        if ep.get("marquee_guest") is True:
            s += 4
        gcp = ep.get("gcp_intelligence")
        rel = gcp.get("relevance") if isinstance(gcp, dict) else None
        if rel == "HIGH":
            s += 3
        elif rel == "MEDIUM":
            s += 1
        if len(ep.get("notable_quotes") or []) >= 4:
            s += 1
        if len(ep.get("intent_signals") or []) >= 1:
            s += 1
        return s

    highs = [e for e in (extractions or []) if isinstance(e, dict) and e.get("signal_rating") == "HIGH"]
    # Sort ascending by title, then descending by date, then descending by score (stable sort).
    highs.sort(key=lambda e: str(e.get("episode_title") or ""))
    highs.sort(key=lambda e: str(e.get("date") or ""), reverse=True)
    highs.sort(key=score, reverse=True)
    return highs


def format_episode_entry(ep: dict, dd: dict | None) -> str:
    """One episode's KB entry. Every model-returned item is read through
    _get/_text: a malformed item is skipped or defaulted, never fatal."""
    ep_num = f" {ep['episode_number']}" if ep.get("episode_number") else ""
    flags = []
    if ep.get("marquee_guest") is True:
        flags.append("marquee_guest")
    if ep.get("primary_launch") is True:
        flags.append("primary_launch")
    flag_seg = f' | **Flags:** {", ".join(flags)}' if flags else ""
    event_date = ep.get("event_date")
    event_seg = (
        f" | **Event Date:** {event_date}"
        if isinstance(event_date, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", event_date)
        else ""
    )
    md = f'## {_get(ep, "podcast_name")}{ep_num} ({ep.get("date") or "unknown"}) — "{_get(ep, "episode_title", "Untitled")}"\n'
    md += f'**Source:** [{_get(ep, "podcast_name")} (RSS)]({episode_url_of(ep)})\n'
    # Label MUST match extract-podcasts.js — this stage appends to the same
    # KB file, so two spellings would put two names for one field in one
    # document. See the two-grade comment in extract-podcasts.js.
    md += f'**Duration:** {ep.get("duration_min") or "?"} min | **Editorial Signal:** {ep.get("signal_rating", "?")}{flag_seg}{event_seg}\n\n'

    # Notable Quotes
    md += "### Notable Quotes\n"
    quote_lines = []
    for q in ep.get("notable_quotes") or []:
        text = _text(q, "quote", "text")
        if text:
            quote_lines.append(f'- "{text}" — {_get(q, "speaker")} ({_get(q, "timestamp")})\n')
    md += "".join(quote_lines) or "- No notable quotes extracted\n"

    # Signal Analysis
    md += "\n### Signal Analysis\n"
    for c in ep.get("consensus_signals") or []:
        text = _text(c, "signal")
        if text:
            md += f"- **Consensus:** {text}\n"
    for d in ep.get("debate_points") or []:
        topic = _text(d, "topic")
        if not topic:
            continue
        md += f"- **Debate:** {topic}"
        for pos in _get(d, "positions", []) or []:
            position = _text(pos, "position")
            if position:
                md += f'\n  - {_get(pos, "speaker")}: {position}'
        md += "\n"
    for i in ep.get("intent_signals") or []:
        text = _text(i, "signal")
        if text:
            md += f"- **Intent Signal:** {text}\n"

    gcp = ep.get("gcp_intelligence")
    if isinstance(gcp, dict):
        md += f'- **GCP Relevance:** {gcp.get("relevance", "?")} — {gcp.get("relevance_reason", "")}\n'
        for m in gcp.get("migration_signals") or []:
            md += f"  - Migration: {_str(m)}\n"
        for p in gcp.get("pain_points") or []:
            md += f"  - Pain point: {_str(p)}\n"
        comp = gcp.get("competitive_mentions") or []
        if comp:
            md += f'  - Competitive: {", ".join(_str(c) for c in comp)}\n'
        for b in gcp.get("budget_data") or []:
            md += f"  - Budget: {_str(b)}\n"
        for u in gcp.get("undecided_moments") or []:
            md += f"  - Open decision: {_str(u)}\n"

    # Deep dive
    if isinstance(dd, dict):
        md += "\n### Deep Dive\n\n**Timestamped Segments:**\n"
        for seg in dd.get("timestamped_segments") or []:
            span = f'{_get(seg, "start")}-{_get(seg, "end")}'
            title = _get(seg, "title", "")
            if _get(seg, "signal_level", "") == "LOW":
                md += f"- {span} — {title} (low signal, skip)\n"
                continue
            md += f"- {span} — **{title}**\n"
            exp = _get(seg, "expanded", None)
            if isinstance(exp, dict):
                for q in exp.get("key_quotes") or []:
                    text = _text(q, "quote", "text")
                    if text:
                        md += f'  - {_get(q, "speaker")}: "{text}" ({_get(q, "timestamp")})\n'
                if exp.get("sales_relevance"):
                    md += f'  - Takeaway: {exp["sales_relevance"]}\n'
        names = [n for n in (_text(c, "name") for c in dd.get("companies_products_mentioned") or []) if n]
        if names:
            md += f'\n**Companies/Products Mentioned:** {", ".join(names)}\n'
        number_lines = []
        for n in dd.get("key_numbers") or []:
            figure = _text(n, "figure")
            if figure:
                number_lines.append(
                    f'- "{figure}" — {_get(n, "context", "")} ({_get(n, "speaker")}, {_get(n, "timestamp")})\n'
                )
        if number_lines:
            md += "**Key Numbers:**\n" + "".join(number_lines)

    return md + "\n---\n\n"


def format_knowledge_base_entries(extractions: list[dict], deep_dives: dict[str, dict]) -> str:
    """Format extraction entries as knowledge base markdown. Matches JS formatKnowledgeBase body."""
    order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    sorted_eps = sorted(extractions, key=lambda e: order.get(e.get("signal_rating", "LOW"), 2))

    md = ""
    for ep in sorted_eps:
        # Backstop only: the item-level guards above should make this
        # unreachable. If it fires, one episode is lost, not the batch.
        try:
            md += format_episode_entry(ep, deep_dives.get(episode_url_of(ep)))
        except Exception as e:
            warn(f"Skipped KB entry for {ep.get('episode_title', '?')}: {e}")
    return md


# Kept byte-identical to EMPTY_MARKER in scripts/extract-podcasts.js so one
# regex in generate-briefing.js and signal-digest.js reads every source.
EMPTY_MARKER = "> **Status:** EMPTY — no new items this week."


def format_knowledge_base_header(total: int, high: int, deep_dive_count: int, today: str) -> str:
    """Format the knowledge base file header."""
    empty = f"{EMPTY_MARKER}\n" if total == 0 else ""
    return f"""# Podcast Intelligence Knowledge Base

> **Extracted:** {today}
> **Episodes processed:** {total}
> **HIGH editorial-signal episodes:** {high}
> **Deep dives:** {deep_dive_count}
{empty}
---

"""


def format_organized_table_entries(extractions: list[dict]) -> str:
    """Format table rows for the organized table. Uses [Listen] instead of [Watch] for RSS."""
    md = ""
    n = 1
    for rating in ("HIGH", "MEDIUM", "LOW"):
        for ep in [e for e in extractions if e.get("signal_rating") == rating]:
            name = _get(ep, "podcast_name")
            title = _get(ep, "episode_title", "Untitled")
            duration = ep.get("duration_min") or "?"
            link = f"[Listen]({episode_url_of(ep)})"
            if rating == "LOW":
                md += f"| {n} | {name} | **{title}** | {duration}min | {link} |\n"
            else:
                relevance = _get(ep.get("gcp_intelligence"), "relevance")
                md += f"| {n} | {name} | **{title}** | {duration}min | {relevance} | {link} |\n"
            n += 1
    return md


def format_organized_table_header(total: int, today: str) -> str:
    """Format the organized table file header."""
    return f"""# Podcasts — Organized by Editorial Signal

> **Extracted:** {today}
> **Total episodes:** {total}

---

## HIGH Editorial Signal

| # | Podcast | Episode | Duration | GCP Relevance | Link |
|---|---------|---------|----------|---------------|------|
"""


# ---------------------------------------------------------------------------
# Output Merging
# ---------------------------------------------------------------------------

def merge_raw_json(new_entries: list[dict], today: str) -> None:
    """Merge into podcasts-raw-YYYY-MM-DD.json by episode_url.

    WRITTEN LAST, after the KB and table: this file is what the next run's
    dedup (load_previous_episode_urls) reads, so writing it first meant a crash
    in a later write stranded those episodes for good. Merging by URL (a rerun
    replaces its old entry) keeps a retry from duplicating anything. The
    YouTube stage, which shares this file, does the same by video_id.
    """
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    raw_path = RAW_DIR / f"podcasts-raw-{today}.json"

    existing = []
    if raw_path.exists():
        try:
            existing = json.loads(raw_path.read_text())
        except Exception:
            pass

    new_urls = {e["episode_url"] for e in new_entries if e.get("episode_url")}
    kept = [e for e in existing if e.get("episode_url") not in new_urls]
    replaced = len(existing) - len(kept)

    # Assign IDs continuing from what is kept
    start_id = len(kept) + 1
    for i, entry in enumerate(new_entries):
        entry["id"] = str(start_id + i)

    combined = kept + new_entries
    raw_path.write_text(json.dumps(combined, indent=2), encoding="utf-8")
    log(f"Raw JSON: {raw_path} ({len(new_entries)} new, {replaced} replaced, {len(combined)} total)")


def ensure_knowledge_base_exists(today: str) -> None:
    """Guarantee a fresh KB file even when this stage found nothing.

    The YouTube stage (extract-podcasts.js) writes the same dated file, so if it
    already produced entries we must NOT overwrite them — just touch the file so
    the freshness guard sees this run. Only when no file exists do we create an
    empty one, marked so downstream stages can tell "ran, nothing new" apart
    from "never ran".
    """
    SKILLS_DIR.mkdir(parents=True, exist_ok=True)
    kb_path = SKILLS_DIR / f"podcasts-knowledge-base-{today}.md"
    if kb_path.exists():
        kb_path.touch()
        log(f"Knowledge base: left intact, touched {kb_path}")
    else:
        header = format_knowledge_base_header(0, 0, 0, today)
        kb_path.write_text(header, encoding="utf-8")
        log(f"Knowledge base: wrote empty {kb_path}")


def already_in_file(path: Path, extractions: list[dict]) -> set[str]:
    """Episode URLs from this batch that a file already links to — a rerun
    after a crash between writes must not append them twice."""
    if not path.exists():
        return set()
    text = path.read_text()
    return {u for u in (episode_url_of(e) for e in extractions) if u and f"]({u})" in text}


def merge_knowledge_base(entries_md: str, extractions: list[dict], deep_dives: dict, today: str) -> None:
    """Write or append to podcasts-knowledge-base-YYYY-MM-DD.md.

    Callers pass only episodes not already in the file (see already_in_file)."""
    SKILLS_DIR.mkdir(parents=True, exist_ok=True)
    kb_path = SKILLS_DIR / f"podcasts-knowledge-base-{today}.md"

    if kb_path.exists():
        # Append new entries after existing content
        existing = kb_path.read_text()
        kb_path.write_text(existing + entries_md, encoding="utf-8")
        log(f"Knowledge base: appended to {kb_path}")
    else:
        high_count = sum(1 for e in extractions if e.get("signal_rating") == "HIGH")
        header = format_knowledge_base_header(len(extractions), high_count, len(deep_dives), today)
        kb_path.write_text(header + entries_md, encoding="utf-8")
        log(f"Knowledge base: created {kb_path}")


def merge_organized_table(table_rows: str, extractions: list[dict], today: str) -> None:
    """Write or append to podcasts-organized-YYYY-MM-DD.md."""
    SKILLS_DIR.mkdir(parents=True, exist_ok=True)
    org_path = SKILLS_DIR / f"podcasts-organized-{today}.md"

    if org_path.exists():
        # Append rows to existing table
        existing = org_path.read_text()
        kb_path_content = existing.rstrip() + "\n" + table_rows
        org_path.write_text(kb_path_content, encoding="utf-8")
        log(f"Organized table: appended to {org_path}")
    else:
        header = format_organized_table_header(len(extractions), today)
        org_path.write_text(header + table_rows, encoding="utf-8")
        log(f"Organized table: created {org_path}")


def write_outputs(extractions: list[dict], deep_dives: dict, raw_entries: list[dict], today: str) -> None:
    """Write the three dated files in a crash-safe order: KB, then table, then
    raw JSON LAST (it drives next run's dedup). Each file skips episodes it
    already holds, so rerunning after a crash between writes is safe."""
    kb_path = SKILLS_DIR / f"podcasts-knowledge-base-{today}.md"
    org_path = SKILLS_DIR / f"podcasts-organized-{today}.md"

    in_kb = already_in_file(kb_path, extractions)
    kb_eps = [e for e in extractions if episode_url_of(e) not in in_kb]
    if in_kb:
        log(f"Knowledge base: {len(in_kb)} episode(s) already present, not re-appended")
    if kb_eps:
        merge_knowledge_base(format_knowledge_base_entries(kb_eps, deep_dives), kb_eps, deep_dives, today)
    else:
        ensure_knowledge_base_exists(today)

    in_table = already_in_file(org_path, extractions)
    table_eps = [e for e in extractions if episode_url_of(e) not in in_table]
    if table_eps:
        merge_organized_table(format_organized_table_entries(table_eps), table_eps, today)

    merge_raw_json(raw_entries, today)


# ---------------------------------------------------------------------------
# Per-episode cache (checkpoint)
# ---------------------------------------------------------------------------

def cache_path(episode_url: str) -> Path:
    return CACHE_DIR / f"{hashlib.sha1(episode_url.encode()).hexdigest()}.json"


def load_cached(episode_url: str) -> dict:
    """The saved {transcript, extraction, deep_dive} for an episode, or {}."""
    path = cache_path(episode_url)
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text())
    except Exception as e:
        warn(f"Unreadable cache file {path.name}, ignoring it: {e}")
        return {}


def save_cached(episode_url: str, **fields) -> None:
    """Merge fields into an episode's cache file. A cache write failure is
    logged, never fatal: the cache only saves time."""
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        data = load_cached(episode_url)
        data.update(fields, episode_url=episode_url)
        cache_path(episode_url).write_text(json.dumps(data), encoding="utf-8")
    except Exception as e:
        warn(f"Could not write cache for {episode_url}: {e}")


def prune_cache(max_age_days: int = CACHE_MAX_AGE_DAYS) -> None:
    if not CACHE_DIR.exists():
        return
    cutoff = time.time() - max_age_days * 86400
    removed = 0
    for f in CACHE_DIR.glob("*.json"):
        try:
            if f.stat().st_mtime < cutoff:
                f.unlink()
                removed += 1
        except Exception:
            pass
    if removed:
        log(f"Cache: pruned {removed} file(s) older than {max_age_days} days")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    api_key = os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        print("ERROR: GOOGLE_API_KEY not set.", file=sys.stderr)
        sys.exit(1)

    today = datetime.now().strftime("%Y-%m-%d")
    l1_cfg = load_model_config("extractL1")
    l2_cfg = load_model_config("extractL2")
    log("=== RSS Podcast Intelligence Extraction ===")
    log(f"Date: {today}, looking back {LOOKBACK_DAYS} days")
    log(f"Models: L1={l1_cfg['model']} ({l1_cfg['thinking_level'] or 'none'}), L2={l2_cfg['model']} ({l2_cfg['thinking_level'] or 'none'})")

    # Load config
    podcasts = load_config()
    log(f"Enabled RSS podcasts: {len(podcasts)}")
    if not podcasts:
        log("No enabled RSS podcasts found. Exiting.")
        return

    # Load prompts
    l1_prompt = L1_PROMPT_PATH.read_text()
    l2_prompt = L2_PROMPT_PATH.read_text()

    # Load previous episode URLs for dedup
    previous_urls = load_previous_episode_urls()
    log(f"Previously extracted episode URLs: {len(previous_urls)}")

    # Initialize Gemini client
    from google import genai
    client = genai.Client(api_key=api_key)

    # Collect episodes from all RSS feeds
    all_episodes: list[tuple[dict, dict]] = []  # (podcast_config, episode)
    for podcast in podcasts:
        log(f"Scanning {podcast['name']}...")
        episodes = fetch_recent_episodes(podcast)
        new_episodes = [ep for ep in episodes if ep["episode_url"] not in previous_urls]
        log(f"  Found {len(episodes)} recent, {len(new_episodes)} new")
        for ep in new_episodes:
            all_episodes.append((podcast, ep))

    log(f"Total new episodes to process: {len(all_episodes)}")
    if not all_episodes:
        # A quiet week is a successful run with nothing in it. The freshness
        # guard (check_kb_fresh in generate-weekly.sh) proves an extractor ran
        # by the KB file's mtime, so returning without writing looks identical
        # to a crash and blocks the whole pipeline — which is what happened on
        # 2026-08-02. Always leave a fresh file behind.
        ensure_knowledge_base_exists(today)
        log("No new episodes found.")
        return

    # Process each episode
    extractions: list[dict] = []
    transcripts: dict[str, str] = {}  # episode_url -> transcript

    prune_cache()
    for podcast, episode in all_episodes:
        try:
            log(f"Processing: {podcast['name']} — \"{episode['title']}\"")
            cached = load_cached(episode["episode_url"])
            if cached.get("transcript") and cached.get("extraction"):
                log("  From cache (transcript + extraction saved by an earlier run)")
                transcripts[episode["episode_url"]] = cached["transcript"]
                extractions.append(cached["extraction"])
                continue

            # Get transcript
            transcript: str | None = cached.get("transcript")
            has_speaker_labels = bool(podcast.get("transcriptUrl"))

            if transcript:
                log("  Transcript from cache")
            elif podcast.get("textFeed"):
                # Text feed (Stratechery): the article body IS the transcript.
                # Nothing to download or transcribe.
                transcript = episode.get("body")
                has_speaker_labels = False
            elif podcast.get("transcriptUrl"):
                # Acquired.fm path: scrape transcript from website
                log(f"  Scraping transcript from {episode['episode_url']}...")
                transcript = scrape_acquired_transcript(episode["episode_url"])
                has_speaker_labels = True
            else:
                # Generic RSS: download MP3 + mlx-whisper
                if not episode.get("mp3_url"):
                    warn(f"  No MP3 URL found for {episode['title']}. Skipping.")
                    continue
                transcript = transcribe_mp3(episode["mp3_url"], podcast["name"], episode["title"])
                has_speaker_labels = False

            if not transcript or len(transcript) < 100:
                warn(f"  Transcript too short or missing for {episode['title']}. Skipping.")
                continue

            transcripts[episode["episode_url"]] = transcript
            save_cached(episode["episode_url"], transcript=transcript)

            # L1 extraction via Gemini
            extraction = extract_intelligence(client, l1_prompt, podcast, episode, transcript, has_speaker_labels)
            if extraction:
                # Ensure required fields from our metadata
                extraction["episode_url"] = episode["episode_url"]
                extraction["podcast_name"] = extraction.get("podcast_name") or podcast["name"]
                extraction["url"] = extraction.get("url") or episode["episode_url"]
                extraction["duration_min"] = extraction.get("duration_min") or episode.get("duration_min")
                extraction["date"] = extraction.get("date") or episode.get("date")
                extraction["episode_title"] = extraction.get("episode_title") or episode.get("title")
                extractions.append(extraction)
                save_cached(episode["episode_url"], extraction=extraction)
                log(f"  Signal: {extraction.get('signal_rating')} | Quotes: {len(extraction.get('notable_quotes') or [])}")
            else:
                warn(f"  Extraction returned no result for {episode['title']}")

            # Rate limit
            time.sleep(GEMINI_DELAY_SEC)
        except Exception as e:
            warn(f"Failed to process {podcast['name']} — {episode.get('title', '?')}: {e}")
            continue

    if not extractions:
        log("No extractions produced. Exiting.")
        return

    # Deep dives for HIGH episodes (ranked deterministically, max MAX_DEEP_DIVES)
    high_episodes = rank_deep_dive_candidates(extractions)[:MAX_DEEP_DIVES]
    deep_dives: dict[str, dict] = {}
    for ep in high_episodes:
        ep_url = ep.get("episode_url") or ep.get("url", "")
        log(f"Deep dive: {ep['podcast_name']} — \"{ep.get('episode_title', '')}\"")
        cached_dd = load_cached(ep_url).get("deep_dive")
        if cached_dd:
            deep_dives[ep_url] = cached_dd
            log("  Deep dive from cache")
            continue
        transcript = transcripts.get(ep_url)
        if not transcript:
            continue
        dd = deep_dive(client, l2_prompt, ep, transcript)
        if dd:
            deep_dives[ep_url] = dd
            save_cached(ep_url, deep_dive=dd)
            log(f"  Segments: {len(dd.get('timestamped_segments') or [])}")
        time.sleep(GEMINI_DELAY_SEC)

    # Build raw JSON entries
    raw_entries = []
    for ep in extractions:
        ep_url = ep.get("episode_url") or ep.get("url", "")
        raw_entries.append({
            "id": "0",  # Will be reassigned in merge_raw_json
            "source": "podcast-rss",
            "video_id": None,
            "episode_url": ep_url,
            "podcast_name": ep.get("podcast_name"),
            "episode_title": ep.get("episode_title"),
            "episode_number": ep.get("episode_number"),
            "date": ep.get("date"),
            "url": ep_url,
            "duration_min": ep.get("duration_min"),
            "signal_rating": ep.get("signal_rating"),
            "signal_rating_reason": ep.get("signal_rating_reason"),
            "marquee_guest": ep.get("marquee_guest") is True,
            "primary_launch": ep.get("primary_launch") is True,
            "event_date": ep.get("event_date"),
            "notable_quotes": ep.get("notable_quotes"),
            "consensus_signals": ep.get("consensus_signals"),
            "debate_points": ep.get("debate_points"),
            "intent_signals": ep.get("intent_signals"),
            "gcp_intelligence": ep.get("gcp_intelligence"),
            "companies_mentioned": ep.get("companies_mentioned"),
            "topics": ep.get("topics"),
            "deep_dive": deep_dives.get(ep_url),
            "extracted_at": datetime.now(timezone.utc).isoformat(),
        })

    write_outputs(extractions, deep_dives, raw_entries, today)

    # Summary
    log("")
    log("=== RSS Extraction Complete ===")
    log(f"Episodes processed: {len(extractions)}")
    log(f"HIGH signal: {sum(1 for e in extractions if e.get('signal_rating') == 'HIGH')}")
    log(f"MEDIUM signal: {sum(1 for e in extractions if e.get('signal_rating') == 'MEDIUM')}")
    log(f"LOW signal: {sum(1 for e in extractions if e.get('signal_rating') == 'LOW')}")
    log(f"Deep dives: {len(deep_dives)}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"[rss-podcasts] Fatal error: {e}", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)
    finally:
        # Downloaded MP3s are deleted per episode; this clears anything a
        # crash left behind (it used to be removed only on success).
        if TMP_DIR.exists():
            shutil.rmtree(TMP_DIR, ignore_errors=True)
