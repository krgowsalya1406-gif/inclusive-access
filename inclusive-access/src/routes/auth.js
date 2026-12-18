const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const wrap = require('../middleware/wrap');
const { sign, requireAuth } = require('../middleware/auth');

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, preferences: JSON.parse(u.preferences || '{}') });

router.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!emailOk(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const exists = { error: 'An account with this email already exists. Try logging in.' };
  if (await db.one('SELECT 1 AS ok FROM users WHERE email = $1', [email])) return res.status(409).json(exists);

  const hash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await db.one('INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING *', [name, email, hash]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json(exists); // two sign-ups raced
    throw e;
  }
  res.status(201).json({ token: sign(user), user: publicUser(user) });
}));

router.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await db.one('SELECT * FROM users WHERE email = $1', [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await db.one('SELECT * FROM users WHERE id = $1', [req.userId]);
  if (!user) return res.status(401).json({ error: 'Account not found.' });
  res.json({ user: publicUser(user) });
}));

// Accessibility preferences follow the user across devices
router.put('/preferences', requireAuth, wrap(async (req, res) => {
  const allowed = ['fontScale', 'contrast', 'dyslexia', 'spacing', 'reduceMotion', 'lang', 'state'];
  const prefs = {};
  for (const k of allowed) if (k in req.body) prefs[k] = req.body[k];
  await db.query('UPDATE users SET preferences = $1 WHERE id = $2', [JSON.stringify(prefs), req.userId]);
  res.json({ preferences: prefs });
}));

module.exports = router;
