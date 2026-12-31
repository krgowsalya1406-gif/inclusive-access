/* Emergency Centre: quick messages, selected-message tools, sharing with trusted contacts, contacts and personal messages
   (saved to the user's account through /api/emergency), and a private activity history.
   This page never sends anything. It opens the person's own SMS / WhatsApp / share menu and records only that it did so. */
(() => {
  'use strict';
  const IA = window.IA; if (!IA) return;
  const { $, $$, esc, t, api, toast } = IA;
  const ic = (n) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#l-${n}"/></svg>`;

  const PRESETS = [
    { id: 'help', icon: 'siren', cat: 'cat_help', en: 'I need help.', ta: 'எனக்கு உதவி தேவை.' },
    { id: 'family', icon: 'users', cat: 'cat_family', en: 'Please contact my family.', ta: 'தயவுசெய்து என் குடும்பத்தினரைத் தொடர்பு கொள்ளுங்கள்.' },
    { id: 'medical', icon: 'pulse', cat: 'cat_medical', en: 'I need medical assistance.', ta: 'எனக்கு மருத்துவ உதவி தேவை.' },
    { id: 'nospeak', icon: 'micoff', cat: 'cat_comm', en: 'I cannot speak. Please read this message.', ta: 'என்னால் பேச முடியாது. தயவுசெய்து இந்தச் செய்தியைப் படியுங்கள்.' },
    { id: 'safe', icon: 'shield', cat: 'cat_safety', en: 'Please help me reach a safe place.', ta: 'பாதுகாப்பான இடத்தை அடைய எனக்கு உதவுங்கள்.' },
    { id: 'lost', icon: 'pin', cat: 'cat_nav', en: 'I am lost. Please help me.', ta: 'நான் வழி தவறிவிட்டேன். தயவுசெய்து எனக்கு உதவுங்கள்.' },
    { id: 'nohear', icon: 'ear', cat: 'cat_comm', en: 'I cannot hear. Please communicate through writing.', ta: 'என்னால் கேட்க முடியாது. தயவுசெய்து எழுத்து மூலம் தொடர்பு கொள்ளுங்கள்.' },
    { id: 'nosee', icon: 'eyeoff', cat: 'cat_nav', en: 'I cannot see. Please guide me.', ta: 'என்னால் பார்க்க முடியாது. தயவுசெய்து எனக்கு வழிகாட்டுங்கள்.' }
  ];
  const HELP = [['112', 'siren', 'em_help_112'], ['108', 'pulse', 'em_help_108'], ['102', 'pulse', 'em_help_102'], ['1098', 'smile', 'em_help_1098'], ['181', 'person', 'em_help_181'], ['101', 'flame', 'em_help_101'], ['100', 'shield', 'em_help_100']];

  const S = { contacts: [], messages: [], activity: [], loaded: false, loading: false, failed: false, limits: { contacts: 20, messages: 30 } };
  let selKey = null, toId = null, picked = false, loc = null, lastFocus = null;
  const view = () => $('#view-emergency');
  const loggedIn = () => !!IA.token;
  const lang = () => ($('input[name=emLang]:checked') || {}).value || 'en';
  const when = (iso) => new Date(iso).toLocaleString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const say = (id, msg) => { const el = $(id); if (el) el.textContent = msg || ''; };
  const initials = (n) => (String(n).trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('') || '?').toUpperCase();
  const digits = (p) => String(p).replace(/[^\d+]/g, '');

  /* ---------- messages ---------- */
  const allMessages = () => [...PRESETS.map((p) => ({ key: 'p:' + p.id, icon: p.icon, cat: t(p.cat), en: p.en, ta: p.ta })),
    ...S.messages.map((m) => ({ key: 'm:' + m.id, icon: 'msg', cat: t('cat_mine'), en: m.text_en, ta: m.text_ta, id: m.id }))];
  const selected = () => allMessages().find((m) => m.key === selKey) || null;
  const textOf = (m) => (lang() === 'ta' && m.ta ? m.ta : m.en);
  const langOf = (m) => (lang() === 'ta' && m.ta ? 'ta' : 'en');

  function renderCards() {
    const L = lang();
    $('#emCards').innerHTML = allMessages().map((m) => {
      const on = m.key === selKey, fallback = L === 'ta' && !m.ta;
      return `<article class="emc-card${on ? ' on' : ''}"><span class="emc-ico">${ic(m.icon)}</span><p class="emc-card-t" lang="${langOf(m)}">${esc(textOf(m))}</p>${fallback ? `<p class="meta">${esc(t('em2_no_ta'))}</p>` : ''}<span class="emc-tag">${esc(m.cat)}</span>
        <button type="button" class="btn ${on ? 'solid' : 'ghost'}" data-k="${esc(m.key)}" aria-pressed="${on}">${esc(t(on ? 'em2_selected_btn' : 'em2_select'))}<span class="sr">: ${esc(textOf(m))}</span></button></article>`;
    }).join('');
  }
  function renderWork() {
    const m = selected(), box = $('#emShow');
    $('#emWork').classList.toggle('has', !!m);
    if (!m) { box.textContent = t('em2_none_sel'); box.removeAttribute('lang'); box.classList.remove('has'); $('#emSelCat').textContent = ''; $('#emSelLang').textContent = ''; return; }
    box.textContent = textOf(m); box.lang = langOf(m); box.classList.add('has');
    $('#emSelCat').textContent = m.cat;
    $('#emSelLang').textContent = t(langOf(m) === 'ta' ? 'em2_lang_ta' : 'em2_lang_en') + (lang() === 'ta' && !m.ta ? ' · ' + t('em2_no_ta') : '');
  }
  function select(key, scroll) { selKey = key; renderCards(); renderWork(); if (scroll) { const w = $('#emWork'); w.scrollIntoView({ block: 'nearest', behavior: IA.prefs.reduceMotion ? 'auto' : 'smooth' }); } const b = $(`#emCards [data-k="${CSS.escape(key)}"]`); if (b) b.focus({ preventScroll: true }); }
  const need = () => { const m = selected(); if (!m) { say('#emActStatus', t('em2_pick_first')); const b = $('#emCards button'); if (b) b.focus(); } return m; };

  /* ---------- selected message tools ---------- */
  const allVoices = () => (window.speechSynthesis ? speechSynthesis.getVoices() : IA.voices());
  const hasVoice = (code) => allVoices().some((v) => v.lang.toLowerCase().startsWith(code));
  $('#emSpeak').onclick = () => {
    const m = need(); if (!m) return; const code = langOf(m);
    if (code === 'ta' && allVoices().length && !hasVoice('ta') && !(IA.remoteVoice && IA.remoteVoice('ta'))) { say('#emActStatus', t('em2_no_voice')); toast(t('em2_no_voice')); return; }
    say('#emActStatus', ''); IA.speak(textOf(m), t('nav_emergency'), code);
  };
  $('#emFlash').onclick = () => { const m = need(); if (m && IA.alertUser) IA.alertUser(textOf(m), { force: true }); };
  // iPhones and computers cannot vibrate from a web page, so flash the screen there instead.
  $('#emVib').onclick = () => {
    const m = need(); if (!m) return;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    if (phone && navigator.vibrate && navigator.vibrate([500, 200, 500, 200, 800])) { say('#emActStatus', t('em2_vibrating')); return; }
    if (IA.alertUser) IA.alertUser(textOf(m), { force: true });
    say('#emActStatus', t('em2_no_vib'));
  };
  $('#emCopy').onclick = async () => { const m = need(); if (!m) return; try { await navigator.clipboard.writeText(textOf(m)); say('#emActStatus', t('em2_copied')); toast(t('em2_copied')); } catch { say('#emActStatus', t('em2_copy_fail')); } };
  $('#emFull').onclick = () => {
    const m = need(); if (!m) return;
    const d = document.createElement('dialog'); d.className = 'dlg em-dlg'; d.setAttribute('aria-label', t('nav_emergency'));
    d.innerHTML = `<p class="em-huge" lang="${langOf(m)}">${esc(textOf(m))}</p><div class="btn-row"><button type="button" class="btn solid large" autofocus>${ic('x')}<span>${esc(t('em2_close'))}</span></button></div>`;
    document.body.appendChild(d); d.addEventListener('click', (e) => { if (e.target.closest('button')) d.close(); }); d.addEventListener('close', () => d.remove()); d.showModal();
  };
  async function nativeShare(text, contact) {
    if (navigator.share) {
      try { await navigator.share({ title: t('em_shared_title'), text }); return 'shared'; } catch (e) { return e && e.name === 'AbortError' ? 'cancelled' : 'cancelled'; }
    }
    try { await navigator.clipboard.writeText(text); } catch { /* shown below */ }
    return 'copy';
  }
  $('#emShareMsg').onclick = async () => {
    const m = need(); if (!m) return;
    const r = await nativeShare(textOf(m));
    if (r === 'cancelled') return;
    say('#emActStatus', t(r === 'copy' ? 'em2_share_copied' : 'em2_shared'));
    record({ message: textOf(m), language: langOf(m), method: r === 'copy' ? 'copy' : 'share', status: r === 'copy' ? 'opened' : 'shared' });
  };

  /* ---------- location ---------- */
  const position = (maxAge) => new Promise((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition((p) => ok(p.coords), () => ok(null), { timeout: 10000, maximumAge: maxAge }); });
  $('#emLoc').onchange = async (e) => {
    if (!e.target.checked) { loc = null; say('#emShareStatus', ''); showMap(); return; }
    say('#emShareStatus', t('em2_loc_ask'));
    const p = await position(60000);
    if (p) { loc = { lat: p.latitude, lng: p.longitude }; say('#emShareStatus', ''); showMap(); }
    else { loc = null; e.target.checked = false; say('#emShareStatus', t('em2_loc_fail')); }
  };
  const mapLink = () => `https://www.google.com/maps?q=${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`;
  // Map of the current position, using the Leaflet copy this site already serves and OpenStreetMap tiles.
  let map = null, pin = null, leaflet = null;
  const loadLeaflet = () => (leaflet ||= new Promise((ok, bad) => {
    if (window.L) return ok();
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = '/vendor/leaflet/leaflet.js'; js.onload = () => ok(); js.onerror = () => { leaflet = null; js.remove(); bad(new Error('leaflet')); }; document.head.appendChild(js);
  }));
  async function showMap() {
    const box = $('#emMapBox'); box.hidden = !loc; if (!loc) return;
    $('#emMapLink').href = mapLink();
    try { await loadLeaflet(); } catch { return; } // the Google Maps link still works
    if (!loc) return;
    const at = [loc.lat, loc.lng];
    if (!map) {
      map = window.L.map('emMap', { scrollWheelZoom: false }).setView(at, 16);
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
      pin = window.L.circleMarker(at, { radius: 10, color: '#fff', weight: 3, fillColor: '#c0152f', fillOpacity: 1 }).addTo(map);
    }
    map.invalidateSize(); map.setView(at, 16); pin.setLatLng(at);
  }

  /* ---------- sharing with a trusted contact ---------- */
  const chosen = () => S.contacts.find((c) => c.id === toId) || null;
  function renderPick() {
    const box = $('#emPick'); if (!loggedIn()) { box.innerHTML = ''; return; }
    if (!S.contacts.length) { box.innerHTML = `<p class="meta">${esc(t('em2_no_contacts_pick'))}</p>`; return; }
    if (!picked || !chosen()) { toId = (S.contacts.find((c) => c.is_primary) || S.contacts[0]).id; picked = false; } // follows the primary until the person chooses
    box.innerHTML = S.contacts.map((c) => `<label class="emc-pc"><input type="radio" name="emTo" value="${c.id}" ${c.id === toId ? 'checked' : ''} />
      <span class="emc-av" aria-hidden="true">${esc(initials(c.name))}</span><span class="emc-pc-t"><strong>${esc(c.name)}</strong><span>${esc(c.phone)}${c.relationship ? ' · ' + esc(c.relationship) : ''}</span>${c.is_primary ? `<span class="emc-tag">${esc(t('em2_primary'))}</span>` : ''}</span>
      <span class="emc-tick" aria-hidden="true">${ic('check')}</span><span class="sr">${esc(t('em2_sel_contact'))}</span></label>`).join('');
  }
  $('#emPick').onchange = (e) => { if (e.target.name === 'emTo') { toId = Number(e.target.value); picked = true; } };
  const waNumber = (p) => { let d = String(p).replace(/\D/g, ''); d = d.replace(/^00/, ''); if (!String(p).trim().startsWith('+')) { d = d.replace(/^0+/, ''); if (d.length === 10) d = '91' + d; } return d; };
  async function shareVia(kind) {
    const m = need(); if (!m) return;
    const c = chosen();
    if (kind !== 'native' && !c) { say('#emShareStatus', loggedIn() ? t('em2_need_contact') : t('em2_login_h')); if (!loggedIn()) $('#emLogin').focus(); return; }
    const ok = await IA.confirmDlg(kind === 'native' ? t('em2_confirm_any') : t('em2_confirm', { name: c.name })); if (!ok) return;
    let body = textOf(m), withLoc = false;
    if ($('#emLoc').checked) { const p = await position(30000); if (p) loc = { lat: p.latitude, lng: p.longitude }; if (loc) { body += `\n${t('em2_my_loc')}: ${mapLink()}`; withLoc = true; } else say('#emShareStatus', t('em2_loc_fail')); }
    const base = { message: body, language: langOf(m), contact_id: c ? c.id : undefined, with_location: withLoc };
    if (kind === 'native') {
      const r = await nativeShare(body); if (r === 'cancelled') return;
      say('#emShareStatus', t(r === 'copy' ? 'em2_share_copied' : 'em2_shared'));
      return record({ ...base, method: r === 'copy' ? 'copy' : 'share', status: r === 'copy' ? 'opened' : 'shared' });
    }
    const num = digits(c.phone), ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const url = kind === 'sms' ? `sms:${num}${ios ? '&' : '?'}body=${encodeURIComponent(body)}` : `https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(body)}`;
    record({ ...base, method: kind === 'sms' ? 'sms' : 'whatsapp', status: 'opened' }); // not awaited: opening the app must stay inside the tap
    say('#emShareStatus', t('em2_opened'));
    if (kind === 'sms') { const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; a.hidden = true; document.body.appendChild(a); a.click(); a.remove(); } // an anchor opens the SMS app without replacing this page
    else window.open(url, '_blank', 'noopener');
  }
  $('#emSms').onclick = () => shareVia('sms'); $('#emWa').onclick = () => shareVia('whatsapp'); $('#emNative').onclick = () => shareVia('native');
  $('#emLogin').onclick = () => IA.openAuth && IA.openAuth();

  /* ---------- activity ---------- */
  async function record(a) {
    if (!loggedIn()) return;
    try { const r = await api('/emergency/activity', { method: 'POST', body: a }); S.activity.unshift(r.activity); renderActivity(); } catch { /* history is a convenience; sharing must never fail because of it */ }
  }
  function renderActivity() {
    const ul = $('#emActList'), clr = $('#emClearAct');
    clr.hidden = !S.activity.length;
    if (!loggedIn()) { ul.innerHTML = `<li class="emc-empty">${ic('history')}<p>${esc(t('em2_empty_act_guest'))}</p></li>`; return; }
    if (!S.activity.length) { ul.innerHTML = `<li class="emc-empty">${ic('history')}<p>${esc(t('em2_empty_act'))}</p></li>`; return; }
    ul.innerHTML = S.activity.map((a) => `<li class="emc-act"><span class="emc-ico sm">${ic(a.method === 'sms' ? 'msg' : a.method === 'whatsapp' ? 'send' : a.method === 'copy' ? 'copy' : 'share')}</span>
      <div><p class="emc-act-m" lang="${a.language === 'ta' ? 'ta' : 'en'}">${esc(a.message)}</p>
      <p class="meta">${esc(t('em2_to'))}: ${esc(a.contact_name || t('em2_no_contact'))} · ${esc(when(a.created_at))}</p>
      <p class="emc-badges"><span class="emc-tag">${esc(t('em2_m_' + a.method))}</span>${a.with_location ? `<span class="emc-tag">${esc(t('em2_with_loc'))}</span>` : ''}<span class="emc-tag st-${esc(a.status)}">${esc(t('em2_st_' + a.status))}</span></p></div></li>`).join('');
  }
  $('#emClearAct').onclick = async () => {
    if (!(await IA.confirmDlg(t('em2_del_hist')))) return;
    try { await api('/emergency/activity', { method: 'DELETE' }); S.activity = []; renderActivity(); toast(t('em2_cleared')); } catch (e) { toast(e.message || t('em2_err_generic')); }
  };

  /* ---------- contacts ---------- */
  function renderContacts() {
    const ul = $('#emConList'), q = $('#emConQ').value.trim().toLowerCase();
    $('#emAddCon').hidden = !loggedIn(); $('#emConQ').closest('.field').hidden = !loggedIn() || !S.contacts.length;
    if (!loggedIn()) { ul.innerHTML = `<li class="emc-empty">${ic('lock')}<h3>${esc(t('em2_login_h'))}</h3><p>${esc(t('em2_empty_guest_p'))}</p><button type="button" class="btn solid" data-login>${esc(t('em2_login'))}</button></li>`; return; }
    if (S.failed) { ul.innerHTML = `<li class="emc-empty"><p>${esc(t('em2_load_fail'))}</p><button type="button" class="btn solid" data-retry>${esc(t('em2_retry'))}</button></li>`; return; }
    if (!S.loaded) { ul.innerHTML = `<li class="emc-empty"><p>${esc(t('em2_loading'))}</p></li>`; return; }
    if (!S.contacts.length) { ul.innerHTML = `<li class="emc-empty">${ic('users')}<h3>${esc(t('em2_empty_con_h'))}</h3><p>${esc(t('em2_empty_con_p'))}</p><button type="button" class="btn solid" data-add>${esc(t('em2_add_con'))}</button></li>`; return; }
    const list = S.contacts.filter((c) => !q || `${c.name} ${c.phone} ${c.relationship}`.toLowerCase().includes(q));
    if (!list.length) { ul.innerHTML = `<li class="emc-empty"><p>${esc(t('em2_search_none'))}</p></li>`; return; }
    ul.innerHTML = list.map((c) => `<li class="emc-con"><span class="emc-av lg" aria-hidden="true">${esc(initials(c.name))}</span>
      <div class="emc-con-t"><h3>${esc(c.name)}${c.is_primary ? ` <span class="emc-tag pri">${ic('star')}${esc(t('em2_primary'))}</span>` : ''}</h3><p><a href="tel:${esc(digits(c.phone))}">${esc(c.phone)}</a></p>${c.relationship ? `<p class="meta">${esc(c.relationship)}</p>` : ''}</div>
      <div class="emc-con-a"><a class="btn ghost" href="tel:${esc(digits(c.phone))}">${ic('phone')}<span>${esc(t('em2_call_c'))}</span><span class="sr"> ${esc(c.name)}</span></a>
      <button type="button" class="btn ghost" data-edit="${c.id}">${ic('pencil')}<span>${esc(t('em2_edit'))}</span><span class="sr"> ${esc(c.name)}</span></button>
      ${c.is_primary ? '' : `<button type="button" class="btn ghost" data-pri="${c.id}">${ic('star')}<span>${esc(t('em2_set_primary'))}</span><span class="sr"> ${esc(c.name)}</span></button>`}
      <button type="button" class="btn ghost emc-del" data-del="${c.id}">${ic('trash')}<span>${esc(t('em2_delete'))}</span><span class="sr"> ${esc(c.name)}</span></button></div></li>`).join('');
  }
  $('#emConQ').oninput = renderContacts;

  /* a small reusable modal form */
  function formDialog({ title, fields, saveLabel, onSave }) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog'); d.className = 'dlg emc-dlg'; d.setAttribute('aria-labelledby', 'emDlgT');
      d.innerHTML = `<form novalidate><h2 id="emDlgT">${esc(title)}</h2>${fields.map((f) => `<div class="field"><label for="emF_${f.name}">${esc(f.label)}</label>${f.area ? `<textarea id="emF_${f.name}" name="${f.name}" rows="3" maxlength="${f.max}" ${f.lang ? `lang="${f.lang}"` : ''} ${f.required ? 'required aria-required="true"' : ''}>${esc(f.value || '')}</textarea>` : `<input id="emF_${f.name}" name="${f.name}" maxlength="${f.max}" value="${esc(f.value || '')}" ${f.type ? `type="${f.type}" inputmode="${f.type}"` : ''} ${f.list ? 'list="emRelList"' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.required ? 'required aria-required="true"' : ''} autocomplete="off" />`}<p class="error" id="emE_${f.name}" role="alert"></p></div>`).join('')}
        <datalist id="emRelList">${['Mother', 'Father', 'Brother', 'Sister', 'Spouse', 'Friend', 'Carer', 'Neighbour', 'Doctor'].map((r) => `<option value="${r}"></option>`).join('')}</datalist>
        <p class="error" id="emE_form" role="alert"></p>
        <div class="btn-row"><button type="submit" class="btn solid large">${esc(saveLabel)}</button><button type="button" class="btn ghost large" data-cancel>${esc(t('em2_cancel'))}</button></div></form>`;
      document.body.appendChild(d);
      const form = d.querySelector('form'); let done = false;
      d.addEventListener('click', (e) => { if (e.target.closest('[data-cancel]')) d.close(); });
      d.addEventListener('close', () => { d.remove(); if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); resolve(done); });
      form.onsubmit = async (e) => {
        e.preventDefault(); const btn = form.querySelector('[type=submit]'); const v = {}; fields.forEach((f) => { v[f.name] = form[f.name].value.trim(); });
        $$('[id^=emE_]', d).forEach((p) => { p.textContent = ''; });
        const errs = fields.map((f) => [f, f.check ? f.check(v[f.name]) : '']).filter(([, m]) => m);
        if (errs.length) { errs.forEach(([f, m]) => { $(`#emE_${f.name}`, d).textContent = m; form[f.name].setAttribute('aria-invalid', 'true'); }); form[errs[0][0].name].focus(); return; }
        btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = t('em2_busy');
        try { await onSave(v); done = true; d.close(); }
        catch (err) { $('#emE_form', d).textContent = err.message || t('em2_err_generic'); btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = saveLabel; }
      };
      d.showModal(); const first = form.querySelector('input,textarea'); if (first) first.focus();
    });
  }
  const phoneCheck = (v) => (/^\+?[0-9 ()-]{7,18}$/.test(v) && (v.match(/\d/g) || []).length >= 7 ? '' : t('em2_err_phone'));
  async function contactDialog(c) {
    const edit = !!c;
    const ok = await formDialog({ title: t(edit ? 'em2_dlg_edit_con' : 'em2_dlg_new_con'), saveLabel: t('em2_save_con'),
      fields: [{ name: 'name', label: t('em2_full_name'), max: 60, value: c && c.name, required: true, check: (v) => (v ? '' : t('em2_err_name')) },
        { name: 'phone', label: t('em2_phone'), max: 20, type: 'tel', value: c && c.phone, required: true, check: phoneCheck },
        { name: 'relationship', label: t('em2_rel'), max: 30, value: c && c.relationship, list: true, ph: t('em2_rel_ph') }],
      onSave: (v) => api(edit ? `/emergency/contacts/${c.id}` : '/emergency/contacts', { method: edit ? 'PUT' : 'POST', body: v }) });
    if (ok) { toast(t('em2_saved')); await load(); }
  }
  $('#emAddCon').onclick = (e) => { lastFocus = e.currentTarget; contactDialog(); };
  $('#emConList').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; lastFocus = b;
    if (b.dataset.login !== undefined) return IA.openAuth && IA.openAuth();
    if (b.dataset.retry !== undefined) return load();
    if (b.dataset.add !== undefined) return contactDialog();
    const id = Number(b.dataset.edit || b.dataset.pri || b.dataset.del), c = S.contacts.find((x) => x.id === id); if (!c) return;
    if (b.dataset.edit) return contactDialog(c);
    try {
      if (b.dataset.pri) { await api(`/emergency/contacts/${id}/primary`, { method: 'POST' }); toast(t('em2_primary_set')); }
      else { if (!(await IA.confirmDlg(t('em2_del_con', { name: c.name })))) return; await api(`/emergency/contacts/${id}`, { method: 'DELETE' }); if (toId === id) toId = null; toast(t('em2_deleted')); }
      await load();
    } catch (err) { toast(err.message || t('em2_err_generic')); }
  };

  /* ---------- personal messages ---------- */
  function renderMine() {
    const ul = $('#emMyList'); $('#emAddMsg').hidden = !loggedIn();
    if (!loggedIn()) { ul.innerHTML = `<li class="emc-empty">${ic('lock')}<p>${esc(t('em2_empty_msg_guest'))}</p><button type="button" class="btn solid" data-login>${esc(t('em2_login'))}</button></li>`; return; }
    if (!S.loaded) { ul.innerHTML = `<li class="emc-empty"><p>${esc(S.failed ? t('em2_load_fail') : t('em2_loading'))}</p></li>`; return; }
    if (!S.messages.length) { ul.innerHTML = `<li class="emc-empty">${ic('msg')}<h3>${esc(t('em2_empty_msg_h'))}</h3><p>${esc(t('em2_empty_msg_p'))}</p><button type="button" class="btn solid" data-add>${esc(t('em2_add_msg'))}</button></li>`; return; }
    ul.innerHTML = S.messages.map((m) => `<li class="emc-mine"><div><p class="emc-mine-t" lang="en">${esc(m.text_en)}</p>${m.text_ta ? `<p class="emc-mine-t" lang="ta">${esc(m.text_ta)}</p>` : ''}</div>
      <div class="emc-con-a"><button type="button" class="btn solid" data-use="${m.id}">${esc(t('em2_use'))}<span class="sr"> ${esc(m.text_en)}</span></button>
      <button type="button" class="btn ghost" data-medit="${m.id}">${ic('pencil')}<span>${esc(t('em2_edit'))}</span><span class="sr"> ${esc(m.text_en)}</span></button>
      <button type="button" class="btn ghost emc-del" data-mdel="${m.id}">${ic('trash')}<span>${esc(t('em2_delete'))}</span><span class="sr"> ${esc(m.text_en)}</span></button></div></li>`).join('');
  }
  async function messageDialog(m) {
    const edit = !!m;
    const ok = await formDialog({ title: t(edit ? 'em2_dlg_edit_msg' : 'em2_dlg_new_msg'), saveLabel: t('em2_save_msg'),
      fields: [{ name: 'text_en', label: t('em2_msg_en'), max: 200, area: true, value: m && m.text_en, required: true, check: (v) => (v ? '' : t('em2_err_msg')) },
        { name: 'text_ta', label: t('em2_msg_ta'), max: 200, area: true, lang: 'ta', value: m && m.text_ta }],
      onSave: (v) => api(edit ? `/emergency/messages/${m.id}` : '/emergency/messages', { method: edit ? 'PUT' : 'POST', body: v }) });
    if (ok) { toast(t('em2_saved')); await load(); }
  }
  $('#emAddMsg').onclick = (e) => { lastFocus = e.currentTarget; messageDialog(); };
  $('#emMyList').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; lastFocus = b;
    if (b.dataset.login !== undefined) return IA.openAuth && IA.openAuth();
    if (b.dataset.add !== undefined) return messageDialog();
    const id = Number(b.dataset.use || b.dataset.medit || b.dataset.mdel), m = S.messages.find((x) => x.id === id); if (!m) return;
    if (b.dataset.use) return select('m:' + id, true);
    if (b.dataset.medit) return messageDialog(m);
    try { if (!(await IA.confirmDlg(t('em2_del_msg')))) return; await api(`/emergency/messages/${id}`, { method: 'DELETE' }); if (selKey === 'm:' + id) selKey = null; toast(t('em2_deleted')); await load(); } catch (err) { toast(err.message || t('em2_err_generic')); }
  };

  /* ---------- older on-device lists ---------- */
  const legacy = () => { const o = IA.store.get('ia_life', {}) || {}; return { contacts: Array.isArray(o.contacts) ? o.contacts : [], msgs: Array.isArray(o.msgs) ? o.msgs : [] }; };
  function renderImport() { const l = legacy(); $('#emImport').hidden = !(loggedIn() && S.loaded && (l.contacts.length || l.msgs.length)); }
  $('#emImportBtn').onclick = async () => {
    if (!(await IA.confirmDlg(t('em2_import_ask')))) return; const l = legacy();
    try {
      const r = await api('/emergency/import', { method: 'POST', body: { contacts: l.contacts.map((c) => ({ name: c.name, phone: c.phone })), messages: l.msgs } });
      const o = IA.store.get('ia_life', {}); o.contacts = []; o.msgs = []; IA.store.set('ia_life', o);
      toast(t('em2_imported', { c: r.contactsAdded, m: r.messagesAdded })); await load();
    } catch (err) { toast(err.message || t('em2_err_generic')); }
  };

  /* ---------- loading and page wiring ---------- */
  function renderAll() {
    $('#emGuest').hidden = loggedIn(); const sendOnly = $('#emSms'), wa = $('#emWa');
    [sendOnly, wa].forEach((b) => { b.disabled = !loggedIn() || !S.contacts.length; });
    renderCards(); renderWork(); renderPick(); renderContacts(); renderMine(); renderActivity(); renderImport();
  }
  let pending = null;
  function load() {
    if (!loggedIn()) { Object.assign(S, { contacts: [], messages: [], activity: [], loaded: false, failed: false }); toId = null; picked = false; renderAll(); return Promise.resolve(); }
    if (pending) return pending; // page entry and the sign-in event can both ask; only one request runs
    S.failed = false; if (!S.loaded) renderAll(); // keep the lists on screen while refreshing
    pending = (async () => {
      try { const r = await api('/emergency'); Object.assign(S, { contacts: r.contacts, messages: r.messages, activity: r.activity, limits: r.limits || S.limits, loaded: true }); }
      catch { S.failed = true; S.loaded = false; }
      pending = null; if (selKey && !selected()) selKey = null; renderAll();
    })();
    return pending;
  }
  function renderStatic() {
    $('#emHelp').innerHTML = HELP.map(([n, i, k]) => `<li><a class="emc-hl" href="tel:${n}"><span class="emc-ico sm">${ic(i)}</span><span><strong>${esc(n)}</strong><span>${esc(t(k))}</span></span><span class="sr"> ${esc(t('em2_call_n', { n }))}</span></a></li>`).join('');
  }
  function syncTools() { $('#emcBig').setAttribute('aria-pressed', String(IA.prefs.fontScale >= 1.4)); $('#emcHc').setAttribute('aria-pressed', String(!!IA.prefs.contrast)); }
  $('#emcBig').onclick = () => { IA.prefs.fontScale = IA.prefs.fontScale >= 1.4 ? 1 : 1.4; IA.savePrefs(); syncTools(); };
  $('#emcHc').onclick = () => { IA.prefs.contrast = !IA.prefs.contrast; IA.savePrefs(); syncTools(); };
  $('#emCards').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) select(b.dataset.k, true); };
  document.addEventListener('change', (e) => { if (e.target.name === 'emLang') { renderCards(); renderWork(); } });
  document.addEventListener('ia:prefs', syncTools);
  document.addEventListener('ia:lang', () => { if (IA.view === 'emergency') { renderStatic(); renderAll(); } });
  document.addEventListener('ia:auth', () => { if (IA.view === 'emergency') load(); });
  const enter = () => { renderStatic(); syncTools(); load(); };
  document.addEventListener('ia:view', (e) => { if (e.detail === 'emergency') enter(); });
  if (IA.view === 'emergency' || /^#\/emergency/.test(location.hash)) enter();
})();
