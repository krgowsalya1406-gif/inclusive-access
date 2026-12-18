const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');

const CATEGORIES = ['education', 'employment', 'services', 'information'];
const TAGS = ['visual', 'hearing', 'mobility', 'cognitive', 'speech'];

// States that have local entries, for the location filter
router.get('/states', wrap(async (req, res) => {
  const rows = await db.query("SELECT DISTINCT state FROM resources WHERE state <> 'All India' ORDER BY state");
  res.json({ states: rows.map((r) => r.state) });
}));

router.get('/', wrap(async (req, res) => {
  const { category, tag, q, state } = req.query;
  const where = [];
  const params = [];
  const add = (v) => { params.push(v); return '$' + params.length; };

  if (category && CATEGORIES.includes(category)) where.push(`category = ${add(category)}`);
  if (tag && TAGS.includes(tag)) where.push(`((',' || tags || ',') LIKE ${add(`%,${tag},%`)} OR tags LIKE '%all%')`);
  // A state shows its own services plus everything that applies nationwide
  if (state && String(state).trim()) where.push(`(state = ${add(String(state).trim().slice(0, 60))} OR state = 'All India')`);
  if (q && String(q).trim()) {
    const like = add(`%${String(q).trim().slice(0, 80)}%`);
    where.push(`(title ILIKE ${like} OR description ILIKE ${like} OR provider ILIKE ${like})`);
  }

  const sql = `SELECT * FROM resources ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY title`;
  res.json({ resources: await db.query(sql, params) });
}));

router.get('/:id', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const row = Number.isInteger(id) ? await db.one('SELECT * FROM resources WHERE id = $1', [id]) : null;
  if (!row) return res.status(404).json({ error: 'Resource not found.' });
  res.json({ resource: row });
}));

module.exports = router;
