// Emergency Centre: trusted contacts, personal messages and sharing history, all private to the signed-in user.
// Honesty rule: this site never sends a message. "Activity" records that a messaging app was opened; it can never say "delivered".
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);

const MAX_CONTACTS = 20, MAX_MESSAGES = 30;
const METHODS = ['sms', 'whatsapp', 'share', 'copy'];
const STATUSES = ['opened', 'shared', 'cancelled'];
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const phoneOk = (p) => /^\+?[0-9 ()-]{7,18}$/.test(p) && (p.match(/\d/g) || []).length >= 7;
const cleanContact = (b) => ({ name: clip(b.name, 60), phone: clip(b.phone, 20), relationship: clip(b.relationship, 30) });
const bad = (res, error) => res.status(400).json({ error });
const idOf = (req) => { const n = Number.parseInt(req.params.id, 10); return Number.isInteger(n) ? n : -1; };
const CONTACT_COLS = 'id, name, phone, relationship, is_primary, created_at';

const loadContacts = (uid) => db.query(`SELECT ${CONTACT_COLS} FROM em_contacts WHERE user_id = $1 ORDER BY is_primary DESC, name, id`, [uid]);
const loadMessages = (uid) => db.query('SELECT id, text_en, text_ta, created_at FROM em_messages WHERE user_id = $1 ORDER BY id DESC', [uid]);
const loadActivity = (uid, n = 50) => db.query('SELECT id, message, language, contact_name, method, with_location, status, created_at FROM em_activity WHERE user_id = $1 ORDER BY id DESC LIMIT $2', [uid, n]);

router.get('/', wrap(async (req, res) => {
  res.json({ contacts: await loadContacts(req.userId), messages: await loadMessages(req.userId), activity: await loadActivity(req.userId), limits: { contacts: MAX_CONTACTS, messages: MAX_MESSAGES } });
}));

/* ---- trusted contacts ---- */
const checkContact = (c) => {
  if (!c.name) return 'Please enter the contact\'s name.';
  if (!phoneOk(c.phone)) return 'Please enter a phone number with at least 7 digits (digits, spaces, + ( ) - only).';
  return null;
};
router.post('/contacts', wrap(async (req, res) => {
  const c = cleanContact(req.body), err = checkContact(c); if (err) return bad(res, err);
  const list = await loadContacts(req.userId);
  if (list.length >= MAX_CONTACTS) return bad(res, `You can keep up to ${MAX_CONTACTS} contacts. Delete one first.`);
  const primary = list.length === 0; // the first contact becomes primary
  const row = await db.one(`INSERT INTO em_contacts (user_id, name, phone, relationship, is_primary) VALUES ($1,$2,$3,$4,$5) RETURNING ${CONTACT_COLS}`, [req.userId, c.name, c.phone, c.relationship, primary]);
  res.status(201).json({ contact: row });
}));
router.put('/contacts/:id', wrap(async (req, res) => {
  const c = cleanContact(req.body), err = checkContact(c); if (err) return bad(res, err);
  const row = await db.one(`UPDATE em_contacts SET name = $1, phone = $2, relationship = $3 WHERE id = $4 AND user_id = $5 RETURNING ${CONTACT_COLS}`, [c.name, c.phone, c.relationship, idOf(req), req.userId]);
  if (!row) return res.status(404).json({ error: 'That contact was not found.' });
  res.json({ contact: row });
}));
router.post('/contacts/:id/primary', wrap(async (req, res) => {
  const id = idOf(req);
  const own = await db.one('SELECT id FROM em_contacts WHERE id = $1 AND user_id = $2', [id, req.userId]);
  if (!own) return res.status(404).json({ error: 'That contact was not found.' });
  await db.query('UPDATE em_contacts SET is_primary = FALSE WHERE user_id = $1', [req.userId]);
  await db.query('UPDATE em_contacts SET is_primary = TRUE WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ contacts: await loadContacts(req.userId) });
}));
router.delete('/contacts/:id', wrap(async (req, res) => {
  const id = idOf(req);
  const gone = await db.one('SELECT is_primary FROM em_contacts WHERE id = $1 AND user_id = $2', [id, req.userId]);
  if (!gone) return res.status(404).json({ error: 'That contact was not found.' });
  await db.query('DELETE FROM em_contacts WHERE id = $1 AND user_id = $2', [id, req.userId]);
  if (gone.is_primary) { // never leave someone with contacts but no primary
    const next = await db.one('SELECT id FROM em_contacts WHERE user_id = $1 ORDER BY id LIMIT 1', [req.userId]);
    if (next) await db.query('UPDATE em_contacts SET is_primary = TRUE WHERE id = $1', [next.id]);
  }
  res.json({ contacts: await loadContacts(req.userId) });
}));

/* ---- personal messages ---- */
const cleanMsg = (b) => ({ en: clip(b.text_en, 200), ta: clip(b.text_ta, 200) });
router.post('/messages', wrap(async (req, res) => {
  const m = cleanMsg(req.body); if (!m.en) return bad(res, 'Please write the message in English. A Tamil version is optional.');
  const n = await db.one('SELECT COUNT(*) AS n FROM em_messages WHERE user_id = $1', [req.userId]);
  if (Number(n.n) >= MAX_MESSAGES) return bad(res, `You can keep up to ${MAX_MESSAGES} personal messages. Delete one first.`);
  res.status(201).json({ message: await db.one('INSERT INTO em_messages (user_id, text_en, text_ta) VALUES ($1,$2,$3) RETURNING id, text_en, text_ta, created_at', [req.userId, m.en, m.ta]) });
}));
router.put('/messages/:id', wrap(async (req, res) => {
  const m = cleanMsg(req.body); if (!m.en) return bad(res, 'Please write the message in English. A Tamil version is optional.');
  const row = await db.one('UPDATE em_messages SET text_en = $1, text_ta = $2 WHERE id = $3 AND user_id = $4 RETURNING id, text_en, text_ta, created_at', [m.en, m.ta, idOf(req), req.userId]);
  if (!row) return res.status(404).json({ error: 'That message was not found.' });
  res.json({ message: row });
}));
router.delete('/messages/:id', wrap(async (req, res) => {
  const row = await db.one('SELECT id FROM em_messages WHERE id = $1 AND user_id = $2', [idOf(req), req.userId]);
  if (!row) return res.status(404).json({ error: 'That message was not found.' });
  await db.query('DELETE FROM em_messages WHERE id = $1 AND user_id = $2', [row.id, req.userId]);
  res.json({ deleted: true });
}));

/* ---- activity: what the person did on this device, never proof of delivery ---- */
router.post('/activity', wrap(async (req, res) => {
  const b = req.body || {}, message = clip(b.message, 600);
  const method = String(b.method || ''), status = STATUSES.includes(b.status) ? b.status : 'opened';
  if (!message || !METHODS.includes(method)) return bad(res, 'An activity needs a message and a method (sms, whatsapp, share or copy).');
  let contact = null;
  if (b.contact_id != null) contact = await db.one('SELECT id, name FROM em_contacts WHERE id = $1 AND user_id = $2', [Number.parseInt(b.contact_id, 10), req.userId]);
  const row = await db.one('INSERT INTO em_activity (user_id, message, language, contact_id, contact_name, method, with_location, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, message, language, contact_name, method, with_location, status, created_at',
    [req.userId, message, b.language === 'ta' ? 'ta' : 'en', contact ? contact.id : null, contact ? contact.name : '', method, b.with_location === true, status]);
  // keep the history short: the newest 200 only
  const old = await db.query('SELECT id FROM em_activity WHERE user_id = $1 ORDER BY id DESC LIMIT 1000 OFFSET 200', [req.userId]);
  for (const o of old) await db.query('DELETE FROM em_activity WHERE id = $1', [o.id]);
  res.status(201).json({ activity: row });
}));
router.delete('/activity', wrap(async (req, res) => { await db.query('DELETE FROM em_activity WHERE user_id = $1', [req.userId]); res.json({ deleted: true }); }));

/* ---- one-time move of the older on-device lists into the account ---- */
router.post('/import', wrap(async (req, res) => {
  const inC = Array.isArray(req.body.contacts) ? req.body.contacts.slice(0, MAX_CONTACTS) : [], inM = Array.isArray(req.body.messages) ? req.body.messages.slice(0, MAX_MESSAGES) : [];
  let list = await loadContacts(req.userId), cAdded = 0, mAdded = 0;
  for (const raw of inC) {
    const c = cleanContact(raw || {}); if (checkContact(c) || list.length >= MAX_CONTACTS) continue;
    if (list.some((x) => x.phone.replace(/\D/g, '') === c.phone.replace(/\D/g, ''))) continue;
    const row = await db.one(`INSERT INTO em_contacts (user_id, name, phone, relationship, is_primary) VALUES ($1,$2,$3,$4,$5) RETURNING ${CONTACT_COLS}`, [req.userId, c.name, c.phone, c.relationship, list.length === 0]);
    list = [...list, row]; cAdded++;
  }
  const have = await loadMessages(req.userId);
  for (const raw of inM) {
    const m = cleanMsg({ text_en: (raw || {}).en, text_ta: (raw || {}).ta }); if (!m.en || have.length + mAdded >= MAX_MESSAGES || have.some((x) => x.text_en === m.en)) continue;
    await db.query('INSERT INTO em_messages (user_id, text_en, text_ta) VALUES ($1,$2,$3)', [req.userId, m.en, m.ta]); mAdded++;
  }
  res.json({ contactsAdded: cAdded, messagesAdded: mAdded, contacts: await loadContacts(req.userId), messages: await loadMessages(req.userId) });
}));
module.exports = router;
