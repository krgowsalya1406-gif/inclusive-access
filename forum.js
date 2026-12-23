const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
const ready = db.ready.then(() => db.query(`CREATE TABLE IF NOT EXISTS forum_posts (
  id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now())`));
router.use(wrap(async (req, res, next) => { await ready; next(); }));
router.get('/', wrap(async (req, res) => res.json({ posts: await db.query(
  'SELECT p.id, p.body, p.created_at, u.name FROM forum_posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 100') })));
router.post('/', requireAuth, wrap(async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (!body || body.length > 1000) return res.status(400).json({ error: 'Write 1 to 1000 characters.' });
  await db.query('INSERT INTO forum_posts (user_id, body) VALUES ($1,$2)', [req.userId, body]);
  res.status(201).json({ ok: true });
}));
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const u = await db.one('SELECT email FROM users WHERE id = $1', [req.userId]);
  const id = Number.parseInt(req.params.id, 10) || 0;
  if (db.isAdminEmail(u.email)) await db.query('DELETE FROM forum_posts WHERE id = $1', [id]);
  else await db.query('DELETE FROM forum_posts WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ ok: true });
}));
module.exports = router;
