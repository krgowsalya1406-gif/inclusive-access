const db = require('./db');

// Each stored kind belongs to one of four categories shown on the Notifications page.
const KIND_CAT = { feedback: 'messages', message: 'messages', reminder: 'reminders', welcome: 'account', account: 'account', security: 'account' };
const CATS = ['messages', 'announcements', 'reminders', 'account'];
const catOf = (kind) => KIND_CAT[kind] || 'announcements'; // any other kind (e.g. 'announcement') is an announcement
// SQL condition for a category, built only from the constants above (never from user input)
function catSql(cat) {
  const q = (list) => list.map((k) => `'${k}'`).join(',');
  if (cat === 'announcements') return `kind NOT IN (${q(Object.keys(KIND_CAT))})`;
  return `kind IN (${q(Object.keys(KIND_CAT).filter((k) => KIND_CAT[k] === cat))})`;
}

// In-app notifications. Failing to notify never breaks the action that caused it.
// A person can switch a whole category off in Notification preferences: nothing new of that kind is stored for them.
async function notify(userId, kind, title, body = '', link = null) {
  if (!userId) return;
  try {
    const u = await db.one('SELECT preferences FROM users WHERE id = $1', [userId]);
    let prefs = {}; try { prefs = JSON.parse((u && u.preferences) || '{}'); } catch { /* keep defaults */ }
    if (prefs.ntPrefs && prefs.ntPrefs[catOf(String(kind))] === false) return;
    await db.query('INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1,$2,$3,$4,$5)', [userId, String(kind).slice(0, 30), String(title).slice(0, 140), String(body).slice(0, 500), link]);
  } catch (e) { console.error('notify failed:', e.message); }
}
module.exports = { notify, catOf, catSql, CATS };
