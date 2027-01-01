#!/usr/bin/env node

/**
 * Brief Signal — Centralized Gemini model config loader.
 *
 * Reads role -> model / thinkingLevel defaults from config/models.json and
 * applies per-role environment overrides (MODEL_* and MODEL_*_THINKING).
 * Loads repo-root .env quietly once at module load without overriding already
 * exported environment variables.
 */

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const REPO_ROOT = path.join(__dirname, "..");
const DEFAULT_CONFIG_PATH = path.join(REPO_ROOT, "config", "models.json");
const VALID_THINKING_LEVELS = new Set(["MINIMAL", "LOW", "MEDIUM", "HIGH"]);

// Load repo-root .env quietly for standalone script invocations (npm run lineup,
// npm run redraft, node scripts/...). Missing .env (e.g. CI) is a no-op.
dotenv.config({ path: path.join(REPO_ROOT, ".env"), quiet: true });

function loadConfig(configPath) {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Model config not found at ${configPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  if (!parsed || typeof parsed !== "object" || !parsed.roles || typeof parsed.roles !== "object") {
    throw new Error(`Invalid model config at ${configPath}: expected top-level "roles" object.`);
  }
  return parsed;
}

function resolveModel(role, roleDef, env) {
  const envKey = roleDef.env;
  const rawOverride = envKey ? env[envKey] : undefined;
  if (rawOverride === undefined || rawOverride === "") {
    const fallback = typeof roleDef.model === "string" ? roleDef.model.trim() : "";
    if (!fallback) {
      throw new Error(`Role "${role}" has an empty default model in config/models.json.`);
    }
    return fallback;
  }
  if (typeof rawOverride !== "string" || rawOverride.trim() === "") {
    throw new Error(`Environment override ${envKey} for role "${role}" cannot be whitespace-only.`);
  }
  return rawOverride.trim();
}

function resolveThinkingLevel(role, roleDef, env) {
  const envKey = roleDef.env ? `${roleDef.env}_THINKING` : null;
  const rawOverride = envKey ? env[envKey] : undefined;

  let candidate;
  if (rawOverride === undefined || rawOverride === "") {
    candidate = roleDef.thinkingLevel === undefined ? null : roleDef.thinkingLevel;
  } else {
    candidate = rawOverride;
  }

  if (candidate === null) return null;
  if (typeof candidate !== "string") {
    throw new Error(`Invalid thinkingLevel for role "${role}": expected string or null.`);
  }
  const trimmed = candidate.trim();
  if (trimmed === "") {
    throw new Error(`Environment override ${envKey} for role "${role}" cannot be whitespace-only.`);
  }
  const upper = trimmed.toUpperCase();
  if (upper === "NONE" || upper === "NULL") return null;
  if (!VALID_THINKING_LEVELS.has(upper)) {
    throw new Error(
      `Invalid thinkingLevel "${trimmed}" for role "${role}". ` +
        `Allowed values: ${[...VALID_THINKING_LEVELS].join(", ")}, NONE, or null.`
    );
  }
  return upper;
}

function getModelConfig(role, { configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  const cfg = loadConfig(configPath);
  const roleDef = cfg.roles[role];
  if (!roleDef) {
    throw new Error(
      `Unknown model role: ${role}. Valid roles: ${Object.keys(cfg.roles).join(", ")}.`
    );
  }
  return {
    role,
    model: resolveModel(role, roleDef, env),
    thinkingLevel: resolveThinkingLevel(role, roleDef, env),
  };
}

function thinkingConfigFor(roleConfig) {
  if (!roleConfig || !roleConfig.thinkingLevel) return {};
  return { thinkingConfig: { thinkingLevel: roleConfig.thinkingLevel } };
}

module.exports = {
  getModelConfig,
  thinkingConfigFor,
  VALID_THINKING_LEVELS,
  DEFAULT_CONFIG_PATH,
};
