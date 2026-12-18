const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mailer = require('../mailer');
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

// The page asks this so it only shows "Forgot password?" when e-mail can really be sent.
router.get('/config', (req, res) => res.json({ resetEnabled: mailer.enabled() }));

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

router.post('/forgot', wrap(async (req, res) => {
  if (!mailer.enabled()) return res.status(503).json({ error: 'Password reset by e-mail is not set up on this site yet. Please contact the site administrator.' });
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!emailOk(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const user = await db.one('SELECT id, name FROM users WHERE email = $1', [email]);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await db.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);
    await db.query("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hashToken(token), user.id]);
    const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    try {
      await mailer.sendMail({
        to: email,
        subject: 'Reset your Inclusive Access password',
        text: `Hello ${user.name},\n\nUse this link to choose a new password. It works once and expires in 1 hour:\n\n${base}/#reset=${token}\n\nIf you did not ask for this, you can ignore this email. Your password will not change.\n`
      });
    } catch (e) { console.error('Reset e-mail failed:', e.message); }
  }
  // Same answer whether or not the address has an account, so nobody can use this form to find out who is registered
  res.json({ ok: true });
}));

router.post('/reset', wrap(async (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const row = token ? await db.one('SELECT user_id FROM password_resets WHERE token_hash = $1 AND expires_at > now()', [hashToken(token)]) : null;
  if (!row) return res.status(400).json({ error: 'This reset link has expired or was already used. Please ask for a new one.' });
  const hash = await bcrypt.hash(password, 12);
  await db.query('UPDATE users SET password_hash = $1, password_changed_at = now() WHERE id = $2', [hash, row.user_id]);
  await db.query('DELETE FROM password_resets WHERE user_id = $1', [row.user_id]);
  res.json({ ok: true });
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
