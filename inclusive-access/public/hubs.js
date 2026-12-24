/* Notifications (bell + page), Education Hub, Employment Hub and the admin job manager.
   Uses the window.IA bridge from app.js. Personal data (progress, tracker, resume) lives in the account's database rows. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast } = IA;
  const when = (iso) => new Date(iso).toLocaleString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN');

  /* ================= notifications ================= */
  let ntPage = 1, unread = 0, timer = null, ntCat = 'all', counts = null;
  const CAT_ICON = { messages: 'l-msg', announcements: 'l-siren', reminders: 'i-clock', account: 'l-shield' };
  const CATS = ['messages', 'announcements', 'reminders', 'account'];
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const toMin = (hm) => { const m = /^(\d\d):(\d\d)$/.exec(hm || ''); return m ? +m[1] * 60 + +m[2] : 0; };
  // Quiet hours (this device's clock): the bell badge is hidden; notifications still arrive on this page
  function inQuiet() {
    const q = IA.prefs.ntQuiet; if (!q || !q.on) return false;
    const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), f = toMin(q.from), to = toMin(q.to);
    return f === to ? false : f < to ? now >= f && now < to : now >= f || now < to;
  }
  function paintBell() {
    const b = $('#bellBtn'); if (!b) return;
    b.hidden = !IA.user;
    const c = $('#bellCount'), show = unread && !inQuiet();
    c.hidden = !show; c.textContent = unread > 99 ? '99+' : String(unread);
    $('#bellLabel').textContent = show ? t('nt_bell_n', { n: unread }) : t('nav_notifications');
  }
  function paintCounts() {
    if (!counts) return;
    $('#ntNTotal').textContent = counts.total; $('#ntNUnread').textContent = counts.unread; $('#ntNRead').textContent = counts.read;
    $$('.nt-tab').forEach((b) => { const k = b.dataset.cat, c = k === 'all' ? { total: counts.total, unread: counts.unread } : counts.cats[k]; b.querySelector('.nt-n').textContent = c.total; b.querySelector('.nt-u').textContent = c.unread ? ' ' + t('nt2_tab_u', { u: c.unread }) : ''; });
  }
  async function refreshCount() {
    if (!IA.user) { unread = 0; counts = null; paintBell(); return; }
    try { const r = await api('/notifications?unread=1&page=1'); unread = r.unread; counts = r.counts; paintBell(); paintCounts(); } catch (e) { /* offline: keep the old number */ }
  }
  function startPolling() {
    clearInterval(timer);
    if (IA.user) timer = setInterval(() => { if (!document.hidden) { refreshCount(); paintBell(); } }, 60000);
  }

  function itemHtml(n) {
    const link = n.link && /^#\/[a-z-]+$/.test(n.link) ? n.link : null, cat = n.cat || 'announcements';
    return `<li class="nt-item ${n.is_read ? '' : 'unread'}" data-id="${n.id}" data-cat="${cat}">
      <span class="nt-ico" aria-hidden="true">${ic(CAT_ICON[cat] || 'i-bell')}</span>
      <div class="nt-body"><div class="nt-top"><h3>${esc(n.title)}</h3><span class="nt-state ${n.is_read ? 'is-read' : 'is-new'}">${n.is_read ? '' : '<span class="nt-dot" aria-hidden="true"></span>'}${esc(t(n.is_read ? 'nt2_s_read' : 'nt2_s_unread'))}</span></div>
        ${n.body ? `<p>${esc(n.body)}</p>` : ''}
        <div class="nt-foot"><span class="nt-cat">${esc(t('nt2_c_' + cat))}</span><time datetime="${esc(n.created_at)}">${esc(when(n.created_at))}</time></div></div>
      <div class="nt-acts">${link ? `<a class="btn ghost sm" href="${link}" data-open>${esc(t('nt_open'))}</a>` : ''}${n.is_read ? '' : `<button type="button" class="btn ghost sm" data-read>${ic('l-check')}<span>${esc(t('nt_mark_read'))}</span><span class="sr"> ${esc(n.title)}</span></button>`}<button type="button" class="btn ghost sm" data-del>${ic('l-trash')}<span>${esc(t('nt_delete'))}</span><span class="sr"> ${esc(n.title)}</span></button></div></li>`;
  }
  function emptyState() {
    const unreadOnly = $('#ntUnread').checked;
    const hasAny = counts && counts.total > 0;
    $('#ntEmptyH').textContent = t(unreadOnly && hasAny ? 'nt2_e_unread_h' : ntCat === 'all' ? 'nt2_e_all_h' : 'nt2_e_cat_h', { c: t('nt2_c_' + ntCat).toLowerCase() });
    $('#ntEmptyP').textContent = t(unreadOnly && hasAny ? 'nt2_e_unread_p' : ntCat === 'all' ? 'nt2_e_all_p' : 'nt2_e_cat_p');
    $('#ntEmpty').hidden = false;
  }
  async function loadNotes(more) {
    $('#ntGuest').hidden = !!IA.user; $('#ntUser').hidden = !IA.user;
    if (!IA.user) return;
    ntPage = more ? ntPage + 1 : 1;
    const st = $('#ntStatus'); st.textContent = t('sc_loading');
    try {
      const r = await api(`/notifications?page=${ntPage}${$('#ntUnread').checked ? '&unread=1' : ''}${ntCat !== 'all' ? '&cat=' + ntCat : ''}`);
      const html = r.items.map(itemHtml).join('');
      if (more) $('#ntList').insertAdjacentHTML('beforeend', html); else $('#ntList').innerHTML = html;
      const any = $('#ntList').children.length > 0;
      st.textContent = any ? '' : t('nt_empty');
      $('#ntEmpty').hidden = true; if (!any) emptyState();
      $('#ntMore').hidden = !r.hasMore; unread = r.unread; counts = r.counts; paintBell(); paintCounts();
      $('#ntClear').disabled = !(counts && (ntCat === 'all' ? counts.total : counts.cats[ntCat].total)); $('#ntAll').disabled = !(counts && (ntCat === 'all' ? counts.unread : counts.cats[ntCat].unread));
    } catch (e) { st.textContent = e.message || t('nt_error'); }
  }

  $('#ntLogin').onclick = () => IA.openAuth();
  $('#ntUnread').onchange = () => loadNotes(false);
  $('#ntMore').onclick = () => loadNotes(true);
  $$('.nt-tab').forEach((b) => { b.onclick = () => { ntCat = b.dataset.cat; $$('.nt-tab').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); loadNotes(false); }; });
  const catQ = () => (ntCat === 'all' ? '' : '?cat=' + ntCat);
  $('#ntAll').onclick = async () => { try { await api('/notifications/read-all' + catQ(), { method: 'POST' }); toast(t('nt2_all_read')); loadNotes(false); } catch (e) { toast(e.message); } };
  $('#ntClear').onclick = async () => {
    const n = counts ? (ntCat === 'all' ? counts.total : counts.cats[ntCat].total) : 0; if (!n) return;
    if (!(await IA.confirmDlg(t('nt2_clear_q', { n, c: t('nt2_c_' + ntCat).toLowerCase() })))) return;
    try { await api('/notifications' + catQ(), { method: 'DELETE' }); toast(t('nt2_cleared')); loadNotes(false); $('#ntClear').focus(); } catch (e) { toast(e.message); }
  };
  $('#ntList').addEventListener('click', async (e) => {
    const li = e.target.closest('.nt-item'); if (!li) return; const id = li.dataset.id;
    try {
      if (e.target.closest('[data-del]')) { await api('/notifications/' + id, { method: 'DELETE' }); li.remove(); toast(t('nt_deleted')); await loadNotes(false); }
      else if (e.target.closest('[data-read]') || e.target.closest('[data-open]')) { await api(`/notifications/${id}/read`, { method: 'POST' }); if (e.target.closest('[data-read]')) await loadNotes(false); else refreshCount(); }
    } catch (err) { toast(err.message); }
  });

  /* preferences: which categories to receive + quiet hours (saved with the account's other preferences) */
  function syncNtPrefs() {
    const p = IA.prefs.ntPrefs || {}, q = IA.prefs.ntQuiet || { on: false, from: '22:00', to: '07:00' };
    $$('[data-pref]').forEach((c) => { c.checked = p[c.dataset.pref] !== false; });
    $('#ntQuietOn').checked = !!q.on; $('#ntQFrom').value = q.from; $('#ntQTo').value = q.to; $('#ntQFrom').disabled = $('#ntQTo').disabled = !q.on;
  }
  function saveNtPrefs() {
    IA.prefs.ntPrefs = Object.fromEntries($$('[data-pref]').map((c) => [c.dataset.pref, c.checked]));
    IA.prefs.ntQuiet = { on: $('#ntQuietOn').checked, from: $('#ntQFrom').value || '22:00', to: $('#ntQTo').value || '07:00' };
    IA.savePrefs(); $('#ntPrefStatus').textContent = t('nt2_prefs_saved'); paintBell();
  }
  $$('[data-pref], #ntQuietOn, #ntQFrom, #ntQTo').forEach((c) => c.addEventListener('change', saveNtPrefs));
  document.addEventListener('ia:prefs', syncNtPrefs);

  document.addEventListener('ia:view', (e) => { if (e.detail === 'notifications') { syncNtPrefs(); loadNotes(false); } });
  document.addEventListener('ia:auth', () => { paintBell(); refreshCount(); startPolling(); if (location.hash === '#/notifications') loadNotes(false); });
  document.addEventListener('ia:lang', () => { paintBell(); paintCounts(); if (IA.view === 'notifications') loadNotes(false); });
  syncNtPrefs(); paintBell(); refreshCount(); startPolling();
  if (location.hash === '#/notifications') loadNotes(false); // the first route fired before this file loaded

  /* ================= shared helpers ================= */
  const fmt = (d) => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '-');
  const debounce = (fn, ms) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };
  const busy = (btn, on) => { if (btn) { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); } };
  const catLabel = (k) => t('cat_' + k);
  const fileB64 = (file) => new Promise((ok, bad) => { const fr = new FileReader(); fr.onerror = () => bad(new Error(t('hub_file_err'))); fr.onload = () => ok(fr.result); fr.readAsDataURL(file); });
  const fillSelect = (sel, keys, first) => { sel.innerHTML = (first ? `<option value="">${esc(t('hub_all'))}</option>` : '') + keys.map((k) => `<option value="${esc(k)}">${esc(catLabel(k))}</option>`).join(''); };
  const safeHttp = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; } };

  /* ================= Education Hub ================= */
  const LN_STATUS = ['todo', 'learning', 'done'];
  let lnItems = [], lnPage = 1, lnReady = false;
  const lnCard = (i) => {
    const link = i.url && safeHttp(i.url);
    const b = i.bookmarked;
    return `<li class="sc-card" data-id="${i.id}">
      <h3 class="sc-t">${esc(i.title)}</h3>
      <p class="sc-meta"><span class="badge">${esc(catLabel(i.category))}</span><span class="meta">${esc(i.verified_on ? t('sc_verified', { d: fmt(i.verified_on) }) : t('ln_by', { n: i.owner_name || t('ln_educator') }))}</span></p>
      <p class="sc-sum">${esc(i.description)}</p>
      ${i.simple_text ? `<details><summary>${esc(t('ln_simple'))}</summary><p>${esc(i.simple_text)}</p></details>` : ''}
      <p class="meta">${esc(t('sc_source'))}: ${esc(i.source_name)}</p>
      <div class="sc-actions">
        ${link ? `<a class="btn solid" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(t('ln_open'))}<span class="sr"> ${esc(i.title)} (${esc(t('new_tab'))})</span></a>` : ''}
        ${i.has_file ? `<a class="btn solid" href="/api/learning/${i.id}/file" download>${esc(t('ln_download'))}<span class="sr"> ${esc(i.title)}</span></a>` : ''}
        <button type="button" class="btn ghost" data-listen aria-label="${esc(t('ln_listen'))}: ${esc(i.title)}">${esc(t('ln_listen'))}</button>
        <button type="button" class="btn ghost" data-bm aria-pressed="${b}" aria-label="${esc(t('ln_bookmark'))}: ${esc(i.title)}">${esc(t(b ? 'ln_bookmarked' : 'ln_bookmark'))}</button>
        <label class="ln-status"><span>${esc(t('ln_progress'))}</span><select data-status aria-label="${esc(t('ln_progress'))}: ${esc(i.title)}">${LN_STATUS.map((s) => `<option value="${s}"${i.status === s ? ' selected' : ''}>${esc(t('ln_s_' + s))}</option>`).join('')}</select></label>
        ${IA.user && (i.owner_id === IA.user.id || IA.user.isAdmin) ? `<button type="button" class="btn ghost" data-rm aria-label="${esc(t('nt_delete'))}: ${esc(i.title)}">${esc(t('nt_delete'))}</button>` : ''}
      </div></li>`;
  };
  async function loadSummary() {
    const box = $('#lnSummary'), teach = $('#lnTeach');
    if (!IA.user) { box.hidden = true; teach.hidden = true; return; }
    try {
      const s = await api('/learning/summary');
      box.hidden = false; box.textContent = t('ln_summary', { b: s.bookmarked, l: s.learning, d: s.done });
      teach.hidden = !s.canUpload;
    } catch (e) { box.hidden = true; }
  }
  async function loadLearning(more) {
    lnPage = more ? lnPage + 1 : 1; $('#lnView').disabled = !IA.user;
    const qs = new URLSearchParams({ page: lnPage }); if ($('#lnQ').value.trim()) qs.set('q', $('#lnQ').value.trim()); if ($('#lnCat').value) qs.set('category', $('#lnCat').value); if (IA.user && $('#lnView').value) qs.set('view', $('#lnView').value);
    $('#lnCount').textContent = t('sc_loading');
    try {
      const r = await api('/learning?' + qs);
      if (!lnReady) { fillSelect($('#lnCat'), r.categories, true); fillSelect($('#lnaCat'), r.categories, false); lnReady = true; }
      lnItems = more ? lnItems.concat(r.items) : r.items;
      $('#lnList').innerHTML = lnItems.map(lnCard).join('');
      $('#lnCount').textContent = lnItems.length ? t('ln_count', { n: lnItems.length }) : t('ln_none');
      $('#lnMore').hidden = !r.hasMore;
    } catch (e) { $('#lnCount').textContent = e.message || t('nt_error'); }
  }
  const lnReload = debounce(() => loadLearning(false), 250);
  $('#lnQ').addEventListener('input', lnReload); $('#lnCat').addEventListener('change', lnReload); $('#lnView').addEventListener('change', lnReload);
  $('#lnForm').addEventListener('submit', (e) => e.preventDefault());
  $('#lnMore').onclick = () => loadLearning(true);
  $('#lnList').addEventListener('click', async (e) => {
    const li = e.target.closest('.sc-card'); if (!li) return; const id = Number(li.dataset.id), it = lnItems.find((x) => x.id === id); if (!it) return;
    if (e.target.closest('[data-listen]')) { IA.speak([it.title, it.simple_text || it.description].join('. ').replace(/\.\./g, '.'), it.title, 'en'); return; }
    if (e.target.closest('[data-bm]')) {
      if (!IA.user) { toast(t('toast_login_save')); return IA.openAuth(); }
      try { await api(`/learning/${id}/progress`, { method: 'PUT', body: { bookmarked: !it.bookmarked } }); it.bookmarked = !it.bookmarked; const b = e.target.closest('[data-bm]'); b.setAttribute('aria-pressed', String(it.bookmarked)); b.textContent = t(it.bookmarked ? 'ln_bookmarked' : 'ln_bookmark'); loadSummary(); } catch (err) { toast(err.message); }
      return;
    }
    if (e.target.closest('[data-rm]')) {
      if (!(await IA.confirmDlg(t('ln_confirm_rm', { t: it.title })))) return;
      try { await api('/learning/' + id, { method: 'DELETE' }); toast(t('nt_deleted')); loadLearning(false); loadSummary(); } catch (err) { toast(err.message); }
    }
  });
  $('#lnList').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-status]'); if (!sel) return;
    const li = sel.closest('.sc-card'), id = Number(li.dataset.id);
    if (!IA.user) { toast(t('toast_login_save')); sel.value = 'todo'; return IA.openAuth(); }
    try { await api(`/learning/${id}/progress`, { method: 'PUT', body: { status: sel.value } }); const it = lnItems.find((x) => x.id === id); if (it) it.status = sel.value; toast(t('ln_progress_saved')); loadSummary(); } catch (err) { toast(err.message); }
  });
  $('#lnAdd').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#lnaStatus'), btn = e.submitter || $('#lnAdd button[type=submit]'); st.textContent = '';
    const f = $('#lnaFile').files[0];
    try {
      busy(btn, true);
      const body = { title: $('#lnaTitle').value, description: $('#lnaDesc').value, simple_text: $('#lnaSimple').value, category: $('#lnaCat').value, url: $('#lnaUrl').value.trim() || undefined };
      if (f) { body.file = await fileB64(f); body.file_name = f.name; }
      await api('/learning', { method: 'POST', body }); st.textContent = t('ln_added'); $('#lnAdd').reset(); loadLearning(false);
    } catch (err) { st.textContent = err.message; } finally { busy(btn, false); }
  });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'learning') { $('#lnView').disabled = !IA.user; loadLearning(false); loadSummary(); } });

  /* ================= Employment Hub ================= */
  const JB_STATUS = ['saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'];
  let jbItems = [], jbPage = 1, jbReady = false;
  const jbCard = (j) => {
    const link = safeHttp(j.apply_url);
    return `<li class="sc-card" data-id="${j.id}">
      <h3 class="sc-t">${esc(j.title)}</h3>
      <p class="sc-meta"><span class="badge">${esc(catLabel(j.category))}</span>${j.remote ? `<span class="badge">${esc(t('jb_remote_b'))}</span>` : ''}<span class="meta">${esc(t('sc_verified', { d: fmt(j.verified_on) }))}</span></p>
      <p class="sc-sum"><strong>${esc(j.employer)}</strong>${j.location ? ' · ' + esc(j.location) : ''}</p>
      ${j.description ? `<p class="sc-sum">${esc(j.description)}</p>` : ''}
      <p class="sc-sum"><strong>${esc(t('jb_access'))}:</strong> ${esc(j.accessibility_info || t('jb_not_stated'))}</p>
      <p class="meta">${esc(t('sc_source'))}: ${esc(j.source_name)}</p>
      <div class="sc-actions">
        ${link ? `<a class="btn solid" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(t('jb_apply'))}<span class="sr"> ${esc(j.title)} (${esc(t('new_tab'))})</span></a>` : ''}
        <button type="button" class="btn ghost" data-track aria-label="${esc(t('jb_track'))}: ${esc(j.title)}">${esc(t('jb_track'))}</button>
      </div></li>`;
  };
  async function loadJobs(more) {
    jbPage = more ? jbPage + 1 : 1;
    const qs = new URLSearchParams({ page: jbPage }); const q = $('#jbQ').value.trim(), l = $('#jbLoc').value.trim();
    if (q) qs.set('q', q); if (l) qs.set('location', l); if ($('#jbCat').value) qs.set('category', $('#jbCat').value); if ($('#jbRemote').checked) qs.set('remote', '1');
    $('#jbCount').textContent = t('sc_loading');
    try {
      const r = await api('/jobs?' + qs);
      if (!jbReady) {
        fillSelect($('#jbCat'), r.categories, true); fillSelect($('#ajCat'), r.categories, false);
        $('#jbtStatus').innerHTML = JB_STATUS.map((s) => `<option value="${s}">${esc(t('jb_s_' + s))}</option>`).join('');
        $('#jbPortals').innerHTML = r.portals.map((p) => `<li class="sc-card"><h3 class="sc-t">${esc(p.name)}</h3><p class="meta">${esc(t('sc_verified', { d: fmt(p.verified_on) }))}</p><p class="sc-sum">${esc(p.note)}</p><div class="sc-actions"><a class="btn solid" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(t('jb_open_portal'))}<span class="sr"> ${esc(p.name)} (${esc(t('new_tab'))})</span></a></div></li>`).join('');
        jbReady = true;
      }
      jbItems = more ? jbItems.concat(r.items) : r.items;
      $('#jbList').innerHTML = jbItems.map(jbCard).join('');
      $('#jbCount').textContent = jbItems.length ? t('jb_count', { n: jbItems.length }) : t('jb_none');
      $('#jbMore').hidden = !r.hasMore;
    } catch (e) { $('#jbCount').textContent = e.message || t('nt_error'); }
  }
  const jbReload = debounce(() => loadJobs(false), 250);
  ['#jbQ', '#jbLoc'].forEach((s) => $(s).addEventListener('input', jbReload)); $('#jbCat').addEventListener('change', jbReload); $('#jbRemote').addEventListener('change', jbReload);
  $('#jbForm').addEventListener('submit', (e) => e.preventDefault());
  $('#jbMore').onclick = () => loadJobs(true);
  $('#jbLogin').onclick = () => IA.openAuth();
  $('#jbList').addEventListener('click', async (e) => {
    if (!e.target.closest('[data-track]')) return;
    if (!IA.user) { toast(t('toast_login_save')); return IA.openAuth(); }
    try { await api('/jobs/tracker', { method: 'POST', body: { job_id: Number(e.target.closest('.sc-card').dataset.id) } }); toast(t('jb_tracked')); loadTracker(); } catch (err) { toast(err.message); }
  });

  async function loadTracker() {
    $('#jbGuest').hidden = !!IA.user; $('#jbUser').hidden = !IA.user; if (!IA.user) return;
    try {
      const r = await api('/jobs/tracker');
      $('#jbTrackStatus').textContent = r.items.length ? '' : t('jb_track_none');
      $('#jbTrack').innerHTML = r.items.map((i) => `<li data-id="${i.id}"><span><strong>${esc(i.title)}</strong>${i.employer ? ' · ' + esc(i.employer) : ''}${i.notes ? `<br><span class="meta">${esc(i.notes)}</span>` : ''}</span>
        <span class="btn-row"><label><span class="sr">${esc(t('jb_t_status'))}: ${esc(i.title)}</span><select data-tstatus>${JB_STATUS.map((s) => `<option value="${s}"${i.status === s ? ' selected' : ''}>${esc(t('jb_s_' + s))}</option>`).join('')}</select></label>
        <button type="button" class="btn ghost" data-tdel aria-label="${esc(t('nt_delete'))}: ${esc(i.title)}">${esc(t('nt_delete'))}</button></span></li>`).join('');
    } catch (e) { $('#jbTrackStatus').textContent = e.message; }
  }
  $('#jbTrackForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#jbTrackStatus');
    try { await api('/jobs/tracker', { method: 'POST', body: { title: $('#jbtTitle').value, employer: $('#jbtEmp').value, status: $('#jbtStatus').value, notes: $('#jbtNotes').value } }); $('#jbTrackForm').reset(); toast(t('jb_tracked')); loadTracker(); }
    catch (err) { st.textContent = err.message; }
  });
  $('#jbTrack').addEventListener('change', async (e) => { const s = e.target.closest('[data-tstatus]'); if (!s) return; try { await api('/jobs/tracker/' + s.closest('li').dataset.id, { method: 'PUT', body: { status: s.value } }); toast(t('ln_progress_saved')); } catch (err) { toast(err.message); } });
  $('#jbTrack').addEventListener('click', async (e) => { const b = e.target.closest('[data-tdel]'); if (!b) return; if (!(await IA.confirmDlg(t('jb_confirm_rm')))) return; try { await api('/jobs/tracker/' + b.closest('li').dataset.id, { method: 'DELETE' }); loadTracker(); } catch (err) { toast(err.message); } });

  async function loadProfile() {
    if (!IA.user) return;
    try {
      const { profile: p } = await api('/jobs/profile');
      $('#jbpHead').value = p.headline; $('#jbpSkills').value = p.skills; $('#jbpCats').value = p.categories; $('#jbpNeeds').value = p.work_needs;
      $('#jbResumeInfo').textContent = p.resume_name ? t('jb_resume_has', { n: p.resume_name }) : t('jb_resume_none');
      $('#jbResumeGet').hidden = $('#jbResumeDel').hidden = !p.resume_name;
    } catch (e) { $('#jbpStatus').textContent = e.message; }
  }
  $('#jbProfForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#jbpStatus');
    try { await api('/jobs/profile', { method: 'PUT', body: { headline: $('#jbpHead').value, skills: $('#jbpSkills').value, categories: $('#jbpCats').value, work_needs: $('#jbpNeeds').value } }); st.textContent = t('prof_saved'); } catch (err) { st.textContent = err.message; }
  });
  $('#jbResumeFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return; const info = $('#jbResumeInfo');
    try { await api('/jobs/profile/resume', { method: 'PUT', body: { file: await fileB64(f), file_name: f.name } }); e.target.value = ''; loadProfile(); toast(t('jb_resume_saved')); } catch (err) { info.textContent = err.message; e.target.value = ''; }
  });
  $('#jbResumeGet').onclick = async () => {
    try { const r = await fetch('/api/jobs/profile/resume', { headers: { Authorization: 'Bearer ' + IA.token } }); if (!r.ok) throw new Error((await r.json()).error); const bl = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = ($('#jbResumeInfo').textContent.match(/: (.+)$/) || [])[1] || 'resume'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (err) { toast(err.message); }
  };
  $('#jbResumeDel').onclick = async () => { if (!(await IA.confirmDlg(t('jb_resume_confirm')))) return; try { await api('/jobs/profile/resume', { method: 'DELETE' }); loadProfile(); } catch (err) { toast(err.message); } };
  document.addEventListener('ia:view', (e) => { if (e.detail === 'jobs') { loadJobs(false); loadTracker(); loadProfile(); } });
  document.addEventListener('ia:auth', () => { if (IA.view === 'jobs') { loadTracker(); loadProfile(); } if (IA.view === 'learning') { $('#lnView').disabled = !IA.user; loadLearning(false); loadSummary(); } });

  /* ================= admin: job listings ================= */
  IA.loadAdminJobs = async () => {
    const box = $('#admJobs'); if (!box) return;
    try {
      if (!$('#ajCat').options.length) { const r0 = await api('/jobs?page=1'); fillSelect($('#ajCat'), r0.categories, false); }
      const r = await api('/jobs/admin/list');
      box.innerHTML = r.items.length ? r.items.map((j) => `<li data-id="${j.id}"><span><strong>${esc(j.title)}</strong> · ${esc(j.employer)} <span class="meta">${esc(t('sc_verified', { d: fmt(j.verified_on) }))}${j.active ? '' : ' · ' + esc(t('adm_jobs_hidden'))}</span></span>
        <span class="btn-row"><button type="button" class="btn ghost" data-jv>${esc(t('sc_mark_verified'))}</button><button type="button" class="btn ghost" data-ja>${esc(t(j.active ? 'adm_jobs_hide' : 'adm_jobs_show'))}</button><button type="button" class="btn ghost" data-jd>${esc(t('nt_delete'))}</button></span></li>`).join('') : `<li>${esc(t('jb_none'))}</li>`;
    } catch (e) { box.innerHTML = `<li>${esc(e.message)}</li>`; }
  };
  $('#admJobs').addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]'); if (!li) return; const id = li.dataset.id;
    try {
      if (e.target.closest('[data-jv]')) await api('/jobs/admin/' + id, { method: 'PATCH', body: { verify: true } });
      else if (e.target.closest('[data-ja]')) await api('/jobs/admin/' + id, { method: 'PATCH', body: { active: /\u00b7/.test(li.textContent) && li.textContent.includes(t('adm_jobs_hidden')) } });
      else if (e.target.closest('[data-jd]')) { if (!(await IA.confirmDlg(t('ln_confirm_rm', { t: li.querySelector('strong').textContent })))) return; await api('/jobs/admin/' + id, { method: 'DELETE' }); }
      else return;
      IA.loadAdminJobs();
    } catch (err) { toast(err.message); }
  });
  $('#admJobForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#ajStatus'); st.textContent = '';
    try {
      await api('/jobs/admin', { method: 'POST', body: { title: $('#ajTitle').value, employer: $('#ajEmp').value, location: $('#ajLoc').value, category: $('#ajCat').value, remote: $('#ajRemote').checked, description: $('#ajDesc').value, accessibility_info: $('#ajAcc').value, apply_url: $('#ajUrl').value, source_name: $('#ajSrc').value } });
      $('#admJobForm').reset(); st.textContent = t('ln_added'); IA.loadAdminJobs();
    } catch (err) { st.textContent = err.message; }
  });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'admin' && IA.user && IA.user.isAdmin) IA.loadAdminJobs(); });
  document.addEventListener('ia:auth', () => { if (IA.view === 'admin' && IA.user && IA.user.isAdmin) IA.loadAdminJobs(); });
  if (IA.view === 'learning') { loadLearning(false); loadSummary(); } if (IA.view === 'jobs') { loadJobs(false); loadTracker(); loadProfile(); }
})();
