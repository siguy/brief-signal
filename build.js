const fs = require('fs');
const path = require('path');
const { marked } = require('marked');

const CONTENT_DIR = path.join(__dirname, 'content', 'briefings');
const AUDIO_DIR = path.join(__dirname, 'content', 'audio');
const TEMPLATE_PATH = path.join(__dirname, 'template.html');
const STATIC_DIR = path.join(__dirname, 'static');
const DIST_DIR = path.join(__dirname, 'dist');

// Base path for GitHub Pages subdirectory deployment (e.g. "/brief-signal")
// Set via BASE_PATH env var; defaults to "" for local dev / custom domain
const BASE_PATH = (process.env.BASE_PATH || '').replace(/\/+$/, '');

// Google Form for weekly feedback — replace with your actual form ID and entry ID
// To get the entry ID: Form menu → "Get pre-filled link" → fill Edition Date → "Get link"
const GOOGLE_FORM_BASE_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSeiTx6YoD4obRaed4sVz2oKjV-NubT68YmQPhAZHV4fg3eZWA/viewform';
const GOOGLE_FORM_EDITION_ENTRY = 'entry.659640151';

// Buttondown email subscribe — replace with your Buttondown username after signup
const BUTTONDOWN_USERNAME = 'briefsignal';

function resolveAnalyticsEnabled(env = process.env) {
  if (env.ENABLE_ANALYTICS === '1') return true;
  if (env.ENABLE_ANALYTICS === '0') return false;
  const basePath = (env.BASE_PATH || '').replace(/\/+$/, '');
  return env.VERCEL_ENV === 'production' || Boolean(basePath);
}

function resolveSiteUrl(env = process.env) {
  const explicit = (env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') {
    return 'https://briefsignal.ai';
  }
  return 'https://siguy.github.io/brief-signal';
}

function resolveEditionPrefix(env = process.env) {
  if (Object.prototype.hasOwnProperty.call(env, 'EDITION_PREFIX')) {
    const raw = String(env.EDITION_PREFIX || '').trim().replace(/^\/+|\/+$/g, '');
    return raw ? `/${raw}` : '';
  }
  if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') {
    return '/gcp';
  }
  return '';
}

// GoatCounter analytics snippet — public count endpoint, safe to ship in page source.
// Injected only in production builds (VERCEL_ENV=production, BASE_PATH set, or
// ENABLE_ANALYTICS=1) so local file:// dev and Vercel previews never pollute stats.
// Dashboard: https://briefsignal.goatcounter.com
const ANALYTICS_SNIPPET = resolveAnalyticsEnabled(process.env)
  ? '<script data-goatcounter="https://briefsignal.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>'
  : '';

// Public address, used in share tags and canonical links: scrapers need absolute URLs.
const SITE_URL = resolveSiteUrl(process.env);
const EDITION_PREFIX = resolveEditionPrefix(process.env);
const ROUTE_PREFIX = `${BASE_PATH}${EDITION_PREFIX}`;
const PUBLIC_BASE_URL = `${SITE_URL}${EDITION_PREFIX}`;
const OUTPUT_DIR = EDITION_PREFIX
  ? path.join(DIST_DIR, EDITION_PREFIX.replace(/^\/+/, ''))
  : DIST_DIR;

// Default share image for every page (the picture shown when a link is pasted
// into a chat or post). Source: scripts/share-image/share-image.html
const SHARE_IMAGE_ALT = 'Brief Signal: weekly AI market intelligence, curated by Simon Brief';
const SHARE_IMAGE_TAGS = `<meta property="og:image" content="${SITE_URL}/share-image.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${SHARE_IMAGE_ALT}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${SITE_URL}/share-image.jpg" />
    <meta name="twitter:image:alt" content="${SHARE_IMAGE_ALT}" />`;

// Parse YAML-ish frontmatter (simple key: value pairs between --- fences)
function parseFrontmatter(raw) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    // Strip surrounding quotes
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }
  
  let bodyStr = match[2];
  let sources = '';
  
  // Extract "*Sources: X bookmarks... [Archive](/archive)*"
  const sourceMatch = bodyStr.match(/\n\*(Sources:[\s\S]*?)\*\s*$/);
  if (sourceMatch) {
    // Strip it out of the markdown body and render it to HTML directly for the footer
    bodyStr = bodyStr.replace(sourceMatch[0], '');
    sources = renderMarkdown(sourceMatch[1]).replace(/<\/?p>/g, ''); // strip paragraph wrappers
  }
  
  return { meta, body: bodyStr, sources };
}

// Render markdown and inject custom styling wrappers (e.g. for "Our Play")
// Site-relative link targets an author may use in briefing Markdown. Each needs
// BASE_PATH prepended at build time or it 404s in production: the site is served
// from /brief-signal/, so a bare href="/model-pricing/" resolves to the domain
// root instead. Local dev (BASE_PATH unset) leaves them absolute, which is what
// a file:// preview needs.
//
// Only these known internal destinations are rewritten. A blanket rewrite of
// every leading-slash href would mangle protocol-relative and external URLs.
const INTERNAL_LINKS = ['/model-pricing', '/sellers-edge', '/archive', '/subscribe'];

function applyBasePath(html) {
  let out = html;
  for (const target of INTERNAL_LINKS) {
    out = out.replace(
      new RegExp(`href="${target}/?"`, 'g'),
      `href="${ROUTE_PREFIX}${target}/"`
    );
  }
  return out;
}

function renderMarkdown(md) {
  let html = applyBasePath(marked(md));

  // Wrap the "Our Play" section in a special styled container.
  // This looks for an <h2> that says "Our Play", and wraps it and all following 
  // siblings until the next <h2> or end of file into a special div.
  html = html.replace(
    /(<h2[^>]*>Our Play<\/h2>)([\s\S]*?)(?=<h2|$)/gi, 
    '<div class="our-play-section">\n$1\n$2\n</div>'
  );
  
  return html;
}

// Read time is COMPUTED, never trusted from frontmatter.
//
// The model writes the subtitle, and it wrote "~5 min read" onto every edition
// regardless of length — including Edition #29 at 2,356 words (~10 minutes).
// Because nothing ever contradicted the label, six months of length drift went
// unnoticed. Computing it here means the page can never again claim a read time
// the briefing doesn't have.
const WORDS_PER_MINUTE = 225;

function readTimeMinutes(body) {
  const words = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

// Replace the read-time claim in a subtitle with the computed one, or append it
// when the subtitle carries none.
function withReadTime(subtitle, body) {
  const label = `~${readTimeMinutes(body)} min read`;
  if (!subtitle) return label;
  return /~?\s*\d+\s*min read/i.test(subtitle)
    ? subtitle.replace(/~?\s*\d+\s*min read/i, label)
    : `${subtitle} | ${label}`;
}

// Check if an audio file exists for a given briefing slug
function getAudioPath(slug) {
  const mp3 = path.join(AUDIO_DIR, `${slug}.mp3`);
  return fs.existsSync(mp3) ? mp3 : null;
}

// Read all briefings, sorted newest first
function loadBriefings() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs.readdirSync(CONTENT_DIR)
    .filter(f => f.endsWith('.md'))
    .map(f => {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, f), 'utf-8');
      const { meta, body, sources } = parseFrontmatter(raw);
      const slug = f.replace('.md', '');
      return { ...meta, slug, body, sources, filename: f };
    })
    .sort((a, b) => (b.date || b.slug).localeCompare(a.date || a.slug));
}

// Compute the base prefix for asset paths. On GitHub Pages (BASE_PATH set),
// use the absolute prefix. For local dev (no BASE_PATH), use a relative path
// so file:// URLs work without a server.
function getBase(depth) {
  if (ROUTE_PREFIX) return ROUTE_PREFIX;
  if (depth <= 0) return '.';
  return Array(depth).fill('..').join('/');
}

function render(template, vars) {
  let html = template;
  vars.base = vars.base || ROUTE_PREFIX;
  html = html.replaceAll('{{analytics}}', ANALYTICS_SNIPPET);
  html = html.replaceAll('{{site_url}}', PUBLIC_BASE_URL);
  html = html.replaceAll('{{share_image_tags}}', SHARE_IMAGE_TAGS);
  for (const [key, val] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, val || '');
  }
  return html;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function build() {
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
  const briefings = loadBriefings();

  // Clean dist
  if (fs.existsSync(DIST_DIR)) {
    fs.rmSync(DIST_DIR, { recursive: true });
  }
  ensureDir(DIST_DIR);
  ensureDir(OUTPUT_DIR);

  // Copy static files (keep root share-image.jpg at DIST_DIR and also copy into
  // OUTPUT_DIR so edition-prefixed absolute assets like /gcp/style.css exist).
  if (fs.existsSync(STATIC_DIR)) {
    copyDir(STATIC_DIR, DIST_DIR);
    if (OUTPUT_DIR !== DIST_DIR) {
      copyDir(STATIC_DIR, OUTPUT_DIR);
    }
  }

  if (briefings.length === 0) {
    const html = render(template, {
      title: 'Brief Signal',
      subtitle: 'Weekly AI market intelligence for startup conversations',
      url: '/',
      audio_player: '',
      feedback_cta: '',
      content: '<article><h1>Coming Soon</h1><p>The first briefing is on its way.</p></article>',
    });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), html);
    console.log('Built empty site (no briefings yet)');
    return;
  }

  // Build individual briefing pages
  for (const b of briefings) {
    const briefingDir = path.join(OUTPUT_DIR, 'briefings', b.slug);
    ensureDir(briefingDir);

    // Copy only the images this briefing references. Copying the whole
    // images folder into every edition grew the site past GitHub Pages'
    // 1 GB limit (38 editions x ~34 MB) and made deploys time out.
    copyReferencedImages(b.body, path.join(briefingDir, 'images'));

    // Copy audio file if it exists
    const audioSrc = getAudioPath(b.slug);
    let audioPlayer = '';
    if (audioSrc) {
      const distAudioDir = path.join(OUTPUT_DIR, 'audio');
      ensureDir(distAudioDir);
      const audioFilename = `${b.slug}.mp3`;
      fs.copyFileSync(audioSrc, path.join(distAudioDir, audioFilename));
      const audioUrl = `${getBase(2)}/audio/${audioFilename}`;
      audioPlayer = `<div class="audio-player" id="audioPlayer">
  <button class="audio-play-btn" id="audioPlayBtn" aria-label="Play audio briefing">
    <svg class="audio-icon-play" id="audioIconPlay" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
    <svg class="audio-icon-pause" id="audioIconPause" viewBox="0 0 24 24" fill="currentColor" style="display:none"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
  </button>
  <div class="audio-info">
    <div class="audio-label">Listen to this briefing <span class="audio-beta">(beta)</span></div>
    <div class="audio-time"><span id="audioCurrent">0:00</span> / <span id="audioDuration">0:00</span></div>
  </div>
  <div class="audio-progress-wrap" id="audioProgressWrap">
    <div class="audio-progress-bar" id="audioProgressBar"></div>
  </div>
  <a class="audio-download-btn" href="${audioUrl}" download="brief-signal-${b.slug}.mp3" aria-label="Download audio briefing">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
  </a>
  <audio id="audioElement" preload="metadata" src="${audioUrl}"></audio>
</div>`;
    }

    // Rewrite ./images/ paths to absolute /briefings/slug/images/ for HTML
    const bodyForBriefing = b.body;
    const articleHtml = renderMarkdown(bodyForBriefing);
    const content = `<article>
      ${articleHtml}
    </article>`;

    // Build feedback CTA with pre-filled edition date
    const feedbackUrl = `${GOOGLE_FORM_BASE_URL}?usp=pp_url&${GOOGLE_FORM_EDITION_ENTRY}=${encodeURIComponent(b.date || b.slug)}`;
    const feedbackCta = `<div class="feedback-cta" id="feedbackCta">
  <p class="feedback-label">Signal Check</p>
  <h3 class="feedback-heading">Was this briefing useful?</h3>
  <p class="feedback-subtext">Takes 60 seconds. Your feedback shapes next week's edition.</p>
  <a href="${feedbackUrl}" target="_blank" rel="noopener" class="feedback-cta-btn">Share Feedback</a>
</div>`;

    const html = render(template, {
      title: b.title || b.slug,
      subtitle: withReadTime(b.subtitle, b.body),
      url: `/briefings/${b.slug}/`,
      sources: b.sources || '',
      audio_player: audioPlayer,
      feedback_cta: feedbackCta,
      base: getBase(2), // dist/briefings/slug/ → 2 levels deep
      content,
    });
    fs.writeFileSync(path.join(briefingDir, 'index.html'), html);
  }

  // Build index as redirect to latest briefing's permalink. It carries its own
  // share tags because many link scrapers do not follow a meta refresh.
  const latest = briefings[0];
  const latestUrlRel = `briefings/${latest.slug}/`;
  const latestUrlAbs = `${ROUTE_PREFIX}/briefings/${latest.slug}/`;
  const latestRedirect = ROUTE_PREFIX ? latestUrlAbs : latestUrlRel;
  const indexRedirect = `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="refresh" content="0;url=${latestRedirect}" />
  <link rel="canonical" href="${PUBLIC_BASE_URL}/${latestUrlRel}" />
  <title>Brief Signal</title>
  <meta name="description" content="Weekly AI market intelligence for startup conversations" />
  <meta property="og:title" content="Brief Signal" />
  <meta property="og:description" content="Weekly AI market intelligence for startup conversations" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${PUBLIC_BASE_URL}/" />
  ${SHARE_IMAGE_TAGS}
</head>
<body>
  <p>Redirecting to <a href="${latestRedirect}">the latest briefing</a>...</p>
</body>
</html>`;
  fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), indexRedirect);

  // Build archive page
  ensureDir(path.join(OUTPUT_DIR, 'archive'));
  const archiveBase = ROUTE_PREFIX ? `${ROUTE_PREFIX}/briefings` : '../briefings';
  const archiveItems = briefings.map(b =>
    `<li><a href="${archiveBase}/${b.slug}/"><span class="archive-date">${b.date || b.slug}</span><br><span class="archive-title">${b.title || b.slug}</span></a></li>`
  ).join('\n');
  const archiveContent = `<article>
    <h1>Archive</h1>
    <p class="subtitle">All editions of Brief Signal</p>
    <ul class="archive-list">${archiveItems}</ul>
  </article>`;
  const archivePage = render(template, {
    title: 'Archive',
    subtitle: 'All editions of Brief Signal',
    url: '/archive/',
    audio_player: '',
    feedback_cta: '',
    base: getBase(1), // dist/archive/ → 1 level deep
    content: archiveContent,
  });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'archive', 'index.html'), archivePage);

  // Build subscribe page
  ensureDir(path.join(OUTPUT_DIR, 'subscribe'));
  const subscribeBase = getBase(1); // dist/subscribe/ → 1 level deep
  const formAction = `https://buttondown.com/api/emails/embed-subscribe/${BUTTONDOWN_USERNAME}`;
  const subscribeContent = `<article>
    <div class="subscribe-section">
      <p class="subscribe-label">Weekly Briefing</p>
      <h2 class="subscribe-heading">The founder signal your competitors are missing.</h2>
      <p class="subscribe-pitch">Every week, we distill our POV on what startup founders are reading, building, and debating into a 5-minute briefing. Open source momentum, builder patterns, founder moves — the context that makes your next meeting land differently.</p>
      <form class="subscribe-form" action="${formAction}" method="post">
        <div class="subscribe-fields">
          <input type="text" name="metadata__first_name" placeholder="First name" required class="subscribe-input" />
          <input type="email" name="email" placeholder="Email address" required class="subscribe-input" />
        </div>
        <button type="submit" class="subscribe-btn">Subscribe</button>
      </form>
      <p class="subscribe-fine-print">One email per week. Unsubscribe anytime.</p>
    </div>
  </article>`;
  const subscribePage = render(template, {
    title: 'Never Miss a Signal',
    subtitle: 'Subscribe',
    url: '/subscribe/',
    audio_player: '',
    feedback_cta: '',
    sources: '',
    base: subscribeBase,
    content: subscribeContent,
  });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'subscribe', 'index.html'), subscribePage);

  // Build Model Pricing reference page from content/model-pricing.md.
  //
  // Deliberately a LIVING page, not a per-edition archive like Seller's Edge
  // below: a stale price actively misleads in a way a stale teach does not, so
  // each refresh overwrites this file rather than stacking another section.
  // The "last checked" date in its own frontmatter subtitle is the only
  // freshness signal a reader gets — keep it accurate on every edit.
  //
  // A missing file logs and skips, so the site still builds for anyone who
  // clones without it.
  const PRICING_PATH = path.join(__dirname, 'content', 'model-pricing.md');
  if (fs.existsSync(PRICING_PATH)) {
    const { meta: pricingMeta, body: pricingBody } = parseFrontmatter(
      fs.readFileSync(PRICING_PATH, 'utf-8')
    );
    ensureDir(path.join(OUTPUT_DIR, 'model-pricing'));
    const pricingPage = render(template, {
      title: pricingMeta.title || 'Model Pricing & Performance',
      subtitle: pricingMeta.subtitle || 'Verified reference',
      url: '/model-pricing/',
      audio_player: '',
      feedback_cta: '',
      sources: '',
      base: getBase(1), // dist/model-pricing/ → 1 level deep
      // Each table gets its own horizontally-scrollable container. Without
      // this a wide pricing table makes the whole page scroll sideways on
      // mobile, which breaks every other section too. marked emits bare
      // <table> elements, so the wrapper has to be added here.
      content:
        '<article class="reference-page">' +
        renderMarkdown(pricingBody).replace(
          /<table>([\s\S]*?)<\/table>/g,
          '<div class="table-scroll"><table>$1</table></div>'
        ) +
        '</article>',
    });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'model-pricing', 'index.html'), pricingPage);
    console.log('Built Model Pricing reference page');
  } else {
    console.log('No content/model-pricing.md — skipping Model Pricing page');
  }

  // Build Seller's Edge library page — every edition's teach, compiled
  // newest-first, so the section compounds into a field guide instead of
  // scrolling away with each week's edition.
  ensureDir(path.join(OUTPUT_DIR, 'sellers-edge'));
  const teaches = briefings
    .map(b => {
      const m = b.body.match(/^## (Seller(?:'|’)s Edge[^\n]*)\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
      if (!m) return null;
      return { briefing: b, heading: m[1].trim(), md: m[2].trim() };
    })
    .filter(Boolean);
  const editionBase = ROUTE_PREFIX ? `${ROUTE_PREFIX}/briefings` : '../briefings';
  const teachSections = teaches.map(t => {
    const ed = t.briefing.edition ? `Edition #${t.briefing.edition}` : t.briefing.slug;
    return `<section class="our-play-section">
      <h2>${t.heading}</h2>
      <p class="archive-date"><a href="${editionBase}/${t.briefing.slug}/">${ed} — ${t.briefing.date || t.briefing.slug}</a></p>
      ${renderMarkdown(t.md)}
    </section>`;
  }).join('\n');
  const sellersEdgeContent = `<article>
    <p class="subtitle">One durable mental model per edition — how to think about selling into the AI market, not just what happened this week. Newest first.</p>
    ${teachSections}
  </article>`;
  const sellersEdgePage = render(template, {
    title: "Seller's Edge",
    subtitle: 'The compounding field guide',
    url: '/sellers-edge/',
    audio_player: '',
    feedback_cta: '',
    sources: '',
    base: getBase(1), // dist/sellers-edge/ → 1 level deep
    content: sellersEdgeContent,
  });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'sellers-edge', 'index.html'), sellersEdgePage);
  console.log(`Built Seller's Edge page (${teaches.length} teach(es))`);

  console.log(`Built ${briefings.length} briefing(s):`);
  for (const b of briefings) {
    console.log(`  - ${b.slug}: ${b.title || '(untitled)'}`);
  }
  console.log(`Built subscribe page`);
  console.log(`Output: ${OUTPUT_DIR}`);
}

// Filenames referenced as ./images/<file> in a briefing's markdown.
function referencedImages(markdown) {
  const names = new Set();
  for (const m of markdown.matchAll(/\.\/images\/([^)\s"']+)/g)) names.add(m[1]);
  return [...names];
}

function copyReferencedImages(markdown, destDir) {
  const srcDir = path.join(CONTENT_DIR, 'images');
  const names = referencedImages(markdown);
  if (names.length === 0) return;
  ensureDir(destDir);
  for (const name of names) {
    const src = path.join(srcDir, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(destDir, name));
    else console.warn(`WARN: image not found: ${name}`);
  }
}

function copyDir(src, dest) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      ensureDir(destPath);
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (require.main === module) build();

module.exports = { referencedImages, resolveSiteUrl, resolveAnalyticsEnabled, resolveEditionPrefix };
