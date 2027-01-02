/* Daily Planner: keeps each person's plan in their account (when logged in) and on this device (always).
   Merge rule: every item has an id and a change time u; the newest change wins; a deleted item leaves a marker,
   so nothing comes back or gets doubled. Different accounts never see each other's plan on a shared device. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA || !IA.pl) return;
  const { store, t } = IA, P = IA.pl;
  let timer = null, busy = false, again = false, status = 'local', at = 0;
  const norm = P.norm;

  const setStatus = (st) => { status = st; if (st === 'saved') at = Date.now(); paint(); };
  function paint() {
    const el = document.getElementById('plSync'); if (!el) return;
    const tm = at ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    el.textContent = status === 'saved' ? t('pl_sync_saved', { time: tm }) : status === 'saving' ? t('pl_sync_saving') : status === 'error' ? t('pl_sync_error') : t('pl_sync_local');
    el.dataset.state = status;
  }

  /* first login on a device: keep the owner; another person's plan must never leak into this account */
  function ownerCheck() {
    const me = IA.user && IA.user.id, owner = store.get('ia_plan_owner', null);
    if (!me) return false;
    if (owner && owner !== me) { store.set('ia_life', { ...store.get('ia_life', {}), tasks: [], routines: [], tomb: {} }); P.rerender(); }
    store.set('ia_plan_owner', me); return true;
  }
  function onLogout() {
    if (store.get('ia_plan_owner', null)) { store.set('ia_life', { ...store.get('ia_life', {}), tasks: [], routines: [], tomb: {} }); store.set('ia_plan_owner', null); P.rerender(); }
    setStatus('local');
  }

  const strip = (k) => { const { u, su, ...d } = k; return d; };
  function outgoing() {
    const s = P.ld(), items = [], now = Date.now(); let stamped = false;
    Object.entries(P.KEYS).forEach(([kind, key]) => (s[key] || []).forEach((k) => {
      if (!k.u) { k.u = now; stamped = true; }
      if (k.u !== k.su) items.push({ id: k.id, kind, u: k.u, data: strip(k) });
    }));
    Object.entries(s.tomb || {}).forEach(([id, m]) => { if (m.u !== m.su) items.push({ id, kind: m.kind, u: m.u, del: true }); });
    return { items, s, stamped };
  }
  function merge(server) {
    const s = P.ld(); s.tomb = s.tomb || {}; let changed = false;
    const byId = {}; Object.entries(P.KEYS).forEach(([kind, key]) => (s[key] || []).forEach((k) => { byId[k.id] = { kind, key, k }; }));
    server.forEach((it) => {
      const loc = byId[it.id], key = P.KEYS[it.kind]; if (!key) return;
      if (it.del) {
        if (loc && loc.k.u <= it.u) { s[loc.key] = s[loc.key].filter((x) => x.id !== it.id); changed = true; }
        if (!s.tomb[it.id] || s.tomb[it.id].u < it.u) { s.tomb[it.id] = { kind: it.kind, u: it.u, su: it.u }; }
        else if (s.tomb[it.id].u === it.u) s.tomb[it.id].su = it.u;
        return;
      }
      const tb = s.tomb[it.id];
      if (tb && tb.u >= it.u) return; // deleted here later than the server copy; the delete is pushed next
      if (!loc) { s[key] = s[key] || []; s[key].push({ ...it.data, id: it.id, u: it.u, su: it.u }); delete s.tomb[it.id]; changed = true; }
      else if (it.u > loc.k.u) { Object.keys(loc.k).forEach((f) => delete loc.k[f]); Object.assign(loc.k, it.data, { id: it.id, u: it.u, su: it.u }); changed = true; }
      else if (it.u === loc.k.u) loc.k.su = it.u;
    });
    // the same task created on two devices: keep the newest copy and delete the others
    const seen = new Map(); const now = Date.now();
    const sig = (k) => [norm(k.title), k.time || '', k.repeat, k.repeat === 'once' || k.repeat === 'weekly' ? k.date || '' : '', (k.days || []).join('')].join('|');
    (s.tasks || []).slice().sort((a, b) => (b.u || 0) - (a.u || 0) || (a.id < b.id ? -1 : 1)).forEach((k) => {
      const g = sig(k), keep = seen.get(g);
      if (!keep) { seen.set(g, k); return; }
      Object.keys(k.done || {}).forEach((d) => { keep.done = keep.done || {}; if (k.done[d]) { if (!keep.done[d]) { keep.done[d] = true; keep.u = now; } } });
      s.tasks = s.tasks.filter((x) => x.id !== k.id); s.tomb[k.id] = { kind: 'task', u: now }; changed = true;
    });
    const seenR = new Set();
    (s.routines || []).slice().sort((a, b) => (b.u || 0) - (a.u || 0)).forEach((r) => { const g = norm(r.name); if (seenR.has(g)) { s.routines = s.routines.filter((x) => x.id !== r.id); s.tomb[r.id] = { kind: 'routine', u: now }; changed = true; } else seenR.add(g); });
    store.set('ia_life', s); return changed;
  }

  async function sync() {
    if (!IA.token || !IA.user) return;
    if (busy) { again = true; return; }
    if (!ownerCheck()) return;
    busy = true; setStatus('saving');
    try {
      const { items, s } = outgoing(); store.set('ia_life', s);
      const sentU = {}; items.forEach((i) => { sentU[i.id] = i.u; });
      const res = await IA.api('/planner/sync', { method: 'POST', body: { items } });
      // mark what was sent as saved (only if it was not changed again meanwhile)
      const s2 = P.ld(); Object.keys(P.KEYS).forEach((kind) => (s2[P.KEYS[kind]] || []).forEach((k) => { if (sentU[k.id] === k.u) k.su = k.u; }));
      Object.entries(s2.tomb || {}).forEach(([id, m]) => { if (sentU[id] === m.u) m.su = m.u; });
      store.set('ia_life', s2);
      const changed = merge(res.items || []);
      if (changed) P.rerender();
      setStatus('saved');
    } catch (e) { setStatus(e && e.status === 401 ? 'local' : 'error'); }
    busy = false;
    if (again) { again = false; schedule(300); }
  }
  function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  IA.plSync = { sync, now: () => sync(), get status() { return status; } };

  P.onChange(() => { if (IA.token) { setStatus('saving'); schedule(); } });
  document.addEventListener('ia:auth', () => { if (IA.token && IA.user) schedule(200); else onLogout(); });
  document.addEventListener('ia:view', (e) => { paint(); if (e.detail === 'planner' && IA.token) schedule(200); });
  document.addEventListener('ia:lang', paint);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && IA.token && IA.view === 'planner') schedule(500); });
  window.addEventListener('online', () => { if (IA.token) schedule(500); });
  if (IA.token && IA.user) schedule(500); else paint();
})();
