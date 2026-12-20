const db = require('./db');

// In-app notifications. Failing to notify never breaks the action that caused it.
async function notify(userId, kind, title, body = '', link = null) {
  if (!userId) return;
  try {
    await db.query('INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1,$2,$3,$4,$5)', [userId, String(kind).slice(0, 30), String(title).slice(0, 140), String(body).slice(0, 500), link]);
  } catch (e) { console.error('notify failed:', e.message); }
}
module.exports = { notify };
