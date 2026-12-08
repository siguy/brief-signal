# Source-stage crash safety + retry (planned 2026-12-07)

## Why
On 2026-12-06 Stage 3b (RSS podcasts) crashed on a `KeyError: 'quote'` while
formatting the KB, after ~50 min of downloads and whisper transcription. Every
extraction was held in memory, so all 15 episodes (6 HIGH) were lost. The
pipeline logged "Stage 3b failed… Continuing", the freshness gate passed
(YouTube writes the same KB file), and the PR body raised no alert. On
2026-09-20 a transient `claude -p` error killed Stages 1–2 the same way. A
single retry would have saved both runs.

## Plan (revised after /plan-review, 2026-12-08)
### A. Crash fix — guard every item, not just deep dives (extract-rss-podcasts.py)
- [ ] Keep the `.get()` fix already on `fix/rss-deep-dive-quote-key`
- [ ] Guard per ITEM everywhere the formatter indexes model output: L1
      `notable_quotes` (:400), consensus/debate/intent lists, companies,
      `key_numbers`, and the organized table (:487-497). A bad quote is
      skipped; a missing field gets a default. Never drop a whole episode
      over one bad item.
- [ ] Backfill `episode_title` from RSS metadata next to the other backfills (:691-696)
- [ ] Per-episode try/except as a backstop only (logs the episode it skipped)
- [ ] Test `scripts/extract-rss-podcasts.test.py` (load via importlib, since the
      filename has hyphens): a bad L1 quote, bad deep-dive quote, missing
      segment title and missing episode_title all still produce every
      episode in the KB and the table. Wire it into `npm test` (package.json:23)

### B. Save progress and write in a safe order (extract-rss-podcasts.py)
- [ ] Cache each episode's `{transcript, extraction}` to
      `~/info-agg/prompts/rss-cache/<sha1(episode_url)>.json` (keyed by
      episode, NOT by date, so a Monday rerun of a Sunday run still hits it).
      Reuse on start; prune files older than 21 days
- [ ] Reorder the writes: KB and organized table FIRST, raw JSON LAST. Today
      raw JSON goes first (:763), so a crash after it makes every rerun skip
      those episodes as "already extracted"
- [ ] Make reruns idempotent: merge raw JSON by `episode_url` (replace, don't
      append), and don't append a KB entry whose episode URL is already in
      today's KB (mirrors extract-podcasts.js writeOutputs)
- [ ] Clean TMP_DIR in a `finally`, not only on success
- [ ] Output-dir overrides via env (`RSS_RAW_DIR`, `RSS_SKILLS_DIR`) so tests
      and verification never write the live files
- [ ] Test: warm cache → zero transcribe calls; rerun after a simulated crash
      between KB and raw → no duplicate KB entries, no stranded episodes

### C. Retry + loud alert (generate-weekly.sh)
- [ ] `run_stage <id> <label> <dir> <cmd…>` helper: cd, run, retry once after
      `RETRY_WAIT` seconds (default 60, 0 in tests). On second failure, write
      `scripts/logs/stage-status-<date>/<id>.failed`. Status FILES, not a
      variable: 3a and 3b run in background subshells, where a variable is lost
- [ ] Stages 1b, 2, 3a, 3b, 3c use it. Stage 1 (bookmarks) retries ONLY if no
      `bookmarks-raw-<today>.json` exists yet; if the raw file exists, mark it
      failed with "rebuild the KB from today's raw file" (fetch dedups against raw
      files, so a blind retry writes an empty KB — the 2026-07-06 trap)
- [ ] After `wait`, the parent reads the status dir: one ⚠️ line per failed
      stage in SOURCE_ALERTS, and a "⚠ PARTIAL — " prefix on BOTH PR_TITLE
      branches (:574 lineup-gate and :597 normal)
- [ ] Tests in generate-weekly.test.sh with `RETRY_WAIT=0`: fail-once →
      retried, no status file; fail-twice → status file, run continues
      (sentinel); a stage run in a background subshell still produces the
      alert and title prefix; Stage 1 with today's raw file present → no retry

### D. Fix-and-redraft when a stage fails twice (scheduled task prompt)
- [ ] Add to STEP 1 of ~/.claude/scheduled-tasks/brief-signal-weekly-pipeline/SKILL.md:
      if the PR is PARTIAL (or any `stage-status-<date>/*.failed`), find the cause,
      fix it on a branch, rerun only that stage (cache makes 3b fast), then
      redraft Stage 4 from an edited lineup and list where every HIGH episode
      landed. Change via the scheduled-tasks tool, with Simon's OK

### E. Ship
- [ ] `npm test` green (existing 31 shell tests + new ones)
- [ ] Verification: run 3b with `RSS_RAW_DIR`/`RSS_SKILLS_DIR` pointed at a scratch
      folder (cold, ~50 min, run in the background), then rerun it: second run
      must make zero whisper calls and add zero duplicates
- [ ] One PR from `fix/rss-deep-dive-quote-key`, squash merge, fast-forward local
      main before Sunday 2026-12-13 9 PM

## Not in scope (next, per Simon's ranking)
- Lint rule: every URL must appear in the week's KBs (token-stripped match)
- Signal digest: normalize tokenized URLs, fix "0 bookmarks", put uncited HIGH
  podcast/RSS episodes at the top of the PR

## Plan Review — 2026-12-08
VERDICT: READY (after the revisions above)
Biggest risk: retry/alert silently missing the background stages (3a/3b); now handled by status files plus a test of the background path.
Reviewers: me, a fresh Claude subagent, Gemini 4 Neon (Medium) via Antigravity. All three independently found the subshell and write-order problems.
Changes made:
- FALSE fact fixed: raw JSON is written BEFORE the KB today (:763); plan now reorders and merges by episode_url
- Status files replace a FAILED_STAGES variable (background subshells drop variables)
- Stage 1 never blind-retries once today's raw bookmarks file exists (dedup trap)
- Guards per item (L1 quotes, organized-table episode_title, etc.), not per episode
- Cache keyed by episode URL, not date; pruned at 21 days
- No live "dry run": env overrides for the output dirs; verify against a scratch folder
- Both PR_TITLE branches get the PARTIAL prefix
- New section D: the Sunday session fixes, reruns the stage and redrafts when a stage fails twice (the original "ensure we rerun" ask)
Deferred: link-vs-KB lint rule and signal-digest cleanup (next PR, per Simon's ranking)
Open questions: Simon's OK to edit the scheduled-task prompt (section D)

---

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

---

# Weekly pipeline run — Edition for 2026-09-21 (manual, run Tue 2026-09-22)

## Context
Sunday 2026-09-20 cron run failed: Stages 1 (bookmarks) and 2 (playlist) both
died with `API Error: Connection closed mid-response` from `claude -p`; the run
was then terminated before the freshness gate. Podcast KB for 2026-09-20 exists
(20 episodes, 1 HIGH) but no briefing, branch, or PR was produced.
`claude -p` re-verified working 2026-09-22 — the failure was transient, not auth.

## Plan
- [x] Re-run `scripts/generate-weekly.sh` with `MONDAY_DATE=2026-09-21`
- [x] Stage 1/1b: X bookmarks + linked-article enrichment
- [x] Stage 2: YouTube playlist (14-day window)
- [x] Stage 3a/3b/3c: YouTube podcasts, RSS podcasts, lab news
- [x] Freshness gate: all three KBs written after pipeline start
- [x] Stage 4: lineup + draft (Gemini), images, critique, lint, one repair pass
- [x] Stage 5: commit, push `briefing/2026-09-21`, open PR
- [x] Verify PR body has themes, braid ledger, critique, signal digest
- [x] Report to Simon for editorial review

## Review
Ran clean end to end in ~22 min (07:28–07:50). All three stages that failed
Sunday succeeded: 181 new bookmarks, 35 podcast episodes (4 HIGH, 3 deep dives),
8 RSS episodes. Freshness gate passed on all four KBs; playbook 58 days old.

Edition #31 — "Frontier Pacing, The 1/20th Replication Wedge, and The KV Cache
Memory Wall", 1,734 words. PR #152 on `briefing/2026-09-21`.

Post-run fixes (commit 413a504): the one-shot repair left Our Play at 214/200,
trimmed to 200; fixed the Agent Platform first-mention naming rule the linter
does not cover. Lint now clean.

Open for editorial review (critique hard failures, not auto-fixed):
- "1/20th" appears 7x and "71%" 4x — violates the no-repeated-stats rule
- Big Picture Story 3 has no "Your angle" block despite Our Play motion #3
  anchoring to it

Standing issue: the YouTube playlist source is dormant — 0 new videos in 14
days, newest upload 2026-07-13. Stage 2 wrote a fresh empty KB so the gate
passed, but the edition braided from 2 sources, not 3.
