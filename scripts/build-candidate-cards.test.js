#!/usr/bin/env node

/**
 * Tests for scripts/build-candidate-cards.js and config/source-tiers.json.
 *
 * Run: node scripts/build-candidate-cards.test.js
 * (Plain Node assertions — no test framework dependency, no network calls.)
 */

const assert = require("assert");
const {
  buildCandidateCards,
  classifySourceTier,
  sanitizeUrl,
  stripAccessTokens,
  selectFullEntriesForLineup,
  loadSourceTiers,
} = require("./build-candidate-cards.js");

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

const TIERS = loadSourceTiers();

function fakeJwt(payloadObj) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "ES256" })}.${enc(payloadObj)}.sig`;
}

const SAMPLE_KBS = [
  {
    kind: "labnews",
    label: "Lab news",
    name: "labnews-knowledge-base-2026-12-27.md",
    content: [
      "# Lab News Knowledge Base",
      "",
      "## OpenAI — Voyager Launch (2026-12-22)",
      "**Source:** [OpenAI](https://openai.com/index/voyager)",
      "",
      "OpenAI launched Voyager giving selected partners early access to GPT-Ada.",
    ].join("\n"),
  },
  {
    kind: "podcasts",
    label: "Podcasts",
    name: "podcasts-knowledge-base-2026-12-27.md",
    content: [
      "# Podcast Intelligence Knowledge Base",
      "",
      '## No Priors (2026-12-22) — "A Conversation with Jensen Huang: Rebuilding Trust"',
      "**Source:** [No Priors (YouTube)](https://www.youtube.com/watch?v=RW2ExRs1U3o)",
      "**Duration:** 40 min | **Editorial Signal:** MEDIUM",
      "### Notable Quotes",
      '- "Compute demand is compounding faster than power permits." — Jensen Huang (12:10)',
      "### Signal Analysis",
      "- **GCP Relevance:** MEDIUM — market context on Nvidia supply and cloud buildout.",
      "",
      '## Uncapped (2026-12-21) — "Benchmark Breakfast: Brendan Foody on Open Models"',
      "**Source:** [Uncapped (YouTube)](https://www.youtube.com/watch?v=2_w4o6bFG6I)",
      "**Duration:** 57 min | **Editorial Signal:** HIGH | **Flags:** marquee_guest, primary_launch",
      "### Notable Quotes",
      '- "Post-training pays past $50M a year in inference." — Brendan Foody (42:10)',
      "### Signal Analysis",
      "- **GCP Relevance:** HIGH — inference economics and open-weight post-training.",
      "",
      '## Stratechery (2026-12-20) — "An Interview With Andy Jassy"',
      `**Source:** [Stratechery (RSS)](https://stratechery.com/?access_token=${fakeJwt({ ent: { uri: ["https://stratechery.com/2026/andy-jassy/"] } })}&p=21853)`,
      "**Duration:** ? min | **Editorial Signal:** HIGH",
      "### Notable Quotes",
      '- "AWS is focused on custom silicon and OpenAI Voyager competition." — Andy Jassy (08:00)',
      "### Signal Analysis",
      "- **GCP Relevance:** HIGH — hyperscaler capex.",
    ].join("\n"),
  },
  {
    kind: "bookmarks",
    label: "Bookmarks",
    name: "bookmarks-knowledge-base-2026-12-27.md",
    content: [
      "# X Bookmarks Knowledge Base",
      "",
      "## Model Releases",
      "",
      "### [@r0ck3t23 (2026-12-24) — Gemini Neon 2 spotted on Vertex quotas](https://x.com/r0ck3t23/status/2135963427377934672) (1 min)",
      "Word is Neon 2 beats Opus and costs 40% less per token than $4/$20 on quotas. Unconfirmed rumor.",
      "- **GCP Relevance:** HIGH — rumor pricing claim.",
      "",
      "### [@Saboo_Shubham_ (2026-12-21) — GKE 1M sandboxes](https://x.com/Saboo_Shubham_/status/2134878246651244852) (1 min)",
      "Google Cloud booted 1M sandboxes on GKE. https://t.co/fVld8fBi5Y",
      "*Linked: \"GitHub - gke-labs/env-rl\"*",
      "- **GCP Relevance:** HIGH — sandbox proof point.",
      "",
      "### [@official_proxy (2026-12-22) — Official Cloud post](https://x.com/official_proxy/status/999)",
      "Check https://cloud.google.com/blog/topics/ai-infrastructure/new-post/ for Voyager details.",
      "- **GCP Relevance:** HIGH — official launch.",
      "",
      "### [@some_pundit (2026-12-22) — Mentions @Google](https://x.com/some_pundit/status/111)",
      "I think @Google should ship faster.",
      "- **GCP Relevance:** LOW — commentary.",
    ].join("\n"),
  },
  {
    kind: "playlist",
    label: "Playlist",
    name: "playlist-knowledge-base-2026-12-27.md",
    content: "# YouTube Playlist Knowledge Base\n\n> **Status:** EMPTY — no new items this week.\n",
  },
];

test("sanitizeUrl strips access_token and decodes Stratechery ent.uri array fallback", () => {
  const jwt = fakeJwt({ ent: { uri: ["https://stratechery.com/2026/andy-jassy/"] } });
  const withSlug = `https://stratechery.com/2026/andy-jassy/?access_token=${jwt}&ref=rss`;
  assert.strictEqual(sanitizeUrl(withSlug), "https://stratechery.com/2026/andy-jassy/?ref=rss");

  const withPostId = `https://stratechery.com/?access_token=${jwt}&p=21853`;
  assert.strictEqual(sanitizeUrl(withPostId), "https://stratechery.com/?p=21853");

  const rootOnly = `https://stratechery.com/?access_token=${jwt}`;
  assert.strictEqual(sanitizeUrl(rootOnly), "https://stratechery.com/2026/andy-jassy/");

  const scrubbed = stripAccessTokens(`See [post](${withSlug}) today.`);
  assert.ok(!scrubbed.includes("access_token="));
  assert.ok(scrubbed.includes("https://stratechery.com/2026/andy-jassy/"));
});

test("classifySourceTier classifies T1, T2, T3, T4 deterministically without body-mention spoofing", () => {
  const out = buildCandidateCards(SAMPLE_KBS, { tiers: TIERS });
  const byUrl = (frag) => out.cards.find((c) => (c.url || "").includes(frag));

  assert.strictEqual(byUrl("openai.com/index/voyager").source_tier, "T1");
  assert.strictEqual(byUrl("official_proxy").source_tier, "T1", "linked cloud.google.com promotes to T1");
  assert.strictEqual(byUrl("RW2ExRs1U3o").source_tier, "T2");
  assert.strictEqual(byUrl("RW2ExRs1U3o").marquee_guest, true, "Jensen Huang detected as marquee_guest");
  assert.strictEqual(byUrl("2_w4o6bFG6I").primary_launch, true, "KB Flags primary_launch preserved");
  assert.strictEqual(byUrl("Saboo_Shubham_").source_tier, "T3", "t.co-only curated builder stays T3");
  assert.strictEqual(byUrl("r0ck3t23").source_tier, "T4", "bare unknown X rumor is T4");
  assert.ok(byUrl("r0ck3t23").claim_risk_flags.includes("rumor_or_unconfirmed"));
  assert.ok(byUrl("r0ck3t23").claim_risk_flags.includes("pricing_claim"));
  assert.ok(byUrl("r0ck3t23").claim_risk_flags.includes("sku_or_quota_claim"));
  assert.strictEqual(byUrl("some_pundit").source_tier, "T4", "mentioning @Google in body must NOT spoof T1");
});

test("buildCandidateCards skips EMPTY_MARKER_RE KBs, strips JWTs, keeps verbatim quotes, scores cross-KB gravity", () => {
  const out = buildCandidateCards(SAMPLE_KBS, { tiers: TIERS });
  assert.ok(!out.cards.some((c) => c.source_kind === "playlist"), "EMPTY playlist KB must produce no cards");
  assert.ok(!JSON.stringify(out).includes("access_token="), "cards JSON must never contain access_token=");

  const voyager = out.cards.find((c) => c.url.includes("openai.com/index/voyager"));
  assert.ok(voyager.gravity.distinct_kbs >= 2, "Voyager across labnews + podcasts + bookmarks must score cross-KB gravity");

  for (const c of out.cards) {
    assert.ok(c.quote.length <= 180, `quote exceeds 180 chars on ${c.id}`);
  }
  const jensen = out.cards.find((c) => c.url.includes("RW2ExRs1U3o"));
  assert.ok(SAMPLE_KBS[1].content.includes(jensen.quote), "quote must be a verbatim substring of the source KB");
});

test("buildCandidateCards respects 24 KB maxBytes budget while retaining all T1/HIGH/marquee cards", () => {
  const manyEntries = [
    "### [@Google (2026-12-22) — Official release](https://x.com/Google/status/1)",
    "Important Google Cloud launch.",
    "- **GCP Relevance:** HIGH — launch.",
    "",
  ];
  for (let i = 0; i < 200; i++) {
    manyEntries.push(
      `### [@random_${i} (2026-12-22) — Post number ${i} about generic startup chatter and tooling](https://x.com/random_${i}/status/${1000 + i})`,
      `Some commentary ${"word ".repeat(30)} number ${i}.`,
      `- **GCP Relevance:** LOW — chatter.`,
      ""
    );
  }
  const bigKb = [{
    kind: "bookmarks",
    label: "Bookmarks",
    name: "bookmarks-knowledge-base-2026-12-27.md",
    content: "# X Bookmarks\n\n## Topic\n\n" + manyEntries.join("\n"),
  }];
  const out = buildCandidateCards(bigKb, { tiers: TIERS, maxBytes: 24576 });
  assert.ok(Buffer.byteLength(JSON.stringify(out.compact), "utf-8") <= 24576, "compact Stage 4a payload must stay within 24 KB");
  assert.ok(out.bytes <= 24576, "reported bytes must stay within 24 KB");
  assert.ok(out.cards.some((c) => c.source_tier === "T1"), "T1 card must survive truncation");
  assert.ok(out.omitted_summary.omitted > 0, "must report omitted low-tier count");
});

test("selectFullEntriesForLineup matches card ID, URL, @handle, and podcast show name; strips JWTs", () => {
  const out = buildCandidateCards(SAMPLE_KBS, { tiers: TIERS });
  const lineup = [
    "## Proposed Lineup — Edition #45",
    "1. **Post-training split**",
    "   - event: On Uncapped, Brendan Foody explained the $50M rule; Andy Jassy on Stratechery backed custom silicon.",
    "   - braids in: `@Saboo_Shubham_ (GKE 1M sandboxes)`",
    "   - source cards: [ln-01]",
    "2. **Missing show test**",
    "   - event: On NonexistentShow, something happened.",
  ].join("\n");

  const sel = selectFullEntriesForLineup(SAMPLE_KBS, out.cards, lineup);
  assert.ok(sel.selectedMarkdown.includes("Voyager Launch"), "matched by card ID");
  assert.ok(sel.selectedMarkdown.includes("Brendan Foody"), "matched by podcast show name Uncapped");
  assert.ok(sel.selectedMarkdown.includes("Andy Jassy"), "matched by podcast show name Stratechery");
  assert.ok(sel.selectedMarkdown.includes("gke-labs/env-rl"), "matched by @handle");
  assert.ok(!sel.selectedMarkdown.includes("access_token="), "Stage 4b selected markdown must strip access_token=");
  assert.ok(!sel.selectedMarkdown.includes("some_pundit"), "unselected bookmark must be excluded");
  assert.ok(sel.selectedBytes < sel.rawBytes, "selected subset should be smaller than raw KBs");
});

test("selectFullEntriesForLineup reports unmatched @handle and card ID refs", () => {
  const out = buildCandidateCards(SAMPLE_KBS, { tiers: TIERS });
  const lineup = "1. **Test**\n   - braids in: `@ghost_handle (phantom)`\n   - source cards: [pc-99]\n";
  const sel = selectFullEntriesForLineup(SAMPLE_KBS, out.cards, lineup);
  assert.ok(sel.unmatchedRefs.some((r) => r.includes("ghost_handle")));
  assert.ok(sel.unmatchedRefs.some((r) => r.includes("pc-99")));
});

if (failed > 0) {
  console.error(`\nbuild-candidate-cards.test.js: ${failed} FAILED, ${passed} passed.`);
} else {
  console.log(`\nbuild-candidate-cards.test.js: all ${passed} tests passed.`);
}
