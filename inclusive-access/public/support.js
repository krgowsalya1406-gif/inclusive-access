/* Feedback and Support page: send feedback (with reference number), My feedback, details and extra notes, FAQ, status lookup.
   Talks to /api/feedback. Nothing here is invented: lists, statuses and notes all come from the server. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast } = IA;
  const busy = (btn, on) => { if (btn) { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); } };
  const loc = () => (IA.prefs.lang === 'ta' ? 'ta-IN' : IA.prefs.lang === 'hi' ? 'hi-IN' : 'en-IN');
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }); };
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const STATUS = ['new', 'under_review', 'in_progress', 'resolved', 'dismissed'];
  const sKey = (s) => 'fbx_s_' + (STATUS.includes(s) ? s : 'new');
  const badge = (s) => `<span class="fbx-badge s-${STATUS.includes(s) ? s : 'new'}">${esc(t(sKey(s)))}</span>`;
  const catName = (c) => t('fbx_c_' + (['accessibility', 'broken', 'suggestion', 'other'].includes(c) ? c : 'other'));
  const CAT_ICON = { accessibility: 'l-access', broken: 'l-zap', suggestion: 'l-star', other: 'l-msg' };

  /* ---------- picture: check, shrink, preview ---------- */
  function fileToDataUrl(file) {
    return new Promise((ok, bad) => {
      const fr = new FileReader(); fr.onerror = () => bad(new Error(t('fb2_type')));
      fr.onload = () => {
        if (file.size <= 900 * 1024) return ok(fr.result);
        const img = new Image(); img.onerror = () => bad(new Error(t('fb2_type')));
        img.onload = () => {
          const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const u = c.toDataURL('image/jpeg', 0.8); u.length * 0.75 > 1.1 * 1024 * 1024 ? bad(new Error(t('fb2_big'))) : ok(u);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  const okType = (f) => /^image\/(png|jpeg|webp)$/.test(f.type);
  let shotData = null, shotFor = null;
  function clearShot() { $('#fb2Shot').value = ''; shotData = shotFor = null; $('#fbxPrev').hidden = true; $('#fbxPrevImg').removeAttribute('src'); $('#fbxShotErr').textContent = ''; }
  async function readShot(f) {
    if (!okType(f)) throw new Error(t('fb2_type'));
    if (shotFor !== f) { shotData = await fileToDataUrl(f); shotFor = f; }
    return shotData;
  }
  $('#fb2Shot').addEventListener('change', async () => {
    const f = $('#fb2Shot').files[0], err = $('#fbxShotErr'); err.textContent = ''; $('#fbxPrev').hidden = true;
    if (!f) return;
    try { const u = await readShot(f); $('#fbxPrevImg').src = u; $('#fbxPrevImg').alt = t('fbx_shot_alt'); $('#fbxPrev').hidden = false; }
    catch (e) { err.textContent = e.message; }
  });
  $('#fbxShotX').onclick = () => { clearShot(); $('#fb2Shot').focus(); };

  /* ---------- the form ---------- */
  const msg = $('#fb2Msg');
  const count = () => { $('#fbxCount').textContent = t('fbx_count', { n: msg.value.length }); };
  msg.addEventListener('input', count); count();
  $('#fb2Anon').addEventListener('change', () => { $('#fbxAnonHint').hidden = !$('#fb2Anon').checked; });
  const looksOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || (/^[+\d][\d\s().-]{5,}$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15);
  $('#fb2Contact').addEventListener('input', () => { $('#fbxContactErr').textContent = ''; $('#fb2Contact').removeAttribute('aria-invalid'); });

  $('#fb2Form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#fb2Send'), status = $('#fb2Status'), anon = $('#fb2Anon').checked, contact = $('#fb2Contact').value.trim();
    status.textContent = ''; $('#fbxContactErr').textContent = '';
    if (contact && !anon && !looksOk(contact)) { $('#fbxContactErr').textContent = t('fbx_contact_bad'); $('#fb2Contact').setAttribute('aria-invalid', 'true'); $('#fb2Contact').focus(); return; }
    busy(btn, true); status.textContent = t('fbx_sending');
    try {
      const f = $('#fb2Shot').files[0]; const screenshot = f ? await readShot(f) : undefined;
      const rate = ($('input[name=fb2Rate]:checked') || {}).value;
      const r = await api('/feedback', { method: 'POST', body: { category: $('#fb2Cat').value, message: msg.value, contact: anon ? '' : contact, anonymous: anon, rating: rate ? Number(rate) : null, screenshot } });
      status.textContent = '';
      showDone(r, anon);
      $('#fb2Form').reset(); clearShot(); count(); $('#fbxAnonHint').hidden = true;
      if (IA.user && !anon) loadMine();
    } catch (err) { status.textContent = err.message; }
    finally { busy(btn, false); }
  };
  function showDone(r, anon) {
    $('#fbxRef').textContent = r.reference || '';
    $('#fbxDoneNote').textContent = anon ? t('fbx_done_anon') : IA.user ? t('fbx_done_in') : t('fbx_done_guest');
    $('#fbxToMine').hidden = !(IA.user && !anon);
    $('#fb2Form').hidden = true; $('#fbxDone').hidden = false; $('#fbxDone').focus();
  }
  $('#fbxAgain').onclick = () => { $('#fbxDone').hidden = true; $('#fb2Form').hidden = false; msg.focus(); };
  $('#fbxToMine').onclick = () => { $('#fbxMine').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#fbxMineT').focus && $('#fbxMineT').setAttribute('tabindex', '-1'); $('#fbxMineT').focus(); };
  $('#fbxCopy').onclick = async () => {
    const ref = $('#fbxRef').textContent;
    try { await navigator.clipboard.writeText(ref); toast(t('fbx_copied')); }
    catch { const r = document.createRange(); r.selectNodeContents($('#fbxRef')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast(ref); }
  };
  $('#fbxReport').onclick = () => { $('#fbxDone').hidden = true; $('#fb2Form').hidden = false; $('#fb2Cat').value = 'broken'; $('#fbxSubmit').scrollIntoView({ behavior: 'smooth', block: 'start' }); msg.focus(); };

  /* ---------- status by reference number ---------- */
  $('#fbxLook').onsubmit = async (e) => {
    e.preventDefault(); const out = $('#fbxLookOut'), ref = $('#fbxLookRef').value.trim().toUpperCase();
    if (!/^IA-FB-[2-9A-HJ-NP-Z]{8}$/.test(ref)) { out.textContent = t('fbx_look_bad'); return; }
    out.textContent = t('fbx_d_loading');
    try { const r = await api('/feedback/status/' + encodeURIComponent(ref)); out.textContent = t('fbx_look_res', { r: r.reference, s: t(sKey(r.status)), d: when(r.created_at) }); }
    catch (err) { out.textContent = err.message; }
  };

  /* ---------- My feedback ---------- */
  let items = [], loaded = false;
  async function loadMine() {
    const guest = !IA.user; $('#fbxMineGuest').hidden = !guest;
    const st = $('#fbxMineStatus'), list = $('#fbxList');
    if (guest) { items = []; loaded = false; list.innerHTML = ''; st.textContent = ''; return; }
    try { const r = await api('/feedback/mine'); items = r.feedback; loaded = true; drawMine(); }
    catch { st.textContent = t('fbx_mine_err'); }
  }
  function drawMine() {
    const list = $('#fbxList'), st = $('#fbxMineStatus');
    if (!IA.user || !loaded) return;
    st.textContent = items.length ? '' : t('fbx_mine_empty');
    list.innerHTML = items.map((x) => {
      const text = x.message.length > 160 ? x.message.slice(0, 160).trim() + '...' : x.message;
      return `<li class="fbx-item" data-id="${x.id}"><span class="fbx-ico" aria-hidden="true">${ic(CAT_ICON[x.category] || 'l-msg')}</span>
        <div class="fbx-body"><div class="fbx-top"><h3>${esc(x.reference || '')}</h3>${badge(x.status)}</div>
          <p class="fbx-text">${esc(text)}</p>
          <p class="fbx-meta"><span>${esc(catName(x.category))}</span>${x.rating ? `<span>${esc(t('fbx_rating_n', { n: x.rating }))}</span>` : ''}<span>${esc(t('fbx_sent_on', { d: when(x.created_at) }))}</span>${x.has_shot ? `<span>${esc(t('fbx_has_shot'))}</span>` : ''}${x.notes_count ? `<span>${esc(t('fbx_n_notes', { n: x.notes_count }))}</span>` : ''}</p></div>
        <button type="button" class="btn ghost sm" data-open="${x.id}">${esc(t('fbx_view'))}<span class="sr"> ${esc(x.reference || '')}</span></button></li>`;
    }).join('');
  }
  $('#fbxList').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openDetail(Number(b.dataset.open), b); });
  $('#fbxLogin').onclick = () => IA.openAuth();

  /* ---------- details and extra information ---------- */
  const dlg = $('#fbxDlg'); let opener = null, current = null;
  function noteHtml(n) { return `<li><p>${esc(n.body)}</p><time datetime="${esc(String(n.created_at))}">${esc(when(n.created_at))}</time></li>`; }
  function drawDetail() {
    const f = current; if (!f) return;
    $('#fbxDlgBody').innerHTML = `<div class="fd-head"><h2 id="fbxDlgT">${esc(f.reference || '')}</h2><button type="button" class="btn ghost" id="fbxDlgClose">${esc(t('fbx_d_close'))}</button></div>
      <p class="fbx-dmeta">${badge(f.status)} <span>${esc(catName(f.category))}</span>${f.rating ? `<span>${esc(t('fbx_rating_n', { n: f.rating }))}</span>` : ''}<span>${esc(t('fbx_sent_on', { d: when(f.created_at) }))}</span>${f.updated_at && f.status !== 'new' ? `<span>${esc(t('fbx_upd_on', { d: when(f.updated_at) }))}</span>` : ''}</p>
      <h3>${esc(t('fbx_d_msg'))}</h3><p class="pre">${esc(f.message)}</p>
      ${f.screenshot ? `<h3>${esc(t('fbx_d_shot'))}</h3><img class="shot" alt="${esc(t('fbx_d_shot'))}" src="${String(f.screenshot).replace(/"/g, '')}" />` : ''}
      <h3>${esc(t('fbx_d_notes'))}</h3>
      <ul class="fbx-notes" id="fbxNotes">${f.notes.map(noteHtml).join('')}</ul><p class="hint" id="fbxNoNotes" ${f.notes.length ? 'hidden' : ''}>${esc(t('fbx_d_nonotes'))}</p>
      <form id="fbxNoteForm" class="stack" novalidate><div class="field"><label for="fbxNote">${esc(t('fbx_d_add'))}</label><textarea id="fbxNote" rows="3" maxlength="1000" aria-describedby="fbxNoteHint"></textarea><p class="hint" id="fbxNoteHint">${esc(t('fbx_d_add_hint'))}</p></div>
        <button type="submit" class="btn solid" id="fbxNoteSend">${ic('l-plus')}<span>${esc(t('fbx_d_add_btn'))}</span></button><p id="fbxNoteStatus" class="fbx-err" role="status" aria-live="polite"></p></form>`;
    $('#fbxDlgClose').onclick = () => dlg.close();
    $('#fbxNoteForm').onsubmit = async (e) => {
      e.preventDefault(); const b = $('#fbxNoteSend'), st = $('#fbxNoteStatus'); st.textContent = ''; busy(b, true);
      try {
        const r = await api('/feedback/mine/' + f.id + '/notes', { method: 'POST', body: { body: $('#fbxNote').value } });
        f.notes.push(r.note); $('#fbxNotes').insertAdjacentHTML('beforeend', noteHtml(r.note)); $('#fbxNoNotes').hidden = true; $('#fbxNote').value = '';
        st.className = 'hint'; st.textContent = t('fbx_d_added'); const it = items.find((x) => x.id === f.id); if (it) it.notes_count = f.notes.length;
      } catch (err) { st.className = 'fbx-err'; st.textContent = err.message; }
      finally { busy(b, false); }
    };
  }
  async function openDetail(id, from) {
    opener = from; current = null;
    $('#fbxDlgBody').innerHTML = `<h2 id="fbxDlgT">${esc(t('fbx_d_loading'))}</h2>`; dlg.showModal();
    try { current = (await api('/feedback/mine/' + id)).feedback; drawDetail(); $('#fbxDlgClose').focus(); }
    catch (err) { $('#fbxDlgBody').innerHTML = `<h2 id="fbxDlgT">${esc(err.message)}</h2><button type="button" class="btn ghost" id="fbxDlgClose">${esc(t('fbx_d_close'))}</button>`; $('#fbxDlgClose').onclick = () => dlg.close(); }
  }
  dlg.addEventListener('close', () => { drawMine(); if (opener && document.contains(opener)) opener.focus(); else { const b = $('#fbxList [data-open]'); if (b) b.focus(); } });

  /* ---------- wiring ---------- */
  document.addEventListener('ia:view', (e) => { if (e.detail === 'feedback') loadMine(); });
  document.addEventListener('ia:auth', () => { loadMine(); });
  document.addEventListener('ia:lang', () => { count(); drawMine(); if (dlg.open) drawDetail(); });
  if (IA.user || location.hash === '#/feedback') loadMine();
})();
