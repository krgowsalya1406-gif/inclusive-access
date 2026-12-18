// End-to-end smoke test against the in-memory database. Run: npm test
process.env.PORT = '3999';
if (!process.env.TEST_DATABASE_URL) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const assert = require('assert');
require('../server');

const base = 'http://localhost:3999';
const call = async (path, opts = {}, token) => {
  const r = await fetch(base + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};

const EMAIL = 't' + Date.now() + '@x.com';
(async () => {
  await new Promise((r) => setTimeout(r, 1500));
  let r = await call('/api/resources');
  assert.strictEqual(r.status, 200); assert.ok(r.data.resources.length > 20, 'seeded');

  r = await call('/api/resources/states');
  assert.ok(r.data.states.includes('Tamil Nadu'), 'states list');

  r = await call('/api/resources?state=Kerala');
  assert.ok(r.data.resources.some((x) => x.state === 'Kerala'));
  assert.ok(r.data.resources.every((x) => ['Kerala', 'All India'].includes(x.state)), 'state filter');

  r = await call('/api/resources?tag=visual&category=education&q=screen');
  assert.ok(r.data.resources.length >= 1, 'combined filters');

  r = await call('/api/resources/abc'); assert.strictEqual(r.status, 404);

  r = await call('/api/auth/register', { method: 'POST', body: { name: 'Test User', email: EMAIL.toUpperCase(), password: 'password1' } });
  assert.strictEqual(r.status, 201); const token = r.data.token;
  r = await call('/api/auth/register', { method: 'POST', body: { name: 'Test User', email: EMAIL, password: 'password1' } });
  assert.strictEqual(r.status, 409, 'duplicate email');
  r = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: 'bad' } });
  assert.strictEqual(r.status, 401);
  r = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: 'password1' } });
  assert.strictEqual(r.status, 200);
  r = await call('/api/auth/preferences', { method: 'PUT', body: { lang: 'hi', state: 'Delhi', junk: 1 } }, token);
  assert.deepStrictEqual(r.data.preferences, { lang: 'hi', state: 'Delhi' });
  r = await call('/api/auth/me', {}, token); assert.strictEqual(r.data.user.preferences.lang, 'hi');

  r = await call('/api/saved/1', { method: 'POST' }, token); assert.strictEqual(r.status, 201);
  r = await call('/api/saved/1', { method: 'POST' }, token); assert.strictEqual(r.status, 201, 'idempotent');
  r = await call('/api/saved', {}, token); assert.strictEqual(r.data.resources.length, 1);
  r = await call('/api/saved/1', { method: 'DELETE' }, token);
  r = await call('/api/saved', {}, token); assert.strictEqual(r.data.resources.length, 0);

  r = await call('/api/feedback', { method: 'POST', body: { message: 'Please add more services' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/ai/chat', { method: 'POST', body: { message: 'scholarship for students', lang: 'ta' } });
  assert.strictEqual(r.status, 200); assert.ok(r.data.reply);

  // ---- local Tamil Nadu / Kanyakumari entries
  r = await call('/api/resources?state=Tamil%20Nadu&q=Kanyakumari');
  assert.ok(r.data.resources.some((x) => /District Differently Abled Welfare Office/.test(x.title) && x.url.startsWith('https://kanniyakumari.nic.in')), 'Kanyakumari office listed');
  r = await call('/api/resources?q=1800');
  assert.ok(r.data.resources.some((x) => x.description.includes('1800 425 0111')), 'state helpline listed');
  r = await call('/api/resources'); const titles = r.data.resources.map((x) => x.title);
  assert.strictEqual(new Set(titles).size, titles.length, 'no duplicate titles after seed sync');

  // ---- password reset
  r = await call('/api/auth/config'); assert.strictEqual(r.data.resetEnabled, false, 'reset is off without SMTP');
  r = await call('/api/auth/forgot', { method: 'POST', body: { email: EMAIL } }); assert.strictEqual(r.status, 503, 'honest message when e-mail is not set up');
  r = await call('/api/auth/reset', { method: 'POST', body: { token: 'nope', password: 'newpassword1' } }); assert.strictEqual(r.status, 400, 'bad token');
  const crypto = require('crypto'); const db = require('../src/db');
  const raw = crypto.randomBytes(32).toString('hex');
  const u = await db.one('SELECT id FROM users WHERE email = $1', [EMAIL]);
  await db.query("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1,$2, now() + interval '1 hour')", [crypto.createHash('sha256').update(raw).digest('hex'), u.id]);
  r = await call('/api/auth/reset', { method: 'POST', body: { token: raw, password: 'short' } }); assert.strictEqual(r.status, 400, 'weak password rejected');
  await new Promise((res) => setTimeout(res, 1100)); // tokens carry whole seconds
  r = await call('/api/auth/reset', { method: 'POST', body: { token: raw, password: 'newpassword1' } }); assert.strictEqual(r.status, 200, 'reset works');
  r = await call('/api/auth/reset', { method: 'POST', body: { token: raw, password: 'another-pass1' } }); assert.strictEqual(r.status, 400, 'link works only once');
  r = await call('/api/auth/me', {}, token); assert.strictEqual(r.status, 401, 'old session ends after a reset');
  r = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: 'password1' } }); assert.strictEqual(r.status, 401, 'old password no longer works');
  r = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: 'newpassword1' } }); assert.strictEqual(r.status, 200, 'new password works');
  const expired = crypto.randomBytes(32).toString('hex');
  await db.query("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1,$2, now() - interval '1 minute')", [crypto.createHash('sha256').update(expired).digest('hex'), u.id]);
  r = await call('/api/auth/reset', { method: 'POST', body: { token: expired, password: 'newpassword2' } }); assert.strictEqual(r.status, 400, 'expired link');

  const html = await (await fetch(base + '/')).text(); assert.ok(html.includes('<html'));
  console.log('All smoke tests passed.');
  process.exit(0);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
