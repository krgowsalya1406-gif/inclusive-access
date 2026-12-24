const crypto = require('crypto');
const router = require('express').Router();
const db = require('../db');
const { notify } = require('../notify');
const wrap = require('../middleware/wrap');
const { optionalAuth, requireAuth, requireAdmin } = require('../middleware/auth');

const CATEGORIES = ['accessibility', 'broken', 'suggestion', 'other'];
const STATUSES = ['new', 'under_review', 'in_progress', 'resolved', 'dismissed'];
const MAX_NOTE = 1000, MAX_NOTES = 20;
// Reference numbers: IA-FB- plus 8 random characters (no look-alikes), so they cannot be guessed
const REF_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newRef = () => 'IA-FB-' + Array.from({ length: 8 }, () => REF_CHARS[crypto.randomInt(REF_CHARS.length)]).join('');
const REF_RE = /^IA-FB-[2-9A-HJ-NP-Z]{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const isPhone = (v) => /^[+\d][\d\s().-]{5,}$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15;
async function giveRef(id) {
  for (let i = 0; i < 5; i++) {
    const ref = newRef();
    try { await db.query('UPDATE feedback SET reference = $1 WHERE id = $2 AND reference IS NULL', [ref, id]); const r = await db.one('SELECT reference FROM feedback WHERE id = $1', [id]); if (r && r.reference === ref) return ref; if (r && r.reference) return r.reference; } catch { /* clash: try another */ }
  }
  return null;
}
const MAX_SHOT = 1.2 * 1024 * 1024; // decoded bytes

// Real image bytes only: check the file signature, not what the browser claimed
function imageMime(buf) {
  if (buf.length > 4 && buf[0] === 0x89 && buf.slice(1, 4).toString() === 'PNG') return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

// Anyone can send feedback. "anonymous" means the account is not stored with it.
router.post('/', optionalAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const message = String(b.message || '').trim();
  const contact = String(b.contact || '').trim().slice(0, 120) || null;
  const category = CATEGORIES.includes(b.category) ? b.category : 'suggestion';
  const rating = b.rating == null || b.rating === '' ? null : Number(b.rating);
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Rating must be from 1 to 5.' });
  if (contact && !b.anonymous && !EMAIL_RE.test(contact) && !isPhone(contact)) return res.status(400).json({ error: 'Please enter a valid email address or phone number, or leave it empty.' });
  if (message.length < 5) return res.status(400).json({ error: 'Please write a little more so we can help.' });
  let shot = null;
  if (b.screenshot) {
    const raw = String(b.screenshot).replace(/^data:[^,]*,/, '');
    const buf = Buffer.from(raw, 'base64');
    if (!buf.length || buf.length > MAX_SHOT) return res.status(400).json({ error: 'The screenshot is too large (limit 1 MB).' });
    const mime = imageMime(buf);
    if (!mime) return res.status(400).json({ error: 'The screenshot must be a PNG, JPEG or WebP picture.' });
    shot = `data:${mime};base64,${buf.toString('base64')}`;
  }
  const userId = b.anonymous ? null : (req.userId || null);
  const row = await db.one('INSERT INTO feedback (user_id, message, contact, category, rating, screenshot) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at',
    [userId, message.slice(0, 2000), b.anonymous ? null : contact, category, rating, shot]);
  const reference = await giveRef(row.id);
  res.status(201).json({ ok: true, reference, status: 'new', created_at: row.created_at, anonymous: !userId });
}));

// ---- The signed-in person's own feedback (never anyone else's; anonymous items have no owner) ----
const PUBLIC = 'id, reference, category, rating, message, status, created_at, updated_at, (screenshot IS NOT NULL) AS has_shot';
router.get('/mine', requireAuth, wrap(async (req, res) => {
  let rows = await db.query(`SELECT ${PUBLIC} FROM feedback WHERE user_id = $1 ORDER BY id DESC LIMIT 100`, [req.userId]);
  const counts = rows.length ? await db.query('SELECT feedback_id, COUNT(*) AS n FROM feedback_notes WHERE feedback_id IN (' + rows.map((r) => Number(r.id)).join(',') + ') GROUP BY feedback_id') : [];
  for (const r of rows) { if (!r.reference) r.reference = await giveRef(r.id); const c = counts.find((x) => x.feedback_id === r.id); r.notes_count = c ? Number(c.n) : 0; }
  res.json({ feedback: rows });
}));
async function owned(req) {
  const id = Number.parseInt(req.params.id, 10);
  return Number.isInteger(id) ? db.one(`SELECT ${PUBLIC}, screenshot FROM feedback WHERE id = $1 AND user_id = $2`, [id, req.userId]) : null;
}
router.get('/mine/:id', requireAuth, wrap(async (req, res) => {
  const row = await owned(req);
  if (!row) return res.status(404).json({ error: 'We could not find that feedback.' });
  if (!row.reference) row.reference = await giveRef(row.id);
  const notes = await db.query('SELECT id, body, created_at FROM feedback_notes WHERE feedback_id = $1 ORDER BY id', [row.id]);
  const { screenshot, ...rest } = row;
  res.json({ feedback: { ...rest, notes_count: notes.length, screenshot: screenshot || null, notes } });
}));
router.post('/mine/:id/notes', requireAuth, wrap(async (req, res) => {
  const row = await owned(req);
  if (!row) return res.status(404).json({ error: 'We could not find that feedback.' });
  const body = String((req.body || {}).body || '').trim();
  if (body.length < 3) return res.status(400).json({ error: 'Please write a little more detail.' });
  if (body.length > MAX_NOTE) return res.status(400).json({ error: 'Please keep it under ' + MAX_NOTE + ' characters.' });
  const cnt = await db.one('SELECT COUNT(*) AS n FROM feedback_notes WHERE feedback_id = $1', [row.id]);
  if (Number(cnt.n) >= MAX_NOTES) return res.status(400).json({ error: 'You have reached the limit of extra notes for this feedback.' });
  const n = await db.one('INSERT INTO feedback_notes (feedback_id, body) VALUES ($1,$2) RETURNING id, body, created_at', [row.id, body]);
  await db.query('UPDATE feedback SET updated_at = now() WHERE id = $1', [row.id]);
  res.status(201).json({ note: n });
}));
// Anyone holding a reference (shown only to the sender) can see its status, nothing else
router.get('/status/:ref', wrap(async (req, res) => {
  const ref = String(req.params.ref || '').trim().toUpperCase();
  const row = REF_RE.test(ref) && await db.one('SELECT reference, status, created_at, updated_at FROM feedback WHERE reference = $1', [ref]);
  if (!row) return res.status(404).json({ error: 'We could not find that reference number.' });
  res.json({ reference: row.reference, status: row.status, created_at: row.created_at, updated_at: row.updated_at });
}));

// Administrators
router.get('/admin/list', requireAdmin, wrap(async (req, res) => {
  const rows = await db.query('SELECT id, reference, message, contact, category, rating, status, created_at, (screenshot IS NOT NULL) AS has_shot FROM feedback ORDER BY id DESC LIMIT 200');
  const notes = await db.query('SELECT feedback_id, body, created_at FROM feedback_notes ORDER BY id');
  for (const r of rows) r.notes = notes.filter((n) => n.feedback_id === r.id);
  res.json({ feedback: rows });
}));
router.get('/admin/:id/screenshot', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && await db.one('SELECT screenshot FROM feedback WHERE id = $1', [id]);
  if (!row || !row.screenshot) return res.status(404).json({ error: 'No screenshot.' });
  res.json({ image: row.screenshot });
}));
router.patch('/admin/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10), status = String(req.body.status || '');
  if (!Number.isInteger(id) || !STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid request.' });
  const row = await db.one('UPDATE feedback SET status = $1, updated_at = now() WHERE id = $2 RETURNING user_id', [status, id]);
  if (row && row.user_id) await notify(row.user_id, 'feedback', 'Your feedback is now: ' + ({ new: 'received', dismissed: 'closed' }[status] || status.replace('_', ' ')), 'Thank you for helping us improve Inclusive Access.', '#/notifications');
  res.json({ ok: true });
}));

module.exports = router;
