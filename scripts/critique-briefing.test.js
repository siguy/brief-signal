#!/usr/bin/env node

/**
 * Tests for critique-briefing.js: require.main guard and extractHeadings().
 *
 * Run: env -u GOOGLE_API_KEY node scripts/critique-briefing.test.js
 * (Plain Node assertions — no test framework dependency, no network calls.)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { extractHeadings, extractRulesFromPrompt } = require("./critique-briefing.js");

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

test("requiring critique-briefing.js does not invoke main() without GOOGLE_API_KEY", () => {
  assert.strictEqual(typeof extractHeadings, "function");
});

test("extractHeadings prefers Editorial Signal over GCP Relevance", () => {
  const kb = [
    "## No Priors (2026-12-27) — \"Jensen Huang\"",
    "**Duration:** 40 min | **Editorial Signal:** HIGH",
    "- **GCP Relevance:** LOW — general market context",
  ].join("\n");
  assert.deepStrictEqual(extractHeadings(kb, 10), [
    'No Priors (2026-12-27) — "Jensen Huang"  [HIGH]',
  ]);
});

test("extractHeadings matches plain Editorial Signal without bold markers", () => {
  const kb = "## Show — Episode\nEditorial Signal: MEDIUM\n";
  assert.deepStrictEqual(extractHeadings(kb, 10), ["Show — Episode  [MEDIUM]"]);
});

test("extractHeadings falls back to legacy Signal Rating when Editorial Signal is absent", () => {
  const kb = "## Show — Episode\n**Signal Rating:** HIGH\n- **GCP Relevance:** LOW\n";
  assert.deepStrictEqual(extractHeadings(kb, 10), ["Show — Episode  [HIGH]"]);
});

test("extractHeadings falls back to legacy GCP Relevance when neither primary field is present", () => {
  const kb = "## Show — Episode\n- **GCP Relevance:** LOW\n";
  assert.deepStrictEqual(extractHeadings(kb, 10), ["Show — Episode  [LOW]"]);
});

test("extractHeadings skips ### sub-headings, enforces maxLines, and omits missing ratings", () => {
  const kb = [
    "## First Cluster",
    "Line 1 without a rating.",
    "### Nested Subheading",
    "Line 2 without a rating.",
    "Line 3 without a rating.",
    "Line 4 without a rating.",
    "Line 5 without a rating.",
    "## Second Cluster",
    "**Editorial Signal:** LOW",
    "## Third Cluster",
    "**Editorial Signal:** HIGH",
  ].join("\n");
  assert.deepStrictEqual(extractHeadings(kb, 2), [
    "First Cluster",
    "Second Cluster  [LOW]",
  ]);
});

// --- PR 2E: slim briefing-prompt.md ceiling & rule-extraction anchors ---

test("briefing-prompt.md is slimmed under 16 KB and preserves all critique rule anchors", () => {
  const promptPath = path.join(__dirname, "briefing-prompt.md");
  const prompt = fs.readFileSync(promptPath, "utf-8");
  const bytes = Buffer.byteLength(prompt, "utf-8");
  assert.ok(bytes <= 16384, `briefing-prompt.md is ${bytes} bytes (must be <= 16384)`);
  assert.ok(prompt.includes("T4"), "must include T4 provenance rule");
  assert.ok(/Where this read could be wrong/i.test(prompt), "must require counter-signal line");

  const rules = extractRulesFromPrompt(prompt);
  for (const marker of [
    "## Quality Checklist",
    "**Source diversity",
    "**Naming rules",
    "**Partnership framing",
  ]) {
    assert.ok(rules.includes(marker), `extractRulesFromPrompt dropped "${marker}"`);
  }
});

if (failed > 0) {
  console.error(`\ncritique-briefing.test.js: ${failed} FAILED, ${passed} passed.`);
} else {
  console.log(`\ncritique-briefing.test.js: all ${passed} tests passed.`);
}
