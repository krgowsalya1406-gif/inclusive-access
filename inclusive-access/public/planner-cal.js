/* Daily Planner: day, week and month views, progress chart and streaks. Reads the same plan as the list above. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA || !IA.pl) return;
  const { $, $$, esc, t } = IA, P = IA.pl;
  let view = 'day', anchor = P.day();
  const D = (s) => new Date(s + 'T12:00:00');
  const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return P.day(d); };
  const addM = (s, n) => { const d = D(s); d.setDate(1); d.setMonth(d.getMonth() + n); return P.day(d); };
  const fmt = (s, o) => D(s).toLocaleDateString(P.loc(), o);
  const mondayOf = (s) => add(s, -((D(s).getDay() + 6) % 7));
  const appl = (k, s) => P.appliesOn(k, D(s)) && (!k.date || k.date <= s);
  const timeKey = (k) => k.time || '99:99';
  const tasksOn = (s) => P.ld().tasks.filter((k) => appl(k, s)).sort((a, b) => timeKey(a).localeCompare(timeKey(b)) || (a.order || 0) - (b.order || 0));
  const stat = (s) => { const l = tasksOn(s); return { total: l.length, done: l.filter((k) => k.done && k.done[s]).length }; };
  const okT = (n) => t(n === 1 ? 'pl_st_day1' : 'pl_st_days', { n });

  function tabs() {
    $$('#plCalTabs [data-v]').forEach((b) => { const on = b.dataset.v === view; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; b.textContent = t('pl_v_' + b.dataset.v); });
    $('#plCalNav').hidden = view === 'stats';
  }
  function navLabel() {
    if (view === 'day') return fmt(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (view === 'week') { const a = mondayOf(anchor), b = add(a, 6); return fmt(a, { day: 'numeric', month: 'short' }) + ' – ' + fmt(b, { day: 'numeric', month: 'short', year: 'numeric' }); }
    return fmt(anchor, { month: 'long', year: 'numeric' });
  }
  const row = (k, s) => { const d = !!(k.done && k.done[s]);
    return `<li class="pl-crow${d ? ' is-done' : ''}" data-cid="${esc(k.id)}"><label class="pl-tick"><input type="checkbox" data-ct="${esc(k.id)}" data-cd="${s}" ${d ? 'checked' : ''} /><span class="pl-box" aria-hidden="true"></span><span class="sr">${esc(k.title)}</span></label>
      <span class="pl-ic" aria-hidden="true">${esc(k.icon || '⭐')}</span><span class="pl-ctitle">${esc(k.title)}</span><span class="pl-ctime">${esc(k.time || '')}</span>
      <button type="button" class="pl-ib" data-cmore="${esc(k.id)}" data-cd="${s}" aria-haspopup="dialog" title="${esc(t('pl_more'))}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-more"/></svg><span class="sr">${esc(t('pl_more_for', { t: k.title }))}</span></button></li>`; };

  function dayV() {
    const l = tasksOn(anchor), st = stat(anchor);
    if (!l.length) return `<div class="pl-cempty"><p class="pl-cempty-i" aria-hidden="true">🌤️</p><h3>${esc(t('pl_cal_empty_h'))}</h3><p class="meta">${esc(t('pl_cal_empty'))}</p></div>`;
    return `<p class="meta pl-cday-s">${esc(t('pl_cal_ofdone', { d: st.done, n: st.total }))}</p><ul class="pl-clist">${l.map((k) => row(k, anchor)).join('')}</ul>`;
  }
  function weekV() {
    const a = mondayOf(anchor), today = P.day();
    return `<ul class="pl-cweek">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const s = add(a, i), l = tasksOn(s), st = stat(s), more = l.length - 4;
      return `<li class="pl-wd${s === today ? ' is-today' : ''}${s === anchor ? ' is-sel' : ''}"><button type="button" class="pl-wd-h" data-go="${s}" aria-label="${esc(t('pl_cal_open', { d: fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }) }))}"><span>${esc(fmt(s, { weekday: 'short' }))}</span><b>${D(s).getDate()}</b></button>
        <p class="pl-wd-c">${st.total ? esc(t('pl_cal_ofdone', { d: st.done, n: st.total })) : esc(t('pl_cal_none'))}</p>
        <ul class="pl-wd-l">${l.slice(0, 4).map((k) => `<li class="${k.done && k.done[s] ? 'is-done' : ''}"><span aria-hidden="true">${k.done && k.done[s] ? '✓' : '•'}</span> ${esc(k.title)}</li>`).join('')}${more > 0 ? `<li class="meta">${esc(t('pl_cal_more', { n: more }))}</li>` : ''}</ul></li>`; }).join('')}</ul>`;
  }
  function monthV() {
    const first = anchor.slice(0, 8) + '01', start = mondayOf(first), today = P.day(), m = anchor.slice(0, 7);
    const head = [0, 1, 2, 3, 4, 5, 6].map((i) => `<span class="pl-mh" aria-hidden="true">${esc(fmt(add(start, i), { weekday: 'short' }))}</span>`).join('');
    const cells = []; for (let i = 0; i < 42; i++) { const s = add(start, i); if (i >= 35 && s.slice(0, 7) !== m) break; cells.push(s); }
    return `<div class="pl-cmonth" role="group" aria-label="${esc(navLabel())}">${head}${cells.map((s) => { const st = stat(s), out = s.slice(0, 7) !== m, pct = st.total ? Math.round(st.done / st.total * 100) : 0;
      return `<button type="button" class="pl-md${out ? ' is-out' : ''}${s === today ? ' is-today' : ''}${s === anchor ? ' is-sel' : ''}${st.total && st.done === st.total ? ' is-all' : ''}" data-go="${s}" aria-label="${esc(fmt(s, { day: 'numeric', month: 'long' }) + (s === today ? ', ' + t('pl_cal_is_today') : '') + ': ' + (st.total ? t('pl_cal_ofdone', { d: st.done, n: st.total }) : t('pl_cal_none')))}"><span class="pl-md-n">${D(s).getDate()}</span>${st.total ? `<span class="pl-md-b" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="pl-md-t" aria-hidden="true">${st.done}/${st.total}</span>` : ''}</button>`; }).join('')}</div>`;
  }
  function streaks() {
    const today = P.day(); let cur = 0, best = 0, run = 0, broke = false;
    for (let i = 364; i >= 0; i--) { const s = add(today, -i), st = stat(s); if (!st.total || (i === 0 && st.done < st.total)) continue; if (st.done === st.total) { run++; best = Math.max(best, run); } else run = 0; }
    for (let i = 0; i < 365 && !broke; i++) { const s = add(today, -i), st = stat(s); if (!st.total || (i === 0 && st.done < st.total)) continue; if (st.done === st.total) cur++; else broke = true; }
    return { cur, best };
  }
  function statsV() {
    const today = P.day(), days = []; for (let i = 6; i >= 0; i--) { const s = add(today, -i); days.push({ s, ...stat(s) }); }
    let d30 = 0, n30 = 0; const cat = {};
    for (let i = 29; i >= 0; i--) { const s = add(today, -i); tasksOn(s).forEach((k) => { const c = k.cat || 'other', dn = !!(k.done && k.done[s]); n30++; if (dn) d30++; cat[c] = cat[c] || { d: 0, n: 0 }; cat[c].n++; if (dn) cat[c].d++; }); }
    if (!n30) return `<div class="pl-cempty"><p class="pl-cempty-i" aria-hidden="true">📈</p><h3>${esc(t('pl_v_stats'))}</h3><p class="meta">${esc(t('pl_st_none'))}</p></div>`;
    const { cur, best } = streaks(), pct = Math.round(d30 / n30 * 100), pc = (d) => (d.total ? Math.round(d.done / d.total * 100) : 0);
    const sum = days.map((d) => `${fmt(d.s, { weekday: 'short' })} ${d.done}/${d.total}`).join(', ');
    const cats = Object.entries(cat).sort((a, b) => b[1].n - a[1].n);
    return `<div class="pl-stats-g"><div class="pl-stat"><span class="pl-stat-i" aria-hidden="true">🔥</span><b>${esc(okT(cur))}</b><span>${esc(t('pl_st_streak'))}</span></div>
      <div class="pl-stat"><span class="pl-stat-i" aria-hidden="true">🏆</span><b>${esc(okT(best))}</b><span>${esc(t('pl_st_best'))}</span></div>
      <div class="pl-stat"><span class="pl-stat-i" aria-hidden="true">🎯</span><b>${esc(t('pl_st_pct', { n: pct }))}</b><span>${esc(t('pl_st_rate'))}: ${esc(t('pl_st_done30', { d: d30, n: n30 }))}</span></div></div>
      <p class="meta">${esc(t('pl_st_streak_h'))}</p>
      <h3 class="pl-ch">${esc(t('pl_st_week'))}</h3>
      <div class="pl-bars" role="img" aria-label="${esc(t('pl_st_chart', { s: sum }))}">${days.map((d) => `<div class="pl-bar${d.s === today ? ' is-today' : ''}"><span class="pl-bar-v" aria-hidden="true">${d.total ? pc(d) + '%' : '–'}</span><span class="pl-bar-t" aria-hidden="true"><i style="height:${pc(d)}%"></i></span><span class="pl-bar-l" aria-hidden="true">${esc(fmt(d.s, { weekday: 'short' }))}</span></div>`).join('')}</div>
      <h3 class="pl-ch">${esc(t('pl_st_cat'))}</h3>
      <ul class="pl-hbars">${cats.map(([c, v]) => `<li><span class="pl-hb-n">${esc(t('pl_c_' + c))}</span><span class="pl-hb-t" aria-hidden="true"><i style="width:${Math.round(v.d / v.n * 100)}%"></i></span><span class="pl-hb-v">${esc(t('pl_cal_ofdone', { d: v.d, n: v.n }))}</span></li>`).join('')}</ul>`;
  }
  function render(keepFocus) {
    if (!$('#plCalBody')) return; const f = document.activeElement, fid = f && f.closest('#plCal') ? f.dataset.go || f.dataset.ct || f.dataset.cmore || f.dataset.v : null;
    tabs(); $('#plCalLbl').textContent = view === 'stats' ? '' : navLabel(); $('#plCalToday').textContent = t('pl_cal_today');
    $('#plCalPrev').setAttribute('aria-label', t('pl_cal_prev')); $('#plCalNext').setAttribute('aria-label', t('pl_cal_next'));
    $('#plCalBody').innerHTML = { day: dayV, week: weekV, month: monthV, stats: statsV }[view](); $('#plCalBody').setAttribute('aria-labelledby', 'plCalTab-' + view); $('#plCalBody').dataset.view = view;
    if (keepFocus && fid) { const e = $(`#plCal [data-go="${fid}"], #plCal [data-ct="${fid}"], #plCal [data-cmore="${fid}"]`) || $(`#plCalTabs [data-v="${fid}"]`); if (e) e.focus(); }
  }
  const step = (n) => { anchor = view === 'day' ? add(anchor, n) : view === 'week' ? add(anchor, 7 * n) : addM(anchor, n); render(); IA.pl.say && P.say($('#plCalLbl').textContent); };
  $('#plCalPrev').onclick = () => step(-1); $('#plCalNext').onclick = () => step(1);
  $('#plCalToday').onclick = () => { anchor = P.day(); render(); P.say($('#plCalLbl').textContent); };
  $('#plCalTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; render(); });
  $('#plCalTabs').addEventListener('keydown', (e) => {
    const b = $$('#plCalTabs [data-v]'), i = b.indexOf(document.activeElement); if (i < 0 || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return; e.preventDefault();
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? b.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + b.length) % b.length; view = b[j].dataset.v; render(); b[j].focus();
  });
  $('#plCalBody').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { anchor = g.dataset.go; view = 'day'; render(); const h = $('#plCalTab-day'); if (h) h.focus(); P.say($('#plCalLbl').textContent); return; }
    const m = e.target.closest('[data-cmore]'); if (m) P.openMore(m.dataset.cmore, m, m.dataset.cd);
  });
  $('#plCalBody').addEventListener('change', (e) => {
    const c = e.target.closest('[data-ct]'); if (!c) return; const id = c.dataset.ct, s = c.dataset.cd, on = c.checked; let title = '';
    P.update((x) => { const k = x.tasks.find((y) => y.id === id); if (k) { title = k.title; k.done = k.done || {}; k.done[s] = on; } });
    P.refresh(); render(true); P.say(t(on ? 'pl_marked_done' : 'pl_marked_open', { t: title }));
  });
  P.onChange(() => { if (IA.view === 'planner') render(true); });
  P.calRender = () => { render(); };
  document.addEventListener('ia:view', (e) => { if (e.detail === 'planner') { anchor = P.day(); render(); } });
  document.addEventListener('ia:lang', () => { if (IA.view === 'planner') render(); });
  if (IA.view === 'planner') render();
})();
