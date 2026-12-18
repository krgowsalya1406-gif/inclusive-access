const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

const parseId = (v) => { const n = Number.parseInt(v, 10); return Number.isInteger(n) ? n : null; };

router.get('/', wrap(async (req, res) => {
  const rows = await db.query(
    `SELECT r.* FROM saved_resources s JOIN resources r ON r.id = s.resource_id
     WHERE s.user_id = $1 ORDER BY s.saved_at DESC`, [req.userId]);
  res.json({ resources: rows });
}));

router.post('/:id', wrap(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null || !(await db.one('SELECT 1 AS ok FROM resources WHERE id = $1', [id])))
    return res.status(404).json({ error: 'Resource not found.' });
  await db.query('INSERT INTO saved_resources (user_id, resource_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.userId, id]);
  res.status(201).json({ saved: true });
}));

router.delete('/:id', wrap(async (req, res) => {
  const id = parseId(req.params.id);
  if (id !== null) await db.query('DELETE FROM saved_resources WHERE user_id = $1 AND resource_id = $2', [req.userId, id]);
  res.json({ saved: false });
}));

module.exports = router;
