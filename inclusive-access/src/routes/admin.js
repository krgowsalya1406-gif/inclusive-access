// Administrator-only: user list and directory (content) management. Every route re-checks the admin role on the server.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAdmin } = require('../middleware/auth');

router.use(requireAdmin);

// Never returns password hashes or saved preferences
router.get('/users', wrap(async (req, res) => {
  const users = await db.query('SELECT id, name, email, created_at FROM users ORDER BY id DESC LIMIT 200');
  res.json({ users: users.map((u) => ({ ...u, isAdmin: db.isAdminEmail(u.email) })) });
}));
router.delete('/users/:id', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  if (id === req.userId) return res.status(400).json({ error: 'Use "Delete my account" on the Passport page for your own account.' });
  const u = await db.one('SELECT email FROM users WHERE id = $1', [id]);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  if (db.isAdminEmail(u.email)) return res.status(400).json({ error: 'Administrator accounts cannot be removed here.' });
  await db.query('DELETE FROM users WHERE id = $1', [id]);
  res.json({ deleted: true });
}));

// Directory content: list and verify / remove entries
router.get('/resources', wrap(async (req, res) => {
  res.json({ resources: await db.query('SELECT * FROM resources ORDER BY id DESC LIMIT 300') });
}));
router.post('/resources/:id/verify', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('UPDATE resources SET verified_on = CURRENT_DATE WHERE id = $1', [id]);
  res.json({ ok: true });
}));
router.post('/schemes/:id/verify', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('UPDATE schemes SET verified_on = CURRENT_DATE WHERE id = $1', [id]);
  res.json({ ok: true });
}));
router.delete('/resources/:id', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('DELETE FROM resources WHERE id = $1', [id]);
  res.json({ deleted: true });
}));

module.exports = router;
