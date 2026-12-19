const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');

const CATEGORIES = ['identity', 'assistive', 'pension', 'allowance'];
const list = (s) => { try { return JSON.parse(s); } catch { return []; } };
const shape = (r) => ({ ...r, eligibility: list(r.eligibility), how_to_apply: list(r.how_to_apply), documents: list(r.documents), verified_on: r.verified_on ? String(r.verified_on.toISOString ? r.verified_on.toISOString() : r.verified_on).slice(0, 10) : null });

// Public. Filters: q (text), level (national|state), state, category
router.get('/', wrap(async (req, res) => {
  const { q, level, state, category } = req.query; const where = [], params = [];
  const add = (v) => { params.push(v); return '$' + params.length; };
  if (level === 'national' || level === 'state') where.push(`level = ${add(level)}`);
  if (category && CATEGORIES.includes(category)) where.push(`category = ${add(category)}`);
  if (state && String(state).trim()) where.push(`(state = ${add(String(state).trim().slice(0, 60))} OR state = 'All India')`);
  if (q && String(q).trim()) { const like = add(`%${String(q).trim().slice(0, 80)}%`); where.push(`(title ILIKE ${like} OR summary ILIKE ${like} OR eligibility ILIKE ${like})`); }
  const rows = await db.query(`SELECT * FROM schemes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY level ASC, title`, params);
  res.json({ schemes: rows.map(shape) });
}));

module.exports = router;
