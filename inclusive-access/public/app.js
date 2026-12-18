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
  const defaults = { fontScale: 1, contrast: false, dyslexia: false, spacing: false, reduceMotion: false };
  let prefs = { ...defaults, lang: detectLang(), state: '', ...store.get('ia_prefs', {}) };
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
  function applyPrefs() {
    root.style.setProperty('--fs', prefs.fontScale);
    root.dataset.contrast = prefs.contrast ? 'high' : 'normal';
    root.dataset.dyslexia = prefs.dyslexia ? 'on' : 'off';
    root.dataset.spacing = prefs.spacing ? 'wide' : 'normal';
    root.dataset.motion = prefs.reduceMotion ? 'reduce' : 'auto';
    $('#sizeOut').textContent = Math.round(prefs.fontScale * 100) + '%';
    $('#optContrast').checked = prefs.contrast;
    $('#optDyslexia').checked = prefs.dyslexia;
    $('#optSpacing').checked = prefs.spacing;
    $('#optMotion').checked = prefs.reduceMotion;
  }
  let syncTimer;
  function savePrefs() {
    store.set('ia_prefs', prefs); applyPrefs();
    if (token) { clearTimeout(syncTimer); syncTimer = setTimeout(() => api('/auth/preferences', { method: 'PUT', body: prefs }).catch(() => {}), 600); }
  }
  const setSize = (delta) => { prefs.fontScale = Math.min(2, Math.max(0.8, +(prefs.fontScale + delta).toFixed(2))); savePrefs(); };
  $('#sizeUp').onclick = () => setSize(0.1);
  $('#sizeDown').onclick = () => setSize(-0.1);
  [['#optContrast', 'contrast'], ['#optDyslexia', 'dyslexia'], ['#optSpacing', 'spacing'], ['#optMotion', 'reduceMotion']]
    .forEach(([sel, key]) => $(sel).addEventListener('change', (e) => { prefs[key] = e.target.checked; savePrefs(); }));
  $('#resetA11y').onclick = () => { prefs = { ...defaults, lang: prefs.lang, state: prefs.state }; savePrefs(); toast(t('reset_done')); };
  if (window.matchMedia('(prefers-contrast: more)').matches && !store.get('ia_prefs', null)) prefs.contrast = true;
  applyPrefs();

  /* ---------- text to speech (in the chosen language) ---------- */
  const synth = window.speechSynthesis;
  const speechLang = () => I18N.speech[prefs.lang] || 'en-IN';
  function speak(text) {
    if (!synth) return toast(t('toast_no_tts'));
    synth.cancel();
    const chunks = text.replace(/\s+/g, ' ').match(/.{1,220}(\s|$)/g) || [];
    chunks.forEach((c) => { const u = new SpeechSynthesisUtterance(c.trim()); u.lang = speechLang(); synth.speak(u); });
  }
  const stopSpeaking = () => synth && synth.cancel();
  $('#readPageBtn').onclick = () => speak($('#main').innerText);
  $('#readSelBtn').onclick = () => {
    const sel = String(window.getSelection()).trim();
    sel ? speak(sel) : toast(t('toast_select'));
  };
  $('#stopBtn').onclick = stopSpeaking;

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
    $('#results').innerHTML = lastResults.map(cardHTML).join('');
    $('#resultCount').textContent = lastResults.length === 1 ? t('results_one')
      : lastResults.length ? t('results_n', { n: lastResults.length }) : t('results_none');
  }
  function renderSaved() {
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
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); loadResources(); });
  $('#tag').addEventListener('change', loadResources);
  $('#stateSel').addEventListener('change', () => { prefs.state = $('#stateSel').value; savePrefs(); loadResources(); });
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat;
    $$('#tabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    loadResources();
  });

  async function loadStates() {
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
    if (r) { const i = find(r.dataset.read); if (i) speak(`${i.title}. ${t('provided_by')} ${i.provider}. ${i.description}`); return; }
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
    } catch (e) { $('#savedMsg').textContent = e.message; }
  }

  /* ---------- assistant ---------- */
  const history = [];
  function addMsg(text, who) {
    const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text;
    $('#chatLog').appendChild(d); $('#chatLog').scrollTop = 1e6; return d;
  }
  const hello = addMsg(t('hello'), 'bot');
  async function ask(text) {
    addMsg(text, 'me'); history.push({ role: 'user', text });
    const wait = addMsg(t('thinking'), 'bot');
    try {
      const { reply } = await api('/ai/chat', { method: 'POST', body: { message: text, history: history.slice(0, -1), lang: prefs.lang } });
      wait.textContent = reply; history.push({ role: 'model', text: reply });
    } catch (e) { wait.textContent = e.message; }
  }
  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = $('#chatInput').value.trim(); if (!v) return;
    $('#chatInput').value = ''; ask(v);
  });

  /* ---------- auth ---------- */
  let mode = 'login';
  const dlg = $('#authDialog');
  let resetEnabled = false, resetToken = null;
  api('/auth/config').then((c) => { resetEnabled = !!c.resetEnabled; if (dlg.open) setMode(mode); }).catch(() => {});
  function setMode(m) {
    mode = m;
    const reg = m === 'register', forgot = m === 'forgot', reset = m === 'reset', login = m === 'login';
    $('#authTitle').textContent = t(reg ? 'auth_create' : forgot ? 'forgot_title' : reset ? 'reset_title' : 'auth_login');
    $('#authSubmit').textContent = t(reg ? 'auth_create' : forgot ? 'send_link' : reset ? 'set_password' : 'auth_login');
    $('#authSwitch').textContent = t(reg ? 'switch_have' : forgot || reset ? 'back_login' : 'switch_new');
    $('#nameField').hidden = !reg; $('#aName').required = reg;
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
      if (mode === 'register') body.name = $('#aName').value;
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
  function renderAuth() { $('#authBtn').textContent = t(user ? 'logout' : 'login'); renderSaved(); }
  async function restoreSession() {
    if (!token) return;
    try { user = (await api('/auth/me')).user; adoptServerPrefs(); renderAuth(); await loadSaved(); }
    catch { token = null; store.set('ia_token', null); }
  }

  /* ---------- feedback ---------- */
  $('#fbForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/feedback', { method: 'POST', body: { message: $('#fbMsg').value, contact: $('#fbContact').value } });
      $('#fbStatus').textContent = t('fb_thanks'); $('#fbForm').reset();
    } catch (err) { $('#fbStatus').textContent = err.message; }
  });

  /* ---------- voice commands ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceBtn = $('#voiceBtn');
  let rec = null, listening = false;
  const go = (id) => { const el = document.getElementById(id); if (el) { el.scrollIntoView(); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } };
  const catTab = (c) => { go('hub'); $(`#tabs [data-cat="${c}"]`).click(); };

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
      [/कॉन्ट्रास्ट|कंट्रास्ट|विरोधाभास/, () => { prefs.contrast = !prefs.contrast; savePrefs(); }]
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
      [/கான்ட்ராஸ்ட்|மாறுபாடு|வேறுபாடு/, () => { prefs.contrast = !prefs.contrast; savePrefs(); }]
    ]
  };

  function handleVoice(text) {
    text = text.toLowerCase().trim();
    const rules = [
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
      [/^search (for )?(.+)/, (m) => { go('hub'); $('#q').value = m[2]; loadResources(); }],
      [/^ask (.+)/, (m) => { go('assistant'); ask(m[1]); }]
    ];
    for (const [re, fn] of rules) { const m = text.match(re); if (m) { fn(m); toast(t('heard', { t: text })); return; } }
    // Hindi / Tamil: short phrases are commands; anything longer is a question for the assistant
    if (prefs.lang !== 'en') {
      if (text.split(/\s+/).length <= 5) {
        for (const [re, fn] of (LOCAL_RULES[prefs.lang] || [])) { const m = text.match(re); if (m) { fn(m); toast(t('heard', { t: text })); return; } }
      }
      go('assistant'); ask(text); return;
    }
    toast(t('not_understood', { t: text }));
  }
  function voiceLabel() { voiceBtn.textContent = t(listening ? 'voice_on' : 'voice'); }
  voiceBtn.addEventListener('click', () => {
    if (!SR) return toast(t('toast_no_voice'));
    if (listening) { rec.stop(); return; }
    rec = new SR(); rec.lang = speechLang(); rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e) => handleVoice(e.results[e.results.length - 1][0].transcript);
    rec.onend = () => { listening = false; voiceBtn.setAttribute('aria-pressed', 'false'); voiceLabel(); };
    rec.onerror = () => toast(t('toast_mic'));
    rec.start(); listening = true; voiceBtn.setAttribute('aria-pressed', 'true'); voiceLabel();
  });

  /* ---------- apply language to the page ---------- */
  function applyLang() {
    root.lang = prefs.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    $$('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    const sel = $('#langSel');
    sel.innerHTML = Object.entries(I18N.langs).map(([k, v]) => `<option value="${k}" lang="${k}">${esc(v)}</option>`).join('');
    sel.value = prefs.lang;
    if (!history.length) hello.textContent = t('hello');
    voiceLabel(); setMode(mode); renderAuth(); renderResults(); loadStates();
    document.title = t('hero_title') + ' - Inclusive Access';
    stopSpeaking();
  }
  $('#langSel').addEventListener('change', (e) => { prefs.lang = e.target.value; savePrefs(); applyLang(); });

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
  restoreSession().finally(loadResources);
})();
