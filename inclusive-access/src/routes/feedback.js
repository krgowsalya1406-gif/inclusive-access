const router = require('express').Router();
const db = require('../db');
const { notify } = require('../notify');
const wrap = require('../middleware/wrap');
const { optionalAuth, requireAdmin } = require('../middleware/auth');

const CATEGORIES = ['accessibility', 'broken', 'suggestion', 'other'];
const STATUSES = ['new', 'in_progress', 'resolved', 'dismissed'];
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
  await db.query('INSERT INTO feedback (user_id, message, contact, category, rating, screenshot) VALUES ($1,$2,$3,$4,$5,$6)',
    [userId, message.slice(0, 2000), b.anonymous ? null : contact, category, rating, shot]);
  res.status(201).json({ ok: true });
}));

// Administrators
router.get('/admin/list', requireAdmin, wrap(async (req, res) => {
  const rows = await db.query('SELECT id, message, contact, category, rating, status, created_at, (screenshot IS NOT NULL) AS has_shot FROM feedback ORDER BY id DESC LIMIT 200');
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
  const row = await db.one('UPDATE feedback SET status = $1 WHERE id = $2 RETURNING user_id', [status, id]);
  if (row && row.user_id) await notify(row.user_id, 'feedback', 'Your feedback is now: ' + status.replace('_', ' '), 'Thank you for helping us improve Inclusive Access.', '#/feedback');
  res.json({ ok: true });
}));

module.exports = router;
