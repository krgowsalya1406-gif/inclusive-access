// Notifications: categories, real counts, per-category read/clear, and preferences that stop new notifications.
process.env.PORT = '3996'; delete process.env.DATABASE_URL; delete process.env.GEMINI_API_KEY;
const assert = require('assert');
const B = 'http://localhost:3996';
const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await r.json(); } catch { data = null; } return { status: r.status, data };
};
(async () => {
  require('../server'); await new Promise((r) => setTimeout(r, 2000));
  const { notify } = require('../src/notify');
  const reg = async (name, email) => (await call('/api/auth/register', { method: 'POST', body: { name, email, password: 'password1' } })).data;
  const a = await reg('Nina Notes', 'nina@x.com'), b = await reg('Omar Other', 'omar@x.com');
  await notify(a.user.id, 'feedback', 'Reply', 'hi'); await notify(a.user.id, 'announcement', 'News', 'x'); await notify(a.user.id, 'reminder', 'Remember', 'x');
  await notify(b.user.id, 'message', 'Other person', 'x');
  let r = await call('/api/notifications', { token: a.token });
  assert.strictEqual(r.data.counts.total, 4, 'welcome + 3 added'); assert.strictEqual(r.data.counts.unread, 4); assert.strictEqual(r.data.counts.read, 0);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(r.data.counts.cats).map(([k, v]) => [k, v.total])), { messages: 1, announcements: 1, reminders: 1, account: 1 }, 'each kind lands in its category');
  for (const [cat, title] of [['messages', 'Reply'], ['announcements', 'News'], ['reminders', 'Remember'], ['account', 'Welcome to Inclusive Access']]) {
    r = await call('/api/notifications?cat=' + cat, { token: a.token }); assert.strictEqual(r.data.items.length, 1, cat); assert.strictEqual(r.data.items[0].title, title); assert.strictEqual(r.data.items[0].cat, cat);
  }
  r = await call('/api/notifications?cat=nonsense', { token: a.token }); assert.strictEqual(r.data.items.length, 4, 'unknown category is ignored');
  // mark one category read
  await call('/api/notifications/read-all?cat=reminders', { method: 'POST', token: a.token });
  r = await call('/api/notifications', { token: a.token }); assert.strictEqual(r.data.counts.unread, 3); assert.strictEqual(r.data.counts.read, 1); assert.strictEqual(r.data.counts.cats.reminders.unread, 0);
  // preferences: switch announcements off -> a new announcement is not stored; others still are
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { ntPrefs: { announcements: false }, ntQuiet: { on: true, from: '22:00', to: '07:00' } } });
  assert.deepStrictEqual(r.data.preferences, { ntPrefs: { announcements: false }, ntQuiet: { on: true, from: '22:00', to: '07:00' } });
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { ntPrefs: { evil: true }, ntQuiet: { on: true, from: '25:00', to: '07:00' } } }); assert.deepStrictEqual(r.data.preferences, {}, 'invalid preference shapes are dropped');
  await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { ntPrefs: { announcements: false } } });
  await notify(a.user.id, 'announcement', 'Muted news', 'x'); await notify(a.user.id, 'feedback', 'Another reply', 'x');
  r = await call('/api/notifications', { token: a.token }); assert.strictEqual(r.data.counts.cats.announcements.total, 1, 'disabled category: nothing new stored'); assert.strictEqual(r.data.counts.cats.messages.total, 2, 'enabled category still arrives');
  // clearing one category leaves the rest and never touches another account
  await call('/api/notifications?cat=messages', { method: 'DELETE', token: a.token });
  r = await call('/api/notifications', { token: a.token }); assert.strictEqual(r.data.counts.total, 3); assert.strictEqual(r.data.counts.cats.messages.total, 0);
  r = await call('/api/notifications', { token: b.token }); assert.strictEqual(r.data.counts.total, 2, 'other account untouched');
  await call('/api/notifications', { method: 'DELETE', token: a.token });
  r = await call('/api/notifications', { token: a.token }); assert.strictEqual(r.data.counts.total, 0); assert.strictEqual(r.data.items.length, 0);
  r = await call('/api/notifications', { method: 'DELETE' }); assert.strictEqual(r.status, 401);
  console.log('notification tests passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
