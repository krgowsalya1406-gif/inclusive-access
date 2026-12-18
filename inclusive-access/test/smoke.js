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

  const html = await (await fetch(base + '/')).text(); assert.ok(html.includes('<html'));
  console.log('All smoke tests passed.');
  process.exit(0);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
