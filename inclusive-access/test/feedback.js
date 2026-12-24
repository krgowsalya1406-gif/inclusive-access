// Feedback and support: reference numbers, privacy, anonymity, screenshot checks, owner-only access, extra notes, statuses.
process.env.PORT = '3995'; delete process.env.DATABASE_URL; delete process.env.GEMINI_API_KEY; process.env.ADMIN_EMAILS = 'boss@x.com';
const assert = require('assert');
const B = 'http://localhost:3995';
const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await r.json(); } catch { data = null; } return { status: r.status, data };
};
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG\r\n\x1a\n'), Buffer.alloc(64)]).toString('base64');
(async () => {
  require('../server'); await new Promise((r) => setTimeout(r, 2000));
  const reg = async (name, email) => (await call('/api/auth/register', { method: 'POST', body: { name, email, password: 'password1' } })).data;
  const a = await reg('Ann Writer', 'ann@x.com'), b = await reg('Bob Other', 'bob@x.com'), boss = await reg('Boss Admin', 'boss@x.com');
  let r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'The map buttons are small.', category: 'accessibility', rating: 3, contact: 'ann@x.com', screenshot: PNG } });
  assert.strictEqual(r.status, 201); assert.match(r.data.reference, /^IA-FB-[2-9A-HJ-NP-Z]{8}$/, 'reference number'); const ref1 = r.data.reference;
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Second one for the list' } }); assert.notStrictEqual(r.data.reference, ref1, 'unique references');
  // validation
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'hi' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Contact is nonsense', contact: 'not a contact' } }); assert.strictEqual(r.status, 400, 'bad contact refused');
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Phone contact ok', contact: '+91 98765 43210' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Fake picture here', screenshot: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') } }); assert.strictEqual(r.status, 400, 'non-image refused');
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Huge picture here', screenshot: PNG.slice(0, 22) + Buffer.alloc(1.5 * 1024 * 1024).toString('base64') } }); assert.ok(r.status === 400 || r.status === 413, 'oversize refused');
  // anonymous: nothing about the account or contact is stored
  r = await call('/api/feedback', { method: 'POST', token: a.token, body: { message: 'Anonymous idea for you', anonymous: true, contact: 'secret@x.com' } }); assert.strictEqual(r.status, 201); const anonRef = r.data.reference; assert.strictEqual(r.data.anonymous, true);
  const db = require('../src/db');
  const row = await db.one('SELECT user_id, contact FROM feedback WHERE reference = $1', [anonRef]); assert.strictEqual(row.user_id, null); assert.strictEqual(row.contact, null);
  r = await call('/api/feedback', { method: 'POST', body: { message: 'Logged out visitor feedback' } }); assert.strictEqual(r.status, 201, 'guests can send');
  // my feedback: only my own, never anonymous ones, never a screenshot in the list
  r = await call('/api/feedback/mine'); assert.strictEqual(r.status, 401);
  r = await call('/api/feedback/mine', { token: a.token }); assert.strictEqual(r.data.feedback.length, 3);
  assert.ok(!r.data.feedback.some((f) => f.reference === anonRef), 'anonymous not linked to account'); assert.ok(r.data.feedback.every((f) => !('screenshot' in f) && !('contact' in f)));
  const mine = r.data.feedback.find((f) => f.reference === ref1); assert.strictEqual(mine.has_shot, true); assert.strictEqual(mine.status, 'new');
  r = await call('/api/feedback/mine', { token: b.token }); assert.strictEqual(r.data.feedback.length, 0, 'other account sees nothing');
  r = await call('/api/feedback/mine/' + mine.id, { token: b.token }); assert.strictEqual(r.status, 404, 'detail is owner only');
  r = await call('/api/feedback/mine/' + mine.id + '/notes', { method: 'POST', token: b.token, body: { body: 'sneaky addition' } }); assert.strictEqual(r.status, 404);
  r = await call('/api/feedback/mine/' + mine.id, { token: a.token }); assert.ok(r.data.feedback.screenshot.startsWith('data:image/png'), 'owner sees screenshot'); assert.strictEqual(r.data.feedback.notes.length, 0);
  // extra information
  r = await call('/api/feedback/mine/' + mine.id + '/notes', { method: 'POST', token: a.token, body: { body: 'It happens on my phone only.' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback/mine/' + mine.id + '/notes', { method: 'POST', token: a.token, body: { body: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback/mine/' + mine.id, { token: a.token }); assert.strictEqual(r.data.feedback.notes.length, 1); assert.strictEqual(r.data.feedback.notes[0].body, 'It happens on my phone only.');
  // statuses
  r = await call('/api/feedback/admin/' + mine.id, { method: 'PATCH', token: a.token, body: { status: 'resolved' } }); assert.ok(r.status === 401 || r.status === 403, 'only admins change status');
  r = await call('/api/feedback/admin/' + mine.id, { method: 'PATCH', token: boss.token, body: { status: 'under_review' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/feedback/mine/' + mine.id, { token: a.token }); assert.strictEqual(r.data.feedback.status, 'under_review');
  r = await call('/api/notifications', { token: a.token }); assert.ok(r.data.items.some((n) => /under review/.test(n.title)), 'owner notified');
  r = await call('/api/feedback/admin/list', { token: boss.token }); const adm = r.data.feedback.find((f) => f.id === mine.id); assert.strictEqual(adm.reference, ref1); assert.strictEqual(adm.notes.length, 1, 'admin sees the extra notes');
  // status lookup by reference: status only
  r = await call('/api/feedback/status/' + anonRef.toLowerCase()); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'new'); assert.deepStrictEqual(Object.keys(r.data).sort(), ['created_at', 'reference', 'status', 'updated_at']);
  r = await call('/api/feedback/status/IA-FB-AAAAAAAA'); assert.strictEqual(r.status, 404);
  r = await call('/api/feedback/status/nonsense'); assert.strictEqual(r.status, 404);
  console.log('feedback tests passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
