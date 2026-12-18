const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { optionalAuth } = require('../middleware/auth');

router.post('/', optionalAuth, wrap(async (req, res) => {
  const message = String(req.body.message || '').trim();
  const contact = String(req.body.contact || '').trim().slice(0, 120) || null;
  if (message.length < 5) return res.status(400).json({ error: 'Please write a little more so we can help.' });
  await db.query('INSERT INTO feedback (user_id, message, contact) VALUES ($1,$2,$3)',
    [req.userId || null, message.slice(0, 2000), contact]);
  res.status(201).json({ ok: true });
}));

module.exports = router;
