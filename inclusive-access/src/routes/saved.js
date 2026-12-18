const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.prepare(
    `SELECT r.* FROM saved_resources s JOIN resources r ON r.id = s.resource_id
     WHERE s.user_id = ? ORDER BY s.saved_at DESC`).all(req.userId);
  res.json({ resources: rows });
});

router.post('/:id', (req, res) => {
  if (!db.prepare('SELECT 1 FROM resources WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Resource not found.' });
  db.prepare('INSERT OR IGNORE INTO saved_resources (user_id, resource_id) VALUES (?,?)').run(req.userId, req.params.id);
  res.status(201).json({ saved: true });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM saved_resources WHERE user_id = ? AND resource_id = ?').run(req.userId, req.params.id);
  res.json({ saved: false });
});

module.exports = router;
