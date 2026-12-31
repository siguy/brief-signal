// Tests for build.js image handling.
// Run: node build.test.js
//
// Why: build.js used to copy the whole images folder into every edition,
// which pushed the site past GitHub Pages' 1 GB limit and made deploys time out.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { referencedImages } = require('./build');

let failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ok   ${name}`); }
  catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
}

test('referencedImages finds ./images/ references once each', () => {
  const md = '![a](./images/one.jpg)\ntext\n![b](./images/two.png)\n![a again](./images/one.jpg)';
  assert.deepStrictEqual(referencedImages(md).sort(), ['one.jpg', 'two.png']);
});

test('referencedImages ignores other links', () => {
  assert.deepStrictEqual(referencedImages('[x](https://example.com/images/a.jpg)'), []);
});

// Full build: each edition folder holds only the images its markdown uses.
execFileSync('node', [path.join(__dirname, 'build.js')], { stdio: 'ignore' });
const DIST = path.join(__dirname, 'dist', 'briefings');
const CONTENT = path.join(__dirname, 'content', 'briefings');

test('each edition copies only its referenced images', () => {
  for (const file of fs.readdirSync(CONTENT).filter(f => f.endsWith('.md'))) {
    const slug = file.replace(/\.md$/, '');
    const imgDir = path.join(DIST, slug, 'images');
    const copied = fs.existsSync(imgDir) ? fs.readdirSync(imgDir).sort() : [];
    const wanted = referencedImages(fs.readFileSync(path.join(CONTENT, file), 'utf8'))
      .filter(n => fs.existsSync(path.join(CONTENT, 'images', n))).sort();
    assert.deepStrictEqual(copied, wanted, `${slug}: copied ${copied.length}, references ${wanted.length}`);
  }
});

test('built site stays well under the 1 GB Pages limit', () => {
  const size = (dir) => fs.readdirSync(dir, { withFileTypes: true })
    .reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
  const mb = size(path.join(__dirname, 'dist')) / 1e6;
  assert.ok(mb < 500, `dist is ${mb.toFixed(0)} MB`);
});

// Share tags: link scrapers need absolute URLs, and the homepage is a redirect
// page built separately from template.html, so check every generated page.
const SITE = 'https://siguy.github.io/brief-signal';
const DIST_ROOT = path.join(__dirname, 'dist');
const pages = fs.readdirSync(DIST_ROOT, { recursive: true })
  .filter(f => path.basename(f) === 'index.html');
const metaValues = (html, key) =>
  [...html.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`, 'g'))].map(m => m[1]);

test('every page carries exactly one set of share tags', () => {
  const editions = fs.readdirSync(CONTENT).filter(f => f.endsWith('.md')).length;
  assert.ok(pages.includes('index.html') && pages.length > editions, `only ${pages.length} pages found`);
  for (const page of pages) {
    const html = fs.readFileSync(path.join(DIST_ROOT, page), 'utf8');
    const route = page.replace(/index\.html$/, '');
    const expected = {
      'og:image': `${SITE}/share-image.jpg`,
      'og:image:width': '1200',
      'og:image:height': '630',
      'twitter:image': `${SITE}/share-image.jpg`,
      'twitter:card': 'summary_large_image',
      'og:url': `${SITE}/${route}`,
    };
    for (const [key, value] of Object.entries(expected)) {
      assert.deepStrictEqual(metaValues(html, key), [value], `${page}: ${key}`);
    }
    for (const key of ['og:title', 'og:image:alt', 'twitter:image:alt']) {
      const found = metaValues(html, key);
      assert.ok(found.length === 1 && found[0], `${page}: ${key}`);
    }
  }
});

test('share image ships in dist as a 1200x630 JPEG under 300 KB', () => {
  const buf = fs.readFileSync(path.join(DIST_ROOT, 'share-image.jpg'));
  assert.ok(buf.length < 300 * 1024, `${buf.length} bytes`);
  // Walk JPEG segments to the start-of-frame marker, which holds height and width.
  let i = 2;
  while (i < buf.length && !(buf[i + 1] >= 0xc0 && buf[i + 1] <= 0xc2)) i += 2 + buf.readUInt16BE(i + 2);
  assert.deepStrictEqual([buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)], [1200, 630]);
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nAll build tests passed');
