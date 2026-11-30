# URL provenance lint + RSS episode links (2026-11-30)

## Context
Edition #41 draft (PR #219) cited Scott Wu / Invest Like the Best EP.502 as
`https://www.joincolossus.com/episodes/invest-like-the-best-scott-wu`. No KB
contained that URL: the RSS feed item has no `<link>` (only the MP3 enclosure),
so the KB wrote `[Invest Like the Best (RSS)]()` and Stage 4b invented a link.
The lint only checks URL *shape*; the repair guard only blocks URLs *the repair*
adds. Nothing checked that a draft URL came from the week's sources.

## Plan
- [x] lint-briefing.js: `checkUrlProvenance(md, kbs)` — HARD fail on any http(s)
      URL in the briefing body not found in the week's KBs (bookmarks, playlist,
      podcasts, labnews). Normalize: drop query/fragment (Stratechery
      access_token, `&t=`), keep YouTube `v=`, youtu.be → youtube.com, www./mobile.,
      twitter.com → x.com, trailing slash/punctuation.
- [x] "Week's KBs" = files whose filename date is within 7 days before the
      briefing date to 3 days after (UTC skew, late manual runs). Union of all, so split-date podcast
      KBs both count. No KBs found → WARN (historical re-lints), never silent.
- [x] main() loads KBs and passes them; `lint(md)` without KBs skips the check
      (unit tests), `lint(md, { kbs })` runs it. repair-briefing.js passes KBs too.
- [x] extract-rss-podcasts.py: `get_episode_url(entry)` — `<link>` → alternate
      link → permalink guid → enclosure MP3 URL → "".
- [x] KB writer + table: no empty `()` — plain text "(no episode link in feed)".
- [x] Tests: lint-briefing.test.js cases; new scripts/extract-rss-podcasts.test.py,
      wired into `npm test`.
- [x] Verify against real past editions (false-positive scan) and the #219 draft.

## Review
Done. Lint `[url-provenance]` + RSS `get_episode_url()` / `source_link()`, prompt line,
repair pass wired to the KBs. `npm test` green (42 lint tests, new RSS test file).
Back-test: original #219 draft → exactly 1 failure (the Colossus link). 9 past
editions → 5 untraced generator links (10-12 ×2, 11-02 ×3) + 3 hand-added
primary-source links in 11-23; no other hits. Live feed confirmed EP.502 has no
<link> (MP3 enclosure only); EP.501/500 do.
Open: the 5 untraced published links are unverified (may or may not resolve).
