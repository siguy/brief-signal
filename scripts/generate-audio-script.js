#!/usr/bin/env node

/**
 * Brief Signal — Audio script generator
 *
 * Reads the latest briefing from content/briefings/, sends it to Gemini
 * with the audio-script prompt, and saves a spoken-word script to
 * content/audio/. Optionally creates a branch and opens a PR for review.
 *
 * Usage:
 *   node scripts/generate-audio-script.js           # generate script only
 *   node scripts/generate-audio-script.js --pr      # generate + open PR
 *
 * Requires: GOOGLE_API_KEY environment variable
 */

const { GoogleGenAI } = require("@google/genai");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { getModelConfig, thinkingConfigFor } = require("./models.js");

const REPO_ROOT = path.join(__dirname, "..");
const BRIEFINGS_DIR = path.join(REPO_ROOT, "content", "briefings");
const AUDIO_DIR = path.join(REPO_ROOT, "content", "audio");
const PROMPT_PATH = path.join(__dirname, "audio-script-prompt.md");

function defaultRunGit(args, opts = {}) {
  return execFileSync("git", args, { cwd: REPO_ROOT, ...opts });
}

function getLatestBriefing(briefingsDir = BRIEFINGS_DIR) {
  if (!fs.existsSync(briefingsDir)) {
    throw new Error(`No briefings directory found at ${briefingsDir}.`);
  }
  const files = fs
    .readdirSync(briefingsDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .reverse();

  if (files.length === 0) {
    throw new Error(`No briefing files found in ${briefingsDir}.`);
  }
  return {
    name: files[0],
    slug: files[0].replace(".md", ""),
    content: fs.readFileSync(path.join(briefingsDir, files[0]), "utf-8"),
  };
}

function latestBriefingSlugFromTree(names) {
  const files = names
    .map((entry) => path.posix.basename(entry.trim()))
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .reverse();
  return files.length > 0 ? files[0].replace(".md", "") : null;
}

function scriptExistsOnRef(slug, ref = "origin/main", runGit = defaultRunGit) {
  try {
    runGit(["cat-file", "-e", `${ref}:content/audio/${slug}-script.md`], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function checkoutBase(runGit = defaultRunGit) {
  try {
    runGit(["checkout", "main"], { stdio: ["inherit", "inherit", "ignore"] });
  } catch {
    runGit(["checkout", "--detach", "origin/main"], { stdio: "inherit" });
  }
}

function preparePrBranch(runGit = defaultRunGit) {
  runGit(["fetch", "origin", "main"], { stdio: "inherit" });
  const treeOut = runGit(
    ["ls-tree", "--name-only", "origin/main", "content/briefings/"],
    { encoding: "utf-8" }
  );
  const slug = latestBriefingSlugFromTree(String(treeOut).split(/\r?\n/));
  if (!slug) {
    throw new Error("No dated briefing files found on origin/main.");
  }
  const branch = `audio/${slug}`;
  if (scriptExistsOnRef(slug, "origin/main", runGit)) {
    return { branch, slug, createdBranch: false, alreadyExistsOnRef: true };
  }
  runGit(["checkout", "-b", branch, "origin/main"], { stdio: "inherit" });
  return { branch, slug, createdBranch: true, alreadyExistsOnRef: false };
}

function stripCodeFences(text) {
  return text.replace(/^```(?:markdown)?\s*\n?/i, "").replace(/\n?```\s*$/, "");
}

async function main() {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.error("ERROR: GOOGLE_API_KEY environment variable is not set.");
    process.exit(1);
  }

  const openPR = process.argv.includes("--pr");

  // 1. Load audio script prompt
  if (!fs.existsSync(PROMPT_PATH)) {
    console.error(`ERROR: Audio script prompt not found at ${PROMPT_PATH}`);
    process.exit(1);
  }
  const systemPrompt = fs.readFileSync(PROMPT_PATH, "utf-8");

  // 2. In --pr mode, fetch origin/main and cut audio/<slug> BEFORE reading the
  //    briefing, checking script existence, or calling Gemini.
  let branch = null;
  let createdBranch = false;
  if (openPR) {
    const prep = preparePrBranch();
    branch = prep.branch;
    createdBranch = prep.createdBranch;
    if (prep.alreadyExistsOnRef) {
      console.log(`WARN: Audio script already exists on origin/main for ${prep.slug}.`);
      console.log("Delete it on main first if you want to regenerate.");
      return;
    }
  }

  try {
    // 3. Get latest briefing (from freshly cut origin/main in --pr mode)
    const briefing = getLatestBriefing();
    console.log(`Latest briefing: ${briefing.name}`);

    // 4. Check if audio script already exists locally
    const scriptPath = path.join(AUDIO_DIR, `${briefing.slug}-script.md`);
    if (fs.existsSync(scriptPath)) {
      console.log(`WARN: Audio script already exists at ${scriptPath}`);
      console.log("Delete it first if you want to regenerate.");
      return;
    }

    // 5. Call Gemini
    const audioScriptCfg = getModelConfig("audioScript");
    console.log(`Calling Gemini (${audioScriptCfg.model}) to generate audio script...`);
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: audioScriptCfg.model,
      contents: `Convert this briefing into a spoken-word audio script:\n\n${briefing.content}`,
      config: {
        systemInstruction: systemPrompt,
        ...thinkingConfigFor(audioScriptCfg),
      },
    });
    const script = stripCodeFences(response.text);

    // 6. Save script
    if (!fs.existsSync(AUDIO_DIR)) {
      fs.mkdirSync(AUDIO_DIR, { recursive: true });
    }
    fs.writeFileSync(scriptPath, script, "utf-8");

    const wordCount = script.split(/\s+/).length;
    console.log(`\nAudio script generated!`);
    console.log(`  Words: ${wordCount}`);
    console.log(`  Est. duration: ~${Math.round(wordCount / 150)} minutes`);
    console.log(`  Output: ${scriptPath}`);

    // 7. Optionally commit, push, and open PR
    if (openPR) {
      console.log(`\nCommitting on ${branch} and opening PR...`);
      let committed = false;
      try {
        defaultRunGit(["add", scriptPath], { stdio: "inherit" });
        defaultRunGit(
          ["commit", "-m", `Add audio script for ${briefing.slug}`],
          { stdio: "inherit" }
        );
        committed = true;
        defaultRunGit(["push", "-u", "origin", branch], { stdio: "inherit" });

        const prBody = [
          `## Audio Script — ${briefing.slug}`,
          "",
          `Generated from briefing: \`${briefing.name}\``,
          `Word count: ${wordCount} (~${Math.round(wordCount / 150)} min audio)`,
          "",
          "### Review checklist",
          "- [ ] Read through script for natural spoken flow",
          "- [ ] Check tone (warm colleague, not podcast host)",
          "- [ ] Verify no URLs or visual references leaked through",
          "- [ ] Edit any awkward phrasing",
          "",
          "Generate the MP3 on this branch (`npm run audio:generate`), commit + push it here, then merge.",
        ].join("\n");

        const bodyFile = path.join(AUDIO_DIR, `.pr-body-${briefing.slug}.tmp.md`);
        fs.writeFileSync(bodyFile, prBody);
        try {
          execFileSync(
            "gh",
            [
              "pr",
              "create",
              "--title",
              `Audio: ${briefing.slug}`,
              "--body-file",
              bodyFile,
            ],
            { cwd: REPO_ROOT, stdio: "inherit" }
          );
        } finally {
          fs.rmSync(bodyFile, { force: true });
        }
        console.log("PR created. Returning to base.");
      } catch (err) {
        if (committed) {
          console.error(
            `Recovery: branch "${branch}" already has the commit. Push manually with:\n` +
              `  git push -u origin ${branch}\n` +
              `Then open: https://github.com/siguy/brief-signal/pull/new/${branch}`
          );
        }
        throw err;
      }
    }
  } finally {
    if (createdBranch) {
      checkoutBase();
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Fatal error:", err.message || err);
    process.exit(1);
  });
}

module.exports = {
  latestBriefingSlugFromTree,
  scriptExistsOnRef,
  checkoutBase,
  preparePrBranch,
  getLatestBriefing,
  stripCodeFences,
};
