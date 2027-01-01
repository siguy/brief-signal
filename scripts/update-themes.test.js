#!/usr/bin/env node

/**
 * Tests for scripts/update-themes.js (auto-updating content/themes.md).
 *
 * Run: node scripts/update-themes.test.js
 * (Plain Node assertions — no test framework dependency.)
 */

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  parseEditionFrontmatter,
  buildEditionLedger,
  updateThemesMarkdown,
  promoteProposedThemes,
} = require("./update-themes.js");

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

const SAMPLE_THEMES = `# Brief Signal — Theme Registry

**Status legend:** 🟢 active · 🟡 active but quiet · ⚪ dormant
**Last updated:** Edition #22 (2026-07-20)

---

## Compute Scarcity & the Physical Buildout
- **Status:** 🟢 active
- **Led editions:** #7, #10, #12, #16 · **First seen:** #7 · **Last led:** #16
- **Where it stands:** Physical buildout constrained.

## Notes & open judgment calls

- Keep this note verbatim.
`;

const ED_45 = `---
title: "The $50M Inference Cliff"
date: "2026-12-28"
edition: 45
featured_topics:
  - scale-startups-post-training-split
  - frontier-ladder-pull-gated-models
---

## TLDR
`;

const ED_44 = `---
title: "Devin Routes to Neon"
date: "2026-12-21"
edition: 44
featured_topics:
  - cognition-devin-gemini-neon-routing
---

## TLDR
`;

test("parseEditionFrontmatter extracts edition, date, title, and multi-line featured_topics", () => {
  const fm = parseEditionFrontmatter(ED_45, "2026-12-28.md");
  assert.strictEqual(fm.edition, 45);
  assert.strictEqual(fm.date, "2026-12-28");
  assert.strictEqual(fm.title, "The $50M Inference Cliff");
  assert.deepStrictEqual(fm.featured_topics, [
    "scale-startups-post-training-split",
    "frontier-ladder-pull-gated-models",
  ]);
});

test("buildEditionLedger ignores non-dated files and drafts, sorts newest first", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "themes-test-"));
  fs.mkdirSync(path.join(dir, "drafts"));
  fs.writeFileSync(path.join(dir, "2026-12-28.md"), ED_45);
  fs.writeFileSync(path.join(dir, "2026-12-21.md"), ED_44);
  fs.writeFileSync(path.join(dir, "2026-03-23-v1.md"), ED_44.replace("44", "99"));
  fs.writeFileSync(path.join(dir, "drafts", "2027-01-04-draft.md"), ED_45.replace("45", "98"));
  const ledger = buildEditionLedger(dir, 10);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.strictEqual(ledger.length, 2);
  assert.strictEqual(ledger[0].edition, 45);
  assert.strictEqual(ledger[1].edition, 44);
});

test("updateThemesMarkdown updates Last updated, inserts idempotent ledger, preserves headings and Notes", () => {
  const editions = [
    parseEditionFrontmatter(ED_45, "2026-12-28.md"),
    parseEditionFrontmatter(ED_44, "2026-12-21.md"),
  ];
  const once = updateThemesMarkdown(SAMPLE_THEMES, editions);
  const twice = updateThemesMarkdown(once, editions);

  assert.strictEqual(twice, once, "running twice must produce identical bytes");
  assert.ok(once.includes("**Last updated:** Edition #45 (2026-12-28)"));
  assert.ok(once.includes("<!-- AUTO-LEDGER-START -->"));
  assert.ok(once.includes("<!-- AUTO-LEDGER-END -->"));
  assert.ok(once.includes("## Compute Scarcity & the Physical Buildout"));
  assert.ok(once.includes("**Led editions:** #7, #10, #12, #16"));
  assert.ok(once.includes("- Keep this note verbatim."));
  assert.ok(once.includes("#45 (2026-12-28): The $50M Inference Cliff"));
});

test("promoteProposedThemes rejects proposed file that drops an existing section heading", () => {
  const bad = "# Brief Signal — Theme Registry\n\n## Compute Scarcity & the Physical Buildout\n";
  assert.throws(() => promoteProposedThemes(SAMPLE_THEMES, bad), /missing.*Notes & open judgment calls/i);
  const good = SAMPLE_THEMES.replace("Edition #22 (2026-07-20)", "Edition #45 (2026-12-28)");
  const promoted = promoteProposedThemes(SAMPLE_THEMES, `<!-- PROPOSED -->\n${good}`);
  assert.ok(!promoted.startsWith("<!-- PROPOSED"));
  assert.ok(promoted.includes("## Notes & open judgment calls"));
});

if (failed > 0) {
  console.error(`\nupdate-themes.test.js: ${failed} FAILED, ${passed} passed.`);
} else {
  console.log(`\nupdate-themes.test.js: all ${passed} tests passed.`);
}
