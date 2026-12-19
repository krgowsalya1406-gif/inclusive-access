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
    const carol = await reg('Carol Test', 'carol@x.com');
  // feedback: categories, rating, screenshot validation, anonymity, admin management
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString('base64');
  r = await call('/api/feedback', { method: 'POST', body: { message: 'ok' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback', { method: 'POST', body: { message: 'Button does not work', rating: 9 } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback', { method: 'POST', body: { message: 'Button does not work', screenshot: Buffer.from('<script>alert(1)</script>').toString('base64') } }); assert.strictEqual(r.status, 400, 'non-image refused');
  r = await call('/api/feedback', { method: 'POST', token: carol.token, body: { message: 'Button does not work on Routes', category: 'broken', rating: 2, screenshot: PNG } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback', { method: 'POST', token: carol.token, body: { message: 'Please add more services', anonymous: true, contact: 'me@x.com' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback/admin/list', { token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/feedback/admin/list', { token: boss.token }); assert.ok(r.data.feedback.length >= 2);
  const fbAnon = r.data.feedback.find((f) => f.message.startsWith('Please add')); assert.strictEqual(fbAnon.contact, null, 'anonymous drops contact');
  assert.ok(!('user_id' in fbAnon), 'reporter never shown');
  const fbShot = r.data.feedback.find((f) => f.has_shot);
  r = await call('/api/feedback/admin/' + fbShot.id + '/screenshot', { token: boss.token }); assert.ok(r.data.image.startsWith('data:image/png;base64,'));
  r = await call('/api/feedback/admin/' + fbShot.id, { method: 'PATCH', token: boss.token, body: { status: 'resolved' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/feedback/admin/' + fbShot.id, { method: 'PATCH', token: boss.token, body: { status: 'nope' } }); assert.strictEqual(r.status, 400);

  // admin: users and directory content
  r = await call('/api/admin/users', { token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/admin/users'); assert.strictEqual(r.status, 401);
  r = await call('/api/admin/users', { token: boss.token }); assert.ok(r.data.users.length >= 2); assert.ok(!('password_hash' in r.data.users[0]) && !('preferences' in r.data.users[0]));
  const bossRow = r.data.users.find((u) => u.email === 'boss@x.com'); const aliceRow = r.data.users.find((u) => u.email === 'carol@x.com');
  r = await call('/api/admin/users/' + bossRow.id, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 400);
  r = await call('/api/admin/resources', { token: boss.token }); const res0 = r.data.resources[0]; assert.ok(res0);
  r = await call('/api/admin/resources/' + res0.id + '/verify', { method: 'POST', token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/admin/resources/' + res0.id + '/verify', { method: 'POST', token: boss.token }); assert.strictEqual(r.status, 200);
  r = await call('/api/admin/resources', { token: boss.token }); assert.ok(r.data.resources.find((x) => x.id === res0.id).verified_on, 'verified date stored');
  r = await call('/api/admin/users/' + aliceRow.id, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 200);
  r = await call('/api/auth/me', { token: carol.token }); assert.ok(r.status === 401 || r.status === 404, 'deleted user cannot log in with old token');
  // government schemes: every entry carries an official source and a verified date
  r = await call('/api/schemes'); assert.strictEqual(r.status, 200); assert.ok(r.data.schemes.length >= 5);
  for (const sc of r.data.schemes) { assert.ok(/^https:\/\//.test(sc.source_url), 'source link: ' + sc.slug); assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(sc.verified_on), 'verified date: ' + sc.slug); assert.ok(Array.isArray(sc.eligibility) && Array.isArray(sc.documents) && sc.eligibility.length, 'lists: ' + sc.slug); }
  assert.strictEqual(r.data.schemes[0].level, 'national', 'national first');
  r = await call('/api/schemes?level=state'); assert.ok(r.data.schemes.length >= 2 && r.data.schemes.every((x) => x.state === 'Tamil Nadu'));
  r = await call('/api/schemes?state=Tamil%20Nadu'); assert.ok(r.data.schemes.some((x) => x.level === 'national') && r.data.schemes.some((x) => x.state === 'Tamil Nadu'));
  r = await call('/api/schemes?state=Kerala'); assert.ok(r.data.schemes.every((x) => x.state === 'All India'), 'no Tamil Nadu schemes for another state');
  r = await call('/api/schemes?category=pension'); assert.deepStrictEqual(r.data.schemes.map((x) => x.slug), ['igndps']);
  r = await call('/api/schemes?q=assistive'); assert.ok(r.data.schemes.some((x) => x.slug === 'adip'));
  r = await call('/api/schemes?q=zzzznothing'); assert.strictEqual(r.data.schemes.length, 0);
  r = await call("/api/schemes?q=%27%20OR%201%3D1%20--"); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.schemes.length, 0, 'injection is just text');
  const sid = (await call('/api/schemes')).data.schemes[0].id;
  r = await call('/api/admin/schemes/' + sid + '/verify', { method: 'POST', token: carol.token }); assert.ok(r.status === 403 || r.status === 401);
  r = await call('/api/admin/schemes/' + sid + '/verify', { method: 'POST', token: boss.token }); assert.strictEqual(r.status, 200);
    console.log('module tests passed'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
