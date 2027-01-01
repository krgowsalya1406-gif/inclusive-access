(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const I18N = window.I18N;

  /* ---------- helpers ---------- */
  const store = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } }
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
  let token = store.get('ia_token', null);
  let user = null;
  const savedIds = new Set();

  /* ---------- language ---------- */
  const detectLang = () => {
    const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return I18N[l] && l !== 'langs' && l !== 'speech' ? l : 'en';
  };
  const defaults = { fontScale: 1, lineHeight: 1.6, contrast: false, dyslexia: false, spacing: false, reduceMotion: false, theme: 'system', cb: 'none', ttsRate: 1, ttsVoice: '', autoRead: false, muteSounds: false, simpleMode: false, readingMode: 'normal', needs: [], letterSpacing: 0, bgColor: '', textColor: '', linkStyle: 'default', cursorSize: 'normal' };
  const storedPrefs = store.get('ia_prefs', {});
  let prefs = { ...defaults, lang: detectLang(), state: '', ...storedPrefs };
  if (storedPrefs.lineHeight === undefined && storedPrefs.spacing) prefs.lineHeight = 2; // older versions used one 'wide spacing' switch
  if (!I18N.langs[prefs.lang]) prefs.lang = 'en';

  const t = (key, vars = {}) => {
    const s = (I18N[prefs.lang] && I18N[prefs.lang][key]) ?? I18N.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : ''));
  };

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || t('err_generic'));
    if (res.headers.get('X-Offline-Fallback') === '1') data.offlineFallback = true;
    return data;
  }

  /* ---------- accessibility settings ---------- */
  const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  const resolvedTheme = () => (prefs.theme === 'dark' || (prefs.theme === 'system' && mqDark.matches) ? 'dark' : 'light');
  function applyPrefs() {
    root.style.setProperty('--fs', prefs.fontScale);
    root.style.setProperty('--lh', prefs.lineHeight);
    root.dataset.contrast = prefs.contrast ? 'high' : 'normal';
    root.dataset.dyslexia = prefs.dyslexia ? 'on' : 'off';
    root.dataset.motion = prefs.reduceMotion ? 'reduce' : 'auto';
    root.dataset.theme = resolvedTheme();
    root.dataset.cb = prefs.cb || 'none';
    const ls = +prefs.letterSpacing || (prefs.spacing ? 0.04 : 0);
    root.style.setProperty('--ls', ls + 'em'); root.dataset.spacing = ls > 0 ? 'wide' : 'normal';
    root.dataset.links = prefs.linkStyle || 'default';
    root.dataset.cursor = prefs.cursorSize || 'normal';
    // Custom colours from the Accessibility Passport (paused while high contrast is on, which has its own colours)
    const bg = /^#[0-9a-f]{6}$/i.test(prefs.bgColor) ? prefs.bgColor : '', fg = /^#[0-9a-f]{6}$/i.test(prefs.textColor) ? prefs.textColor : '';
    const custom = !prefs.contrast && (bg || fg);
    ['--paper', '--surface', '--tint', '--ink', '--muted'].forEach((v) => root.style.removeProperty(v));
    if (custom) {
      if (bg) { root.style.setProperty('--paper', bg); root.style.setProperty('--surface', bg); root.style.setProperty('--tint', fg ? `color-mix(in srgb, ${bg} 92%, ${fg})` : `color-mix(in srgb, ${bg} 94%, #808080)`); }
      if (fg) { root.style.setProperty('--ink', fg); root.style.setProperty('--muted', bg ? `color-mix(in srgb, ${fg} 80%, ${bg})` : fg); }
    }
    root.dataset.customColours = custom ? 'on' : 'off';
    root.dataset.simple = prefs.simpleMode ? 'on' : 'off';
    $('#sizeOut').textContent = Math.round(prefs.fontScale * 100) + '%';
    $('#optContrast').checked = prefs.contrast;
    $('#optDyslexia').checked = prefs.dyslexia;
    $('#optSpacing').checked = ls > 0;
    $('#optMotion').checked = prefs.reduceMotion;
    $('#optAutoRead').checked = !!prefs.autoRead; $('#optMute').checked = !!prefs.muteSounds;
    $('#lhRange').value = prefs.lineHeight; $('#lhOut').textContent = Number(prefs.lineHeight).toFixed(1);
    $$('input[name=theme]').forEach((r) => { r.checked = r.value === prefs.theme; });
    $('#cbSel').value = prefs.cb || 'none';
    const dark = resolvedTheme() === 'dark';
    $('#themeBtn use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
    $('#themeBtn').setAttribute('aria-label', t(dark ? 'theme_to_light' : 'theme_to_dark'));
    const meta = $('meta[name=theme-color]'); if (meta) meta.content = dark ? '#120e24' : '#5b3fd1';
    document.dispatchEvent(new CustomEvent('ia:prefs'));
  }
  mqDark.addEventListener('change', () => { if (prefs.theme === 'system') applyPrefs(); });
  let syncTimer;
  function savePrefs() {
    store.set('ia_prefs', prefs); applyPrefs();
    const saved = (state) => document.dispatchEvent(new CustomEvent('ia:prefsaved', { detail: state }));
    if (token) { saved('saving'); clearTimeout(syncTimer); syncTimer = setTimeout(() => api('/auth/preferences', { method: 'PUT', body: prefs }).then(() => saved('account')).catch(() => saved('error')), 600); } else saved('device');
  }
  const setSize = (delta) => { prefs.fontScale = Math.min(2, Math.max(0.8, +(prefs.fontScale + delta).toFixed(2))); savePrefs(); };
  $('#sizeUp').onclick = () => setSize(0.1);
  $('#sizeDown').onclick = () => setSize(-0.1);
  $('#optAutoRead').addEventListener('change', (e) => { prefs.autoRead = e.target.checked; savePrefs(); });
  $('#optMute').addEventListener('change', (e) => { prefs.muteSounds = e.target.checked; if (prefs.muteSounds) stopSpeaking(); savePrefs(); });
  [['#optContrast', 'contrast'], ['#optDyslexia', 'dyslexia'], ['#optSpacing', 'spacing'], ['#optMotion', 'reduceMotion']]
    .forEach(([sel, key]) => $(sel).addEventListener('change', (e) => { prefs[key] = e.target.checked; if (key === 'spacing') prefs.letterSpacing = e.target.checked ? Math.max(0.04, +prefs.letterSpacing || 0) : 0; savePrefs(); }));
  $('#lhRange').addEventListener('input', (e) => { prefs.lineHeight = +e.target.value; savePrefs(); });
  $$('input[name=theme]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { prefs.theme = r.value; savePrefs(); } }));
  $('#cbSel').addEventListener('change', (e) => { prefs.cb = e.target.value; savePrefs(); });
  $('#themeBtn').onclick = () => { prefs.theme = resolvedTheme() === 'dark' ? 'light' : 'dark'; savePrefs(); };
  if (window.matchMedia('(prefers-contrast: more)').matches && !store.get('ia_prefs', null)) prefs.contrast = true;
  applyPrefs();

  /* ---------- text to speech: play, pause, resume, stop, speed and voice ---------- */
  const synth = window.speechSynthesis;
  const speechLang = () => I18N.speech[prefs.lang] || 'en-IN';
  let voices = [];
  const loadVoices = () => { voices = synth ? synth.getVoices() : []; document.dispatchEvent(new CustomEvent('ia:voices')); };
  if (synth) { loadVoices(); if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices); }
  const voicesForLang = () => voices.filter((v) => v.lang.toLowerCase().startsWith(speechLang().slice(0, 2).toLowerCase()));
  function pickVoice(forLang) {
    if (!voices.length) loadVoices(); // some browsers fill the list late
    const lang = (forLang || speechLang()).toLowerCase(), base = lang.slice(0, 2);
    const chosen = prefs.ttsVoice && voices.find((v) => v.voiceURI === prefs.ttsVoice);
    if (chosen && chosen.lang.toLowerCase().startsWith(base)) return chosen;
    return voices.find((v) => v.lang.toLowerCase() === lang) || voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
  }
  // The text is read in short pieces. Pause stops after the current piece is cancelled and Resume starts that piece again,
  // which works the same in every browser (native pause is unreliable on some phones).
  const tts = { chunks: [], i: 0, state: 'idle', id: 0, label: '', lang: '' };
  function ttsUI() {
    const bar = $('#ttsBar'); bar.hidden = tts.state === 'idle';
    $('#barToggle').textContent = t(tts.state === 'paused' ? 'resume' : 'pause');
    $('#ttsBarText').textContent = t(tts.state === 'paused' ? 'tts_paused' : 'tts_reading') + (tts.label ? ': ' + tts.label : '');
    document.dispatchEvent(new CustomEvent('ia:tts', { detail: tts.state }));
  }
  // Tamil and Hindi are read by the site's voice service when the device has no voice for that language.
  let aiOn = false, clip = null; const clips = new Map();
  const langBase = (l) => String(l || '').slice(0, 2).toLowerCase();
  const remoteFor = (l) => { const b = langBase(l); return aiOn && (b === 'ta' || b === 'hi') && !voices.some((v) => v.lang.toLowerCase().startsWith(b)); };
  const haltClip = () => { if (clip) { clip.onended = clip.onerror = null; clip.pause(); clip = null; } };
  function getClip(text, l) {
    const k = l + '|' + text; if (!clips.has(k)) {
      if (clips.size > 12) clips.delete(clips.keys().next().value);
      clips.set(k, fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: l }) })
        .then((r) => { if (!r.ok) throw new Error('speak ' + r.status); return r.blob(); }).then((b) => URL.createObjectURL(b)));
      clips.get(k).catch(() => clips.delete(k));
    } return clips.get(k);
  }
  function playRemote(i) {
    const id = tts.id, l = langBase(tts.lang || speechLang());
    const fail = () => { if (id !== tts.id) return; tts.id++; tts.state = 'idle'; tts.chunks = []; haltClip(); ttsUI(); toast(t('tts_error')); };
    getClip(tts.chunks[i], l).then((url) => {
      if (id !== tts.id) return; haltClip(); clip = new Audio(url); clip.playbackRate = Math.min(2, Math.max(0.5, Number(prefs.ttsRate) || 1));
      clip.onended = () => { if (id === tts.id && tts.state === 'speaking') playFrom(i + 1); }; clip.onerror = fail;
      const p = clip.play(); if (p && p.catch) p.catch(fail);
      if (tts.chunks[i + 1]) getClip(tts.chunks[i + 1], l).catch(() => {});
    }).catch(fail);
  }
  function playFrom(i) {
    if (i >= tts.chunks.length) { tts.state = 'idle'; tts.chunks = []; return ttsUI(); }
    const id = tts.id; tts.i = i;
    if (tts.remote) return playRemote(i);
    const u = new SpeechSynthesisUtterance(tts.chunks[i]);
    u.lang = tts.lang || speechLang(); u.rate = Math.min(2, Math.max(0.5, Number(prefs.ttsRate) || 1));
    const v = pickVoice(tts.lang); if (v) u.voice = v;
    u.onend = () => { if (id === tts.id && tts.state === 'speaking') playFrom(i + 1); };
    u.onerror = (e) => {
      if (id !== tts.id || e.error === 'canceled' || e.error === 'interrupted') return;
      tts.id++; tts.state = 'idle'; tts.chunks = []; ttsUI(); toast(t('tts_error'));
    };
    synth.speak(u);
  }
  // lang (optional): 'en' | 'ta' | 'hi' reads the text in that language instead of the page language
  function speak(text, label = '', lang = '', quiet = false) {
    if (prefs.muteSounds) { if (!quiet) toast(t('toast_muted')); return; }
    const L = lang ? (I18N.speech[lang] || lang) : speechLang(), remote = remoteFor(L);
    if (!remote && (!synth || typeof SpeechSynthesisUtterance === 'undefined')) return toast(t('toast_no_tts'));
    const chunks = (String(text).replace(/\s+/g, ' ').trim().match(/.{1,220}(\s|$)/g) || []).map((c) => c.trim()).filter(Boolean);
    if (!chunks.length) return;
    if (synth) synth.cancel(); haltClip(); tts.remote = remote; tts.id++; tts.chunks = chunks; tts.state = 'speaking'; tts.label = label.slice(0, 40); tts.lang = lang ? (I18N.speech[lang] || lang) : '';
    ttsUI(); playFrom(0);
  }
  function pauseSpeaking() { if (tts.state !== 'speaking') return; tts.state = 'paused'; tts.id++; if (synth) synth.cancel(); haltClip(); ttsUI(); }
  function resumeSpeaking() { if (tts.state !== 'paused') return; tts.state = 'speaking'; tts.id++; ttsUI(); playFrom(tts.i); }
  function stopSpeaking() { if (!synth && !clip) return; tts.id++; tts.state = 'idle'; tts.chunks = []; if (synth) synth.cancel(); haltClip(); ttsUI(); }
  $('#readPageBtn').onclick = () => speak($('#main').innerText, t('read_page_label'));
  $('#barStop').onclick = stopSpeaking;
  $('#barToggle').onclick = () => (tts.state === 'paused' ? resumeSpeaking() : pauseSpeaking());

  /* ---------- directory ---------- */
  const state = { cat: '' };
  let lastResults = [];
  let savedCache = [];
  let states = [];

  function cardHTML(r) {
    const isSaved = savedIds.has(r.id);
    const link = r.url && r.url !== '#'
      ? `<a class="btn solid" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(t('visit'))}<span class="sr"> ${esc(t('new_tab'))}</span></a>` : '';
    const tags = r.tags.split(',').map((x) => `<span class="badge">${esc(t('t_' + x) === 't_' + x ? x : t('t_' + x))}</span>`).join('');
    const place = r.state && r.state !== 'All India' ? r.state : r.location;
    return `<li class="card" data-cat="${esc(r.category)}" data-url="${r.url && r.url !== "#" ? esc(r.url) : ""}">
      <p class="meta">${esc(t('c_' + r.category))} &middot; ${esc(r.provider)}</p>
      <h3>${esc(r.title)}</h3>
      <p>${esc(r.description)}</p>
      <div class="badges">${tags}<span class="badge">${esc(place)}</span><span class="badge">${esc(r.cost)}</span></div>
      <div class="actions no-print">${link}
        <button type="button" class="btn ghost" data-save="${r.id}" aria-pressed="${isSaved}">${esc(isSaved ? t('saved_btn') : t('save'))}<span class="sr"> ${esc(r.title)}</span></button>
        <button type="button" class="btn ghost" data-read="${r.id}">${esc(t('read_aloud'))}<span class="sr"> ${esc(r.title)}</span></button>
        <button type="button" class="btn ghost" data-share="${r.id}">${esc(t('share'))}<span class="sr"> ${esc(r.title)}</span></button>
      </div></li>`;
  }

  function renderResults() {
    if (!$('#results')) return;
    $('#results').innerHTML = lastResults.map(cardHTML).join('');
    $('#resultCount').textContent = lastResults.length === 1 ? t('results_one')
      : lastResults.length ? t('results_n', { n: lastResults.length }) : t('results_none');
  }
  function renderSaved() {
    document.dispatchEvent(new CustomEvent('ia:saved'));
    if (!$('#savedList')) return;
    if (!token) { $('#savedList').innerHTML = ''; $('#savedMsg').textContent = t('saved_login'); return; }
    $('#savedMsg').textContent = savedCache.length === 1 ? t('saved_one') : savedCache.length ? t('saved_n', { n: savedCache.length }) : t('saved_none');
    $('#savedList').innerHTML = savedCache.map(cardHTML).join('');
  }

  // Offline: the service worker returns the full cached list, so apply the same filters here
  function filterLocally(list) {
    const q = $('#q').value.trim().toLowerCase(), tag = $('#tag').value, st = $('#stateSel').value;
    return list.filter((r) =>
      (!state.cat || r.category === state.cat) &&
      (!tag || r.tags.split(',').includes(tag) || r.tags.includes('all')) &&
      (!st || r.state === st || r.state === 'All India') &&
      (!q || [r.title, r.description, r.provider].some((x) => x.toLowerCase().includes(q))));
  }

  async function loadResources() {
    if (!$('#results')) return;
    const p = new URLSearchParams();
    if (state.cat) p.set('category', state.cat);
    if ($('#tag').value) p.set('tag', $('#tag').value);
    if ($('#stateSel').value) p.set('state', $('#stateSel').value);
    if ($('#q').value.trim()) p.set('q', $('#q').value.trim());
    try {
      const data = await api('/resources?' + p);
      lastResults = data.offlineFallback ? filterLocally(data.resources) : data.resources;
      renderResults();
    } catch (e) { $('#resultCount').textContent = e.message; }
  }
  if ($('#searchForm')) {
    $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); loadResources(); });
    $('#tag').addEventListener('change', loadResources);
    $('#stateSel').addEventListener('change', () => { prefs.state = $('#stateSel').value; savePrefs(); loadResources(); });
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cat]'); if (!b) return;
      state.cat = b.dataset.cat;
      $$('#tabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      loadResources();
    });
  }
  async function loadStates() {
    if (!$('#stateSel')) return;
    try { states = (await api('/resources/states')).states; } catch { /* keep any earlier list */ }
    const sel = $('#stateSel');
    sel.innerHTML = `<option value="">${esc(t('state_all'))}</option>` + states.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    sel.value = states.includes(prefs.state) ? prefs.state : '';
  }

  async function toggleSave(id) {
    if (!token) { toast(t('toast_login_save')); return openAuth(); }
    const was = savedIds.has(id);
    try {
      await api('/saved/' + id, { method: was ? 'DELETE' : 'POST' });
      was ? savedIds.delete(id) : savedIds.add(id);
      toast(was ? t('toast_removed') : t('toast_saved'));
      renderResults(); loadSaved();
    } catch (e) { toast(e.message); }
  }

  /* share: native share sheet where available, otherwise WhatsApp */
  async function shareItem(item) {
    const url = item.url && item.url !== '#' ? item.url : location.origin;
    const text = t('share_text', { title: item.title, desc: item.description.slice(0, 160) });
    if (navigator.share) {
      try { await navigator.share({ title: item.title, text, url }); } catch { /* cancelled */ }
      return;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener');
  }

  document.addEventListener('click', (e) => {
    const find = (id) => [...lastResults, ...savedCache].find((x) => x.id === +id);
    const s = e.target.closest('[data-save]'); if (s) return toggleSave(+s.dataset.save);
    const r = e.target.closest('[data-read]');
    if (r) { const i = find(r.dataset.read); if (i) speak(`${i.title}. ${t('provided_by')} ${i.provider}. ${i.description}`, i.title); return; }
    const sh = e.target.closest('[data-share]');
    if (sh) { const i = find(sh.dataset.share); if (i) shareItem(i); return; }
    const pr = e.target.closest('[data-printlist]');
    if (pr) { document.body.dataset.print = pr.dataset.printlist; window.print(); }
  });
  window.addEventListener('afterprint', () => { delete document.body.dataset.print; });

  async function loadSaved() {
    if (!token) { savedCache = []; renderSaved(); return; }
    try {
      savedCache = (await api('/saved')).resources;
      savedIds.clear(); savedCache.forEach((r) => savedIds.add(r.id));
      renderSaved();
    } catch (e) { toast(e.message); }
  }

  /* ---------- assistant (the page itself lives in assistant.js) ---------- */
  const ask = (text) => (window.IAAssistant ? window.IAAssistant.ask(text) : undefined);
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) navigate(g.dataset.go); });

  /* ---------- auth ---------- */
  let mode = 'login';
  const dlg = $('#authDialog');
  let resetEnabled = false, resetToken = null;
  api('/auth/config').then((c) => { aiOn = !!c.aiEnabled; resetEnabled = !!c.resetEnabled; if (dlg.open) setMode(mode); }).catch(() => {});
  function setMode(m) {
    mode = m;
    const reg = m === 'register', forgot = m === 'forgot', reset = m === 'reset', login = m === 'login';
    $('#authTitle').textContent = t(reg ? 'auth_create' : forgot ? 'forgot_title' : reset ? 'reset_title' : 'auth_login');
    $('#authSubmit').textContent = t(reg ? 'auth_create' : forgot ? 'send_link' : reset ? 'set_password' : 'auth_login');
    $('#authSwitch').textContent = t(reg ? 'switch_have' : forgot || reset ? 'back_login' : 'switch_new');
    $('#nameField').hidden = !reg; $('#roleField').hidden = !reg; $('#aName').required = reg;
    $('#aEmail').closest('.field').hidden = reset; $('#aEmail').required = !reset;
    $('#aPass').closest('.field').hidden = forgot || reset; $('#aPass').required = reg || login;
    $('#newPassField').hidden = !reset; $('#aNewPass').required = reset;
    $('#aPass').autocomplete = reg ? 'new-password' : 'current-password';
    $('#authForgot').hidden = !(login && resetEnabled); $('#authForgot').textContent = t('forgot_link');
    $('#authError').textContent = ''; $('#authInfo').textContent = '';
  }
  function openAuth() { setMode('login'); dlg.showModal(); $('#aEmail').focus(); }
  $('#authSwitch').onclick = () => setMode(mode === 'login' ? 'register' : 'login');
  $('#authForgot').onclick = () => { setMode('forgot'); $('#aEmail').focus(); };
  $('#authCancel').onclick = () => dlg.close();
  // The e-mailed link looks like https://site/#reset=TOKEN
  const m = location.hash.match(/^#reset=([0-9a-f]{64})$/);
  if (m) { resetToken = m[1]; window.history.replaceState(null, '', location.pathname); setMode('reset'); dlg.showModal(); $('#aNewPass').focus(); }
  function adoptServerPrefs() {
    if (user && Object.keys(user.preferences).length) {
      prefs = { ...prefs, ...user.preferences };
      if (!I18N.langs[prefs.lang]) prefs.lang = 'en';
      store.set('ia_prefs', prefs); applyPrefs(); applyLang();
    }
  }
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (mode === 'forgot' || mode === 'reset') {
      try {
        if (mode === 'forgot') {
          await api('/auth/forgot', { method: 'POST', body: { email: $('#aEmail').value } });
          $('#authInfo').textContent = t('forgot_sent');
        } else {
          await api('/auth/reset', { method: 'POST', body: { token: resetToken, password: $('#aNewPass').value } });
          resetToken = null; $('#aNewPass').value = ''; setMode('login'); $('#authInfo').textContent = t('reset_done'); $('#aEmail').focus();
        }
      } catch (err) { $('#authError').textContent = err.message; }
      return;
    }
    try {
      const body = { email: $('#aEmail').value, password: $('#aPass').value };
      if (mode === 'register') { body.name = $('#aName').value; body.role = $('#aRole').value; }
      const data = await api('/auth/' + mode, { method: 'POST', body });
      token = data.token; store.set('ia_token', token); user = data.user;
      // a brand-new account takes this device's settings; an existing one brings its own
      if (mode === 'register') api('/auth/preferences', { method: 'PUT', body: prefs }).catch(() => {}); else adoptServerPrefs();
      dlg.close(); renderAuth(); loadSaved(); toast(t('toast_welcome', { name: user.name.split(' ')[0] }));
    } catch (err) { $('#authError').textContent = err.message; }
  });
  $('#authBtn').onclick = () => {
    if (!user) return openAuth();
    token = null; user = null; store.set('ia_token', null); savedIds.clear(); savedCache = [];
    renderAuth(); renderSaved(); loadResources(); toast(t('toast_out'));
  };
  function renderAuth() { $('#authBtn').textContent = t(user ? 'logout' : 'login'); renderSaved(); document.dispatchEvent(new CustomEvent('ia:auth')); }
  async function restoreSession() {
    if (!token) return;
    try { user = (await api('/auth/me')).user; adoptServerPrefs(); renderAuth(); await loadSaved(); }
    catch { token = null; store.set('ia_token', null); }
  }

  /* ---------- feedback ---------- */
  /* ---------- voice commands ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceBtn = $('#voiceBtn');
  let rec = null, listening = false, wantListening = false, quickEnds = 0, sessionStart = 0, voiceFatal = false;
  /* ---------- pages (hash routes like #/settings) and in-page anchors (#hub) ---------- */
  const VIEWS = ['home', 'tools', 'assistant', 'speech', 'settings', 'image', 'checker', 'profile', 'forms', 'reader', 'smart', 'bridge', 'passport', 'routes', 'activity', 'admin', 'emergency', 'planner', 'living', 'alerts', 'captions', 'schemes', 'notifications', 'learning', 'jobs'];
  let currentView = 'home';
  const viewTitle = (v) => (v === 'home' ? t('hero_title') : t('nav_' + v)) + ' - Inclusive Access';
  function showView(name) {
    if (!VIEWS.includes(name)) name = 'home';
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('#siteNav a[data-route]').forEach((a) => { if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    // Tools opened from the AI Tools page keep that menu entry highlighted
    if ($(`#view-tools a[data-route="${name}"]`) && !$(`#siteNav a[data-route="${name}"]`)) $('#siteNav a[data-route="tools"]').setAttribute('aria-current', 'true');
    const changed = currentView !== name; currentView = name;
    document.title = viewTitle(name);
    closeMenu();
    if (changed) document.dispatchEvent(new CustomEvent('ia:view', { detail: name }));
    if (changed && prefs.autoRead && !prefs.muteSounds) setTimeout(() => { if (currentView !== name) return; const v = $(`#view-${name}`); if (v) speak(v.innerText, viewTitle(name), '', true); }, 600);
  }
  const go = (id) => {
    const el = document.getElementById(id); if (!el) return;
    const v = el.closest('.view'); if (v && v.hidden) showView(v.dataset.view);
    closeMenu(); el.scrollIntoView(); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
  };
  function route() {
    const h = location.hash;
    const m = h.match(/^#\/([a-z]+)$/);
    if (m) {
      showView(m[1]); window.scrollTo(0, 0);
      const head = m[1] === 'home' ? $('#heroTitle') : $('#h-' + m[1]);
      if (head) { head.setAttribute('tabindex', '-1'); head.focus({ preventScroll: true }); }
    } else if (h.length > 1 && !/^#reset=/.test(h)) go(h.slice(1));
    else showView('home');
  }
  function navigate(target) {
    if (VIEWS.includes(target)) { const h = '#/' + target; if (location.hash === h) route(); else location.hash = h; }
    else go(target);
  }
  window.addEventListener('hashchange', route);
  /* ---- one hamburger button drives the one sidebar: collapse/expand rail on wide screens, overlay drawer on narrow ones ---- */
  const menuBtn = $('#menuBtn'), sidebar = $('#sidebar'), scrim = $('#scrim');
  const wide = matchMedia('(min-width: 1100px)');
  const isMini = () => root.dataset.nav === 'mini';
  const drawerOpen = () => sidebar.classList.contains('open');
  function syncMenu() {
    const open = wide.matches ? !isMini() : drawerOpen();
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.title = (t(wide.matches ? (open ? 'nav_collapse' : 'nav_expand') : (open ? 'menu_close' : 'menu_open')));
    $$('#siteNav a').forEach((a) => { const s = a.querySelector('span'); if (s && wide.matches && isMini()) a.setAttribute('title', s.textContent); else a.removeAttribute('title'); });
  }
  function setMini(on) { on ? root.dataset.nav = 'mini' : delete root.dataset.nav; store.set('ia_nav', on ? 'mini' : 'open'); syncMenu(); }
  let scrimTimer;
  function openMenu() {
    clearTimeout(scrimTimer); scrim.hidden = false; sidebar.classList.add('open'); root.classList.add('menu-open');
    requestAnimationFrame(() => scrim.classList.add('show')); syncMenu(); const first = $('#siteNav a'); if (first) first.focus({ preventScroll: true });
  }
  function closeMenu() {
    if (!drawerOpen() && scrim.hidden) return;
    sidebar.classList.remove('open'); scrim.classList.remove('show'); root.classList.remove('menu-open'); syncMenu();
    clearTimeout(scrimTimer); scrimTimer = setTimeout(() => { scrim.hidden = true; }, 260);
  }
  menuBtn.onclick = () => { if (wide.matches) setMini(!isMini()); else if (drawerOpen()) { closeMenu(); } else openMenu(); };
  scrim.onclick = () => { closeMenu(); menuBtn.focus(); };
  $('#siteNav').addEventListener('click', (e) => { if (e.target.closest('a') && !wide.matches) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (!drawerOpen() || wide.matches) return;
    if (e.key === 'Escape') { closeMenu(); menuBtn.focus(); return; }
    if (e.key === 'Tab') { const l = $$('#siteNav a').filter((a) => a.offsetParent !== null), f = l[0], z = l[l.length - 1]; if (e.shiftKey && document.activeElement === f) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); f.focus(); } }
  });
  wide.addEventListener('change', () => { if (wide.matches) { sidebar.classList.remove('open'); scrim.classList.remove('show'); scrim.hidden = true; root.classList.remove('menu-open'); } syncMenu(); });
  document.addEventListener('ia:lang', syncMenu);
  syncMenu();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-anim')));
  const catTab = (c) => navigate({ education: 'learning', employment: 'jobs', services: 'schemes', information: 'schemes' }[c]);

  // Spoken commands in Hindi and Tamil (same actions as the English list below). Native-speaker review recommended.
  const LOCAL_RULES = {
    hi: [
      [/शिक्षा|पढ़ाई|पढ़ाई|कोर्स/, () => catTab('education')],
      [/रोज़गार|रोजगार|नौकरी|काम/, () => catTab('employment')],
      [/सरकारी|योजना|सेवा/, () => catTab('services')],
      [/जानकारी|अधिकार/, () => catTab('information')],
      [/सहायक|असिस्टेंट|पूछ/, () => { go('assistant'); $('#chatInput').focus(); }],
      [/सहेज/, () => go('saved')],
      [/होम|ऊपर|शुरू/, () => go('top')],
      [/पेज.*पढ़|पढ़.*पेज|पढ़कर सुनाओ|पढ़ो/, () => $('#readPageBtn').click()],
      [/रुको|रुकिए|बंद करो|चुप/, stopSpeaking],
      [/बड़ा|बड़े|बढ़ाओ|ज़ूम इन/, () => setSize(0.1)],
      [/छोटा|छोटे|घटाओ|ज़ूम आउट/, () => setSize(-0.1)],
      [/कॉन्ट्रास्ट|कंट्रास्ट|विरोधाभास/, () => { prefs.contrast = !prefs.contrast; savePrefs(); }],
      [/सेटिंग/, () => navigate('settings')],
      [/चित्र|तस्वीर|फोटो/, () => navigate('image')],
      [/जाँच|जांच|चेकर/, () => navigate('checker')],
      [/आवाज़|आवाज|बोलने/, () => navigate('speech')],
      [/डार्क|अंधेरा/, () => { prefs.theme = 'dark'; savePrefs(); }]
    ],
    ta: [
      [/கல்வி|படிப்பு|பாடம்/, () => catTab('education')],
      [/வேலை|வேலைவாய்ப்பு/, () => catTab('employment')],
      [/அரசு|திட்டம்|சேவை/, () => catTab('services')],
      [/தகவல்|உரிமை/, () => catTab('information')],
      [/உதவியாளர்|கேள்/, () => { go('assistant'); $('#chatInput').focus(); }],
      [/சேமித்த|சேமி/, () => go('saved')],
      [/முகப்பு|மேலே/, () => go('top')],
      [/பக்கத்தைப் படி|பக்கத்தை படி|படித்துக் காட்டு|படி/, () => $('#readPageBtn').click()],
      [/நிறுத்து|அமைதி/, stopSpeaking],
      [/பெரிய|பெரிதாக்கு|அதிகரி/, () => setSize(0.1)],
      [/சிறிய|சிறிதாக்கு|குறை/, () => setSize(-0.1)],
      [/கான்ட்ராஸ்ட்|மாறுபாடு|வேறுபாடு/, () => { prefs.contrast = !prefs.contrast; savePrefs(); }],
      [/அமைப்பு|செட்டிங்/, () => navigate('settings')],
      [/படம்|புகைப்படம்/, () => navigate('image')],
      [/சரிபார்|செக்கர்/, () => navigate('checker')],
      [/குரல்|பேச்சு/, () => navigate('speech')],
      [/இருள்|டார்க்/, () => { prefs.theme = 'dark'; savePrefs(); }]
    ]
  };

  let heardTimer;
  function showHeard(msg) {
    const b = $('#heardBar'); b.textContent = msg; b.hidden = false;
    clearTimeout(heardTimer); heardTimer = setTimeout(() => { b.hidden = true; }, 7000);
  }
  // "open emergency centre", "go to form guardian": match what was said to a menu label (longest label wins)
  function routeByLabel(said) {
    said = said.replace(/\s+(page|section|screen)$/, '').trim();
    let best = null;
    $$('#siteNav a[data-route], #view-tools a[data-route]').forEach((a) => {
      const card = a.closest('.tool-card');
      const label = (card ? card.querySelector('h3') : a.querySelector('span') || a).textContent.trim().toLowerCase();
      if (label && said.includes(label) && (!best || label.length > best.len)) best = { route: a.dataset.route, len: label.length };
    });
    const alias = { tools: 'tools', 'all tools': 'tools', 'ai tools': 'tools', guardian: 'forms', 'wordly reader': 'reader', 'virtual alert': 'alerts', 'accessible route': 'routes', 'live caption': 'captions', 'emergency center': 'emergency', jobs: 'jobs', courses: 'learning', education: null, emergency: 'emergency', sos: 'emergency', notifications: 'notifications', schemes: 'schemes', 'government schemes': 'schemes', planner: 'planner', passport: 'passport', routes: 'routes', captions: 'captions', alerts: 'alerts' };
    return best ? best.route : (alias[said] || null);
  }
  function handleVoice(text) {
    text = text.toLowerCase().trim().replace(/[.,!?]+$/, '');
    const rules = [
      [/^(stop|turn off|switch off|end)\s+(listening|voice|voice commands?|the microphone|mic)$|^(stop listening|voice off)$/, () => stopVoice()],
      [/^(help|voice help|what can i say|show commands|list commands)$/, () => navigate('speech')],
      [/^(log ?in|sign ?in)$/, () => { if (user) toast(t('voice_already_in')); else $('#authBtn').click(); }],
      [/^scroll (down|up)$/, (m) => window.scrollBy({ top: (m[1] === 'down' ? 1 : -1) * Math.round(innerHeight * 0.8), behavior: 'smooth' })],
      [/^scroll to (the )?(top|bottom)$/, (m) => window.scrollTo({ top: m[2] === 'top' ? 0 : document.documentElement.scrollHeight, behavior: 'smooth' })],
      [/^(go )?back$/, () => history.back()],
      [/(go to|open|show|take me to)\s+(the\s+)?(.+)/, (m) => { const r = routeByLabel(m[3]); if (!r) return false; navigate(r); }],
      [/(go to|open|show)\s+(the\s+)?(settings|speech|image|picture|photo|checker|accessibility checker|profile)/, (m) => navigate({ picture: 'image', photo: 'image', 'accessibility checker': 'checker' }[m[3]] || m[3])],
      [/(dark|night) (mode|theme)/, () => { prefs.theme = 'dark'; savePrefs(); }],
      [/light (mode|theme)/, () => { prefs.theme = 'light'; savePrefs(); }],
      [/^(pause|pause reading)$/, pauseSpeaking],
      [/^(resume|continue|continue reading)$/, resumeSpeaking],
      [/(go to|open|show).*(education|learn|course)/, () => catTab('education')],
      [/(go to|open|show).*(employment|job|work)/, () => catTab('employment')],
      [/(go to|open|show).*(service|scheme|government)/, () => catTab('services')],
      [/(go to|open|show).*(information|rights)/, () => catTab('information')],
      [/(go to|open).*(assistant|chat|ask)/, () => { go('assistant'); $('#chatInput').focus(); }],
      [/(go to|open).*(saved)/, () => go('saved')],
      [/(go to|open).*(home|top)/, () => go('top')],
      [/read (the )?page|read aloud/, () => $('#readPageBtn').click()],
      [/stop|quiet|silence/, stopSpeaking],
      [/(bigger|larger|increase).*(text|font)|zoom in/, () => setSize(0.1)],
      [/(smaller|decrease|reduce).*(text|font)|zoom out/, () => setSize(-0.1)],
      [/contrast/, () => { prefs.contrast = !prefs.contrast; savePrefs(); }],
      [/^search (for )?(.+)/, (m) => { go('assistant'); ask(m[2]); }],
      [/^ask (.+)/, (m) => { go('assistant'); ask(m[1]); }]
    ];
    for (const [re, fn] of rules) { const m = text.match(re); if (m && fn(m) !== false) { showHeard(t('heard', { t: text })); return; } }
    // Hindi / Tamil: short phrases are commands; anything longer is a question for the assistant
    if (prefs.lang !== 'en') {
      if (text.split(/\s+/).length <= 5) {
        for (const [re, fn] of (LOCAL_RULES[prefs.lang] || [])) { const m = text.match(re); if (m) { fn(m); showHeard(t('heard', { t: text })); return; } }
      }
      go('assistant'); ask(text); return;
    }
    showHeard(t('not_understood', { t: text }));
  }
  function voiceLabel() { voiceBtn.textContent = t(listening ? 'voice_on' : 'voice'); }
  /* One status bar (always visible, even after scrolling) shows what the microphone is doing, with its own Stop button. */
  const voiceBar = $('#voiceBar'), voiceMsg = $('#voiceStatus');
  let voiceBarTimer;
  function voiceShow(msg, { live = false, keep = false } = {}) {
    clearTimeout(voiceBarTimer);
    voiceMsg.textContent = msg; voiceBar.hidden = false; voiceBar.dataset.live = live ? 'on' : 'off';
    $('#voiceStop').hidden = !wantListening;
    if (!keep && !wantListening) voiceBarTimer = setTimeout(() => { voiceBar.hidden = true; }, 7000);
  }
  function voiceSync() {
    listening = wantListening;
    voiceBtn.setAttribute('aria-pressed', String(listening)); voiceLabel();
  }
  const voiceErrorText = (code) => ({
    'not-allowed': t('voice_denied'), 'service-not-allowed': t('voice_denied'),
    'audio-capture': t('voice_nomic'), 'language-not-supported': t('stt_lang_unsupported'), network: t('stt_network')
  }[code] || t('stt_error'));
  function beginVoice() {
    const r = new SR(); rec = r; voiceFatal = false;
    r.lang = speechLang(); r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onstart = () => { sessionStart = Date.now(); voiceShow(t('voice_listening'), { live: true, keep: true }); };
    r.onresult = (e) => {
      quickEnds = 0; let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i], txt = res[0].transcript;
        if (res.isFinal) { if (txt.trim()) handleVoice(txt); } else interim += txt;
      }
      voiceShow(interim ? t('voice_hearing', { t: interim }) : t('voice_listening'), { live: true, keep: true });
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech') return;            // silence is normal; the session simply restarts
      voiceFatal = true; wantListening = false;        // everything else needs the user to act, so stop cleanly
      if (e.error !== 'aborted') { voiceShow(voiceErrorText(e.error), { keep: true }); toast(voiceErrorText(e.error)); }
    };
    r.onend = () => {
      if (rec === r) rec = null;
      if (wantListening && !voiceFatal) {              // browsers end continuous sessions after a pause: carry on listening
        quickEnds = Date.now() - sessionStart < 1500 ? quickEnds + 1 : 0;
        if (quickEnds < 5) { setTimeout(() => { if (wantListening && !rec) beginVoice(); }, 250); return; }
        wantListening = false; voiceShow(t('stt_error'), { keep: true });
      }
      voiceSync();
      if (!voiceBar.hidden && voiceBar.dataset.live === 'on') voiceShow(t('voice_off'));
    };
    try { r.start(); } catch { rec = null; wantListening = false; voiceSync(); voiceShow(t('stt_error'), { keep: true }); }
  }
  async function startVoice() {
    if (!SR) { voiceShow(t('toast_no_voice'), { keep: true }); toast(t('toast_no_voice')); return; }
    if (wantListening) return;
    try { // where the browser can tell us, don't start when the microphone is already blocked
      const perm = navigator.permissions && await navigator.permissions.query({ name: 'microphone' });
      if (perm && perm.state === 'denied') { voiceShow(t('voice_denied'), { keep: true }); toast(t('voice_denied')); return; }
    } catch { /* not supported: the browser will ask for permission when listening starts */ }
    stopSpeaking(); quickEnds = 0; wantListening = true; voiceSync();
    voiceShow(t('voice_starting'), { live: true, keep: true });
    beginVoice();
  }
  function stopVoice() {
    const was = wantListening;
    wantListening = false; voiceSync();
    if (rec) { try { rec.stop(); } catch { /* already stopped */ } }
    if (was) voiceShow(t('voice_off'));
  }
  voiceBtn.addEventListener('click', () => (wantListening ? stopVoice() : startVoice()));
  $('#voiceStop').addEventListener('click', stopVoice);

  /* ---------- apply language to the page ---------- */
  function applyLang() {
    root.lang = prefs.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    $$('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    $$('[data-i18n-alt]').forEach((el) => { el.setAttribute('alt', t(el.dataset.i18nAlt)); });
    const sel = $('#langSel');
    sel.innerHTML = Object.entries(I18N.langs).map(([k, v]) => `<option value="${k}" lang="${k}">${esc(v)}</option>`).join('');
    sel.value = prefs.lang;
    const sel2 = $('#langSel2'); sel2.innerHTML = sel.innerHTML; sel2.value = prefs.lang;
    voiceLabel(); setMode(mode); renderAuth(); renderResults(); loadStates();
    if (wantListening && rec) { const r = rec; r.onend = () => { if (rec === r) rec = null; if (wantListening) beginVoice(); }; try { r.stop(); } catch { /* ignore */ } }
    document.title = viewTitle(currentView);
    stopSpeaking(); applyPrefs();
    document.dispatchEvent(new CustomEvent('ia:lang'));
  }
  const changeLang = (e) => { prefs.lang = e.target.value; savePrefs(); applyLang(); };
  $('#langSel').addEventListener('change', changeLang);
  $('#langSel2').addEventListener('change', changeLang);

  /* quick actions on the landing page */
  $('.quick-card').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    ({ 'size-up': () => setSize(0.1), 'size-down': () => setSize(-0.1), theme: () => $('#themeBtn').click(),
      contrast: () => { prefs.contrast = !prefs.contrast; savePrefs(); }, voice: () => voiceBtn.click() })[b.dataset.act]();
  });

  /* ---------- offline + install (PWA) ---------- */
  const syncOnline = () => { $('#offlineBanner').hidden = navigator.onLine; };
  window.addEventListener('online', () => { syncOnline(); loadResources(); });
  window.addEventListener('offline', syncOnline);
  syncOnline();

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('#installBtn').hidden = false; });
  $('#installBtn').onclick = async () => { if (!installEvent) return; installEvent.prompt(); await installEvent.userChoice; installEvent = null; $('#installBtn').hidden = true; };
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; });
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

  /* ---------- init ---------- */
  applyLang();
  route();
  restoreSession().finally(loadResources);

  /* ---------- bridge for tools.js (the newer pages) ---------- */
  window.IA = {
    $, $$, esc, t, api, toast, store, navigate, go, ask, openAuth, speak, pauseSpeaking, resumeSpeaking, stopSpeaking, tts,
    get prefs() { return prefs; }, savePrefs, speechLang, voices: () => voices, voicesForLang, remoteVoice: (l) => remoteFor(l), pickVoice,
    get user() { return user; }, set user(u) { user = u; renderAuth(); }, get token() { return token; },
    setToken(tk) { token = tk; store.set('ia_token', tk); },
    get saved() { return savedCache; }, get view() { return currentView; }, loadResources,
    searchDirectory(q) { navigate('assistant'); ask(q); },
    stopCommands() { if (wantListening) stopVoice(); }, showHeard, handleVoice, get listening() { return listening; },
    syncPrefsNow: () => (token ? api('/auth/preferences', { method: 'PUT', body: prefs }) : Promise.resolve())
  };
  document.dispatchEvent(new CustomEvent('ia:ready'));
})();
