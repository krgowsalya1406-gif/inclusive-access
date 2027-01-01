/* The seven platform modules: Form Guardian, World Reader, Barrier Radar (axe-core part), Smart Mode,
   Communication Bridge, Accessibility Passport, Accessible Routes, plus the tools page, activity and admin pages.
   Runs after app.js and tools.js and uses the window.IA bridge. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast, store } = IA;
  const I18N = window.I18N;
  const busy = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };
  const spinner = (msg) => `<span class="spin" aria-hidden="true"></span>${esc(msg)}`;
  const TAMIL = /[\u0B80-\u0BFF]/g;
  // 'ta' when most letters are Tamil, otherwise 'en'
  const scriptLang = (text, fallback = 'en') => {
    const letters = (String(text).match(/\p{L}/gu) || []).length;
    if (!letters) return fallback;
    return ((String(text).match(TAMIL) || []).length / letters) > 0.3 ? 'ta' : 'en';
  };
  const sentences = (text) => String(text).replace(/[ \t]+/g, ' ').split(/\n{2,}|(?<=[.!?\u0964])\s+/).map((s) => s.trim()).filter(Boolean);
  const cfgP = { p: null };
  const config = () => (cfgP.p ||= api('/auth/config').catch(() => ({ aiEnabled: false, unknown: true })));
  IA.config = config;
  // A short private history line. Titles only: never the content of a form, photo or text.
  async function logActivity(kind, title) { if (IA.user) { try { await api('/activity', { method: 'POST', body: { kind, title } }); } catch { /* history is optional */ } } }
  const scripts = {};
  const loadScript = (src) => (scripts[src] ||= new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; bad(new Error('load ' + src)); }; document.head.appendChild(s); }));
  const loadCss = (href) => (scripts[href] ||= new Promise((ok, bad) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = ok; l.onerror = () => { delete scripts[href]; bad(new Error('load ' + href)); }; document.head.appendChild(l); }));
  const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const when = (iso) => new Date(iso).toLocaleString(IA.prefs.lang === 'en' ? 'en-IN' : I18N.speech[IA.prefs.lang]);
  const setPref = (k, v) => { IA.prefs[k] = v; IA.savePrefs(); };

  /* ================= tools page ================= */
  async function renderTools() {
    const cfg = await config();
    const ai = !!cfg.aiEnabled, tts = !!window.speechSynthesis, stt = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    const chips = { ai: ai ? t('chip_ai_on') : t('chip_ai_off'), 'ai-optional': ai ? t('chip_ai_on') : t('chip_basic'), ocr: t('chip_device'), net: t('chip_net'), none: '' };
    $$('.svc-chip').forEach((c) => { c.textContent = chips[c.dataset.needs] || ''; });
   
   
  }

  /* ---- search box and category buttons on the AI Tools page ---- */
  let toolCat = '';
  function filterTools() {
    const q = $('#toolQ').value.trim().toLowerCase();
    let shown = 0;
    $$('#view-tools .tool-group').forEach((group) => {
      let n = 0;
      group.querySelectorAll('.tool-card').forEach((card) => {
        const text = [card.querySelector('h3').textContent, card.querySelector('p').textContent, card.dataset.keywords || ''].join(' ').toLowerCase();
        const ok = (!toolCat || group.dataset.group === toolCat) && (!q || text.includes(q));
        card.hidden = !ok; if (ok) n++;
      });
      group.hidden = !n; shown += n;
    });
    $('#toolGroups').classList.toggle('is-all', !toolCat);
    $('#toolNone').hidden = shown > 0;
    $('#toolCount').textContent = shown ? t('tool_count').replace('{n}', shown) : '';
  }
  // In the "All" view the headings are not shown, so every card names its own category
  function labelTools() {
    $$('#view-tools .tool-group').forEach((group) => group.querySelectorAll('.tool-card').forEach((card) => {
      let tag = card.querySelector('.tool-cat');
      if (!tag) { tag = document.createElement('span'); tag.className = 'tool-cat'; card.querySelector('.tool-ic').after(tag); }
      tag.textContent = t('tcat_' + group.dataset.group);
    }));
  }
  labelTools(); document.addEventListener('ia:lang', labelTools);
  $('#toolQ').addEventListener('input', filterTools);
  $('#toolCats').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tcat]'); if (!b) return;
    toolCat = b.dataset.tcat;
    $$('#toolCats button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    filterTools();
  });

  /* ================= OCR (Tesseract.js, runs in the browser, files served from this site) ================= */
  let ocrWorker = null, ocrLangs = '', ocrProgress = null;
  async function getWorker(langs) {
    await loadScript('/vendor/tesseract/tesseract.min.js');
    if (ocrWorker && ocrLangs === langs) return ocrWorker;
    if (ocrWorker) { try { await (await ocrWorker).terminate(); } catch { /* ignore */ } ocrWorker = null; }
    ocrLangs = langs;
    ocrWorker = window.Tesseract.createWorker(langs, 1, {
      workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract-core', langPath: '/vendor/tessdata',
      workerBlobURL: false, gzip: true, logger: (m) => { if (ocrProgress) ocrProgress(m); }
    });
    try { return await ocrWorker; } catch (e) { ocrWorker = null; throw e; }
  }
  // Large photos are scaled down: faster and just as readable
  async function toCanvas(fileOrBlob, maxSide = 2200) {
    const bmp = await createImageBitmap(fileOrBlob, { imageOrientation: 'from-image' });
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    return c;
  }
  async function runOcr(blob, langs, ui) {
    ui.show(0, t('ocr_stage_load'));
    ocrProgress = (m) => {
      const pct = Math.round((m.progress || 0) * 100);
      ui.show(pct, m.status === 'recognizing text' ? t('ocr_stage_read', { n: pct }) : t('ocr_stage_load'));
    };
    try {
      const canvas = await toCanvas(blob);
      const worker = await getWorker(langs);
      const { data } = await worker.recognize(canvas);
      return { text: (data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), confidence: data.confidence };
    } finally { ocrProgress = null; ui.hide(); }
  }
  const progUi = (box, bar, txt) => ({
    show(p, label) { $(box).hidden = false; $(bar).value = p; $(txt).textContent = label; },
    hide() { $(box).hidden = true; }
  });
  IA.runOcr = runOcr;   // Form Guardian (formguardian.js) reads scanned PDF pages with the same OCR worker
  const imgOk = /^image\//;
  function preview(fig, img, blob) { if (img.dataset.url) URL.revokeObjectURL(img.dataset.url); const u = URL.createObjectURL(blob); img.dataset.url = u; img.src = u; fig.hidden = false; }
  const ocrError = (e) => (e && /load|network|fetch/i.test(e.message || '') ? t('ocr_err_load') : t('ocr_err'));

  /* ================= World Reader ================= */
  const rd = { blob: null, stream: null };
  const RD_MAX = 15 * 1024 * 1024;
  function hideOcrAI() { const b = $('#rdOcrAI'); if (b) b.hidden = true; }
  function clearDescription() { const d = $('#rdDesc'); if (d) d.value = ''; const r = $('#rdDescRetry'); if (r) r.hidden = true; }
  const rdSay = (msg, kind = 'info', html = false) => { const s = $('#rdStatus'); s.dataset.kind = kind; if (html) s.innerHTML = msg; else s.textContent = msg; };
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  function rdShowPhoto(blob, name) {
    preview($('#rdPrevBox'), $('#rdPrev'), blob);
    $('#rdDrop').dataset.has = '1';
    $('#rdPrevCap').textContent = `${name || t('rd2_camera_photo')} · ${fmtSize(blob.size)}`;
  }
  function setReaderImage(blob, name) { rd.blob = blob; clearDescription(); hideOcrAI(); rdShowPhoto(blob, name); rdSay(t('forms_ready'), 'ok'); }
  function rdTakeFile(f) {
    if (!f) return false;
    if (!imgOk.test(f.type)) { rdSay(t('forms_type'), 'err'); return false; }
    if (f.size > RD_MAX) { rdSay(t('rd2_too_big'), 'err'); return false; }
    closeCamera(); setReaderImage(f, f.name); return true;
  }
  const pickReader = (e) => { const f = e.target.files[0]; if (!f) return; const ok = rdTakeFile(f); (e.target.id === 'rdFile' ? $('#rdCam') : $('#rdFile')).value = ''; if (!ok) e.target.value = ''; };
  $('#rdFile').addEventListener('change', pickReader); $('#rdCam').addEventListener('change', pickReader);
  $('#rdChoose').onclick = () => $('#rdFile').click();
  $('#rdReplace').onclick = () => $('#rdFile').click();
  $('#rdTake').onclick = () => $('#rdCam').click();
  $('#rdRemove').onclick = () => {
    rd.blob = null; closeCamera(); clearDescription(); hideOcrAI();
    const img = $('#rdPrev'); if (img.dataset.url) { URL.revokeObjectURL(img.dataset.url); delete img.dataset.url; } img.removeAttribute('src');
    $('#rdPrevBox').hidden = true; $('#rdDrop').dataset.has = '0'; $('#rdFile').value = ''; $('#rdCam').value = '';
    rdSay(t('rd2_removed'), 'info'); $('#rdChoose').focus();
  };
  // drag and drop (the buttons above remain the keyboard route)
  const drop = $('#rdDrop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); $('#rdDropH').textContent = t('rd2_drop_over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'dragleave' && drop.contains(e.relatedTarget)) return; drop.classList.remove('is-over'); $('#rdDropH').textContent = t('rd2_drop_h'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) rdTakeFile(f); });
  // language
  $$('input[name="rdLangR"]').forEach((r) => r.addEventListener('change', () => { $('#rdLang').value = r.value; }));
  function closeCamera() { if (rd.stream) { rd.stream.getTracks().forEach((x) => x.stop()); rd.stream = null; } $('#rdVideo').srcObject = null; $('#rdLiveBox').hidden = true; $('#rdLive').setAttribute('aria-expanded', 'false'); }
  $('#rdLive').onclick = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { rdSay(t('cam_none'), 'err'); return; }
    try {
      rd.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const v = $('#rdVideo'); v.srcObject = rd.stream; $('#rdLiveBox').hidden = false; $('#rdLive').setAttribute('aria-expanded', 'true'); await v.play().catch(() => {}); $('#rdSnap').focus(); rdSay(t('rd2_cam_on'), 'info');
    } catch (e) { rdSay(e && e.name === 'NotAllowedError' ? t('cam_denied') : t('cam_none'), 'err'); }
  };
  $('#rdLiveClose').onclick = () => { closeCamera(); $('#rdLive').focus(); };
  $('#rdSnap').onclick = () => {
    const v = $('#rdVideo'); if (!v.videoWidth) { rdSay(t('cam_wait'), 'err'); return; }
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { setReaderImage(b); closeCamera(); $('#rdGo').focus(); } }, 'image/jpeg', 0.92);
  };
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'reader') closeCamera(); });
  const langName = (code) => t(code === 'ta' ? 'rd2_lang_ta' : 'rd2_lang_en');
  function clearTranslation() { const tr = $('#rdTrans'); tr.value = ''; delete tr.dataset.lang; delete $('#rdFromLang').dataset.code; delete $('#rdToLang').dataset.code; $('#rdFromLang').textContent = $('#rdToLang').textContent = t('rd2_none_yet'); }
  $('#rdGo').onclick = async () => {
    if (!rd.blob) { rdSay(t('forms_need_file'), 'err'); $('#rdChoose').focus(); return; }
    const btn = $('#rdGo'); busy(btn, true); rdSay(spinner(t('rd2_reading')), 'busy', true); clearTranslation();
    try {
      const r = await runOcr(rd.blob, $('#rdLang').value, progUi('#rdProg', '#rdProgBar', '#rdProgTxt'));
      // The Tamil model adds invisible joiners after the dot on a letter; they break copy and speech, so they are removed.
      // Very low confidence means the engine was only guessing at noise, so nothing is shown rather than made-up text.
      const unreadable = r.confidence < 35 || (r.text.replace(/[^\p{L}\p{N}]/gu, '').length < 2);
      if (unreadable) r.text = ''; else r.text = r.text.replace(/\u200c/g, '');
      $('#rdText').value = r.text; $('#rdText').lang = r.text ? scriptLang(r.text) : '';
      rdSay(!r.text ? t('ocr_none') : r.confidence < 60 ? t('ocr_low') : t('reader_done'), !r.text || r.confidence < 60 ? 'err' : 'ok');
      $('#rdOcrAI').hidden = !!r.text && r.confidence >= 60;   // weak or empty result: offer to read it with the AI instead
      if (r.text) { logActivity('reader', t('act_reader')); $('#rdText').focus(); if (IA.prefs.readingMode === 'focus') openFocus(sentences(r.text), t('nav_reader')); }
    } catch (e) { console.error(e); rdSay(ocrError(e), 'err'); $('#rdOcrAI').hidden = false; }
    finally { busy(btn, false); }
  };
  // Optional second try: the photo is sent to the AI service only when this button is pressed.
  async function readWithAI() {
    if (!rd.blob) { rdSay(t('forms_need_file'), 'err'); return; }
    const blob = rd.blob, btn = $('#rdOcrAI'); busy(btn, true); rdSay(spinner(t('rd2_ai_reading')), 'busy', true);
    try {
      const c = await toCanvas(blob, 1600);
      const r = await api('/vision', { method: 'POST', body: { image: c.toDataURL('image/jpeg', 0.85).split(',')[1], mime: 'image/jpeg', lang: IA.prefs.lang, detail: 'text' } });
      if (rd.blob !== blob) return;   // a different photo was chosen meanwhile
      if (r.noText || !r.description) { rdSay(t('rd2_ai_none'), 'err'); return; }
      clearTranslation();
      $('#rdText').value = r.description; $('#rdText').lang = scriptLang(r.description);
      rdSay(t('rd2_ai_done'), 'ok'); btn.hidden = true; logActivity('reader', t('act_reader')); $('#rdText').focus();
    } catch (e) { if (rd.blob === blob) rdSay(e.message || t('img_fail'), 'err'); }
    finally { busy(btn, false); }
  }
  $('#rdOcrAI').onclick = readWithAI;
  $('#rdText').addEventListener('input', () => { const v = $('#rdText').value; $('#rdText').lang = v ? scriptLang(v) : ''; });
  $('#rdListen').onclick = () => { const v = $('#rdText').value.trim(); v ? IA.speak(v, t('nav_reader'), scriptLang(v, IA.prefs.lang)) : toast(t('nothing_copy')); };
  $('#rdCopy').onclick = async () => { const v = $('#rdText').value; if (!v.trim()) return toast(t('nothing_copy')); try { await navigator.clipboard.writeText(v); toast(t('ast_copied')); } catch { toast(t('copy_failed')); } };
  $('#rdDownload').onclick = () => {
    const v = $('#rdText').value; if (!v.trim()) return toast(t('nothing_copy'));
    const u = URL.createObjectURL(new Blob([v], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = u; a.download = 'world-reader-text.txt'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000); rdSay(t('rd2_downloaded'), 'ok');
  };
  $('#rdClear').onclick = () => { $('#rdText').value = ''; $('#rdText').lang = ''; clearTranslation(); rdSay(t('rd2_cleared'), 'info'); $('#rdText').focus(); };
  async function translate(to) {
    const text = $('#rdText').value.trim(); if (!text) { rdSay(t('reader_need_text'), 'err'); $('#rdText').focus(); return; }
    const btn = to === 'ta' ? $('#rdToTa') : $('#rdToEn'); busy(btn, true); rdSay(spinner(t('reader_translating')), 'busy', true);
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'translate', message: text, to } });
      $('#rdTrans').value = r.translation; $('#rdTrans').dataset.lang = r.to; $('#rdTrans').lang = r.to;
      const from = scriptLang(text); $('#rdFromLang').dataset.code = from; $('#rdToLang').dataset.code = r.to;
      $('#rdFromLang').textContent = langName(from); $('#rdToLang').textContent = langName(r.to);
      rdSay(t('reader_translated'), 'ok');
    } catch (e) { rdSay(e.message, 'err'); }
    finally { busy(btn, false); }
  }
  $('#rdToTa').onclick = () => translate('ta'); $('#rdToEn').onclick = () => translate('en');
  document.addEventListener('ia:lang', () => { ['#rdFromLang', '#rdToLang'].forEach((s) => { const el = $(s); el.textContent = el.dataset.code ? langName(el.dataset.code) : t('rd2_none_yet'); }); });
  $('#rdListenTrans').onclick = () => { const v = $('#rdTrans').value.trim(); v ? IA.speak(v, t('rd2_tr_h'), $('#rdTrans').dataset.lang || scriptLang(v)) : toast(t('nothing_copy')); };
  $('#rdCopyTrans').onclick = async () => { const v = $('#rdTrans').value; if (!v) return toast(t('nothing_copy')); try { await navigator.clipboard.writeText(v); toast(t('ast_copied')); } catch { toast(t('copy_failed')); } };
  $('#rdListenDesc').onclick = () => { const v = $('#rdDesc').value.trim(); v ? IA.speak(v, t('rd2_desc_h')) : toast(t('nothing_copy')); };
  async function describePhoto() {
    if (!rd.blob) { rdSay(t('forms_need_file'), 'err'); $('#rdChoose').focus(); return; }
    const blob = rd.blob, btn = $('#rdDescribe'), retry = $('#rdDescRetry'); busy(btn, true); busy(retry, true); retry.hidden = true;
    $('#rdDesc').value = ''; $('#rdDesc').placeholder = t('rd2_desc_busy'); rdSay(spinner(t('img_working')), 'busy', true);
    try {
      const c = await toCanvas(blob, 1600);
      const dataUrl = c.toDataURL('image/jpeg', 0.85);
      const r = await api('/vision', { method: 'POST', body: { image: dataUrl.split(',')[1], mime: 'image/jpeg', lang: IA.prefs.lang, detail: 'full' } });
      if (rd.blob !== blob) return;   // a different photo was chosen meanwhile
      $('#rdDesc').value = r.description; rdSay(t('img_done'), 'ok'); logActivity('reader', t('act_reader')); $('#rdDesc').focus();
    } catch (e) { if (rd.blob === blob) { rdSay(e.message || 'The description could not be made. Please try again.', 'err'); retry.hidden = false; } }
    finally { busy(btn, false); busy(retry, false); $('#rdDesc').placeholder = t('rd2_desc_ph'); }
  }
  $('#rdDescribe').onclick = describePhoto; $('#rdDescRetry').onclick = describePhoto;

  /* ================= Focus reader (one piece at a time) ================= */
  const fd = { pieces: [], i: 0, label: '' };
  function renderFocus() {
    const n = fd.pieces.length;
    $('#fdText').textContent = fd.pieces[fd.i] || ''; $('#fdBar').max = n; $('#fdBar').value = fd.i + 1; $('#fdTxt').textContent = t('forms_wiz_n', { i: fd.i + 1, n });
    $('#fdBack').disabled = fd.i === 0; $('#fdNext').disabled = fd.i >= n - 1;
  }
  function openFocus(pieces, label) {
    const list = pieces.map((p) => String(p).trim()).filter(Boolean);
    if (!list.length) return toast(t('nothing_copy'));
    fd.pieces = list; fd.i = 0; fd.label = label || ''; renderFocus();
    const dlg = $('#focusDlg'); if (!dlg.open) dlg.showModal(); $('#fdText').focus();
  }
  IA.focusRead = openFocus;
  const fdMove = (d) => { fd.i = Math.min(fd.pieces.length - 1, Math.max(0, fd.i + d)); renderFocus(); $('#fdText').focus(); IA.stopSpeaking(); };
  $('#fdNext').onclick = () => fdMove(1); $('#fdBack').onclick = () => fdMove(-1);
  $('#fdListen').onclick = () => { const p = fd.pieces[fd.i]; IA.speak(p, fd.label, scriptLang(p, IA.prefs.lang)); };
  $('#fdClose').onclick = () => $('#focusDlg').close();
  $('#focusDlg').addEventListener('close', IA.stopSpeaking);
  $('#focusDlg').addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') fdMove(1); else if (e.key === 'ArrowLeft') fdMove(-1); });

  /* ================= Smart Mode ================= */
  // One result at a time (simple sentences or steps). With the one-piece-at-a-time reader on, the result is shown as one piece
  // with Previous / Next; otherwise all of it is shown. The reader choice is the same preference as the Accessibility Passport's.
  const sm = { view: null, simple: '', steps: [], done: new Set(), i: 0 };
  const smLangNow = () => $('#smLang').value || IA.prefs.lang;
  const smReaderOn = () => IA.prefs.readingMode === 'focus';
  const smPieces = () => (sm.view === 'steps' ? sm.steps : sm.view === 'simple' ? sentences(sm.simple) : []);
  const smResultText = () => (sm.view === 'steps' ? sm.steps.map((s, i) => `${i + 1}. ${s}`).join('\n') : sm.view === 'simple' ? sm.simple : '');
  function renderSmart() {
    const pieces = smPieces(), n = pieces.length, rd = smReaderOn();
    $('#smResult').hidden = !n;
    if (!n) return;
    $('#smResTitle').textContent = t(sm.view === 'steps' ? 'smart_steps_title' : 'smart_simple_out');
    $('#smSimpleBox').hidden = sm.view !== 'simple' || rd;
    $('#smStepsBox').hidden = sm.view !== 'steps' || rd;
    $('#smReader').hidden = !rd;
    if (sm.view === 'simple') $('#smSimpleOut').value = sm.simple;
    if (sm.view === 'steps') {
      const cur = sm.steps.findIndex((_, i) => !sm.done.has(i));
      $('#smStepList').innerHTML = sm.steps.map((s, i) => `<li class="${sm.done.has(i) ? 'done' : ''}${i === cur ? ' current' : ''}"><input type="checkbox" id="st${i}" data-i="${i}" ${sm.done.has(i) ? 'checked' : ''} /><label for="st${i}">${esc(s)}</label></li>`).join('');
      $('#smBar').max = Math.max(1, n); $('#smBar').value = sm.done.size; $('#smBarTxt').textContent = t('smart_done_n', { d: sm.done.size, n });
    }
    if (rd) {
      sm.i = Math.min(n - 1, Math.max(0, sm.i));
      $('#smRdText').textContent = (sm.view === 'steps' ? `${sm.i + 1}. ` : '') + pieces[sm.i];
      $('#smRdBar').max = n; $('#smRdBar').value = sm.i + 1; $('#smRdTxt').textContent = t(sm.view === 'steps' ? 'smart_step_n' : 'smart_piece_n', { i: sm.i + 1, n });
      $('#smPrev').disabled = sm.i === 0; $('#smNext').disabled = sm.i >= n - 1;
    }
  }
  const smShow = (view) => { sm.view = view; sm.i = 0; renderSmart(); $('#smResTitle').focus({ preventScroll: true }); $('#smResult').scrollIntoView({ block: 'nearest' }); };
  $('#smStepList').addEventListener('change', (e) => { const i = +e.target.dataset.i; e.target.checked ? sm.done.add(i) : sm.done.delete(i); renderSmart(); $('#st' + i)?.focus(); });
  const smMove = (d) => { sm.i += d; IA.stopSpeaking(); renderSmart(); $('#smRdText').focus({ preventScroll: true }); };
  $('#smNext').onclick = () => smMove(1); $('#smPrev').onclick = () => smMove(-1);
  $('#smReader').addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && !$('#smNext').disabled) smMove(1); else if (e.key === 'ArrowLeft' && !$('#smPrev').disabled) smMove(-1); });
  const smText = () => $('#smText').value.trim();
  const smNeed = () => { $('#smStatus').textContent = t('simp_need'); $('#smText').focus(); };
  $('#smSimplify').onclick = async () => {
    const text = smText(); if (!text) return smNeed();
    const btn = $('#smSimplify'); busy(btn, true); $('#smStatus').innerHTML = spinner(t('simp_working'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'simplify', message: text, lang: smLangNow() } });
      sm.simple = String(r.reply || '').trim(); $('#smStatus').textContent = r.note || t('simp_done'); logActivity('simplify', t('act_simplify'));
      smShow('simple');
    } catch (e) { $('#smStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };
  $('#smSteps').onclick = async () => {
    const text = smText(); if (!text) return smNeed();
    const btn = $('#smSteps'); busy(btn, true); $('#smStatus').innerHTML = spinner(t('smart_steps_working'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'steps', message: text, lang: smLangNow() } });
      sm.steps = (r.steps || []).map((s) => String(s).trim()).filter(Boolean); sm.done = new Set();
      $('#smStatus').textContent = r.ai ? t('smart_steps_ready', { n: sm.steps.length }) : t('smart_steps_basic', { n: sm.steps.length });
      logActivity('steps', t('act_steps')); smShow('steps');
    } catch (e) { $('#smStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };
  $('#smRead').onclick = () => { const v = smText(); if (!v) return smNeed(); $('#smStatus').textContent = ''; IA.speak(v, t('nav_smart'), scriptLang(v, smLangNow())); };
  $('#smListen').onclick = () => {
    const pieces = smPieces(); if (!pieces.length) return toast(t('nothing_copy'));
    const v = smReaderOn() ? pieces[sm.i] : smResultText().replace(/\n/g, ' ');
    IA.speak(v, t(sm.view === 'steps' ? 'smart_steps_title' : 'smart_simple_out'), scriptLang(v, smLangNow()));
  };
  $('#smCopy').onclick = async () => { const v = smResultText(); if (!v) return toast(t('nothing_copy')); try { await navigator.clipboard.writeText(v); toast(t('ast_copied')); } catch { toast(t('copy_failed')); } };
  $('#smSimple').onchange = (e) => setPref('simpleMode', e.target.checked);
  $('#smFocusPref').onchange = (e) => setPref('readingMode', e.target.checked ? 'focus' : 'normal');
  document.addEventListener('ia:prefs', () => { if (IA.view === 'smart') renderSmart(); });
  document.addEventListener('ia:lang', () => { $('#smLang').value = IA.prefs.lang; renderSmart(); });
  $('#smLang').value = IA.prefs.lang;

  /* The Communication Bridge now lives in bridge.js (cards in bridge-data.js). */
  IA.logActivity = logActivity;

  /* ================= Accessibility Passport ================= */
  const NEED_PLAN = {
    visual: { set: { fontScale: 1.5, contrast: true, lineHeight: 1.8 }, tools: ['reader', 'image'] },
    hearing: { set: {}, tools: ['bridge'], note: 'pp_hearing_note' },
    speech: { set: {}, tools: ['bridge'], note: 'pp_speech_note' },
    cognitive: { set: { simpleMode: true, readingMode: 'focus', dyslexia: true, spacing: true, lineHeight: 1.9, reduceMotion: true }, tools: ['smart', 'forms'] },
    physical: { set: { simpleMode: true, reduceMotion: true }, tools: ['routes'], note: 'pp_physical_note' }
  };
  const selectedNeeds = () => $$('input[name=ppNeed]:checked').map((i) => i.value);
  const merged = (needs) => needs.reduce((m, n) => { for (const [k, v] of Object.entries(NEED_PLAN[n].set)) m[k] = typeof v === 'number' ? Math.max(m[k] || 0, v) : v; return m; }, {});
  const prefLabel = (k, v) => `${t('pl_' + k)}: ${typeof v === 'boolean' ? t(v ? 'on' : 'off') : k === 'fontScale' ? Math.round(v * 100) + '%' : k === 'readingMode' ? t(v === 'focus' ? 'pp2_rs_easy' : 'pp2_rs_normal') : v}`;
  function renderPlan() {
    const needs = selectedNeeds(); const box = $('#ppPlan');
    box.innerHTML = needs.map((n) => {
      const sets = Object.entries(NEED_PLAN[n].set).map(([k, v]) => `<li>${esc(prefLabel(k, v))}</li>`);
      const tools = NEED_PLAN[n].tools.map((x) => `<li><a href="#/${x}">${esc(t('nav_' + x))}</a></li>`);
      return `<p class="plan-h"><strong>${esc(t('need_' + n))}</strong></p><ul>${sets.join('')}${NEED_PLAN[n].note ? `<li>${esc(t(NEED_PLAN[n].note))}</li>` : ''}${tools.join('')}</ul>`;
    }).join('');
    $('#ppSuggest').hidden = !needs.length;
    $('#ppApply').hidden = !needs.some((n) => Object.keys(NEED_PLAN[n].set).length);
  }
  $$('input[name=ppNeed]').forEach((i) => i.addEventListener('change', () => { setPref('needs', selectedNeeds()); renderPlan(); }));
  $('#ppApply').onclick = () => {
    const set = merged(selectedNeeds()); Object.assign(IA.prefs, set); if (set.spacing && !IA.prefs.letterSpacing) IA.prefs.letterSpacing = 0.04; IA.prefs.needs = selectedNeeds(); IA.savePrefs(); toast(t('pp_applied')); logActivity('passport', t('act_passport'));
  };

  /* ---- saved status ---- */
  let savedState = 'device';
  function showSaved(state) {
    savedState = state; const box = $('#ppSaved'); if (!box) return;
    const sub = { device: 'pp2_saved_dev', account: 'pp2_saved_acc', saving: 'pp2_saving', error: 'pp2_saved_err' }[state] || 'pp2_saved_dev';
    box.dataset.state = state; $('#ppSavedTxt').textContent = t(sub);
    if (state === 'error') toast(t('pp2_saved_err'));
  }
  document.addEventListener('ia:prefsaved', (e) => showSaved(e.detail));

  /* ---- language, voice ---- */
  function fillLang() {
    const langs = Object.entries(I18N.langs);
    $('#ppLang').innerHTML = langs.map(([k, name]) => `<label class="pp-seg-o"><input type="radio" name="ppLangR" value="${esc(k)}" /><span>${esc(name)}</span></label>`).join('');
    $$('input[name=ppLangR]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { const s = $('#langSel'); s.value = r.value; s.dispatchEvent(new Event('change')); } }));
  }
  function fillPpVoices() {
    const mine = IA.voicesForLang(), all = IA.voices(); const opt = (v) => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`;
    $('#ppVoice').innerHTML = `<option value="">${esc(t(all.length ? 'voice_auto' : 'pp2_voice_none'))}</option>` + mine.map(opt).join('') + all.filter((v) => !mine.includes(v)).map(opt).join('');
    $('#ppVoice').value = all.some((v) => v.voiceURI === IA.prefs.ttsVoice) ? IA.prefs.ttsVoice : '';
  }
  $('#ppTest').onclick = () => { IA.stopSpeaking(); IA.speak(t('pp2_test_say'), '', IA.prefs.lang); };

  /* ---- colours (checked for readable contrast before they are saved) ---- */
  const rgbOf = (s) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s); return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0]; };
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const toHex = (rgb) => '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('');
  function syncColours() {
    const p = IA.prefs, cs = getComputedStyle(document.body);
    $('#ppBg').value = p.bgColor || toHex(rgbOf(cs.backgroundColor)); $('#ppFg').value = p.textColor || toHex(rgbOf(cs.color));
    const note = $('#ppColNote');
    if (p.contrast) note.textContent = t('pp2_col_hc');
    else if (p.bgColor || p.textColor) note.textContent = t('pp2_col_ok', { r: ratio(rgbOf(cs.backgroundColor), rgbOf(cs.color)).toFixed(1) });
    else note.textContent = '';
  }
  function setColour(key, input) {
    const cs = getComputedStyle(document.body), next = input.value;
    const bg = key === 'bgColor' ? hexRgb(next) : rgbOf(cs.backgroundColor), fg = key === 'textColor' ? hexRgb(next) : rgbOf(cs.color);
    const r = ratio(bg, fg);
    if (r < 4.5) { $('#ppColNote').textContent = t('pp2_col_bad', { r: r.toFixed(1) }); toast(t('pp2_col_bad', { r: r.toFixed(1) })); input.value = IA.prefs[key] || toHex(key === 'bgColor' ? rgbOf(cs.backgroundColor) : rgbOf(cs.color)); return; }
    setPref(key, next); $('#ppColNote').textContent = t('pp2_col_ok', { r: r.toFixed(1) });
  }
  $('#ppBg').onchange = () => setColour('bgColor', $('#ppBg'));
  $('#ppFg').onchange = () => setColour('textColor', $('#ppFg'));
  $('#ppColReset').onclick = () => { IA.prefs.bgColor = ''; IA.prefs.textColor = ''; IA.savePrefs(); syncColours(); toast(t('pp2_col_reset_done')); };

  /* ---- syncing the page with the preferences ---- */
  const cursorOk = () => window.matchMedia('(pointer: fine)').matches && window.CSS && CSS.supports('cursor', 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E") 0 0, auto');
  const radio = (name, v) => { $$(`input[name=${name}]`).forEach((r) => { r.checked = r.value === v; }); };
  function syncPassport() {
    const p = IA.prefs, ls = +p.letterSpacing || (p.spacing ? 0.04 : 0);
    $$('input[name=ppNeed]').forEach((i) => { i.checked = (p.needs || []).includes(i.value); });
    $('#ppSize').value = p.fontScale; $('#ppSizeOut').textContent = Math.round(p.fontScale * 100) + '%';
    $('#ppRate').value = p.ttsRate; $('#ppRateOut').textContent = Number(p.ttsRate).toFixed(1) + 'x';
    if (!$('#ppLang input')) fillLang(); radio('ppLangR', p.lang);
    radio('ppReadStyle', p.readingMode || 'normal'); radio('ppTheme', p.theme); radio('ppLinks', p.linkStyle || 'default'); radio('ppCursor', p.cursorSize || 'normal');
    $('#ppLine').value = p.lineHeight; $('#ppLineOut').textContent = Number(p.lineHeight).toFixed(1);
    $('#ppLetter').value = ls; $('#ppLetterOut').textContent = ls ? '+' + Math.round(ls * 100) / 100 + ' em' : t('pp2_letter_default');
    $('#ppContrast').checked = p.contrast; $('#ppSimple').checked = !!p.simpleMode; $('#ppMotion').checked = p.reduceMotion; $('#ppDyslexia').checked = p.dyslexia; $('#ppDyslexia2').checked = p.dyslexia;
    $('#smSimple').checked = !!p.simpleMode; $('#smFocusPref').checked = p.readingMode === 'focus';
    $('#ppWhere').textContent = t(IA.user ? 'pp2_where_acc' : 'pp2_where_dev');
    $('#ppAccount').hidden = !IA.user; $('#ppGuest').hidden = !!IA.user;
    const ok = cursorOk(); $$('input[name=ppCursor]').forEach((r) => { r.disabled = !ok; }); $('#ppCursorNote').hidden = ok;
    showSaved(IA.user ? 'account' : 'device'); syncColours(); fillPpVoices(); renderPlan();
  }
  $('#ppSize').oninput = (e) => setPref('fontScale', +e.target.value);
  $('#ppRate').oninput = (e) => setPref('ttsRate', +e.target.value);
  $('#ppVoice').onchange = (e) => setPref('ttsVoice', e.target.value);
  $$('input[name=ppReadStyle]').forEach((r) => r.addEventListener('change', () => { if (r.checked) setPref('readingMode', r.value); }));
  $$('input[name=ppTheme]').forEach((r) => r.addEventListener('change', () => { if (r.checked) setPref('theme', r.value); }));
  $$('input[name=ppLinks]').forEach((r) => r.addEventListener('change', () => { if (r.checked) setPref('linkStyle', r.value); }));
  $$('input[name=ppCursor]').forEach((r) => r.addEventListener('change', () => { if (r.checked) setPref('cursorSize', r.value); }));
  $('#ppLine').oninput = (e) => setPref('lineHeight', +e.target.value);
  $('#ppLetter').oninput = (e) => { const v = +e.target.value; IA.prefs.spacing = v > 0; IA.prefs.letterSpacing = v; IA.savePrefs(); };
  $('#ppContrast').onchange = (e) => setPref('contrast', e.target.checked);
  $('#ppSimple').onchange = (e) => setPref('simpleMode', e.target.checked);
  $('#ppMotion').onchange = (e) => setPref('reduceMotion', e.target.checked);
  $('#ppDyslexia').onchange = (e) => setPref('dyslexia', e.target.checked);
  $('#ppDyslexia2').onchange = (e) => setPref('dyslexia', e.target.checked);

  /* ---- passport file: versioned JSON ---- */
  const hexOk = (v) => v === '' || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v));
  const PASSPORT_KEYS = { fontScale: (v) => typeof v === 'number' && v >= 0.8 && v <= 2, lineHeight: (v) => typeof v === 'number' && v >= 1.2 && v <= 2.6, letterSpacing: (v) => typeof v === 'number' && v >= 0 && v <= 0.2, contrast: (v) => typeof v === 'boolean', dyslexia: (v) => typeof v === 'boolean', spacing: (v) => typeof v === 'boolean', reduceMotion: (v) => typeof v === 'boolean', theme: (v) => ['light', 'dark', 'system'].includes(v), cb: (v) => ['none', 'rg', 'by', 'mono'].includes(v), lang: (v) => !!I18N.langs[v], ttsRate: (v) => typeof v === 'number' && v >= 0.5 && v <= 2, simpleMode: (v) => typeof v === 'boolean', readingMode: (v) => ['normal', 'focus'].includes(v), needs: (v) => Array.isArray(v) && v.every((x) => NEED_PLAN[x]), bgColor: hexOk, textColor: hexOk, linkStyle: (v) => ['default', 'underline', 'bold', 'highlight'].includes(v), cursorSize: (v) => ['normal', 'large', 'xlarge'].includes(v) };
  const PASSPORT_VERSION = 2; // version 1 files (before colours, links and cursor) are still accepted
  $('#ppDownload').onclick = () => {
    const prefs = {}; for (const k of Object.keys(PASSPORT_KEYS)) if (IA.prefs[k] !== undefined) prefs[k] = IA.prefs[k];
    download('accessibility-passport.json', new Blob([JSON.stringify({ app: 'inclusive-access-passport', version: PASSPORT_VERSION, exportedAt: new Date().toISOString(), preferences: prefs }, null, 2)], { type: 'application/json' }));
    $('#ppMoveStatus').textContent = t('pp2_dl_ok'); toast(t('pp2_dl_ok'));
  };
  $('#ppImport').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; const st = $('#ppMoveStatus');
    try {
      if (f.size > 20000) throw new Error('big');
      const j = JSON.parse(await f.text());
      if (j.app !== 'inclusive-access-passport' || !j.preferences || typeof j.preferences !== 'object' || Array.isArray(j.preferences)) throw new Error('shape');
      if (!Number.isInteger(j.version) || j.version < 1 || j.version > PASSPORT_VERSION) throw new Error('version');
      const ok = {}; for (const [k, v] of Object.entries(j.preferences)) if (PASSPORT_KEYS[k] && PASSPORT_KEYS[k](v)) ok[k] = v;
      if (!Object.keys(ok).length) throw new Error('empty');
      if (!(await IA.confirmDlg(t('pp2_imp_q', { n: Object.keys(ok).length })))) { e.target.value = ''; return; }
      const lang = ok.lang; delete ok.lang; Object.assign(IA.prefs, ok); if ('letterSpacing' in ok) IA.prefs.spacing = ok.letterSpacing > 0; IA.savePrefs();
      if (lang && lang !== IA.prefs.lang) { const s = $('#langSel'); s.value = lang; s.dispatchEvent(new Event('change')); }
      syncPassport(); const msg = t('pp_imported', { n: Object.keys(ok).length + (lang ? 1 : 0) }); st.textContent = msg; toast(msg);
    } catch (err) { st.textContent = t(err.message === 'version' ? 'pp2_imp_newer' : 'pp_import_bad'); toast(st.textContent); }
    e.target.value = '';
  };
  $('#ppExport').onclick = async () => {
    try {
      const res = await fetch('/api/auth/export', { headers: { Authorization: 'Bearer ' + IA.token } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t('err_generic'));
      download('inclusive-access-my-data.json', await res.blob()); toast(t('pp2_data_ok')); $('#ppMoveStatus').textContent = t('pp2_data_ok');
    } catch (err) { toast(err.message); $('#ppMoveStatus').textContent = err.message; }
  };

  /* ---- delete account: a confirmation window that asks for the password ---- */
  const delDlg = $('#ppDelDlg');
  $('#ppDelOpen').onclick = () => { $('#ppDelPass').value = ''; $('#ppDelStatus').textContent = ''; delDlg.showModal(); $('#ppDelPass').focus(); };
  $('#ppDelCancel').onclick = () => { $('#ppDelPass').value = ''; delDlg.close(); $('#ppDelOpen').focus(); };
  $('#ppDelForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const pw = $('#ppDelPass').value; const st = $('#ppDelStatus');
    if (!pw) { st.textContent = t('pp_delete_need'); $('#ppDelPass').focus(); return; }
    const go = $('#ppDelGo'); go.disabled = true;
    try {
      await api('/auth/me', { method: 'DELETE', body: { password: pw } });
      IA.setToken(null); IA.user = null; ['ia_cards', 'ia_bridge', 'ia_checks'].forEach((k) => store.set(k, null)); $('#ppDelPass').value = ''; delDlg.close();
      toast(t('pp_deleted')); IA.navigate('home');
    } catch (err) { st.textContent = err.message; $('#ppDelPass').focus(); }
    finally { go.disabled = false; }
  });

  /* Accessible Routes now lives in routes.js. */
  const catLabel = (c) => t('bar_' + c);

  /* The My Activity page itself lives in activity.js. */
  async function renderAdmin() {
    const ok = !!(IA.user && IA.user.isAdmin);
    $('#admDenied').hidden = ok; $('#admBody').hidden = !ok; if (!ok) return;
    try {
      const s = await api('/barriers/admin/stats');
      const lbl = { users: 'adm_users', saved: 'adm_saved', resources: 'adm_resources', feedback: 'adm_feedback', activity: 'adm_activity', reportsNew: 'adm_new', reportsAll: 'adm_all' };
      $('#admStats').innerHTML = Object.keys(lbl).map((k) => `<div><dt>${esc(t(lbl[k]))}</dt><dd>${s[k]}</dd></div>`).join('');
      const r = await api('/barriers/admin/list');
      const cur = (v) => (v === 'reviewed' ? 'approved' : v === 'dismissed' ? 'rejected' : v);
      $('#admReports').innerHTML = r.reports.length ? r.reports.map((x) => `<li><p><strong>${esc(catLabel(x.category))}</strong>${x.place_name ? ' - ' + esc(x.place_name) : ''} <span class="meta">(${x.lat.toFixed(4)}, ${x.lng.toFixed(4)}) ${esc(when(x.created_at))}</span></p><p>${esc(x.description)}</p>
        ${x.place_ref ? `<p class="meta"><a href="https://www.openstreetmap.org/${esc(x.place_ref)}" target="_blank" rel="noopener noreferrer">${esc(x.place_ref)}</a></p>` : ''}
        <div class="btn-row">${x.has_photo ? `<button type="button" class="btn ghost sm" data-photo="${x.id}">${esc(t('adm_photo'))}<span class="sr"> #${x.id}</span></button>` : ''}
        <div class="field"><label for="adm${x.id}">${esc(t('adm_status'))}</label><select id="adm${x.id}" data-rid="${x.id}">${['new', 'approved', 'rejected'].map((v) => `<option value="${v}" ${cur(x.status) === v ? 'selected' : ''}>${esc(t('adm_s_' + v))}</option>`).join('')}</select></div></div></li>`).join('') : `<li>${esc(t('adm_none'))}</li>`;
    } catch (e) { $('#admReports').innerHTML = `<li>${esc(e.message)}</li>`; }
  }
  $('#admReports').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-photo]'); if (!b) return;
    try {
      const r = await api(`/barriers/admin/${b.dataset.photo}/photo`); const d = document.createElement('dialog'); d.className = 'dlg wide'; d.setAttribute('aria-label', t('adm_photo'));
      d.innerHTML = `<img src="${r.src}" alt="${esc(t('adm_photo_alt'))}" style="max-width:100%;max-height:70vh" /><div class="btn-row"><button type="button" class="btn solid" autofocus>${esc(t('em_close'))}</button></div>`;
      document.body.appendChild(d); d.addEventListener('click', (ev) => { if (ev.target.closest('button')) d.close(); }); d.addEventListener('close', () => { d.remove(); b.focus(); }); d.showModal();
    } catch (err) { toast(err.message); }
  });
  $('#admReports').addEventListener('change', async (e) => { const id = e.target.dataset.rid; if (!id) return; try { await api('/barriers/admin/' + id, { method: 'PATCH', body: { status: e.target.value } }); toast(t('adm_saved_ok')); } catch (err) { toast(err.message); } });

  /* ================= wiring ================= */
  const onView = (v) => {
    if (v === 'tools') renderTools();
    if (v === 'passport') syncPassport();
    if (v === 'smart') syncPassport();
    if (v === 'admin') renderAdmin();
  };
  document.addEventListener('ia:view', (e) => onView(e.detail));
  document.addEventListener('ia:auth', () => {
    $('#navAdmin').hidden = !(IA.user && IA.user.isAdmin);
    if (IA.view === 'admin') renderAdmin();
    if (IA.view === 'passport' || IA.view === 'smart') syncPassport();
    if (IA.view === 'tools') renderTools();
  });
  document.addEventListener('ia:prefs', () => { if (IA.view === 'passport' || IA.view === 'smart') syncPassport(); });
  document.addEventListener('ia:voices', () => { if (IA.view === 'passport') fillPpVoices(); });
  document.addEventListener('ia:lang', () => { onView(IA.view); });
  onView(IA.view);
})();
