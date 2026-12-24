/* My Activity page: a private, per-account history of which tools were used (titles only, never content).
   Data comes from /api/activity; nothing here is sample data. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast } = IA;
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const loc = () => (IA.prefs.lang === 'ta' ? 'ta-IN' : IA.prefs.lang === 'hi' ? 'hi-IN' : 'en-IN');

  // kind (what the server stores) -> tool name, page, icon, category and the "what you did" text
  const TOOLS = {
    form: { name: 'nav_forms', href: '#/forms', icon: 'i-form', cat: 'ai', did: 'act_form' },
    image: { name: 'nav_image', href: '#/image', icon: 'i-image', cat: 'ai' },
    simplify: { name: 'nav_smart', href: '#/smart', icon: 'i-brain', cat: 'ai', did: 'act_simplify' },
    steps: { name: 'nav_smart', href: '#/smart', icon: 'i-brain', cat: 'ai', did: 'act_steps' },
    reader: { name: 'nav_reader', href: '#/reader', icon: 'i-scan', cat: 'access', did: 'act_reader' },
    checker: { name: 'nav_checker', href: '#/checker', icon: 'i-radar', cat: 'access', did: 'act_checker' },
    passport: { name: 'nav_passport', href: '#/passport', icon: 'i-id', cat: 'access', did: 'act_passport' },
    communicate: { name: 'nav_bridge', href: '#/bridge', icon: 'i-cards', cat: 'comm', did: 'act_bridge' },
    route: { name: 'nav_routes', href: '#/routes', icon: 'i-map', cat: 'nav', did: 'act_route' },
  };
  const CATS = ['ai', 'access', 'comm', 'nav'];
  const catName = (c) => t('act2_c_' + c);
  const info = (a) => TOOLS[a.kind] || { name: 'nav_tools', href: '#/tools', icon: 'i-tools', cat: 'ai' };
  const toolName = (a) => t(info(a).name);
  // The words come from the current language when we know the kind; older rows fall back to the stored title.
  const didText = (a) => { const d = info(a).did; return d ? t(d) : a.title; };

  let rows = [], loaded = false, failed = false, keep = 200;
  const F = { q: '', period: 'all', cat: 'all' };

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const timeOf = (d) => d.toLocaleTimeString(loc(), { timeStyle: 'short' });
  const dateOf = (d) => d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function dayLabel(d) {
    const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return dayKey(d) === dayKey(now) ? t('act2_day_today') : dayKey(d) === dayKey(y) ? t('act2_day_yest') : dateOf(d);
  }
  const inPeriod = (d) => {
    if (F.period === 'all') return true;
    const days = F.period === 'today' ? 0 : Number(F.period) - 1;
    const from = startOfDay(new Date()); from.setDate(from.getDate() - days);
    return d >= from;
  };
  const matchesText = (a) => {
    const q = F.q.trim().toLowerCase(); if (!q) return true;
    return [toolName(a), didText(a), a.title, catName(info(a).cat)].some((s) => String(s).toLowerCase().includes(q));
  };

  async function load() {
    const guest = !IA.user; $('#actGuest').hidden = !guest; $('#actUser').hidden = guest;
    if (guest) { rows = []; loaded = false; return; }
    try { const r = await api('/activity'); rows = r.activity.map((a) => ({ ...a, d: new Date(a.created_at) })).sort((x, y) => y.d - x.d || y.id - x.id); keep = r.keep || keep; loaded = true; failed = false; }
    catch { failed = true; }
    draw();
  }

  function drawSummary() {
    const now = new Date(), today = rows.filter((a) => dayKey(a.d) === dayKey(now));
    $('#actTotal').textContent = String(rows.length);
    $('#actKeep').textContent = t('act2_keep', { n: keep });
    $('#actToday').textContent = String(today.length);
    $('#actTodayD').textContent = now.toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
    const seen = new Set(), recent = [];
    for (const a of rows) { const k = info(a).name + info(a).href; if (!seen.has(k)) { seen.add(k); recent.push(a); } if (recent.length === 4) break; }
    $('#actRecent').innerHTML = recent.map((a) => `<li><a class="act-chip" href="${info(a).href}" aria-label="${esc(t('act2_open_of', { tool: toolName(a) }))}">${ic(info(a).icon)}<span>${esc(toolName(a))}</span></a></li>`).join('');
    $('#actRecentE').textContent = recent.length ? '' : t('act2_recent_e');
  }

  function drawCats(base) {
    const counts = { all: base.length }; CATS.forEach((c) => { counts[c] = base.filter((a) => info(a).cat === c).length; });
    $('#actCats').innerHTML = ['all', ...CATS].map((c) => `<button type="button" class="act-cat" data-cat="${c}" aria-pressed="${F.cat === c}">${c === 'all' ? ic('i-grid') : ic({ ai: 'i-brain', access: 'l-access', comm: 'l-msg', nav: 'i-map' }[c])}<span>${esc(t('act2_c_' + c))}</span><span class="act-n">${counts[c]}</span></button>`).join('');
  }

  function itemHtml(a) {
    const i = info(a), name = toolName(a);
    return `<li class="act-item" data-id="${a.id}" data-cat="${i.cat}"><span class="act-ico" aria-hidden="true">${ic(i.icon)}</span>
      <div class="act-body"><div class="act-top"><h4>${esc(name)}</h4><span class="act-badge c-${i.cat}">${esc(catName(i.cat))}</span></div>
        <p class="act-did">${esc(didText(a))}</p></div>
      <div class="act-side"><time datetime="${esc(a.d.toISOString())}">${esc(timeOf(a.d))}</time><a class="act-open" href="${i.href}">${esc(t('act2_open'))}<span class="sr"> ${esc(name)}</span>${ic('i-chev')}</a></div></li>`;
  }

  function draw() {
    if (!IA.user) return;
    const list = $('#actList'), empty = $('#actEmpty'), st = $('#actStatus');
    if (failed) { list.innerHTML = ''; empty.hidden = true; st.textContent = t('act2_load_err'); return; }
    if (!loaded) return;
    drawSummary();
    const base = rows.filter((a) => inPeriod(a.d) && matchesText(a));
    drawCats(base);
    const shown = base.filter((a) => F.cat === 'all' || info(a).cat === F.cat);
    $$('.act-pill').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.period === F.period)));
    $('#actClear').disabled = !rows.length;
    const filtered = F.q.trim() || F.period !== 'all' || F.cat !== 'all';
    if (!shown.length) {
      list.innerHTML = ''; empty.hidden = false; st.textContent = '';
      $('#actEmptyH').textContent = rows.length ? t('act2_no_h') : t('act2_none_h');
      $('#actEmptyP').textContent = rows.length ? t('act2_no_p') : t('act2_none_p');
      $('#actReset').hidden = !rows.length || !filtered; $('#actGo').hidden = !!rows.length;
      return;
    }
    empty.hidden = true; st.textContent = t('act2_count', { n: shown.length });
    const groups = []; // rows are already newest first
    for (const a of shown) { const k = dayKey(a.d), g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(a); else groups.push({ k, d: a.d, items: [a] }); }
    list.innerHTML = groups.map((g) => `<section class="act-day"><h3 class="act-dayh">${esc(dayLabel(g.d))}<span>${g.items.length}</span></h3><ol class="act-items">${g.items.map(itemHtml).join('')}</ol></section>`).join('');
  }

  /* ---- controls ---- */
  let timer = null;
  $('#actQ').addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(() => { F.q = e.target.value; draw(); }, 120); });
  document.addEventListener('click', (e) => {
    const p = e.target.closest('.act-pill'); if (p && $('#actUser').contains(p)) { F.period = p.dataset.period; draw(); return; }
    const c = e.target.closest('.act-cat'); if (c && $('#actUser').contains(c)) { F.cat = c.dataset.cat; draw(); const again = $(`.act-cat[data-cat="${F.cat}"]`); if (again) again.focus(); }
  });
  $('#actReset').onclick = () => { F.q = ''; F.period = 'all'; F.cat = 'all'; $('#actQ').value = ''; draw(); $('#actQ').focus(); };
  $('#actLogin').onclick = () => IA.openAuth();
  $('#actClear').onclick = async () => {
    if (!rows.length) return;
    if (!(await IA.confirmDlg(t('act2_clear_q', { n: rows.length })))) return;
    try { await api('/activity', { method: 'DELETE' }); rows = []; toast(t('act_cleared')); draw(); $('#actQ').focus(); }
    catch (err) { toast(err.message); }
  };

  document.addEventListener('ia:view', (e) => { if (e.detail === 'activity') load(); });
  document.addEventListener('ia:auth', () => { if (IA.view === 'activity') load(); });
  document.addEventListener('ia:lang', () => { if (IA.view === 'activity') draw(); });
  if (location.hash === '#/activity') load();
})();
