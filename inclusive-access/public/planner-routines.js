/* Daily Planner: ready-made routines (arch cards), the preview where you edit and choose tasks, and the custom routine builder.
   Custom routines are saved with the plan (ia_life.routines) and follow the account. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA || !IA.pl) return;
  const { $, $$, esc, t, toast } = IA, P = IA.pl;
  const { CATS, MAXT } = P, norm = P.norm;
  const catIc = (c) => (CATS.find((x) => x[0] === c) || CATS[10])[1];

  /* [category, task, time, priority, icon] */
  const R = {
    morning: { ic: '🌅', repeat: 'daily', tasks: [['morning', 'Wake up', '07:00', 'medium'], ['personal', 'Brush teeth', '07:10', 'medium'], ['personal', 'Wash face', '07:15', 'low'], ['personal', 'Get dressed', '07:30', 'low'], ['morning', 'Eat breakfast', '08:00', 'medium']] },
    study: { ic: '📚', repeat: 'weekdays', tasks: [['study', 'Study session 1', '16:00', 'high'], ['rest', 'Short break', '17:00', 'low'], ['study', 'Study session 2', '17:15', 'medium'], ['study', 'Revise today\'s notes', '18:30', 'medium'], ['study', 'Pack bag for tomorrow', '19:30', 'low']] },
    college: { ic: '🎒', repeat: 'weekdays', tasks: [['morning', 'Wake up', '06:30', 'medium'], ['personal', 'Get ready', '07:00', 'medium'], ['household', 'Pack bag and ID card', '07:30', 'high'], ['travel', 'Travel to college', '08:00', 'medium'], ['study', 'Attend classes', '09:00', 'high'], ['personal', 'Eat lunch', '13:00', 'medium'], ['travel', 'Travel home', '16:30', 'low'], ['study', 'Do homework', '18:00', 'medium']] },
    coding: { ic: '💻', repeat: 'weekdays', tasks: [['study', 'Plan today\'s coding goal', '18:00', 'medium', '🎯'], ['study', 'Code for 90 minutes', '18:15', 'high', '💻'], ['rest', 'Short break', '19:45', 'low', '☕'], ['study', 'Fix bugs and test', '20:00', 'medium', '🐞'], ['study', 'Commit and push to GitHub', '20:45', 'medium', '🗂️'], ['study', 'Write what I learned', '21:00', 'low', '📝']] },
    dsa: { ic: '🧩', repeat: 'daily', tasks: [['study', 'Revise one DSA topic', '06:30', 'medium', '📖'], ['study', 'Solve 2 practice problems', '17:00', 'high', '🧩'], ['study', 'Revise yesterday\'s problems', '20:00', 'medium', '🔁'], ['study', 'Note the patterns I learned', '21:00', 'low', '🧠']] },
    placement: { ic: '🎯', repeat: 'weekdays', tasks: [['work', 'Update resume', '09:00', 'medium', '📄'], ['study', 'Aptitude practice', '10:00', 'high', '🧮'], ['study', 'Revise core subjects', '14:00', 'medium', '📚'], ['communication', 'Mock interview practice', '16:00', 'high', '🗣️'], ['work', 'Apply to 3 jobs', '17:00', 'high', '💼'], ['communication', 'Message one contact', '18:00', 'low', '🤝']] },
    exam: { ic: '📝', repeat: 'daily', tasks: [['study', 'Study the hardest topic', '08:00', 'high', '📚'], ['study', 'Solve previous question papers', '11:00', 'high', '✍️'], ['rest', 'Lunch and short rest', '13:00', 'low', '🍱'], ['study', 'Revise short notes', '16:00', 'medium', '🔁'], ['health', 'Walk and drink water', '18:30', 'low', '💧'], ['rest', 'Sleep early', '22:00', 'high', '😴']] },
    hackathon: { ic: '🚀', repeat: 'daily', tasks: [['communication', 'Team check-in', '09:00', 'medium', '🗒️'], ['work', 'Build the main feature', '10:00', 'high', '💡'], ['work', 'Test and fix bugs', '15:00', 'medium', '🧪'], ['work', 'Improve the design', '17:00', 'low', '🎨'], ['communication', 'Practise the demo pitch', '20:00', 'high', '🎤'], ['work', 'Submit the project', '22:00', 'high', '📦']] },
    project: { ic: '🛠️', repeat: 'weekdays', tasks: [['work', 'Choose today\'s project task', '10:00', 'medium', '🎯'], ['work', 'Work on the project', '10:30', 'high', '🛠️'], ['work', 'Update the documentation', '15:00', 'low', '📓'], ['work', 'Review progress', '17:30', 'medium', '✅']] },
    english: { ic: '🗣️', repeat: 'daily', tasks: [['study', 'Read for 20 minutes', '07:30', 'medium', '📖'], ['study', 'Speak aloud for 10 minutes', '18:00', 'medium', '🗣️'], ['study', 'Learn 5 new words', '19:00', 'medium', '🔤'], ['study', 'Listen to English audio', '20:00', 'low', '🎧'], ['study', 'Write 5 sentences', '21:00', 'low', '✍️']] },
    fitness: { ic: '💪', repeat: 'daily', tasks: [['health', 'Stretch', '06:30', 'medium', '🧘'], ['health', 'Walk or run for 30 minutes', '06:45', 'high', '🏃'], ['health', 'Drink water', '12:00', 'low', '💧'], ['health', 'Strength exercises', '18:00', 'medium', '💪'], ['rest', 'Rest and recover', '21:30', 'low', '🛌']] },
    selfcare: { ic: '🧘', repeat: 'daily', tasks: [['personal', 'Take a shower', '07:00', 'medium', '🚿'], ['personal', 'Skin and hair care', '07:20', 'low', '🧴'], ['rest', 'Breathe quietly for 5 minutes', '12:30', 'low', '🧘'], ['rest', 'Do something I enjoy', '17:30', 'medium', '🎵'], ['rest', 'Screens off', '21:00', 'low', '📵'], ['rest', 'Write 3 good things', '21:30', 'low', '📓']] },
    family: { ic: '👨‍👩‍👧', repeat: 'weekends', tasks: [['household', 'Help with housework', '10:00', 'low', '🧹'], ['personal', 'Eat a meal together', '13:00', 'medium', '🍽️'], ['shopping', 'Plan the week\'s shopping', '16:00', 'low', '🛒'], ['communication', 'Call a relative', '17:00', 'medium', '📞'], ['rest', 'Play or talk together', '19:00', 'medium', '🎲']] },
    work: { ic: '💼', repeat: 'weekdays', tasks: [['morning', 'Get ready for work', '07:30', 'medium'], ['travel', 'Travel to work', '08:30', 'medium'], ['work', 'Check messages and plan the day', '09:30', 'medium'], ['work', 'Most important task', '10:00', 'high'], ['personal', 'Lunch break', '13:00', 'medium'], ['communication', 'Reply to messages and calls', '15:00', 'low'], ['work', 'Finish work and write tomorrow\'s plan', '17:00', 'medium']] },
    night: { ic: '🌙', repeat: 'daily', tasks: [['household', 'Tidy up and lock doors', '20:30', 'medium'], ['personal', 'Brush teeth', '21:00', 'medium'], ['household', 'Lay out clothes for tomorrow', '21:15', 'low'], ['rest', 'Quiet time, no screens', '21:45', 'low'], ['rest', 'Go to bed', '22:15', 'medium']] },
    weekend: { ic: '🎉', repeat: 'weekends', tasks: [['household', 'Clean my room', '09:00', 'medium', '🧹'], ['household', 'Wash clothes', '10:00', 'medium', '🧺'], ['shopping', 'Buy groceries', '11:30', 'medium', '🛒'], ['personal', 'Cook a good meal', '13:00', 'low', '🍳'], ['work', 'Plan next week', '17:00', 'high', '📅'], ['rest', 'Fun time', '18:30', 'low', '🎉']] },
    health: { ic: '💊', repeat: 'daily', tasks: [['health', 'Morning medicine', '08:00', 'high'], ['health', 'Drink water', '10:00', 'medium'], ['health', 'Gentle walk or stretching', '17:00', 'medium'], ['health', 'Evening medicine', '20:00', 'high'], ['health', 'Check supplies of medicine', '', 'low']] }
  };
  const ORDER = ['morning', 'study', 'college', 'coding', 'dsa', 'placement', 'exam', 'hackathon', 'project', 'english', 'fitness', 'selfcare', 'family', 'work', 'night', 'weekend', 'health'];
  IA.pl.ROUTINES = R;
  const ICONS = ['🎯', '📚', '💻', '🏃', '🧘', '🍳', '🎨', '🎵', '🧹', '💼', '🌱', '⭐'];
  const REPEATS = [['daily', 'pl_daily'], ['weekdays', 'pl_weekdays'], ['weekends', 'pl_weekends'], ['weekly', 'pl_weekly'], ['once', 'pl_once']];

  /* one shape for the preview: { key, name, ic, repeat, custom, id, tasks: [{cat,title,time,prio,icon}] } */
  const builtin = (k) => ({ key: k, name: t('pl_r_' + k), ic: R[k].ic, repeat: R[k].repeat, custom: false, tasks: R[k].tasks.map(([cat, title, time, prio, icon]) => ({ cat, title, time, prio, icon: icon || catIc(cat) })) });
  const customs = () => (P.ld().routines || []).map((r) => ({ key: 'c:' + r.id, id: r.id, name: r.name, ic: r.icon || '🗂️', repeat: r.repeat || 'daily', custom: true, tasks: (r.tasks || []).map((x) => ({ cat: x.cat, title: x.title, time: x.time || '', prio: x.prio || 'medium', icon: catIc(x.cat) })) }));
  const find = (key) => (key && key.startsWith('c:') ? customs().find((r) => r.key === key) : R[key] ? builtin(key) : null);
  let cur = null;

  /* ---------- arch cards ---------- */
  function render() {
    const all = [...ORDER.map(builtin), ...customs()];
    $('#plTplGrid').innerHTML = `<button type="button" class="pl-arch pl-arch-new" data-build="new"><span class="pl-arch-pic" aria-hidden="true">＋</span><span class="pl-arch-n">${esc(t('pl_b_new'))}</span><span class="pl-arch-c">${esc(t('pl_b_new_d'))}</span></button>` +
      all.map((r) => `<button type="button" class="pl-arch pl-tpl${cur && cur.key === r.key ? ' is-on' : ''}${r.custom ? ' is-custom' : ''}" data-tpl="${esc(r.key)}" aria-pressed="${!!cur && cur.key === r.key}"><span class="pl-arch-pic pl-tpl-ic" aria-hidden="true">${esc(r.ic)}</span><span class="pl-arch-n pl-tpl-n">${esc(r.name)}</span><span class="pl-arch-c pl-tpl-d">${esc(t('pl_r_tasks', { n: r.tasks.length }))}</span></button>`).join('');
    if (cur) { const f = find(cur.key); if (!f) closePrev(false); }
  }
  IA.pl.routinesRender = () => { render(); if (cur) openPrev(cur.key, true); };

  /* ---------- preview: rename, choose, time, repeat ---------- */
  function openPrev(key, quiet) {
    const r = find(key); if (!r) return; cur = r; render();
    const have = new Set(P.ld().tasks.map((k) => norm(k.title)));
    $('#plTplName').textContent = r.name;
    $('#plTplRepeat').value = r.repeat;
    $('#plTplList').innerHTML = r.tasks.map((x, i) => { const dup = have.has(norm(x.title));
      return `<li class="pl-prow${dup ? ' is-dup' : ''}" data-i="${i}"><label class="pl-pchk"><input type="checkbox" data-tpl-i="${i}" ${dup ? 'disabled' : 'checked'} aria-label="${esc(t('pl_pick', { t: x.title }))}" /><span class="pl-pic" aria-hidden="true">${esc(x.icon)}</span></label>
        <div class="pl-pf"><label class="sr" for="plTn${i}">${esc(t('pl_task_name'))}</label><input id="plTn${i}" class="pl-pname" data-tpl-name="${i}" maxlength="80" value="${esc(x.title)}" autocomplete="off" />
        <label class="sr" for="plTt${i}">${esc(t('pl_time'))}</label><input id="plTt${i}" class="pl-ptime" type="time" data-tpl-time="${i}" value="${esc(x.time)}" /></div>
        <span class="pl-dup" ${dup ? '' : 'hidden'}>${esc(t('pl_dup'))}</span></li>`; }).join('');
    $('#plTplEdit').hidden = !r.custom; $('#plTplDelete').hidden = !r.custom;
    $('#plTplPrev').hidden = false; count(); if (!quiet) $('#plTplName').focus();
  }
  function closePrev(back = true) { const k = cur && cur.key; cur = null; $('#plTplPrev').hidden = true; render(); if (back) { const b = document.querySelector(`[data-tpl="${k}"]`); if (b) b.focus(); } }
  function count() {
    const n = $$('#plTplList input[type=checkbox]:checked:not(:disabled)').length, b = $('#plTplAdd');
    b.textContent = n ? t('pl_tpl_add_n', { n }) : t('pl_tpl_none'); b.disabled = !n;
    const open = $$('#plTplList input[type=checkbox]:not(:disabled)'); $('#plTplAll').disabled = !open.length || open.every((c) => c.checked); $('#plTplNone').disabled = !open.some((c) => c.checked);
  }
  $('#plTplGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-tpl]'); if (b) return openPrev(b.dataset.tpl); if (e.target.closest('[data-build]')) openBuilder(null); });
  $('#plTplList').addEventListener('change', (e) => { if (e.target.matches('input[type=checkbox]')) count(); });
  $('#plTplList').addEventListener('input', (e) => {
    const n = e.target.closest('[data-tpl-name]'); if (!n) return; const li = n.closest('li'), cb = li.querySelector('input[type=checkbox]');
    const have = new Set(P.ld().tasks.map((k) => norm(k.title))), dup = have.has(norm(n.value)) && n.value.trim() !== '';
    li.classList.toggle('is-dup', dup); li.querySelector('.pl-dup').hidden = !dup; cb.disabled = dup; if (dup) cb.checked = false; count();
  });
  $('#plTplAll').onclick = () => { $$('#plTplList input[type=checkbox]:not(:disabled)').forEach((c) => { c.checked = true; }); count(); P.say(t('pl_all_sel')); };
  $('#plTplNone').onclick = () => { $$('#plTplList input[type=checkbox]:not(:disabled)').forEach((c) => { c.checked = false; }); count(); P.say(t('pl_none_sel')); };
  $('#plTplCancel').onclick = () => closePrev();
  $('#plTplAdd').onclick = () => {
    if (!cur) return; const rep = $('#plTplRepeat').value, rows = $$('#plTplList li'); let added = 0, full = false, bad = 0; const key = cur.key;
    P.update((s) => {
      const have = new Set(s.tasks.map((k) => norm(k.title)));
      rows.forEach((li) => {
        const cb = li.querySelector('input[type=checkbox]'); if (cb.disabled || !cb.checked) return;
        const i = Number(li.dataset.i), x = cur.tasks[i], title = li.querySelector('[data-tpl-name]').value.trim().replace(/\s+/g, ' ').slice(0, 80), time = li.querySelector('[data-tpl-time]').value;
        if (!title || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) { bad++; return; }
        if (have.has(norm(title))) return; if (s.tasks.length >= MAXT) { full = true; return; }
        have.add(norm(title)); added++;
        s.tasks.push({ id: P.uid(), done: {}, skip: [], order: 0, date: P.day(), title, cat: x.cat, icon: x.icon, time, repeat: rep, days: [], prio: x.prio, notes: '', tpl: key.slice(0, 40) });
      });
    });
    cur = null; $('#plTplPrev').hidden = true; render(); P.refresh();
    const m = full ? t('em_max') : bad && !added ? t('pl_e_title') : t('pl_tpl_added', { n: added }); toast(m); P.say(m); const h = $('#plTodayT'); h.tabIndex = -1; h.focus();
  };
  $('#plTplDelete').onclick = async () => {
    if (!cur || !cur.custom) return; const r = cur; if (!(await IA.confirmDlg(t('pl_b_del_q', { t: r.name })))) return;
    P.update((s) => { s.routines = (s.routines || []).filter((x) => x.id !== r.id); }); closePrev(false); toast(t('pl_b_deleted')); P.say(t('pl_b_deleted')); const b = $('[data-build="new"]'); if (b) b.focus();
  };
  $('#plTplEdit').onclick = () => { if (cur && cur.custom) openBuilder(cur.id); };

  /* ---------- custom routine builder ---------- */
  let bId = null, bOpener = null;
  const catOpts = () => CATS.map(([id]) => `<option value="${id}">${esc(t('pl_c_' + id))}</option>`).join('');
  function rowHtml(x = {}) {
    const n = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    return `<li class="pl-brow"><div class="pl-bf"><label class="sr" for="bt${n}">${esc(t('pl_task_name'))}</label><input id="bt${n}" class="pl-bt" maxlength="80" value="${esc(x.title || '')}" placeholder="${esc(t('pl_b_task_ph'))}" autocomplete="off" />
      <label class="sr" for="bm${n}">${esc(t('pl_time'))}</label><input id="bm${n}" class="pl-bm" type="time" value="${esc(x.time || '')}" /></div>
      <div class="pl-bf2"><label class="sr" for="bc${n}">${esc(t('pl_cat'))}</label><select id="bc${n}" class="pl-bc">${catOpts().replace(`value="${x.cat || 'other'}"`, `value="${x.cat || 'other'}" selected`)}</select>
      <label class="sr" for="bp${n}">${esc(t('pl_prio'))}</label><select id="bp${n}" class="pl-bp">${['low', 'medium', 'high'].map((p) => `<option value="${p}"${(x.prio || 'medium') === p ? ' selected' : ''}>${esc(t('pl_p_' + p))}</option>`).join('')}</select>
      <button type="button" class="pl-ib danger" data-brem aria-label="${esc(t('pl_b_rem'))}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-trash"/></svg></button></div></li>`;
  }
  function openBuilder(id) {
    bId = id; bOpener = document.activeElement; const r = id ? customs().find((x) => x.id === id) : null; $('#plBErr').textContent = '';
    $('#plBT').textContent = t(r ? 'pl_b_edit' : 'pl_b_new'); $('#plBName').value = r ? r.name : '';
    $('#plBIcons').innerHTML = ICONS.map((ic) => `<label class="pl-bi"><input type="radio" name="plBIcon" value="${ic}" ${(r ? r.ic : ICONS[0]) === ic ? 'checked' : ''} /><span class="pl-bi-b" aria-hidden="true">${ic}</span><span class="sr">${ic}</span></label>`).join('');
    $('#plBRepeat').innerHTML = REPEATS.map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join(''); $('#plBRepeat').value = r ? r.repeat : 'daily';
    $('#plBRows').innerHTML = (r ? r.tasks : [{}]).map(rowHtml).join(''); P.openDlg($('#plBuildDlg')); $('#plBName').focus(); bCount();
  }
  const bCount = () => { const n = $$('#plBRows li').length; $('#plBAdd').disabled = n >= 20; $$('#plBRows [data-brem]').forEach((b) => { b.disabled = n <= 1; }); };
  const closeBuilder = () => { P.closeDlg($('#plBuildDlg')); if (bOpener && document.contains(bOpener)) bOpener.focus(); };
  $('#plBAdd').onclick = () => { $('#plBRows').insertAdjacentHTML('beforeend', rowHtml()); bCount(); const i = $$('#plBRows .pl-bt'); i[i.length - 1].focus(); };
  $('#plBRows').addEventListener('click', (e) => { const b = e.target.closest('[data-brem]'); if (!b || $$('#plBRows li').length <= 1) return; const li = b.closest('li'), nx = li.nextElementSibling || li.previousElementSibling; li.remove(); bCount(); const f = nx && nx.querySelector('.pl-bt'); if (f) f.focus(); });
  $('#plBClose').onclick = closeBuilder; $('#plBCancel').onclick = closeBuilder;
  $('#plBuildDlg').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeBuilder(); });
  $('#plBForm').addEventListener('submit', (e) => {
    e.preventDefault(); const name = $('#plBName').value.trim().replace(/\s+/g, ' ').slice(0, 40), err = $('#plBErr'); err.textContent = '';
    const tasks = $$('#plBRows li').map((li) => ({ title: li.querySelector('.pl-bt').value.trim().replace(/\s+/g, ' ').slice(0, 80), time: li.querySelector('.pl-bm').value, cat: li.querySelector('.pl-bc').value, prio: li.querySelector('.pl-bp').value })).filter((x) => x.title);
    if (!name) { err.textContent = t('pl_b_e_name'); $('#plBName').focus(); return; }
    if (!tasks.length) { err.textContent = t('pl_b_e_tasks'); const f = $('#plBRows .pl-bt'); if (f) f.focus(); return; }
    if (tasks.some((x) => x.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))) { err.textContent = t('pl_e_time'); return; }
    if (new Set(tasks.map((x) => norm(x.title))).size !== tasks.length) { err.textContent = t('pl_b_e_dup'); return; }
    if (customs().some((r) => r.id !== bId && norm(r.name) === norm(name)) || ORDER.some((k) => norm(t('pl_r_' + k)) === norm(name))) { err.textContent = t('pl_b_e_name_dup'); $('#plBName').focus(); return; }
    if (!bId && (P.ld().routines || []).length >= 30) { err.textContent = t('em_max'); return; }
    const icon = (document.querySelector('input[name="plBIcon"]:checked') || {}).value || '🗂️', repeat = $('#plBRepeat').value, id = bId || ('r' + P.uid());
    P.update((s) => { s.routines = s.routines || []; const rec = { id, name, icon, repeat, tasks }; const i = s.routines.findIndex((x) => x.id === id); if (i >= 0) s.routines[i] = { ...s.routines[i], ...rec }; else s.routines.push(rec); });
    P.closeDlg($('#plBuildDlg')); render(); openPrev('c:' + id, true); toast(t('pl_b_saved')); P.say(t('pl_b_saved')); $('#plTplName').focus();
  });
  const strip = $('#plTplGrid'), sl = $('#plStripL'), sr = $('#plStripR');
  const arrows = () => { sl.classList.toggle('show', strip.scrollLeft > 4); sr.classList.toggle('show', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4); };
  strip.addEventListener('scroll', arrows, { passive: true }); window.addEventListener('resize', arrows);
  sl.onclick = () => strip.scrollBy({ left: -strip.clientWidth * 0.8, behavior: 'smooth' }); sr.onclick = () => strip.scrollBy({ left: strip.clientWidth * 0.8, behavior: 'smooth' });
  new MutationObserver(() => setTimeout(arrows, 50)).observe(strip, { childList: true });
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'planner' && $('#plBuildDlg').open) P.closeDlg($('#plBuildDlg')); });
  if (IA.view === 'planner') IA.pl.routinesRender();
})();
