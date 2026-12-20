const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/notifications?page=1&unread=1 -> newest first, 20 a page, plus the unread count
router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), size = 20;
  const unreadOnly = req.query.unread === '1';
  const where = 'user_id = $1' + (unreadOnly ? ' AND is_read = FALSE' : '');
  const items = await db.query(`SELECT id, kind, title, body, link, is_read, created_at FROM notifications WHERE ${where} ORDER BY id DESC LIMIT ${size + 1} OFFSET ${(page - 1) * size}`, [req.userId]);
  const unread = await db.one('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND is_read = FALSE', [req.userId]);
  res.json({ items: items.slice(0, size), hasMore: items.length > size, page, unread: unread.n });
}));

router.post('/read-all', wrap(async (req, res) => {
  await db.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.userId]);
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
