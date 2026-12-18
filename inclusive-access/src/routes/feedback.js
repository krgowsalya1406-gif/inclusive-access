const router = require('express').Router();
const db = require('../db');
const { optionalAuth } = require('../middleware/auth');

router.post('/', optionalAuth, (req, res) => {
  const message = String(req.body.message || '').trim();
  const contact = String(req.body.contact || '').trim().slice(0, 120) || null;
  if (message.length < 5) return res.status(400).json({ error: 'Please write a little more so we can help.' });
  db.prepare('INSERT INTO feedback (user_id, message, contact) VALUES (?,?,?)')
    .run(req.userId || null, message.slice(0, 2000), contact);
  res.status(201).json({ ok: true });
});

module.exports = router;
