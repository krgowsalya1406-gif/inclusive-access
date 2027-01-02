// Daily Planner: each person's tasks and custom routines, kept per account.
// The browser keeps a local copy and syncs: every item has an id and a change time, the newest change wins,
// and a deleted item stays as a marker so it cannot come back from another device.
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

const MAX_ITEMS = 400, MAX_BODY_ITEMS = 500, KEEP_DELETED_MS = 60 * 864e5;
const CATS = ['morning', 'personal', 'health', 'study', 'work', 'travel', 'household', 'shopping', 'communication', 'rest', 'other'];
const REPEATS = ['once', 'daily', 'weekdays', 'weekends', 'weekly', 'custom'];
const PRIOS = ['low', 'medium', 'high'];
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n) : '');
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const hm = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const ymd = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

function cleanTask(d) {
  if (!d || typeof d !== 'object') return null;
  const title = str(d.title, 80); if (!title) return null;
  const done = {}, cutoff = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  if (d.done && typeof d.done === 'object') for (const [k, v] of Object.entries(d.done)) if (ymd(k) && k >= cutoff && v === true) done[k] = true;
  return {
    title, cat: oneOf(d.cat, CATS, 'other'), icon: str(d.icon, 8), time: hm(d.time), repeat: oneOf(d.repeat, REPEATS, 'once'),
    days: Array.isArray(d.days) ? [...new Set(d.days.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : [],
    prio: oneOf(d.prio, PRIOS, 'medium'), notes: str(d.notes, 200), date: ymd(d.date), done,
    skip: Array.isArray(d.skip) ? d.skip.filter(ymd).slice(-200) : [],
    moved: d.moved && typeof d.moved === 'object' ? Object.fromEntries(Object.entries(d.moved).filter(([k, v]) => ymd(k) && ymd(v)).slice(-100)) : {},
    order: Number.isFinite(Number(d.order)) ? Math.round(Number(d.order)) : 0,
    tpl: str(d.tpl, 40)
  };
}
function cleanRoutine(d) {
  if (!d || typeof d !== 'object') return null;
  const name = str(d.name, 40); if (!name) return null;
  const tasks = (Array.isArray(d.tasks) ? d.tasks : []).slice(0, 30).map((x) => ({
    cat: oneOf(x && x.cat, CATS, 'other'), title: str(x && x.title, 80), time: hm(x && x.time), prio: oneOf(x && x.prio, PRIOS, 'medium')
  })).filter((x) => x.title);
  if (!tasks.length) return null;
  return { name, icon: str(d.icon, 8) || '🗂️', repeat: oneOf(d.repeat, REPEATS, 'daily'), days: Array.isArray(d.days) ? d.days.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).slice(0, 7) : [], tasks };
}
const clean = (kind, d) => (kind === 'task' ? cleanTask(d) : kind === 'routine' ? cleanRoutine(d) : null);
const toItem = (r) => ({ id: r.item_id, kind: r.kind, u: Number(r.updated_at), del: !!r.deleted, data: r.deleted ? null : JSON.parse(r.data || '{}') });
const list = (uid) => db.query('SELECT item_id, kind, data, updated_at, deleted FROM planner_items WHERE user_id = $1 ORDER BY item_id', [uid]);

router.get('/', wrap(async (req, res) => { res.json({ items: (await list(req.userId)).map(toItem), now: Date.now() }); }));

// POST /api/planner/sync { items: [{ id, kind, u, del, data }] } -> the merged plan
router.post('/sync', wrap(async (req, res) => {
  const body = Array.isArray(req.body && req.body.items) ? req.body.items.slice(0, MAX_BODY_ITEMS) : null;
  if (!body) return res.status(400).json({ error: 'Nothing to sync.' });
  const rows = await list(req.userId), have = new Map(rows.map((r) => [r.item_id, r]));
  let live = rows.filter((r) => !r.deleted).length;
  const now = Date.now();
  for (const it of body) {
    const id = str(it && it.id, 40); const kind = it && it.kind;
    if (!id || !/^[\w-]+$/.test(id) || !['task', 'routine'].includes(kind)) continue;
    const u = Math.min(Math.max(0, Math.floor(Number(it.u) || 0)), now + 5 * 60 * 1000);
    const cur = have.get(id);
    if (cur && Number(cur.updated_at) >= u) continue; // the stored copy is as new or newer
    if (cur && cur.kind !== kind) continue;
    if (it.del === true) {
      if (!cur) await db.query('INSERT INTO planner_items (user_id, item_id, kind, data, updated_at, deleted) VALUES ($1,$2,$3,$4,$5,TRUE) ON CONFLICT DO NOTHING', [req.userId, id, kind, '{}', u]);
      else { await db.query('UPDATE planner_items SET deleted = TRUE, data = $3, updated_at = $4 WHERE user_id = $1 AND item_id = $2', [req.userId, id, '{}', u]); if (!cur.deleted) live--; }
      continue;
    }
    const data = clean(kind, it.data); if (!data) continue;
    if ((!cur || cur.deleted) && live >= MAX_ITEMS) continue;
    const json = JSON.stringify(data);
    if (!cur) await db.query('INSERT INTO planner_items (user_id, item_id, kind, data, updated_at, deleted) VALUES ($1,$2,$3,$4,$5,FALSE) ON CONFLICT DO NOTHING', [req.userId, id, kind, json, u]);
    else await db.query('UPDATE planner_items SET data = $3, updated_at = $4, deleted = FALSE WHERE user_id = $1 AND item_id = $2', [req.userId, id, json, u]);
    if (!cur || cur.deleted) live++;
  }
  await db.query('DELETE FROM planner_items WHERE user_id = $1 AND deleted = TRUE AND updated_at < $2', [req.userId, now - KEEP_DELETED_MS]);
  res.json({ items: (await list(req.userId)).map(toItem), now });
}));

module.exports = router;
