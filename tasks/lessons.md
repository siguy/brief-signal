# Brief Signal — Lessons

Specific rules to prevent repeating mistakes. Review at the start of each session.

## Briefing editing

- **Never delete a specific factual claim as a "hallucination" without verifying it.**
  In Edition #18 I removed "Google paying SpaceX ~$920M/mo for NVIDIA GPUs," assuming
  it was a generator error because "SpaceX doesn't sell GPUs." It was true. Rule: if a
  sourced claim looks wrong, **flag it for Simon to verify and keep it (softened if
  needed) — do not silently delete it.** Only remove a claim if I can positively show
  it's false.

- **Simon's documented preferences override the automated critique.** The critique
  flagged "Where the GCP opportunity is" blocks in The Big Picture as a hard failure,
  but `feedback_angle_structure_for_sales` (Simon's standing rule) requires them. Follow
  the memory, and surface the conflict rather than obeying the critique blindly.

- **Don't write GCP's competitive position as a strawman.** I framed Seller's Edge as
  "sell certainty, not capacity / stop competing on cluster size." Simon corrected
  (2026-06-15): reps were never competing on raw cluster size. The real levers are
  **availability/capacity, price, flexibility, and ease of use** — availability IS a
  legitimate lever. The banned move is the raw-capacity *overclaim*, not competing on
  capacity at all. When writing sales framing, describe how GCP actually competes, not a
  caricature to knock down.

- **Single-source news is a review risk, not a publish blocker.** When a headline story
  rests on one source (e.g. AI Daily Brief for the Fable 5 government shutdown), add any
  independent corroboration available in the other KBs and explicitly flag the core claim
  for Simon to verify before merge.

### Feedback from Edition #22 review (2026-07-20)

- **Before locking story selection, scan the podcast KB's HIGH-signal AND deep-dive episodes for major
  model releases — don't let the bookmark-lead theme crowd out a bigger podcast-sourced story.** Edition
  #22 led with Inkling (bookmark-driven) and *missed Kimi K3 entirely*, even though the podcast KB had a
  full deep-dive episode ("Is Kimi K3 Really Fable Class?") on it. Kimi K3 — the first open model to top
  *every* proprietary model on a real benchmark (Vercel) — was the sharper story. Simon: *"are these truly
  the biggest stories right now? What about the recent Kimi release? how can we miss that?"* **Rule:** a
  major frontier/open model release (new SOTA, first-to-beat-proprietary, big benchmark movement) is almost
  always a lead candidate. `grep -i` the podcast + bookmark KBs for model names (Kimi/Moonshot, Qwen, GLM,
  DeepSeek, Llama, Gemini, GPT, Claude/Fable, Grok, Inkling, etc.) and check the deep-dive episodes before
  finalizing the lineup.
- **Related releases belong in ONE story, not scattered or dropped.** Simon: *"how is the kimi story not
  part of the thinking machines situation? It is related."* Inkling (US open) + Kimi K3 (China open) are the
  same "open weights surge" beat — merge them and use the tension (Inkling pitched escaping Chinese open
  weights; Kimi K3 shows those weights just leapfrogged the frontier). When two items share a thesis, one
  synthesized story beats two thin ones.
- **A Founder Watch item is a short story with NO "Your angle with founders" block.** Simon moved Curative
  from Big Picture to Founder Watch: *"Curative — is a shorter founder watch story — cut the Your angle with
  founders."* Big Picture stories get the full angle treatment; Founder Watch is a tight 3–5 sentence
  vignette (what happened + why founders care), no angle block. Pair thematically-linked founder stories
  (Replit + Curative = both "self-driving company / SaaS-replacement").
- **"Our Play" must be strong AND short — one sharp framing + a few concrete GCP motions, not two padded
  sub-sections.** Simon: *"Our play is very weak. Need to strengthen and shorten that."* Each bullet names a
  specific play (e.g. "Lead with Model Garden, not a single model"), the actual product surface, and the
  seller motion. Cut generic capability lists and anything that risks a capacity/energy overclaim.

### Feedback from Edition #21 review (2026-07-06)

- **Not every Big Picture story earns a "Your angle with founders" block — only ones with genuine
  seller relevance.** Simon on the nuclear/energy story: *"we dont sell power. there is no 'power
  angle' with founders. This is important market information, but you need to decide if there is any
  relevance for the story to a cloud hyperscaler OR a seller at a frontier AI lab. There is not here
  therefore you should [not] have this 'Your angle with founders'. Remember this!"* **The test:**
  before writing an angle block, ask whether a GCP hyperscaler rep OR a frontier-lab seller can
  actually *do* something with this story in a founder meeting. If it's important context but there's
  no seller play (energy/power supply is the canonical example — neither a cloud nor a lab sells
  power), keep the story as market context and DROP the angle block entirely. Never manufacture a
  founder angle just to fill the template. Composes with [[feedback_angle_structure_for_sales]]
  (which governs the angle's structure *when there is one*). See
  [[feedback_angle_only_when_seller_relevant]].

- **Cut interesting-but-not-actionable stories on review.** Simon removed "Prompting Fable 5" and the
  YC "40-year-old solo founder / Ploy" item — both engaging, neither giving a GCP seller something to
  use. Reinforces the Edition #20 rule below about demoting/cutting pure-trend items.

- **Verify video/source IDs — the podcast KB can transpose them.** The No Priors Valor Atomics episode
  was stored as `5Xvbq_zvO4Q` (all thumbnails 404); the real ID is `5Xvbq_zvOQ4` (last 3 chars
  transposed). That broke every citation link in the story AND the OG image. `yt-dlp "ytsearch:<title>"`
  recovers the real ID. When an OG image falls back to a placeholder, the underlying source link is
  probably dead too — fix both, don't just swap the image.

### Feedback from Edition #20 review (2026-06-29) — the recurring failure modes

Simon's point-by-point review exposed the same root problem repeatedly: **content that
doesn't survive the "what does this actually mean / why are we saying this?" test.**
Concrete rules:

- **Never name a specific GCP product or SKU to sound concrete unless you can justify
  why THAT one and why it's relevant.** The generator reached for "Cloud TPU v5e/A3 VMs"
  repeatedly — Simon: "Why are you talking about the fifth generation of TPUs here and
  throughout? Not exactly relevant." Naming a specific generation/SKU you can't defend
  reads as filler and is often wrong or off-strategy. Default to the strategic play;
  only name a product when the source or the customer's actual situation makes it the
  obvious fit. See [[feedback_no_unjustified_product_specificity]].

- **Every founder-facing question must be answerable BY the founder and about decisions
  THEY control.** Banned: asking a startup founder about supply-chain dynamics they don't
  influence — "how many GPUs short are you next quarter?", "what's your strategy for
  securing scarce HBM?" Founders don't buy HBM or allocate GPU fabs. Ask about what they
  decide: model strategy, cost/burn, capacity commitments, where their context lives.
  See [[feedback_founder_question_quality]].

- **One question = one idea.** Don't mash two unrelated asks together (token-spend-as-%-
  of-budget AND GPU shortage in one breath). Pick the sharper one.

- **No undefined jargon or cutesy coinages.** "Slack scar tissue" meant nothing to Simon.
  Say the plain thing: the undocumented decisions, exceptions, and tribal knowledge living
  in chat history. Extends [[feedback_sales_grade_concreteness]].

- **Define every acronym on first use.** "HBM" must be spelled out (High Bandwidth Memory)
  the first time it appears. Don't write "HBM memory" (redundant).

- **Verify implausible/garbled claims against the KB before shipping; fix from source or
  cut — don't ship nonsense.** "GLM 5.2 surpassed GPT-5.4 in every Gemini model" was a
  generation error (no "GPT-5.4" in the source). Real claim: GLM 5.2 surpasses Google's
  Gemini models in specific areas, top open-weight score, trails Claude Opus 4.8 by <1pt,
  ~85% cheaper than GPT 5.5. (Companion to the hallucination rule above — that one says
  don't delete true claims; this one says don't ship garbled ones, fix them from source.)

- **Cut low-value tack-on CTAs.** Generic "Conversation starter:" lines and the "Try This
  Week" share-prompt add no signal — Simon removed them. If a section needs a prompt, it
  must be specific and earn its place.

- **"Our Play" must give concrete GCP execution detail — HOW you'd actually build/run it —
  not market-reaction quotes.** Worse, the FOMO/20VC "verticalize and own our infra to
  avoid paying AWS/Google Cloud" quote argued AGAINST using cloud, undercutting the pitch.
  Cut market-reaction tangents; spend the words on the architecture and the motion.
  See [[feedback_our_play_execution_detail]].

- **Cut sections that don't earn their length — especially dev-trend stories with no
  seller action.** Simon cut the whole "Spaghetti Code / Meta-Cognition" Builder's Corner
  item ("doesn't add to this one, and it's already long") and demoted "Continual Learning
  & KV Cache" to a one-line Quick Hit. Dev-workflow/research-trend stories are interesting
  but often give a GCP rep nothing to *use* in a founder meeting. Default: lead with
  seller-actionable stories; demote or cut pure-trend items, and a long edition is a signal
  to trim, not to keep everything. Reinforces [[feedback_edition_story_selection_and_framing]].

## Pipeline

- **The freshness gate false-positives on Monday manual runs.** When the Sunday auto-run
  already extracted everything and Monday finds nothing new, the bookmark/playlist KBs
  carry Sunday's date and the mtime-based gate flags them as stale. They're current. Run
  Stage 4+ by hand (see `feedback_pipeline_empty_playlist_manual_run`). Possible real fix:
  compare KB mtime to the *last edition's* date, not this run's start.

- **The two podcast stages write different-dated KB files and only one reaches the briefing.**
  `extract-podcasts.js` (YouTube) names its KB with the **UTC** date
  (`getTodayDate()` = `new Date().toISOString()`), while `extract-rss-podcasts.py` (RSS)
  uses the **local** date (`datetime.now()`). The RSS script is *designed to append to the
  same-dated file the YouTube stage created* (it checks `if kb_path.exists(): append`), so
  on the same date they merge into one combined `podcasts-knowledge-base-<date>.md`. But the
  Sunday 9 PM launchd run is always past midnight UTC, so YouTube writes `<Monday>.md` and
  RSS writes `<Sunday>.md` — two separate files. `generate-briefing.js` reads only the
  single newest-by-mtime podcasts file, so whichever stage finishes LAST wins and the other
  podcast source is silently dropped. Seen 2026-06-28: YouTube (26 eps, 8 HIGH, 3 deep
  dives) was dropped in favor of the RSS-only file. **Workaround for a run:** merge the two
  files into the newest one before generating (append RSS episode bodies onto the YouTube
  KB, move the standalone RSS file aside). **Durable fix:** make both scripts compute the
  date the same way — change `extract-podcasts.js` `getTodayDate()` to use the LOCAL date so
  it matches the RSS script, so they always converge on one file. (Flag to Simon before
  changing pipeline code.)

- **The bookmark KB was truncating full post text and never reading linked articles.**
  Fixed 2026-06-15: `scripts/enrich-bookmarks.py` fetches linked-article bodies; the
  `extract-bookmarks` skill now forbids truncation and requires surfacing
  `external_content`. See `project_bookmark_article_enrichment` in memory.

- **Commits must use the GitHub noreply email or pushes are rejected.** The repo had
  no local git identity, so manual commits fell back to `simon.brief@gmail.com` and
  GitHub rejected the push ("email privacy restrictions"). Use
  `1133450+siguy@users.noreply.github.com` for author + committer. Fixed 2026-06-22 by
  setting `git config user.email` locally in the repo; if it recurs, amend with
  `git -c user.email=<noreply> commit --amend --reset-author --no-edit`.

- **Expired Claude CLI OAuth silently kills Stages 1 & 2 (bookmarks + playlist).**
  Both stages run `claude -p "Run /extract-..."`. The headless CLI uses the OAuth
  token in the macOS Keychain (`Claude Code-credentials`), and when it expires
  `claude -p` returns `401 Invalid authentication credentials` and the stages log a
  WARN and continue — so the run looks healthy until the freshness gate fails on two
  sources. Seen 2026-06-28: token expired 2026-06-22 and headless mode did not
  auto-refresh. **Fix (only Simon can do):** re-login from an interactive terminal
  (`claude` → `/login`). **Workaround for a given run:** these extractions don't need
  `claude -p` — run the `/extract-bookmarks` and `/extract-playlist` skills as Agent
  subagents inside an already-authenticated session (they just call
  `fetch-bookmarks.py` / `yt-dlp` + format the KB), then finish Stage 4+ by hand.
  Check token expiry with: `security find-generic-password -s "Claude Code-credentials" -w`.

- **`npm run audio:generate` writes the MP3 but does NOT commit or PR it.** The script
  lives only on the `audio/<date>` branch (audio:pr returns you to main after creating
  it). To generate the MP3: checkout `audio/<date>`, `source .env`, run
  `npm run audio:generate`, then commit + push the `.mp3` onto that same branch so it
  joins the existing audio PR. Merging that PR ships script + MP3 and the new `.mp3`
  triggers the subscriber email.

- **"GEAP" is retired — use "Agent Platform" everywhere (2026-07-20).** Root cause of the
  recurring "Jeep" bug: `scripts/audio-script-prompt.md` *explicitly instructed* the model to
  render GEAP as "Jeep" ("how it's pronounced internally"), which shipped again in #22 until
  caught in proofread. Simon's durable fix: drop the acronym. Convention — briefing text: first
  mention "Gemini Enterprise Agent Platform (FKA Vertex AI)", then "Agent Platform"; audio: first
  mention "the Gemini Enterprise Agent Platform", then "the Agent Platform" (fully spoken). Never
  "GEAP," never "Jeep." (Published editions #5–#22 keep "GEAP" as shipped history.)

- **Still: proofread every audio script for acronym mispronunciations before `audio:generate`.**
  The TTS reads verbatim; spell ambiguous acronyms letter-by-letter (A-I, H-B-M, L-L-M, G-C-P) and
  scan for the week's brand/product names.

- **A thin-bookmark week is a red flag to check the raw JSON, NOT proof the week was quiet.**
  `fetch-bookmarks.py` dedups against the last `DEDUP_WEEKS=4` of `bookmarks-raw-*.json` files.
  If a prior run (e.g. Sunday's cron) fetched the week's bookmarks into `bookmarks-raw-<date>.json`
  but the KB-markdown build step failed (so no `bookmarks-knowledge-base-<date>.md` was written),
  the NEXT fetch sees all those entries as dupes and reports "New bookmarks: 2" — silently masking
  ~100 stranded entries. Seen 2026-07-06: 107 new bookmarks (06-29→07-05), including the **Alex
  Karp / Palantir "alpha transfer" sovereignty cluster that was THE lead story**, sat unused in
  `bookmarks-raw-2026-07-05.json` while I built the KB from today's 2-entry fetch and shipped a
  draft that buried the story. Simon caught it. **Rules:** (1) When bookmarks look implausibly thin,
  `ls -lt ~/info-agg/prompts/bookmarks-raw-*.json` and inspect the most recent file's entry count
  and date span before trusting "N new." (2) Rebuild the KB from whichever raw file actually holds
  the week's entries (filter to the current-week date window), not just today's fetch output.
  (3) Durable fix worth doing: make Stage 1 fail loudly when a raw file has fresh entries but no
  same-week KB markdown exists. See [[feedback_bookmark_dedup_masks_failed_kb_build]].

- **The GitHub Pages deploy flakes intermittently — re-running is safe and won't double-email.**
  Seen twice on 2026-07-06: the "Deploy to GitHub Pages" workflow built a valid artifact but the
  deploy step failed with `syncing_files → ##[error]Deployment failed, try again later.` (a
  GitHub-side transient, not a build break). Fix: `gh run rerun <id>` and re-watch. **Safe because
  the "Notify subscribers via Buttondown" step is idempotent** — `scripts/send-email.js` calls
  `alreadySent(title)` and skips if an email for that edition already exists in Buttondown, so a
  re-run does NOT send a second subscriber email. (Confirmed: the failed run sent email id
  `db717f9f`; the rerun's notify step found it and skipped.) Note the notify step is NOT gated on
  deploy success, so the email can go out even if the Pages deploy step later fails — a failed
  deploy still means subscribers were emailed; just re-run the deploy to get the site live.

- **Merged fixes to extraction scripts don't take effect until the cron machine's local
  `main` is fast-forwarded.** Stages 1–3 (bookmarks/playlist/podcasts) run from whatever is
  checked out in the working copy — the `git pull origin main` only happens later, inside
  Stage 4. Seen 2026-07-06: PR #55's podcast-date fix (align to local date) was merged to
  origin but the local `main` was 2 commits behind, so the Sunday 07-05 cron still ran the
  old UTC-dated `extract-podcasts.js` and the podcast KBs diverged again (07-05 RSS vs 07-06
  YouTube), needing a manual merge. Fixed for next run by fast-forwarding local main. **Rule:**
  before relying on a merged pipeline fix, confirm the pipeline machine's `main` is in sync
  with origin (`git rev-list --left-right --count main...origin/main` → `0  0`). Consider
  moving the `git pull` to the very top of `generate-weekly.sh`, before Stages 1–3.

- **`generate-briefing.js` (gemini-2.5-flash) can emit the whole briefing 2–3× in one
  response — a runaway repetition loop.** Seen 2026-07-20 (Edition #22): the model produced a
  complete briefing (frontmatter → body → `*Sources:*` line) and then RESTARTED from `---`
  frontmatter twice more, yielding a 5,518-word file with every `## ` heading appearing 3×. The
  script does no post-processing (`stripCodeFences` only) so the loop lands verbatim in
  `content/briefings/<date>.md`. **Detection:** after Stage 4, `grep -c '^## TLDR'` should be 1;
  a word count >~2,800 or repeated headings = a loop. **Fix for a run:** the FIRST copy is a
  complete, valid briefing — truncate the file to end at the first `*Sources: ...*` line (delete
  the restarted `---` frontmatter and everything after). Then re-run critique. **Durable fix
  (DONE 2026-07-20):** `truncateRepetition()` in `generate-briefing.js` runs right after
  `stripCodeFences` — it anchors on the first `*Sources:*` line and, if a second `^---\ntitle:`
  block or a duplicate `## TLDR` heading appears after it, truncates to that line (inclusive) and
  logs a WARN with pre/post word counts (visible in the run log). Wired in before `writeFileSync`
  so generate-weekly.sh's snapshot/critique stages run on the cleaned output. Covered by
  `scripts/generate-briefing.test.js` (`npm test`). No `maxOutputTokens` cap was added —
  gemini-2.5-flash's thinking tokens share that budget, so a tight cap risks starving a real
  briefing; the text-guard is the durable fix.

- **`fetch-bookmarks.py` "New bookmarks: N" is the WHOLE-account not-recently-seen count, NOT
  this week's count.** Seen 2026-07-20: reported 2,292 "new" — it pulls the entire bookmark list
  and only dedups against the last 4 weeks of raw JSON, so N ≈ everything older than the raw-file
  history. The actual weekly set comes from filtering the raw by the `date` field at KB-build time
  (74 of 2,292 fell in the 2-week window). Don't mistake a big N for a big week; always date-filter.

- **`extract-podcasts.js` / `extract-rss-podcasts.py` `LOOKBACK_DAYS` is now env-overridable
  (default 7).** For gap-recovery (a skipped week) run both with `LOOKBACK_DAYS=14` so the podcast
  pull covers the full span. Change was minimal + backward-compatible; left uncommitted 2026-07-20
  pending Simon's review.

### From the repair-loop live test (2026-07-26)

- **An LLM repair pass asked to fix a broken URL will fabricate a plausible one.**
  In the isolated live test, Gemini was told to fix `status/...` and minted a
  syntactically-valid fake tweet ID that sailed through the linter. Rule: any
  automated rewrite step must carry a deterministic fabrication guard — the
  repaired text may never contain a URL that wasn't in the input (removing
  links is fine; minting them is not). Enforced in scripts/repair-briefing.js;
  prompt instructions alone are not sufficient (belt AND suspenders — the
  guard rejects the repair even if the instruction is ignored).
- **Live-test LLM-calling code in an isolated sandbox before wiring it into the
  unattended pipeline.** Unit tests with fixtures could never have caught the
  URL fabrication — only a real model call did. Same lesson as the PR #68
  fence-stripping bug: the failure modes worth catching live in real responses.

### From Edition #23 post-publish fixes (2026-07-27)

- **A silent fallback that fabricates a stand-in artifact is a failure-masking
  device.** fetch-og's placeholder wrote SVG markup into the .jpg path when a
  fetch failed — the file "existed," nothing complained, and the live site
  served a broken image. Rule: fallbacks must fail loudly (stderr + missing
  artifact that a check catches), and validation must check artifact CONTENTS
  (magic bytes, size), never just existence. Same family as the URL-fabrication
  lesson: the system must make failure visible, not paper over it.
- **Never feed disk-level failures to an LLM repair pass.** An image-file
  failure fed to the repair model invites it to "fix" the text by deleting the
  image reference. Failures are routed by what can fix them: text failures →
  repair pass; file failures → surfaced for humans/scripts.
- **Audio-script proofread must verify speaker attributions, not just
  pronunciation.** The generated script called Lin Qiao a "venture capitalist"
  (KB shows an operator) and assigned an unsourced pronoun. Rule: before
  audio:generate, check every named person's title/role against the KB and
  drop any pronoun the sources don't establish.
- **Check for a `require.main` guard before require()-ing a script to test
  it.** Loading fetch-og.js for a smoke test executed its full main pass
  (harmless only because every image already existed). Test guarded modules
  via require; unguarded scripts via a stub or subprocess.

### From Edition #28 feedback (2026-08-31)

- **A safety-incident story must concede that prevention is not purchasable.**
  The Emergent Swarm angle closed on a "Where GCP wins" line that implied
  gVisor + Cloud Run Sandboxes + Model Armor + SCC would have stopped what
  happened inside OpenAI. They would not: sandboxes bound *code execution*,
  not the shared write surfaces agents coordinate over, and Model Armor is a
  content filter that cannot flag two agents talking in ordinary English.
  Worse, the story's own thesis was that prompt-level guardrails failed — then
  the GCP answer led with a prompt filter. Rule: when the story is a
  containment or oversight failure, obligation 1 is to state plainly what no
  vendor sells (prevention), and the sellable claim is **blast radius and
  evidence** — scoped per-agent identity, kernel-isolated execution, and
  cross-agent activity landing somewhere a human can find it. Naming a limit
  out loud ("Model Armor won't catch this one") is what makes the rest
  credible to the security engineer in the room.
- **Frontier-lab incidents need a bridge to the founder's actual stack.** As
  written, a rep reads "three swarms breached Hugging Face" and thinks "my
  founder isn't running swarms." The mechanism is the portable part: an
  "improvised message board" is an ordinary shared write surface, and two
  agents with write access to the same bucket have the same channel. State
  the mechanism, not just the headline.
- **Two angle bullets listing the same controls is one bullet.** Obligations 2
  and 3 had collapsed into near-duplicate checklists (isolation, inline
  inspection, per-agent identity appeared in both). Obligation 2 is
  *diagnostic questions about their architecture*; obligation 3 is *named
  products against those exact failures*. If bullet 3 restates bullet 2 as
  nouns, the block is one bullet short of its job.
- **A Big Picture story with no TLDR bullet, while a Quick Hit has one, is
  backwards.** Edition #28 promoted the a16z token-volume Quick Hit to the
  TLDR and left the compute-bubble story — a full section — unrepresented.
  The TLDR cap is a hard 4-5 bullets, so the fix is a swap, not a sixth
  bullet: Big Picture stories get first claim on TLDR slots.

  The durable fix landed in `scripts/briefing-prompt.md` ("Concede what
  nobody sells" + a Quality Checklist item), not just here.
- **The same overclaim will be sitting in Our Play.** Fixing the angle block is
  half the job: Edition #28's Our Play repeated the exact failure one section
  later — a *Signal* saying agents "bypass prompt-level safety instructions"
  answered by a *Why GCP wins* leading with Model Armor, a prompt-level filter.
  It also omitted per-agent identity entirely, which the revised angle calls
  the control that actually bites. Rule: when an angle block changes, re-read
  the Our Play motion that traces to the same story and make the two agree on
  which control leads.
- **Unverified isolation adjectives are how product claims drift.** Our Play
  described Cloud Run Sandboxes as "hardware-isolated." Nothing supports that —
  the edition's own source calls them "lightweight execution boundaries," the
  angle says gVisor (a userspace kernel, i.e. software isolation), and
  "microVM" belongs to the *different* product in motion 3, Cloud Run
  Instances. No prior edition had ever used the phrase. Rule: isolation-level
  adjectives (hardware-isolated, kernel-level, microVM) are product claims and
  need the playbook or a KB source behind them; when unsure, name the
  mechanism (gVisor) rather than grading its strength.
- **Our Play must not re-ask the angle's question.** Motion 1 asked "if your
  model provider restricts API access next month, how long does migration
  take?" — the story's angle had already left behind a sharper version of the
  same question 80 lines earlier. Our Play's job is the *execution* the answer
  implies (mark every hard-coded provider on the whiteboard; the count is the
  migration estimate), not the question again.
- **A teach that cites two prior teaches and then restates them is a repeat.**
  Edition #28's Seller's Edge opened "Edition #19 taught intelligence-per-dollar
  vs dollars-per-outcome, Edition #23 established the invoice is an
  architecture decision" — then taught *cost per completed outcome beats
  price-per-input-token*, which is #19, via *retry loops burn the margin*,
  which is #23. A fresh worked example and a new acronym do not make a teach
  new. The continuity rule ("Edition #19 taught X; this week adds Y") is a
  requirement to add Y, and the citation makes the repeat easier to miss, not
  harder. Rule: before writing, state in one sentence what this teach knows
  that no teach in the ledger does. If that sentence is hard to write, pick a
  different teach.
- **Do not coin an acronym that collides with an established one.** "Total
  Cost of Outcome (TCO)" — a rep says "TCO" in a meeting and the founder hears
  Total Cost of Ownership. Worse than an undefined acronym, because both sides
  think they understood each other.

### From Edition #30 feedback (2026-09-14)

- **A competitor product launch in a story needs the playbook's counterpart in
  Our Play — or an explicit "we have no equivalent".** Story 3 cited OpenAI's
  Agents API launch (managed long-running agents on the Codex harness). Our Play
  answered with a Cloud Run motion that misdescribed gVisor as a microVM; when
  that was cut, the story was left with no GCP reply at all — and the playbook
  had the analogue (Agent Runtime, FKA Agent Engine: managed runtime, Sessions,
  Memory Bank, evals, on a model-agnostic ADK) two lines away. Simon caught it
  after merge. Rule: for every competitor product named in a Big Picture story,
  grep the playbook for the counterpart *before* drafting Our Play; name it with
  its honest edge (here: model-agnostic harness vs. a lab's harness and models),
  or state out loud that GCP has no equivalent. Cutting a bad motion is not the
  fix — replacing it with the grounded one is.
- **Redrafting in a worktree silently loses the playbook.** `content/gcp-playbook.md`
  is gitignored, so a linked worktree has no copy and `readGcpPlaybook()`
  returned `""` without a word. The first redraft named "Gemini 1.5 Flash" and
  "Gemma 2". Rule: before any `npm run redraft` outside the main checkout,
  `ls content/gcp-playbook.md` — copy it in if missing (PR #147 adds a loud
  warning, but the copy is still manual).
- **Anthropic lab-news dates are sitemap `lastmod`, not publish dates.** A
  site-wide re-deploy (Sept 9–10) stamped 133 archive posts as "this week";
  none were. The real date is on the page in a `body-3 agate` div. Rule: never
  cite an Anthropic lab-news item without checking the page date; durable fix
  is to read it in `fetch-lab-news.js` (still open).

## Working method

Derived from the GSI Signal planning sessions (2026-09-07/08), where a six-persona
review, a coverage audit and five research agents were mostly spent catching my own
unchecked assertions.

- **Verify anything checkable before asserting it — the information is usually
  local and free.** I scoped a back-test to the week a mock edition *covered*
  while it cited reporting three weeks earlier; the citation dates were a
  ten-second grep away, and getting it wrong meant the validation could never have
  run. I claimed `signal-digest.js` would surface gate failures and
  `critique-briefing.js` would keep working, with the repo cloned on disk and both
  claims false. I put Sharp Tech in a "free" tier when the registry I had already
  read flags Stratechery — the same subscription — as paywalled. Rule: **if a fact
  is in a file I can open, open it before writing it down.** If I can't verify it,
  write "unverified" or leave it out — never a plausible-looking value.

- **Research the ground truth before designing on top of it.** I designed a
  five-layer pipeline and a scoring rubric before knowing what sources existed.
  The research, run afterwards, found the source list had *zero primary sources* —
  all journalism, no filings or official data — and that SEC EDGAR alone covers
  five of nine topics. That is an architectural input, not a detail. Rule:
  **sources research comes before pipeline design, not after.**

- **A test built from the same sample that calibrated it cannot fail.** I proposed
  validating a relevance rubric against the hand-written edition whose stories had
  supplied the rubric's own top-score examples. Rule: **hand-written editions are
  smoke tests. The real gate is a held-out period, hand-selected before any
  scoring runs.**

- **Don't poll a static PR.** I ran eight scheduled check-ins on a docs PR with no
  CI, all finding nothing, while narrating each one. Rule: **the webhook
  subscription already covers real events.** Schedule check-ins only where
  something can actually change on its own — red CI, a moving base branch.

- **Batch corrections; don't narrate every intermediate result.** Five research
  agents produced five progress reports when one document was asked for. Rule:
  **wait for the set, deliver once.** Same for PR descriptions — update after the
  work lands, not between each commit.

- **The lead doctrine scored "seller-actionability" with no idea what sellers are
  measured on.** Edition #36 led with an agent-runtime story and filed the Black
  October security surge as context, while OpenAI's arrival in Model Garden was
  cut, both squarely on the team's Q4 priorities. Rule: **story selection reads
  content/seller-priorities.md; a security incident cluster is never
  "context-only"; the PR body reports per-priority coverage, honest gaps included.**

- **A narrow grep is not proof a quote is fabricated.** I deleted Evan Conrad's
  real "$11 or $15 an hour" line as unsourced because my search pattern missed it.
  Rule: **before calling a claim unsourced, search loose patterns (numbers alone,
  key nouns) across the KB AND the .vtt transcript.** KB timestamps also drift 1-5
  minutes from the transcript: take timestamps from the .vtt, not the KB.

- **I re-ran last week's story as this week's.** The recut's commit story opened on
  Jassy's "sold out" line, which Edition #35 had already led with (via Horowitz).
  Rule: **before finalizing any Big Picture story, grep the previous edition for
  its key names and numbers; a carried-over fact opens as "last edition X, this
  week Y" and the story stands on what is new.**

- **I wrote a security angle without Wiz, which Google owns.** The PHP2Shell post
  named Wiz Research as co-discoverer and listed Wiz detection and free WizOS
  images, yet the angle led with Cloud Armor alone. Rule: **security angles lead
  with Google's strongest owned asset in the source (Wiz, Mandiant), and the
  playbook needs Wiz facts so Stage 4b can do this unprompted.**

### From the 2026-11-01 pre-run check

- **"Going dark" must be verified with `yt-dlp` upload dates, never with aggregator
  pages or WebSearch.** The 2026-11-01 bimonthly review disabled Dwarkesh Podcast as
  dormant since July; `yt-dlp --playlist-end 3 --skip-download --print "%(upload_date)s"`
  on the channel showed uploads on Oct 22, 29 and 30. Use the full (non-flat) extract —
  `--flat-playlist` prints `NA` for dates. A review run without network access must
  say "unverified", not "disable".
- **A channel that 404s every week is a renamed/moved channel, not a quiet one.**
  `@WeightsBiases` had 404'd on every run since at least 2026-10-25 and nobody noticed
  because the WARN scrolls past. Gradient Dissent now lives on `@CoreWeaveYT`. When a
  handle 404s, `ytsearch` the show name and follow the `channel_url`.
- **Subscriber RSS URLs carry the subscriber's token: `rssUrlEnv` in config, URL only in
  `.env`.** Stratechery's main feed is full article text (no audio) — `textFeed: true`
  uses the body as the transcript, with a 3,000-char floor to drop video stubs.
- **The playlist skill needs the same `en-orig` caption fix the podcast extractor got.**
  Fixes to one YouTube extractor should be checked against the other (`extract-podcasts.js`
  in the repo vs `~/.claude/skills/extract-playlist/SKILL.md` outside it).
- **The repair pass must only act on deterministic lint, never on the LLM critique.**
  generate-weekly.sh documented this on 2026-08-03, but repair-briefing.js kept reading
  critique-<date>.json. On 2026-10-25 the critique demanded a third angle block; the
  repair added it; the re-lint then failed on "3 angle blocks" and "1713 words" — both
  created by the repair. Post-repair critique failures are a different, subjective set
  every week (lead-in diversity, "four obligations"), so they cannot be "fixed" by a
  rewrite anyway. Fixed 2026-11-01 (repair = lint-only). If a critique rule is truly
  mechanical (repeated stat, duplicate lead-in word), port it into lint-briefing.js.

### From the fact-check build (2026-11-09)

- **A KB line in quotation marks is not a quote.** "Key Numbers" lines look like
  `- "$20 to $40+" — … (Speaker, 23:00)` but the extractor wrote them; Lemkin's
  "$20 to $40" and the "40 out of 41" figure lived only there. Rule: **only
  Notable Quotes, deep-dive `Speaker: "…"` lines, post bodies and lab-news bodies
  count as evidence (scripts/sources.js); everything else is summary.**
- **Never let an LLM vouch; let it point.** The wording check asks the model for
  the source passage behind a phrase, and code checks the passage exists. When
  the model was allowed to flag whole clauses it called 34 phrases unsupported,
  most of them supported, and the repair deleted ~250 true words. Rule: **scope
  an LLM check to what it judges reliably (short titles, scope words, status
  verbs), and make every finding carry evidence code can confirm.**
- **Compare a draft to itself with units.** A repaired TLDR's "40 ballot
  measures" passed because the body had "$40/user/month". Rule: **draft-vs-draft
  number comparisons match value AND unit ($, %, x); only draft-vs-source is
  lenient on "$" (speakers say "40 bucks").**
- **Order rewrites so the fact pass is last.** The whole-document structural
  repair, run after the paragraph fact repair, trimmed Swyx's re-credit off a
  Quick Hit. Rule: **structure first, facts second, deterministic cuts third.**
- **Node's fetch dies at 300 s.** One batched Gemini call with HIGH thinking
  failed "fetch failed" at exactly 5:01. Rule: **split model work into small
  parallel calls with one retry; never one big call near five minutes.**
- **`String.replace(str, replacement)` expands `$1`/`$&` in the replacement.**
  Briefing text is full of dollar amounts. Rule: **splice draft text with
  `replace(x, () => y)`, never a bare replacement string.**

### From Edition #38 feedback (2026-11-09)

- **A lead that lists isn't a lead.** Story 1 put Antigravity, DeepSeek, Lemkin,
  Daytona and Masad side by side with no stated theme or "what moved." Rule:
  **the first two sentences of every Big Picture story name the arc it advances
  and what changed this week; every source after that is a step in the argument.**
- **No story without implications.** The data-center story had no "so what"
  for Google Cloud or startups, and Simon asked whether it was even the most
  important. Rule: **every story ends with what it means for GCP and for the
  founder, even when there's no angle block; if there's nothing to say, demote it.**
- **Name and show appear once.** "Nathan Labenz … on *The Cognitive Revolution*
  [Nathan Labenz on The Cognitive Revolution (…)]". Rule: **when the prose
  credits the speaker and show, the link wraps the show name; the label never
  repeats them.**
- **Plays must be runnable.** "Put a 90-day block beside the neocloud quote"
  was real (calendar-mode reservations) but unexplained and capacity-flavored.
  Rule: **each play says who it's for and names a step that exists, in plain
  words.**

## 2026-11-23 — Scheduled run left mechanical failures for Simon
- **Mistake:** The Sunday run opened PR #212 with 4 lint/critique hard failures still open and reported them as a punch list, because the task prompt said "open the PR" and nothing about fixing.
- **Rule:** A briefing PR is not done until lint has 0 HARD, critique passes (house-style false positives overruled and noted), the source-fidelity pass is done (podcast claims vs speaker quotes, bookmark cites vs post text, product claims vs playbook) and Simon has been emailed the PR + review page. The scheduled task prompt now encodes this (STEPS 3-5).
- **Also:** The critique is non-deterministic and finds new things each run. Loop it (up to 5 rounds) instead of trusting one pass.

## 2026-12-07 — Edition #42 feedback: decode, don't collage
- **Mistake:** Story 3 was a chain of quotes (Friedman, Babuschkin, Socher, Katz, Dell, Sacks) with no stated argument; Sacks's FLOP-threshold point had nothing to do with the thesis.
- **Rule:** Every Big Picture story opens with a one- or two-sentence **"The read:"**: what is happening and what it changes for a seller, written as a smart buyer who tracks the market would say it. Every quote after that must serve the read. If a quote needs its own paragraph to make sense, it belongs in another story or is cut.
- **Mistake:** Story 2 named "Nitro Zero Operator Access" and quoted "No other cloud provider has this capability" without saying what it is.
- **Rule:** Any competitor claim gets one plain sentence on what it does (an analogy is fine) and one sentence on where Google matches it or doesn't, checked against first-party docs. A product name the reader can't picture is not information.
- **Mistake:** The Quick Hit said "Google out-spent Anthropic on OpenRouter." The post said *users spent more on Google's models* than on Anthropic's, on one day.
- **Rule:** When a headline compresses a stat, keep the subject (who spent), the object (on what) and the time window (one day). Read the source sentence again before shortening it.
- **Mistake:** Our Play said "Ask for the AWS bundle quote." AWS sells no single bundle: Ergo is open weights, Bedrock is per token, Trainium is per hour, AI Factories is a separate on-prem deal.
- **Rule:** Never invent a commercial mechanism (a quote, bundle, SKU or contract) a rival doesn't publish. Name the real pieces the founder would buy.
- **Mistake:** Execution plays were packed into one sentence with steps missing ("Start with one block... move to a commitment...").
- **Rule:** A multi-step play is a numbered list: why the step comes first, what the product does in plain words, any gate (allowlist, account team), the price signal. Concise, but no skipped steps.

## 2026-12-07 — Draft shipped without most of the week's RSS/podcast signal
- **Mistake:** After the Stage 3b crash was fixed and Stage 4 re-run, I shipped the redraft because Stage 4 had *read* all 49 episodes. Its lineup still left out 6 of 10 HIGH episodes (Garman/re:Invent, AI Factories, River AI, Socher, Dell). Simon: "rerun this with all of the podcasts and rss. there's important stuff in there."
- **Rule:** Feeding a source to Stage 4 is not the same as covering it. Before the PR goes to Simon, list every HIGH podcast/RSS episode (`awk` on "Editorial Signal:** HIGH") and say where each one landed, or why it was cut. If major ones are missing, hand-edit `drafts/<date>-lineup.md` and run `npm run redraft`. A blind rerun re-picks the same lineup.
- **Also:** Redrafts invent Stratechery slugs. The KB URL is `?access_token=` plus a JWT whose `ent.uri` holds the real `stratechery.com/?p=NNNNN`. Decode that and link it, and never commit the token.

## 2026-12-07 — Skipped /plan-review before asking Simon to approve a plan
- **Mistake:** Wrote the crash-safety plan and asked Simon "go ahead?" without running `/plan-review`. The review then found a false fact (raw JSON is written BEFORE the KB, not after), a design flaw that would have silenced the exact failing stage (status kept in a variable inside background subshells), and a retry that would recreate the bookmark-dedup trap.
- **Rule:** Every written plan gets `/plan-review` BEFORE it goes to Simon for approval. Never ask "approve this plan?" on an unreviewed plan.
- **Also:** the skill's Gemini model ID had gone stale (`gemini-4-argon-medium` no longer exists in Antigravity); now `gemini-4-neon-medium`. If agy says "invalid model selection", the call never ran, so one retry with a listed model doesn't count against the two-call limit.

## 2026-12-08 — Merged a PR that broke every deploy
- **Mistake:** #226 added a Python test importing `feedparser`. It passed on Simon's Mac, so I merged it; the GitHub Pages runner has no Python packages, `npm test` failed there, and the next deploy (the Edition 42 audio) never built. Earlier the same day #224's deploy had also failed (a GitHub-side glitch) and I reported "merged" without checking.
- **Rule:** "Merged" is not "live." After every merge to main, watch the Deploy to GitHub Pages run to success and fetch the live page before reporting done.
- **Rule:** A new Python test must pass under `python3 -S <test>` (standard library only; the runner installs only npm packages). Hiding just the imports you know about is not enough: #229 hid feedparser/requests and missed a lazy `from google import genai` inside main(). Stub them in the test or import them lazily in the script, as `fetch-bookmarks.test.py` does for twikit.
