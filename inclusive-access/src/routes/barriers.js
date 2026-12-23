// Community barrier reports. They are people's own observations, shown as UNVERIFIED, never as facts about a place.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const CATEGORIES = ['no_ramp', 'steps_only', 'lift_broken', 'narrow_entrance', 'no_accessible_toilet', 'blocked_path', 'no_dropped_kerb', 'bad_surface', 'missing_tactile', 'other', 'wrong_info'];
const STATUSES = ['new', 'approved', 'rejected', 'reviewed', 'dismissed']; // reviewed and dismissed are the older names of approved and rejected
const HIDDEN = ['rejected', 'dismissed'];
const PHOTO_MAX = 700 * 1024; // decoded bytes
// Real picture files only: check the first bytes, not just what the browser says
const sniff = (buf) => (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? 'image/jpeg' : buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png' : buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : null);

// Public: reports inside a small box around a point
router.get('/', wrap(async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng), r = Math.min(Math.max(Number(req.query.km) || 3, 0.2), 20) / 111;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: 'lat and lng are needed.' });
  const rows = await db.query(
    `SELECT id, lat, lng, category, place_name, place_ref, description, status, created_at FROM barrier_reports
     WHERE status NOT IN ('dismissed', 'rejected') AND lat BETWEEN $1 AND $2 AND lng BETWEEN $3 AND $4 ORDER BY id DESC LIMIT 100`,
    [lat - r, lat + r, lng - r, lng + r]);
  res.json({ reports: rows, categories: CATEGORIES });
}));

router.post('/', requireAuth, wrap(async (req, res) => {
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  const category = String(req.body.category || ''), description = String(req.body.description || '').trim(), place = String(req.body.place_name || '').trim().slice(0, 100);
  const ref = /^(node|way|relation)\/\d{1,15}$/.test(String(req.body.place_ref || '')) ? String(req.body.place_ref) : '';
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return res.status(400).json({ error: 'Choose a spot on the map first.' });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose what kind of barrier it is.' });
  if (description.length < 5 || description.length > 500) return res.status(400).json({ error: 'Describe the barrier in 5 to 500 characters.' });
  let photo = null, mime = null;
  if (req.body.photo) {
    const raw = String(req.body.photo);
    if (!/^[A-Za-z0-9+/=]+$/.test(raw) || raw.length > PHOTO_MAX * 1.4) return res.status(400).json({ error: 'The photo could not be read. Please choose a JPG, PNG or WebP picture under 700 KB.', code: 'photo' });
    const buf = Buffer.from(raw, 'base64'); mime = sniff(buf);
    if (!mime || buf.length > PHOTO_MAX) return res.status(400).json({ error: 'The photo must be a real JPG, PNG or WebP picture under 700 KB.', code: 'photo' });
    photo = raw;
  }
  const last = await db.one("SELECT COUNT(*) AS n FROM barrier_reports WHERE user_id = $1 AND created_at > now() - interval '20 seconds'", [req.userId]);
  if (Number(last.n) > 0) return res.status(429).json({ error: 'Please wait a few seconds before sending another report.', code: 'fast' });
  const today = await db.one("SELECT COUNT(*) AS n FROM barrier_reports WHERE user_id = $1 AND created_at > now() - interval '1 day'", [req.userId]);
  if (Number(today.n) >= 10) return res.status(429).json({ error: 'You have sent 10 reports today. Please try again tomorrow.', code: 'daily' });
  // The same person reporting the same kind of barrier at (about) the same spot in the last week is a duplicate
  const near = 0.0003; // about 30 m
  const dup = await db.one("SELECT COUNT(*) AS n FROM barrier_reports WHERE user_id = $1 AND category = $2 AND lat BETWEEN $3 AND $4 AND lng BETWEEN $5 AND $6 AND created_at > now() - interval '7 days'", [req.userId, category, lat - near, lat + near, lng - near, lng + near]);
  if (Number(dup.n) > 0) return res.status(409).json({ error: 'You already reported this kind of barrier at this spot. Thank you, an administrator will look at it.', code: 'duplicate' });
  const row = await db.one('INSERT INTO barrier_reports (user_id,lat,lng,category,place_name,place_ref,description,photo,photo_mime) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id', [req.userId, lat, lng, category, place, ref, description, photo, mime]);
  res.status(201).json({ id: row.id, hasPhoto: !!photo });
}));

router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (Number.isInteger(id)) await db.query('DELETE FROM barrier_reports WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ deleted: true });
}));

// Administrators: review queue and numbers (no personal details of users)
router.get('/admin/list', requireAdmin, wrap(async (req, res) => {
  res.json({ reports: await db.query('SELECT id, lat, lng, category, place_name, place_ref, description, status, created_at, (photo IS NOT NULL) AS has_photo FROM barrier_reports ORDER BY id DESC LIMIT 200') });
}));
// A photo is shown only to administrators who review reports, never on the public map
router.get('/admin/:id/photo', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10); const row = Number.isInteger(id) ? await db.one('SELECT photo, photo_mime FROM barrier_reports WHERE id = $1', [id]) : null;
  if (!row || !row.photo) return res.status(404).json({ error: 'No photo.' });
  res.json({ src: `data:${row.photo_mime};base64,${row.photo}` });
}));
router.patch('/admin/:id', requireAdmin, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10), status = String(req.body.status || '');
  if (!Number.isInteger(id) || !STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid request.' });
  await db.query('UPDATE barrier_reports SET status = $1 WHERE id = $2', [status, id]);
  res.json({ ok: true });
}));
router.get('/admin/stats', requireAdmin, wrap(async (req, res) => {
  const n = async (sql) => Number((await db.one(sql)).n);
  res.json({ users: await n('SELECT COUNT(*) AS n FROM users'), saved: await n('SELECT COUNT(*) AS n FROM saved_resources'), resources: await n('SELECT COUNT(*) AS n FROM resources'),
    feedback: await n('SELECT COUNT(*) AS n FROM feedback'), activity: await n('SELECT COUNT(*) AS n FROM activity'), reportsNew: await n("SELECT COUNT(*) AS n FROM barrier_reports WHERE status = 'new'"), reportsAll: await n('SELECT COUNT(*) AS n FROM barrier_reports') });
}));
module.exports = router;
