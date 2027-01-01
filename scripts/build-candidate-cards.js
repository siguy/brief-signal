#!/usr/bin/env node

/**
 * Brief Signal — Deterministic Map-Reduce candidate card condenser.
 *
 * Condenses raw knowledge base markdown (~425–495 KB/week) into compact JSON
 * candidate cards (<=24 KB default) for Stage 4a story selection, classifies
 * T1–T4 source provenance from config/source-tiers.json, strips Stratechery
 * subscriber `access_token=` JWTs, and filters full KB entries for Stage 4b.
 *
 * Track 5 follow-up: `bookmarks-raw-*.json` holds resolved `external_links`
 * for ~32/137 posts whereas the markdown KB keeps only ~6/137 non-t.co URLs;
 * once `/extract-bookmarks` emits resolved links into the KB, those posts
 * will promote automatically without changing this module.
 *
 * Usage:
 *   node scripts/build-candidate-cards.js [--out scripts/logs/cards.json] [--max-bytes 24576]
 */

const fs = require("fs");
const path = require("path");
const {
  splitEntries,
  EMPTY_MARKER_RE,
  normalizeUrl,
  KB_KINDS,
  loadSourceTiers,
} = require("./signal-digest.js");

const DEFAULT_MAX_BYTES = 24576;
const MAX_QUOTE_CHARS = 180;
const SKILLS_DIR = path.join(process.env.HOME, "skills");
const MAX_AGE_DAYS = 14;

const MARQUEE_GUEST_RE =
  /\b(jensen huang|sam altman|dario amodei|sundar pichai|satya nadella|andy jassy|demis hassabis|mark zuckerberg|elon musk|clement delangue|hugging face ceo|ceo|cto|chief scientist|co-?founder)\b/i;

const CLAIM_RISK_PATTERNS = [
  ["rumor_or_unconfirmed", /\b(rumor|rumour|unconfirmed|word is|reportedly|leak(?:ed)?|spotted)\b/i],
  ["pricing_claim", /(\$\d+(?:\.\d+)?\s*(?:\/\s*\$?\d+|per\s+token|\/[mk]\b|%\s*(?:less|cheaper))|\d+%\s*(?:less|cheaper|lower))/i],
  ["sku_or_quota_claim", /\b(quotas?|skus?|identifiers?|preview tier|allowlist)\b/i],
  ["benchmark_claim", /\b(beats?\s+(?:opus|gpt|claude|gemini|llama)|tops?\s+the\s+(?:leaderboard|index)|#\s*1\b|sota)\b/i],
];

const ENTITY_STOPWORDS = new Set([
  "The", "This", "That", "With", "From", "Into", "About", "After", "Before",
  "Over", "Under", "What", "When", "Where", "Why", "How", "Who", "All", "New",
  "Signal", "Analysis", "Notable", "Quotes", "Source", "Duration", "Editorial",
  "Relevance", "Podcast", "Podcasts", "Bookmarks", "Playlist", "YouTube", "RSS",
  "HIGH", "MEDIUM", "LOW", "Week", "Daily", "Inside", "Building", "Using",
  "Episode", "Read", "Watch", "Listen", "Linked", "News", "Update", "Updates",
]);

function decodeJwtPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length < 2) return null;
    const json = Buffer.from(parts[1], "base64url").toString("utf-8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function sanitizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl || "";
  if (!rawUrl.includes("access_token=")) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const token = u.searchParams.get("access_token");
    u.searchParams.delete("access_token");
    // If deleting access_token leaves only the bare root with no post id, decode
    // Stratechery's JWT ent.uri (an ARRAY in real tokens) as fallback.
    if (token && (u.pathname === "/" || u.pathname === "") && !u.searchParams.has("p")) {
      const payload = decodeJwtPayload(token);
      const entUri = payload && payload.ent ? payload.ent.uri : null;
      const resolved = Array.isArray(entUri) ? entUri[0] : entUri;
      if (typeof resolved === "string" && /^https?:\/\//.test(resolved)) {
        return resolved;
      }
    }
    return u.toString();
  } catch {
    return rawUrl.replace(/([?&])access_token=[^&\s)]*&?/g, (_, sep) => (sep === "?" ? "?" : "")).replace(/[?&]$/, "");
  }
}

function stripAccessTokens(text) {
  if (!text) return "";
  return String(text).replace(/https?:\/\/[^\s)\]"'>]+/g, (url) => sanitizeUrl(url));
}

function hostMatches(url, domains) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const full = `${host}${parsed.pathname}`.toLowerCase();
  return domains.some((d) => {
    const target = d.toLowerCase().replace(/^www\./, "");
    if (target.includes("/")) return full.startsWith(target);
    return host === target || host.endsWith(`.${target}`);
  });
}

function isNonSocialExternalUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return host !== "x.com" && host !== "twitter.com" && host !== "t.co";
  } catch {
    return false;
  }
}

function classifySourceTier(entry, tiers = loadSourceTiers()) {
  const t1Handles = new Set((tiers.t1_handles || []).map((h) => h.toLowerCase()));
  const t2Handles = new Set(((tiers.t2_outlets && tiers.t2_outlets.handles) || []).map((h) => h.toLowerCase()));
  const t3Handles = new Set((tiers.t3_builder_handles || []).map((h) => h.toLowerCase()));
  const t1Domains = tiers.t1_domains || [];
  const t2Domains = (tiers.t2_outlets && tiers.t2_outlets.domains) || [];

  const handle = (entry.authorHandle || "").toLowerCase();
  const urls = [...new Set([entry.url, ...(entry.urls || [])].filter(Boolean).map(sanitizeUrl))];

  if (entry.kind === "labnews") return "T1";
  if (handle && t1Handles.has(handle)) return "T1";
  if (urls.some((u) => hostMatches(u, t1Domains))) return "T1";

  if (entry.kind === "podcasts") return "T2";
  if (handle && t2Handles.has(handle)) return "T2";
  if (urls.some((u) => hostMatches(u, t2Domains))) return "T2";

  if (entry.kind === "playlist") return "T3";
  if (handle && t3Handles.has(handle)) return "T3";
  if (urls.some(isNonSocialExternalUrl)) return "T3";

  return "T4";
}

function extractClaimRiskFlags(text) {
  const flags = [];
  for (const [name, re] of CLAIM_RISK_PATTERNS) {
    if (re.test(text || "")) flags.push(name);
  }
  return flags;
}

function extractVerbatimQuote(entryText, maxChars = MAX_QUOTE_CHARS) {
  const lines = String(entryText || "").split("\n");
  // Prefer an explicit bulleted quote from podcast KBs.
  for (const raw of lines) {
    const m = raw.match(/^\s*-\s*"([^"]{15,})"/);
    if (m) {
      return m[1].slice(0, maxChars);
    }
  }
  // Otherwise pick the first substantive prose line from the entry body.
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^(?:\*\*Source|\*\*Duration|\*\*Channel|\*\*Link|\*\*Type|###|-\s*\*\*|>\s*\*)/.test(line)) continue;
    const clean = stripAccessTokens(line);
    if (clean.length >= 20) {
      return clean.slice(0, maxChars);
    }
  }
  return "";
}

function extractEntities(text) {
  const found = [];
  const seen = new Set();
  const matches = String(text || "").match(/\b(?:[A-Z][A-Za-z0-9.+-]{2,}(?:\s+[A-Z][A-Za-z0-9.+-]{1,})?|GKE|TPU|GPU|MCP|ADK|AWS|GCP|LLM|RL|S-1)\b/g) || [];
  for (const raw of matches) {
    const tok = raw.trim();
    if (ENTITY_STOPWORDS.has(tok) || seen.has(tok.toLowerCase())) continue;
    seen.add(tok.toLowerCase());
    found.push(tok);
    if (found.length >= 6) break;
  }
  return found;
}

function extractShowName(entry) {
  if (entry.kind !== "podcasts") return null;
  const m = entry.header.match(/^(.+?)\s*\(\d{4}-\d{2}-\d{2}\)/);
  return m ? m[1].replace(/\s+\d+$/, "").trim() : null;
}

function extractDate(entry) {
  const ev = entry.text.match(/\*\*Event Date:\*\*\s*(\d{4}-\d{2}-\d{2})/i);
  if (ev) return ev[1];
  const hdr = entry.header.match(/\((\d{4}-\d{2}-\d{2})\)/);
  return hdr ? hdr[1] : null;
}

function extractTitle(entry) {
  let title = entry.header
    .replace(/^\[@[^\]]+\]\([^)]+\)\s*(?:\(\d+\s*min\))?/i, (m) => m)
    .replace(/\]\(https?:\/\/[^)]+\)/g, "")
    .replace(/^\[/, "")
    .trim();
  const dash = title.match(/[—-]\s*(.+)$/);
  if (entry.kind === "bookmarks" && dash) title = dash[1].trim();
  const quoted = entry.header.match(/[—-]\s*"([^"]+)"/);
  if (entry.kind === "podcasts" && quoted) title = quoted[1].trim();
  return title.slice(0, 120);
}

function kindPrefix(kind) {
  return { labnews: "ln", podcasts: "pc", bookmarks: "bm", playlist: "pl" }[kind] || "kb";
}

function clusterAndScoreGravity(cards) {
  const entityToKbs = new Map();
  const entityToSources = new Map();
  for (const c of cards) {
    const srcKey = `${c.source_kind}:${c.source_name || c.id}`;
    for (const e of c.entities || []) {
      const k = e.toLowerCase();
      if (k.length < 4) continue;
      if (!entityToKbs.has(k)) entityToKbs.set(k, new Set());
      if (!entityToSources.has(k)) entityToSources.set(k, new Set());
      entityToKbs.get(k).add(c.source_kind);
      entityToSources.get(k).add(srcKey);
    }
  }
  for (const c of cards) {
    const kbs = new Set([c.source_kind]);
    const srcs = new Set([`${c.source_kind}:${c.source_name || c.id}`]);
    for (const e of c.entities || []) {
      const k = e.toLowerCase();
      if (!entityToKbs.has(k)) continue;
      for (const kb of entityToKbs.get(k)) kbs.add(kb);
      for (const s of entityToSources.get(k)) srcs.add(s);
    }
    const tierBoost = { T1: 5, T2: 4, T3: 2, T4: 0 }[c.source_tier] || 0;
    const edBoost = { HIGH: 5, MEDIUM: 2, LOW: 0 }[c.editorial_signal] || 0;
    const gcpBoost = { HIGH: 3, MEDIUM: 1, LOW: 0 }[c.gcp_relevance] || 0;
    const flagBoost = (c.marquee_guest ? 4 : 0) + (c.primary_launch ? 4 : 0);
    c.gravity = {
      distinct_kbs: kbs.size,
      distinct_sources: srcs.size,
      score: kbs.size * 2 + Math.min(srcs.size, 6) + tierBoost + edBoost + gcpBoost + flagBoost,
    };
  }
  return cards;
}

function isProtectedCard(card) {
  return (
    card.source_tier === "T1" ||
    card.editorial_signal === "HIGH" ||
    card.marquee_guest === true ||
    card.primary_launch === true
  );
}

function compactCard(card) {
  const out = {
    id: card.id,
    kind: card.source_kind,
    src: card.source_name,
    date: card.date,
    title: card.title,
    tier: card.source_tier,
    ed: card.editorial_signal,
    gcp: card.gcp_relevance,
    url: card.url,
    entities: card.entities,
    quote: card.quote,
    gravity: card.gravity,
  };
  if (card.external_urls.length) out.ext = card.external_urls;
  if (card.marquee_guest) out.marquee = true;
  if (card.primary_launch) out.launch = true;
  if (card.claim_risk_flags.length) out.risk = card.claim_risk_flags;
  return out;
}

function buildCandidateCards(kbs, { tiers = loadSourceTiers(), maxBytes = DEFAULT_MAX_BYTES } = {}) {
  const allCards = [];
  const counters = {};
  const entryMap = new Map();

  for (const kb of kbs || []) {
    if (!kb || !kb.content || EMPTY_MARKER_RE.test(kb.content)) continue;
    let entries = [];
    try {
      entries = splitEntries(kb);
    } catch (err) {
      console.warn(`WARN: build-candidate-cards skipped ${kb.name}: ${err.message}`);
      continue;
    }
    for (const entry of entries) {
      try {
        const prefix = kindPrefix(kb.kind);
        counters[prefix] = (counters[prefix] || 0) + 1;
        const id = `${prefix}-${String(counters[prefix]).padStart(2, "0")}`;
        const url = sanitizeUrl(entry.url || "");
        const extUrls = [...new Set((entry.urls || []).map(sanitizeUrl))]
          .filter((u) => u && u !== url && isNonSocialExternalUrl(u))
          .slice(0, 3);
        const tier = classifySourceTier({ ...entry, kind: kb.kind }, tiers);
        const flagsLine = entry.text.match(/\*\*Flags:\*\*\s*([^\n]+)/i);
        const marqueeFromFlag = Boolean(flagsLine && /marquee_guest/i.test(flagsLine[1]));
        const launchFromFlag = Boolean(flagsLine && /primary_launch/i.test(flagsLine[1]));
        const marquee = marqueeFromFlag || (kb.kind === "podcasts" && MARQUEE_GUEST_RE.test(entry.header));
        const showName = extractShowName(entry);
        const card = {
          id,
          source_kind: kb.kind,
          source_name: entry.authorHandle ? `@${entry.authorHandle}` : showName || kb.label,
          show_name: showName,
          author_handle: entry.authorHandle || null,
          date: extractDate(entry),
          title: extractTitle(entry),
          url,
          external_urls: extUrls,
          source_tier: tier,
          editorial_signal: entry.editorialSignal || null,
          gcp_relevance: entry.grade || null,
          marquee_guest: marquee,
          primary_launch: launchFromFlag || (kb.kind === "labnews"),
          entities: extractEntities(`${entry.header} ${entry.text.slice(0, 600)}`),
          quote: extractVerbatimQuote(entry.text),
          claim_risk_flags: extractClaimRiskFlags(`${entry.header}\n${entry.text.slice(0, 1200)}`),
        };
        allCards.push(card);
        entryMap.set(id, { kb, entry });
      } catch (err) {
        console.warn(`WARN: skipped malformed KB entry in ${kb.name}: ${err.message}`);
      }
    }
  }

  clusterAndScoreGravity(allCards);

  const sorted = [...allCards].sort((a, b) => {
    const protDiff = (isProtectedCard(b) ? 1 : 0) - (isProtectedCard(a) ? 1 : 0);
    if (protDiff !== 0) return protDiff;
    if (b.gravity.score !== a.gravity.score) return b.gravity.score - a.gravity.score;
    return String(a.id).localeCompare(String(b.id));
  });

  const kept = [];
  let omitted = 0;
  let omittedLowT4 = 0;
  const payload = {
    cards: [],
    omitted_summary: { total_raw: allCards.length, included: 0, omitted: 0, omitted_low_t4: 0 },
  };

  for (const card of sorted) {
    const candidate = isProtectedCard(card) ? compactCard(card) : {
      ...compactCard(card),
      quote: card.quote.slice(0, 110),
    };
    payload.cards.push(candidate);
    payload.omitted_summary = {
      total_raw: allCards.length,
      included: payload.cards.length,
      omitted: allCards.length - payload.cards.length,
      omitted_low_t4: omittedLowT4,
    };
    if (Buffer.byteLength(JSON.stringify(payload), "utf-8") <= maxBytes) {
      kept.push(card);
    } else if (isProtectedCard(card)) {
      // Trim optional fields on protected cards before ever dropping one.
      payload.cards[payload.cards.length - 1] = {
        id: card.id,
        kind: card.source_kind,
        src: card.source_name,
        title: card.title.slice(0, 80),
        tier: card.source_tier,
        ed: card.editorial_signal,
        url: card.url,
        ...(card.marquee_guest ? { marquee: true } : {}),
        ...(card.primary_launch ? { launch: true } : {}),
      };
      if (Buffer.byteLength(JSON.stringify(payload), "utf-8") <= maxBytes) {
        kept.push(card);
      } else {
        payload.cards.pop();
        omitted++;
        if (card.source_tier === "T4") omittedLowT4++;
      }
    } else {
      payload.cards.pop();
      omitted++;
      if (card.source_tier === "T4") omittedLowT4++;
    }
  }

  payload.omitted_summary = {
    total_raw: allCards.length,
    included: kept.length,
    omitted,
    omitted_low_t4: omittedLowT4,
  };
  while (
    payload.cards.length > 0 &&
    Buffer.byteLength(JSON.stringify(payload), "utf-8") > maxBytes
  ) {
    payload.cards.pop();
    const removed = kept.pop();
    omitted++;
    if (removed && removed.source_tier === "T4") omittedLowT4++;
    payload.omitted_summary = {
      total_raw: allCards.length,
      included: kept.length,
      omitted,
      omitted_low_t4: omittedLowT4,
    };
  }

  return {
    cards: kept,
    compact: payload,
    allCards,
    entryMap,
    omitted_summary: payload.omitted_summary,
    bytes: Buffer.byteLength(JSON.stringify(payload), "utf-8"),
  };
}

function selectFullEntriesForLineup(kbs, cards, lineupText) {
  const text = String(lineupText || "");
  const textLower = text.toLowerCase();

  // Compute raw bytes across non-empty KBs.
  const rawBytes = (kbs || []).reduce(
    (sum, kb) => sum + (kb && kb.content && !EMPTY_MARKER_RE.test(kb.content) ? Buffer.byteLength(kb.content, "utf-8") : 0),
    0
  );

  // Build full entry index across all non-empty KBs (not only cards that fit the 24 KB Stage 4a budget).
  const fullBuilt = buildCandidateCards(kbs, { maxBytes: Number.MAX_SAFE_INTEGER });
  const cardById = new Map();
  for (const c of [...fullBuilt.allCards, ...(cards || [])]) {
    if (!cardById.has(c.id)) cardById.set(c.id, c);
  }

  // Extract explicit references from lineup text.
  const idMatches = new Set(
    [...text.matchAll(/\b((?:ln|pc|bm|pl)-\d{2,3})\b/gi)].map((m) => m[1].toLowerCase())
  );
  const handleMatches = new Set(
    [...text.matchAll(/@([A-Za-z0-9_]{2,})/g)].map((m) => m[1].toLowerCase())
  );
  const urlMatches = new Set(
    (text.match(/https?:\/\/[^\s)\]"'>]+/g) || []).map((u) => normalizeUrl(sanitizeUrl(u)))
  );

  const selectedIds = new Set();
  const matchedHandles = new Set();
  const matchedIds = new Set();
  const matchedUrls = new Set();

  for (const c of fullBuilt.allCards) {
    let hit = false;
    if (idMatches.has(c.id.toLowerCase())) {
      hit = true;
      matchedIds.add(c.id.toLowerCase());
    }
    const cUrls = [c.url, ...(c.external_urls || [])].filter(Boolean).map((u) => normalizeUrl(sanitizeUrl(u)));
    for (const u of cUrls) {
      if (urlMatches.has(u)) {
        hit = true;
        matchedUrls.add(u);
      }
    }
    if (c.author_handle && handleMatches.has(c.author_handle.toLowerCase())) {
      hit = true;
      matchedHandles.add(c.author_handle.toLowerCase());
    }
    // Podcast show-name & distinctive episode-title matching so real lineups
    // that name "Uncapped", "Latent Space", "All-In" without URLs never drop podcasts.
    if (c.source_kind === "podcasts" && c.show_name) {
      const showLower = c.show_name.toLowerCase().replace(/\s*\([^)]*\)\s*/g, "").trim();
      if (showLower.length >= 4 && textLower.includes(showLower)) {
        // Match the specific episode if guest/title words appear, else include show's episode
        // when only 1 episode exists for that show or any >=5-char title token matches.
        const showEps = fullBuilt.allCards.filter(
          (x) => x.source_kind === "podcasts" && x.show_name && x.show_name.toLowerCase().includes(showLower)
        );
        const titleTokens = (c.title || "")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 5 && !["about", "their", "which", "would", "could", "inside", "turned"].includes(t));
        const titleHit = titleTokens.some((t) => textLower.includes(t));
        if (showEps.length === 1 || titleHit) {
          hit = true;
        }
      }
    }
    if (hit) selectedIds.add(c.id);
  }

  const unmatchedRefs = [];
  for (const id of idMatches) {
    if (!matchedIds.has(id)) unmatchedRefs.push(`card:${id}`);
  }
  for (const h of handleMatches) {
    if (!matchedHandles.has(h)) unmatchedRefs.push(`@${h}`);
  }
  for (const u of urlMatches) {
    if (!matchedUrls.has(u)) unmatchedRefs.push(`url:${u}`);
  }

  // Group selected raw entry texts by source KB and strip subscriber tokens.
  const byKbName = new Map();
  for (const id of selectedIds) {
    const ref = fullBuilt.entryMap.get(id);
    if (!ref) continue;
    const key = ref.kb.name || ref.kb.kind;
    if (!byKbName.has(key)) byKbName.set(key, []);
    byKbName.get(key).push(stripAccessTokens(ref.entry.text));
  }

  const sections = [];
  for (const [kbName, texts] of byKbName.entries()) {
    sections.push(`## Source (selected): ${kbName}\n\n${texts.join("\n\n")}`);
  }
  const selectedMarkdown = sections.join("\n\n---\n\n");
  return {
    selectedMarkdown,
    selectedIds: [...selectedIds],
    matchedCount: selectedIds.size,
    rawBytes,
    selectedBytes: Buffer.byteLength(selectedMarkdown, "utf-8"),
    unmatchedRefs,
  };
}

function findNewestKbs() {
  const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
  if (!fs.existsSync(SKILLS_DIR)) return [];
  const files = fs
    .readdirSync(SKILLS_DIR)
    .filter((f) => f.endsWith(".md") && KB_KINDS.some((k) => f.startsWith(k.prefix)))
    .filter((f) => fs.statSync(path.join(SKILLS_DIR, f)).mtimeMs >= cutoff)
    .sort((a, b) => fs.statSync(path.join(SKILLS_DIR, b)).mtimeMs - fs.statSync(path.join(SKILLS_DIR, a)).mtimeMs);
  return KB_KINDS.map((k) => {
    const f = files.find((name) => name.startsWith(k.prefix));
    if (!f) return null;
    return { ...k, name: f, content: fs.readFileSync(path.join(SKILLS_DIR, f), "utf-8") };
  }).filter(Boolean);
}

function main() {
  const argv = process.argv.slice(2);
  const outIdx = argv.indexOf("--out");
  const maxIdx = argv.indexOf("--max-bytes");
  const outPath = outIdx !== -1 ? argv[outIdx + 1] : null;
  const maxBytes = maxIdx !== -1 ? Number(argv[maxIdx + 1]) : DEFAULT_MAX_BYTES;
  const kbs = findNewestKbs();
  const result = buildCandidateCards(kbs, { maxBytes });
  const json = JSON.stringify(result.compact, null, 2);
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, "utf-8");
    console.log(
      `Candidate cards: ${result.omitted_summary.included}/${result.omitted_summary.total_raw} included (${result.bytes} bytes) -> ${outPath}`
    );
  } else {
    console.log(json);
  }
}

if (require.main === module) main();

module.exports = {
  buildCandidateCards,
  classifySourceTier,
  sanitizeUrl,
  stripAccessTokens,
  clusterAndScoreGravity,
  extractVerbatimQuote,
  extractEntities,
  selectFullEntriesForLineup,
  loadSourceTiers,
  DEFAULT_MAX_BYTES,
};
