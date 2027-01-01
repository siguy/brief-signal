#!/usr/bin/env node

/**
 * Tests for the repetition-loop guard in generate-briefing.js.
 *
 * Run: node scripts/generate-briefing.test.js
 * (Plain Node assertions — no test framework dependency.)
 */

const assert = require("assert");
const {
  truncateRepetition,
  countWords,
  readThemeRegistry,
  readSellerPriorities,
  activePriorities,
  extractProposedThemes,
  lineupTask,
  stripLineupFences,
  stripRegistryFooter,
  parseArgs,
  targetDateFromLineup,
  isEmptyKb,
  toKbRecord,
  buildStage4aPayload,
  buildStage4bPayload,
} = require("./generate-briefing.js");

// One complete, well-formed briefing copy: frontmatter -> body -> Sources line.
const ONE_COPY = `---
title: "The Signal, Edition #22"
edition: 22
date: 2026-07-20
---

## TLDR

- **Hook one:** something happened.
- **Hook two:** something else happened.

## The Big Picture

Body paragraph goes here with real content.

## Our Play

How to execute on GCP.

*Sources: bookmarks, playlist, podcasts*`;

// Catch per-test so one failure does not abort the file. Previously an assert
// threw straight out of the module: Node printed one stack trace and every
// later test was skipped, so you fixed failures one run at a time. The exit
// code was always correct — the summary line below is simply never reached on
// a throw — but seeing one failure when there are five is its own bug.
// Same shape as signal-digest.test.js.
let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    process.exitCode = 1;
  }
}

// 1. The real failure mode: three concatenated copies -> collapse to one.
test("triple-repeated briefing truncates to a single copy", () => {
  const runaway = [ONE_COPY, ONE_COPY, ONE_COPY].join("\n\n");
  const cleaned = truncateRepetition(runaway);

  assert.strictEqual(
    (cleaned.match(/^---\s*\r?\ntitle:/gm) || []).length,
    1,
    "should keep exactly one frontmatter block"
  );
  assert.strictEqual(
    (cleaned.match(/^##\s+TLDR\b/gim) || []).length,
    1,
    "should keep exactly one TLDR heading"
  );
  assert.strictEqual(
    (cleaned.match(/^\*Sources:/gm) || []).length,
    1,
    "should keep exactly one Sources line"
  );
  assert.ok(
    cleaned.trimEnd().endsWith("*Sources: bookmarks, playlist, podcasts*"),
    "output should end at the first Sources line"
  );
  assert.ok(
    countWords(cleaned) < countWords(runaway),
    "cleaned output should be shorter than the runaway"
  );
});

// 2. A legitimate single-copy briefing is returned untouched.
test("single-copy briefing is left unchanged", () => {
  assert.strictEqual(truncateRepetition(ONE_COPY), ONE_COPY);
});

// 3. Duplication signalled only by a repeated TLDR (no second frontmatter).
test("duplicate ## TLDR after Sources triggers truncation", () => {
  const looped =
    ONE_COPY + "\n\n## TLDR\n\n- **Hook:** repeated body with no frontmatter.\n";
  const cleaned = truncateRepetition(looped);
  assert.strictEqual((cleaned.match(/^##\s+TLDR\b/gim) || []).length, 1);
  assert.ok(cleaned.trimEnd().endsWith("*Sources: bookmarks, playlist, podcasts*"));
});

// 4. No Sources line at all -> nothing to anchor on, return as-is (don't crash).
test("text without a Sources line is returned unchanged", () => {
  const noSources = "---\ntitle: \"x\"\n---\n\n## TLDR\n\n- a\n";
  assert.strictEqual(truncateRepetition(noSources), noSources);
});

// --- Theme registry wiring (content/themes.md) ---------------------------

test("readThemeRegistry reads the real content/themes.md", () => {
  const registry = readThemeRegistry();
  assert.ok(registry.length > 0, "expected non-empty registry content");
  assert.ok(/^##\s+/m.test(registry), "expected at least one theme heading");
});

// --- Seller priorities (content/seller-priorities.md, gitignored) ---------

test("readSellerPriorities returns a string whether or not the local file exists", () => {
  // Gitignored, so CI and fresh clones have no file: it must degrade to "" with
  // a warning, never throw and take the whole Stage 4 run down with it.
  assert.strictEqual(typeof readSellerPriorities(), "string");
});

test("activePriorities drops priorities on and after their Expires date", () => {
  const text = "# Q4\nExpires: 2027-01-01\n\n1. **Security**";
  assert.strictEqual(activePriorities(text, "2026-12-31"), text);
  assert.strictEqual(activePriorities(text, "2027-01-01"), "");
  assert.strictEqual(activePriorities(text, "2027-03-02"), "");
});

test("activePriorities keeps a file with no Expires line", () => {
  assert.strictEqual(activePriorities("1. **Security**", "2030-01-01"), "1. **Security**");
});

test("activePriorities parses mid-line Review by date in top header block", () => {
  const text =
    "# Seller Priorities — Q4 2026\n\n" +
    "Set: 2026-10-26. Review by: 2027-01-05 (start of Q1).\n\n" +
    "## Priorities\n1. **Security**";
  assert.strictEqual(activePriorities(text, "2027-01-04"), text);
  assert.strictEqual(activePriorities(text, "2027-01-05"), "");
  assert.strictEqual(activePriorities(text, "2027-02-01"), "");
});

test("activePriorities parses mid-line Expires date in top header block", () => {
  const text = "# Q4\n\nSet: 2026-10-26. Expires: 2027-01-05.\n\n## Priorities\n1. **Security**";
  assert.strictEqual(activePriorities(text, "2027-01-04"), text);
  assert.strictEqual(activePriorities(text, "2027-01-05"), "");
});

test("activePriorities prefers Expires over Review by when both appear in header", () => {
  const text = "# Q4\nReview by: 2027-01-01. Expires: 2027-02-01.\n\n## Priorities\n1. **Security**";
  assert.strictEqual(activePriorities(text, "2027-01-15"), text);
  assert.strictEqual(activePriorities(text, "2027-02-01"), "");
});

test("activePriorities ignores Expires / Review by in body prose and HTML comments", () => {
  const text =
    "# Q4\n<!-- Example: Expires: 2020-01-01 -->\n\n" +
    "## Priorities\n1. **Contracts**: note Expires: 2020-01-01 and Review by: 2020-01-01.\n";
  assert.strictEqual(activePriorities(text, "2027-01-05"), text);
});

test("lineupTask asks for per-story priority fit and an honest coverage report", () => {
  const task = lineupTask(36);
  assert.ok(task.includes("priority fit:"), "missing per-story 'priority fit' field");
  assert.ok(task.includes("**Priority coverage:**"), "missing coverage block (lineup-digest.js parses this exact heading)");
  assert.ok(task.includes("NO FRESH SIGNAL this week"), "missing the honest-gap wording the digest flags");
  assert.ok(task.includes("No priorities provided this run"), "missing the skip when no priorities were injected");
});

test("lineupTask includes theme-tagging and fenced registry instructions", () => {
  const task = lineupTask(23);
  assert.ok(task.includes("advances:"), "missing per-candidate 'advances' field");
  assert.ok(task.includes("NEW THREAD"), "missing NEW THREAD flag option");
  assert.ok(
    task.includes("Proposed registry update"),
    "missing proposed-update section"
  );
  assert.ok(
    task.includes("```themes-proposed"),
    "missing themes-proposed fence instruction"
  );
  assert.ok(
    task.includes("No registry provided this run"),
    "missing the conditional skip when no registry was injected"
  );
  assert.ok(
    task.includes("not just the theme entries") &&
      task.includes("trailing notes/appendix section"),
    "missing the instruction to reproduce non-theme sections verbatim " +
      "(regression: a live dry run showed the model dropping a trailing " +
      "'Notes & open judgment calls' section, reading 'every existing theme' too narrowly)"
  );
});

test("extractProposedThemes pulls the fenced block on the happy path", () => {
  const sample =
    "## Proposed Lineup\n...\n\n**Proposed registry update:** stuff\n\n" +
    "**Full proposed registry:**\n\n```themes-proposed\n" +
    "<!-- PROPOSED -->\n## Compute Scarcity\n- Status: active\n```\n";
  const extracted = extractProposedThemes(sample);
  assert.ok(extracted.includes("Compute Scarcity"));
});

test("extractProposedThemes tolerates trailing whitespace after the fence tag", () => {
  const sample =
    "```themes-proposed   \n<!-- PROPOSED -->\n## Compute Scarcity\n- Status: active\n```";
  assert.ok(extractProposedThemes(sample).includes("Compute Scarcity"));
});

test("extractProposedThemes returns empty string when the fence is missing", () => {
  assert.strictEqual(extractProposedThemes("no fence here at all"), "");
});

test("extractProposedThemes returns empty string when the fence is unclosed", () => {
  assert.strictEqual(
    extractProposedThemes("```themes-proposed\n## Some Theme\nno closing fence"),
    ""
  );
});

test("extractProposedThemes returns empty string for content with no theme heading", () => {
  const sample = "```themes-proposed\n<!-- PROPOSED -->\nsome text, no heading\n```\n";
  assert.strictEqual(extractProposedThemes(sample), "");
});

test("draft-facing lineup excludes the registry block (Stage 4b never sees it)", () => {
  const lineup =
    "## Proposed Lineup — Edition #23\n\n**The Big Picture:**\n1. **Some Story**\n" +
    "   - advances: Compute Scarcity\n\n**Quick Hits (3-6 candidates):**\n- item — source\n\n" +
    "**Model-release coverage self-check:** none\n\n" +
    "**Proposed registry update:** Compute Scarcity — moved to: X.\n\n" +
    "**Full proposed registry:**\n\n```themes-proposed\n<!-- PROPOSED -->\n" +
    "## Compute Scarcity\n- Status: active\n```";

  // Mirrors the transform applied in main() before building Stage 4b's userMessage.
  const lineupForDraft = lineup
    .replace(/\n\*\*Proposed registry update:\*\*[\s\S]*$/, "")
    .trimEnd();

  assert.ok(
    !lineupForDraft.includes("themes-proposed"),
    "registry fence leaked into the draft-facing lineup"
  );
  assert.ok(
    !lineupForDraft.includes("Proposed registry update"),
    "registry update summary leaked into the draft-facing lineup"
  );
  assert.ok(
    lineupForDraft.includes("Model-release coverage self-check"),
    "legitimate lineup content was over-trimmed"
  );
  assert.ok(lineupForDraft.includes("Quick Hits"), "Quick Hits section was lost");
  assert.ok(lineup.includes("themes-proposed"), "sanity: original lineup keeps the fence");
});

test("stripLineupFences preserves the internal themes-proposed fence (regression from a live dry run)", () => {
  // Reproduces a real failure observed in an isolated live dry run against
  // gemini-2.5-flash: the raw lineup response ends in our own internal fence,
  // and the OLD stripCodeFences(rawLineup) call silently ate its closing ```
  // (trailing-fence regex is anchored to end-of-string), leaving the saved
  // {today}-lineup.md file with a dangling/unterminated code block.
  const rawLineup =
    "## Proposed Lineup\n...\n\n**Proposed registry update:** stuff\n\n" +
    "**Full proposed registry:**\n\n```themes-proposed\n" +
    "<!-- PROPOSED -->\n## Compute Scarcity\n- Status: active\n```";
  const result = stripLineupFences(rawLineup);
  assert.ok(result.endsWith("```"), "closing fence should survive intact");
  assert.ok(result.includes("Compute Scarcity"));
});

test("stripLineupFences still strips a Gemini outer-wrap when no internal fence is present", () => {
  const wrapped = "```markdown\n## Some Lineup\nno theme fence here\n```";
  assert.strictEqual(stripLineupFences(wrapped), "## Some Lineup\nno theme fence here");
});

// --- Redraft mode (--from-lineup): the editorial approval gate ---------------

test("parseArgs returns null fromLineup for a normal run", () => {
  assert.strictEqual(parseArgs([]).fromLineup, null);
});

test("parseArgs picks up the lineup path", () => {
  const args = parseArgs(["--from-lineup", "content/briefings/drafts/2026-08-03-lineup.md"]);
  assert.strictEqual(args.fromLineup, "content/briefings/drafts/2026-08-03-lineup.md");
});

test("parseArgs defaults lineupOnly to false", () => {
  assert.strictEqual(parseArgs([]).lineupOnly, false);
});

test("parseArgs reads --lineup-only", () => {
  const args = parseArgs(["--lineup-only"]);
  assert.strictEqual(args.lineupOnly, true);
  assert.strictEqual(args.fromLineup, null);
});

test("--lineup-only and --from-lineup together exit non-zero", () => {
  // The two are opposites — one skips Stage 4a, the other skips 4b. Honouring
  // either silently would run a pass the caller explicitly asked to skip.
  // Run as a subprocess because the guard calls process.exit.
  const { spawnSync } = require("child_process");
  const res = spawnSync(
    process.execPath,
    [require("path").join(__dirname, "generate-briefing.js"), "--lineup-only", "--from-lineup", "x.md"],
    { encoding: "utf-8", env: { ...process.env, GOOGLE_API_KEY: "test-key-not-used" } }
  );
  assert.strictEqual(res.status, 1);
  assert.match(res.stderr, /mutually exclusive/);
});

test("targetDateFromLineup derives the edition date from the filename", () => {
  // This is the safety property: a redraft can only land on the edition its own
  // lineup names, never on today's date or a neighbouring week.
  assert.strictEqual(
    targetDateFromLineup("content/briefings/drafts/2026-08-03-lineup.md"),
    "2026-08-03"
  );
  assert.strictEqual(targetDateFromLineup("/abs/path/2026-07-27-lineup-r2.md"), "2026-07-27");
});

test("targetDateFromLineup returns null for an undated filename", () => {
  // Falls back to BRIEFING_DATE, and errors out if that is unset too — better
  // than silently writing over whatever today happens to be.
  assert.strictEqual(targetDateFromLineup("my-lineup.md"), null);
});

test("stripRegistryFooter removes the admin block Stage 4b must not see", () => {
  const lineup =
    "## Proposed Lineup\n\n1. Lead story\n\n**Quick Hits:** things\n\n" +
    "**Proposed registry update:** add a theme\n\n**Full proposed registry:**\n\n" +
    "```themes-proposed\n## Compute Scarcity\n```";
  const result = stripRegistryFooter(lineup);
  assert.ok(result.includes("Lead story"), "story selection must survive");
  assert.ok(result.includes("Quick Hits"), "Quick Hits must survive");
  assert.ok(!result.includes("Proposed registry update"), "registry footer must be stripped");
  assert.ok(!result.includes("themes-proposed"), "registry fence must be stripped");
});

test("stripRegistryFooter leaves a hand-edited lineup with no footer untouched", () => {
  // A lineup you edited by hand won't have the registry block — stripping must
  // be a no-op rather than eating the last section.
  const edited = "## Proposed Lineup\n\n1. OpenAI price cuts (promoted to lead by hand)\n";
  assert.strictEqual(stripRegistryFooter(edited), edited.trimEnd());
});

// --- Empty KB detection (a quiet source is not a failed source) -------------

test("isEmptyKb detects the marker an extractor writes on a quiet week", () => {
  const kb = [
    "# Podcast Intelligence Knowledge Base",
    "",
    "> **Extracted:** 2026-08-10",
    "> **Episodes processed:** 0",
    "> **Status:** EMPTY — no new items this week.",
    "",
    "---",
  ].join("\n");
  assert.ok(isEmptyKb(kb));
});

test("isEmptyKb is false for a KB with real content", () => {
  const kb = "# KB\n\n> **Extracted:** 2026-08-10\n> **Episodes processed:** 12\n\n---\n\n## Show (2026-08-09) — \"Title\"\n";
  assert.ok(!isEmptyKb(kb));
});

test("isEmptyKb does not fire on the word EMPTY appearing in an entry", () => {
  // The marker is anchored to a blockquote line at line start, so ordinary
  // prose mentioning an empty queue must not mark the whole source dead.
  const kb = "# KB\n\n---\n\n## Show (2026-08-09)\n- The status was EMPTY when they checked the queue.\n";
  assert.ok(!isEmptyKb(kb));
});

// --- PR 2C-2: Map-Reduce Stage 4a/4b payload builders + lineup card IDs ---

test("lineupTask puts source cards on a bullet line and forbids T4 pricing/SKU claims", () => {
  const task = lineupTask(45);
  assert.ok(task.includes("- source cards:"), "must ask for bullet-line card IDs without breaking lineup-digest.js");
  assert.ok(task.includes("T4"), "must explicitly restrict T4 rumor claims");
  // Keep numbered heading shape clean for lineup-digest.js:46
  assert.ok(task.includes("1. **{story title}**"));
});

test("buildStage4aPayload uses compact candidate cards (<=25 KB) instead of raw KB dumps", () => {
  const liveKbs = [{
    kind: "bookmarks",
    label: "Bookmarks",
    name: "bookmarks-knowledge-base-2026-12-27.md",
    content: "# Bookmarks\n\n## Topic\n\n" +
      Array.from({ length: 120 }, (_, i) =>
        `### [@u${i} (2026-12-22) — Post ${i} about agents](https://x.com/u${i}/status/${i})\n` +
        `Verbose body ${"filler ".repeat(40)} sentinel_${i}.\n- **GCP Relevance:** LOW — chatter.\n`
      ).join("\n"),
  }];
  const { payload, cardsResult, usedFullKb } = buildStage4aPayload(liveKbs, {
    today: "2026-12-27",
    edition: 45,
    emptySourceNote: "",
    previousContext: "",
    themeRegistryContext: "",
    sellerPrioritiesContext: "",
    fullKb: false,
  });
  assert.strictEqual(usedFullKb, false);
  assert.ok(cardsResult.bytes <= 24576, `cards bytes ${cardsResult.bytes} > 24576`);
  assert.ok(Buffer.byteLength(payload, "utf-8") <= 26000, "Stage 4a payload must stay compact");
  assert.ok(!payload.includes("sentinel_119"), "raw unselected KB filler must NOT enter Stage 4a");
});

test("buildStage4bPayload filters to selected entries, strips access_token, and falls back when unmatched", () => {
  const fakeTok = "eyJhbGciOiJFUzI1NiJ9.eyJlbnQiOnsidXJpIjpbImh0dHBzOi8vc3RyYXRlY2hlcnkuY29tLzIwMjYvamFzc3kvIl19fQ.sig";
  const liveKbs = [{
    kind: "podcasts",
    label: "Podcasts",
    name: "podcasts-knowledge-base-2026-12-27.md",
    content: [
      "# Podcasts",
      '## Stratechery (2026-12-20) — "Andy Jassy Interview"',
      `**Source:** [Stratechery (RSS)](https://stratechery.com/?access_token=${fakeTok}&p=21853)`,
      "**Duration:** 40 min | **Editorial Signal:** HIGH",
      '- "Selected quote from Jassy." — Andy Jassy (01:00)',
      '## Unrelated Show (2026-12-20) — "Unrelated Topic"',
      "**Source:** [Unrelated Show (YouTube)](https://www.youtube.com/watch?v=12345678901)",
      "**Duration:** 40 min | **Editorial Signal:** LOW",
      '- "UNSELECTED_MARKER_TEXT" — Nobody (02:00)',
    ].join("\n"),
  }];
  const matched = buildStage4bPayload(liveKbs, [], "1. **AWS story**\n   - event: Andy Jassy on Stratechery\n", {
    today: "2026-12-27",
    edition: 45,
    emptySourceNote: "",
    previousContext: "",
    lineupForDraft: "1. **AWS story**\n   - event: Andy Jassy on Stratechery\n",
  });
  assert.ok(matched.payload.includes("Selected quote from Jassy"));
  assert.ok(!matched.payload.includes("UNSELECTED_MARKER_TEXT"));
  assert.ok(!matched.payload.includes("access_token="), "Stage 4b must strip subscriber JWTs");
  assert.strictEqual(matched.fellBackToFullKb, false);

  const unmatched = buildStage4bPayload(liveKbs, [], "1. **Hand edited**\n   - event: Totally unknown item\n", {
    today: "2026-12-27",
    edition: 45,
    emptySourceNote: "",
    previousContext: "",
    lineupForDraft: "1. **Hand edited**\n   - event: Totally unknown item\n",
  });
  assert.strictEqual(unmatched.fellBackToFullKb, true, "zero matched entries must fall back loudly rather than drafting blind");
  assert.ok(!unmatched.payload.includes("access_token="), "even full-KB fallback must strip access_token=");
});

test("toKbRecord attaches KB_KINDS kind/label so buildStage4aPayload parses bookmarks instead of dropping them", () => {
  const bm = toKbRecord(
    "bookmarks-knowledge-base-2026-12-27.md",
    "### [@steren](https://x.com/steren/status/2136111111111111111)\nCloud Run Sandboxes boot in ~500ms.\n"
  );
  assert.strictEqual(bm.kind, "bookmarks");
  assert.ok(bm.label, "label must be populated from KB_KINDS");
  assert.strictEqual(bm.empty, false);
  const built = buildStage4aPayload([bm], { today: "2026-12-27", edition: 45 });
  assert.strictEqual(built.cardsResult.allCards.length, 1, "bookmark entry must be parsed into a candidate card");
  assert.strictEqual(built.cardsResult.allCards[0].source_kind, "bookmarks");
});

if (failed > 0) {
  console.error(`\n${failed} test(s) FAILED, ${passed} passed.`);
} else {
  console.log(`\nAll ${passed} tests passed.`);
}
