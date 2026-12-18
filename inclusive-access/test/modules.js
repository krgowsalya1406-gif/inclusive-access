// Tests for communication cards, activity, barrier reports, admin, passport, data export/delete and the form/steps/translate AI modes.
process.env.PORT = '3997'; delete process.env.DATABASE_URL; delete process.env.GEMINI_API_KEY; process.env.ADMIN_EMAILS = 'boss@x.com';
const assert = require('assert');
const B = 'http://localhost:3997';
const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await r.json(); } catch { data = null; } return { status: r.status, data };
};
(async () => {
  require('../server'); await new Promise((r) => setTimeout(r, 2000));
  const reg = async (name, email) => (await call('/api/auth/register', { method: 'POST', body: { name, email, password: 'password1' } })).data;
  const a = await reg('Alice Test', 'alice@x.com'), boss = await reg('Boss Admin', 'boss@x.com');
  assert.strictEqual(a.user.isAdmin, false); assert.strictEqual(boss.user.isAdmin, true, 'admin from ADMIN_EMAILS');
  let r;

  // communication cards
  r = await call('/api/cards'); assert.strictEqual(r.status, 401);
  r = await call('/api/cards', { method: 'POST', token: a.token, body: { label: '' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/cards', { method: 'POST', token: a.token, body: { label: 'Water', text_en: 'I need water.', text_ta: 'எனக்குத் தண்ணீர் வேண்டும்.', icon: '💧' } }); assert.strictEqual(r.status, 201);
  const cardId = r.data.card.id;
  r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 1);
  r = await call('/api/cards', { token: boss.token }); assert.strictEqual(r.data.cards.length, 0, 'cards are private');
  r = await call('/api/cards/' + cardId, { method: 'DELETE', token: boss.token }); r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 1, 'cannot delete another user\'s card');
  r = await call('/api/cards/' + cardId, { method: 'DELETE', token: a.token }); r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 0);

  // activity
  r = await call('/api/activity', { method: 'POST', token: a.token, body: { kind: 'hack', title: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/activity', { method: 'POST', token: a.token, body: { kind: 'form', title: 'Scholarship form' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/activity', { token: a.token }); assert.strictEqual(r.data.activity[0].title, 'Scholarship form');
  r = await call('/api/activity', { method: 'DELETE', token: a.token }); r = await call('/api/activity', { token: a.token }); assert.strictEqual(r.data.activity.length, 0);

  // barrier reports
  const rep = { lat: 8.1774, lng: 77.4344, category: 'no_ramp', description: 'No ramp at the main gate, only three steps.', place_name: 'Town hall' };
  r = await call('/api/barriers', { method: 'POST', body: rep }); assert.strictEqual(r.status, 401, 'login needed to report');
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, lat: 999 } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, category: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, description: 'no' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: rep }); assert.strictEqual(r.status, 201); const rid = r.data.id;
  r = await call('/api/barriers?lat=8.18&lng=77.43&km=3'); assert.strictEqual(r.data.reports.length, 1); assert.ok(!('user_id' in r.data.reports[0]), 'reporter identity not exposed');
  r = await call('/api/barriers?lat=13.08&lng=80.27'); assert.strictEqual(r.data.reports.length, 0, 'far away: none');
  r = await call('/api/barriers?lat=abc&lng=1'); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers/admin/list', { token: a.token }); assert.strictEqual(r.status, 403, 'normal users are not admins');
  r = await call('/api/barriers/admin/list'); assert.strictEqual(r.status, 401);
  r = await call('/api/barriers/admin/list', { token: boss.token }); assert.strictEqual(r.data.reports.length, 1);
  r = await call('/api/barriers/admin/stats', { token: boss.token }); assert.ok(r.data.users >= 2 && r.data.reportsNew === 1);
  r = await call('/api/barriers/admin/' + rid, { method: 'PATCH', token: boss.token, body: { status: 'weird' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers/admin/' + rid, { method: 'PATCH', token: boss.token, body: { status: 'dismissed' } });
  r = await call('/api/barriers?lat=8.18&lng=77.43'); assert.strictEqual(r.data.reports.length, 0, 'dismissed reports disappear from the map');

  // passport preferences are validated
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { needs: ['visual', 'cognitive'], simpleMode: true, readingMode: 'focus' } });
  assert.deepStrictEqual(r.data.preferences, { needs: ['visual', 'cognitive'], simpleMode: true, readingMode: 'focus' });
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { needs: ['visual', 'hacker'], simpleMode: 'yes', readingMode: 'x' } }); assert.deepStrictEqual(r.data.preferences, {});

  // AI modes without a key
  const FORM = 'APPLICATION FOR SCHOLARSHIP\nFull name *: ________\nDate of birth (required): ______\n3. Mobile number:\nParent occupation: ........\nSignature: ______\nPlease attach two photographs.';
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'form', message: 'hi', lang: 'en' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'form', message: FORM, lang: 'en' } });
  const names = r.data.questions.map((q) => q.question); assert.deepStrictEqual(names, ['Full name', 'Date of birth', 'Mobile number', 'Parent occupation', 'Signature']);
  assert.deepStrictEqual(r.data.questions.map((q) => q.required), [true, true, false, false, false]); assert.strictEqual(r.data.ai, false); assert.ok(r.data.warnings[0].includes('not switched on'));
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'steps', message: 'Open the file. Check the name. Sign at the bottom.' } }); assert.deepStrictEqual(r.data.steps, ['Open the file.', 'Check the name.', 'Sign at the bottom.']);
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'translate', message: 'EXIT', to: 'ta' } }); assert.strictEqual(r.status, 503); assert.ok(r.data.error.includes('not switched on'));

  // export + delete
  await call('/api/cards', { method: 'POST', token: a.token, body: { label: 'Hi', text_en: 'Hello' } });
  r = await call('/api/auth/export', { token: a.token }); assert.strictEqual(r.data.profile.email, 'alice@x.com'); assert.strictEqual(r.data.communicationCards.length, 1); assert.ok(!JSON.stringify(r.data).includes('password'), 'no password data in export');
  r = await call('/api/auth/me', { method: 'DELETE', token: a.token, body: { password: 'wrong' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/auth/me', { method: 'DELETE', token: a.token, body: { password: 'password1' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/auth/me', { token: a.token }); assert.strictEqual(r.status, 401, 'account is gone');
  r = await call('/api/auth/login', { method: 'POST', body: { email: 'alice@x.com', password: 'password1' } }); assert.strictEqual(r.status, 401);
  console.log('module tests passed'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
