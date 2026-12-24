const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
const { catOf, catSql, CATS } = require('../notify');

router.use(requireAuth);

// GET /api/notifications?page=1&unread=1&cat=messages -> newest first, 20 a page.
// Also returns real counts for this account: total, unread, read, and the same per category.
router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), size = 20;
  const unreadOnly = req.query.unread === '1';
  const cat = CATS.includes(req.query.cat) ? req.query.cat : '';
  const where = 'user_id = $1' + (unreadOnly ? ' AND is_read = FALSE' : '') + (cat ? ' AND ' + catSql(cat) : '');
  const items = await db.query(`SELECT id, kind, title, body, link, is_read, created_at FROM notifications WHERE ${where} ORDER BY id DESC LIMIT ${size + 1} OFFSET ${(page - 1) * size}`, [req.userId]);
  const all = await db.query('SELECT kind, is_read FROM notifications WHERE user_id = $1', [req.userId]);
  const counts = { total: all.length, unread: 0, read: 0, cats: Object.fromEntries(CATS.map((c) => [c, { total: 0, unread: 0 }])) };
  for (const r of all) { const c = counts.cats[catOf(r.kind)]; c.total++; if (r.is_read) counts.read++; else { counts.unread++; c.unread++; } }
  res.json({ items: items.slice(0, size).map((n) => ({ ...n, cat: catOf(n.kind) })), hasMore: items.length > size, page, unread: counts.unread, counts });
}));

// ?cat=messages limits it to one category
router.post('/read-all', wrap(async (req, res) => {
  const cat = CATS.includes(req.query.cat) ? req.query.cat : '';
  await db.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1' + (cat ? ' AND ' + catSql(cat) : ''), [req.userId]);
  res.json({ ok: true });
}));

// Clear all of this person's notifications, or only one category with ?cat=
router.delete('/', wrap(async (req, res) => {
  const cat = CATS.includes(req.query.cat) ? req.query.cat : '';
  await db.query('DELETE FROM notifications WHERE user_id = $1' + (cat ? ' AND ' + catSql(cat) : ''), [req.userId]);
  res.json({ ok: true });
}));

router.post('/:id/read', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ ok: true });
}));

router.delete('/:id', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ ok: true });
}));

module.exports = router;
