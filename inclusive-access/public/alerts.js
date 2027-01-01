/* Visual Alerts: the Smart Visual Notification Centre.
   - One alert engine (IA.alertUser) shows a banner, and optionally vibrates, speaks and sends a system notification.
   - Four profiles (Home, Study, Outdoor, Emergency) hold how an alert looks and which extras it uses.
   - Sound recognition runs on this device with Google's YAMNet model (served from this site, through MediaPipe).
     It labels sounds such as a doorbell or a smoke alarm. Audio is analysed live in memory and is never recorded or uploaded.
   - The sound monitor is separate: it only measures loudness and does not know what made the sound.
   - Notification alerts cover this website only: new account notifications and messages, Daily Planner reminders,
     timers and custom reminders. Nothing here can read calls or notifications from other apps.
   - Settings and history stay on this device (localStorage key ia_alerts). History keeps the type, time and method only. */
(() => {
  'use strict';
  const IA = window.IA; if (!IA) return;
  const { $, $$, esc, t, store } = IA;
  const KEY = 'ia_alerts';
  const PROFILES = ['home', 'study', 'outdoor', 'emergency'];
  const POS = ['top', 'center', 'bottom'], COLORS = ['amber', 'red', 'blue', 'green', 'white'], SECS = [5, 10, 20, 0];
  const SOUNDS = {
    doorbell: { names: ['Doorbell', 'Ding-dong'], min: 0.4 },
    knock: { names: ['Knock'], min: 0.4 },
    smoke: { names: ['Smoke detector, smoke alarm'], min: 0.3, urgent: true },
    fire: { names: ['Fire alarm'], min: 0.3, urgent: true },
    baby: { names: ['Baby cry, infant cry'], min: 0.4 },
    horn: { names: ['Vehicle horn, car horn, honking', 'Air horn, truck horn'], min: 0.45 },
    glass: { names: ['Shatter', 'Breaking'], min: 0.4, urgent: true },
    siren: { names: ['Siren', 'Emergency vehicle', 'Police car (siren)', 'Ambulance (siren)', 'Fire engine, fire truck (siren)', 'Civil defense siren'], min: 0.4, urgent: true }
  };
  const SRCS = ['web', 'message', 'reminder', 'timer', 'custom'];
  const ICON = { doorbell: 'l-door', knock: 'l-door', smoke: 'l-flame', fire: 'l-flame', baby: 'l-smile', horn: 'l-volume', glass: 'l-zap', siren: 'l-siren', web: 'i-bell', message: 'l-msg', reminder: 'i-clock', timer: 'l-history', custom: 'l-pencil', noise: 'l-volume', emergency: 'l-siren', test: 'l-check' };
  const URGENT = new Set(['smoke', 'fire', 'glass', 'siren', 'emergency']);
  const ALL_CATS = Object.keys(ICON);
  const DEF = {
    home: { pos: 'top', color: 'amber', secs: 5, large: false, hc: false, vib: true, voice: false, full: false },
    study: { pos: 'top', color: 'blue', secs: 5, large: false, hc: false, vib: false, voice: false, full: false },
    outdoor: { pos: 'center', color: 'white', secs: 10, large: true, hc: true, vib: true, voice: true, full: false },
    emergency: { pos: 'center', color: 'red', secs: 0, large: true, hc: true, vib: true, voice: true, full: true }
  };
  const ic = (n) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${n}"/></svg>`;
  const reduced = () => !!(IA.prefs.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const canVibrate = () => typeof navigator.vibrate === 'function';
  const el = (id) => document.getElementById(id);
  const say = (id, txt) => { const n = el(id); if (n) n.textContent = txt; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const loc = () => (IA.prefs.lang === 'ta' ? 'ta-IN' : IA.prefs.lang === 'hi' ? 'hi-IN' : 'en-IN');
  const clock = (d) => new Date(d).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });

  /* ---------- settings and storage ---------- */
  function normCfg(c, k) {
    const d = DEF[k], o = { ...d, ...(c || {}) };
    if (!POS.includes(o.pos)) o.pos = d.pos;
    if (!COLORS.includes(o.color)) o.color = d.color;
    o.secs = SECS.includes(Number(o.secs)) ? Number(o.secs) : d.secs;
    ['large', 'hc', 'vib', 'voice', 'full'].forEach((f) => { o[f] = !!o[f]; });
    return o;
  }
  const fresh = () => ({
    v: 2, enabled: true, active: 'home', flash: false, profiles: Object.fromEntries(PROFILES.map((k) => [k, clone(DEF[k])])),
    sounds: Object.fromEntries(Object.keys(SOUNDS).map((k) => [k, true])), src: Object.fromEntries(SRCS.map((k) => [k, true])),
    bg: false, threshold: 50, sudden: true, history: [], pending: [], seen: {}
  });
  function migrate(old) {
    // Version 1 kept five profiles with visual, vibration and voice blocks. Carry the matching four across.
    const s = fresh();
    try {
      (old.profiles || []).forEach((p) => {
        if (!PROFILES.includes(p.key) || !p.cfg) return;
        const v = p.cfg.visual || {}, b = p.cfg.vib || {}, sp = p.cfg.voice || {};
        s.profiles[p.key] = normCfg({ color: v.color, secs: [5, 10, 20].reduce((a, c) => (Math.abs(c - v.secs) < Math.abs(a - v.secs) ? c : a), 5), large: v.large, hc: v.hc, full: v.full, vib: b.on, voice: sp.on }, p.key);
      });
      if (PROFILES.includes(old.active)) s.active = old.active;
      if (Number.isFinite(Number(old.threshold))) s.threshold = Math.min(90, Math.max(10, Number(old.threshold)));
      if (typeof old.sudden === 'boolean') s.sudden = old.sudden;
      const MAP = { call: 'custom', device: 'web', message: 'message', doorbell: 'doorbell', timer: 'timer', emergency: 'emergency', noise: 'noise', test: 'test', custom: 'custom' };
      s.history = (Array.isArray(old.history) ? old.history : []).slice(0, 50).map((h) => ({ id: String(h.id || Date.now()), at: h.at, category: MAP[h.category] || 'custom', methods: (h.methods || []).map((m) => (m === 'visual' ? 'banner' : m)).filter((m) => ['banner', 'vibration', 'voice', 'system'].includes(m)), source: String(h.source || '') }));
    } catch { /* keep the defaults */ }
    return s;
  }
  let S = null;
  function load() {
    const raw = store.get(KEY, null);
    if (raw && raw.v === 2) {
      S = fresh();
      S.enabled = raw.enabled !== false; S.flash = raw.flash === true; S.bg = raw.bg === true; S.sudden = raw.sudden !== false;
      if (PROFILES.includes(raw.active)) S.active = raw.active;
      PROFILES.forEach((k) => { S.profiles[k] = normCfg(raw.profiles && raw.profiles[k], k); });
      Object.keys(SOUNDS).forEach((k) => { if (raw.sounds && typeof raw.sounds[k] === 'boolean') S.sounds[k] = raw.sounds[k]; });
      SRCS.forEach((k) => { if (raw.src && typeof raw.src[k] === 'boolean') S.src[k] = raw.src[k]; });
      if (Number.isFinite(Number(raw.threshold))) S.threshold = Math.min(90, Math.max(10, Number(raw.threshold)));
      S.history = (Array.isArray(raw.history) ? raw.history : []).filter((h) => h && h.at && ALL_CATS.includes(h.category)).slice(0, 50);
      S.pending = (Array.isArray(raw.pending) ? raw.pending : []).filter((p) => p && ['timer', 'custom'].includes(p.kind) && Number.isFinite(Number(p.due))).slice(0, 20).map((p) => ({ id: String(p.id), kind: p.kind, text: String(p.text || '').slice(0, 80), due: Number(p.due) }));
      S.seen = raw.seen && typeof raw.seen === 'object' ? raw.seen : {};
    } else S = raw && Array.isArray(raw.profiles) ? migrate(raw) : fresh();
    save();
  }
  function save() { try { store.set(KEY, S); } catch { /* storage full or blocked */ } }
  load();
  const cfgOf = (k) => S.profiles[k || S.active];
  const pName = (k) => t('ac_p_' + k);

  /* ---------- history ---------- */
  function record(category, methods, source) {
    S.history.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: new Date().toISOString(), category, methods, source: source || '' });
    S.history = S.history.slice(0, 50); save(); renderHistory(); renderHero();
  }

  /* ---------- the alert banner ---------- */
  let cur = null; // { node, edge, timers, prevFocus }
  function dismiss() {
    if (!cur) return; const c = cur; cur = null;
    c.timers.forEach(clearTimeout); c.node.remove(); c.edge.remove();
    if (c.prevFocus && document.contains(c.prevFocus) && c.prevFocus.focus) { try { c.prevFocus.focus({ preventScroll: true }); } catch { /* ignore */ } }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) dismiss(); });
  function showBanner(cat, title, detail, cfg, o) {
    dismiss();
    const n = document.createElement('div');
    n.className = `ia-al pos-${cfg.pos} c-${cfg.color}${cfg.large ? ' big' : ''}${cfg.hc ? ' hc' : ''}${o.urgent ? ' urgent' : ''}${cfg.full ? ' full' : ''}`;
    n.setAttribute('role', 'alert');
    n.innerHTML = `<span class="ia-al-ico">${ic(ICON[cat] || 'l-msg')}</span>
      <div class="ia-al-body">${o.urgent ? `<span class="ia-al-tag">${esc(t('ac_urgent'))}</span>` : ''}<strong class="ia-al-title">${esc(title)}</strong><span class="ia-al-text">${esc(detail)}</span><time class="ia-al-time" datetime="${new Date().toISOString()}">${esc(clock(Date.now()))}</time></div>
      <div class="ia-al-act">${o.read ? `<button type="button" class="btn ia-al-read">${esc(t('ac_read'))}</button>` : ''}<button type="button" class="btn solid ia-al-x">${esc(t('ac_dismiss'))}</button></div>`;
    const edge = document.createElement('div'); edge.className = `ia-al-edge c-${cfg.color}`; edge.setAttribute('aria-hidden', 'true');
    const flash = (S.flash || o.force) && !reduced();
    if (flash) edge.classList.add('flash'); else edge.classList.add('steady');
    document.body.appendChild(edge); document.body.appendChild(n);
    const c = { node: n, edge, timers: [], prevFocus: document.activeElement };
    cur = c;
    n.querySelector('.ia-al-x').onclick = dismiss;
    if (o.read) n.querySelector('.ia-al-read').onclick = o.read;
    const secs = o.force && !cfg.secs ? 15 : cfg.secs;
    if (flash) c.timers.push(setTimeout(() => { edge.classList.remove('flash'); edge.classList.add('steady'); }, 10000)); // flashing never runs for more than ten seconds
    if (secs > 0 && !o.urgent) c.timers.push(setTimeout(() => { if (cur === c) dismiss(); }, secs * 1000));
    if (cfg.full || o.urgent) { try { n.querySelector('.ia-al-x').focus({ preventScroll: true }); } catch { /* ignore */ } }
    return { flashing: flash };
  }

  /* ---------- system (browser) notifications ---------- */
  const notifSupported = () => 'Notification' in window;
  const notifPerm = () => (notifSupported() ? Notification.permission : 'unsupported');
  async function systemNotify(title, body, cat) {
    if (notifPerm() !== 'granted') return false;
    try {
      const reg = navigator.serviceWorker && navigator.serviceWorker.getRegistration ? await navigator.serviceWorker.getRegistration() : null;
      const opt = { body, tag: 'ia-alert-' + cat, icon: '/icons/icon-192.png', renotify: true };
      if (reg && reg.showNotification) await reg.showNotification(title, opt); else new Notification(title, opt);
      return true;
    } catch { try { new Notification(title, { body }); return true; } catch { return false; } }
  }

  /* ---------- the one entry point everything uses ---------- */
  // o: { text, title, source, force, vib, system, record }
  function fire(cat, o = {}) {
    if (!ALL_CATS.includes(cat)) cat = 'custom';
    const out = { methods: [], skipped: '' };
    const force = !!o.force;
    if (!S.enabled && !force) { out.skipped = 'off'; return out; }
    const urgent = URGENT.has(cat) || force;
    const cfg = urgent && !o.plain ? S.profiles.emergency : cfgOf();
    const title = o.title || t('ac_c_' + cat);
    const detail = o.text || t('ac_d_' + cat);
    const voiceOn = o.voice !== undefined ? !!o.voice : cfg.voice;
    const speakIt = () => IA.speak(`${title}. ${detail}`, '', IA.prefs.lang, true);
    const b = showBanner(cat, title, detail, cfg, { urgent, force });
    out.methods.push('banner'); out.flashing = b.flashing;
    const vib = o.vib !== undefined ? !!o.vib : cfg.vib;
    if (vib && canVibrate()) { try { if (navigator.vibrate(urgent ? [400, 150, 400, 150, 400] : [200, 100, 200]) !== false) out.methods.push('vibration'); } catch { /* blocked */ } }
    if (voiceOn) { try { speakIt(); out.methods.push('voice'); } catch { /* no voice */ } }
    if (S.bg && notifPerm() === 'granted' && (document.hidden || o.system)) systemNotify(title, detail, cat).then((ok) => { if (ok) { const h = S.history[0]; if (h && !h.methods.includes('system')) { h.methods.push('system'); save(); renderHistory(); } } });
    if (o.record !== false) record(cat, out.methods.slice(), o.source);
    return out;
  }
  // Used by the Daily Planner reminders and the Emergency Centre "Flash screen" button.
  IA.alertUser = (msg, o = {}) => {
    const cat = o.category || (o.force ? 'emergency' : 'reminder');
    if (!o.force && cat === 'reminder' && !S.src.reminder) return { methods: [], skipped: 'source-off' };
    return fire(cat, { text: msg, source: o.source || (o.force ? 'emergency' : 'planner'), force: !!o.force, vib: o.vib });
  };

  /* ---------- shared microphone (one stream for both listening modes) ---------- */
  const M = { stream: null, ctx: null, src: null, users: new Set(), starting: null };
  async function micAcquire(kind) {
    if (M.users.has(kind)) return M;
    if (!M.stream) {
      if (!M.starting) {
        M.starting = (async () => {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
          const Ctx = window.AudioContext || window.webkitAudioContext; const ctx = new Ctx();
          if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
          M.stream = stream; M.ctx = ctx; M.src = ctx.createMediaStreamSource(stream); // never connected to the speakers
        })().finally(() => { M.starting = null; });
      }
      await M.starting;
    }
    M.users.add(kind); renderPill(); return M;
  }
  function micRelease(kind) {
    M.users.delete(kind);
    if (!M.users.size && M.stream) {
      M.stream.getTracks().forEach((x) => x.stop());
      try { M.src.disconnect(); } catch { /* gone */ }
      try { M.ctx.close(); } catch { /* closed */ }
      M.stream = null; M.ctx = null; M.src = null;
    }
    renderPill();
  }
  async function micPermission() {
    try { if (navigator.permissions && navigator.permissions.query) { const r = await navigator.permissions.query({ name: 'microphone' }); return r.state; } } catch { /* not supported */ }
    return 'unknown';
  }
  // A small always-visible control while the microphone is in use, on every page.
  let pill = null;
  function renderPill() {
    if (!M.users.size) { if (pill) { pill.remove(); pill = null; } return; }
    if (!pill) {
      pill = document.createElement('div'); pill.className = 'ac-pill'; pill.setAttribute('role', 'status');
      pill.innerHTML = `<span class="ac-pill-dot" aria-hidden="true"></span><span class="ac-pill-t"></span><button type="button" class="btn sm"></button>`;
      pill.querySelector('button').onclick = () => { stopSounds(); stopLoud(); };
      document.body.appendChild(pill);
    }
    pill.querySelector('.ac-pill-t').textContent = t(M.users.has('rec') ? 'ac_pill_sound' : 'ac_pill_loud');
    pill.querySelector('button').textContent = t('ac_pill_stop');
  }

  /* ---------- sound recognition (on device) ---------- */
  const recSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext) && typeof WebAssembly === 'object');
  const R = { state: 'idle', clf: null, proc: null, ring: null, pos: 0, filled: 0, timer: 0, busy: false, last: {}, cool: {}, token: 0 };
  async function loadModel() {
    if (R.clf) return R.clf;
    const mp = await import('/vendor/mediapipe/audio_bundle.mjs');
    const files = await mp.FilesetResolver.forAudioTasks('/vendor/mediapipe/wasm');
    R.clf = await mp.AudioClassifier.createFromOptions(files, { baseOptions: { modelAssetPath: '/vendor/yamnet/yamnet.tflite' }, maxResults: -1, scoreThreshold: 0 });
    return R.clf;
  }
  function setRec(state, note) { R.state = state; renderSounds(note); }
  async function startSounds() {
    if (R.state === 'listening' || R.state === 'loading') return;
    if (!recSupported()) { setRec('unsupported'); return; }
    if (!S.enabled) { setRec('idle', t('ac_need_on')); return; }
    const tok = ++R.token; setRec('loading');
    try { await loadModel(); } catch (e) { if (tok === R.token) setRec('error'); return; }
    if (tok !== R.token) return;
    setRec('asking');
    try { await micAcquire('rec'); } catch (e) { if (tok === R.token) setRec(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'nomic'); return; }
    if (tok !== R.token) { micRelease('rec'); return; }
    const ctx = M.ctx, sr = ctx.sampleRate;
    R.ring = new Float32Array(Math.ceil(sr * 3)); R.pos = 0; R.filled = 0; R.last = {}; R.heard = '';
    R.proc = ctx.createScriptProcessor(4096, 1, 1); // runs in memory only; the samples are copied into a short loop and overwritten
    R.proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0), n = R.ring.length;
      for (let i = 0; i < d.length; i++) { R.ring[R.pos] = d[i]; R.pos = (R.pos + 1) % n; }
      R.filled = Math.min(n, R.filled + d.length);
    };
    const mute = ctx.createGain(); mute.gain.value = 0; M.src.connect(R.proc); R.proc.connect(mute); mute.connect(ctx.destination); R.mute = mute;
    R.timer = setInterval(classifyTick, 1000);
    setRec('listening');
  }
  function stopSounds() {
    R.token++; clearInterval(R.timer); R.timer = 0;
    if (R.proc) { try { R.proc.disconnect(); } catch { /* gone */ } R.proc.onaudioprocess = null; R.proc = null; }
    if (R.mute) { try { R.mute.disconnect(); } catch { /* gone */ } R.mute = null; }
    R.ring = null; R.filled = 0;
    if (M.users.has('rec')) micRelease('rec');
    if (R.state !== 'idle') setRec('idle');
  }
  function classifyTick() {
    if (R.state !== 'listening' || !R.ring || R.busy) return;
    const sr = M.ctx ? M.ctx.sampleRate : 16000, want = Math.floor(sr * 1.5);
    if (R.filled < want) return;
    const buf = new Float32Array(want), n = R.ring.length; let start = (R.pos - want + n) % n, sum = 0;
    for (let i = 0; i < want; i++) { const v = R.ring[(start + i) % n]; buf[i] = v; sum += v * v; }
    const rms = Math.sqrt(sum / want); R.dbg = { rms, top: [] };
    if (rms < 0.003) { R.last = {}; return; } // silence: nothing to classify
    R.busy = true;
    try {
      const res = R.clf.classify(buf, sr), scores = {};
      (res || []).forEach((r) => ((r.classifications && r.classifications[0] && r.classifications[0].categories) || []).forEach((c) => { scores[c.categoryName] = Math.max(scores[c.categoryName] || 0, c.score); }));
      R.dbg.top = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ':' + v.toFixed(2)); R.dbg.n = Object.keys(scores).length;
      handleScores(scores);
    } catch (e) { R.dbg.err = String(e); /* one bad window is skipped */ } finally { R.busy = false; }
  }
  // scores: { 'AudioSet label': 0..1 }. A sound needs two windows in a row (or one very strong one) before an alert.
  function handleScores(scores) {
    const now = Date.now();
    Object.keys(SOUNDS).forEach((k) => {
      const d = SOUNDS[k]; if (!S.sounds[k]) return;
      const sc = Math.max(0, ...d.names.map((nm) => scores[nm] || 0));
      const prev = R.last[k] || 0; R.last[k] = sc;
      const hit = (sc >= d.min && prev >= d.min * 0.75) || sc >= d.min + 0.25;
      if (!hit || now - (R.cool[k] || 0) < (d.urgent ? 10000 : 20000)) return;
      R.cool[k] = now; fire(k, { source: 'sound' });
      R.heard = t('ac_snd_heard', { sound: t('ac_c_' + k), time: clock(now) }); say('acSndStatus', R.heard);
    });
  }

  /* ---------- loudness monitor (no recognition) ---------- */
  const L = { on: false, raf: 0, last: 0, avg: 0, lastText: 0, an: null, token: 0 };
  async function startLoud() {
    if (L.on) return; const tok = ++L.token;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('acLoudStatus', t('ac_nomic')); return; }
    say('acLoudStatus', t('ac_asking'));
    try { await micAcquire('loud'); } catch (e) { if (tok === L.token) { say('acLoudStatus', e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? t('ac_denied') : t('ac_nomic')); renderLoud(); } return; }
    if (tok !== L.token) { micRelease('loud'); return; }
    L.an = M.ctx.createAnalyser(); L.an.fftSize = 1024; L.an.smoothingTimeConstant = 0.6; M.src.connect(L.an);
    const time = new Uint8Array(L.an.fftSize); L.on = true; L.avg = 0; renderLoud(); say('acLoudStatus', t('ac_loud_on'));
    const tick = () => {
      if (!L.on) return;
      L.an.getByteTimeDomainData(time);
      let sum = 0; for (const v of time) { const d = (v - 128) / 128; sum += d * d; }
      const lvl = Math.min(100, Math.round(Math.sqrt(sum / time.length) * 300)), now = Date.now();
      el('acLevel').style.width = lvl + '%';
      if (now - L.lastText > 200) { L.lastText = now; el('acLevelNum').textContent = String(lvl); el('acMeter').setAttribute('aria-valuenow', String(lvl)); }
      el('acMeter').classList.toggle('over', lvl >= S.threshold);
      const jump = lvl - L.avg; L.avg += (lvl - L.avg) * 0.03;
      const over = lvl >= S.threshold, sudden = S.sudden && lvl >= 20 && jump >= 25;
      if ((over || sudden) && now - L.last > 6000) {
        L.last = now; fire('noise', { source: 'sound' });
        say('acLoudStatus', t('ac_noise_at', { time: clock(now), why: sudden && !over ? t('ac_why_sudden') : t('ac_why_thr') }));
      }
      L.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function stopLoud() {
    L.token++; if (!L.on) return; L.on = false; cancelAnimationFrame(L.raf);
    try { M.src && L.an && M.src.disconnect(L.an); } catch { /* gone */ }
    L.an = null; micRelease('loud');
    el('acLevel').style.width = '0%'; el('acMeter').classList.remove('over'); el('acMeter').setAttribute('aria-valuenow', '0'); el('acLevelNum').textContent = '0';
    renderLoud(); say('acLoudStatus', t('ac_loud_off'));
  }
  window.addEventListener('pagehide', () => { stopSounds(); stopLoud(); });
  IA.stopSoundWatcher = () => { stopSounds(); stopLoud(); };

  /* ---------- timers, custom reminders and website notifications ---------- */
  function addPending(kind, text, mins) {
    S.pending.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 4), kind, text, due: Date.now() + mins * 60000 });
    S.pending.sort((a, b) => a.due - b.due); save(); renderPending();
  }
  function tickPending() {
    const now = Date.now(); let changed = false;
    S.pending.filter((p) => p.due <= now).forEach((p) => {
      S.pending = S.pending.filter((x) => x.id !== p.id); changed = true;
      if (now - p.due > 15 * 60000) return; // missed long ago while the site was closed: drop quietly
      if (p.kind === 'timer') { if (S.src.timer) fire('timer', { source: 'timer' }); } else if (S.src.custom) fire('custom', { text: p.text, title: t('ac_c_custom'), source: 'reminder' });
    });
    if (changed) { save(); renderPending(); }
    else if (IA.view === 'alerts' && S.pending.length) renderPending();
  }
  setInterval(tickPending, 1000);
  async function pollNotes() {
    if (!IA.user || !S.enabled || !(S.src.web || S.src.message) || document.hidden) return;
    try {
      const r = await IA.api('/notifications?unread=1&page=1');
      const uid = String(IA.user.id || IA.user.email || 'u'), items = (r.items || []).filter((n) => !n.is_read).sort((a, b) => a.id - b.id);
      const seen = S.seen[uid];
      const top = items.length ? items[items.length - 1].id : (seen || 0);
      if (seen === undefined) { S.seen[uid] = top; save(); return; } // first look: only alert for what arrives from now on
      const fresh = items.filter((n) => n.id > seen && ((n.cat === 'messages' && S.src.message) || (n.cat !== 'messages' && S.src.web)));
      fresh.slice(0, 3).forEach((n) => fire(n.cat === 'messages' ? 'message' : 'web', { title: t(n.cat === 'messages' ? 'ac_c_message' : 'ac_c_web'), text: String(n.title || '').slice(0, 120), source: 'website' }));
      if (fresh.length > 3) fire('web', { text: t('ac_more_new', { n: fresh.length - 3 }), source: 'website' });
      if (top > seen) { S.seen[uid] = top; save(); }
    } catch { /* offline: try again later */ }
  }
  setInterval(pollNotes, 45000);
  document.addEventListener('ia:auth', () => setTimeout(pollNotes, 1500));
  setTimeout(pollNotes, 3000);

  /* ---------- the page ---------- */
  const recentText = () => {
    const h = S.history[0]; if (!h) return t('ac_recent_none');
    return `${t('ac_c_' + h.category)}, ${new Date(h.at).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
  };
  function renderHero() {
    if (!el('acState')) return;
    el('acState').classList.toggle('on', S.enabled); say('acStateTxt', t(S.enabled ? 'ac_state_on' : 'ac_state_off'));
    const b = el('acToggle'); b.textContent = t(S.enabled ? 'ac_disable' : 'ac_enable'); b.setAttribute('aria-pressed', String(S.enabled)); b.classList.toggle('solid', !S.enabled);
    say('acProfileName', pName(S.active)); say('acRecent', recentText());
  }
  function renderSounds(note) {
    if (!el('acListen')) return;
    $$('input[name=acSnd]').forEach((i) => { i.checked = !!S.sounds[i.value]; });
    const b = el('acListen'), on = R.state === 'listening';
    b.textContent = t(on ? 'ac_listen_off' : 'ac_listen_on'); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('solid', !on);
    b.disabled = R.state === 'unsupported' || R.state === 'loading' || R.state === 'asking';
    const msg = { idle: '', unsupported: t('ac_snd_unsupported'), loading: t('ac_snd_loading'), asking: t('ac_asking'), listening: t('ac_snd_listening'), error: t('ac_snd_error'), denied: t('ac_denied'), nomic: t('ac_nomic') }[R.state] || '';
    say('acSndStatus', note || (R.state === 'listening' && R.heard ? R.heard : msg));
    if (!recSupported()) say('acSndStatus', t('ac_snd_unsupported'));
  }
  function renderNotifs() {
    if (!el('acPermTxt')) return;
    $$('input[name=acSrc]').forEach((i) => { i.checked = !!S.src[i.value]; });
    const p = notifPerm(); say('acPermTxt', t('ac_perm_' + p));
    el('acPermBtn').hidden = p === 'granted' || p === 'denied' || p === 'unsupported';
    el('acBg').checked = S.bg && p === 'granted'; el('acBg').disabled = p === 'unsupported' || p === 'denied';
    const guest = !IA.user; say('acNotStatus', guest && (S.src.web || S.src.message) ? t('ac_login_needed') : '');
  }
  function renderPending() {
    const ul = el('acPending'); if (!ul) return; ul.innerHTML = '';
    S.pending.forEach((p) => {
      const left = Math.max(0, Math.round((p.due - Date.now()) / 1000)), m = Math.floor(left / 60), s = left % 60;
      const li = document.createElement('li');
      li.innerHTML = `<span class="ac-ico">${ic(p.kind === 'timer' ? 'l-history' : 'l-pencil')}</span><span class="ac-pend-t"><strong>${esc(p.kind === 'timer' ? t('ac_c_timer') : p.text)}</strong><small>${esc(t('ac_in', { t: `${m}:${String(s).padStart(2, '0')}` }))}</small></span><button type="button" class="btn ghost sm" data-id="${esc(p.id)}">${esc(t('ac_cancel'))}</button>`;
      ul.appendChild(li);
    });
  }
  function renderProfiles() {
    if (!el('acProfs')) return;
    $$('#acProfs .ac-prof').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.prof === S.active)));
    const c = cfgOf(); say('acEditName', pName(S.active));
    el('acPos').value = c.pos; el('acColor').value = c.color; el('acSecs').value = String(c.secs);
    el('acLarge').checked = c.large; el('acHc').checked = c.hc; el('acVib').checked = c.vib; el('acVoice').checked = c.voice; el('acFlash').checked = S.flash;
    el('acVib').disabled = !canVibrate(); say('acVibNote', canVibrate() ? t('ac_vib_d') : t('ac_vib_none'));
    const hasSp = typeof speechSynthesis !== 'undefined'; say('acVoiceNote', t('ac_voice_d') + (hasSp ? '' : ' ' + t('ac_voice_none')));
  }
  function renderLoud() {
    if (!el('acMic')) return;
    const b = el('acMic'); b.textContent = t(L.on ? 'ac_mic_off' : 'ac_mic_on'); b.setAttribute('aria-pressed', String(L.on)); b.classList.toggle('solid', !L.on);
    el('acThr').value = String(S.threshold); say('acThrOut', String(S.threshold)); el('acThrMark').style.left = S.threshold + '%'; el('acSudden').checked = S.sudden;
    micPermission().then((p) => say('acPerm', L.on || M.users.size ? t('ac_mp_granted_live') : t('ac_mp_' + p)));
  }
  let histAll = false;
  function renderHistory() {
    const ul = el('acHist'); if (!ul) return; ul.innerHTML = '';
    const all = el('acHistAll'), clear = el('acHistClear');
    if (!S.history.length) { ul.innerHTML = `<li class="ac-hist-empty">${esc(t('ac_hist_empty'))}</li>`; clear.disabled = true; all.hidden = true; return; }
    clear.disabled = false;
    const list = histAll ? S.history : S.history.slice(0, 5);
    all.hidden = S.history.length <= 5; all.setAttribute('aria-expanded', String(histAll)); all.textContent = histAll ? t('ac_hist_less') : t('ac_hist_more', { n: S.history.length - 5 });
    list.forEach((h) => {
      const li = document.createElement('li'), urgent = URGENT.has(h.category);
      li.innerHTML = `<span class="ac-ico">${ic(ICON[h.category] || 'l-msg')}</span><span class="ac-hist-body"><strong>${esc(t('ac_c_' + h.category))}${urgent ? ` <span class="ia-al-tag">${esc(t('ac_urgent'))}</span>` : ''}</strong><time datetime="${esc(h.at)}">${esc(new Date(h.at).toLocaleString(loc()))}</time></span><span class="ac-hist-m">${(h.methods || []).map((m) => `<span class="ac-chip">${esc(t('ac_m_' + m))}</span>`).join('')}</span>`;
      ul.appendChild(li);
    });
  }
  function renderAll() { renderHero(); renderSounds(); renderNotifs(); renderPending(); renderProfiles(); renderLoud(); renderHistory(); }

  // hero
  el('acToggle').onclick = () => {
    S.enabled = !S.enabled; save(); if (!S.enabled) { stopSounds(); stopLoud(); dismiss(); }
    renderHero(); say('acTestNote', t(S.enabled ? 'ac_now_on' : 'ac_now_off'));
  };
  el('acTest').onclick = () => {
    if (!S.enabled) { say('acTestNote', t('ac_test_off')); return; }
    const r = fire('test', { source: 'test', system: true });
    say('acTestNote', t('ac_test_shown', { m: r.methods.map((m) => t('ac_m_' + m)).join(', ') }));
  };

  // sound recognition
  el('acListen').onclick = () => { if (R.state === 'listening') stopSounds(); else startSounds(); };
  $$('input[name=acSnd]').forEach((i) => i.addEventListener('change', () => { S.sounds[i.value] = i.checked; save(); }));

  // notifications
  $$('input[name=acSrc]').forEach((i) => i.addEventListener('change', () => { S.src[i.value] = i.checked; save(); renderNotifs(); if (i.checked && (i.value === 'web' || i.value === 'message')) pollNotes(); }));
  el('acPermBtn').onclick = async () => {
    if (!notifSupported()) { renderNotifs(); return; }
    try { await Notification.requestPermission(); } catch { /* ignore */ }
    renderNotifs();
  };
  el('acBg').addEventListener('change', async () => {
    if (el('acBg').checked && notifPerm() === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
    S.bg = el('acBg').checked && notifPerm() === 'granted'; save(); renderNotifs();
  });
  el('acTimerForm').addEventListener('submit', (e) => {
    e.preventDefault(); const m = Math.round(Number(el('acTimerMin').value));
    if (!Number.isFinite(m) || m < 1 || m > 720) { say('acNotStatus', t('ac_bad_min')); el('acTimerMin').focus(); return; }
    addPending('timer', '', m); say('acNotStatus', t('ac_timer_set', { n: m }));
  });
  el('acRemForm').addEventListener('submit', (e) => {
    e.preventDefault(); const txt = el('acRemText').value.trim().slice(0, 80), m = Math.round(Number(el('acRemMin').value));
    if (!txt) { say('acNotStatus', t('ac_need_text')); el('acRemText').focus(); return; }
    if (!Number.isFinite(m) || m < 1 || m > 1440) { say('acNotStatus', t('ac_bad_min')); el('acRemMin').focus(); return; }
    addPending('custom', txt, m); el('acRemText').value = ''; say('acNotStatus', t('ac_rem_set', { n: m }));
  });
  el('acPending').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (!b) return; S.pending = S.pending.filter((p) => p.id !== b.dataset.id); save(); renderPending(); say('acNotStatus', t('ac_cancelled')); });

  // profiles
  const editCfg = () => cfgOf();
  $$('#acProfs .ac-prof').forEach((b) => b.addEventListener('click', () => { S.active = b.dataset.prof; save(); renderProfiles(); renderHero(); say('acProfStatus', t('ac_prof_on', { name: pName(S.active) })); }));
  const onProf = () => {
    const c = editCfg();
    c.pos = el('acPos').value; c.color = el('acColor').value; c.secs = Number(el('acSecs').value); c.large = el('acLarge').checked; c.hc = el('acHc').checked; c.vib = el('acVib').checked; c.voice = el('acVoice').checked;
    S.profiles[S.active] = normCfg(c, S.active); save(); say('acProfStatus', t('ac_prof_saved', { name: pName(S.active) }));
  };
  ['acPos', 'acColor', 'acSecs', 'acLarge', 'acHc', 'acVib', 'acVoice'].forEach((id) => el(id).addEventListener('change', onProf));
  el('acFlash').addEventListener('change', () => { S.flash = el('acFlash').checked; save(); say('acProfStatus', t(S.flash ? (reduced() ? 'ac_flash_reduced' : 'ac_flash_on') : 'ac_flash_off')); });
  el('acProfTest').onclick = () => {
    if (!S.enabled) { say('acProfStatus', t('ac_test_off')); return; }
    const r = fire('test', { source: 'test', plain: true, system: true });
    say('acProfStatus', t('ac_test_shown', { m: r.methods.map((m) => t('ac_m_' + m)).join(', ') }));
  };
  el('acProfReset').onclick = () => { S.profiles[S.active] = clone(DEF[S.active]); save(); renderProfiles(); say('acProfStatus', t('ac_prof_reset_done', { name: pName(S.active) })); };

  // loudness
  el('acMic').onclick = () => { if (L.on) stopLoud(); else startLoud(); };
  el('acThr').addEventListener('input', () => { S.threshold = Number(el('acThr').value); say('acThrOut', String(S.threshold)); el('acThrMark').style.left = S.threshold + '%'; save(); });
  el('acSudden').addEventListener('change', () => { S.sudden = el('acSudden').checked; save(); });

  // history
  el('acHistClear').onclick = async () => { if (!(await IA.confirmDlg(t('ac_clear_q')))) return; S.history = []; histAll = false; save(); renderHistory(); renderHero(); say('acTestNote', t('ac_cleared')); };
  el('acHistAll').onclick = () => { histAll = !histAll; renderHistory(); };

  document.addEventListener('ia:view', (e) => { if (e.detail === 'alerts') renderAll(); });
  document.addEventListener('ia:lang', () => { renderAll(); renderPill(); });
  document.addEventListener('ia:prefs', () => { if (IA.view === 'alerts') renderProfiles(); });
  document.addEventListener('ia:auth', () => { if (IA.view === 'alerts') renderNotifs(); });
  IA.alerts = { fire, handleScores, pollNotes, dismiss, state: () => S, recState: () => R.state, debug: () => R.dbg, micUsers: () => [...M.users] }; // used by tests
  renderAll();
})();
