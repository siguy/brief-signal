#!/usr/bin/env node

/**
 * Brief Signal — Deterministic Theme Registry updater.
 *
 * Updates `content/themes.md` from dated edition frontmatter so the living
 * registry never drifts stale between manual `themes-proposed.md` reviews:
 *   1. Updates `**Last updated:** Edition #N (YYYY-MM-DD)`.
 *   2. Replaces the bounded `<!-- AUTO-LEDGER-START --> ... <!-- AUTO-LEDGER-END -->`
 *      block with the last 10 editions (idempotent).
 *   3. Preserves every curated `## ` theme heading, `Led editions:` line (parsed
 *      by scripts/fetch-analytics.js), and `## Notes & open judgment calls`.
 *
 * Optional `--promote <themes-proposed.md>` validates that no existing `## `
 * section heading was dropped before overwriting `content/themes.md`.
 */

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.join(__dirname, "..");
const BRIEFINGS_DIR = path.join(REPO_ROOT, "content", "briefings");
const THEMES_PATH = path.join(REPO_ROOT, "content", "themes.md");
const LEDGER_START = "<!-- AUTO-LEDGER-START -->";
const LEDGER_END = "<!-- AUTO-LEDGER-END -->";
const LEDGER_LIMIT = 10;

function parseEditionFrontmatter(raw, filename = "") {
  const m = String(raw || "").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  const result = {
    file: filename,
    date: filename.replace(/\.md$/, ""),
    edition: null,
    title: "",
    featured_topics: [],
  };
  let inTopics = false;
  for (const line of lines) {
    if (inTopics) {
      const item = line.match(/^\s*-\s+(.+)$/);
      if (item) {
        result.featured_topics.push(item[1].trim().replace(/^["']|["']$/g, ""));
        continue;
      }
      if (/^\S/.test(line)) inTopics = false;
    }
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim().replace(/^["']|["']$/g, "");
    if (key === "edition") result.edition = parseInt(val, 10);
    else if (key === "date" && /^\d{4}-\d{2}-\d{2}$/.test(val)) result.date = val;
    else if (key === "title") result.title = val;
    else if (key === "featured_topics") inTopics = true;
  }
  return Number.isFinite(result.edition) ? result : null;
}

function buildEditionLedger(briefingsDir = BRIEFINGS_DIR, limit = LEDGER_LIMIT) {
  if (!fs.existsSync(briefingsDir)) return [];
  const files = fs
    .readdirSync(briefingsDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .reverse();
  const editions = [];
  for (const f of files) {
    const fm = parseEditionFrontmatter(fs.readFileSync(path.join(briefingsDir, f), "utf-8"), f);
    if (fm) editions.push(fm);
    if (editions.length >= limit) break;
  }
  return editions.sort((a, b) => b.edition - a.edition || b.date.localeCompare(a.date));
}

function renderLedgerBlock(editions) {
  const lines = [
    LEDGER_START,
    "## Recent Editions Ledger (auto-generated)",
    "",
    ...editions.map((e) => {
      const topics = e.featured_topics.length
        ? ` — ${e.featured_topics.map((t) => `\`${t}\``).join(", ")}`
        : "";
      return `- #${e.edition} (${e.date}): ${e.title}${topics}`;
    }),
    LEDGER_END,
  ];
  return lines.join("\n");
}

function updateThemesMarkdown(themesMd, editions) {
  if (!editions || editions.length === 0) return themesMd;
  const latest = editions[0];
  let out = String(themesMd || "");

  const updatedLine = `**Last updated:** Edition #${latest.edition} (${latest.date})`;
  if (/^\*\*Last updated:\*\*.*$/m.test(out)) {
    out = out.replace(/^\*\*Last updated:\*\*.*$/m, updatedLine);
  } else {
    out = `${out.trimEnd()}\n\n${updatedLine}\n`;
  }

  const block = renderLedgerBlock(editions);
  const blockRe = new RegExp(`${LEDGER_START}[\\s\\S]*?${LEDGER_END}`);
  if (blockRe.test(out)) {
    out = out.replace(blockRe, block);
  } else {
    const notesIdx = out.search(/^##\s+Notes\s*&/m);
    if (notesIdx !== -1) {
      out = `${out.slice(0, notesIdx).trimEnd()}\n\n---\n\n${block}\n\n---\n\n${out.slice(notesIdx)}`;
    } else {
      out = `${out.trimEnd()}\n\n---\n\n${block}\n`;
    }
  }
  return out.endsWith("\n") ? out : `${out}\n`;
}

function extractH2Headings(md) {
  return String(md || "")
    .split(/\r?\n/)
    .filter((l) => /^##\s+/.test(l))
    .map((l) => l.replace(/^##\s+/, "").trim())
    .filter((h) => !/^Recent Editions Ledger/i.test(h));
}

function promoteProposedThemes(currentMd, proposedMd) {
  const cleaned = String(proposedMd || "").replace(/^\s*<!--[\s\S]*?-->\s*\r?\n/, "");
  const proposedHeadings = new Set(extractH2Headings(cleaned));
  const missing = extractH2Headings(currentMd).filter((h) => !proposedHeadings.has(h));
  if (missing.length) {
    throw new Error(`Proposed themes file is missing existing section(s): ${missing.join(", ")}`);
  }
  return cleaned;
}

function main() {
  const argv = process.argv.slice(2);
  const promoteIdx = argv.indexOf("--promote");
  const promotePath = promoteIdx !== -1 ? argv[promoteIdx + 1] : null;
  if (!fs.existsSync(THEMES_PATH)) {
    console.error(`ERROR: ${THEMES_PATH} not found.`);
    process.exit(1);
  }
  let current = fs.readFileSync(THEMES_PATH, "utf-8");
  if (promotePath) {
    const proposed = fs.readFileSync(promotePath, "utf-8");
    current = promoteProposedThemes(current, proposed);
  }
  const editions = buildEditionLedger(BRIEFINGS_DIR, LEDGER_LIMIT);
  const updated = updateThemesMarkdown(current, editions);
  fs.writeFileSync(THEMES_PATH, updated, "utf-8");
  console.log(
    `Updated content/themes.md (latest: #${editions[0]?.edition || "?"}, ledger: ${editions.length} editions).`
  );
}

if (require.main === module) main();

module.exports = {
  parseEditionFrontmatter,
  buildEditionLedger,
  updateThemesMarkdown,
  promoteProposedThemes,
  LEDGER_START,
  LEDGER_END,
};
