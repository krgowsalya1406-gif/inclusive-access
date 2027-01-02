/* Daily Planner: overview, task form, sections by time of day, routines, reminders.
   Tasks live on this device only (localStorage key ia_life, the same store as before, so older tasks still show).
   Reminders run only while the page is open: nothing here works in the background. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, toast, store } = IA;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const LOC = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };
  const loc = () => LOC[IA.prefs.lang] || 'en-IN';
  const ld = () => ({ tasks: [], routines: [], tomb: {}, ...store.get('ia_life', {}) });
  /* every change is stamped (u = time of change) and every delete leaves a marker, so the account copy can be merged without duplicates */
  const KEYS = { task: 'tasks', routine: 'routines' };
  const META = ['u', 'su'];
  const snap = (s) => { const m = {}; Object.keys(KEYS).forEach((kind) => (s[KEYS[kind]] || []).forEach((k) => { m[k.id] = [kind, JSON.stringify(k, (key, v) => (META.includes(key) ? undefined : v))]; })); return m; };
  const listeners = [];
  const update = (fn) => {
    const s = ld(), a = snap(s); fn(s); const b = snap(s), now = Date.now(); s.tomb = s.tomb || {};
    Object.keys(KEYS).forEach((kind) => (s[KEYS[kind]] || []).forEach((k) => { if (!a[k.id] || a[k.id][1] !== b[k.id][1]) { k.u = Math.max(now, (k.u || 0) + 1); delete s.tomb[k.id]; } }));
    Object.keys(a).forEach((id) => { if (!b[id]) s.tomb[id] = { kind: a[id][0], u: now }; });
    store.set('ia_life', s); listeners.forEach((f) => f(s)); return s;
  };

  const CATS = [['morning', '🌅'], ['personal', '🪥'], ['health', '💊'], ['study', '📚'], ['work', '💼'], ['travel', '🚌'], ['household', '🧹'], ['shopping', '🛒'], ['communication', '📞'], ['rest', '😴'], ['other', '⭐']];
  const OLD = { '🌅': 'morning', '🍚': 'morning', '🪥': 'personal', '🚿': 'personal', '👕': 'personal', '💊': 'health', '📚': 'study', '🚌': 'travel', '🧹': 'household', '🛒': 'shopping', '📞': 'communication', '😴': 'rest' };
  const catOf = (k) => k.cat || OLD[k.icon] || 'other';
  const iconOf = (k) => k.icon || (CATS.find((c) => c[0] === catOf(k)) || CATS[10])[1];
  const PRIO = [['low', '▽'], ['medium', '◆'], ['high', '▲']];
  const DAYS = [[1, 'mon'], [2, 'tue'], [3, 'wed'], [4, 'thu'], [5, 'fri'], [6, 'sat'], [0, 'sun']];

  /* does this task belong on this date? (daily, weekdays, weekends, chosen days, or a single date) */
  const appliesOn = (k, d = new Date()) => {
    const w = d.getDay();
    if ((k.skip || []).includes(day(d))) return false;
    switch (k.repeat) {
      case 'daily': return true;
      case 'weekdays': return w >= 1 && w <= 5;
      case 'weekends': return w === 0 || w === 6;
      case 'custom': return (k.days || []).includes(w);
      case 'weekly': return !!k.date && k.date <= day(d) && new Date(k.date + 'T12:00:00').getDay() === w;
      default: return k.date === day(d);
    }
  };
  const todays = () => ld().tasks.filter((k) => appliesOn(k));
  const mins = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const SECTIONS = [['morning', 300, 719], ['afternoon', 720, 1019], ['evening', 1020, 1259], ['night', 1260, 1739], ['anytime']];
  const sectionOf = (k) => {
    if (!k.time) return 'anytime'; let m = mins(k.time); if (m < 300) m += 1440;
    return (SECTIONS.find((s) => s[1] !== undefined && m >= s[1] && m <= s[2]) || SECTIONS[4])[0];
  };

  /* ---------- ready-made routines: [category, task, time, priority] ---------- */
  const ROUTINES = {
    morning: { repeat: 'daily', tasks: [['morning', 'Wake up', '07:00', 'medium'], ['personal', 'Brush teeth', '07:10', 'medium'], ['personal', 'Wash face', '07:15', 'low'], ['personal', 'Get dressed', '07:30', 'low'], ['morning', 'Eat breakfast', '08:00', 'medium']] },
    study: { repeat: 'weekdays', tasks: [['study', 'Study session 1', '16:00', 'high'], ['rest', 'Short break', '17:00', 'low'], ['study', 'Study session 2', '17:15', 'medium'], ['study', 'Revise today\'s notes', '18:30', 'medium'], ['study', 'Pack bag for tomorrow', '19:30', 'low']] },
    college: { repeat: 'weekdays', tasks: [['morning', 'Wake up', '06:30', 'medium'], ['personal', 'Get ready', '07:00', 'medium'], ['household', 'Pack bag and ID card', '07:30', 'high'], ['travel', 'Travel to college', '08:00', 'medium'], ['study', 'Attend classes', '09:00', 'high'], ['personal', 'Eat lunch', '13:00', 'medium'], ['travel', 'Travel home', '16:30', 'low'], ['study', 'Do homework', '18:00', 'medium']] },
    work: { repeat: 'weekdays', tasks: [['morning', 'Get ready for work', '07:30', 'medium'], ['travel', 'Travel to work', '08:30', 'medium'], ['work', 'Check messages and plan the day', '09:30', 'medium'], ['work', 'Most important task', '10:00', 'high'], ['personal', 'Lunch break', '13:00', 'medium'], ['communication', 'Reply to messages and calls', '15:00', 'low'], ['work', 'Finish work and write tomorrow\'s plan', '17:00', 'medium']] },
    health: { repeat: 'daily', tasks: [['health', 'Morning medicine', '08:00', 'high'], ['health', 'Drink water', '10:00', 'medium'], ['health', 'Gentle walk or stretching', '17:00', 'medium'], ['health', 'Evening medicine', '20:00', 'high'], ['health', 'Check supplies of medicine', '', 'low']] },
    night: { repeat: 'daily', tasks: [['household', 'Tidy up and lock doors', '20:30', 'medium'], ['personal', 'Brush teeth', '21:00', 'medium'], ['household', 'Lay out clothes for tomorrow', '21:15', 'low'], ['rest', 'Quiet time, no screens', '21:45', 'low'], ['rest', 'Go to bed', '22:15', 'medium']] }
  };

  /* ---------- reminder settings (this device) ---------- */
  const CFG0 = { on: true, lead: 0, vibrate: false, notify: false };
  const cfg = () => ({ ...CFG0, ...store.get('ia_plan_rem', {}) });
  const setCfg = (p) => store.set('ia_plan_rem', { ...cfg(), ...p });

  /* ---------- state ---------- */
  let editId = null, tplKey = null, lastDay = day();
  const say = (m) => { $('#plLive').textContent = ''; setTimeout(() => { $('#plLive').textContent = m; }, 30); };

  /* ---------- overview ---------- */
  function renderOverview(list) {
    const today = day(), done = list.filter((k) => (k.done || {})[today]).length, n = list.length, pct = n ? Math.round(done / n * 100) : 0, h = new Date().getHours();
    $('#plDate').textContent = new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#plGreet').textContent = t(h < 12 ? 'pl_g_morning' : h < 17 ? 'pl_g_afternoon' : 'pl_g_evening');
    $('#plCount').innerHTML = `<span class="pl-big">${done}</span> <span class="pl-of">${esc(t('pl_of', { n }))}</span>`;
    $('#plBarP').value = pct; $('#plBarP').setAttribute('aria-valuetext', `${pct}%`);
    $('#plProg').textContent = !n ? t('pl_none_today') : done === n ? t('pl_all_done') : t('pl_done_n', { d: done, n }) + ` (${pct}%)`;
    $('#plMotive').textContent = t(!n ? 'pl_m_none' : done === n ? 'pl_m_all' : done === 0 ? 'pl_m_zero' : pct < 50 ? 'pl_m_low' : 'pl_m_high');
  }

  /* ---------- the list ---------- */
  function taskHtml(k, today) {
    const d = !!(k.done || {})[today], p = k.prio || 'medium', pi = (PRIO.find((x) => x[0] === p) || PRIO[1])[1];
    const rep = { daily: 'pl_daily', weekdays: 'pl_weekdays', weekends: 'pl_weekends', custom: 'pl_custom', once: 'pl_once' }[k.repeat] || 'pl_once';
    return `<li class="pl-task prio-${p}${d ? ' is-done' : ''}" data-id="${esc(k.id)}">
      <label class="pl-tick"><input type="checkbox" data-tick="${esc(k.id)}" ${d ? 'checked' : ''} /><span class="pl-box" aria-hidden="true"></span>
        <span class="pl-ic" aria-hidden="true">${esc(iconOf(k))}</span>
        <span class="pl-tt"><span class="pl-name">${esc(k.title)}</span>
          <span class="pl-meta"><span class="pl-rep">${esc(t(rep))}</span>${d ? `<span class="pl-donetag">✓ ${esc(t('pl_tick'))}</span>` : ''}</span>
          ${k.notes ? `<span class="pl-note">${esc(k.notes)}</span>` : ''}</span>
        <span class="pl-tb">${k.time ? `<span class="pl-time">${esc(k.time)}</span>` : '<span class="pl-time pl-notime" aria-hidden="true"></span>'}
        <span class="pl-badge p-${p}"><span aria-hidden="true">${pi}</span> <span class="pl-bt">${esc(t('pl_p_' + p))}</span></span></span></label>
      <div class="pl-acts"><button type="button" class="pl-ib" data-edit="${esc(k.id)}" title="${esc(t('pl_edit'))}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-edit"/></svg><span class="sr">${esc(t('pl_edit'))} ${esc(k.title)}</span></button>
        <button type="button" class="pl-ib danger" data-deltask="${esc(k.id)}" title="${esc(t('pl_del'))}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-trash"/></svg><span class="sr">${esc(t('pl_del'))} ${esc(k.title)}</span></button></div></li>`;
  }
  function renderList() {
    const list = todays(), today = day();
    const by = {}; list.forEach((k) => { (by[sectionOf(k)] = by[sectionOf(k)] || []).push(k); });
    const pr = { high: 0, medium: 1, low: 2 };
    let html = SECTIONS.map(([id]) => {
      const items = (by[id] || []).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || pr[a.prio || 'medium'] - pr[b.prio || 'medium']);
      if (!items.length) return '';
      const dn = items.filter((k) => (k.done || {})[today]).length;
      return `<section class="pl-sec" aria-labelledby="plS-${id}"><h3 id="plS-${id}" class="pl-sec-h"><span class="pl-sec-ic" aria-hidden="true">${{ morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙', anytime: '🕒' }[id]}</span> ${esc(t('pl_s_' + id))} <span class="pl-sec-n">${dn}/${items.length}</span></h3><ul class="pl-tasks">${items.map((k) => taskHtml(k, today)).join('')}</ul></section>`;
    }).join('');
    if (!html) html = `<div class="pl-empty"><p class="pl-empty-ic" aria-hidden="true">🗓️</p><h3>${esc(t('pl_empty_h'))}</h3><p>${esc(t('pl_empty_p'))}</p><div class="btn-row"><button type="button" class="btn solid" data-empty-add>${esc(t('pl_add_btn'))}</button></div></div>`;
    $('#plList').innerHTML = html; renderOverview(list);
  }

  /* ---------- the form ---------- */
  function buildForm() {
    if ($('#plCats').children.length) return;
    $('#plCats').innerHTML = CATS.map(([id, ic], i) => `<label class="pl-cat"><input type="radio" name="plCat" value="${id}" ${i === 10 ? 'checked' : ''} /><span class="pl-cat-b"><span class="pl-cat-ic" aria-hidden="true">${ic}</span><span class="pl-cat-t" data-cat="${id}"></span><span class="pl-cat-ck" aria-hidden="true">✓</span></span></label>`).join('');
    $('#plPrio').innerHTML = PRIO.map(([id, sy], i) => `<label class="pl-pr"><input type="radio" name="plPr" value="${id}" ${id === 'medium' ? 'checked' : ''} /><span class="pl-pr-b p-${id}"><span aria-hidden="true">${sy}</span> <span data-prio="${id}"></span></span></label>`).join('');
    $('#plDays').innerHTML = DAYS.map(([n, k]) => `<label class="pl-day"><input type="checkbox" name="plDay" value="${n}" /><span class="pl-day-b" data-day="${k}"></span></label>`).join('');
    labels();
  }
  function labels() {
    $$('#plCats [data-cat]').forEach((e) => { e.textContent = t('pl_c_' + e.dataset.cat); });
    $$('#plPrio [data-prio]').forEach((e) => { e.textContent = t('pl_p_' + e.dataset.prio); });
    $$('#plDays [data-day]').forEach((e) => { e.textContent = t('pl_d_' + e.dataset.day); });
  }
  const val = (n) => { const e = document.querySelector(`input[name="${n}"]:checked`); return e ? e.value : ''; };
  function clearErr() { ['#plTitleErr', '#plDaysErr'].forEach((s) => { $(s).textContent = ''; }); $('#plTitle').removeAttribute('aria-invalid'); }
  function resetForm() {
    editId = null; $('#plForm').reset(); $('#plDaysFs').hidden = true; clearErr();
    $('#plFormT').textContent = t('pl_add'); $('#plSave').textContent = t('pl_save'); $('#plCancelEdit').hidden = true; $('#plFormCard').classList.remove('is-edit');
  }
  let opener = null;
  function openForm() { opener = document.activeElement; const d = $('#plFormCard'); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } $('#plTitle').focus(); }
  function closeForm(back = true) { const d = $('#plFormCard'); if (d.open) { if (d.close) d.close(); else d.removeAttribute('open'); } if (back && opener && document.contains(opener)) opener.focus(); opener = null; }
  $('#plFormCard').addEventListener('cancel', () => { resetForm(); });
  $('#plFormCard').addEventListener('click', (e) => { if (e.target === e.currentTarget) { resetForm(); closeForm(); } });
  $('#plFormClose').onclick = () => { resetForm(); closeForm(); };
  function focusForm() { openForm(); }
  $('#plRepeat').addEventListener('change', () => { $('#plDaysFs').hidden = $('#plRepeat').value !== 'custom'; });
  $('#plAddBtn').onclick = () => { resetForm(); focusForm(); };
  $('#plCancelEdit').onclick = () => { resetForm(); closeForm(); };
  $('#plList').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-deltask]');
    if (e.target.closest('[data-empty-add]')) { resetForm(); focusForm(); return; }
    if (ed) {
      const k = ld().tasks.find((x) => x.id === ed.dataset.edit); if (!k) return;
      resetForm(); editId = k.id; $('#plTitle').value = k.title; $('#plTime').value = k.time || ''; $('#plRepeat').value = k.repeat === 'daily' || k.repeat === 'once' || ['weekdays', 'weekends', 'custom'].includes(k.repeat) ? k.repeat : 'once';
      $('#plDaysFs').hidden = k.repeat !== 'custom'; $$('input[name="plDay"]').forEach((c) => { c.checked = (k.days || []).includes(Number(c.value)); });
      const c = document.querySelector(`input[name="plCat"][value="${catOf(k)}"]`); if (c) c.checked = true;
      const p = document.querySelector(`input[name="plPr"][value="${k.prio || 'medium'}"]`); if (p) p.checked = true;
      $('#plNotes').value = k.notes || ''; $('#plFormT').textContent = t('pl_edit_h'); $('#plSave').textContent = t('pl_save_changes'); $('#plCancelEdit').hidden = false; $('#plFormCard').classList.add('is-edit'); focusForm();
    }
    if (dl) {
      const k = ld().tasks.find((x) => x.id === dl.dataset.deltask); if (!k) return;
      if (!(await IA.confirmDlg(t('pl_del_q', { t: k.title })))) { dl.focus(); return; }
      update((s) => { s.tasks = s.tasks.filter((x) => x.id !== k.id); }); if (editId === k.id) resetForm();
      renderList(); toast(t('pl_deleted')); say(t('pl_deleted')); const h = $('#plTodayT'); h.tabIndex = -1; h.focus();
    }
  });
  $('#plList').addEventListener('change', (e) => {
    const tk = e.target.closest('[data-tick]'); if (!tk) return; const id = tk.dataset.tick, on = tk.checked; let title = '';
    update((s) => { const k = s.tasks.find((x) => x.id === id); if (k) { title = k.title; k.done = k.done || {}; k.done[day()] = on; } });
    renderList(); const n = document.querySelector(`[data-tick="${id}"]`); if (n) n.focus();
    say(t(on ? 'pl_marked_done' : 'pl_marked_open', { t: title }) + ' ' + $('#plProg').textContent);
  });
  $('#plForm').addEventListener('submit', (e) => {
    e.preventDefault(); clearErr();
    const title = $('#plTitle').value.trim().replace(/\s+/g, ' '), repeat = $('#plRepeat').value, days = $$('input[name="plDay"]:checked').map((c) => Number(c.value)), time = $('#plTime').value;
    if (!title) { $('#plTitleErr').textContent = t('pl_e_title'); $('#plTitle').setAttribute('aria-invalid', 'true'); $('#plTitle').focus(); return; }
    if (repeat === 'custom' && !days.length) { $('#plDaysErr').textContent = t('pl_e_days'); const f = $('#plDays input'); if (f) f.focus(); return; }
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { toast(t('pl_e_time')); $('#plTime').focus(); return; }
    const s0 = ld();
    if (s0.tasks.some((k) => k.id !== editId && k.title.toLowerCase() === title.toLowerCase() && (k.time || '') === time && k.repeat === repeat)) { $('#plTitleErr').textContent = t('pl_e_dup'); $('#plTitle').setAttribute('aria-invalid', 'true'); $('#plTitle').focus(); return; }
    if (!editId && s0.tasks.length >= 80) { $('#plTitleErr').textContent = t('em_max'); $('#plTitle').focus(); return; }
    const cat = val('plCat') || 'other', rec = { title: title.slice(0, 80), cat, icon: (CATS.find((c) => c[0] === cat) || CATS[10])[1], time, repeat, days: repeat === 'custom' ? days.sort() : [], prio: val('plPr') || 'medium', notes: $('#plNotes').value.trim().slice(0, 200) };
    const was = editId;
    update((s) => {
      if (was) { const k = s.tasks.find((x) => x.id === was); if (k) { if (rec.repeat === 'once' && k.repeat !== 'once') k.date = day(); Object.assign(k, rec); } }
      else s.tasks.push({ id: uid(), done: {}, date: day(), ...rec });
    });
    resetForm(); renderList(); closeForm(false); toast(t(was ? 'pl_saved' : 'pl_added')); say(t(was ? 'pl_saved' : 'pl_added'));
    const n = was && document.querySelector(`[data-edit="${was}"]`); if (n) n.focus(); else $('#plAddBtn').focus();
  });

  /* ---------- routines ---------- */
  const norm = (s) => s.trim().toLowerCase();
  function renderTplGrid() {
    $('#plTplGrid').innerHTML = Object.keys(ROUTINES).map((k) => `<button type="button" class="pl-tpl${tplKey === k ? ' is-on' : ''}" data-tpl="${k}" aria-pressed="${tplKey === k}"><span class="pl-tpl-ic" aria-hidden="true">${{ morning: '🌅', study: '📚', college: '🎒', work: '💼', health: '💊', night: '🌙' }[k]}</span><span class="pl-tpl-n">${esc(t('pl_r_' + k))}</span><span class="pl-tpl-d">${esc(t('pl_r_' + k + '_d', { n: ROUTINES[k].tasks.length }))}</span></button>`).join('');
  }
  function openTpl(key, quiet) {
    tplKey = key; renderTplGrid(); const r = ROUTINES[key], have = new Set(ld().tasks.map((k) => norm(k.title)));
    $('#plTplName').textContent = t('pl_r_' + key);
    $('#plTplList').innerHTML = r.tasks.map(([cat, title, time, prio], i) => { const dup = have.has(norm(title)), ic = (CATS.find((c) => c[0] === cat) || CATS[10])[1];
      return `<li><label class="check"><input type="checkbox" data-tpl-i="${i}" ${dup ? 'disabled' : 'checked'} /> <span aria-hidden="true">${ic}</span> <span>${esc(title)}${time ? ` <span class="meta">${esc(time)}</span>` : ''}</span>${dup ? ` <span class="pl-dup">${esc(t('pl_dup'))}</span>` : ''}</label></li>`; }).join('');
    $('#plTplPrev').hidden = false; tplCount(); if (!quiet) $('#plTplName').focus();
  }
  function tplCount() {
    const n = $$('#plTplList input:checked:not(:disabled)').length, b = $('#plTplAdd');
    b.textContent = n ? t('pl_tpl_add_n', { n }) : t('pl_tpl_none'); b.disabled = !n;
  }
  $('#plTplGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-tpl]'); if (b) openTpl(b.dataset.tpl); });
  $('#plTplList').addEventListener('change', tplCount);
  $('#plTplCancel').onclick = () => { const k = tplKey; tplKey = null; $('#plTplPrev').hidden = true; renderTplGrid(); const b = document.querySelector(`[data-tpl="${k}"]`); if (b) b.focus(); };
  $('#plTplAdd').onclick = () => {
    const r = ROUTINES[tplKey], pick = $$('#plTplList input:checked:not(:disabled)').map((c) => Number(c.dataset.tplI)); let added = 0, full = false;
    update((s) => {
      const have = new Set(s.tasks.map((k) => norm(k.title)));
      pick.forEach((i) => { const [cat, title, time, prio] = r.tasks[i];
        if (have.has(norm(title))) return; if (s.tasks.length >= 80) { full = true; return; }
        have.add(norm(title)); added++; s.tasks.push({ id: uid(), done: {}, date: day(), title, cat, icon: (CATS.find((c) => c[0] === cat) || CATS[10])[1], time, repeat: r.repeat, days: [], prio, notes: '' }); });
    });
    tplKey = null; $('#plTplPrev').hidden = true; renderTplGrid(); renderList();
    const m = full ? t('em_max') : t('pl_tpl_added', { n: added }); toast(m); say(m); const h = $('#plTodayT'); h.tabIndex = -1; h.focus();
  };

  /* ---------- reminders ---------- */
  function renderRem() {
    const c = cfg(); $('#plRemOn').checked = c.on; $('#plRemLead').value = String(c.lead); $('#plRemVib').checked = c.vibrate; $('#plRemNote').checked = c.notify;
    const can = typeof navigator.vibrate === 'function'; $('#plRemVib').disabled = !can;
    $('#plRemNote').disabled = !('Notification' in window);
    let p;
    if (!('Notification' in window)) p = t('pl_notif_na');
    else if (Notification.permission === 'granted') p = t('pl_perm_granted');
    else if (Notification.permission === 'denied') p = t('pl_perm_denied');
    else p = t('pl_perm_ask');
    $('#plPerm').textContent = (can ? '' : t('pl_vib_na') + ' ') + p;
  }
  ['#plRemOn', '#plRemVib'].forEach((s) => $(s).addEventListener('change', () => { setCfg({ on: $('#plRemOn').checked, vibrate: $('#plRemVib').checked }); toast(t('pl_rem_saved')); }));
  $('#plRemLead').addEventListener('change', () => { setCfg({ lead: Number($('#plRemLead').value) }); toast(t('pl_rem_saved')); });
  $('#plRemNote').addEventListener('change', async () => {
    if ($('#plRemNote').checked && 'Notification' in window && Notification.permission === 'default') await askPerm();
    setCfg({ notify: $('#plRemNote').checked && 'Notification' in window && Notification.permission === 'granted' }); renderRem(); toast(t('pl_rem_saved'));
  });
  async function askPerm() { try { return await Notification.requestPermission(); } catch { return 'denied'; } }
  $('#plNotify').onclick = async () => {
    setCfg({ on: true });
    if (!('Notification' in window)) { renderRem(); toast(t('pl_notif_na')); return; }
    const r = Notification.permission === 'default' ? await askPerm() : Notification.permission;
    setCfg({ notify: r === 'granted' }); renderRem(); toast(t(r === 'granted' ? 'pl_notif_on' : 'pl_notif_off'));
  };
  function remind(msg) {
    const c = cfg(); IA.alertUser(msg, { vib: c.vibrate });
    if (c.notify && 'Notification' in window && Notification.permission === 'granted') { try { new Notification(msg); } catch { /* ignore */ } }
  }
  $('#plRemTest').onclick = () => remind(t('pl_reminder', { t: t('pl_test_task') }));
  const fired = new Set();
  function checkReminders() {
    const c = cfg(); if (!c.on) return;
    const now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), today = day();
    todays().forEach((k) => {
      if (!k.time || (k.done || {})[today]) return;
      const at = Math.max(0, mins(k.time) - c.lead), key = `${today}${k.id}${c.lead}`;
      if (at !== nm || fired.has(key)) return;
      fired.add(key); remind(c.lead ? t('pl_reminder_in', { t: k.title, n: c.lead }) : t('pl_reminder', { t: k.title }));
    });
  }
  IA.checkReminders = checkReminders;
  IA.pl = { ld, update, day, appliesOn, uid, norm: (x) => String(x).trim().toLowerCase(), onChange: (f) => listeners.push(f), rerender: () => { if (IA.view === 'planner') renderAll(); }, KEYS };
  setInterval(() => { checkReminders(); if (day() !== lastDay) { lastDay = day(); if (IA.view === 'planner') renderAll(); } }, 15000);

  /* ---------- wiring ---------- */
  function renderAll() {
    // older tasks that were saved only for one day, long ago, are tidied away
    const old = day(new Date(Date.now() - 60 * 864e5)); const s = ld();
    if (s.tasks.some((k) => k.repeat === 'once' && k.date && k.date < old)) update((x) => { x.tasks = x.tasks.filter((k) => !(k.repeat === 'once' && k.date && k.date < old)); });
    buildForm(); labels(); renderList(); renderTplGrid(); renderRem();
    if (!editId) { $('#plFormT').textContent = t('pl_add'); $('#plSave').textContent = t('pl_save'); } else { $('#plFormT').textContent = t('pl_edit_h'); $('#plSave').textContent = t('pl_save_changes'); }
    if (tplKey) openTpl(tplKey, true);
  }
  document.addEventListener('ia:view', (e) => { if (e.detail === 'planner') { lastDay = day(); renderAll(); } else if ($('#plFormCard').open) { resetForm(); closeForm(false); } });
  document.addEventListener('ia:lang', () => { if (IA.view === 'planner') renderAll(); });
  if (IA.view === 'planner') renderAll();
})();
