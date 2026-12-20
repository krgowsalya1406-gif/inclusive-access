const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { readUpload, safeName, httpsUrl } = require('../lib/files');

const CATEGORIES = ['courses', 'scholarships', 'accessible-books', 'skills', 'notes', 'other'];
const STATUSES = ['todo', 'learning', 'done'];
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain; charset=utf-8', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const COLS = 'l.id, l.title, l.description, l.simple_text, l.category, l.url, l.source_name, l.file_name, l.owner_id, l.verified_on, l.created_at, (l.file_data IS NOT NULL) AS has_file, u.name AS owner_name';

async function canTeach(userId) {
  const u = await db.one('SELECT email, role FROM users WHERE id = $1', [userId]);
  return !!u && (u.role === 'educator' || db.isAdminEmail(u.email));
}

// GET /api/learning?q=&category=&view=bookmarked|learning|done&page=1  (public; progress is added when logged in)
router.get('/', optionalAuth, wrap(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), size = 12;
  const where = [], args = [req.userId || 0];
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q) { args.push('%' + q.toLowerCase().replace(/[%_\\]/g, '\\$&') + '%'); where.push(`(LOWER(l.title) LIKE $${args.length} OR LOWER(l.description) LIKE $${args.length} OR LOWER(l.simple_text) LIKE $${args.length})`); }
  if (CATEGORIES.includes(req.query.category)) { args.push(req.query.category); where.push(`l.category = $${args.length}`); }
  const view = String(req.query.view || '');
  if (req.userId && view === 'bookmarked') where.push('p.bookmarked = TRUE');
  else if (req.userId && STATUSES.includes(view) && view !== 'todo') { args.push(view); where.push(`p.status = $${args.length}`); }
  const rows = await db.query(`SELECT ${COLS}, COALESCE(p.bookmarked, FALSE) AS bookmarked, COALESCE(p.status, 'todo') AS status
    FROM learning_items l LEFT JOIN users u ON u.id = l.owner_id LEFT JOIN learning_progress p ON p.item_id = l.id AND p.user_id = $1
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY (l.owner_id IS NULL) DESC, l.title LIMIT ${size + 1} OFFSET ${(page - 1) * size}`, args);
  res.json({ items: rows.slice(0, size), hasMore: rows.length > size, page, categories: CATEGORIES });
}));

// My learning dashboard numbers (real counts from my own rows)
router.get('/summary', requireAuth, wrap(async (req, res) => {
  const rows = await db.query(`SELECT bookmarked, status FROM learning_progress WHERE user_id = $1`, [req.userId]);
  const total = await db.one('SELECT COUNT(*)::int AS n FROM learning_items');
  const r = { bookmarked: rows.filter((x) => x.bookmarked).length, learning: rows.filter((x) => x.status === 'learning').length, done: rows.filter((x) => x.status === 'done').length };
  res.json({ ...r, total: total.n, canUpload: await canTeach(req.userId) });
}));

// Educators (and administrators) add materials: a link, simple-language notes, or a small file
router.post('/', requireAuth, wrap(async (req, res) => {
  if (!(await canTeach(req.userId))) return res.status(403).json({ error: 'Only educators can add learning materials. You can change your role in your profile.' });
  const b = req.body || {};
  const title = String(b.title || '').trim(), description = String(b.description || '').trim();
  if (title.length < 3 || title.length > 120) return res.status(400).json({ error: 'Please give the material a title (3 to 120 characters).' });
  if (description.length < 10 || description.length > 1500) return res.status(400).json({ error: 'Please describe it in 10 to 1500 characters.' });
  const category = CATEGORIES.includes(b.category) ? b.category : 'other';
  const url = b.url ? httpsUrl(b.url) : null;
  if (b.url && !url) return res.status(400).json({ error: 'The link must start with https:// or http://.' });
  let file = null;
  if (b.file) { file = readUpload(b.file, FILE_TYPES); if (file.error) return res.status(400).json({ error: file.error }); }
  if (!url && !file && String(b.simple_text || '').trim().length < 10) return res.status(400).json({ error: 'Add a link, a file, or simple-language notes.' });
  const row = await db.one(`INSERT INTO learning_items (title, description, simple_text, category, url, source_name, file_name, file_mime, file_data, owner_id, verified_on)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, NULL) RETURNING id`,
  [title, description, String(b.simple_text || '').trim().slice(0, 2000), category, url, 'Added by an educator', file ? safeName(b.file_name, 'material') : null, file ? file.mime : null, file ? file.buf.toString('base64') : null, req.userId]);
  res.status(201).json({ id: row.id });
}));

router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && await db.one('SELECT owner_id FROM learning_items WHERE id = $1', [id]);
  if (!row) return res.status(404).json({ error: 'Not found.' });
  const me = await db.one('SELECT email FROM users WHERE id = $1', [req.userId]);
  if (row.owner_id !== req.userId && !(me && db.isAdminEmail(me.email))) return res.status(403).json({ error: 'You can only remove materials you added.' });
  await db.query('DELETE FROM learning_items WHERE id = $1', [id]);
  res.json({ ok: true });
}));

// Download an uploaded file. The stored type is shown as a download, never run as a page.
router.get('/:id/file', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && await db.one('SELECT file_name, file_mime, file_data FROM learning_items WHERE id = $1', [id]);
  if (!row || !row.file_data) return res.status(404).json({ error: 'No file.' });
  res.set({ 'Content-Type': row.file_mime, 'Content-Disposition': `attachment; filename="${safeName(row.file_name)}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  res.send(Buffer.from(row.file_data, 'base64'));
}));

router.put('/:id/progress', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || !(await db.one('SELECT 1 AS ok FROM learning_items WHERE id = $1', [id]))) return res.status(404).json({ error: 'Not found.' });
  const bm = typeof req.body.bookmarked === 'boolean' ? req.body.bookmarked : null;
  const st = STATUSES.includes(req.body.status) ? req.body.status : null;
  if (bm === null && st === null) return res.status(400).json({ error: 'Nothing to change.' });
  await db.query(`INSERT INTO learning_progress (user_id, item_id, bookmarked, status) VALUES ($1,$2,COALESCE($3,FALSE),COALESCE($4,'todo'))
    ON CONFLICT (user_id, item_id) DO UPDATE SET bookmarked = COALESCE($3, learning_progress.bookmarked), status = COALESCE($4, learning_progress.status), updated_at = now()`, [req.userId, id, bm, st]);
  res.json({ ok: true });
}));

module.exports = router;
