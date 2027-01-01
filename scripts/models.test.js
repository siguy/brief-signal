#!/usr/bin/env node

/**
 * Tests for scripts/models.js and config/models.json.
 *
 * Run: node scripts/models.test.js
 * (Plain Node assertions — no test framework dependency, no network calls.)
 */

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const {
  getModelConfig,
  thinkingConfigFor,
  VALID_THINKING_LEVELS,
  DEFAULT_CONFIG_PATH,
} = require("./models.js");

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

const EXPECTED_ROLES = [
  "stage4a",
  "stage4b",
  "critique",
  "repair",
  "audioScript",
  "extractL1",
  "extractL2",
  "tts",
];

test("VALID_THINKING_LEVELS matches @google/genai@1.43.0 enum (no XHIGH)", () => {
  assert.deepStrictEqual(
    [...VALID_THINKING_LEVELS].sort(),
    ["HIGH", "LOW", "MEDIUM", "MINIMAL"]
  );
  assert.ok(!VALID_THINKING_LEVELS.has("XHIGH"));
});

test("all 8 roles in config/models.json resolve to non-empty model strings", () => {
  const cfg = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, "utf-8"));
  assert.deepStrictEqual(Object.keys(cfg.roles).sort(), [...EXPECTED_ROLES].sort());
  for (const role of EXPECTED_ROLES) {
    const resolved = getModelConfig(role, { env: {} });
    assert.strictEqual(resolved.role, role);
    assert.ok(typeof resolved.model === "string" && resolved.model.trim().length > 0);
    if (role === "tts") {
      assert.strictEqual(resolved.thinkingLevel, null);
    } else {
      assert.ok(VALID_THINKING_LEVELS.has(resolved.thinkingLevel));
    }
  }
});

test("MODEL_STAGE4A overrides only stage4a", () => {
  const env = { MODEL_STAGE4A: "gemini-4-argon" };
  assert.strictEqual(getModelConfig("stage4a", { env }).model, "gemini-4-argon");
  assert.strictEqual(getModelConfig("stage4b", { env }).model, "gemini-3.8-flash");
  assert.strictEqual(getModelConfig("critique", { env }).model, "gemini-3.8-flash");
});

test("empty string env override falls back to config default", () => {
  const resolved = getModelConfig("stage4a", { env: { MODEL_STAGE4A: "" } });
  assert.strictEqual(resolved.model, "gemini-3.8-flash");
});

test("whitespace-only env override throws loudly", () => {
  assert.throws(
    () => getModelConfig("stage4a", { env: { MODEL_STAGE4A: "   " } }),
    /empty|whitespace/i
  );
});

test("<ENV>_THINKING overrides thinkingLevel and supports NONE/null", () => {
  assert.strictEqual(
    getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "MEDIUM" } }).thinkingLevel,
    "MEDIUM"
  );
  assert.strictEqual(
    getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "low" } }).thinkingLevel,
    "LOW"
  );
  const noneCfg = getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "NONE" } });
  assert.strictEqual(noneCfg.thinkingLevel, null);
  assert.deepStrictEqual(thinkingConfigFor(noneCfg), {});
  const nullCfg = getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "null" } });
  assert.strictEqual(nullCfg.thinkingLevel, null);
});

test("invalid <ENV>_THINKING (including XHIGH) throws loudly", () => {
  assert.throws(
    () => getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "XHIGH" } }),
    /thinking/i
  );
  assert.throws(
    () => getModelConfig("stage4a", { env: { MODEL_STAGE4A_THINKING: "TURBO" } }),
    /thinking/i
  );
});

test("tts role returns empty object from thinkingConfigFor", () => {
  const tts = getModelConfig("tts", { env: {} });
  assert.strictEqual(tts.model, "gemini-3.8-flash-tts");
  assert.strictEqual(tts.thinkingLevel, null);
  assert.deepStrictEqual(thinkingConfigFor(tts), {});
  const s4a = getModelConfig("stage4a", { env: {} });
  assert.deepStrictEqual(thinkingConfigFor(s4a), {
    thinkingConfig: { thinkingLevel: "HIGH" },
  });
});

test("unknown role throws a clear error", () => {
  assert.throws(() => getModelConfig("nonexistent", { env: {} }), /Unknown model role: nonexistent/);
});

test("standalone require loads repo-root .env without overriding explicit env", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "models-env-test-"));
  const scriptsDir = path.join(tmp, "scripts");
  const configDir = path.join(tmp, "config");
  fs.mkdirSync(scriptsDir);
  fs.mkdirSync(configDir);
  fs.copyFileSync(path.join(__dirname, "models.js"), path.join(scriptsDir, "models.js"));
  fs.copyFileSync(DEFAULT_CONFIG_PATH, path.join(configDir, "models.json"));
  fs.writeFileSync(
    path.join(tmp, ".env"),
    "MODEL_STAGE4A=gemini-from-dotenv\nMODEL_STAGE4B=gemini-from-dotenv-b\n"
  );

  // Use node_modules from this repo via NODE_PATH so dotenv resolves cleanly.
  const nodeModules = path.join(__dirname, "..", "node_modules");
  const res = spawnSync(
    process.execPath,
    [
      "-e",
      "const { getModelConfig } = require('./scripts/models.js'); console.log(JSON.stringify({ a: getModelConfig('stage4a').model, b: getModelConfig('stage4b').model }));",
    ],
    {
      cwd: tmp,
      encoding: "utf-8",
      env: {
        PATH: process.env.PATH,
        NODE_PATH: nodeModules,
        MODEL_STAGE4A: "gemini-explicit-env",
      },
    }
  );
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.strictEqual(res.status, 0, res.stderr || res.stdout);
  const parsed = JSON.parse(res.stdout.trim());
  assert.strictEqual(parsed.a, "gemini-explicit-env", "explicit env must win over .env");
  assert.strictEqual(parsed.b, "gemini-from-dotenv-b", ".env must load when env unset");
});

test("no hardcoded gemini-3.8-flash literals remain in core Stage 4/critique/repair scripts", () => {
  for (const rel of ["generate-briefing.js", "critique-briefing.js", "repair-briefing.js"]) {
    const content = fs.readFileSync(path.join(__dirname, rel), "utf-8");
    assert.ok(
      !content.includes("gemini-3.8-flash"),
      `${rel} still contains hardcoded gemini-3.8-flash`
    );
  }
});

if (failed > 0) {
  console.error(`\nmodels.test.js: ${failed} FAILED, ${passed} passed.`);
} else {
  console.log(`\nmodels.test.js: all ${passed} tests passed.`);
}
