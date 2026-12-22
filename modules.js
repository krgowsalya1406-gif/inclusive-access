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
    const row = [[t('svc_ai'), ai], [t('svc_tts'), tts], [t('svc_stt'), stt], [t('svc_login'), !!IA.user]];
    $('#svcRow').innerHTML = row.map(([k, v]) => `<li>${esc(k)}: ${esc(t(v ? 'on' : 'off'))}</li>`).join('');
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
    $('#toolNone').hidden = shown > 0;
    $('#toolCount').textContent = shown ? t('tool_count').replace('{n}', shown) : '';
  }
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
  const imgOk = /^image\//;
  function preview(fig, img, blob) { if (img.dataset.url) URL.revokeObjectURL(img.dataset.url); const u = URL.createObjectURL(blob); img.dataset.url = u; img.src = u; fig.hidden = false; }
  const ocrError = (e) => (e && /load|network|fetch/i.test(e.message || '') ? t('ocr_err_load') : t('ocr_err'));

  /* ================= Form Guardian ================= */
  const frm = { blob: null, questions: [], answers: [], step: 0, steps: [], summary: '' };
  function pickFormFile(e) {
    const f = e.target.files[0]; if (!f) return;
    $('#frmStatus').textContent = '';
    if (/^text\/plain/.test(f.type) || /\.txt$/i.test(f.name)) {
      if (f.size > 200000) { $('#frmStatus').textContent = t('forms_big'); return; }
      f.text().then((x) => { $('#frmText').value = x.slice(0, 8000); frm.blob = null; $('#frmStatus').textContent = t('forms_text_loaded'); });
    } else if (imgOk.test(f.type)) { frm.blob = f; preview($('#frmPrevBox'), $('#frmPrev'), f); $('#frmStatus').textContent = t('forms_ready'); }
    else $('#frmStatus').textContent = t('forms_type');
    if (e.target.id === 'frmFile') $('#frmCam').value = ''; else $('#frmFile').value = '';
  }
  $('#frmFile').addEventListener('change', pickFormFile); $('#frmCam').addEventListener('change', pickFormFile);
  $('#frmGo').onclick = async () => {
    if (!frm.blob) { $('#frmStatus').textContent = t('forms_need_file'); $('#frmFile').focus(); return; }
    const btn = $('#frmGo'); busy(btn, true); $('#frmStatus').textContent = '';
    try {
      const r = await runOcr(frm.blob, $('#frmLang').value, progUi('#frmProg', '#frmProgBar', '#frmProgTxt'));
      $('#frmText').value = r.text;
      $('#frmStatus').textContent = !r.text ? t('ocr_none') : r.confidence < 60 ? t('ocr_low') : t('forms_read_done');
      if (r.text) $('#frmText').focus();
    } catch (e) { console.error(e); $('#frmStatus').textContent = ocrError(e); }
    finally { busy(btn, false); }
  };
  $('#frmListenText').onclick = () => { const v = $('#frmText').value.trim(); v ? IA.speak(v, t('forms_title_short'), scriptLang(v, IA.prefs.lang)) : toast(t('nothing_copy')); };

  const reqBadge = (q) => (q.required ? `<span class="badge">${esc(t('required'))}</span>` : '');
  function renderQuestions() {
    $('#frmQs').innerHTML = frm.questions.map((q, i) => `<li data-i="${i}">
      <p class="q-title">${esc(q.question)}${reqBadge(q)}</p>
      ${q.simple ? `<p class="q-simple">${esc(q.simple)}</p>` : ''}${q.example ? `<p class="q-ex">${esc(t('example'))}: ${esc(q.example)}</p>` : ''}
      <div class="field"><label for="ans${i}">${esc(t('forms_answer'))}</label><input id="ans${i}" data-i="${i}" value="${esc(frm.answers[i] || '')}" autocomplete="off" /></div>
      <div class="btn-row"><button type="button" class="btn ghost" data-listen="${i}">${esc(t('listen'))}</button></div></li>`).join('');
  }
  $('#frmQs').addEventListener('input', (e) => { if (e.target.dataset.i !== undefined && e.target.tagName === 'INPUT') { frm.answers[+e.target.dataset.i] = e.target.value; e.target.closest('li').classList.remove('missing'); if (frm.step === +e.target.dataset.i && $('#wizAns')) $('#wizAns').value = e.target.value; } });
  $('#frmQs').addEventListener('click', (e) => { const b = e.target.closest('[data-listen]'); if (b) { const q = frm.questions[+b.dataset.listen]; IA.speak([q.question, q.simple].filter(Boolean).join('. '), t('forms_title_short')); } });
  const missingList = () => frm.questions.map((q, i) => ({ q, i })).filter((x) => x.q.required && !String(frm.answers[x.i] || '').trim());
  function checkMissing() {
    const miss = missingList(); const box = $('#frmMissing');
    $$('#frmQs li').forEach((li) => li.classList.toggle('missing', miss.some((m) => m.i === +li.dataset.i)));
    box.classList.toggle('warn', miss.length > 0); box.hidden = false;
    const anyReq = frm.questions.some((q) => q.required);
    box.innerHTML = miss.length ? `<strong>${esc(t('forms_missing', { n: miss.length }))}</strong><ul>${miss.map((m) => `<li>${esc(m.q.question)}</li>`).join('')}</ul>`
      : esc(anyReq ? t('forms_none_missing') : t('forms_no_required'));
    return miss;
  }
  $('#frmCheck').onclick = () => { checkMissing(); $('#frmMissing').focus(); };
  function renderWiz() {
    const n = frm.questions.length; if (!n) { $('#frmWiz').hidden = true; return; }
    $('#frmWiz').hidden = false;
    const i = Math.min(frm.step, n); const done = i >= n;
    $('#wizBar').max = n; $('#wizBar').value = Math.min(i + (done ? 0 : 1), n); $('#wizTxt').textContent = done ? t('forms_wiz_done') : t('forms_wiz_n', { i: i + 1, n });
    $('#wizBack').disabled = i === 0; $('#wizNext').textContent = i >= n - 1 && !done ? t('forms_wiz_finish') : t('next'); $('#wizNext').disabled = done;
    if (done) {
      const miss = missingList();
      $('#wizCard').innerHTML = miss.length ? `<h4>${esc(t('forms_missing', { n: miss.length }))}</h4><ul>${miss.map((m) => `<li>${esc(m.q.question)}</li>`).join('')}</ul>` : `<h4>${esc(t('forms_all_done'))}</h4><p>${esc(t('forms_check_again'))}</p>`;
      return;
    }
    const q = frm.questions[i];
    $('#wizCard').innerHTML = `<h4>${esc(q.question)}${reqBadge(q)}</h4>${q.simple ? `<p>${esc(q.simple)}</p>` : ''}${q.example ? `<p class="q-ex">${esc(t('example'))}: ${esc(q.example)}</p>` : ''}
      <div class="field"><label for="wizAns">${esc(t('forms_answer'))}</label><input id="wizAns" value="${esc(frm.answers[i] || '')}" autocomplete="off" /></div>
      <div class="btn-row"><button type="button" class="btn ghost" id="wizListen">${esc(t('listen'))}</button></div>`;
    $('#wizAns').addEventListener('input', (e) => { frm.answers[i] = e.target.value; const f = $('#ans' + i); if (f) f.value = e.target.value; });
    $('#wizListen').onclick = () => IA.speak([q.question, q.simple, q.example && `${t('example')}: ${q.example}`].filter(Boolean).join('. '), t('forms_title_short'));
  }
  $('#wizNext').onclick = () => { frm.step++; renderWiz(); (frm.step >= frm.questions.length ? $('#wizCard h4') : $('#wizAns')).focus?.(); };
  $('#wizBack').onclick = () => { frm.step = Math.max(0, frm.step - 1); renderWiz(); $('#wizAns')?.focus(); };
  $('#frmReadAll').onclick = () => {
    const parts = [frm.summary, ...frm.questions.map((q, i) => `${i + 1}. ${q.question}. ${q.simple || ''}`), ...frm.steps];
    const v = parts.filter(Boolean).join(' ');
    v ? IA.speak(v, t('forms_title_short')) : toast(t('nothing_copy'));
  };
  $('#frmStop').onclick = IA.stopSpeaking;
  $('#frmExplain').onclick = async () => {
    const text = $('#frmText').value.trim();
    if (text.length < 10) { $('#frmStatus').textContent = t('forms_need_text'); $('#frmText').focus(); return; }
    const btn = $('#frmExplain'); busy(btn, true); $('#frmStatus').innerHTML = spinner(t('forms_working'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'form', message: text, lang: IA.prefs.lang } });
      frm.questions = r.questions || []; frm.answers = frm.questions.map(() => ''); frm.step = 0; frm.steps = r.steps || []; frm.summary = r.summary || '';
      $('#frmSummary').textContent = frm.summary;
      const note = $('#frmAiNote'); note.hidden = r.ai; note.textContent = r.ai ? '' : t('forms_no_ai');
      const warn = $('#frmWarn'); const ws = (r.warnings || []).filter((w) => r.ai || !/AI service is not switched on/.test(w));
      warn.hidden = !ws.length; warn.innerHTML = ws.length ? `<strong>${esc(t('forms_check_these'))}</strong><ul>${ws.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '';
      renderQuestions(); renderWiz(); $('#frmMissing').hidden = true;
      $('#frmStepsBox').hidden = !(r.ai && frm.steps.length); $('#frmSteps').innerHTML = r.ai ? frm.steps.map((s) => `<li>${esc(s)}</li>`).join('') : '';
      $('#frmOut').hidden = false;
      $('#frmStatus').textContent = frm.questions.length ? t('forms_found', { n: frm.questions.length }) : t('forms_none_found');
      $('#frmOut').focus();
      logActivity('form', t('act_form'));
      if (IA.prefs.readingMode === 'focus' && frm.questions.length) openFocus(frm.questions.map((q) => [q.question, q.simple].filter(Boolean).join('. ')), t('forms_title_short'));
    } catch (e) { $('#frmStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };

  /* ================= World Reader ================= */
  const rd = { blob: null, stream: null };
  function setReaderImage(blob) { rd.blob = blob; preview($('#rdPrevBox'), $('#rdPrev'), blob); $('#rdStatus').textContent = t('forms_ready'); }
  const pickReader = (e) => { const f = e.target.files[0]; if (!f) return; if (!imgOk.test(f.type)) { $('#rdStatus').textContent = t('forms_type'); return; } setReaderImage(f); (e.target.id === 'rdFile' ? $('#rdCam') : $('#rdFile')).value = ''; };
  $('#rdFile').addEventListener('change', pickReader); $('#rdCam').addEventListener('change', pickReader);
  function closeCamera() { if (rd.stream) { rd.stream.getTracks().forEach((x) => x.stop()); rd.stream = null; } $('#rdVideo').srcObject = null; $('#rdLiveBox').hidden = true; }
  $('#rdLive').onclick = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#rdStatus').textContent = t('cam_none'); return; }
    try {
      rd.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const v = $('#rdVideo'); v.srcObject = rd.stream; $('#rdLiveBox').hidden = false; await v.play().catch(() => {}); $('#rdSnap').focus();
    } catch (e) { $('#rdStatus').textContent = e && e.name === 'NotAllowedError' ? t('cam_denied') : t('cam_none'); }
  };
  $('#rdLiveClose').onclick = () => { closeCamera(); $('#rdLive').focus(); };
  $('#rdSnap').onclick = () => {
    const v = $('#rdVideo'); if (!v.videoWidth) { $('#rdStatus').textContent = t('cam_wait'); return; }
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { setReaderImage(b); closeCamera(); $('#rdGo').focus(); } }, 'image/jpeg', 0.92);
  };
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'reader') closeCamera(); });
  $('#rdGo').onclick = async () => {
    if (!rd.blob) { $('#rdStatus').textContent = t('forms_need_file'); $('#rdFile').focus(); return; }
    const btn = $('#rdGo'); busy(btn, true); $('#rdStatus').textContent = ''; $('#rdTrans').value = '';
    try {
      const r = await runOcr(rd.blob, $('#rdLang').value, progUi('#rdProg', '#rdProgBar', '#rdProgTxt'));
      $('#rdText').value = r.text;
      $('#rdStatus').textContent = !r.text ? t('ocr_none') : r.confidence < 60 ? t('ocr_low') : t('reader_done');
      if (r.text) { logActivity('reader', t('act_reader')); $('#rdText').focus(); if (IA.prefs.readingMode === 'focus') openFocus(sentences(r.text), t('nav_reader')); }
    } catch (e) { console.error(e); $('#rdStatus').textContent = ocrError(e); }
    finally { busy(btn, false); }
  };
  $('#rdListen').onclick = () => { const v = $('#rdText').value.trim(); v ? IA.speak(v, t('nav_reader'), scriptLang(v, IA.prefs.lang)) : toast(t('nothing_copy')); };
  async function translate(to) {
    const text = $('#rdText').value.trim(); if (!text) { $('#rdStatus').textContent = t('reader_need_text'); $('#rdText').focus(); return; }
    const btn = to === 'ta' ? $('#rdToTa') : $('#rdToEn'); busy(btn, true); $('#rdStatus').innerHTML = spinner(t('reader_translating'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'translate', message: text, to } });
      $('#rdTrans').value = r.translation; $('#rdTrans').dataset.lang = r.to; $('#rdStatus').textContent = t('reader_translated');
    } catch (e) { $('#rdStatus').textContent = e.message; }
    finally { busy(btn, false); }
  }
  $('#rdToTa').onclick = () => translate('ta'); $('#rdToEn').onclick = () => translate('en');
  $('#rdListenTrans').onclick = () => { const v = $('#rdTrans').value.trim(); v ? IA.speak(v, t('reader_trans'), $('#rdTrans').dataset.lang || scriptLang(v)) : toast(t('nothing_copy')); };
  $('#rdCopyTrans').onclick = async () => { const v = $('#rdTrans').value; if (!v) return toast(t('nothing_copy')); try { await navigator.clipboard.writeText(v); toast(t('copied')); } catch { toast(t('copy_failed')); } };
  $('#rdListenDesc').onclick = () => { const v = $('#rdDesc').value.trim(); v ? IA.speak(v, t('reader_desc')) : toast(t('nothing_copy')); };
  $('#rdDescribe').onclick = async () => {
    if (!rd.blob) { $('#rdStatus').textContent = t('forms_need_file'); $('#rdFile').focus(); return; }
    const btn = $('#rdDescribe'); busy(btn, true); $('#rdStatus').innerHTML = spinner(t('img_working'));
    try {
      const c = await toCanvas(rd.blob, 1600);
      const dataUrl = c.toDataURL('image/jpeg', 0.85);
      const r = await api('/vision', { method: 'POST', body: { image: dataUrl.split(',')[1], mime: 'image/jpeg', lang: IA.prefs.lang, detail: 'full' } });
      $('#rdDesc').value = r.description; $('#rdStatus').textContent = t('img_done'); logActivity('reader', t('act_reader'));
    } catch (e) { $('#rdStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };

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

  /* ================= Barrier Radar: axe-core part ================= */
  const IMPACT = ['critical', 'serious', 'moderate', 'minor'], WEIGHT = { critical: 10, serious: 6, moderate: 3, minor: 1 };
  // The checked page is cleaned (scripts, event handlers, base, frames, redirects removed), shown in a sandboxed frame
  // that may only run our own axe-core script, and cannot load anything from the internet.
  function cleanPage(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html'); // inert: nothing runs while parsing
    doc.querySelectorAll('script, noscript, base, iframe, frame, frameset, object, embed, applet, meta[http-equiv], link[rel~=import], link[rel~=prefetch], link[rel~=preload]').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((n) => {
      for (const at of [...n.attributes]) {
        if (/^on/i.test(at.name) || (/^(href|src|action|formaction|xlink:href|srcdoc)$/i.test(at.name) && /^\s*(javascript|data:text\/html)/i.test(at.value))) n.removeAttribute(at.name);
      }
    });
    const csp = doc.createElement('meta'); csp.httpEquiv = 'Content-Security-Policy';
    csp.content = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:";
    (doc.head || doc.documentElement.insertBefore(doc.createElement('head'), doc.body)).prepend(csp);
    const ax = doc.createElement('script'); ax.src = '/vendor/axe/axe.min.js'; (doc.body || doc.documentElement).appendChild(ax);
    return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
  }
  async function runAxe(html) {
    const fr = document.createElement('iframe');
    fr.setAttribute('sandbox', 'allow-same-origin allow-scripts');
    fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.title = 'checked page';
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none';
    fr.srcdoc = cleanPage(html);
    const ready = new Promise((ok, bad) => {
      const done = () => (fr.contentWindow && fr.contentWindow.axe ? ok() : bad(new Error('axe did not load')));
      fr.onload = done; setTimeout(() => bad(new Error('timeout')), 15000);
    });
    document.body.appendChild(fr);
    try {
      await ready;
      return await fr.contentWindow.axe.run(fr.contentDocument, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    } finally { fr.remove(); }
  }
  const wcagTags = (tags) => tags.filter((x) => /^wcag\d{3,}$/.test(x)).map((x) => x.replace('wcag', '').split('').join('.')).join(', ');
  function axeText(res, head) {
    const lines = [head, ''];
    res.violations.forEach((v) => { lines.push(`[${(v.impact || 'minor').toUpperCase()}] ${v.help} - ${v.nodes.length} element(s)${wcagTags(v.tags) ? ` (WCAG ${wcagTags(v.tags)})` : ''}`, `  ${v.description}`, `  More: ${v.helpUrl}`); v.nodes.slice(0, 5).forEach((n) => lines.push(`  - ${n.html.replace(/\s+/g, ' ').slice(0, 160)}`)); lines.push(''); });
    return lines.join('\n');
  }
  function renderAxe(res, target, textFn, staticReport) {
    const v = res.violations.slice().sort((a, b) => IMPACT.indexOf(a.impact || 'minor') - IMPACT.indexOf(b.impact || 'minor'));
    const score = Math.max(0, 100 - v.reduce((s, x) => s + (WEIGHT[x.impact || 'minor'] || 1), 0));
    const total = v.reduce((s, x) => s + x.nodes.length, 0);
    const groups = v.map((x) => `<details class="issue" data-sev="${esc(x.impact || 'minor')}"><summary><span class="tag">${esc(t('sev_' + (x.impact || 'minor')))}</span>${esc(x.help)} (${x.nodes.length})</summary>
      <div class="body"><p>${esc(x.description)}</p>${wcagTags(x.tags) ? `<p><strong>WCAG:</strong> ${esc(wcagTags(x.tags))}</p>` : ''}
      <ul>${x.nodes.slice(0, 5).map((n) => `<li><code>${esc(n.html.replace(/\s+/g, ' ').slice(0, 160))}</code><br><span class="meta">${esc((n.failureSummary || '').split('\n').slice(1, 3).join(' '))}</span></li>`).join('')}</ul>
      ${x.nodes.length > 5 ? `<p class="hint">${esc(t('chk_more', { n: x.nodes.length - 5 }))}</p>` : ''}
      <p><a href="${esc(x.helpUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('chk_axe_learn'))}</a></p></div></details>`).join('');
    const out = $('#chkDeepOut');
    out.innerHTML = `<h2 id="chkAxeTitle">${esc(t('chk_axe_title'))}</h2>
      <p class="lead small"><strong>${esc(t('chk_axe_score', { n: score }))}</strong> - ${esc(t('chk_axe_found', { rules: v.length, n: total }))}</p>
      <div class="btn-row"><button type="button" class="btn ghost" id="chkAxeDl">${esc(t('chk_axe_download'))}</button></div>
      ${v.length ? groups : `<p class="lead small">${esc(t('chk_axe_none'))}</p>`}
      <p class="hint limits">${esc(t('chk_axe_limits'))}</p>`;
    out.hidden = false;
    $('#chkAxeDl').onclick = () => download('accessibility-report-full.txt', new Blob([[staticReport ? textFn(staticReport) : '', '', axeText(res, `axe-core engine results - ${target}`)].join('\n')], { type: 'text/plain;charset=utf-8' }));
  }
  document.addEventListener('ia:checked', async (e) => {
    const { report, html, deep, reportText } = e.detail;
    logActivity('checker', t('act_checker'));
    if (!deep) return;
    const out = $('#chkDeepOut');
    if (!html) { out.hidden = false; out.innerHTML = `<p class="hint">${esc(t('chk_axe_nohtml'))}</p>`; return; }
    out.hidden = false; out.innerHTML = `<p class="hint">${spinner(t('chk_axe_working'))}</p>`;
    try { renderAxe(await runAxe(html), report.target, reportText, report); }
    catch (err) { console.error(err); out.innerHTML = `<p class="error" role="alert">${esc(t('chk_axe_fail'))}</p>`; }
  });

  /* ================= Smart Mode ================= */
  const sm = { steps: [], done: new Set() };
  function renderSteps() {
    const list = $('#smStepList'), n = sm.steps.length;
    const cur = sm.steps.findIndex((_, i) => !sm.done.has(i));
    list.innerHTML = sm.steps.map((s, i) => `<li class="${sm.done.has(i) ? 'done' : ''}${i === cur ? ' current' : ''}"><input type="checkbox" id="st${i}" data-i="${i}" ${sm.done.has(i) ? 'checked' : ''} /><label for="st${i}">${esc(s)}</label></li>`).join('');
    $('#smBar').max = Math.max(1, n); $('#smBar').value = sm.done.size; $('#smBarTxt').textContent = t('smart_done_n', { d: sm.done.size, n });
    $('#smStepsBox').hidden = !n;
  }
  $('#smStepList').addEventListener('change', (e) => { const i = +e.target.dataset.i; e.target.checked ? sm.done.add(i) : sm.done.delete(i); renderSteps(); $('#st' + i)?.focus(); });
  const smText = () => $('#smText').value.trim();
  $('#smSimplify').onclick = async () => {
    const text = smText(); if (!text) { $('#smStatus').textContent = t('simp_need'); $('#smText').focus(); return; }
    const btn = $('#smSimplify'); busy(btn, true); $('#smStatus').innerHTML = spinner(t('simp_working'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'simplify', message: text, lang: IA.prefs.lang } });
      $('#smSimpleOut').value = r.reply; $('#smSimpleBox').hidden = false; $('#smStatus').textContent = r.note || t('simp_done'); logActivity('simplify', t('act_simplify'));
      if (IA.prefs.readingMode === 'focus') openFocus(sentences(r.reply), t('smart_simple_out'));
    } catch (e) { $('#smStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };
  $('#smListen').onclick = () => { const v = $('#smSimpleOut').value.trim(); v ? IA.speak(v, t('smart_simple_out'), scriptLang(v, IA.prefs.lang)) : toast(t('nothing_copy')); };
  $('#smSteps').onclick = async () => {
    const text = smText(); if (!text) { $('#smStatus').textContent = t('simp_need'); $('#smText').focus(); return; }
    const btn = $('#smSteps'); busy(btn, true); $('#smStatus').innerHTML = spinner(t('smart_steps_working'));
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'steps', message: text, lang: IA.prefs.lang } });
      sm.steps = r.steps || []; sm.done = new Set(); renderSteps();
      $('#smStatus').textContent = r.ai ? t('smart_steps_ready', { n: sm.steps.length }) : t('smart_steps_basic', { n: sm.steps.length });
      logActivity('steps', t('act_steps'));
      if (IA.prefs.readingMode === 'focus') openFocus(sm.steps, t('smart_steps_title'));
      else $('#smStepsBox').scrollIntoView({ block: 'nearest' });
    } catch (e) { $('#smStatus').textContent = e.message; }
    finally { busy(btn, false); }
  };
  $('#smFocus').onclick = () => {
    const out = $('#smSimpleOut').value.trim(), text = smText();
    if (sm.steps.length) return openFocus(sm.steps, t('smart_steps_title'));
    const src = out || text; if (!src) { $('#smStatus').textContent = t('simp_need'); $('#smText').focus(); return; }
    openFocus(sentences(src), t('nav_smart'));
  };
  $('#smStepsFocus').onclick = () => openFocus(sm.steps, t('smart_steps_title'));
  $('#smStepsListen').onclick = () => sm.steps.length && IA.speak(sm.steps.map((s, i) => `${i + 1}. ${s}`).join(' '), t('smart_steps_title'), scriptLang(sm.steps.join(' '), IA.prefs.lang));
  $('#smSimple').onchange = (e) => setPref('simpleMode', e.target.checked);
  $('#smFocusPref').onchange = (e) => setPref('readingMode', e.target.checked ? 'focus' : 'normal');

  /* ================= Communication Bridge ================= */
  // Tamil wording was written by an AI and needs native-speaker review before launch.
  const BUILT = {
    needs: [['💧', 'Water', 'தண்ணீர்', 'I need water.', 'எனக்குத் தண்ணீர் வேண்டும்.'], ['🍚', 'Food', 'உணவு', 'I am hungry.', 'எனக்குப் பசிக்கிறது.'], ['🚻', 'Toilet', 'கழிவறை', 'I need to use the toilet.', 'நான் கழிவறைக்குச் செல்ல வேண்டும்.'], ['🆘', 'Help', 'உதவி', 'Please help me.', 'தயவுசெய்து எனக்கு உதவுங்கள்.'], ['💊', 'Medicine', 'மருந்து', 'I need my medicine.', 'எனக்கு என் மருந்து வேண்டும்.'], ['😣', 'Pain', 'வலி', 'I am in pain.', 'எனக்கு வலிக்கிறது.'], ['🛏️', 'Rest', 'ஓய்வு', 'I want to rest.', 'நான் ஓய்வெடுக்க வேண்டும்.']],
    feelings: [['😊', 'Happy', 'மகிழ்ச்சி', 'I am happy.', 'நான் மகிழ்ச்சியாக இருக்கிறேன்.'], ['😢', 'Sad', 'வருத்தம்', 'I feel sad.', 'எனக்கு வருத்தமாக இருக்கிறது.'], ['😨', 'Scared', 'பயம்', 'I am scared.', 'எனக்குப் பயமாக இருக்கிறது.'], ['🥶', 'Cold', 'குளிர்', 'I am cold.', 'எனக்குக் குளிர்கிறது.'], ['🥵', 'Hot', 'வெப்பம்', 'I am hot.', 'எனக்கு வெப்பமாக இருக்கிறது.'], ['🤒', 'Unwell', 'உடல்நலமில்லை', 'I do not feel well.', 'எனக்கு உடல்நிலை சரியில்லை.']],
    questions: [['🚻', 'Where toilet?', 'கழிவறை எங்கே?', 'Where is the toilet?', 'கழிவறை எங்கே இருக்கிறது?'], ['💰', 'How much?', 'விலை?', 'How much does this cost?', 'இதன் விலை என்ன?'], ['🔁', 'Say again', 'மீண்டும்', 'Can you say that again?', 'மீண்டும் சொல்ல முடியுமா?'], ['🐢', 'Slowly', 'மெதுவாக', 'Please speak slowly.', 'தயவுசெய்து மெதுவாகப் பேசுங்கள்.'], ['❓', 'Do not understand', 'புரியவில்லை', 'I do not understand.', 'எனக்குப் புரியவில்லை.'], ['🕒', 'Time?', 'நேரம்?', 'What time is it?', 'இப்போது மணி என்ன?']],
    polite: [['👋', 'Hello', 'வணக்கம்', 'Hello.', 'வணக்கம்.'], ['🙏', 'Thank you', 'நன்றி', 'Thank you.', 'நன்றி.'], ['🤝', 'Please', 'தயவுசெய்து', 'Please.', 'தயவுசெய்து.'], ['😔', 'Sorry', 'மன்னிக்கவும்', 'Sorry.', 'மன்னிக்கவும்.'], ['✅', 'Yes', 'ஆம்', 'Yes.', 'ஆம்.'], ['❌', 'No', 'இல்லை', 'No.', 'இல்லை.'], ['✋', 'Wait', 'காத்திருங்கள்', 'Please wait.', 'தயவுசெய்து காத்திருங்கள்.'], ['💬', 'I use this to speak', 'இது என் குரல்', 'I use this device to speak.', 'நான் பேசுவதற்கு இந்தச் சாதனத்தைப் பயன்படுத்துகிறேன்.']]
  };
  const br = { group: 'needs', mine: [], local: store.get('ia_cards', []) };
  const brLang = () => (document.querySelector('input[name=brLang]:checked') || {}).value || 'en';
  const brAppend = (text) => { const el = $('#brText'); el.value = (el.value.trim() + ' ' + text).trim(); el.focus(); if ($('#brAuto').checked) brSpeak(); };
  function brSpeak() {
    const v = $('#brText').value.trim(); if (!v) { $('#brStatus').textContent = t('bridge_empty'); $('#brText').focus(); return; }
    $('#brStatus').textContent = ''; IA.speak(v, t('nav_bridge'), scriptLang(v, brLang()));
    if (!br.logged) { br.logged = true; logActivity('communicate', t('act_bridge')); }
  }
  function renderBuiltIn() {
    $('#brTabs').innerHTML = Object.keys(BUILT).map((g) => `<button type="button" data-g="${g}" aria-pressed="${g === br.group}">${esc(t('bg_' + g))}</button>`).join('');
    const lang = brLang();
    $('#brGrid').innerHTML = BUILT[br.group].map((c, i) => `<li><button type="button" class="aac-card" data-b="${i}" lang="${lang}"><span class="em" aria-hidden="true">${c[0]}</span><span>${esc(lang === 'ta' ? c[2] : c[1])}</span></button></li>`).join('');
  }
  $('#brTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { br.group = b.dataset.g; renderBuiltIn(); } });
  $('#brGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) { const c = BUILT[br.group][+b.dataset.b]; brAppend(brLang() === 'ta' ? c[4] : c[3]); } });
  $$('input[name=brLang]').forEach((r) => r.addEventListener('change', () => { renderBuiltIn(); renderMine(); }));
  async function loadMine() {
    if (IA.user) { try { br.mine = (await api('/cards')).cards; } catch { br.mine = []; } } else br.mine = br.local;
    renderMine();
  }
  function renderMine() {
    const lang = brLang();
    $('#brMine').innerHTML = br.mine.length ? br.mine.map((c, i) => `<li><button type="button" class="aac-card" data-m="${i}" lang="${lang}"><span class="em" aria-hidden="true">${esc(c.icon || '💬')}</span><span>${esc(c.label)}</span></button><button type="button" class="btn ghost" data-del="${i}" aria-label="${esc(t('bridge_delete', { name: c.label }))}">${esc(t('delete'))}</button></li>`).join('') : `<li class="hint">${esc(t('bridge_none'))}</li>`;
    $('#brMineNote').textContent = t(IA.user ? 'bridge_note_acct' : 'bridge_note_dev');
    $('#brMove').hidden = !(IA.user && br.local.length);
  }
  $('#brMine').addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]'), d = e.target.closest('[data-del]');
    if (m) { const c = br.mine[+m.dataset.m]; brAppend(brLang() === 'ta' ? (c.text_ta || c.text_en) : (c.text_en || c.text_ta)); }
    if (d) {
      const c = br.mine[+d.dataset.del];
      if (IA.user) { try { await api('/cards/' + c.id, { method: 'DELETE' }); } catch (err) { return toast(err.message); } } else { br.local.splice(+d.dataset.del, 1); store.set('ia_cards', br.local); }
      await loadMine(); $('#brfLabel').focus(); toast(t('bridge_deleted'));
    }
  });
  $('#brForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = { label: $('#brfLabel').value.trim(), icon: $('#brfIcon').value.trim(), text_en: $('#brfEn').value.trim(), text_ta: $('#brfTa').value.trim() };
    if (!c.label || (!c.text_en && !c.text_ta)) { $('#brfStatus').textContent = t('bridge_f_need'); $('#brfLabel').focus(); return; }
    try {
      if (IA.user) await api('/cards', { method: 'POST', body: c });
      else { if (br.local.length >= 60) throw new Error(t('bridge_f_max')); br.local.push(c); store.set('ia_cards', br.local); }
      ['brfLabel', 'brfIcon', 'brfEn', 'brfTa'].forEach((id) => { $('#' + id).value = ''; });
      $('#brfStatus').textContent = t('bridge_added'); await loadMine();
    } catch (err) { $('#brfStatus').textContent = err.message; }
  });
  $('#brMove').onclick = async () => {
    try { for (const c of br.local) await api('/cards', { method: 'POST', body: c }); br.local = []; store.set('ia_cards', []); await loadMine(); toast(t('bridge_moved')); }
    catch (err) { $('#brfStatus').textContent = err.message; }
  };
  $('#brSpeak').onclick = brSpeak; $('#brStop').onclick = IA.stopSpeaking;
  $('#brClear').onclick = () => { $('#brText').value = ''; $('#brText').focus(); };
  $('#brBack').onclick = () => { $('#brText').value = $('#brText').value.trim().split(/\s+/).slice(0, -1).join(' '); $('#brText').focus(); };
  $('#brSave').onclick = () => {
    const v = $('#brText').value.trim(); if (!v) { $('#brStatus').textContent = t('bridge_empty'); return; }
    $(scriptLang(v, brLang()) === 'ta' ? '#brfTa' : '#brfEn').value = v; $('#brfLabel').value = v.split(/\s+/).slice(0, 3).join(' ').slice(0, 40); $('#brfLabel').focus(); $('#brfLabel').select();
    $('#brfStatus').textContent = t('bridge_save_hint');
  };
  $('#brAuto').checked = store.get('ia_bauto', false); $('#brAuto').onchange = (e) => store.set('ia_bauto', e.target.checked);
  // speech to text for the other person
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let hear = null;
  function stopHearing() { if (hear) { const h = hear; hear = null; h.onend = null; try { h.stop(); } catch { /* already stopped */ } } $('#brHear').setAttribute('aria-pressed', 'false'); $('#brHearTxt').textContent = t('bridge_hear'); }
  $('#brHear').onclick = () => {
    if (!SR) { $('#brHearStatus').textContent = t('stt_unsupported'); return; }
    if (hear) { stopHearing(); $('#brHearStatus').textContent = ''; return; }
    IA.stopCommands();
    const r = new SR(); r.lang = I18N.speech[brLang()]; r.continuous = true; r.interimResults = true;
    let finalText = $('#brHeard').value ? $('#brHeard').value + ' ' : '';
    r.onresult = (ev) => { let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const tr = ev.results[i][0].transcript; if (ev.results[i].isFinal) finalText += tr + ' '; else interim += tr; } $('#brHeard').value = (finalText + interim).trim(); };
    r.onerror = (ev) => { $('#brHearStatus').textContent = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? t('stt_denied') : ev.error === 'no-speech' ? t('stt_nospeech') : t('stt_stopped'); if (ev.error !== 'no-speech') stopHearing(); };
    r.onend = () => { if (hear === r) { try { r.start(); } catch { stopHearing(); } } };
    try { r.start(); hear = r; $('#brHear').setAttribute('aria-pressed', 'true'); $('#brHearTxt').textContent = t('bridge_hear_stop'); $('#brHearStatus').textContent = t('stt_listening'); }
    catch { $('#brHearStatus').textContent = t('stt_stopped'); }
  };
  $('#brHearClear').onclick = () => { $('#brHeard').value = ''; };
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'bridge') stopHearing(); });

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
  const prefLabel = (k, v) => `${t('pl_' + k)}: ${typeof v === 'boolean' ? t(v ? 'on' : 'off') : k === 'fontScale' ? Math.round(v * 100) + '%' : k === 'readingMode' ? t('pp_reading_' + v) : v}`;
  function renderPlan() {
    const needs = selectedNeeds(); const box = $('#ppPlan');
    box.innerHTML = needs.map((n) => {
      const sets = Object.entries(NEED_PLAN[n].set).map(([k, v]) => `<li>${esc(prefLabel(k, v))}</li>`);
      const tools = NEED_PLAN[n].tools.map((x) => `<li><a href="#/${x}">${esc(t('nav_' + x))}</a></li>`);
      return `<p class="plan-h"><strong>${esc(t('need_' + n))}</strong></p><ul>${sets.join('')}${NEED_PLAN[n].note ? `<li>${esc(t(NEED_PLAN[n].note))}</li>` : ''}${tools.join('')}</ul>`;
    }).join('');
    $('#ppApply').hidden = !needs.some((n) => Object.keys(NEED_PLAN[n].set).length);
  }
  $$('input[name=ppNeed]').forEach((i) => i.addEventListener('change', () => { setPref('needs', selectedNeeds()); renderPlan(); }));
  $('#ppApply').onclick = () => {
    const set = merged(selectedNeeds()); Object.assign(IA.prefs, set); IA.prefs.needs = selectedNeeds(); IA.savePrefs(); toast(t('pp_applied')); logActivity('passport', t('act_passport'));
  };
  function fillPpVoices() {
    const mine = IA.voicesForLang(), all = IA.voices(); const opt = (v) => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`;
    $('#ppVoice').innerHTML = `<option value="">${esc(t('voice_auto'))}</option>` + mine.map(opt).join('') + all.filter((v) => !mine.includes(v)).map(opt).join('');
    $('#ppVoice').value = all.some((v) => v.voiceURI === IA.prefs.ttsVoice) ? IA.prefs.ttsVoice : '';
  }
  function syncPassport() {
    const p = IA.prefs;
    $$('input[name=ppNeed]').forEach((i) => { i.checked = (p.needs || []).includes(i.value); });
    $('#ppSize').value = p.fontScale; $('#ppSizeOut').textContent = Math.round(p.fontScale * 100) + '%';
    $('#ppRate').value = p.ttsRate; $('#ppRateOut').textContent = Number(p.ttsRate).toFixed(1) + 'x';
    $('#ppLang').innerHTML = $('#langSel').innerHTML; $('#ppLang').value = p.lang;
    $('#ppReading').value = p.readingMode || 'normal';
    $('#ppContrast').checked = p.contrast; $('#ppSimple').checked = !!p.simpleMode; $('#ppMotion').checked = p.reduceMotion; $('#ppDyslexia').checked = p.dyslexia;
    $('#smSimple').checked = !!p.simpleMode; $('#smFocusPref').checked = p.readingMode === 'focus';
    $('#ppWhere').textContent = t(IA.user ? 'sync_account' : 'sync_device');
    $('#ppAccount').hidden = !IA.user; fillPpVoices(); renderPlan();
  }
  $('#ppSize').oninput = (e) => setPref('fontScale', +e.target.value);
  $('#ppRate').oninput = (e) => setPref('ttsRate', +e.target.value);
  $('#ppVoice').onchange = (e) => setPref('ttsVoice', e.target.value);
  $('#ppReading').onchange = (e) => setPref('readingMode', e.target.value);
  $('#ppLang').onchange = (e) => { const s = $('#langSel'); s.value = e.target.value; s.dispatchEvent(new Event('change')); };
  $('#ppContrast').onchange = (e) => setPref('contrast', e.target.checked);
  $('#ppSimple').onchange = (e) => setPref('simpleMode', e.target.checked);
  $('#ppMotion').onchange = (e) => setPref('reduceMotion', e.target.checked);
  $('#ppDyslexia').onchange = (e) => setPref('dyslexia', e.target.checked);
  const PASSPORT_KEYS = { fontScale: (v) => typeof v === 'number' && v >= 0.8 && v <= 2, lineHeight: (v) => typeof v === 'number' && v >= 1.2 && v <= 2.6, contrast: (v) => typeof v === 'boolean', dyslexia: (v) => typeof v === 'boolean', spacing: (v) => typeof v === 'boolean', reduceMotion: (v) => typeof v === 'boolean', theme: (v) => ['light', 'dark', 'system'].includes(v), cb: (v) => ['none', 'rg', 'by', 'mono'].includes(v), lang: (v) => !!I18N.langs[v], ttsRate: (v) => typeof v === 'number' && v >= 0.5 && v <= 2, simpleMode: (v) => typeof v === 'boolean', readingMode: (v) => ['normal', 'focus'].includes(v), needs: (v) => Array.isArray(v) && v.every((x) => NEED_PLAN[x]) };
  $('#ppDownload').onclick = () => {
    const prefs = {}; for (const k of Object.keys(PASSPORT_KEYS)) prefs[k] = IA.prefs[k];
    download('accessibility-passport.json', new Blob([JSON.stringify({ app: 'inclusive-access-passport', version: 1, preferences: prefs }, null, 2)], { type: 'application/json' }));
  };
  $('#ppImport').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; const st = $('#ppMoveStatus');
    try {
      if (f.size > 20000) throw new Error('big');
      const j = JSON.parse(await f.text());
      if (j.app !== 'inclusive-access-passport' || !j.preferences || typeof j.preferences !== 'object') throw new Error('shape');
      const ok = {}; for (const [k, v] of Object.entries(j.preferences)) if (PASSPORT_KEYS[k] && PASSPORT_KEYS[k](v)) ok[k] = v;
      if (!Object.keys(ok).length) throw new Error('empty');
      const lang = ok.lang; delete ok.lang; Object.assign(IA.prefs, ok); IA.savePrefs();
      if (lang && lang !== IA.prefs.lang) $('#ppLang').onchange({ target: { value: lang } });
      st.textContent = t('pp_imported', { n: Object.keys(ok).length + (lang ? 1 : 0) });
    } catch { st.textContent = t('pp_import_bad'); }
    e.target.value = '';
  };
  $('#ppExport').onclick = async () => {
    try {
      const res = await fetch('/api/auth/export', { headers: { Authorization: 'Bearer ' + IA.token } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t('err_generic'));
      download('inclusive-access-my-data.json', await res.blob());
    } catch (err) { toast(err.message); }
  };
  $('#ppDelForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const pw = $('#ppDelPass').value; const st = $('#ppDelStatus');
    if (!pw) { st.textContent = t('pp_delete_need'); $('#ppDelPass').focus(); return; }
    try {
      await api('/auth/me', { method: 'DELETE', body: { password: pw } });
      IA.setToken(null); IA.user = null; ['ia_cards', 'ia_checks'].forEach((k) => store.set(k, null)); $('#ppDelPass').value = '';
      toast(t('pp_deleted')); IA.navigate('home');
    } catch (err) { st.textContent = err.message; }
  });

  /* ================= Accessible Routes ================= */
  const rt = { map: null, lg: null, pick: null, pickMark: null, center: { lat: 8.1833, lng: 77.4119 }, items: [], reports: [], cats: [] };
  const WC = { yes: 'y', designated: 'y', limited: 'l', no: 'n' };
  const haversine = (a, b) => { const R = 6371000, r = (x) => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const pinIcon = (cls, ch) => window.L.divIcon({ className: '', html: `<div class="pin ${cls}">${ch}</div>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
  async function initMap() {
    if (rt.map) { rt.map.invalidateSize(); return; }
    try { await loadCss('/vendor/leaflet/leaflet.css'); await loadScript('/vendor/leaflet/leaflet.js'); }
    catch { $('#rtStatus').textContent = t('routes_lib_fail'); return; }
    rt.map = window.L.map('rtMap', { zoomControl: true }).setView([rt.center.lat, rt.center.lng], 14);
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' }).addTo(rt.map);
    rt.lg = window.L.layerGroup().addTo(rt.map);
    rt.map.on('click', (e) => setPick(e.latlng.lat, e.latlng.lng));
    setPick(rt.center.lat, rt.center.lng, true);
  }
  function setPick(lat, lng, quiet) {
    rt.center = { lat, lng }; rt.pick = { lat, lng };
    if (rt.map) { if (rt.pickMark) rt.pickMark.setLatLng([lat, lng]); else rt.pickMark = window.L.marker([lat, lng], { title: t('routes_chosen'), keyboard: false, zIndexOffset: 1000 }).addTo(rt.map); }
    $('#rtPick').textContent = t('routes_chosen_at', { lat: lat.toFixed(5), lng: lng.toFixed(5) });
    if (!quiet) $('#rtStatus').textContent = t('routes_chosen_hint');
  }
  $('#rtSearchForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const q = $('#rtQuery').value.trim(); if (!q) { $('#rtStatus').textContent = t('routes_need_q'); $('#rtQuery').focus(); return; }
    $('#rtStatus').innerHTML = spinner(t('routes_searching'));
    try {
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error('geo');
      const a = await res.json(); if (!a.length) { $('#rtStatus').textContent = t('routes_notfound'); return; }
      await initMap(); const lat = +a[0].lat, lng = +a[0].lon; rt.map.setView([lat, lng], 16); setPick(lat, lng, true); $('#rtStatus').textContent = t('routes_found_place', { name: a[0].display_name.slice(0, 80) });
    } catch { $('#rtStatus').textContent = t('routes_search_fail'); }
  });
  $('#rtLocate').onclick = async () => {
    if (!navigator.geolocation) { $('#rtStatus').textContent = t('routes_geo_none'); return; }
    $('#rtStatus').innerHTML = spinner(t('routes_locating'));
    navigator.geolocation.getCurrentPosition(async (p) => { await initMap(); rt.map.setView([p.coords.latitude, p.coords.longitude], 16); setPick(p.coords.latitude, p.coords.longitude, true); $('#rtStatus').textContent = t('routes_located'); },
      (err) => { $('#rtStatus').textContent = err.code === 1 ? t('routes_geo_denied') : t('routes_geo_fail'); }, { enableHighAccuracy: true, timeout: 15000 });
  };
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  async function overpass(lat, lng, r) {
    const a = `(around:${r},${lat},${lng})`;
    const q = `[out:json][timeout:25];(nwr["wheelchair"]${a};nwr["toilets:wheelchair"]${a};node["highway"="elevator"]${a};nwr["ramp:wheelchair"]${a};);out center tags 150;`;
    let last;
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(30000) });
        if (!res.ok) throw new Error('status ' + res.status);
        return (await res.json()).elements || [];
      } catch (e) { last = e; }
    }
    throw last;
  }
  const kindOf = (tags) => ['amenity', 'shop', 'tourism', 'leisure', 'healthcare', 'office', 'public_transport', 'railway', 'highway', 'building'].map((k) => tags[k] && `${k === 'highway' && tags[k] === 'elevator' ? 'lift' : tags[k]}`.replace(/_/g, ' ')).find(Boolean) || t('routes_place_generic');
  function toItem(el) {
    const tags = el.tags || {}, lat = el.lat ?? (el.center && el.center.lat), lng = el.lon ?? (el.center && el.center.lon);
    if (lat == null || lng == null) return null;
    const kind = kindOf(tags), wc = tags.wheelchair, lift = tags.highway === 'elevator';
    return { id: `${el.type}/${el.id}`, lat, lng, name: tags.name || tags['name:en'] || null, kind, wc, cls: WC[wc] || 'u', tags, lift };
  }
  function rowsFor(it) {
    const tg = it.tags, rows = [[t('row_wc'), it.wc ? t('wc_val_' + it.wc) || it.wc : t('wc_unknown')]];
    if (tg['toilets:wheelchair']) rows.push([t('row_toilet'), t('wc_val_' + tg['toilets:wheelchair']) || tg['toilets:wheelchair']]);
    if (tg.entrance) rows.push([t('row_entrance'), tg.entrance + (tg['door:width'] ? `, ${tg['door:width']} m` : '')]);
    if (tg['ramp:wheelchair']) rows.push([t('row_ramp'), t('wc_val_' + tg['ramp:wheelchair']) || tg['ramp:wheelchair']]);
    if (it.lift) rows.push([t('row_lift'), t('row_lift_here') + (tg.wheelchair ? '' : '')]);
    if (tg['wheelchair:description']) rows.push([t('row_notes'), tg['wheelchair:description']]);
    return rows;
  }
  const statusText = (it) => (it.cls === 'y' ? t('wc_yes') : it.cls === 'l' ? t('wc_limited') : it.cls === 'n' ? t('wc_no') : t('wc_unknown'));
  const catLabel = (c) => t('bar_' + c);
  function renderPlaces() {
    rt.lg.clearLayers();
    const yesOnly = $('#rtYes').checked;
    const list = rt.items.filter((i) => !yesOnly || i.cls === 'y').map((i) => ({ ...i, d: haversine(rt.center, i) })).sort((a, b) => a.d - b.d);
    const reps = rt.reports.map((r) => ({ ...r, d: haversine(rt.center, r) })).sort((a, b) => a.d - b.d);
    const letter = { y: 'Y', l: 'L', n: 'N', u: '?' };
    const html = [];
    list.forEach((it, idx) => {
      const nm = it.name || `${it.kind[0].toUpperCase()}${it.kind.slice(1)}`;
      const rows = rowsFor(it);
      const mk = window.L.marker([it.lat, it.lng], { icon: pinIcon(it.cls, letter[it.cls]), title: `${nm}: ${statusText(it)}`, alt: nm, keyboard: true }).addTo(rt.lg);
      mk.bindPopup(`<strong>${esc(nm)}</strong><br>${esc(statusText(it))}`); it.marker = mk; it.idx = idx;
      html.push(`<li><h3>${esc(nm)} <span class="lg ${it.cls}" aria-hidden="true">${letter[it.cls]}</span></h3><p class="hint">${esc(it.kind)} - ${Math.round(it.d)} m</p>
        <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${rows.length === 1 ? `<p class="hint">${esc(t('routes_no_more'))}</p>` : ''}
        <div class="btn-row"><button type="button" class="btn ghost" data-show="${idx}">${esc(t('routes_show_map'))}</button><a class="btn ghost" href="https://www.openstreetmap.org/${esc(it.id)}" target="_blank" rel="noopener noreferrer">${esc(t('routes_osm'))}</a></div></li>`);
    });
    reps.forEach((r) => {
      window.L.marker([r.lat, r.lng], { icon: pinIcon('r', '!'), title: `${t('routes_report_lg')}: ${catLabel(r.category)}`, keyboard: true }).addTo(rt.lg).bindPopup(`<strong>${esc(catLabel(r.category))}</strong><br>${esc(t('routes_unverified'))}<br>${esc(r.description)}`);
      html.push(`<li><h3>${esc(catLabel(r.category))} <span class="lg r" aria-hidden="true">!</span></h3><p class="hint">${esc(t('routes_unverified'))} - ${Math.round(r.d)} m - ${esc(when(r.created_at))}</p>${r.place_name ? `<p><strong>${esc(r.place_name)}</strong></p>` : ''}<p>${esc(r.description)}</p></li>`);
    });
    $('#rtList').innerHTML = html.join('') || `<li>${esc(t('routes_empty'))}</li>`;
    rt.shown = list;
  }
  $('#rtList').addEventListener('click', (e) => { const b = e.target.closest('[data-show]'); if (b) { const it = rt.shown[+b.dataset.show]; rt.map.setView([it.lat, it.lng], 18); it.marker.openPopup(); $('#rtMap').scrollIntoView({ block: 'center' }); } });
  $('#rtYes').onchange = () => { if (rt.map && rt.items) renderPlaces(); };
  async function loadReports() {
    try { const r = await api(`/barriers?lat=${rt.center.lat}&lng=${rt.center.lng}&km=${Math.max(0.5, +$('#rtRadius').value / 1000)}`); rt.reports = r.reports; rt.cats = r.categories; }
    catch { rt.reports = []; }
  }
  $('#rtGo').onclick = async () => {
    await initMap(); if (!rt.map) return;
    const btn = $('#rtGo'); busy(btn, true); $('#rtStatus').innerHTML = spinner(t('routes_loading'));
    const r = +$('#rtRadius').value;
    try {
      const [els] = await Promise.all([overpass(rt.center.lat, rt.center.lng, r), loadReports()]);
      const seen = new Set(); rt.items = els.map(toItem).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
      renderPlaces(); rt.map.fitBounds(window.L.latLng(rt.center.lat, rt.center.lng).toBounds(r * 2), { maxZoom: 17 });
      const shown = rt.shown.length;
      $('#rtStatus').textContent = shown ? t('routes_count', { n: shown, r }) : t('routes_none_found');
      logActivity('route', t('act_route'));
    } catch (e) { console.error(e); $('#rtStatus').textContent = t('routes_data_fail'); }
    finally { busy(btn, false); }
  };
  function fillCats() { const cats = rt.cats.length ? rt.cats : ['no_ramp', 'steps_only', 'lift_broken', 'narrow_entrance', 'no_accessible_toilet', 'blocked_path', 'no_dropped_kerb', 'bad_surface', 'other']; $('#rtCat').innerHTML = cats.map((c) => `<option value="${c}">${esc(catLabel(c))}</option>`).join(''); }
  $('#rtRepForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#rtRepStatus');
    if (!IA.user) { st.textContent = t('routes_login'); IA.openAuth(); return; }
    if (!rt.pick) { st.textContent = t('routes_need_pick'); return; }
    const desc = $('#rtDesc').value.trim(); if (desc.length < 5) { st.textContent = t('routes_need_desc'); $('#rtDesc').focus(); return; }
    try {
      await api('/barriers', { method: 'POST', body: { lat: rt.pick.lat, lng: rt.pick.lng, category: $('#rtCat').value, place_name: $('#rtPlace').value, description: desc } });
      $('#rtDesc').value = ''; $('#rtPlace').value = ''; st.textContent = t('routes_sent');
      await loadReports(); if (rt.map && rt.items) renderPlaces();
    } catch (err) { st.textContent = err.message; }
  });

  /* ================= activity + admin ================= */
  const ACT_ICON = { form: 'nav_forms', reader: 'nav_reader', checker: 'nav_checker', image: 'nav_image', simplify: 'nav_smart', steps: 'nav_smart', communicate: 'nav_bridge', route: 'nav_routes', passport: 'nav_passport' };
  async function renderActivity() {
    $('#actGuest').hidden = !!IA.user; $('#actUser').hidden = !IA.user; if (!IA.user) return;
    try { const r = await api('/activity'); $('#actList').innerHTML = r.activity.length ? r.activity.map((a) => `<li><span><strong>${esc(t(ACT_ICON[a.kind] || 'nav_tools'))}</strong> - ${esc(a.title)}</span><span class="meta">${esc(when(a.created_at))}</span></li>`).join('') : `<li>${esc(t('act_empty'))}</li>`; }
    catch (e) { $('#actList').innerHTML = `<li>${esc(e.message)}</li>`; }
  }
  $('#actClear').onclick = async () => { try { await api('/activity', { method: 'DELETE' }); toast(t('act_cleared')); renderActivity(); } catch (e) { toast(e.message); } };
  $('#actLogin').onclick = () => IA.openAuth();
  async function renderAdmin() {
    const ok = !!(IA.user && IA.user.isAdmin);
    $('#admDenied').hidden = ok; $('#admBody').hidden = !ok; if (!ok) return;
    try {
      const s = await api('/barriers/admin/stats');
      const lbl = { users: 'adm_users', saved: 'adm_saved', resources: 'adm_resources', feedback: 'adm_feedback', activity: 'adm_activity', reportsNew: 'adm_new', reportsAll: 'adm_all' };
      $('#admStats').innerHTML = Object.keys(lbl).map((k) => `<div><dt>${esc(t(lbl[k]))}</dt><dd>${s[k]}</dd></div>`).join('');
      const r = await api('/barriers/admin/list');
      $('#admReports').innerHTML = r.reports.length ? r.reports.map((x) => `<li><p><strong>${esc(catLabel(x.category))}</strong>${x.place_name ? ' - ' + esc(x.place_name) : ''} <span class="meta">(${x.lat.toFixed(4)}, ${x.lng.toFixed(4)}) ${esc(when(x.created_at))}</span></p><p>${esc(x.description)}</p>
        <div class="field"><label for="adm${x.id}">${esc(t('adm_status'))}</label><select id="adm${x.id}" data-rid="${x.id}">${['new', 'reviewed', 'dismissed'].map((v) => `<option value="${v}" ${x.status === v ? 'selected' : ''}>${esc(t('adm_s_' + v))}</option>`).join('')}</select></div></li>`).join('') : `<li>${esc(t('adm_none'))}</li>`;
    } catch (e) { $('#admReports').innerHTML = `<li>${esc(e.message)}</li>`; }
  }
  $('#admReports').addEventListener('change', async (e) => { const id = e.target.dataset.rid; if (!id) return; try { await api('/barriers/admin/' + id, { method: 'PATCH', body: { status: e.target.value } }); toast(t('adm_saved_ok')); } catch (err) { toast(err.message); } });

  /* ================= wiring ================= */
  const onView = (v) => {
    if (v === 'tools') renderTools();
    if (v === 'passport') syncPassport();
    if (v === 'smart') syncPassport();
    if (v === 'bridge') { renderBuiltIn(); loadMine(); }
    if (v === 'routes') { fillCats(); initMap(); }
    if (v === 'activity') renderActivity();
    if (v === 'admin') renderAdmin();
  };
  document.addEventListener('ia:view', (e) => onView(e.detail));
  document.addEventListener('ia:auth', () => {
    $('#navAdmin').hidden = !(IA.user && IA.user.isAdmin);
    if (IA.view === 'admin') renderAdmin();
    if (IA.view === 'activity') renderActivity();
    if (IA.view === 'bridge') loadMine();
    if (IA.view === 'passport' || IA.view === 'smart') syncPassport();
    if (IA.view === 'tools') renderTools();
  });
  document.addEventListener('ia:prefs', () => { if (IA.view === 'passport' || IA.view === 'smart') syncPassport(); });
  document.addEventListener('ia:voices', () => { if (IA.view === 'passport') fillPpVoices(); });
  document.addEventListener('ia:lang', () => { onView(IA.view); });
  onView(IA.view);
})();
