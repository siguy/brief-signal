const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  renderEmailBody,
  renderTldrRows,
  buildSubject,
  getLatestBriefing,
  assertAudioExists,
  assertLivePublished,
  resolveNextEndpoint,
  alreadySent,
  main,
  MAX_PAGES,
  SITE_URL,
  resolveSiteUrl,
} = require('./send-email');

function makeResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function run() {
  // --- Existing rendering / subject tests ---
  const tldr = [
    '- **Meta cut Claude usage by 50%,** substituting in-house models.',
    '- **Nadella said models are "insider risks" <b>.** See [the clip](https://example.com/x).',
    '- **Our play:** route to open weights.',
  ].join('\n');

  const rows = renderTldrRows(tldr);
  assert.strictEqual((rows.match(/<tr>/g) || []).length, 3, 'one row per bullet');
  assert.ok(!rows.includes('**'), 'no literal markdown asterisks');
  assert.ok(rows.includes('<strong'), 'bold hooks rendered');
  assert.ok(rows.includes('href="https://example.com/x"'), 'links rendered');
  assert.ok(rows.includes('&lt;b&gt;'), 'HTML in content is escaped');

  const body = renderEmailBody({
    title: 'A & B', subtitle: 'Week of X', tldr, briefingUrl: 'https://example.com/b/',
  });
  assert.ok(body.includes('A &amp; B'), 'title escaped');
  assert.ok(body.includes('href="https://example.com/b/"'), 'CTA link present');
  assert.ok(!/\n\s*\n/.test(body), 'no blank lines (Buttondown markdown pass would break the HTML)');
  assert.ok(!/^ {4}/m.test(body), 'no indented lines (would become markdown code blocks)');
  assert.ok(body.includes('<span style="color: #FAF8F5 !important;">Read the full briefing'), 'button text color survives link styling');

  assert.strictEqual(
    buildSubject({ edition: '34', date: '2026-10-11', subtitle: 'Week of October 5 – October 11 | Edition #34 | ~5 min read', title: 'T' }),
    'Brief Signal | Edition #34 | Oct 11, 2026 | 5 min read'
  );
  assert.strictEqual(buildSubject({ title: 'T' }), 'Brief Signal | T', 'degrades gracefully without edition/date/length');

  // --- New tests: briefing filter, MP3 guard, live check, pagination ---
  const tmpBriefings = makeTempDir('send-email-briefings-');
  const tmpEmpty = makeTempDir('send-email-empty-');
  const tmpAudio = makeTempDir('send-email-audio-');
  try {
    // 1. getLatestBriefing ignores non-dated markdown (README.md sorts above 2026-12-28.md in ASCII)
    fs.writeFileSync(path.join(tmpBriefings, 'README.md'), '---\ntitle: "Readme"\n---\n');
    fs.writeFileSync(path.join(tmpBriefings, '2026-12-28-v1.md'), '---\ntitle: "V1"\nedition: 45\n---\n');
    fs.writeFileSync(
      path.join(tmpBriefings, '2026-12-28.md'),
      '---\ntitle: "Real Edition"\ndate: "2026-12-28"\nedition: 45\n---\n\n## TLDR\n\n- **One:** item.\n'
    );
    const latest = getLatestBriefing(tmpBriefings);
    assert.strictEqual(latest.slug, '2026-12-28');
    assert.strictEqual(latest.title, 'Real Edition');
    assert.strictEqual(latest.edition, '45');
    assert.throws(() => getLatestBriefing(tmpEmpty), /No briefings found/);

    // 2. assertAudioExists passes on non-empty .mp3; throws on missing or 0-byte
    assert.throws(() => assertAudioExists('2026-12-28', tmpAudio), /2026-12-28\.mp3/);
    fs.writeFileSync(path.join(tmpAudio, '2026-12-28.mp3'), Buffer.alloc(0));
    assert.throws(() => assertAudioExists('2026-12-28', tmpAudio), /empty|0 bytes/i);
    fs.writeFileSync(path.join(tmpAudio, '2026-12-28.mp3'), Buffer.from('ID3fake'));
    assert.ok(assertAudioExists('2026-12-28', tmpAudio).endsWith('2026-12-28.mp3'));

    // 3. assertLivePublished: HEAD 200, 405 -> GET fallback, 503 retry, 404 reject
    {
      const seen = [];
      await assertLivePublished('2026-12-28', {
        siteUrl: 'https://example.com',
        async fetchImpl(url, opts) {
          seen.push({ url, method: opts.method });
          return makeResponse({}, 200);
        },
      });
      assert.deepStrictEqual(
        seen.map(s => `${s.method} ${s.url}`),
        [
          'HEAD https://example.com/briefings/2026-12-28/',
          'HEAD https://example.com/audio/2026-12-28.mp3',
        ]
      );
    }
    {
      const methods = [];
      await assertLivePublished('2026-12-28', {
        siteUrl: 'https://example.com',
        async fetchImpl(url, opts) {
          methods.push(opts.method);
          if (opts.method === 'HEAD') return makeResponse({}, 405);
          return makeResponse({}, 200);
        },
      });
      assert.ok(methods.includes('GET'), '405 on HEAD must fall back to GET');
    }
    {
      let calls = 0;
      await assertLivePublished('2026-12-28', {
        siteUrl: 'https://example.com',
        async fetchImpl(url) {
          if (url.endsWith('.mp3')) {
            calls += 1;
            return makeResponse({}, calls === 1 ? 503 : 200);
          }
          return makeResponse({}, 200);
        },
      });
      assert.strictEqual(calls, 2, '503 should retry once');
    }
    await assert.rejects(
      () =>
        assertLivePublished('2026-12-28', {
          siteUrl: 'https://example.com',
          async fetchImpl(url) {
            return makeResponse({}, url.endsWith('.mp3') ? 404 : 200);
          },
        }),
      /404/
    );

    // 4. resolveNextEndpoint + alreadySent pagination, early-stop, guards
    assert.strictEqual(
      resolveNextEndpoint('https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=2'),
      'emails?ordering=-creation_date&page=2'
    );
    assert.strictEqual(
      resolveNextEndpoint('/v1/emails/?ordering=-creation_date&page=3'),
      'emails?ordering=-creation_date&page=3'
    );
    assert.throws(() => resolveNextEndpoint('https://evil.example/v1/emails?page=2'), /origin/i);
    assert.throws(() => resolveNextEndpoint('https://api.buttondown.com/v1/subscribers'), /path/i);

    const briefing45 = { edition: '45', date: '2026-12-28', title: 'Edition 45' };

    // 4a. ordering=-creation_date on first call; match found on page 2 (absolute next)
    {
      const urls = [];
      const found = await alreadySent(briefing45, {
        apiKey: 'test-key',
        async fetchImpl(url) {
          urls.push(url);
          if (urls.length === 1) {
            return makeResponse({
              results: [{ subject: '[TEST] Brief Signal | Edition #45 | Dec 28, 2026', creation_date: '2026-12-28T10:00:00Z' }],
              next: 'https://api.buttondown.com/v1/emails?ordering=-creation_date&page=2',
            });
          }
          return makeResponse({
            results: [{ subject: 'Brief Signal | Edition #45 | Dec 28, 2026 | 5 min read', creation_date: '2026-12-28T09:00:00Z' }],
            next: null,
          });
        },
      });
      assert.strictEqual(found, true);
      assert.ok(urls[0].includes('ordering=-creation_date'), 'first call must order by -creation_date');
      assert.strictEqual(urls.length, 2);
    }

    // 4b. trailing-slash absolute next + relative next
    {
      const urls = [];
      const found = await alreadySent(briefing45, {
        apiKey: 'test-key',
        async fetchImpl(url) {
          urls.push(url);
          if (urls.length === 1) {
            return makeResponse({
              results: [{ subject: null, creation_date: '2026-12-28T10:00:00Z' }],
              next: 'https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=2',
            });
          }
          if (urls.length === 2) {
            return makeResponse({
              results: [{ creation_date: '2026-12-27T10:00:00Z' }],
              next: '/v1/emails/?ordering=-creation_date&page=3',
            });
          }
          return makeResponse({
            results: [{ subject: 'Brief Signal | Edition #45 | Dec 28, 2026 | 5 min read', creation_date: '2026-12-27T09:00:00Z' }],
            next: null,
          });
        },
      });
      assert.strictEqual(found, true);
      assert.strictEqual(urls.length, 3);
    }

    // 4c. Null-safe subjects and [TEST] drafts return false when next is null
    {
      const found = await alreadySent(briefing45, {
        apiKey: 'test-key',
        async fetchImpl() {
          return makeResponse({
            results: [
              { subject: null, creation_date: '2026-12-28T10:00:00Z' },
              { subject: '[TEST] Brief Signal | Edition #45 | Dec 28, 2026', creation_date: '2026-12-28T09:00:00Z' },
            ],
            next: null,
          });
        },
      });
      assert.strictEqual(found, false);
    }

    // 4d. 30-day early-stop across 25+ simulated pages
    {
      let calls = 0;
      const found = await alreadySent(briefing45, {
        apiKey: 'test-key',
        async fetchImpl() {
          calls += 1;
          const date = calls === 1 ? '2026-12-21T10:00:00Z' : '2026-11-15T10:00:00Z';
          return makeResponse({
            results: [{ subject: `Brief Signal | Edition #${44 - calls} | old`, creation_date: date }],
            next: calls < 25 ? `https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=${calls + 1}` : null,
          });
        },
      });
      assert.strictEqual(found, false);
      assert.ok(calls < MAX_PAGES, `expected early stop before MAX_PAGES, got ${calls}`);
      assert.strictEqual(calls, 2);
    }

    // 4e. Boundary page: match on same page as >30-day email is still found
    {
      const found = await alreadySent(briefing45, {
        apiKey: 'test-key',
        async fetchImpl() {
          return makeResponse({
            results: [
              { subject: 'Brief Signal | Edition #45 | Dec 28, 2026', creation_date: '2026-12-28T10:00:00Z' },
              { subject: 'Brief Signal | Edition #30 | old', creation_date: '2026-09-01T10:00:00Z' },
            ],
            next: 'https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=2',
          });
        },
      });
      assert.strictEqual(found, true);
    }

    // 4f. Fail closed when creation_date is corrupt/missing or briefing.date is missing
    await assert.rejects(
      () => {
        let p = 0;
        return alreadySent(briefing45, {
          apiKey: 'test-key',
          async fetchImpl() {
            p += 1;
            return makeResponse({
              results: [{ subject: 'Old edition', creation_date: 'not-a-date' }],
              next: `https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=${p + 1}`,
            });
          },
        });
      },
      /exceeded 20 pages/i
    );
    await assert.rejects(
      () => {
        let p = 0;
        return alreadySent({ edition: '45', title: 'Edition 45' }, {
          apiKey: 'test-key',
          async fetchImpl() {
            p += 1;
            return makeResponse({
              results: [{ subject: 'Old edition', creation_date: '2025-01-01T00:00:00Z' }],
              next: `https://api.buttondown.com/v1/emails/?ordering=-creation_date&page=${p + 1}`,
            });
          },
        });
      },
      /exceeded 20 pages/i
    );

    // 4g. Cycle detection throws
    await assert.rejects(
      () =>
        alreadySent(briefing45, {
          apiKey: 'test-key',
          async fetchImpl() {
            return makeResponse({
              results: [{ subject: 'Old edition', creation_date: '2026-12-28T10:00:00Z' }],
              next: 'https://api.buttondown.com/v1/emails?ordering=-creation_date&page=1',
            });
          },
        }),
      /cycle|repeated/i
    );

    // 5. main() fails on missing local MP3 before making ANY fetch call
    {
      const emptyAudio = makeTempDir('send-email-no-mp3-');
      let fetchCount = 0;
      try {
        await assert.rejects(
          () =>
            main({
              contentDir: tmpBriefings,
              audioDir: emptyAudio,
              siteUrl: 'https://example.com',
              fetchImpl: async () => {
                fetchCount += 1;
                return makeResponse({}, 200);
              },
            }),
          /2026-12-28\.mp3/
        );
        assert.strictEqual(fetchCount, 0, 'must not call fetch when local MP3 is missing');
      } finally {
        fs.rmSync(emptyAudio, { recursive: true, force: true });
      }
    }

    // 6. resolveSiteUrl defaults to briefsignal.ai/gcp while keeping SITE_URL origin-only
    assert.strictEqual(resolveSiteUrl({}), 'https://briefsignal.ai/gcp');
    assert.strictEqual(resolveSiteUrl({ SITE_URL: '   ' }), 'https://briefsignal.ai/gcp');
    assert.strictEqual(
      resolveSiteUrl({ SITE_URL: '  https://siguy.github.io/brief-signal///  ' }),
      'https://siguy.github.io/brief-signal'
    );
    assert.strictEqual(
      resolveSiteUrl({ SITE_URL: 'https://briefsignal.ai', EDITION_PREFIX: '/gcp' }),
      'https://briefsignal.ai/gcp'
    );
    assert.strictEqual(
      resolveSiteUrl({ SITE_URL: 'https://briefsignal.ai/gcp' }),
      'https://briefsignal.ai/gcp'
    );
    assert.strictEqual(resolveSiteUrl({ EDITION_PREFIX: '' }), 'https://briefsignal.ai');
    assert.strictEqual(SITE_URL, resolveSiteUrl(process.env));
    if (!process.env.SITE_URL && !('EDITION_PREFIX' in process.env)) {
      assert.strictEqual(SITE_URL, 'https://briefsignal.ai/gcp');
    }

    // 6b. Default main() targets /gcp/briefings/ and /gcp/audio/
    {
      const calledUrls = [];
      let postedBody = null;
      await main({
        contentDir: tmpBriefings,
        audioDir: tmpAudio,
        siteUrl: resolveSiteUrl({}),
        apiKey: 'test-key',
        async fetchImpl(url, opts = {}) {
          calledUrls.push(`${opts.method || 'GET'} ${url}`);
          if (url.includes('/v1/emails?ordering=-creation_date')) {
            return makeResponse({ results: [], next: null });
          }
          if (opts.method === 'POST' && url.endsWith('/v1/emails')) {
            postedBody = JSON.parse(opts.body);
            return makeResponse({ id: 'email_gcp_1' });
          }
          return makeResponse({}, 200);
        },
      });
      assert.deepStrictEqual(calledUrls.slice(0, 2), [
        'HEAD https://briefsignal.ai/gcp/briefings/2026-12-28/',
        'HEAD https://briefsignal.ai/gcp/audio/2026-12-28.mp3',
      ]);
      assert.ok(
        postedBody && postedBody.body.includes('href="https://briefsignal.ai/gcp/briefings/2026-12-28/"'),
        'default email CTA href must point to /gcp/briefings/'
      );
    }

    // 7. assertLivePublished and main() strip multiple trailing slashes on override URL
    {
      const calledUrls = [];
      let postedBody = null;
      await main({
        contentDir: tmpBriefings,
        audioDir: tmpAudio,
        siteUrl: 'https://siguy.github.io/brief-signal///',
        apiKey: 'test-key',
        async fetchImpl(url, opts = {}) {
          calledUrls.push(`${opts.method || 'GET'} ${url}`);
          if (url.includes('/v1/emails?ordering=-creation_date')) {
            return makeResponse({ results: [], next: null });
          }
          if (opts.method === 'POST' && url.endsWith('/v1/emails')) {
            postedBody = JSON.parse(opts.body);
            return makeResponse({ id: 'email_123' });
          }
          return makeResponse({}, 200);
        },
      });
      assert.deepStrictEqual(calledUrls.slice(0, 2), [
        'HEAD https://siguy.github.io/brief-signal/briefings/2026-12-28/',
        'HEAD https://siguy.github.io/brief-signal/audio/2026-12-28.mp3',
      ]);
      assert.ok(
        postedBody && postedBody.body.includes('href="https://siguy.github.io/brief-signal/briefings/2026-12-28/"'),
        'email CTA href must strip multiple trailing slashes'
      );
    }

    // 8. Missing BUTTONDOWN_API_KEY throws when no apiKey is injected
    const prevKey = process.env.BUTTONDOWN_API_KEY;
    delete process.env.BUTTONDOWN_API_KEY;
    try {
      await assert.rejects(
        () => alreadySent(briefing45, { fetchImpl: async () => makeResponse({ results: [], next: null }) }),
        /BUTTONDOWN_API_KEY env var not set/
      );
    } finally {
      if (prevKey !== undefined) process.env.BUTTONDOWN_API_KEY = prevKey;
    }
  } finally {
    fs.rmSync(tmpBriefings, { recursive: true, force: true });
    fs.rmSync(tmpEmpty, { recursive: true, force: true });
    fs.rmSync(tmpAudio, { recursive: true, force: true });
  }

  console.log('send-email tests passed');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
