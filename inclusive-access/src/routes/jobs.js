const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { readUpload, safeName, httpsUrl } = require('../lib/files');
const { portals } = require('../seedHubs');

const CATEGORIES = ['it', 'office', 'education', 'healthcare', 'customer-support', 'manufacturing', 'creative', 'other'];
const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'];
const RESUME_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const today = () => new Date().toISOString().slice(0, 10);
const clip = (v, n) => String(v || '').trim().slice(0, n);

// ---------- public: listings added by administrators (nothing here is scraped or invented) ----------
router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), size = 12;
  const where = ['active = TRUE'], args = [];
  const q = clip(req.query.q, 80);
  if (q) { args.push('%' + q.toLowerCase().replace(/[%_\\]/g, '\\$&') + '%'); where.push(`(LOWER(title) LIKE $${args.length} OR LOWER(employer) LIKE $${args.length} OR LOWER(description) LIKE $${args.length})`); }
  const loc = clip(req.query.location, 60);
  if (loc) { args.push('%' + loc.toLowerCase().replace(/[%_\\]/g, '\\$&') + '%'); where.push(`LOWER(location) LIKE $${args.length}`); }
  if (CATEGORIES.includes(req.query.category)) { args.push(req.query.category); where.push(`category = $${args.length}`); }
  if (req.query.remote === '1') where.push('remote = TRUE');
  const rows = await db.query(`SELECT id, title, employer, location, remote, category, description, accessibility_info, apply_url, source_name, verified_on, created_at FROM jobs WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ${size + 1} OFFSET ${(page - 1) * size}`, args);
  res.json({ items: rows.slice(0, size), hasMore: rows.length > size, page, categories: CATEGORIES, portals });
}));

// ---------- administrators manage listings ----------
function jobFields(b) {
  const title = clip(b.title, 120), employer = clip(b.employer, 120), source = clip(b.source_name, 160);
  const apply = httpsUrl(b.apply_url);
  if (title.length < 3) return { error: 'Please enter a job title.' };
  if (employer.length < 2) return { error: 'Please enter the employer.' };
  if (!apply) return { error: 'An official application link (https://...) is required.' };
  if (source.length < 3) return { error: 'Please say where this listing was verified (for example the employer page).' };
  return { v: [title, employer, clip(b.location, 120), !!b.remote, CATEGORIES.includes(b.category) ? b.category : 'other', clip(b.description, 3000), clip(b.accessibility_info, 1000), apply, source, /^\d{4}-\d{2}-\d{2}$/.test(b.verified_on || '') ? b.verified_on : today()] };
}
router.get('/admin/list', requireAdmin, wrap(async (req, res) => res.json({ items: await db.query('SELECT * FROM jobs ORDER BY id DESC LIMIT 200') })));
router.post('/admin', requireAdmin, wrap(async (req, res) => {
  const f = jobFields(req.body || {}); if (f.error) return res.status(400).json({ error: f.error });
  const row = await db.one('INSERT INTO jobs (title, employer, location, remote, category, description, accessibility_info, apply_url, source_name, verified_on) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id', f.v);
  res.status(201).json({ id: row.id });
}));
router.patch('/admin/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  if (typeof req.body.active === 'boolean') await db.query('UPDATE jobs SET active = $1 WHERE id = $2', [req.body.active, id]);
  if (req.body.verify) await db.query('UPDATE jobs SET verified_on = $1 WHERE id = $2', [today(), id]);
  res.json({ ok: true });
}));
router.delete('/admin/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('DELETE FROM jobs WHERE id = $1', [id]); res.json({ ok: true });
}));

// ---------- my application tracker: my own notes only, nothing is ever sent to an employer ----------
router.get('/tracker', requireAuth, wrap(async (req, res) => {
  res.json({ items: await db.query('SELECT t.id, t.job_id, t.title, t.employer, t.status, t.notes, t.updated_at, j.apply_url FROM job_tracker t LEFT JOIN jobs j ON j.id = t.job_id WHERE t.user_id = $1 ORDER BY t.updated_at DESC LIMIT 200', [req.userId]), statuses: STATUSES });
}));
router.post('/tracker', requireAuth, wrap(async (req, res) => {
  const b = req.body || {}; let title = clip(b.title, 120), employer = clip(b.employer, 120), jobId = null;
  if (b.job_id != null) {
    const j = await db.one('SELECT id, title, employer FROM jobs WHERE id = $1', [Number.parseInt(b.job_id, 10) || 0]);
    if (!j) return res.status(404).json({ error: 'That listing no longer exists.' });
    jobId = j.id; title = j.title; employer = j.employer;
    if (await db.one('SELECT 1 AS ok FROM job_tracker WHERE user_id = $1 AND job_id = $2', [req.userId, jobId])) return res.status(409).json({ error: 'This job is already in your tracker.' });
  }
  if (title.length < 2) return res.status(400).json({ error: 'Please enter the job title.' });
  const status = STATUSES.includes(b.status) ? b.status : 'saved';
  const row = await db.one('INSERT INTO job_tracker (user_id, job_id, title, employer, status, notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [req.userId, jobId, title, employer, status, clip(b.notes, 1000)]);
  res.status(201).json({ id: row.id });
}));
router.put('/tracker/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  const st = STATUSES.includes(req.body.status) ? req.body.status : null, notes = typeof req.body.notes === 'string' ? clip(req.body.notes, 1000) : null;
  if (st === null && notes === null) return res.status(400).json({ error: 'Nothing to change.' });
  const r = await db.query('UPDATE job_tracker SET status = COALESCE($1, status), notes = COALESCE($2, notes), updated_at = now() WHERE id = $3 AND user_id = $4 RETURNING id', [st, notes, id, req.userId]);
  if (!r.length) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));
router.delete('/tracker/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('DELETE FROM job_tracker WHERE id = $1 AND user_id = $2', [id, req.userId]); res.json({ ok: true });
}));

// ---------- my employment profile and resume (private; only I can read or download it) ----------
const profileOut = (p) => p ? { headline: p.headline, skills: p.skills, categories: p.categories, work_needs: p.work_needs, resume_name: p.resume_name, updated_at: p.updated_at } : { headline: '', skills: '', categories: '', work_needs: '', resume_name: null };
router.get('/profile', requireAuth, wrap(async (req, res) => res.json({ profile: profileOut(await db.one('SELECT headline, skills, categories, work_needs, resume_name, updated_at FROM employment_profiles WHERE user_id = $1', [req.userId])) })));
router.put('/profile', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  await db.query(`INSERT INTO employment_profiles (user_id, headline, skills, categories, work_needs) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (user_id) DO UPDATE SET headline = $2, skills = $3, categories = $4, work_needs = $5, updated_at = now()`, [req.userId, clip(b.headline, 120), clip(b.skills, 500), clip(b.categories, 200), clip(b.work_needs, 1000)]);
  res.json({ ok: true });
}));
router.put('/profile/resume', requireAuth, wrap(async (req, res) => {
  const f = readUpload(req.body.file, RESUME_TYPES); if (f.error) return res.status(400).json({ error: f.error.replace('This file type is not allowed.', 'A resume must be a PDF or Word (.docx) file.') });
  await db.query(`INSERT INTO employment_profiles (user_id, resume_name, resume_mime, resume_data) VALUES ($1,$2,$3,$4)
    ON CONFLICT (user_id) DO UPDATE SET resume_name = $2, resume_mime = $3, resume_data = $4, updated_at = now()`, [req.userId, safeName(req.body.file_name, 'resume'), f.mime, f.buf.toString('base64')]);
  res.json({ ok: true });
}));
router.get('/profile/resume', requireAuth, wrap(async (req, res) => {
  const p = await db.one('SELECT resume_name, resume_mime, resume_data FROM employment_profiles WHERE user_id = $1', [req.userId]);
  if (!p || !p.resume_data) return res.status(404).json({ error: 'No resume saved.' });
  res.set({ 'Content-Type': p.resume_mime, 'Content-Disposition': `attachment; filename="${safeName(p.resume_name, 'resume')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  res.send(Buffer.from(p.resume_data, 'base64'));
}));
router.delete('/profile/resume', requireAuth, wrap(async (req, res) => {
  await db.query('UPDATE employment_profiles SET resume_name = NULL, resume_mime = NULL, resume_data = NULL WHERE user_id = $1', [req.userId]); res.json({ ok: true });
}));

module.exports = router;
