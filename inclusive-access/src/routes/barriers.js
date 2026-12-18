// Community barrier reports. They are people's own observations, shown as UNVERIFIED, never as facts about a place.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const CATEGORIES = ['no_ramp', 'steps_only', 'lift_broken', 'narrow_entrance', 'no_accessible_toilet', 'blocked_path', 'no_dropped_kerb', 'bad_surface', 'other'];

// Public: reports inside a small box around a point
router.get('/', wrap(async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng), r = Math.min(Math.max(Number(req.query.km) || 3, 0.2), 20) / 111;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: 'lat and lng are needed.' });
  const rows = await db.query(
    `SELECT id, lat, lng, category, place_name, description, status, created_at FROM barrier_reports
     WHERE status <> 'dismissed' AND lat BETWEEN $1 AND $2 AND lng BETWEEN $3 AND $4 ORDER BY id DESC LIMIT 100`,
    [lat - r, lat + r, lng - r, lng + r]);
  res.json({ reports: rows, categories: CATEGORIES });
}));

router.post('/', requireAuth, wrap(async (req, res) => {
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  const category = String(req.body.category || ''), description = String(req.body.description || '').trim(), place = String(req.body.place_name || '').trim().slice(0, 100);
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return res.status(400).json({ error: 'Choose a spot on the map first.' });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose what kind of barrier it is.' });
  if (description.length < 5 || description.length > 500) return res.status(400).json({ error: 'Describe the barrier in 5 to 500 characters.' });
  const today = await db.one("SELECT COUNT(*) AS n FROM barrier_reports WHERE user_id = $1 AND created_at > now() - interval '1 day'", [req.userId]);
  if (Number(today.n) >= 10) return res.status(429).json({ error: 'You have sent 10 reports today. Please try again tomorrow.' });
  const row = await db.one('INSERT INTO barrier_reports (user_id,lat,lng,category,place_name,description) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [req.userId, lat, lng, category, place, description]);
  res.status(201).json({ id: row.id });
}));

router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (Number.isInteger(id)) await db.query('DELETE FROM barrier_reports WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ deleted: true });
}));

// Administrators: review queue and numbers (no personal details of users)
router.get('/admin/list', requireAdmin, wrap(async (req, res) => {
  res.json({ reports: await db.query('SELECT id, lat, lng, category, place_name, description, status, created_at FROM barrier_reports ORDER BY id DESC LIMIT 200') });
}));
router.patch('/admin/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10), status = String(req.body.status || '');
  if (!Number.isInteger(id) || !['new', 'reviewed', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('UPDATE barrier_reports SET status = $1 WHERE id = $2', [status, id]);
  res.json({ ok: true });
}));
router.get('/admin/stats', requireAdmin, wrap(async (req, res) => {
  const n = async (sql) => Number((await db.one(sql)).n);
  res.json({ users: await n('SELECT COUNT(*) AS n FROM users'), saved: await n('SELECT COUNT(*) AS n FROM saved_resources'), resources: await n('SELECT COUNT(*) AS n FROM resources'),
    feedback: await n('SELECT COUNT(*) AS n FROM feedback'), activity: await n('SELECT COUNT(*) AS n FROM activity'), reportsNew: await n("SELECT COUNT(*) AS n FROM barrier_reports WHERE status = 'new'"), reportsAll: await n('SELECT COUNT(*) AS n FROM barrier_reports') });
}));
module.exports = router;
