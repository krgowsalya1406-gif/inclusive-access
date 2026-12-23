/* Visual Alerts: the alert engine (IA.alertUser) and the Visual Alerts page.
   - Alert profiles (Home, Study, Outdoor, Emergency, Night) each hold visual, vibration and voice settings.
   - Everything is stored on this device only (localStorage key ia_alerts).
   - The loud sound watcher measures approximate loudness from the microphone. It does not identify sounds, and the audio
     is analysed live and never recorded, stored or uploaded. The microphone is only requested after "Start listening". */
(() => {
  'use strict';
  const IA = window.IA; if (!IA) return;
  const { $, $$, esc, t, store } = IA;
  const KEY = 'ia_alerts';
  const COLORS = ['amber', 'red', 'blue', 'green', 'white'];
  const SPEEDS = { slow: 1, medium: 2, fast: 3 }; // flashes per second. 3 is the general safe maximum.
  const SECS = [1, 3, 5, 10];
  const PATTERNS = { short: [200], double: [200, 100, 200], long: [800] };
  const CATS = ['call', 'doorbell', 'timer', 'emergency', 'message', 'device', 'noise'];
  const MSG = {
    call: { en: 'Incoming call', ta: 'உள்வரும் அழைப்பு', hi: 'आने वाली कॉल' },
    doorbell: { en: 'Someone is at the door', ta: 'கதவருகே யாரோ இருக்கிறார்கள்', hi: 'दरवाज़े पर कोई है' },
    timer: { en: 'Timer completed', ta: 'நேரக்கணிப்பான் முடிந்தது', hi: 'टाइमर पूरा हुआ' },
    emergency: { en: 'Emergency alert', ta: 'அவசர எச்சரிக்கை', hi: 'आपातकालीन चेतावनी' },
    message: { en: 'Important message', ta: 'முக்கியமான செய்தி', hi: 'ज़रूरी संदेश' },
    device: { en: 'Device notification', ta: 'சாதன அறிவிப்பு', hi: 'डिवाइस की सूचना' },
    noise: { en: 'High noise level nearby', ta: 'அருகில் அதிக சத்தம்', hi: 'आसपास तेज़ शोर' },
    test: { en: 'This is a test alert.', ta: 'இது ஒரு சோதனை எச்சரிக்கை.', hi: 'यह एक परीक्षण अलर्ट है।' },
    custom: { en: 'Alert', ta: 'எச்சரிக்கை', hi: 'अलर्ट' }
  };
  const msgIn = (cat, lang) => (MSG[cat] || MSG.custom)[lang] || (MSG[cat] || MSG.custom).en;
  const uiLang = () => (IA.prefs.lang === 'ta' || IA.prefs.lang === 'hi' ? IA.prefs.lang : 'en');
  const reduced = () => !!(IA.prefs.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const ic = (n) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${/^[il]-/.test(n) ? n : 'l-' + n}"/></svg>`;

  /* ---------- settings and storage ---------- */
  const baseCfg = () => ({
    visual: { on: true, flash: false, color: 'amber', speed: 'medium', secs: 5, banner: true, large: false, border: true, full: false, hc: false },
    vib: { on: true, pattern: 'double', custom: '200, 100, 200' },
    voice: { on: false, auto: false, lang: 'en', rate: 1, volume: 1 }
  });
  const merge = (a, b) => ({ visual: { ...a.visual, ...(b && b.visual) }, vib: { ...a.vib, ...(b && b.vib) }, voice: { ...a.voice, ...(b && b.voice) } });
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  function norm(c) {
    const o = merge(baseCfg(), c), v = o.visual, b = o.vib, s = o.voice;
    v.on = !!v.on; v.flash = !!v.flash; v.banner = !!v.banner; v.large = !!v.large; v.border = !!v.border; v.full = !!v.full; v.hc = !!v.hc;
    if (!COLORS.includes(v.color)) v.color = 'amber';
    if (!SPEEDS[v.speed]) v.speed = 'medium';
    v.secs = SECS.includes(Number(v.secs)) ? Number(v.secs) : 5;
    if (!v.banner && !v.border && !v.full) v.banner = true; // there is always at least one way to see an alert
    b.on = !!b.on; if (!PATTERNS[b.pattern] && b.pattern !== 'custom') b.pattern = 'double'; b.custom = String(b.custom || '').slice(0, 60);
    s.on = !!s.on; s.auto = !!s.auto; if (!['en', 'ta', 'hi'].includes(s.lang)) s.lang = 'en';
    s.rate = Math.round(num(s.rate, 0.5, 1.5, 1) * 10) / 10; s.volume = Math.round(num(s.volume, 0.1, 1, 1) * 10) / 10;
    return o;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function builtins() {
    const home = baseCfg();
    const study = merge(baseCfg(), { vib: { on: false }, voice: { on: false }, visual: { border: false, large: false } });
    const outdoor = merge(baseCfg(), { visual: { color: 'white', large: true, border: true, hc: true }, vib: { pattern: 'long' }, voice: { on: true, auto: true } });
    const emergency = merge(baseCfg(), { visual: { flash: true, color: 'red', secs: 10, large: true, border: true, full: true }, vib: { pattern: 'long' }, voice: { on: true, auto: true } });
    const night = merge(baseCfg(), { visual: { color: 'amber', border: false, large: true }, vib: { pattern: 'short' }, voice: { on: false } });
    return [{ id: 'home', key: 'home', cfg: home }, { id: 'study', key: 'study', cfg: study }, { id: 'outdoor', key: 'outdoor', cfg: outdoor }, { id: 'emergency', key: 'emergency', cfg: emergency }, { id: 'night', key: 'night', cfg: night }];
  }
  function migrateOld(profiles) {
    // Earlier versions kept one flat setting in ia_life.alert. Carry it over into Home so nothing the person chose is lost.
    const old = (store.get('ia_life', {}) || {}).alert; if (!old || typeof old !== 'object') return;
    const h = profiles.find((p) => p.id === 'home'); if (!h) return;
    if (['amber', 'red', 'blue'].includes(old.color)) h.cfg.visual.color = old.color;
    if (typeof old.flash === 'boolean') { h.cfg.visual.on = true; h.cfg.visual.flash = old.flash; }
    if (old.rate) h.cfg.visual.speed = Number(old.rate) === 2 ? 'medium' : 'slow';
    if (old.secs) h.cfg.visual.secs = SECS.reduce((a, b) => (Math.abs(b - old.secs) < Math.abs(a - old.secs) ? b : a), 5);
    if (typeof old.vibrate === 'boolean') h.cfg.vib.on = old.vibrate;
    if (typeof old.speak === 'boolean') { h.cfg.voice.on = old.speak; h.cfg.voice.auto = old.speak; }
  }
  let S = null;
  function load() {
    const raw = store.get(KEY, null);
    if (raw && Array.isArray(raw.profiles) && raw.profiles.length) {
      S = { profiles: raw.profiles.filter((p) => p && p.id).slice(0, 12).map((p) => ({ id: String(p.id), key: p.key || '', name: p.name ? String(p.name).slice(0, 30) : '', cfg: norm(p.cfg) })), active: raw.active, history: Array.isArray(raw.history) ? raw.history.slice(0, 50) : [], threshold: num(raw.threshold, 10, 90, 50), sudden: raw.sudden !== false };
      if (!S.profiles.length) S = null;
    }
    if (!S) { S = { profiles: builtins(), active: 'home', history: [], threshold: 50, sudden: true }; migrateOld(S.profiles); S.profiles.forEach((p) => { p.cfg = norm(p.cfg); }); save(); }
    if (!S.profiles.some((p) => p.id === S.active)) S.active = S.profiles[0].id;
  }
  function save() { try { store.set(KEY, S); } catch { /* storage full or blocked */ } }
  const active = () => S.profiles.find((p) => p.id === S.active) || S.profiles[0];
  const pname = (p) => p.name || t('al2_pf_' + p.key);
  load();

  /* ---------- vibration ---------- */
  const canVibrate = () => typeof navigator.vibrate === 'function';
  function parseCustom(s) {
    const a = String(s).split(/[,\s]+/).filter(Boolean).map(Number);
    if (!a.length || a.length > 10 || a.some((n) => !Number.isFinite(n) || n < 10 || n > 2000) || a.reduce((x, y) => x + y, 0) > 5000) return null;
    return a;
  }
  const patternOf = (b) => (b.pattern === 'custom' ? parseCustom(b.custom) || PATTERNS.double : PATTERNS[b.pattern]);
  function vibrate(b) { if (!canVibrate()) return false; try { return navigator.vibrate(patternOf(b)) !== false; } catch { return false; } }

  /* ---------- voice ---------- */
  const synth = window.speechSynthesis;
  const SPEECH = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };
  let vlist = [];
  const loadVoices = () => { try { vlist = synth ? synth.getVoices() : []; } catch { vlist = []; } };
  loadVoices(); if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', () => { loadVoices(); renderVoiceNote(); renderDash(); });
  function voiceFor(lang) {
    const l = vlist.filter((v) => String(v.lang).toLowerCase().replace('_', '-').startsWith(lang));
    return l.find((v) => v.lang.toLowerCase().replace('_', '-') === SPEECH[lang].toLowerCase()) || l[0] || null;
  }
  const hasSpeech = () => !!synth && typeof SpeechSynthesisUtterance !== 'undefined';
  // Returns 'ok', 'unsupported' or 'novoice'. A Tamil or Hindi message is never read by an English voice.
  function speakText(text, v) {
    if (!hasSpeech()) return 'unsupported';
    loadVoices(); const voice = voiceFor(v.lang);
    if (!voice && v.lang !== 'en') return 'novoice';
    try {
      synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = SPEECH[v.lang]; if (voice) u.voice = voice; u.rate = v.rate; u.volume = v.volume; synth.speak(u);
    } catch { return 'unsupported'; }
    return 'ok';
  }

  /* ---------- visual layers (one set on the page, one set inside the preview stage) ---------- */
  function makeLayers(host, inStage) {
    const L = {};
    L.tint = document.createElement('div'); L.tint.className = 'alert-flash'; L.tint.setAttribute('aria-hidden', 'true');
    L.border = document.createElement('div'); L.border.className = 'alert-border'; L.border.setAttribute('aria-hidden', 'true');
    L.full = document.createElement('div'); L.full.className = 'alert-full'; L.full.hidden = true; L.full.setAttribute('role', 'alert');
    L.full.innerHTML = '<div class="af-card"><p class="af-msg"></p><div class="btn-row af-actions"><button type="button" class="btn af-read" hidden></button><button type="button" class="btn solid af-close"></button></div></div>';
    L.bar = document.createElement('div'); L.bar.className = 'alert-bar'; L.bar.setAttribute('role', 'alert'); L.bar.hidden = true;
    L.bar.innerHTML = '<span class="msg"></span> <button type="button" class="btn af-read" hidden></button> <button type="button" class="btn solid af-close"></button>';
    [L.tint, L.border, L.full, L.bar].forEach((e) => { if (inStage) e.classList.add('in'); host.appendChild(e); });
    L.timers = []; L.prevFocus = null;
    return L;
  }
  function clearLayers(L, keepText) {
    L.timers.forEach(clearTimeout); L.timers = [];
    ['tint', 'border'].forEach((k) => { L[k].className = (k === 'tint' ? 'alert-flash' : 'alert-border') + (L[k].classList.contains('in') ? ' in' : ''); L[k].style.animation = ''; });
    if (!keepText) { L.bar.hidden = true; L.full.hidden = true; L.bar.classList.remove('hc', 'big'); L.full.classList.remove('hc'); }
  }
  function applyVisual(L, cfg, msg, opt = {}) {
    const v = cfg.visual; clearLayers(L);
    const steady = reduced() || !(v.flash || opt.force);
    const rate = SPEEDS[v.speed] || 2, secs = v.secs;
    const colorCls = 'c-' + v.color;
    const anim = (el, name) => { el.classList.add(colorCls); if (steady) el.classList.add('steady'); else { el.style.animation = `${name} ${1 / rate}s steps(1) ${secs * rate}`; el.classList.add('on'); } };
    const wantTint = v.full || (!v.border && !v.banner) || ((v.flash || opt.force) && !v.border && !v.full);
    if (v.border) anim(L.border, 'aborder');
    if (wantTint || v.full) anim(L.tint, 'aflash');
    if (v.banner) {
      L.bar.querySelector('.msg').textContent = msg; L.bar.classList.toggle('hc', v.hc); L.bar.classList.toggle('big', v.large); L.bar.hidden = false;
    }
    if (v.full) {
      L.full.querySelector('.af-msg').textContent = msg; L.full.classList.toggle('hc', v.hc); L.full.hidden = false;
    }
    if (!v.banner && !v.full) { // border or tint only: still give screen readers the text
      L.bar.querySelector('.msg').textContent = msg; L.bar.classList.add('sr-only'); L.bar.hidden = false;
    } else L.bar.classList.remove('sr-only');
    const lbl = t('al_banner_close');
    $$('.af-close', L.bar).concat($$('.af-close', L.full)).forEach((b) => { b.textContent = lbl; });
    if (opt.read) $$('.af-read', L.bar).concat($$('.af-read', L.full)).forEach((b) => { b.textContent = t('al2_read_aloud'); b.hidden = false; b.onclick = opt.read; });
    else $$('.af-read', L.bar).concat($$('.af-read', L.full)).forEach((b) => { b.hidden = true; });
    L.timers.push(setTimeout(() => { clearLayers(L, true); }, secs * 1000 + 150));
    return { steady };
  }
  let live = null;
  function liveLayers() { if (!live) { live = makeLayers(document.body, false); live.bar.classList.add('live'); live.full.classList.add('live'); const close = () => dismiss(); $$('.af-close', live.bar).concat($$('.af-close', live.full)).forEach((b) => { b.onclick = close; }); } return live; }
  function dismiss() {
    if (!live) return; clearLayers(live); const f = live.prevFocus; live.prevFocus = null;
    if (f && document.contains(f) && typeof f.focus === 'function') { try { f.focus({ preventScroll: true }); } catch { /* ignore */ } }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && live && (!live.bar.hidden || !live.full.hidden)) dismiss(); });

  /* ---------- history ---------- */
  function record(category, methods, source) {
    S.history.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: new Date().toISOString(), category, methods, source });
    S.history = S.history.slice(0, 50); save(); if (IA.view === 'alerts') renderHistory();
  }

  /* ---------- the one entry point everything uses ---------- */
  // opts: category, source ('manual' | 'test' | 'sound' | 'planner' | 'emergency'), force (emergency flash), only ('visual' | 'vibration' | 'voice' for tests)
  function fire(msg, opts = {}) {
    const p = active(), cfg = opts.cfg || p.cfg, cat = opts.category || 'custom', source = opts.source || 'manual', only = opts.only || '';
    const text = msg || msgIn(cat, uiLang());
    const out = { methods: [], vibrate: null, voice: null };
    const doVisual = only ? only === 'visual' : (cfg.visual.on || opts.force);
    const doVib = only ? only === 'vibration' : (opts.vib !== undefined ? !!opts.vib : cfg.vib.on);
    const doVoice = only ? only === 'voice' : (cfg.voice.on && cfg.voice.auto);
    if (doVisual) {
      const L = liveLayers(); if (!L.prevFocus) L.prevFocus = document.activeElement;
      const readBtn = !only && cfg.voice.on && !cfg.voice.auto ? () => speakText(msg && cat === 'custom' ? msg : msgIn(cat, cfg.voice.lang), cfg.voice) : null;
      const r = applyVisual(L, cfg, text, { force: opts.force, read: readBtn });
      out.methods.push('visual'); out.steady = r.steady;
      if (cfg.visual.full && !L.full.hidden) { const b = L.full.querySelector('.af-close'); if (b) { try { b.focus({ preventScroll: true }); } catch { /* ignore */ } } }
    }
    if (doVib) { out.vibrate = canVibrate() ? (vibrate(cfg.vib) ? 'ok' : 'blocked') : 'unsupported'; if (out.vibrate === 'ok') out.methods.push('vibration'); }
    if (doVoice) { out.voice = speakText(msg && cat === 'custom' ? msg : msgIn(cat, cfg.voice.lang), cfg.voice); if (out.voice === 'ok') out.methods.push('voice'); }
    if (opts.record !== false && out.methods.length) record(only ? 'test' : cat, out.methods, source);
    return out;
  }
  // Used by the daily planner reminders and the Emergency Centre "Flash screen" button.
  IA.alertUser = (msg, o = {}) => fire(msg, { category: o.category || (o.force ? 'emergency' : 'custom'), source: o.source || (o.force ? 'emergency' : 'planner'), force: !!o.force, vib: o.vib });

  /* ---------- the page ---------- */
  let draft = clone(active().cfg), dirty = false, stage = null;
  const el = (id) => document.getElementById(id);
  const say = (id, txt) => { const n = el(id); if (n) n.textContent = txt; };
  const speedName = (k) => t('al2_' + k).replace(/\s*\(.*\)/, '');
  function renderDash() {
    const p = active(), c = p.cfg;
    say('alpActiveLine', t('al2_active', { name: pname(p) })); say('alsFor', t('al3_editing', { name: pname(p) }));
    const st = (id, on) => { const n = el(id); n.textContent = on ? t('al2_on') : t('al2_off'); n.classList.toggle('on', !!on); };
    st('alpStVisual', c.visual.on); st('alpStVib', c.vib.on); st('alpStVoice', c.voice.on);
    const how = [c.visual.banner && t('al2_banner'), c.visual.border && t('al2_border'), c.visual.full && t('al2_full'), c.visual.hc && t('al2_hc_short')].filter(Boolean).join(', ');
    say('alpSumVisual', c.visual.flash ? `${t('al_' + c.visual.color) || c.visual.color}, ${speedName(c.visual.speed)}, ${c.visual.secs} s. ${how}` : `${t('al2_steady')} ${t('al_' + c.visual.color)}, ${c.visual.secs} s. ${how}`);
    say('alpSumVib', canVibrate() ? t('al2_p_' + c.vib.pattern) : t('al2_vib_none_short'));
    const vv = c.voice; const miss = hasSpeech() && vv.lang !== 'en' && !voiceFor(vv.lang);
    say('alpSumVoice', !hasSpeech() ? t('al2_voice_none_short') : `${{ en: 'English', ta: 'தமிழ்', hi: 'हिन्दी' }[vv.lang]}, ${vv.rate}x, ${vv.auto ? t('al2_auto_short') : t('al2_manual_short')}${miss ? '. ' + t('al2_no_voice_short') : ''}`);
  }
  function readForm() {
    const v = draft.visual, b = draft.vib, s = draft.voice;
    v.on = el('alvOn').checked; v.flash = el('alvFlash').checked; v.color = el('alvColor').value; v.speed = el('alvSpeed').value; v.secs = Number(el('alvSecs').value);
    v.banner = el('alvBanner').checked; v.large = el('alvLarge').checked; v.border = el('alvBorder').checked; v.full = el('alvFull').checked; v.hc = el('alvHc').checked;
    b.on = el('albOn').checked; b.pattern = el('albPat').value; b.custom = el('albCustom').value;
    s.on = el('aloOn').checked; s.auto = el('aloAuto').checked; s.lang = el('aloLang').value; s.rate = Number(el('aloRate').value); s.volume = Number(el('aloVol').value);
  }
  function writeForm() {
    const v = draft.visual, b = draft.vib, s = draft.voice;
    el('alvOn').checked = v.on; el('alvFlash').checked = v.flash; el('alvColor').value = v.color; el('alvSpeed').value = v.speed; el('alvSecs').value = String(v.secs);
    el('alvBanner').checked = v.banner; el('alvLarge').checked = v.large; el('alvBorder').checked = v.border; el('alvFull').checked = v.full; el('alvHc').checked = v.hc;
    el('albOn').checked = b.on; el('albPat').value = b.pattern; el('albCustom').value = b.custom;
    el('aloOn').checked = s.on; el('aloAuto').checked = s.auto; el('aloLang').value = s.lang; el('aloRate').value = String(s.rate); el('aloVol').value = String(s.volume);
    el('albCustomWrap').hidden = b.pattern !== 'custom'; renderVibNote(); renderVoiceNote();
  }
  function renderVibNote() {
    const b = draft.vib; let m = '';
    if (!canVibrate()) m = t('al2_vib_none');
    else if (b.pattern === 'custom' && !parseCustom(b.custom)) m = t('al2_custom_bad');
    say('albNote', m);
    el('albCustom').setAttribute('aria-invalid', b.pattern === 'custom' && !parseCustom(b.custom) ? 'true' : 'false');
  }
  function renderVoiceNote() {
    if (!el('aloNote')) return; const s = draft.voice; let m = '';
    if (!hasSpeech()) m = t('al2_voice_none');
    else if (s.lang !== 'en' && !voiceFor(s.lang)) m = t('al2_no_voice', { lang: { ta: 'Tamil', hi: 'Hindi' }[s.lang] });
    say('aloNote', m);
  }
  function setDirty() {
    dirty = JSON.stringify(norm(draft)) !== JSON.stringify(active().cfg);
    el('alpSave').disabled = !dirty; el('alpDiscard').disabled = !dirty; el('alpDirty').hidden = !dirty;
    say('alpSaveStatus', dirty ? t('al2_unsaved') : ''); say('alsDirtyNote', dirty ? t('al3_dirty_hint') : '');
  }
  function onForm() {
    readForm(); el('albCustomWrap').hidden = draft.vib.pattern !== 'custom'; renderVibNote(); renderVoiceNote(); setDirty();
  }
  const PROF_ICON = { home: 'i-home', study: 'i-book', outdoor: 'i-sun', emergency: 'l-siren', night: 'i-moon' };
  function renderProfiles() {
    const box = el('alpProfList'); box.innerHTML = '';
    S.profiles.forEach((p) => {
      const on = p.id === S.active, b = document.createElement('button'); b.type = 'button'; b.className = 'alp-prof'; b.dataset.id = p.id; b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `<span class="alp-prof-ico">${ic(PROF_ICON[p.key] || 'i-sliders')}</span><span class="alp-prof-name">${esc(pname(p))}</span><span class="alp-prof-desc">${esc(p.key ? t('al3_pd_' + p.key) : t('al3_pd_custom'))}</span>${on ? `<span class="alp-prof-tag">${esc(t('al2_active_tag'))}</span>` : ''}`;
      box.appendChild(b);
    });
    el('alpProfDel').disabled = S.profiles.length <= 1;
  }
  async function discardOk() { return !dirty || (await IA.confirmDlg(t('al2_discard_q'))); }
  async function activate(id) {
    if (id === S.active) return; if (!(await discardOk())) return;
    S.active = id; save(); draft = clone(active().cfg); renderAll(); say('alpProfStatus', t('al2_prof_on', { name: pname(active()) }));
  }
  const CAT_ICON = { call: 'phone', doorbell: 'ear', timer: 'history', emergency: 'siren', message: 'msg', device: 'access', noise: 'volume', custom: 'pencil', test: 'check' };
  function renderCats() {
    const box = el('alpCats'); box.innerHTML = '';
    CATS.concat('custom').forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'alp-cat'; b.dataset.cat = c;
      b.innerHTML = `<span class="alp-cat-ico">${ic(CAT_ICON[c])}</span><span>${esc(c === 'custom' ? t('al3_custom_card') : msgIn(c, uiLang()))}</span>`; box.appendChild(b);
    });
  }
  let histAll = false;
  function renderHistory() {
    const ul = el('alpHist'); ul.innerHTML = '';
    const all = el('alpHistAll');
    if (!S.history.length) { ul.innerHTML = `<li class="alp-hist-empty">${esc(t('al2_hist_empty'))}</li>`; el('alpHistClear').disabled = true; all.hidden = true; return; }
    el('alpHistClear').disabled = false;
    const list = histAll ? S.history : S.history.slice(0, 5);
    all.hidden = S.history.length <= 5; all.setAttribute('aria-expanded', String(histAll)); all.textContent = histAll ? t('al3_show_less') : t('al3_view_all', { n: S.history.length - 5 });
    const loc = IA.prefs.lang === 'ta' ? 'ta-IN' : IA.prefs.lang === 'hi' ? 'hi-IN' : 'en-IN';
    list.forEach((h) => {
      const li = document.createElement('li');
      const label = h.category === 'test' ? t('al2_test_cat') : msgIn(h.category, uiLang());
      const chips = (h.methods || []).map((m) => `<span class="alp-chip">${esc(t('al2_m_' + m))}</span>`).join('');
      li.innerHTML = `<span class="alp-hist-ico">${ic(CAT_ICON[h.category] || 'msg')}</span><span class="alp-hist-body"><strong>${esc(label)}</strong><time datetime="${esc(h.at)}">${esc(new Date(h.at).toLocaleString(loc))}</time></span><span class="alp-hist-meth">${chips}<span class="small">${esc(t('al2_src_' + h.source))}</span></span>`;
      ul.appendChild(li);
    });
  }
  function renderSound() {
    el('alThr').value = String(S.threshold); el('alpThrOut').textContent = String(S.threshold); el('alpThrMark').style.left = S.threshold + '%'; el('alSudden').checked = !!S.sudden;
  }
  function renderAll() { renderDash(); renderProfiles(); writeForm(); setDirty(); renderHistory(); renderSound(); renderCats(); renderMicState(); }

  /* quick tests on the dashboard use the SAVED profile */
  function reportTest(kind, r, id) {
    let m = '';
    if (kind === 'visual') m = r.steady ? t('al2_t_visual_steady') : t('al2_t_visual');
    if (kind === 'vibration') m = r.vibrate === 'ok' ? t('al2_t_vib') : r.vibrate === 'unsupported' ? t('al2_vib_none') : t('al2_t_vib_blocked');
    if (kind === 'voice') m = r.voice === 'ok' ? t('al2_t_voice') : r.voice === 'novoice' ? t('al2_no_voice', { lang: { ta: 'Tamil', hi: 'Hindi' }[(draftFor(id)).voice.lang] }) : t('al2_voice_none');
    return m;
  }
  const draftFor = (id) => (id === 'draft' ? draft : active().cfg);
  function quick(kind, which) {
    const cfg = which === 'draft' ? norm(draft) : active().cfg;
    const text = msgIn('test', kind === 'voice' ? cfg.voice.lang : uiLang());
    const r = fire(kind === 'voice' ? text : msgIn('test', uiLang()), { only: kind, cfg, source: 'test', category: 'test' });
    const m = reportTest(kind, r, which === 'draft' ? 'draft' : 'saved');
    say(which === 'draft' ? (kind === 'vibration' ? 'albNote' : 'aloNote') : 'alpQtStatus', m);
    if (which === 'draft') say('alpSaveStatus', m);
  }
  el('alpQtVisual').onclick = () => quick('visual');
  el('alpQtVib').onclick = () => quick('vibration');
  el('alpQtVoice').onclick = () => quick('voice');
  el('albTest').onclick = () => quick('vibration', 'draft');
  el('aloTest').onclick = () => quick('voice', 'draft');

  ['alvOn', 'alvFlash', 'alvColor', 'alvSpeed', 'alvSecs', 'alvBanner', 'alvLarge', 'alvBorder', 'alvFull', 'alvHc', 'albOn', 'albPat', 'albCustom', 'aloOn', 'aloAuto', 'aloLang', 'aloRate', 'aloVol'].forEach((id) => {
    el(id).addEventListener('input', onForm); el(id).addEventListener('change', onForm);
  });
  el('alpPreview').onclick = () => {
    readForm(); const cfg = norm(draft); if (!stage) stage = makeLayers(el('alpStage'), true);
    el('alpStage').classList.add('showing');
    const r = applyVisual(stage, cfg, msgIn('test', uiLang()), {});
    // the stage previews the look only. The page itself is not flashed.
    stage.timers.push(setTimeout(() => { el('alpStage').classList.remove('showing'); }, cfg.visual.secs * 1000 + 3000));
    say('alpSaveStatus', r.steady && cfg.visual.flash ? t('al2_t_visual_steady') : t('al2_preview_ok'));
    if (!cfg.visual.on) say('alpSaveStatus', t('al2_preview_off'));
  };
  el('alpSave').onclick = () => {
    readForm(); if (draft.vib.pattern === 'custom' && !parseCustom(draft.vib.custom)) { say('alpSaveStatus', t('al2_custom_bad')); el('albCustom').focus(); return; }
    active().cfg = norm(draft); draft = clone(active().cfg); save(); renderAll(); say('alpSaveStatus', t('al2_saved', { name: pname(active()) }));
  };
  el('alpDiscard').onclick = () => { draft = clone(active().cfg); writeForm(); setDirty(); say('alpSaveStatus', t('al2_discarded')); };

  el('alpProfList').addEventListener('click', (e) => { const b = e.target.closest('.alp-prof'); if (b) activate(b.dataset.id); });
  el('alpProfNew').onclick = async () => {
    const name = el('alpProfName').value.trim();
    if (!name) { say('alpProfStatus', t('al2_need_name')); el('alpProfName').focus(); return; }
    if (S.profiles.length >= 12) { say('alpProfStatus', t('al2_max_prof')); return; }
    if (S.profiles.some((p) => pname(p).toLowerCase() === name.toLowerCase())) { say('alpProfStatus', t('al2_dup_name')); return; }
    if (!(await discardOk())) return;
    readForm(); const cfg = norm(draft); const id = 'p' + Date.now().toString(36);
    S.profiles.push({ id, key: '', name, cfg }); S.active = id; save(); draft = clone(cfg); el('alpProfName').value = ''; renderAll(); say('alpProfStatus', t('al2_prof_made', { name }));
  };
  el('alpProfRename').onclick = () => {
    const name = el('alpProfName').value.trim(); if (!name) { say('alpProfStatus', t('al2_need_name')); el('alpProfName').focus(); return; }
    if (S.profiles.some((p) => p.id !== S.active && pname(p).toLowerCase() === name.toLowerCase())) { say('alpProfStatus', t('al2_dup_name')); return; }
    active().name = name; save(); el('alpProfName').value = ''; renderDash(); renderProfiles(); say('alpProfStatus', t('al2_prof_renamed', { name }));
  };
  el('alpProfDel').onclick = async () => {
    if (S.profiles.length <= 1) { say('alpProfStatus', t('al2_last_prof')); return; }
    const p = active(); if (!(await IA.confirmDlg(t('al2_del_q', { name: pname(p) })))) return;
    S.profiles = S.profiles.filter((x) => x.id !== p.id); S.active = S.profiles[0].id; save(); draft = clone(active().cfg); renderAll(); say('alpProfStatus', t('al2_prof_deleted', { name: pname(p) }));
  };

  el('alpCats').addEventListener('click', (e) => {
    const b = e.target.closest('.alp-cat'); if (!b) return;
    if (b.dataset.cat === 'custom') { el('alpCustomGo').click(); return; }
    const r = fire('', { category: b.dataset.cat, source: 'manual' }); say('alpQtStatus', summary(r));
  });
  el('alpCustomGo').onclick = () => {
    const txt = el('alpCustomMsg').value.trim().slice(0, 120); if (!txt) { say('alpQtStatus', t('al2_need_text')); el('alpCustomMsg').focus(); return; }
    const r = fire(txt, { category: 'custom', source: 'manual' }); say('alpQtStatus', summary(r));
  };
  function summary(r) {
    if (!r.methods.length) return t('al2_none_shown');
    return t('al2_shown_with', { m: r.methods.map((m) => t('al2_m_' + m)).join(' + ') }) + (r.voice === 'novoice' ? ' ' + t('al2_no_voice', { lang: { ta: 'Tamil', hi: 'Hindi' }[active().cfg.voice.lang] }) : '');
  }
  el('alpHistClear').onclick = async () => { if (!(await IA.confirmDlg(t('al3_clear_q')))) return; S.history = []; histAll = false; save(); renderHistory(); say('alpQtStatus', t('al2_hist_cleared')); };
  el('alpHistAll').onclick = () => { histAll = !histAll; renderHistory(); };

  /* ---------- loud sound watcher ---------- */
  let mic = null, starting = 0;
  const modeBtn = (on) => { const b = el('alMic'); b.textContent = t(on ? 'al_mic_off' : 'al_mic_on'); b.setAttribute('aria-pressed', String(on)); };
  function renderMicState() {
    modeBtn(!!mic);
    if (!mic) say('alSndStatus', t('al_off'));
    el('alpMicBadge').classList.toggle('on', !!mic);
    permState().then((s) => say('alpPerm', mic ? t('al3_mic_live') : t('al2_perm_' + s)));
  }
  async function permState() {
    try { if (navigator.permissions && navigator.permissions.query) { const r = await navigator.permissions.query({ name: 'microphone' }); return r.state === 'granted' ? 'granted' : r.state === 'denied' ? 'denied' : 'prompt'; } } catch { /* not supported */ }
    return 'unknown';
  }
  function stopMic(why) {
    starting++; // cancels a start that is still waiting for the permission prompt
    if (!mic) return;
    const m = mic; mic = null; cancelAnimationFrame(m.raf);
    m.stream.getTracks().forEach((x) => x.stop());
    try { m.src.disconnect(); } catch { /* already gone */ }
    try { m.ctx.close(); } catch { /* already closed */ }
    el('alLevel').style.width = '0%'; el('alpMeter').classList.remove('over'); el('alpMeter').setAttribute('aria-valuenow', '0'); el('alpLevelNum').textContent = '0';
    renderMicState(); if (why) say('alSndStatus', why);
  }
  async function startMic() {
    const id = ++starting;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('alSndStatus', t('al_nomic')); return; }
    say('alSndStatus', t('cp_ask'));
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { if (id === starting) { renderMicState(); say('alSndStatus', e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? t('al_denied') : t('al_nomic')); } return; }
    if (id !== starting || IA.view !== 'alerts') { stream.getTracks().forEach((x) => x.stop()); return; } // the person left while the prompt was open
    const Ctx = window.AudioContext || window.webkitAudioContext; const ctx = new Ctx();
    const an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.6;
    const src = ctx.createMediaStreamSource(stream); src.connect(an); // not connected to the speakers, so nothing is played back
    const time = new Uint8Array(an.fftSize);
    mic = { stream, ctx, src, raf: 0, last: 0, avg: 0, lastText: 0 };
    modeBtn(true); say('alSndStatus', t('al_listening')); renderMicState(); say('alSndStatus', t('al_listening'));
    const tick = () => {
      if (!mic) return;
      an.getByteTimeDomainData(time);
      let sum = 0; for (const v of time) { const d = (v - 128) / 128; sum += d * d; }
      const lvl = Math.min(100, Math.round(Math.sqrt(sum / time.length) * 300));
      el('alLevel').style.width = lvl + '%';
      const now = Date.now();
      if (now - mic.lastText > 200) { mic.lastText = now; el('alpLevelNum').textContent = String(lvl); el('alpMeter').setAttribute('aria-valuenow', String(lvl)); }
      el('alpMeter').classList.toggle('over', lvl >= S.threshold);
      const jump = lvl - mic.avg; mic.avg += (lvl - mic.avg) * 0.03;
      const over = lvl >= S.threshold, sudden = S.sudden && lvl >= 20 && jump >= 25;
      if ((over || sudden) && now - mic.last > 6000) {
        mic.last = now; const r = fire('', { category: 'noise', source: 'sound' });
        say('alSndStatus', t('al2_noise_at', { time: new Date().toLocaleTimeString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN'), why: sudden && !over ? t('al2_why_sudden') : t('al2_why_thr') }));
        if (!r.methods.length) say('alpQtStatus', t('al2_none_shown'));
      }
      mic.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  el('alMic').onclick = () => { if (mic) stopMic(); else startMic(); };
  el('alThr').addEventListener('input', () => { S.threshold = Number(el('alThr').value); el('alpThrOut').textContent = String(S.threshold); el('alpThrMark').style.left = S.threshold + '%'; save(); });
  el('alSudden').addEventListener('change', () => { S.sudden = el('alSudden').checked; save(); });
  window.addEventListener('pagehide', () => stopMic());
  document.addEventListener('visibilitychange', () => { if (document.hidden && mic) stopMic(t('al2_stopped_hidden')); });
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'alerts') { stopMic(); if (drawer.open) drawer.close(); el('view-alerts').classList.remove('with-drawer'); } else renderAll(); });
  document.addEventListener('ia:lang', () => { renderAll(); });
  document.addEventListener('ia:prefs', () => { if (IA.view === 'alerts') renderDash(); });
  IA.stopSoundWatcher = stopMic; // used by tests

  /* ---------- settings drawer ---------- */
  const drawer = el('alpSettings'); let drawerOpener = null;
  // A side drawer (page stays usable beside it) only when enough room is left. Otherwise a modal sheet, e.g. at very large text.
  const wide = () => window.matchMedia && matchMedia('(min-width: 1100px)').matches && window.innerWidth - 27 * parseFloat(getComputedStyle(document.documentElement).fontSize) >= 600;
  function showTab(k) {
    $$('#alpSettings [data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === k)));
    $$('#alpSettings [data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== k; });
  }
  function openSettings(tab, opener) {
    drawerOpener = opener || document.activeElement; showTab(tab || 'visual'); renderAll();
    if (!drawer.open) { if (wide()) { drawer.show(); el('view-alerts').classList.add('with-drawer'); } else drawer.showModal(); }
    const first = $(`#alpSettings [data-panel="${tab || 'visual'}"] input, #alpSettings [data-panel="${tab || 'visual'}"] select`); if (first) first.focus();
  }
  function closeSettings() {
    if (drawer.open) drawer.close(); el('view-alerts').classList.remove('with-drawer');
    const o = drawerOpener; drawerOpener = null;
    if (dirty) say('alpSaveStatus', t('al3_dirty_hint'));
    if (o && document.contains(o) && o.focus) o.focus();
  }
  el('alpOpenSet').onclick = (e) => openSettings('visual', e.currentTarget);
  $$('[data-set]').forEach((b) => b.addEventListener('click', () => openSettings(b.dataset.set, b)));
  $$('#alpSettings [data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  el('alsClose').onclick = closeSettings; el('alsDone').onclick = closeSettings;
  drawer.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSettings(); } });
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); closeSettings(); });
  el('alpStage').inert = true; // preview only: nothing inside it should take focus
  renderAll();
})();
