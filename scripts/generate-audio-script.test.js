#!/usr/bin/env node

/**
 * Tests for generate-audio-script.js: require.main guard, origin/main branch
 * prep, prefixed git ls-tree parsing, and worktree-safe checkoutBase().
 *
 * Run: env -u GOOGLE_API_KEY node scripts/generate-audio-script.test.js
 * (Plain Node assertions — no test framework dependency, no network calls.)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  latestBriefingSlugFromTree,
  scriptExistsOnRef,
  checkoutBase,
  preparePrBranch,
  getLatestBriefing,
} = require("./generate-audio-script.js");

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

test("requiring generate-audio-script.js does not invoke main() without GOOGLE_API_KEY", () => {
  assert.strictEqual(typeof preparePrBranch, "function");
  assert.strictEqual(typeof checkoutBase, "function");
});

test("latestBriefingSlugFromTree handles real prefixed git ls-tree output", () => {
  const treeLines = [
    "content/briefings/2026-03-23-v1.md",
    "content/briefings/2026-12-21.md",
    "content/briefings/2026-12-28.md",
    "content/briefings/README.md",
    "content/briefings/drafts",
    "content/briefings/images",
  ];
  assert.strictEqual(latestBriefingSlugFromTree(treeLines), "2026-12-28");
  assert.strictEqual(latestBriefingSlugFromTree(["content/briefings/README.md", ""]), null);
  assert.strictEqual(latestBriefingSlugFromTree([]), null);
});

test("preparePrBranch cuts audio/<slug> off origin/main when script does not exist on ref", () => {
  const calls = [];
  const fakeGit = (args) => {
    calls.push(args);
    if (args[0] === "ls-tree") {
      return [
        "content/briefings/2026-03-23-v1.md",
        "content/briefings/2026-12-21.md",
        "content/briefings/2026-12-28.md",
        "content/briefings/drafts",
      ].join("\n");
    }
    if (args[0] === "cat-file") {
      throw new Error("not found");
    }
    return "";
  };

  const result = preparePrBranch(fakeGit);
  assert.deepStrictEqual(result, {
    branch: "audio/2026-12-28",
    slug: "2026-12-28",
    createdBranch: true,
    alreadyExistsOnRef: false,
  });
  assert.deepStrictEqual(calls, [
    ["fetch", "origin", "main"],
    ["ls-tree", "--name-only", "origin/main", "content/briefings/"],
    ["cat-file", "-e", "origin/main:content/audio/2026-12-28-script.md"],
    ["checkout", "-b", "audio/2026-12-28", "origin/main"],
  ]);
});

test("preparePrBranch does not create a branch when script already exists on origin/main", () => {
  const calls = [];
  const fakeGit = (args) => {
    calls.push(args);
    if (args[0] === "ls-tree") return "content/briefings/2026-12-28.md\n";
    if (args[0] === "cat-file") return "";
    return "";
  };

  const result = preparePrBranch(fakeGit);
  assert.deepStrictEqual(result, {
    branch: "audio/2026-12-28",
    slug: "2026-12-28",
    createdBranch: false,
    alreadyExistsOnRef: true,
  });
  assert.ok(
    !calls.some((c) => c[0] === "checkout"),
    "should never call git checkout -b when script already exists on origin/main"
  );
  assert.strictEqual(scriptExistsOnRef("2026-12-28", "origin/main", fakeGit), true);
});

test("preparePrBranch propagates fetch and checkout -b failures without calling checkoutBase", () => {
  const fetchCalls = [];
  assert.throws(
    () =>
      preparePrBranch((args) => {
        fetchCalls.push(args);
        throw new Error("network down");
      }),
    /network down/
  );
  assert.deepStrictEqual(fetchCalls, [["fetch", "origin", "main"]]);

  const checkoutCalls = [];
  assert.throws(
    () =>
      preparePrBranch((args) => {
        checkoutCalls.push(args);
        if (args[0] === "ls-tree") return "content/briefings/2026-12-28.md\n";
        if (args[0] === "cat-file") throw new Error("missing");
        if (args[0] === "checkout") throw new Error("branch already exists");
        return "";
      }),
    /branch already exists/
  );
  assert.strictEqual(
    checkoutCalls.filter((c) => c[0] === "checkout").length,
    1,
    "should not call checkoutBase after checkout -b fails"
  );
});

test("checkoutBase checks out main when free and detaches at origin/main in a linked worktree", () => {
  const callsOk = [];
  checkoutBase((args) => {
    callsOk.push(args);
    return "";
  });
  assert.deepStrictEqual(callsOk, [["checkout", "main"]]);

  const callsFallback = [];
  checkoutBase((args) => {
    callsFallback.push(args);
    if (args[0] === "checkout" && args[1] === "main") {
      throw new Error("already used by worktree");
    }
    return "";
  });
  assert.deepStrictEqual(callsFallback, [
    ["checkout", "main"],
    ["checkout", "--detach", "origin/main"],
  ]);
});

test("getLatestBriefing throws Error instead of calling process.exit on missing directory", () => {
  assert.throws(
    () => getLatestBriefing("/nonexistent-brief-signal-dir-xyz"),
    /No briefings directory found/
  );
});

test("source ordering and safety invariants hold in generate-audio-script.js", () => {
  const src = fs.readFileSync(path.join(__dirname, "generate-audio-script.js"), "utf-8");
  const mainBody = src.slice(src.indexOf("async function main()"));
  const prepIdx = mainBody.indexOf("preparePrBranch(");
  const latestIdx = mainBody.indexOf("getLatestBriefing()");
  const existsIdx = mainBody.indexOf("fs.existsSync(scriptPath)");
  const genIdx = mainBody.indexOf("generateContent(");

  assert.ok(prepIdx !== -1 && latestIdx !== -1 && existsIdx !== -1 && genIdx !== -1);
  assert.ok(prepIdx < latestIdx, "preparePrBranch must run before getLatestBriefing()");
  assert.ok(prepIdx < existsIdx, "preparePrBranch must run before existsSync(scriptPath)");
  assert.ok(prepIdx < genIdx, "preparePrBranch must run before generateContent()");
  assert.ok(src.includes("cwd: REPO_ROOT"), "execFileSync calls must anchor cwd to REPO_ROOT");
  assert.ok(
    !src.includes('execSync("git checkout main"') &&
      !src.includes("execSync('git checkout main'"),
    "no bare execSync git checkout main calls may remain"
  );
});

if (failed > 0) {
  console.error(`\ngenerate-audio-script.test.js: ${failed} FAILED, ${passed} passed.`);
} else {
  console.log(`\ngenerate-audio-script.test.js: all ${passed} tests passed.`);
}
