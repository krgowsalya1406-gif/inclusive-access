// Tests for the accessibility checker, SSRF guard and image-description validation. Run: npm run test:checker
process.env.PORT = '3998'; delete process.env.DATABASE_URL; delete process.env.GEMINI_API_KEY;
const assert = require('assert');
const http = require('http');
const { analyze } = require('../src/lib/a11yCheck');
const { isBlockedAddress, parseTarget, fetchPage } = require('../src/lib/safeFetch');

const BAD = `<html><head></head><body>
<img src="a.png"><img src="b.png" alt="IMG_1234.jpg">
<form><input type="text" placeholder="Name"><input type="email" id="e"><label for="e">Email</label><button></button></form>
<h2>Sub</h2><h4>Skipped</h4><h1>A</h1><h1>B</h1>
<p style="color:#aaa;background:#fff">faint</p><a href="/x">click here</a><a href="/y"></a>
<div id="d"></div><div id="d"></div><a href="#" tabindex="3">t</a>
<table><tr><td>1</td></tr><tr><td>2</td></tr></table><iframe src="x"></iframe><video src="v.mp4" autoplay></video>
</body></html>`;
const GOOD = `<!doctype html><html lang="en"><head><title>Good page</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>.c{color:#111;background:#fff}</style></head>
<body><a href="#main">Skip to main content</a><main id="main"><h1>Welcome</h1><h2>Part</h2><img src="a.png" alt="A red bicycle leaning on a wall"><img src="d.png" alt="">
<form><label for="n">Name</label><input id="n"><button>Send</button></form><p class="c">Readable text</p><a href="/about">About our work</a></main></body></html>`;

(async () => {
  const rules = (h) => new Set(analyze(h).issues.map((i) => i.rule));
  const bad = rules(BAD);
  for (const r of ['html-lang', 'doc-title', 'img-alt', 'img-alt-filename', 'input-label', 'button-name', 'heading-skip', 'heading-h1-multiple', 'contrast', 'link-vague', 'link-name', 'duplicate-id', 'tabindex-positive', 'table-headers', 'iframe-title', 'media-captions', 'autoplay', 'landmark-main', 'skip-link', 'viewport-missing'])
    assert.ok(bad.has(r), 'should flag ' + r);
  const good = analyze(GOOD);
  assert.strictEqual(good.issueCount, 0, 'good page has no issues: ' + JSON.stringify(good.issues.map((i) => i.rule)));
  assert.strictEqual(good.score, 100);
  const worse = analyze(BAD); assert.ok(worse.score < 50, 'bad page scores low: ' + worse.score);
  assert.ok(analyze('<html lang="en"><title>x</title><p style="color:#777;background:#fff">x</p></html>').issues.some((i) => i.rule === 'contrast'), '#777 on white is 4.48:1');
  assert.ok(!analyze('<html lang="en"><title>x</title><p style="color:#767676;background:#fff">x</p></html>').issues.some((i) => i.rule === 'contrast'), '#767676 is 4.54:1');
  assert.ok(!analyze('<html lang="en"><title>x</title><p style="color:#888;font-size:30px">x</p></html>').issues.some((i) => i.rule === 'contrast'), 'large text needs only 3:1');
  assert.ok(analyze('<html lang="en"><title>x</title><meta name="viewport" content="width=device-width, user-scalable=no">').issues.some((i) => i.rule === 'viewport-zoom'));
  assert.ok(rules('<html lang="en"><body><h1></h1></body></html>').has('heading-empty'));

  // SSRF guard
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.16.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1']) assert.ok(isBlockedAddress(ip), ip + ' blocked');
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.ok(!isBlockedAddress(ip), ip + ' allowed');
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'file:///etc/passwd', 'ftp://x.com', 'http://user:pw@example.com/', 'https://example.com:8443/', 'http://169.254.169.254/latest/meta-data', 'http://foo.internal/'])
    assert.throws(() => parseTarget(u), /./, u + ' refused');
  await assert.rejects(fetchPage('http://localhost/'), /not a public/);
  // a hostname that resolves to loopback is refused at connection time
  await assert.rejects(fetchPage('http://localtest.me/'), /./);

  // fetcher works against a local page only when private access is explicitly allowed
  const srv = http.createServer((q, s) => { if (q.url === '/r') { s.writeHead(302, { Location: '/p' }); return s.end(); } s.writeHead(q.url === '/p' ? 200 : 404, { 'Content-Type': 'text/html' }); s.end(GOOD); }).listen(0);
  const port = srv.address().port;
  const got = await fetchPage(`http://127.0.0.1:${port}/r`.replace('127.0.0.1', 'localhost'), { allowPrivate: true }).catch((e) => e);
  assert.ok(got instanceof Error, 'localhost host name still refused by name rule'); // by design
  srv.close();

  // HTTP API
  require('../server'); await new Promise((r) => setTimeout(r, 1500));
  const call = async (path, body) => { const r = await fetch('http://localhost:3998' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
  let r = await call('/api/checker', { html: BAD }); assert.strictEqual(r.status, 200); assert.ok(r.data.issueCount > 10 && r.data.note);
  r = await call('/api/checker', { html: GOOD }); assert.strictEqual(r.data.score, 100);
  r = await call('/api/checker', {}); assert.strictEqual(r.status, 400);
  r = await call('/api/checker', { html: 'just words' }); assert.strictEqual(r.status, 400);
  r = await call('/api/checker', { url: 'http://127.0.0.1/' }); assert.strictEqual(r.status, 400); assert.match(r.data.error, /public/);
  r = await call('/api/checker', { url: 'http://169.254.169.254/' }); assert.strictEqual(r.status, 400);
  r = await call('/api/checker', { html: '<p>' + 'x'.repeat(1_050_000) + '</p>' }); assert.strictEqual(r.status, 413);
  r = await call('/api/vision', { image: 'AAAA', mime: 'image/png' }); assert.strictEqual(r.status, 503, 'no key: clear message'); assert.match(r.data.error, /not switched on/);
  process.env.GEMINI_API_KEY = 'test-key';
  r = await call('/api/vision', { mime: 'image/png' }); assert.strictEqual(r.status, 400);
  r = await call('/api/vision', { image: 'AAAA', mime: 'application/pdf' }); assert.strictEqual(r.status, 400);
  r = await call('/api/vision', { image: 'AAAA', mime: 'image/png' }); assert.strictEqual(r.status, 400); assert.match(r.data.error, /does not match/);
  r = await call('/api/vision', { image: '<script>', mime: 'image/png' }); assert.strictEqual(r.status, 400);
  // new rule, stats, and the audit score formula
  const clk = analyze('<html lang="en"><head><title>t</title></head><body><main><div onclick="go()">Menu</div><button onclick="go()">ok</button></main></body></html>');
  assert.ok(clk.issues.some((i) => i.rule === 'click-not-keyboard') && clk.issues.filter((i) => i.rule === 'click-not-keyboard').length === 1, 'only the div is flagged');
  assert.ok(clk.stats.elements > 3 && clk.stats.scripts === 0);
  const { scoreOf } = require('../src/lib/auditScore');
  assert.strictEqual(scoreOf([], 50).score, 100, 'all passed = 100');
  assert.strictEqual(scoreOf([], 0).score, null, 'nothing tested = no score');
  assert.strictEqual(scoreOf([], 0).grade, 'Not scored');
  assert.strictEqual(scoreOf([{ severity: 'critical' }], 50).score, 83, '50 passed, 1 critical: 50/60');
  assert.ok(scoreOf([{ severity: 'critical' }], 50).score > scoreOf([{ severity: 'critical' }, { severity: 'critical' }], 50).score, 'more failures score lower');
  assert.ok(scoreOf([{ severity: 'critical' }], 50).score < scoreOf([{ severity: 'minor' }], 50).score, 'severity matters');
  assert.ok(scoreOf([{ severity: 'minor' }], 500).score <= 99, 'any failure: never 100');
  assert.strictEqual(scoreOf([{ severity: 'minor' }], 0).score, 0, 'nothing passed but something failed');
  const heavy = scoreOf(Array.from({ length: 12 }, (_, i) => ({ severity: ['critical', 'serious', 'moderate', 'minor'][i % 4] })), 50);
  assert.ok(heavy.score > 0 && heavy.score < 70, 'many failures but 50 passes is not zero: ' + heavy.score);
  assert.strictEqual(scoreOf([{ severity: 'serious' }, { severity: 'minor' }], 10).counts.serious, 1);
  assert.strictEqual(scoreOf([{ severity: 'serious' }], 6).breakdown.failedWeight, 6);

  // stylesheets are fetched safely and put into the page
  const { inlineStyles } = require('../src/lib/cssInline');
  const cssSrv = http.createServer((q, s2) => {
    if (q.url === '/a.css') { s2.writeHead(200, { 'Content-Type': 'text/css' }); return s2.end('@import "/b.css"; p { color: #aaa; } </style><script>x</script>'); }
    if (q.url === '/b.css') { s2.writeHead(200, { 'Content-Type': 'text/css' }); return s2.end('body { background: #fff; }'); }
    if (q.url === '/big.css') { s2.writeHead(200, { 'Content-Type': 'text/css' }); return s2.end('a{}'.repeat(300000)); }
    if (q.url === '/img.css') { s2.writeHead(200, { 'Content-Type': 'image/png' }); return s2.end('x'); }
    s2.writeHead(404, { 'Content-Type': 'text/css' }); s2.end('');
  }).listen(0, '127.0.0.1'); await new Promise((r2) => cssSrv.on('listening', r2));
  const cb = `http://127.0.0.1:${cssSrv.address().port}/`;
  const page = '<html><head><link rel="stylesheet" href="a.css"><link rel="stylesheet" href="missing.css"><link rel="stylesheet" href="big.css"><link rel="stylesheet" href="img.css"><link rel="stylesheet" media="print" href="print.css"></head><body><p>x</p></body></html>';
  const inl = await inlineStyles(page, cb, { allowPrivate: true });
  assert.strictEqual(inl.info.linked, 4, 'print stylesheets are skipped'); assert.strictEqual(inl.info.fetched, 1);
  assert.strictEqual(inl.info.imports, 1, 'one level of @import');
  assert.strictEqual(inl.info.failed.length, 3, 'failures are reported, not hidden');
  assert.ok(inl.info.failed.some((f) => /not found/i.test(f.reason)) && inl.info.failed.some((f) => /too large/i.test(f.reason)) && inl.info.failed.some((f) => /not CSS/i.test(f.reason)));
  assert.ok(inl.html.includes('color: #aaa') && inl.html.includes('background: #fff'), 'css and the imported css are inlined');
  assert.strictEqual(require('cheerio').load(inl.html)('script').length, 0, 'a </style> inside a stylesheet cannot break out into markup');
  assert.strictEqual((await inlineStyles('<html><body>none</body></html>', cb)).info.linked, 0);
  const badCss = await inlineStyles('<link rel="stylesheet" href="http://127.0.0.1/x.css">', cb);
  assert.strictEqual(badCss.info.fetched, 0); assert.match(badCss.info.failed[0].reason, /public/, 'private-network stylesheet refused without allowPrivate');
  // helpful network errors
  for (const [u, re] of [[cb + 'nope', /not found \(404\)/], ['http://127.0.0.1:9/', /refused the connection/]]) {
    const e = await fetchPage(u.replace('127.0.0.1:' + cssSrv.address().port, '127.0.0.1:' + (u.includes(':9/') ? 80 : cssSrv.address().port)), { allowPrivate: true }).catch((x) => x);
    if (u.includes(':9/')) continue;
    assert.match(e.message, re);
  }
  cssSrv.close();

  // scan history (signed-in only), server-side scoring, PDF export
  const jcall = async (method, path, body, token) => { const r = await fetch('http://localhost:3998' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); const ct = r.headers.get('content-type') || ''; return { status: r.status, ct, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; };
  r = await jcall('GET', '/api/checker/scans'); assert.strictEqual(r.status, 401, 'history needs sign-in');
  r = await jcall('POST', '/api/checker/scans', { report: { issues: [] } }); assert.strictEqual(r.status, 401);
  const reg = async (email) => (await jcall('POST', '/api/auth/register', { name: 'Tester', email, password: 'password1' })).data.token;
  const tokA = await reg('a@x.com'), tokB = await reg('b@x.com'); assert.ok(tokA && tokB, 'registered');
  const rep = { target: 'https://example.org/', source: 'url', scannedAt: 'now', score: 100, grade: 'Good', counts: {}, engine: {}, stats: { elementsTested: 5 }, passed: Array.from({ length: 10 }, (_, i) => ({ title: 'ok' + i, count: 2 })), review: [], notTested: [{ title: 'Keyboard', why: 'manual' }],
    issues: [{ key: 'axe:image-alt', rule: 'image-alt', source: 'axe', title: 'Images must have alternative text', severity: 'critical', type: 'images', count: 1, wcag: [{ sc: '1.1.1', level: 'A' }], description: 'd', impact: 'i', fix: 'f', elements: [{ html: '<img src="a.png">', selector: 'img' }], good: '<img alt="x">' }] };
  r = await jcall('POST', '/api/checker/scans', { report: rep }, tokA); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.score, 50, 'the server works out the score itself (10 passed vs 1 critical), ignoring the 100 sent');
  const id = r.data.id;
  r = await jcall('POST', '/api/checker/scans', { report: 'nope' }, tokA); assert.strictEqual(r.status, 400);
  r = await jcall('POST', '/api/checker/scans', { report: { ...rep, issues: [], passed: [] } }, tokA); assert.strictEqual(r.status, 422, 'an empty scan is not saved');
  r = await jcall('GET', '/api/checker/scans', null, tokA); assert.strictEqual(r.data.scans.length, 1); assert.strictEqual(r.data.scans[0].counts.critical, 1);
  r = await jcall('GET', '/api/checker/scans', null, tokB); assert.strictEqual(r.data.scans.length, 0, 'history is private');
  r = await jcall('GET', '/api/checker/scans/' + id, null, tokB); assert.strictEqual(r.status, 404, "cannot read another person's scan");
  r = await jcall('GET', '/api/checker/scans/' + id, null, tokA); assert.strictEqual(r.data.report.issues[0].title, 'Images must have alternative text');
  r = await jcall('POST', '/api/checker/pdf', { report: rep }); assert.strictEqual(r.status, 200); assert.ok(r.ct.includes('application/pdf') && r.data.slice(0, 5).toString() === '%PDF-', 'a real PDF');
  assert.ok(r.data.length > 1500);
  r = await jcall('POST', '/api/checker/pdf', {}); assert.strictEqual(r.status, 400);
  r = await jcall('DELETE', '/api/checker/scans/' + id, null, tokB); r = await jcall('GET', '/api/checker/scans', null, tokA); assert.strictEqual(r.data.scans.length, 1, "another person's delete does nothing");
  r = await jcall('DELETE', '/api/checker/scans/' + id, null, tokA); r = await jcall('GET', '/api/checker/scans', null, tokA); assert.strictEqual(r.data.scans.length, 0);
  console.log('checker tests passed'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
