const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mailer = require('../mailer');
const db = require('../db');
const wrap = require('../middleware/wrap');
const { sign, requireAuth } = require('../middleware/auth');

const { notify } = require('../notify');
const ROLES = ['general', 'student', 'educator', 'job_seeker'];
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, preferences: JSON.parse(u.preferences || '{}'), role: u.role || 'general', isAdmin: db.isAdminEmail(u.email) });

router.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = ROLES.includes(req.body.role) ? req.body.role : 'general';

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!emailOk(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const exists = { error: 'An account with this email already exists. Try logging in.' };
  if (await db.one('SELECT 1 AS ok FROM users WHERE email = $1', [email])) return res.status(409).json(exists);

  const hash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await db.one('INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING *', [name, email, hash, role]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json(exists); // two sign-ups raced
    throw e;
  }
  await notify(user.id, 'welcome', 'Welcome to Inclusive Access', 'Set your accessibility preferences in Settings, then explore the tools.', '#/settings');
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
router.get('/config', (req, res) => res.json({ resetEnabled: mailer.enabled(), aiEnabled: !!process.env.GEMINI_API_KEY }));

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

// Accessibility preferences follow the user across devices. Every value is checked, so the stored JSON stays small and safe.
const PREF_RULES = {
  fontScale: (v) => typeof v === 'number' && v >= 0.8 && v <= 2,
  lineHeight: (v) => typeof v === 'number' && v >= 1.2 && v <= 2.6,
  contrast: (v) => typeof v === 'boolean',
  dyslexia: (v) => typeof v === 'boolean',
  spacing: (v) => typeof v === 'boolean',
  reduceMotion: (v) => typeof v === 'boolean',
  theme: (v) => ['light', 'dark', 'system'].includes(v),
  cb: (v) => ['none', 'rg', 'by', 'mono'].includes(v),
  lang: (v) => ['en', 'hi', 'ta'].includes(v),
  state: (v) => typeof v === 'string' && v.length <= 60,
  ttsRate: (v) => typeof v === 'number' && v >= 0.5 && v <= 2,
  ttsVoice: (v) => typeof v === 'string' && v.length <= 200,
  autoRead: (v) => typeof v === 'boolean',
  muteSounds: (v) => typeof v === 'boolean',
  // Accessibility Passport
  simpleMode: (v) => typeof v === 'boolean',
  needs: (v) => Array.isArray(v) && v.length <= 5 && v.every((x) => ['visual', 'hearing', 'speech', 'cognitive', 'physical'].includes(x)),
  readingMode: (v) => ['normal', 'focus'].includes(v),
  // Passport: letter spacing, custom colours, link look and cursor size
  letterSpacing: (v) => typeof v === 'number' && v >= 0 && v <= 0.2,
  bgColor: (v) => v === '' || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)),
  textColor: (v) => v === '' || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)),
  linkStyle: (v) => ['default', 'underline', 'bold', 'highlight'].includes(v),
  cursorSize: (v) => ['normal', 'large', 'xlarge'].includes(v),
  // Notification preferences: which categories to receive, and quiet hours
};
router.put('/preferences', requireAuth, wrap(async (req, res) => {
  const prefs = {};
  for (const [k, ok] of Object.entries(PREF_RULES)) if (k in req.body && ok(req.body[k])) prefs[k] = req.body[k];
  await db.query('UPDATE users SET preferences = $1 WHERE id = $2', [JSON.stringify(prefs), req.userId]);
  res.json({ preferences: prefs });
}));

router.put('/profile', requireAuth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
  const role = ROLES.includes(req.body.role) ? req.body.role : null;
  const user = await db.one('UPDATE users SET name = $1, role = COALESCE($3, role) WHERE id = $2 RETURNING *', [name, req.userId, role]);
  res.json({ user: publicUser(user) });
}));

router.put('/password', requireAuth, wrap(async (req, res) => {
  const current = String(req.body.current || '');
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const user = await db.one('SELECT * FROM users WHERE id = $1', [req.userId]);
  if (!user || !(await bcrypt.compare(current, user.password_hash))) return res.status(400).json({ error: 'Your current password is not correct.' });
  await db.query('UPDATE users SET password_hash = $1, password_changed_at = now() WHERE id = $2', [await bcrypt.hash(password, 12), req.userId]);
  // other devices are signed out; this one gets a fresh token
  res.json({ token: sign(user), ok: true });
}));

// Privacy: people can download everything held about them, and delete it all.
router.get('/export', requireAuth, wrap(async (req, res) => {
  const user = await db.one('SELECT * FROM users WHERE id = $1', [req.userId]);
  res.setHeader('Content-Disposition', 'attachment; filename="inclusive-access-my-data.json"');
  res.json({
    exportedAt: new Date().toISOString(), profile: { name: user.name, email: user.email, role: user.role, createdAt: user.created_at }, preferences: JSON.parse(user.preferences || '{}'),
    saved: await db.query('SELECT r.title, s.saved_at FROM saved_resources s JOIN resources r ON r.id = s.resource_id WHERE s.user_id = $1', [req.userId]),
    communicationCards: await db.query('SELECT label, text_en, text_ta, text_hi, icon, category, favourite FROM comm_cards WHERE user_id = $1 ORDER BY sort_order, id', [req.userId]),
    activity: await db.query('SELECT kind, title, created_at FROM activity WHERE user_id = $1 ORDER BY id DESC', [req.userId]),
    barrierReports: await db.query('SELECT category, place_name, description, status, created_at FROM barrier_reports WHERE user_id = $1', [req.userId]),
    emergencyContacts: await db.query('SELECT name, phone, relationship, is_primary FROM em_contacts WHERE user_id = $1', [req.userId]),
    emergencyMessages: await db.query('SELECT text_en, text_ta FROM em_messages WHERE user_id = $1', [req.userId]),
    emergencyActivity: await db.query('SELECT message, language, contact_name, method, with_location, status, created_at FROM em_activity WHERE user_id = $1 ORDER BY id DESC', [req.userId]),
    notifications: await db.query('SELECT kind, title, body, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC', [req.userId]),
    learning: await db.query('SELECT l.title, p.bookmarked, p.status FROM learning_progress p JOIN learning_items l ON l.id = p.item_id WHERE p.user_id = $1', [req.userId]),
    jobTracker: await db.query('SELECT title, employer, status, notes, created_at FROM job_tracker WHERE user_id = $1', [req.userId]),
    employmentProfile: await db.one('SELECT headline, skills, categories, work_needs, resume_name FROM employment_profiles WHERE user_id = $1', [req.userId]) || null
  });
}));

router.delete('/me', requireAuth, wrap(async (req, res) => {
  const user = await db.one('SELECT * FROM users WHERE id = $1', [req.userId]);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) return res.status(400).json({ error: 'Your password is not correct.' });
  // reports stay for other people's safety but lose the link to the account (ON DELETE SET NULL)
  await db.query('DELETE FROM learning_items WHERE owner_id = $1', [req.userId]); // materials the user uploaded go with the account
  await db.query('DELETE FROM users WHERE id = $1', [req.userId]);
  res.json({ deleted: true });
}));

module.exports = router;
