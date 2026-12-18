(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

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

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.');
    return data;
  }

  /* ---------- accessibility settings ---------- */
  const defaults = { fontScale: 1, contrast: false, dyslexia: false, spacing: false, reduceMotion: false };
  let prefs = { ...defaults, ...store.get('ia_prefs', {}) };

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
  $('#resetA11y').onclick = () => { prefs = { ...defaults }; savePrefs(); toast('Settings reset'); };
  if (window.matchMedia('(prefers-contrast: more)').matches && !store.get('ia_prefs', null)) prefs.contrast = true;
  applyPrefs();

  /* ---------- text to speech ---------- */
  const synth = window.speechSynthesis;
  function speak(text) {
    if (!synth) return toast('Reading aloud is not supported in this browser.');
    synth.cancel();
    const chunks = text.replace(/\s+/g, ' ').match(/.{1,220}(\s|$)/g) || [];
    chunks.forEach((c) => { const u = new SpeechSynthesisUtterance(c.trim()); u.lang = 'en-IN'; synth.speak(u); });
  }
  const stopSpeaking = () => synth && synth.cancel();
  $('#readPageBtn').onclick = () => speak($('#main').innerText);
  $('#readSelBtn').onclick = () => {
    const sel = String(window.getSelection()).trim();
    sel ? speak(sel) : toast('Select some text first, then press this button.');
  };
  $('#stopBtn').onclick = stopSpeaking;

  /* ---------- directory ---------- */
  const state = { cat: '' };
  const LABEL = { education: 'Education', employment: 'Employment', services: 'Government service', information: 'Information' };
  const TAGNAME = { visual: 'Vision', hearing: 'Hearing', mobility: 'Mobility', cognitive: 'Learning', speech: 'Speech', all: 'Everyone' };

  function cardHTML(r) {
    const isSaved = savedIds.has(r.id);
    const link = r.url && r.url !== '#' ? `<a class="btn solid" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Visit website<span class="sr"> (opens in a new tab)</span></a>` : '';
    const tags = r.tags.split(',').map((t) => `<span class="badge">${esc(TAGNAME[t] || t)}</span>`).join('');
    return `<li class="card" data-cat="${esc(r.category)}">
      <p class="meta">${esc(LABEL[r.category])} &middot; ${esc(r.provider)}</p>
      <h3>${esc(r.title)}</h3>
      <p>${esc(r.description)}</p>
      <div class="badges">${tags}<span class="badge">${esc(r.location)}</span><span class="badge">${esc(r.cost)}</span></div>
      <div class="actions">${link}
        <button type="button" class="btn ghost" data-save="${r.id}" aria-pressed="${isSaved}">${isSaved ? 'Saved' : 'Save'}<span class="sr"> ${esc(r.title)}</span></button>
        <button type="button" class="btn ghost" data-read="${r.id}">Read aloud<span class="sr"> ${esc(r.title)}</span></button>
      </div></li>`;
  }

  let lastResults = [];
  async function loadResources() {
    const p = new URLSearchParams();
    if (state.cat) p.set('category', state.cat);
    if ($('#tag').value) p.set('tag', $('#tag').value);
    if ($('#q').value.trim()) p.set('q', $('#q').value.trim());
    try {
      const { resources } = await api('/resources?' + p);
      lastResults = resources;
      $('#results').innerHTML = resources.map(cardHTML).join('');
      $('#resultCount').textContent = resources.length
        ? `${resources.length} result${resources.length === 1 ? '' : 's'} found.`
        : 'No results. Try fewer words or choose "All" and "Any".';
    } catch (e) { $('#resultCount').textContent = e.message; }
  }
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); loadResources(); });
  $('#tag').addEventListener('change', loadResources);
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat;
    $$('#tabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    loadResources();
  });

  async function toggleSave(id, btn) {
    if (!token) { toast('Please log in to save resources.'); return openAuth(); }
    const was = savedIds.has(id);
    try {
      await api('/saved/' + id, { method: was ? 'DELETE' : 'POST' });
      was ? savedIds.delete(id) : savedIds.add(id);
      toast(was ? 'Removed from saved' : 'Saved');
      loadResources(); loadSaved();
    } catch (e) { toast(e.message); }
  }
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-save]'); if (s) return toggleSave(+s.dataset.save, s);
    const r = e.target.closest('[data-read]');
    if (r) {
      const item = [...lastResults, ...savedCache].find((x) => x.id === +r.dataset.read);
      if (item) speak(`${item.title}. Provided by ${item.provider}. ${item.description}`);
    }
  });

  let savedCache = [];
  async function loadSaved() {
    if (!token) { $('#savedList').innerHTML = ''; return; }
    try {
      const { resources } = await api('/saved');
      savedCache = resources; savedIds.clear(); resources.forEach((r) => savedIds.add(r.id));
      $('#savedMsg').textContent = resources.length ? `You have ${resources.length} saved resource${resources.length === 1 ? '' : 's'}.` : 'Nothing saved yet. Use the Save button on any result.';
      $('#savedList').innerHTML = resources.map(cardHTML).join('');
    } catch (e) { $('#savedMsg').textContent = e.message; }
  }

  /* ---------- assistant ---------- */
  const history = [];
  function addMsg(text, who) {
    const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text;
    $('#chatLog').appendChild(d); $('#chatLog').scrollTop = 1e6; return d;
  }
  addMsg('Hello! I can help you find courses, jobs, government schemes and rights information. What do you need today?', 'bot');
  async function ask(text) {
    addMsg(text, 'me'); history.push({ role: 'user', text });
    const wait = addMsg('Thinking...', 'bot');
    try {
      const { reply } = await api('/ai/chat', { method: 'POST', body: { message: text, history: history.slice(0, -1) } });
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
  function setMode(m) {
    mode = m; const reg = m === 'register';
    $('#authTitle').textContent = reg ? 'Create account' : 'Log in';
    $('#authSubmit').textContent = reg ? 'Create account' : 'Log in';
    $('#authSwitch').textContent = reg ? 'Already have an account? Log in' : 'New here? Create an account';
    $('#nameField').hidden = !reg; $('#aName').required = reg;
    $('#aPass').autocomplete = reg ? 'new-password' : 'current-password';
    $('#authError').textContent = '';
  }
  function openAuth() { setMode('login'); dlg.showModal(); $('#aEmail').focus(); }
  $('#authSwitch').onclick = () => setMode(mode === 'login' ? 'register' : 'login');
  $('#authCancel').onclick = () => dlg.close();
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const body = { email: $('#aEmail').value, password: $('#aPass').value };
      if (mode === 'register') body.name = $('#aName').value;
      const data = await api('/auth/' + mode, { method: 'POST', body });
      token = data.token; store.set('ia_token', token); user = data.user;
      if (Object.keys(user.preferences).length) { prefs = { ...prefs, ...user.preferences }; store.set('ia_prefs', prefs); applyPrefs(); }
      dlg.close(); renderAuth(); loadSaved(); toast('Welcome, ' + user.name.split(' ')[0]);
    } catch (err) { $('#authError').textContent = err.message; }
  });
  $('#authBtn').onclick = () => {
    if (!user) return openAuth();
    token = null; user = null; store.set('ia_token', null); savedIds.clear(); savedCache = [];
    renderAuth(); loadSaved(); loadResources(); toast('You are logged out.');
  };
  function renderAuth() {
    $('#authBtn').textContent = user ? 'Log out' : 'Log in';
    $('#savedMsg').textContent = user ? '' : 'Log in to save resources and keep your accessibility settings on every device.';
  }
  async function restoreSession() {
    if (!token) return;
    try { user = (await api('/auth/me')).user; if (Object.keys(user.preferences).length) { prefs = { ...prefs, ...user.preferences }; applyPrefs(); } renderAuth(); await loadSaved(); }
    catch { token = null; store.set('ia_token', null); }
  }

  /* ---------- feedback ---------- */
  $('#fbForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/feedback', { method: 'POST', body: { message: $('#fbMsg').value, contact: $('#fbContact').value } });
      $('#fbStatus').textContent = 'Thank you. Your message was sent.'; $('#fbForm').reset();
    } catch (err) { $('#fbStatus').textContent = err.message; }
  });

  /* ---------- voice commands ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceBtn = $('#voiceBtn');
  let rec = null, listening = false;
  const go = (id) => { const el = document.getElementById(id); if (el) { el.scrollIntoView(); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } };
  const catTab = (c) => { go('hub'); $(`#tabs [data-cat="${c}"]`).click(); };

  function handleVoice(t) {
    t = t.toLowerCase().trim();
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
    for (const [re, fn] of rules) { const m = t.match(re); if (m) { fn(m); toast('Heard: ' + t); return; } }
    toast('Sorry, I did not understand: ' + t);
  }
  voiceBtn.addEventListener('click', () => {
    if (!SR) return toast('Voice commands need Chrome or Edge.');
    if (listening) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'en-IN'; rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e) => handleVoice(e.results[e.results.length - 1][0].transcript);
    rec.onend = () => { listening = false; voiceBtn.setAttribute('aria-pressed', 'false'); voiceBtn.textContent = 'Voice commands'; };
    rec.onerror = () => toast('Microphone unavailable. Check browser permission.');
    rec.start(); listening = true; voiceBtn.setAttribute('aria-pressed', 'true'); voiceBtn.textContent = 'Listening - click to stop';
  });

  /* ---------- init ---------- */
  restoreSession().finally(loadResources);
})();
