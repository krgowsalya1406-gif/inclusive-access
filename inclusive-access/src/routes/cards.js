// Personal communication cards (AAC): short phrases a person can tap to speak.
// Cards are kept on the device by default. These routes let a signed-in person keep the same cards in their account.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
const MAX = 60;
const CATS = ['needs', 'food', 'feelings', 'medical', 'emergency', 'family', 'school', 'travel', 'daily', 'social'];
const LEGACY = { questions: 'social', polite: 'social' }; // older cards keep working
const PIC = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const FIELDS = 'id, label, text_en, text_ta, text_hi, icon, category, favourite, picture';
const clean = (b) => ({
  label: String(b.label || '').trim().slice(0, 40),
  text_en: String(b.text_en || '').trim().slice(0, 200), text_ta: String(b.text_ta || '').trim().slice(0, 200), text_hi: String(b.text_hi || '').trim().slice(0, 200),
  icon: String(b.icon || '').trim().slice(0, 8),
  category: CATS.includes(b.category) ? b.category : (LEGACY[b.category] || 'needs'),
  favourite: b.favourite === true,
  picture: typeof b.picture === 'string' && b.picture.length <= 60000 && PIC.test(b.picture) ? b.picture : ''
});
const NEED = 'Give the card a name and a sentence (English, Tamil or Hindi).';
const ownId = (req) => Number.parseInt(req.params.id, 10);

router.get('/', wrap(async (req, res) => { res.json({ cards: await db.query(`SELECT ${FIELDS} FROM comm_cards WHERE user_id = $1 ORDER BY sort_order, id`, [req.userId]) }); }));
router.post('/', wrap(async (req, res) => {
  const c = clean(req.body);
  if (!c.label || !(c.text_en || c.text_ta || c.text_hi)) return res.status(400).json({ error: NEED });
  const n = await db.one('SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), 0) AS m FROM comm_cards WHERE user_id = $1', [req.userId]);
  if (Number(n.n) >= MAX) return res.status(400).json({ error: `You can keep up to ${MAX} cards. Delete one first.` });
  const row = await db.one(`INSERT INTO comm_cards (user_id,label,text_en,text_ta,text_hi,icon,category,favourite,sort_order,picture) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${FIELDS}`,
    [req.userId, c.label, c.text_en, c.text_ta, c.text_hi, c.icon, c.category, c.favourite, Number(n.m) + 1, c.picture]);
  res.status(201).json({ card: row });
}));
// new order: the ids in the order the person wants. Only the person's own cards are touched.
router.put('/order', wrap(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number).filter(Number.isInteger).slice(0, MAX) : [];
  for (let i = 0; i < ids.length; i++) await db.query('UPDATE comm_cards SET sort_order = $1 WHERE id = $2 AND user_id = $3', [i + 1, ids[i], req.userId]);
  res.json({ cards: await db.query(`SELECT ${FIELDS} FROM comm_cards WHERE user_id = $1 ORDER BY sort_order, id`, [req.userId]) });
}));
router.put('/:id', wrap(async (req, res) => {
  const id = ownId(req); const c = clean(req.body);
  if (!Number.isInteger(id)) return res.status(404).json({ error: 'Card not found.' });
  if (!c.label || !(c.text_en || c.text_ta || c.text_hi)) return res.status(400).json({ error: NEED });
  const row = await db.one(`UPDATE comm_cards SET label=$1, text_en=$2, text_ta=$3, text_hi=$4, icon=$5, category=$6, favourite=$7, picture=$8 WHERE id=$9 AND user_id=$10 RETURNING ${FIELDS}`,
    [c.label, c.text_en, c.text_ta, c.text_hi, c.icon, c.category, c.favourite, c.picture, id, req.userId]);
  if (!row) return res.status(404).json({ error: 'Card not found.' });
  res.json({ card: row });
}));
router.delete('/:id', wrap(async (req, res) => {
  const id = ownId(req);
  if (Number.isInteger(id)) await db.query('DELETE FROM comm_cards WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ deleted: true });
}));
module.exports = router;
