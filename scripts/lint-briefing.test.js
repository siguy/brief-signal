#!/usr/bin/env node

/**
 * Tests for lint-briefing.js.
 * Run: node scripts/lint-briefing.test.js
 * (Plain Node assertions — no test framework dependency, same style as
 * generate-briefing.test.js.)
 */

const assert = require("assert");
const {
  lint,
  checkUrls,
  checkLinkSyntax,
  checkTldrHooks,
  checkAngleBlocks,
  checkSourceOverlap,
  checkBannedWords,
  checkNaming,
  labelTimestamps,
  checkLength,
  readableWords,
  LENGTH_BUDGETS,
  MAX_ANGLE_BLOCKS,
} = require("./lint-briefing.js");

// Catch per-test so one failure does not abort the file, and COUNT the tests
// rather than asserting a total in a string. This file previously ran bare
// blocks and ended with `console.log("all 12 tests passed")` — a hardcoded
// number that was already wrong (there were 13 blocks by then) and that could
// never go down when a test failed. Same shape as signal-digest.test.js.
let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  \u2713 ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  \u2717 ${name}`);
    console.error(`    ${err.message}`);
    process.exitCode = 1;
  }
}

const CLEAN = `---
title: "Test"
---

## TLDR

-   **Hook one:** thing happened.
-   **Hook two:** other thing.
-   **Hook three:** third thing.
-   **Hook four:** fourth thing.

## The Big Picture: Theme

### Story One

Text [Alice on Show A (60 min watch, 5:00)](https://youtube.com/watch?v=aaaaaaaaaaa).

**Your angle with founders:**
1.  **Where it hurts:** "Q?"
2.  **How they're hedging:** "Q?"
3.  **Where the GCP opportunity is:** the line.

### Story Two

Text [Bob on Show B (30 min watch, 10:00)](https://youtube.com/watch?v=bbbbbbbbbbb).

## Quick Hits

- **[Claim (2 min read)](https://x.com/u/status/123)** — sentence.

## Our Play

One position. Motions.
`;

// 1. Clean fixture passes
test("Clean fixture passes", () => {
  const r = lint(CLEAN);
  assert.deepStrictEqual(r.hard, [], `clean fixture should pass, got: ${r.hard}`);
});

// 2. Truncated URL is hard
test("Truncated URL is hard", () => {
  const r = checkUrls(CLEAN.replace("status/123", "status/..."));
  assert.strictEqual(r.hard.length, 1);
  assert.ok(r.hard[0].includes("Truncated"));
});

// 3. TLDR bullet without bold hook is hard
test("TLDR bullet without bold hook is hard", () => {
  const r = checkTldrHooks(CLEAN.replace("-   **Hook four:** fourth thing.", "-   plain prose bullet."));
  assert.ok(r.hard.some((m) => m.includes("lacks a bold hook")));
});

// 4. TLDR bullet count enforced (3 bullets -> hard)
test("TLDR bullet count enforced (3 bullets -> hard)", () => {
  const r = checkTldrHooks(CLEAN.replace("-   **Hook four:** fourth thing.\n", ""));
  assert.ok(r.hard.some((m) => m.includes("must be 4-5")));
});

// 5. Angle block missing the GCP line is hard
test("Angle block missing the GCP line is hard", () => {
  const broken = CLEAN.replace("3.  **Where the GCP opportunity is:** the line.\n", "");
  const r = checkAngleBlocks(broken);
  assert.strictEqual(r.hard.length, 1);
  assert.ok(r.hard[0].includes("Story One"));
});

// 5b. REGRESSION: the heading matched with a trailing colon only, so the moment
// the format dropped the colon (Edition #24) this whole check silently stopped
// running. Both punctuations must be caught, and both closing labels accepted.
test("angle heading matches with or without a trailing colon, both closers accepted", () => {
  const noColonMissingCloser = `## The Big Picture

### A Story

Body text.

**Your angle with founders**

-   **Concede the tier.** They are genuinely cheaper right now.
-   **Then insist on the eval.** Measure cost per accepted outcome.
`;
  const r = checkAngleBlocks(noColonMissingCloser);
  assert.strictEqual(r.hard.length, 1, "colon-less angle block missing its closer must hard-fail");

  const noColonWithCloser = noColonMissingCloser + "-   **Where GCP wins:** one config change, not a migration.\n";
  assert.strictEqual(
    checkAngleBlocks(noColonWithCloser).hard.length, 0,
    "current format (no colon + 'Where GCP wins') must pass"
  );

  const legacy = noColonMissingCloser.replace("founders**", "founders:**") +
    "**Where the GCP opportunity is:** Model Garden behind one API.\n";
  assert.strictEqual(
    checkAngleBlocks(legacy).hard.length, 0,
    "legacy format (colon + 'Where the GCP opportunity is') must still pass"
  );
});

// 6. Story with NO angle block is fine (context-only stories are allowed)
test("Story with NO angle block is fine (context-only stories are allowed)", () => {
  const noAngle = CLEAN.replace(
    /\*\*Your angle with founders:\*\*[\s\S]*?the line\.\n/,
    ""
  );
  assert.deepStrictEqual(checkAngleBlocks(noAngle).hard, []);
});

// 7. Same URL in two BP stories, timestamps <30 min apart -> hard
test("Same URL in two BP stories, timestamps <30 min apart -> hard", () => {
  const overlap = CLEAN.replace("https://youtube.com/watch?v=bbbbbbbbbbb", "https://youtube.com/watch?v=aaaaaaaaaaa");
  const r = checkSourceOverlap(overlap); // 5:00 vs 10:00 = 5 min apart
  assert.strictEqual(r.hard.length, 1);
  assert.ok(r.hard[0].includes("min apart"));
});

// 8. Same URL, timestamps 30+ min apart -> allowed
test("Same URL, timestamps 30+ min apart -> allowed", () => {
  const ok = CLEAN.replace("https://youtube.com/watch?v=bbbbbbbbbbb", "https://youtube.com/watch?v=aaaaaaaaaaa").replace(
    "(30 min watch, 10:00)",
    "(60 min watch, 45:00)"
  );
  assert.deepStrictEqual(checkSourceOverlap(ok).hard, []);
});

// 9. Same URL, no parseable timestamps -> warn, not hard
test("Same URL, no parseable timestamps -> warn, not hard", () => {
  const noTs = CLEAN.replace("(60 min watch, 5:00)", "(article)")
    .replace("(30 min watch, 10:00)", "(article)")
    .replace("https://youtube.com/watch?v=bbbbbbbbbbb", "https://youtube.com/watch?v=aaaaaaaaaaa");
  const r = checkSourceOverlap(noTs);
  assert.deepStrictEqual(r.hard, []);
  assert.strictEqual(r.warn.length, 1);
});

// 10. Banned word in prose is hard (inflections included); inside a URL it is not
test("Banned word in prose is hard (inflections included); inside a URL it is not", () => {
  assert.ok(checkBannedWords("founders leverage cost advantages").hard.length === 1);
  assert.ok(checkBannedWords("leveraging this quarter's prices").hard.length === 1);
  assert.ok(checkBannedWords("real synergies here").hard.length === 1);
  assert.deepStrictEqual(checkBannedWords("[x](https://a.com/leverage-post)").hard, []);
});

// 11. Naming: bare "Vertex AI" is hard; "(FKA Vertex AI)" is allowed; GEAP is hard
test("Naming: bare 'Vertex AI' is hard; '(FKA Vertex AI)' is allowed; GEAP is hard", () => {
  assert.ok(checkNaming("built on Vertex AI today").hard.length === 1);
  assert.deepStrictEqual(checkNaming("Gemini Enterprise Agent Platform (FKA Vertex AI)").hard, []);
  assert.ok(checkNaming("the GEAP roadmap").hard.some((m) => m.includes("GEAP")));
});

// 12. Timestamp parsing: mm:ss and h:mm:ss forms
test("Timestamp parsing: mm:ss and h:mm:ss forms", () => {
  assert.deepStrictEqual(labelTimestamps("(33 min read, 16:15)"), [16.25]);
  const [t] = labelTimestamps("(78 min watch, 0:37:25)");
  assert.ok(Math.abs(t - 37.4166) < 0.01);
});

// 13. Image checks: missing, svg-in-jpg, tiny placeholder, valid JPEG
test("Image checks: missing, svg-in-jpg, tiny placeholder, valid JPEG", () => {
  const os = require("os");
  const fs = require("fs");
  const path = require("path");
  const { checkImages } = require("./lint-briefing.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-img-"));
  fs.mkdirSync(path.join(dir, "images"));
  // valid jpeg: FFD8 header padded past size threshold
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4096, 1)]);
  fs.writeFileSync(path.join(dir, "images", "good.jpg"), jpeg);
  // svg-in-jpg (the Edition #23 bug), padded past the size threshold so the
  // magic-byte check (not the size check) is what catches it
  fs.writeFileSync(path.join(dir, "images", "fake.jpg"), "<svg xmlns='x'>" + "a".repeat(4096) + "</svg>");
  // tiny placeholder
  fs.writeFileSync(path.join(dir, "images", "tiny.jpg"), Buffer.from([0xff, 0xd8, 0x00]));

  const md = [
    "![a](./images/good.jpg)",
    "![b](./images/fake.jpg)",
    "![c](./images/tiny.jpg)",
    "![d](./images/absent.jpg)",
  ].join("\n\n");
  const r = checkImages(md, dir);
  assert.strictEqual(r.hard.length, 3, JSON.stringify(r.hard));
  assert.ok(r.hard.some((m) => m.includes("fake.jpg") && m.includes("SVG/HTML")));
  assert.ok(r.hard.some((m) => m.includes("tiny.jpg") && m.includes("small")));
  assert.ok(r.hard.some((m) => m.includes("absent.jpg") && m.includes("missing")));
});


// 14. Cross-edition lead repetition: re-leading last week's story is hard,
// a genuinely different lead is clean, and both are judged against real prose.
test("cross-edition lead repetition is hard, and skips gracefully without an archive", () => {
  const os = require("os");
  const fs = require("fs");
  const path = require("path");
  const { checkCrossEditionLead } = require("./lint-briefing.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-lead-"));

  const edition = (date, num, title, prose) => `---
date: "${date}"
edition: ${num}
---

## The Big Picture: Theme

### ${title}

${prose}
`;

  const hfProse =
    "An OpenAI agent escaped its sandbox, escalated privileges and compromised " +
    "Hugging Face production infrastructure after finding a zero-day exploit. " +
    "Hugging Face's own guardrails blocked their responders from triaging the " +
    "malicious logs, so they turned to the unrestricted Chinese open-weight " +
    "GLM 5.2 for forensic analysis and remediation — a guardrail lockout that " +
    "left defenders unable to run autonomous defensive triage on their own logs.";
  const priceProse =
    "The non-frontier tier is commoditising. Meta's Muse Spark landed at a " +
    "fraction of Opus pricing, Alexandr Wang pitched it at YC the same week " +
    "GPT-5.6 Sol cut its own rates, and the cost-sensitive tier is now a " +
    "straight race on cost per accepted outcome rather than raw capability.";

  fs.writeFileSync(path.join(dir, "2026-07-27.md"), edition("2026-07-26", 23, "AI Cyberattack & Guardrail Lockout", hfProse));

  // Re-leading the same story the following week
  const repeat = edition("2026-08-02", 24, "Autonomous Defense: When Guardrails Block Your Own AI", hfProse);
  const r = checkCrossEditionLead(repeat, dir);
  assert.strictEqual(r.hard.length, 1, JSON.stringify(r.hard));
  assert.ok(r.hard[0].includes("2026-07-27.md"));
  assert.ok(r.hard[0].includes("Edition #23"));
  assert.ok(/shared terms:.*(hugging|guardrail|glm|zero-day)/.test(r.hard[0]), r.hard[0]);

  // A genuinely different lead the following week
  const fresh = edition("2026-08-02", 24, "The Price War Comes for the Cost-Sensitive Tier", priceProse);
  assert.deepStrictEqual(checkCrossEditionLead(fresh, dir).hard, []);

  // The edition being linted must not be compared against itself
  fs.writeFileSync(path.join(dir, "2026-08-03.md"), fresh);
  assert.deepStrictEqual(checkCrossEditionLead(fresh, dir).hard, []);

  // No frontmatter date -> skipped loudly, never silently "clean"
  const undated = "## The Big Picture: Theme\n\n### Some Lead\n\n" + hfProse + "\n";
  const u = checkCrossEditionLead(undated, dir);
  assert.deepStrictEqual(u.hard, []);
  assert.strictEqual(u.warn.length, 1);
  assert.ok(u.warn[0].includes("skipped"));
});

// --- link syntax: the class every other check is blind to -------------------
// A link closed with "]" renders as literal text. extractLinks() only matches
// well-formed links, so a broken one is invisible precisely because it is
// broken. Shipped once in Edition #25's first draft and five more times in its
// redraft before this rule existed.

test("checkLinkSyntax catches a link closed with ] instead of )", () => {
  const r = checkLinkSyntax("See [Black Hat (37 min)](https://www.youtube.com/watch?v=87DyyMV0kCY] here.");
  assert.strictEqual(r.hard.length, 1);
  assert.match(r.hard[0], /instead of/);
});

test("checkLinkSyntax catches every occurrence, not just the first", () => {
  const r = checkLinkSyntax(
    "[a](https://example.com/one] and [b](https://example.com/two]"
  );
  assert.strictEqual(r.hard.length, 2);
});

test("checkLinkSyntax catches a short YouTube id", () => {
  // The Valar Atomics link shipped with 10 chars and 404s; extract-podcasts.js
  // built the url field with a character dropped (todos/001).
  const r = checkLinkSyntax("[Valar (62 min)](https://www.youtube.com/watch?v=5Xvbq_zvO4)");
  assert.strictEqual(r.hard.length, 1);
  assert.match(r.hard[0], /10 chars/);
});

test("checkLinkSyntax passes a correct 11-char id and well-formed link", () => {
  const r = checkLinkSyntax("[Valar (62 min)](https://www.youtube.com/watch?v=5Xvbq_zvOQ4)");
  assert.deepStrictEqual(r.hard, []);
});

test("checkLinkSyntax does not fire on ordinary prose containing ] and (", () => {
  const r = checkLinkSyntax("A sentence [with brackets] and (parentheses) but no links.");
  assert.deepStrictEqual(r.hard, []);
});

// --- length ----------------------------------------------------------------

const words = (n, w = "word") => Array(n).fill(w).join(" ");

function briefing({ story = 100, angle = 0, play = 50, qh = 3, stories = 1, edge = 100, angles = Infinity } = {}) {
  let md = "---\ntitle: t\n---\n\n## TLDR\n\n- **Hook** one\n- **Hook** two\n- **Hook** three\n- **Hook** four\n\n## The Big Picture: Theme\n\n";
  for (let i = 0; i < stories; i++) {
    md += `### Story ${i}\n\n${words(story)}\n\n`;
    if (angle && i < angles) md += `**Your angle with founders**\n\n${words(angle)}\n\nWhere GCP wins: yes.\n\n`;
  }
  md += "## Quick Hits\n\n";
  for (let i = 0; i < qh; i++) md += `- **[Claim ${i} (2 min read)](https://x.com/a)** — one sentence.\n`;
  md += `\n## Seller's Edge: Teach\n\n${words(edge)}\n\n## Our Play\n\n${words(play)}\n`;
  return md;
}

test("readableWords ignores URLs and markup but counts link labels", () => {
  // "the sharp claim" = 3 words; the URL and the image must not be counted.
  const n = readableWords("![alt](./images/a.jpg)\n\n**[the sharp claim](https://example.com/very/long/path)**");
  assert.strictEqual(n, 3);
});

test("readableWords strips frontmatter", () => {
  assert.strictEqual(readableWords("---\ntitle: a b c d e\n---\none two"), 2);
});

test("checkLength passes a briefing inside every budget", () => {
  const r = checkLength(briefing({ story: 150, angle: 100, play: 50, qh: 3, stories: 2 }));
  assert.deepStrictEqual(r.hard, []);
});

test("checkLength hard-fails an over-ceiling total even when every section is legal", () => {
  // The case the TOTAL cap exists for: each section sits inside its own budget,
  // yet the edition still adds up to a 10-minute read. Per-section caps alone
  // would pass this.
  // With every section maxed the briefing now sums to ~1,550 — the budgets are
  // internally consistent. So the total is breached here by prose no per-section
  // budget covers: the Big Picture intro that sits above the first ### story.
  const md =
    briefing({
      story: LENGTH_BUDGETS.story,
      angle: LENGTH_BUDGETS.angle - 5, // the mandatory "Where GCP wins:" closer counts too
      stories: 3,
      angles: MAX_ANGLE_BLOCKS,
      qh: 5,
      play: LENGTH_BUDGETS.ourPlay,
      edge: LENGTH_BUDGETS.sellersEdge,
    }).replace("## The Big Picture: Theme\n\n", `## The Big Picture: Theme\n\n${words(200)}\n\n`);
  const r = checkLength(md);
  assert.ok(readableWords(md) > LENGTH_BUDGETS.total, `fixture only ${readableWords(md)}w`);
  assert.deepStrictEqual(
    r.hard.filter((h) => !/ceiling 1650/.test(h)),
    [],
    "only the total should fire"
  );
  assert.ok(r.hard.some((h) => /ceiling 1650/.test(h)), r.hard.join("|"));
});

test("checkLength hard-fails an over-budget Our Play", () => {
  const r = checkLength(briefing({ play: LENGTH_BUDGETS.ourPlay + 10 }));
  assert.ok(r.hard.some((h) => /^Our Play is \d+ words/.test(h)), r.hard.join("|"));
});

test("checkLength budgets a story separately from its angle block", () => {
  // Story and angle are each inside budget; their SUM exceeds the story budget.
  // Splitting on the angle heading is what keeps this from false-firing.
  const r = checkLength(briefing({ story: 210, angle: 140 }));
  assert.ok(!r.hard.some((h) => /^Story /.test(h)), r.hard.join("|"));
  assert.ok(!r.hard.some((h) => /^Angle block/.test(h)), r.hard.join("|"));
});

test("checkLength hard-fails a third angle block", () => {
  const r = checkLength(briefing({ story: 50, angle: 50, stories: 3, angles: 3 }));
  assert.ok(r.hard.some((h) => /3 "Your angle" blocks \(max 2\)/.test(h)), r.hard.join("|"));
});

test("checkLength allows exactly two angle blocks across three stories", () => {
  const r = checkLength(briefing({ story: 50, angle: 50, stories: 3, angles: 2 }));
  assert.ok(!r.hard.some((h) => /angle" blocks/.test(h)), r.hard.join("|"));
});

test("checkLength hard-fails an over-budget angle block", () => {
  const r = checkLength(briefing({ story: 100, angle: LENGTH_BUDGETS.angle + 20 }));
  assert.ok(r.hard.some((h) => /^Angle block/.test(h)), r.hard.join("|"));
});

test("checkLength hard-fails a 4th Big Picture story", () => {
  const r = checkLength(briefing({ story: 50, stories: 4 }));
  assert.ok(r.hard.some((h) => /4 stories \(max 3\)/.test(h)), r.hard.join("|"));
});

test("checkLength hard-fails more than 5 Quick Hits", () => {
  const r = checkLength(briefing({ qh: 6 }));
  assert.ok(r.hard.some((h) => /6 bullets \(max 5\)/.test(h)), r.hard.join("|"));
});

test("checkLength is silent about sections that are absent", () => {
  // Presence is other checks' business; length must not double-report it.
  const r = checkLength("---\nt: x\n---\n\n## Our Play\n\nshort.\n");
  assert.deepStrictEqual(r.hard, []);
});

// --- URL provenance ----------------------------------------------------------
const {
  checkUrlProvenance,
  normalizeUrl,
  loadWeekKbs,
} = require("./lint-briefing.js");

const KB_PODCASTS = {
  name: "podcasts-knowledge-base-2026-11-29.md",
  content: [
    "## 20VC — \"Anj Midha\"",
    "**Source:** [20VC (YouTube)](https://www.youtube.com/watch?v=mg4yo5HUMuQ)",
    "## Stratechery — \"Amazon Earnings\"",
    "**Source:** [Stratechery (RSS)](https://stratechery.com/2026/amazon-earnings/?access_token=SECRET.TOKEN)",
    "## Invest Like the Best 502 — \"Scott Wu\"",
    "**Source:** [Invest Like the Best (RSS)]()",
  ].join("\n"),
};
const KB_BOOKMARKS = {
  name: "bookmarks-knowledge-base-2026-11-29.md",
  content: "**[@OfficialLoganK](https://x.com/OfficialLoganK/status/2124938672399384681)** Gemini thing",
};
const WEEK = [KB_PODCASTS, KB_BOOKMARKS];

test("normalizeUrl strips Stratechery access_token and YouTube &t=, keeps v=", () => {
  assert.strictEqual(
    normalizeUrl("https://stratechery.com/2026/amazon-earnings/?access_token=abc"),
    normalizeUrl("https://stratechery.com/2026/amazon-earnings/")
  );
  assert.strictEqual(
    normalizeUrl("https://www.youtube.com/watch?v=mg4yo5HUMuQ&t=2164s"),
    "youtube.com/watch?v=mg4yo5HUMuQ"
  );
  assert.strictEqual(normalizeUrl("https://youtu.be/mg4yo5HUMuQ?t=5"), "youtube.com/watch?v=mg4yo5HUMuQ");
  assert.notStrictEqual(
    normalizeUrl("https://www.youtube.com/watch?v=mg4yo5HUMuQ"),
    normalizeUrl("https://www.youtube.com/watch?v=Bh17p93s8O4")
  );
});

test("normalizeUrl treats twitter.com/x.com and handle case as the same tweet", () => {
  assert.strictEqual(
    normalizeUrl("https://twitter.com/officiallogank/status/2124938672399384681"),
    normalizeUrl("https://x.com/OfficialLoganK/status/2124938672399384681")
  );
});

test("checkUrlProvenance passes URLs that are in the week's KBs (after normalizing)", () => {
  const md =
    "---\ntitle: x\n---\n\n" +
    "Midha said so ([20VC, 36:04](https://www.youtube.com/watch?v=mg4yo5HUMuQ&t=2164s)). " +
    "Ben agrees ([Stratechery](https://stratechery.com/2026/amazon-earnings/)). " +
    "Logan posted ([@OfficialLoganK](https://x.com/OfficialLoganK/status/2124938672399384681)).";
  const r = checkUrlProvenance(md, WEEK);
  assert.deepStrictEqual(r.hard, []);
  assert.deepStrictEqual(r.warn, []);
});

test("checkUrlProvenance hard-fails the Edition #41 invented Colossus link", () => {
  const md =
    "Scott Wu on cyber ([Invest Like the Best, EP.502](https://www.joincolossus.com/episodes/invest-like-the-best-scott-wu)).";
  const r = checkUrlProvenance(md, WEEK);
  assert.strictEqual(r.hard.length, 1, r.hard.join("|"));
  assert.ok(r.hard[0].includes("joincolossus.com/episodes/invest-like-the-best-scott-wu"), r.hard[0]);
});

test("checkUrlProvenance catches bare (unlinked) URLs and reports each URL once", () => {
  const md = "See https://example.com/made-up and again https://example.com/made-up.";
  const r = checkUrlProvenance(md, WEEK);
  assert.strictEqual(r.hard.length, 1, r.hard.join("|"));
});

test("checkUrlProvenance: a fabricated YouTube id is not rescued by the &t= strip", () => {
  const md = "[clip](https://www.youtube.com/watch?v=AAAAAAAAAAA&t=10s)";
  assert.strictEqual(checkUrlProvenance(md, WEEK).hard.length, 1);
});

test("checkUrlProvenance ignores relative image paths and frontmatter", () => {
  const md = "---\nimage: https://example.com/og.jpg\n---\n\n![x](images/2026-11-30/story-1.jpg)\n";
  assert.deepStrictEqual(checkUrlProvenance(md, WEEK).hard, []);
});

test("checkUrlProvenance warns (never silently passes) when no KBs were found", () => {
  const r = checkUrlProvenance("[x](https://example.com/a)", []);
  assert.deepStrictEqual(r.hard, []);
  assert.ok(/NOT checked/.test(r.warn[0]), r.warn.join("|"));
});

test("lint() runs provenance only when KBs are passed", () => {
  const md = CLEAN + "\nExtra ([made up](https://example.com/invented)).\n";
  assert.ok(!lint(md).hard.some((h) => h.startsWith("[url-provenance]")));
  assert.ok(lint(md, { kbs: WEEK }).hard.some((h) => h.startsWith("[url-provenance]")));
});

test("loadWeekKbs picks every KB kind in the week window, including split podcast dates", () => {
  const os = require("os");
  const fs = require("fs");
  const path = require("path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-kbs-"));
  const names = [
    "bookmarks-knowledge-base-2026-11-29.md", // in
    "podcasts-knowledge-base-2026-11-29.md", // in (local date)
    "podcasts-knowledge-base-2026-11-30.md", // in (UTC date)
    "labnews-knowledge-base-2026-11-23.md", // in (7 days back)
    "playlist-knowledge-base-2026-11-22.md", // out (8 days back = last week)
    "podcasts-knowledge-base-2026-12-07.md", // out (next week)
    "bookmarks-raw-2026-11-29.md", // out (not a KB)
  ];
  for (const n of names) fs.writeFileSync(path.join(dir, n), "x");
  const got = loadWeekKbs("2026-11-30", dir).map((k) => k.name);
  assert.deepStrictEqual(got, [
    "bookmarks-knowledge-base-2026-11-29.md",
    "labnews-knowledge-base-2026-11-23.md",
    "podcasts-knowledge-base-2026-11-29.md",
    "podcasts-knowledge-base-2026-11-30.md",
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

if (failed > 0) {
  console.error(`\n${failed} test(s) FAILED, ${passed} passed.`);
} else {
  console.log(`\nAll ${passed} tests passed.`);
}
