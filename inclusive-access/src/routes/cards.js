// Personal communication cards (AAC): short phrases a person can tap to speak.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
const MAX = 60;
const clean = (b) => ({ label: String(b.label || '').trim().slice(0, 40), text_en: String(b.text_en || '').trim().slice(0, 200), text_ta: String(b.text_ta || '').trim().slice(0, 200), icon: String(b.icon || '').trim().slice(0, 8) });

router.get('/', wrap(async (req, res) => { res.json({ cards: await db.query('SELECT id, label, text_en, text_ta, icon FROM comm_cards WHERE user_id = $1 ORDER BY id', [req.userId]) }); }));
router.post('/', wrap(async (req, res) => {
  const c = clean(req.body);
  if (!c.label || (!c.text_en && !c.text_ta)) return res.status(400).json({ error: 'Give the card a name and a sentence (English or Tamil).' });
  const n = await db.one('SELECT COUNT(*) AS n FROM comm_cards WHERE user_id = $1', [req.userId]);
  if (Number(n.n) >= MAX) return res.status(400).json({ error: `You can keep up to ${MAX} cards. Delete one first.` });
  const row = await db.one('INSERT INTO comm_cards (user_id,label,text_en,text_ta,icon) VALUES ($1,$2,$3,$4,$5) RETURNING id, label, text_en, text_ta, icon', [req.userId, c.label, c.text_en, c.text_ta, c.icon]);
  res.status(201).json({ card: row });
}));
router.delete('/:id', wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (Number.isInteger(id)) await db.query('DELETE FROM comm_cards WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ deleted: true });
}));
module.exports = router;
