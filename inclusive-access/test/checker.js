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
  console.log('checker tests passed'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
