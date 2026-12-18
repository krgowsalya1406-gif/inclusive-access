const router = require('express').Router();
const db = require('../db');

const CATEGORIES = ['education', 'employment', 'services', 'information'];
const TAGS = ['visual', 'hearing', 'mobility', 'cognitive', 'speech'];

router.get('/', (req, res) => {
  const { category, tag, q } = req.query;
  const where = [];
  const params = [];

  if (category && CATEGORIES.includes(category)) { where.push('category = ?'); params.push(category); }
  if (tag && TAGS.includes(tag)) { where.push("((',' || tags || ',') LIKE ? OR tags LIKE '%all%')"); params.push(`%,${tag},%`); }
  if (q && String(q).trim()) {
    where.push('(title LIKE ? OR description LIKE ? OR provider LIKE ?)');
    const like = `%${String(q).trim().slice(0, 80)}%`;
    params.push(like, like, like);
  }

  const sql = `SELECT * FROM resources ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY title`;
  res.json({ resources: db.prepare(sql).all(...params) });
});

router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM resources WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Resource not found.' });
  res.json({ resource: row });
});

module.exports = router;
