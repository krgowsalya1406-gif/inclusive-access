// A short private history of what the person has done on the site (titles only, never the documents or images themselves).
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
const KINDS = ['form', 'reader', 'checker', 'image', 'simplify', 'steps', 'communicate', 'route', 'passport'];
const KEEP = 200;

router.get('/', wrap(async (req, res) => {
  res.json({ activity: await db.query('SELECT id, kind, title, created_at FROM activity WHERE user_id = $1 ORDER BY id DESC LIMIT ' + KEEP, [req.userId]), keep: KEEP });
}));
router.post('/', wrap(async (req, res) => {
  const kind = String(req.body.kind || ''), title = String(req.body.title || '').trim().slice(0, 120);
  if (!KINDS.includes(kind) || !title) return res.status(400).json({ error: 'Invalid activity.' });
  await db.query('INSERT INTO activity (user_id, kind, title) VALUES ($1,$2,$3)', [req.userId, kind, title]);
  await db.query('DELETE FROM activity WHERE user_id = $1 AND id NOT IN (SELECT id FROM activity WHERE user_id = $1 ORDER BY id DESC LIMIT ' + KEEP + ')', [req.userId]);
  res.status(201).json({ ok: true });
}));
router.delete('/', wrap(async (req, res) => { await db.query('DELETE FROM activity WHERE user_id = $1', [req.userId]); res.json({ cleared: true }); }));
module.exports = router;
