/* Speech tools, assistant text simplifier, image description, website checker, dashboard and profile.
   Runs after app.js and uses its bridge (window.IA). */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast, store } = IA;
  const I18N = window.I18N;
  const busy = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };
  const spinner = (msg) => `<span class="spin" aria-hidden="true"></span>${esc(msg)}`;
  async function copyText(text, ok) {
    try { await navigator.clipboard.writeText(text); toast(t(ok || 'copied')); }
    catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(t(ok || 'copied')); } catch { toast(t('copy_failed')); } ta.remove(); }
  }

  /* ================= text to speech page ================= */
  const voiceSel = $('#voiceSel');
  function fillVoices() {
    const all = IA.voices(), mine = IA.voicesForLang(), langName = I18N.langs[IA.prefs.lang];
    const opt = (v) => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`;
    voiceSel.innerHTML = `<option value="">${esc(t('voice_auto'))}</option>` +
      (mine.length ? `<optgroup label="${esc(langName)}">${mine.map(opt).join('')}</optgroup>` : '') +
      (all.length > mine.length ? `<optgroup label="${esc(t('voice_other'))}">${all.filter((v) => !mine.includes(v)).map(opt).join('')}</optgroup>` : '');
    const cur = IA.prefs.ttsVoice;
    voiceSel.value = mine.some((v) => v.voiceURI === cur) || all.some((v) => v.voiceURI === cur) ? cur : '';
    $('#voiceNote').textContent = !window.speechSynthesis ? t('toast_no_tts')
      : mine.length ? '' : t('voice_missing', { lang: langName });
    mirrorVoices();
  }
  const setVoice = $('#setVoice');
  const mirrorVoices = () => { setVoice.innerHTML = voiceSel.innerHTML; setVoice.value = voiceSel.value; };
  voiceSel.addEventListener('change', () => { IA.prefs.ttsVoice = voiceSel.value; IA.savePrefs(); mirrorVoices(); });
  setVoice.addEventListener('change', () => { IA.prefs.ttsVoice = setVoice.value; IA.savePrefs(); voiceSel.value = setVoice.value; });
  $('#setRate').addEventListener('input', (e) => { IA.prefs.ttsRate = +e.target.value; IA.savePrefs(); });
  $('#rateRange').addEventListener('input', (e) => { IA.prefs.ttsRate = +e.target.value; $('#rateOut').textContent = (+e.target.value).toFixed(1) + 'x'; IA.savePrefs(); });
  function syncRate() { const r = Number(IA.prefs.ttsRate); $('#rateRange').value = r; $('#rateOut').textContent = r.toFixed(1) + 'x'; $('#setRate').value = r; $('#setRateOut').textContent = r.toFixed(1) + 'x'; }
  $('#voiceTest').onclick = () => IA.speak(t('voice_sample'), t('voice_test'));
  $('#ttsPlay').onclick = () => { const v = $('#readText').value.trim(); if (!v) { $('#ttsStatus').textContent = t('tts_empty'); $('#readText').focus(); return; } IA.speak(v, t('tts_text')); };
  $('#ttsPause').onclick = IA.pauseSpeaking;
  $('#ttsResume').onclick = IA.resumeSpeaking;
  $('#ttsStop').onclick = IA.stopSpeaking;
  document.addEventListener('ia:tts', (e) => { $('#ttsStatus').textContent = e.detail === 'speaking' ? t('tts_reading') : e.detail === 'paused' ? t('tts_paused') : ''; });
  document.addEventListener('ia:voices', fillVoices);
  document.addEventListener('ia:lang', () => { fillVoices(); syncRate(); });
  document.addEventListener('ia:prefs', syncRate);
  fillVoices(); syncRate();

  /* ================= speech to text ================= */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micError = (code) => (code === 'not-allowed' || code === 'service-not-allowed' ? t('toast_mic') : code === 'language-not-supported' ? t('stt_lang_unsupported') : code === 'network' ? t('stt_network') : code === 'no-speech' ? '' : t('stt_error'));
  let dict = null, dictOn = false;
  function dictUI() {
    $('#dictBtn').setAttribute('aria-pressed', String(dictOn));
    $('#dictBtnText').textContent = t(dictOn ? 'dict_stop' : 'dict_start');
  }
  $('#dictBtn').onclick = () => {
    if (!SR) { $('#dictStatus').textContent = t('toast_no_voice'); return; }
    if (dictOn) { dict.stop(); return; }
    IA.stopCommands(); IA.stopSpeaking();
    dict = new SR(); dict.lang = IA.speechLang(); dict.continuous = true; dict.interimResults = true;
    const ta = $('#dictText');
    dict.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { const x = r[0].transcript.trim(); if (x) ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + x; } else interim += r[0].transcript;
      }
      $('#dictInterim').textContent = interim;
    };
    dict.onerror = (e) => { const m = micError(e.error); if (m) { $('#dictStatus').textContent = m; delete $('#dictStatus').dataset.live; $('#spStt').dataset.state = 'error'; } };
    dict.onend = () => { dictOn = false; $('#dictInterim').textContent = ''; dictUI(); if (!$('#dictStatus').textContent.length || $('#dictStatus').dataset.live) $('#dictStatus').textContent = t('dict_stopped'); delete $('#dictStatus').dataset.live; };
    try { dict.start(); dictOn = true; $('#dictStatus').textContent = t('dict_listening', { lang: I18N.langs[IA.prefs.lang] }); $('#dictStatus').dataset.live = '1'; }
    catch { $('#dictStatus').textContent = t('stt_error'); }
    dictUI();
  };
  $('#dictCopy').onclick = () => { const v = $('#dictText').value; v ? copyText(v) : toast(t('nothing_copy')); };
  $('#dictRead').onclick = () => { const v = $('#dictText').value.trim(); v ? IA.speak(v, t('dict_label')) : toast(t('nothing_copy')); };
  $('#dictAsk').onclick = () => { const v = $('#dictText').value.trim(); if (!v) return toast(t('nothing_copy')); IA.navigate('assistant'); IA.ask(v.slice(0, 1000)); };
  $('#dictClear').onclick = () => { $('#dictText').value = ''; $('#dictInterim').textContent = ''; $('#dictText').focus(); };

  let vs = null, vsQuery = '';
  const vsState = (st) => { const c = $('#spVs'); if (c) c.dataset.state = st; const b = $('#vsBtn'); b.setAttribute('aria-pressed', String(st === 'listening')); $('#vsBtnText').textContent = t(st === 'listening' ? 'sp2_vs_stop' : 'vs_btn'); };
  // Show the matching directory entries on this page (the assistant stays one button away)
  async function vsSearch(q) {
    vsQuery = q; $('#vsResultsBox').hidden = false; vsState('working');
    $('#vsResultsMsg').innerHTML = spinner(t('sp2_vs_searching')); $('#vsResults').innerHTML = '';
    try {
      const r = await api('/resources?q=' + encodeURIComponent(q.slice(0, 80)));
      const list = (r.resources || []).slice(0, 6);
      $('#vsResultsMsg').textContent = list.length ? t('sp2_vs_found', { n: r.resources.length, q }) : t('sp2_vs_nothing', { q });
      $('#vsResults').innerHTML = list.map((x) => `<li class="sp-res"><strong>${esc(x.title)}</strong>${x.provider ? `<span class="meta"> - ${esc(x.provider)}</span>` : ''}<p>${esc(String(x.description || '').slice(0, 140))}</p>${x.url && x.url !== '#' ? `<a class="btn sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(t('visit'))}<span class="sr"> ${esc(x.title)} ${esc(t('new_tab'))}</span></a>` : ''}</li>`).join('');
      vsState('done');
    } catch { $('#vsResultsMsg').textContent = t('sp2_vs_fail'); vsState('error'); }
  }
  $('#vsAssistant').onclick = () => { if (vsQuery) IA.searchDirectory(vsQuery); };
  $('#vsBtn').onclick = () => {
    if (!SR) { $('#vsHeard').textContent = t('toast_no_voice'); vsState('error'); return; }
    if (vs) { vs.stop(); return; }
    IA.stopCommands(); IA.stopSpeaking();
    vs = new SR(); vs.lang = IA.speechLang(); vs.continuous = false; vs.interimResults = true;
    $('#vsHeard').textContent = t('vs_listening'); vsState('listening');
    let final = '', failed = false;
    vs.onresult = (e) => { let txt = ''; for (let i = 0; i < e.results.length; i++) { txt += e.results[i][0].transcript; if (e.results[i].isFinal) final = txt; } $('#vsHeard').textContent = txt; };
    vs.onerror = (e) => { const m = micError(e.error); $('#vsHeard').textContent = m || t('vs_none'); failed = true; vsState(m ? 'error' : 'idle'); };
    vs.onend = () => { vs = null; if (final.trim()) vsSearch(final.trim()); else { if ($('#vsHeard').textContent === t('vs_listening')) $('#vsHeard').textContent = t('vs_none'); if (!failed) vsState('idle'); } };
    try { vs.start(); } catch { vs = null; $('#vsHeard').textContent = t('stt_error'); vsState('error'); }
  };

  /* ================= assistant: simplify text ================= */
  $('#simpIn').addEventListener('input', () => { $('#simpCount').textContent = $('#simpIn').value.length + ' / 4000'; });
  $('#simpGo').onclick = async () => {
    const text = $('#simpIn').value.trim(), btn = $('#simpGo');
    if (!text) { $('#simpStatus').textContent = t('simp_empty'); $('#simpIn').focus(); return; }
    busy(btn, true); $('#simpStatus').innerHTML = spinner(t('simp_working')); $('#simpOut').value = '';
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'simplify', message: text, lang: IA.prefs.lang } });
      $('#simpOut').value = r.reply; $('#simpStatus').textContent = r.note || t('simp_done');
    } catch (e) { $('#simpStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };
  $('#simpListen').onclick = () => { const v = $('#simpOut').value.trim(); v ? IA.speak(v, t('simp_out')) : toast(t('nothing_copy')); };
  $('#simpCopy').onclick = () => { const v = $('#simpOut').value; v ? copyText(v) : toast(t('nothing_copy')); };

  /* ================= image description ================= */
  let imgUrl = null, imgData = null, imgBusy = false;
  const IMG_OK = /^image\/(jpeg|png|webp|gif)$/, IMG_EXT = /\.(jpe?g|png|webp|gif)$/i, IMG_MAX = 15 * 1024 * 1024;
  function clearImage() {
    if (imgUrl) URL.revokeObjectURL(imgUrl); imgUrl = null; imgData = null;
    $('#imgFile').value = ''; $('#imgPrev').removeAttribute('src'); $('#imgPrevBox').hidden = true; $('#imgRemove').hidden = true;
    $('#imgOut').value = ''; $('#imgAgain').hidden = true; $('#imgProgWrap').hidden = true;
  }
  $('#imgFile').addEventListener('change', () => {
    const f = $('#imgFile').files[0], st = $('#imgStatus');
    if (imgUrl) URL.revokeObjectURL(imgUrl); imgUrl = null; imgData = null;
    $('#imgOut').value = ''; st.textContent = ''; $('#imgAgain').hidden = true;
    if (!f) { $('#imgPrevBox').hidden = true; $('#imgRemove').hidden = true; return; }
    // Check the file straight away so the error appears at the file, not after waiting.
    const okType = IMG_OK.test(f.type) || (!f.type && IMG_EXT.test(f.name));
    if (!okType) { clearImage(); st.textContent = t('img_type'); $('#imgFile').focus(); return; }
    if (f.size === 0) { clearImage(); st.textContent = t('img_empty'); $('#imgFile').focus(); return; }
    if (f.size > IMG_MAX) { clearImage(); st.textContent = t('img_big'); $('#imgFile').focus(); return; }
    imgUrl = URL.createObjectURL(f); $('#imgPrev').src = imgUrl; $('#imgPrevBox').hidden = false; $('#imgRemove').hidden = false;
    st.textContent = t('img_ready', { name: f.name });
  });
  $('#imgPrev').addEventListener('error', () => { if (imgUrl) { clearImage(); $('#imgStatus').textContent = t('img_decode'); } });
  $('#imgRemove').onclick = () => { clearImage(); $('#imgStatus').textContent = t('img_removed'); $('#imgFile').focus(); };
  // The picture is shrunk in the browser first (max 1600 px, JPEG): faster to send, and it removes hidden camera data.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => {
          if (!b) return reject(new Error('blob'));
          const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = () => reject(new Error('read')); r.readAsDataURL(b);
        }, 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
  // XMLHttpRequest (not fetch) because it can report how much of the upload has gone.
  function sendVision(body, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(); x.open('POST', '/api/vision'); x.setRequestHeader('Content-Type', 'application/json'); x.timeout = 60000;
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
      x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch { /* not JSON */ } if (x.status >= 200 && x.status < 300 && j) resolve(j); else reject(Object.assign(new Error((j && j.error) || t('img_fail')), { code: (j && j.code) || 'service' })); };
      x.onerror = () => reject(Object.assign(new Error(t('img_network')), { code: 'network' }));
      x.ontimeout = () => reject(Object.assign(new Error(t('img_timeout')), { code: 'timeout' }));
      x.send(JSON.stringify(body));
    });
  }
  async function describe(again) {
    if (imgBusy) return;
    const f = $('#imgFile').files[0], btn = $('#imgGo'), st = $('#imgStatus');
    if (!f) { st.textContent = t('img_none'); $('#imgFile').focus(); return; }
    if (!(IMG_OK.test(f.type) || (!f.type && IMG_EXT.test(f.name)))) { st.textContent = t('img_type'); return; }
    if (f.size > IMG_MAX) { st.textContent = t('img_big'); return; }
    imgBusy = true; busy(btn, true); $('#imgAgain').disabled = true; $('#imgOut').value = ''; st.innerHTML = spinner(t('img_working'));
    const wrap = $('#imgProgWrap'), prog = $('#imgProg');
    try {
      if (!imgData || !again) imgData = await shrink(f);
      wrap.hidden = false; prog.value = 0; $('#imgProgPct').textContent = '0%'; $('#imgProgLbl').textContent = t('img_progress');
      const r = await sendVision({ image: imgData, mime: 'image/jpeg', lang: IA.prefs.lang, detail: $('#imgDetail').value, again: !!again }, (p) => {
        prog.value = p; $('#imgProgPct').textContent = p + '%'; if (p >= 100) $('#imgProgLbl').textContent = t('img_waiting');
      });
      $('#imgOut').value = r.description; st.textContent = t('img_done'); $('#imgAgain').hidden = false;
      $('#imgOut').focus(); // moves a screen reader straight onto the new description
    } catch (err) {
      imgData = err.message === 'decode' ? null : imgData;
      st.textContent = err.message === 'decode' ? t('img_decode') : (err.message === 'read' || err.message === 'blob') ? t('img_decode') : err.message;
    } finally { wrap.hidden = true; busy(btn, false); $('#imgAgain').disabled = false; imgBusy = false; }
  }
  $('#imgForm').addEventListener('submit', (e) => { e.preventDefault(); describe(false); });
  $('#imgAgain').onclick = () => describe(true);
  $('#imgListen').onclick = () => { const v = $('#imgOut').value.trim(); v ? IA.speak(v, t('img_out')) : toast(t('nothing_copy')); };
  $('#imgCopy').onclick = () => { const v = $('#imgOut').value; v ? copyText(v) : toast(t('nothing_copy')); };

  /* ================= website accessibility checker ================= */
  let lastReport = null;
  const SEV = ['critical', 'serious', 'moderate', 'minor'];
  function reportText(r) {
    const lines = [`Inclusive Access - website accessibility report`, `Checked: ${r.target}`, `Score: ${r.score}/100 (${r.grade})`, `Issues: ${r.issueCount} (critical ${r.counts.critical}, serious ${r.counts.serious}, moderate ${r.counts.moderate}, minor ${r.counts.minor})`, ''];
    r.groups.forEach((g) => { lines.push(`[${g.severity.toUpperCase()}] ${g.title} - ${g.items.length} found (WCAG ${g.wcag})`, `  Fix: ${g.fix}`); g.items.slice(0, 5).forEach((i) => lines.push(`  - ${i.detail ? i.detail + ': ' : ''}${(i.element || '').replace(/\s+/g, ' ')}`)); lines.push(''); });
    lines.push(r.note);
    return lines.join('\n');
  }
  function renderReport(r) {
    const map = new Map();
    r.issues.forEach((i) => { if (!map.has(i.rule)) map.set(i.rule, { ...i, items: [] }); map.get(i.rule).items.push({ element: i.element, detail: i.detail }); });
    r.groups = [...map.values()];
    const C = 2 * Math.PI * 64, off = C * (1 - r.score / 100);
    const sev = SEV.map((s) => `<li class="sev">${esc(t('sev_' + s))}: ${r.counts[s]}</li>`).join('');
    const groups = r.groups.map((g) => `<details class="issue" data-sev="${g.severity}">
        <summary><span class="tag">${esc(t('sev_' + g.severity))}</span>${esc(g.title)} (${g.items.length})</summary>
        <div class="body"><p><strong>WCAG:</strong> ${esc(g.wcag)}</p><p><strong>${esc(t('chk_fix'))}</strong> ${esc(g.fix)}</p>
        ${g.items.slice(0, 5).map((i) => `${i.detail ? `<p>${esc(i.detail)}</p>` : ''}${i.element ? `<code>${esc(i.element)}</code>` : ''}`).join('')}
        ${g.items.length > 5 ? `<p class="hint">${esc(t('chk_more', { n: g.items.length - 5 }))}</p>` : ''}</div></details>`).join('');
    $('#chkOut').innerHTML = `<h2 id="chkResTitle">${esc(t('chk_result'))}</h2>
      <div class="score-row"><svg class="score-ring" viewBox="0 0 150 150" role="img" aria-label="${esc(t('chk_score_label', { n: r.score }))}"><circle class="bg" cx="75" cy="75" r="64"/><circle class="fg" cx="75" cy="75" r="64" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/><text x="75" y="75" text-anchor="middle" dominant-baseline="central">${r.score}</text></svg>
      <div><p class="lead small"><strong>${esc(t('chk_grade_' + r.grade.replace(' ', '_')))}</strong> - ${esc(t('chk_issues', { n: r.issueCount }))}</p><ul class="sev-list" aria-label="${esc(t('chk_by_sev'))}">${sev}</ul>
      <div class="btn-row"><button type="button" class="btn ghost" id="chkDl">${esc(t('chk_download'))}</button><button type="button" class="btn ghost" id="chkCopy">${esc(t('copy'))}</button></div></div></div>
      ${r.issueCount ? `<h3>${esc(t('chk_list'))}</h3><div>${groups}</div>` : `<p class="lead small">${esc(t('chk_none'))}</p>`}
      <p class="hint">${esc(r.note)}</p>`;
    $('#chkOut').hidden = false;
    $('#chkDl').onclick = () => { const b = new Blob([reportText(r)], { type: 'text/plain;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'accessibility-report.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('#chkCopy').onclick = () => copyText(reportText(r));
    lastReport = r;
  }
  $('#chkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = $('#chkFile').files[0], url = $('#chkUrl').value.trim(), btn = $('#chkGo'), st = $('#chkStatus');
    if (!file && !url) { st.textContent = t('chk_need'); $('#chkUrl').focus(); return; }
    let body, target, rawHtml = null;
    if (file) {
      if (file.size > 1_000_000) { st.textContent = t('chk_file_big'); return; }
      rawHtml = await file.text(); body = { html: rawHtml }; target = file.name;
    } else { body = { url, includeHtml: $('#chkDeep').checked }; target = url; }
    busy(btn, true); st.innerHTML = spinner(t('chk_working')); $('#chkOut').hidden = true; $('#chkDeepOut').hidden = true;
    try {
      const r = await api('/checker', { method: 'POST', body });
      r.target = r.url || target; renderReport(r);
      document.dispatchEvent(new CustomEvent('ia:checked', { detail: { report: r, html: rawHtml || r.html || null, deep: $('#chkDeep').checked, reportText } }));
      st.textContent = t('chk_done', { n: r.score });
      const hist = store.get('ia_checks', []); hist.unshift({ target: r.target, score: r.score, at: Date.now() }); store.set('ia_checks', hist.slice(0, 5));
      $('#chkOut').focus();
    } catch (err) { st.textContent = err.message; }
    finally { busy(btn, false); }
  });
  document.addEventListener('ia:lang', () => { if (lastReport && !$('#chkOut').hidden) renderReport(lastReport); });

  /* ================= settings page: where are settings saved? ================= */
  function syncNote() { const n = $('#syncNote'); if (n) n.textContent = t(IA.user ? 'sync_account' : 'sync_device'); }
  document.addEventListener('ia:prefs', syncNote); document.addEventListener('ia:auth', syncNote); syncNote();

  /* ================= dashboard + profile ================= */
  const fmtDate = (ms) => new Date(ms).toLocaleDateString(IA.prefs.lang === 'en' ? 'en-IN' : I18N.speech[IA.prefs.lang]);
  function renderDash() {
    const u = IA.user, p = IA.prefs;
    $('#dashGuest').hidden = !!u; $('#dashUser').hidden = !u;
    $('#dashLead').textContent = u ? t('dash_welcome', { name: u.name.split(' ')[0] }) : t('dash_guest_text');
    if (!u) return;
    $('#statSaved').textContent = IA.saved.length; $('#statLang').textContent = I18N.langs[p.lang];
    $('#statSize').textContent = Math.round(p.fontScale * 100) + '%'; $('#statTheme').textContent = t('theme_' + p.theme);
    const s = IA.saved.slice(0, 3);
    $('#dashSaved').innerHTML = s.length ? s.map((r) => `<li><strong>${esc(r.title)}</strong><br><span class="meta">${esc(r.provider)}</span></li>`).join('') : `<li>${esc(t('saved_none'))}</li>`;
    const c = store.get('ia_checks', []);
    $('#dashChecks').innerHTML = c.length ? c.map((x) => `<li><strong>${x.score}/100</strong> - ${esc(x.target)}<br><span class="meta">${esc(fmtDate(x.at))}</span></li>`).join('') : `<li>${esc(t('dash_no_checks'))}</li>`;
  }
  function renderProfile() {
    const u = IA.user, p = IA.prefs;
    $('#profGuest').hidden = !!u; $('#profUser').hidden = !u;
    if (!u) return;
    if (document.activeElement !== $('#pName')) $('#pName').value = u.name;
    $('#pEmail').value = u.email; $('#pRole').value = u.role || 'general';
    const rows = [['language', I18N.langs[p.lang]], ['text_size', Math.round(p.fontScale * 100) + '%'], ['lh_label', Number(p.lineHeight).toFixed(1)], ['theme_label', t('theme_' + p.theme)], ['cb_label', t('cb_' + (p.cb || 'none'))], ['contrast', t(p.contrast ? 'on' : 'off')], ['dyslexia', t(p.dyslexia ? 'on' : 'off')], ['motion', t(p.reduceMotion ? 'on' : 'off')], ['rate_label', Number(p.ttsRate).toFixed(1) + 'x']];
    $('#profPrefs').innerHTML = rows.map(([k, v]) => `<dt>${esc(t(k))}</dt><dd>${esc(v)}</dd>`).join('');
  }
  const refresh = () => { if (IA.view === 'dashboard') renderDash(); if (IA.view === 'profile') renderProfile(); };
  ['ia:view', 'ia:auth', 'ia:saved', 'ia:prefs', 'ia:lang'].forEach((ev) => document.addEventListener(ev, refresh));
  $('#dashLogin').onclick = $('#profLogin').onclick = () => IA.openAuth();
  $('#dashRegister').onclick = () => { IA.openAuth(); $('#authSwitch').click(); };
  $('#profForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const r = await api('/auth/profile', { method: 'PUT', body: { name: $('#pName').value, role: $('#pRole').value } }); IA.user = r.user; $('#pfStatus').textContent = t('prof_saved'); }
    catch (err) { $('#pfStatus').textContent = err.message; }
  });
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('#pwNew').value.length < 8) { $('#pwStatus').textContent = t('pw_short'); $('#pwNew').focus(); return; }
    try {
      const r = await api('/auth/password', { method: 'PUT', body: { current: $('#pwCur').value, password: $('#pwNew').value } });
      IA.setToken(r.token); $('#pwCur').value = ''; $('#pwNew').value = ''; $('#pwStatus').textContent = t('pw_changed');
    } catch (err) { $('#pwStatus').textContent = err.message; }
  });
})();
