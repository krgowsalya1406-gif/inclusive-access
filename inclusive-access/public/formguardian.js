/* Form Guardian: add a PDF, photo or text file of a form, read it on this device, have every question explained in the
   chosen language, answer one question at a time (typing or speaking), and complete the PDF.
   Files are read in the browser and kept only in memory. Only the extracted text is sent to the AI service, and only after consent.
   Libraries (served from this site): pdf.js for preview and text, Tesseract.js (via IA.runOcr) for scanned pages, pdf-lib for filling. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA || !IA.runOcr) return;
  const { $, $$, esc, t, api, toast } = IA;
  const I18N = window.I18N;

  /* ---------- limits and small helpers ---------- */
  const MAX_BYTES = 25 * 1024 * 1024, MAX_TEXT_FILE = 200000, MAX_PAGES = 60, CHUNK = 6500, MAX_CHUNKS = 3;
  const busy = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const scripts = {};
  const load = (src) => (scripts[src] ||= new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; bad(new Error('load ' + src)); }; document.head.appendChild(s); }));
  const SPEECH = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', ml: 'ml-IN', te: 'te-IN' };
  const RANGES = { ta: /[\u0B80-\u0BFF]/, hi: /[\u0900-\u097F]/, ml: /[\u0D00-\u0D7F]/, te: /[\u0C00-\u0C7F]/ };
  const scriptOf = (text) => { for (const k of ['ta', 'hi', 'ml', 'te']) if (RANGES[k].test(text)) return k; return 'en'; };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
  const stripMarkers = (s) => String(s).replace(/^--- Page \d+ ---$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const cfgP = { p: null };
  const config = () => IA.config();
  const say = (el, msg, kind) => { el = typeof el === 'string' ? $(el) : el; el.textContent = msg; if (kind) el.dataset.kind = kind; else delete el.dataset.kind; };
  const status = (msg, kind) => say('#frmStatus', msg, kind);

  /* ---------- state: everything about the open form lives here and is dropped by "Clear everything" ---------- */
  const fg = {
    file: null, kind: '', bytes: null, name: '', size: 0, pw: '',
    pdf: null, filled: null, numPages: 0, page: 1, view: 'orig', rendering: null, imgUrl: '',
    pages: [], fields: [], fillBlock: '', rotated: false,
    questions: [], answers: [], skipped: new Set(), step: 0, steps: [], title: '', summary: '', fp: '',
    explLang: 'en', map: [], pos: [], placing: -1, last: null, ocrBusy: false
  };

  /* ================= 1. adding a file ================= */
  const KIND = (f) => {
    const n = f.name.toLowerCase(), m = f.type;
    if (m === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
    if (/^image\/(jpeg|png|webp|bmp)$/.test(m) || /\.(jpe?g|png|webp|bmp)$/.test(n)) return 'image';
    if (m === 'text/plain' || /\.txt$/.test(n)) return 'text';
    return '';
  };
  function destroyDocs() {
    for (const k of ['pdf', 'filled']) { if (fg[k]) { try { fg[k].destroy(); } catch { /* already gone */ } fg[k] = null; } }
    if (fg.imgUrl) { URL.revokeObjectURL(fg.imgUrl); fg.imgUrl = ''; }
  }
  function resetAnalysis() {
    fg.questions = []; fg.answers = []; fg.skipped = new Set(); fg.step = 0; fg.steps = []; fg.title = ''; fg.summary = ''; fg.fp = '';
    fg.map = []; fg.pos = []; fg.placing = -1; fg.last = null;
    $('#frmOut').hidden = true; $('#fgFill').hidden = true; $('#frmExplainMsg').textContent = ''; $('#fgSaveMsg').textContent = '';
  }
  function resetFile() {
    destroyDocs(); IA.stopSpeaking();
    Object.assign(fg, { file: null, kind: '', bytes: null, name: '', size: 0, pw: '', numPages: 0, page: 1, view: 'orig', pages: [], fields: [], fillBlock: '', rotated: false });
    $('#fgDrop').dataset.has = '0'; $('#fgChip').hidden = true; $('#fgPrevBox').hidden = true; $('#frmPrev').hidden = true; $('#frmPrev').removeAttribute('src');
    $('#fgCanvas').hidden = false; $('#fgReplace').hidden = $('#fgRemove').hidden = true; $('#frmRecover').hidden = true; $('#frmRecover').textContent = '';
    $('#frmFile').value = ''; $('#frmCam').value = ''; $('#frmProg').hidden = true; $('#fgViewToggle').hidden = true; $('#fgExtract').textContent = '';
    resetAnalysis();
  }
  const bytesOf = (f) => new Promise((ok, bad) => {
    const r = new FileReader(); const ui = { show: (p, l) => { $('#frmProg').hidden = false; $('#frmProgBar').value = p; $('#frmProgTxt').textContent = l; } };
    r.onprogress = (e) => { if (e.lengthComputable) ui.show(Math.round(e.loaded / e.total * 100), t('fg_loading', { n: Math.round(e.loaded / e.total * 100) })); };
    r.onload = () => { $('#frmProg').hidden = true; ok(r.result); };
    r.onerror = () => { $('#frmProg').hidden = true; bad(new Error('read')); };
    r.readAsArrayBuffer(f);
  });
  function showChip(meta) {
    $('#fgName').textContent = fg.name; $('#fgMeta').textContent = meta;
    $('#fgDrop').dataset.has = '1'; $('#fgChip').hidden = false; $('#fgReplace').hidden = $('#fgRemove').hidden = false;
  }
  async function takeFile(f) {
    if (!f) return;
    const kind = KIND(f);
    if (!kind) { status(t('fg_err_type'), 'err'); return; }
    if (!f.size) { status(t('fg_err_empty_file'), 'err'); return; }
    if (f.size > MAX_BYTES) { status(t('fg_err_big', { n: fmtSize(MAX_BYTES) }), 'err'); return; }
    if (kind === 'text' && f.size > MAX_TEXT_FILE) { status(t('forms_big'), 'err'); return; }
    resetFile(); fg.file = f; fg.kind = kind; fg.name = f.name || t('fg_camera_photo'); fg.size = f.size;
    status('');
    try {
      if (kind === 'text') {
        $('#frmText').value = (await f.text()).slice(0, 12000); showChip(`${t('fg_type_text')} · ${fmtSize(f.size)}`);
        $('#fgExtract').textContent = t('forms_text_loaded'); status(t('forms_text_loaded'), 'ok'); return;
      }
      if (kind === 'image') {
        fg.imgUrl = URL.createObjectURL(f); const img = $('#frmPrev'); img.src = fg.imgUrl; img.hidden = false; $('#fgCanvas').hidden = true;
        $('#fgPrevBox').hidden = false; $('#fgPgInfo').textContent = ''; $('#fgPrevPg').hidden = $('#fgNextPg').hidden = true;
        showChip(`${t('fg_type_image')} · ${fmtSize(f.size)}`); status(t('forms_ready'), 'ok'); return;
      }
      fg.bytes = await bytesOf(f);
      const head = new TextDecoder('latin1').decode(new Uint8Array(fg.bytes, 0, Math.min(1024, fg.bytes.byteLength)));
      if (!head.includes('%PDF-')) { fail(t('fg_err_corrupt')); return; }
      await openPdf();
    } catch (e) { console.error(e); fail(t('fg_err_read')); }
  }
  function fail(msg) { resetFile(); status(msg, 'err'); }

  /* ================= 2. PDF: open, preview, read text ================= */
  async function pdfjs() {
    await load('/vendor/pdfjs/build/pdf.min.js');
    const L = window.pdfjsLib; L.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/build/pdf.worker.min.js'; return L;
  }
  const docParams = (data, pw) => ({ data, password: pw || undefined, cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', isEvalSupported: false, enableXfa: false });
  async function openPdf() {
    let L; try { L = await pdfjs(); } catch { fail(t('fg_err_lib')); return; }
    try {
      status(t('fg_opening'));
      fg.pdf = await L.getDocument(docParams(fg.bytes.slice(0), fg.pw)).promise;
    } catch (e) {
      if (e && e.name === 'PasswordException') { askPassword(e.code === 2); return; }
      console.error(e); fail(e && e.name === 'InvalidPDFException' ? t('fg_err_corrupt') : t('fg_err_open')); return;
    }
    $('#frmRecover').hidden = true; $('#frmRecover').textContent = '';
    fg.numPages = fg.pdf.numPages; fg.page = 1; fg.view = 'orig';
    showChip(`PDF · ${t('fg_pages', { n: fg.numPages })} · ${fmtSize(fg.size)}`);
    $('#fgPrevBox').hidden = false; $('#frmPrev').hidden = true; $('#fgCanvas').hidden = false; $('#fgPrevPg').hidden = $('#fgNextPg').hidden = false;
    await renderPage();
    await detectFields();
    await readDigital();
  }
  function askPassword(wrong) {
    const box = $('#frmRecover'); box.hidden = false; box.textContent = '';
    const lab = document.createElement('label'); lab.setAttribute('for', 'fgPw'); lab.textContent = t('fg_pw_label');
    const inp = document.createElement('input'); inp.type = 'password'; inp.id = 'fgPw'; inp.autocomplete = 'off';
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn solid'; go.textContent = t('fg_pw_go');
    const go2 = async () => { fg.pw = inp.value; if (!fg.pw) { inp.focus(); return; } fg.pdf = null; await openPdf(); };
    go.onclick = go2; inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go2(); } });
    const wrap = document.createElement('div'); wrap.className = 'field'; wrap.append(lab, inp); box.append(wrap, go);
    status(t(wrong ? 'fg_err_pw_wrong' : 'fg_err_pw'), 'err'); showChip('PDF · ' + fmtSize(fg.size)); inp.focus();
  }
  async function renderPage() {
    const doc = fg.view === 'filled' && fg.filled ? fg.filled : fg.pdf; if (!doc) return;
    const n = Math.min(Math.max(1, fg.page), doc.numPages); fg.page = n;
    $('#fgPgInfo').textContent = t('fg_page_of', { i: n, n: doc.numPages });
    $('#fgPrevPg').disabled = n <= 1; $('#fgNextPg').disabled = n >= doc.numPages;
    $('#fgViewToggle').hidden = !fg.filled; $('#fgViewToggle').textContent = t(fg.view === 'filled' ? 'fg_view_orig' : 'fg_view_filled');
    try {
      if (fg.rendering) { try { fg.rendering.cancel(); } catch { /* ignore */ } }
      const page = await doc.getPage(n); const cv = $('#fgCanvas');
      const w = Math.max(240, $('#fgCanvasWrap').clientWidth || 480); const base = page.getViewport({ scale: 1 });
      const scale = w / base.width, dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: scale * dpr });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height); cv.style.width = Math.round(vp.width / dpr) + 'px'; cv.style.height = Math.round(vp.height / dpr) + 'px';
      const task = page.render({ canvasContext: cv.getContext('2d'), viewport: vp }); fg.rendering = task;
      cv.dataset.scale = String(scale);
      cv.dataset.page = String(n);
      await task.promise; fg.rendering = null;
      fg.vp = page.getViewport({ scale });
    } catch (e) { if (!e || e.name !== 'RenderingCancelledException') { console.error(e); status(t('fg_err_render'), 'err'); } }
  }
  $('#fgPrevPg').onclick = () => { fg.page--; renderPage(); };
  $('#fgNextPg').onclick = () => { fg.page++; renderPage(); };
  $('#fgViewToggle').onclick = () => { fg.view = fg.view === 'filled' ? 'orig' : 'filled'; renderPage(); };
  let rzT = 0; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (fg.pdf && !$('#view-forms').hidden) renderPage(); }, 200); });

  // text of one page, in reading order: lines top to bottom, words left to right, blank line between paragraphs
  async function pageText(n) {
    const page = await fg.pdf.getPage(n); const tc = await page.getTextContent(); const view = page.view;
    const rows = [];
    for (const it of tc.items) {
      if (typeof it.str !== 'string' || !it.str.length) continue;
      const h = it.height || Math.abs(it.transform[3]) || 10, x = it.transform[4], y = it.transform[5];
      let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, h * 0.45));
      if (!row) { row = { y, h, items: [] }; rows.push(row); }
      row.items.push({ s: it.str, x, w: it.width || 0 }); row.h = Math.max(row.h, h);
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = []; let out = '', prevY = null;
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let s = '', end = null;
      for (const it of r.items) {
        if (end !== null) { const gap = it.x - end; if (gap > r.h * 2.5) s += '   '; else if (gap > r.h * 0.2 && !/\s$/.test(s) && !/^\s/.test(it.s)) s += ' '; }
        s += it.s; end = it.x + it.w;
      }
      const text = fixIndic(s.replace(/[ \t]+$/g, '').replace(/^\s+/, '')); if (!text.trim()) continue;
      const first = r.items[0], last = r.items[r.items.length - 1];
      lines.push({ text, x: first.x, y: r.y, w: Math.max(1, last.x + last.w - first.x), h: r.h });
      if (prevY !== null && prevY - r.y > r.h * 1.8) out += '\n';
      out += text + '\n'; prevY = r.y;
    }
    return { text: out.trim(), lines, width: view[2] - view[0], height: view[3] - view[1], view };
  }
  // PDFs made with a text shaper store Tamil and Hindi vowel signs in drawing order (before the letter). Put them back in reading order.
  const fixIndic = (s) => s
    .replace(/([\u0BC6-\u0BC8])((?:[\u0B95-\u0BB9]\u0BCD)*[\u0B95-\u0BB9])/g, '$2$1').replace(/\u0BC6\u0BBE/g, '\u0BCA').replace(/\u0BC7\u0BBE/g, '\u0BCB').replace(/\u0BC6\u0BD7/g, '\u0BCC')
    .replace(/(\u093F)((?:[\u0915-\u0939]\u094D)*[\u0915-\u0939])/g, '$2$1');
  const hasText = (s) => s.replace(/\s/g, '').length >= 20;
  async function readDigital() {
    fg.pages = []; const n = Math.min(fg.numPages, MAX_PAGES);
    $('#frmProg').hidden = false;
    for (let i = 1; i <= n; i++) {
      $('#frmProgBar').value = Math.round((i - 1) / n * 100); $('#frmProgTxt').textContent = t('fg_reading_page', { i, n });
      try { const p = await pageText(i); fg.pages[i] = { ...p, digital: hasText(p.text), ocr: false }; }
      catch (e) { console.error(e); fg.pages[i] = { text: '', lines: [], digital: false, ocr: false, error: true }; }
    }
    $('#frmProg').hidden = true;
    assemble();
    const miss = pagesNeedingOcr();
    if (fg.numPages > MAX_PAGES) status(t('fg_err_many', { n: MAX_PAGES }), 'warn');
    else if (!miss.length) status(t('fg_pdf_ready_text'), 'ok');
    else if (miss.length === n) status(t('fg_pdf_scanned'), 'warn');
    else status(t('fg_pdf_some_scanned', { n: miss.length }), 'warn');
  }
  const pagesNeedingOcr = () => { const a = []; for (let i = 1; i < fg.pages.length; i++) if (fg.pages[i] && !fg.pages[i].digital && !fg.pages[i].ocr) a.push(i); return a; };
  function assemble() {
    const n = fg.pages.length - 1; const parts = [];
    let dig = 0, ocr = 0, none = 0;
    for (let i = 1; i <= n; i++) {
      const p = fg.pages[i]; if (!p) continue;
      if (p.digital) dig++; else if (p.ocr && p.text) ocr++; else none++;
      const body = p.text || ''; if (!body && !p.ocr) continue;
      parts.push(n > 1 ? `--- Page ${i} ---\n${body}` : body);
    }
    $('#frmText').value = parts.join('\n\n').trim();
    $('#fgExtract').textContent = [dig && t('fg_ex_digital', { n: dig }), ocr && t('fg_ex_ocr', { n: ocr }), none && t('fg_ex_none', { n: none })].filter(Boolean).join(' · ');
  }
  async function renderForOcr(n) {
    const page = await fg.pdf.getPage(n); const base = page.getViewport({ scale: 1 });
    const s = Math.min(3, 2000 / Math.max(base.width, base.height)); const vp = page.getViewport({ scale: s });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('canvas'))), 'image/png'));
  }

  /* "Read the form": scanned PDF pages and photos are read with OCR, on this device */
  $('#frmGo').onclick = async () => {
    if (!fg.file) { status(t('forms_need_file'), 'err'); $('#fgChoose').focus(); return; }
    if (fg.kind === 'text') { status(t('fg_text_already')); return; }
    if (fg.ocrBusy) return;
    const btn = $('#frmGo'); busy(btn, true); fg.ocrBusy = true; $('#frmRecover').hidden = true; $('#frmRecover').textContent = '';
    const langs = $('#frmLang').value;
    try {
      if (fg.kind === 'image') {
        const ui = { show(p, l) { $('#frmProg').hidden = false; $('#frmProgBar').value = p; $('#frmProgTxt').textContent = l; }, hide() { $('#frmProg').hidden = true; } };
        const r = await IA.runOcr(fg.file, langs, ui);
        $('#frmText').value = r.text; $('#fgExtract').textContent = r.text ? t('fg_ex_ocr', { n: 1 }) : '';
        status(!r.text ? t('ocr_none') : r.confidence < 60 ? t('ocr_low') : t('forms_read_done'), !r.text || r.confidence < 60 ? 'warn' : 'ok');
        if (r.text) $('#frmText').focus();
        return;
      }
      const todo = pagesNeedingOcr();
      if (!todo.length) { status(fg.pages.some((p) => p && (p.digital || p.ocr)) ? t('fg_pdf_ready_text') : t('fg_err_empty_doc'), fg.pages.some((p) => p && p.digital) ? 'ok' : 'err'); return; }
      let failed = 0, weak = 0;
      for (let k = 0; k < todo.length; k++) {
        const pg = todo[k];
        const ui = { show(p, l) { $('#frmProg').hidden = false; $('#frmProgBar').value = Math.round((k + p / 100) / todo.length * 100); $('#frmProgTxt').textContent = t('fg_ocr_page', { i: k + 1, n: todo.length }) + ' · ' + l; }, hide() { } };
        try {
          const blob = await renderForOcr(pg); const r = await IA.runOcr(blob, langs, ui);
          fg.pages[pg] = { ...fg.pages[pg], text: r.text, ocr: true, digital: false, conf: r.confidence }; if (r.confidence < 60) weak++;
        } catch (e) { console.error(e); failed++; }
      }
      $('#frmProg').hidden = true; assemble();
      const got = todo.length - failed;
      if (failed) { status(t(failed === todo.length ? 'fg_err_ocr' : 'fg_err_ocr_some', { n: failed }), 'err'); addRetry(); }
      else if (!stripMarkers($('#frmText').value)) status(t('ocr_none'), 'err');
      else status(weak ? t('ocr_low') : t('fg_ocr_done', { n: got }), weak ? 'warn' : 'ok');
    } catch (e) {
      console.error(e); status(/load|network|fetch/i.test(e.message || '') ? t('ocr_err_load') : t('fg_err_ocr'), 'err'); addRetry();
    } finally { $('#frmProg').hidden = true; busy(btn, false); fg.ocrBusy = false; }
  };
  function addRetry() {
    const box = $('#frmRecover'); box.hidden = false; box.textContent = '';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.textContent = t('fg_retry'); b.onclick = () => $('#frmGo').click(); box.append(b);
  }

  /* picking, dropping, removing */
  $('#fgChoose').onclick = () => $('#frmFile').click();
  $('#fgReplace').onclick = () => $('#frmFile').click();
  $('#fgTake').onclick = () => $('#frmCam').click();
  const picked = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) takeFile(f); };
  $('#frmFile').addEventListener('change', picked); $('#frmCam').addEventListener('change', picked);
  $('#fgRemove').onclick = () => { resetFile(); $('#frmText').value = ''; status(t('fg_removed')); $('#fgChoose').focus(); };
  const drop = $('#fgDrop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); $('#fgDropH').textContent = t('rd2_drop_over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'dragleave' && drop.contains(e.relatedTarget)) return; drop.classList.remove('is-over'); $('#fgDropH').textContent = t('fg_drop_h'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) takeFile(f); });
  $('#frmListenText').onclick = () => { const v = stripMarkers($('#frmText').value); v ? IA.speak(v, t('forms_title_short'), scriptOf(v)) : toast(t('nothing_copy')); };
  $('#fgClearAll').onclick = async () => {
    if (!(await IA.confirmDlg(t('fg_clear_q')))) return;
    clearEverything(); status(t('fg_cleared'), 'ok');
  };
  function clearEverything() {
    resetFile(); $('#frmText').value = ''; $('#fgConsent').checked = false; $('#frmStatus').textContent = '';
    try { localStorage.removeItem('ia_fg_saved'); } catch { /* storage may be blocked */ }
  }
  window.addEventListener('pagehide', () => { destroyDocs(); fg.bytes = null; });

  /* ================= 3. explaining the form ================= */
  const mode = () => ($('input[name="fgMode"]:checked') || {}).value || 'simple';
  const langOf = () => $('#fgLang').value;
  async function syncConsent() { const c = await config(); $('.fg-consent').hidden = !c.aiEnabled; }
  const merge = (a, b) => {
    a.title ||= b.title; a.summary ||= b.summary; a.ai = a.ai && b.ai;
    const seen = new Set(a.questions.map((q) => norm(q.question)));
    for (const q of b.questions) if (!seen.has(norm(q.question))) { seen.add(norm(q.question)); a.questions.push(q); }
    a.steps = [...a.steps, ...b.steps].slice(0, 40); a.warnings = [...new Set([...a.warnings, ...b.warnings])].slice(0, 12);
  };
  function chunksOf(text) {
    const out = []; let cur = '';
    for (const para of text.split(/\n{2,}/)) {
      if ((cur + '\n\n' + para).length > CHUNK && cur) { out.push(cur); cur = ''; }
      let p = para; while (p.length > CHUNK) { out.push(p.slice(0, CHUNK)); p = p.slice(CHUNK); }
      cur = cur ? cur + '\n\n' + p : p;
    }
    if (cur) out.push(cur); return out;
  }
  $('#frmExplain').onclick = async () => {
    const msg = $('#frmExplainMsg'); msg.dataset.kind = '';
    const text = stripMarkers($('#frmText').value);
    if (text.length < 10) { say(msg, t('fg_err_empty_doc'), 'err'); $('#frmText').focus(); return; }
    const cfg = await config();
    if (cfg.aiEnabled && !$('#fgConsent').checked) { say(msg, t('fg_need_consent'), 'err'); $('#fgConsent').focus(); return; }
    if (!navigator.onLine) { say(msg, t('fg_err_offline'), 'err'); return; }
    const btn = $('#frmExplain'); busy(btn, true); msg.innerHTML = `<span class="spin" aria-hidden="true"></span>${esc(t('forms_working'))}`;
    const lang = langOf(); const parts = chunksOf(text).slice(0, MAX_CHUNKS);
    const acc = { title: '', summary: '', questions: [], steps: [], warnings: [], ai: true };
    try {
      for (let i = 0; i < parts.length; i++) {
        try {
          const r = await api('/ai/chat', { method: 'POST', body: { mode: 'form', message: parts[i], lang, part: i + 1 } });
          merge(acc, { title: r.title || '', summary: r.summary || '', questions: r.questions || [], steps: r.steps || [], warnings: r.warnings || [], ai: !!r.ai });
        } catch (e) { if (i === 0) throw e; acc.warnings.push(t('fg_err_partial')); break; }
      }
      if (text.length > CHUNK * MAX_CHUNKS) acc.warnings.push(t('fg_err_long', { n: CHUNK * MAX_CHUNKS }));
      const old = new Map(fg.questions.map((q, i) => [norm(q.question), { a: fg.answers[i], s: fg.skipped.has(i) }]));
      fg.explLang = lang; fg.questions = acc.questions.map((q) => ({ detailed: '', info: '', section: '', options: [], type: 'text', ...q }));
      if (!fg.questions.length && fg.fields.length) { fg.questions = fieldQuestions(); acc.warnings.push(t('fg_from_fields')); }
      fg.answers = fg.questions.map((q) => (old.get(norm(q.question)) || {}).a || ''); fg.skipped = new Set(); fg.questions.forEach((q, i) => { if ((old.get(norm(q.question)) || {}).s) fg.skipped.add(i); });
      fg.step = 0; fg.steps = acc.steps; fg.title = acc.title; fg.summary = acc.summary; fg.fp = hash(norm(text).slice(0, 4000));
      fg.map = []; fg.pos = [];
      $('#fgTitle').textContent = fg.title; $('#fgTitle').hidden = !fg.title; $('#frmSummary').textContent = fg.summary; $('#frmSummary').hidden = !fg.summary;
      const note = $('#frmAiNote'); note.hidden = acc.ai; note.textContent = acc.ai ? '' : t('forms_no_ai');
      const ws = acc.warnings.filter((w) => acc.ai || !/AI service is not switched on/.test(w));
      const warn = $('#frmWarn'); warn.hidden = !ws.length; warn.innerHTML = ws.length ? `<strong>${esc(t('forms_check_these'))}</strong><ul>${ws.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '';
      $('#frmStepsBox').hidden = !(acc.ai && fg.steps.length); $('#frmSteps').innerHTML = acc.ai ? fg.steps.map((s) => `<li>${esc(s)}</li>`).join('') : '';
      $('#frmOut').hidden = false; renderWiz(); buildFill(); restoreOffer();
      say(msg, fg.questions.length ? t('forms_found', { n: fg.questions.length }) : t('forms_none_found'), fg.questions.length ? 'ok' : 'warn');
      $('#frmOut').focus();
      if (IA.logActivity) IA.logActivity('form', t('act_form'));
      if (IA.prefs.readingMode === 'focus' && fg.questions.length && IA.focusRead) IA.focusRead(fg.questions.map((q) => [q.question, q.simple].filter(Boolean).join('. ')), t('forms_title_short'));
    } catch (e) {
      console.error(e);
      say(msg, e instanceof TypeError || /fetch|network/i.test(e.message || '') ? t('fg_err_network') : (e.message || t('fg_err_ai')), 'err');
    } finally { busy(btn, false); }
  };
  $('#fgLang').addEventListener('change', () => { if (fg.questions.length && langOf() !== fg.explLang) say('#frmExplainMsg', t('fg_lang_changed'), 'warn'); });
  $$('input[name="fgMode"]').forEach((r) => r.addEventListener('change', () => { if (fg.questions.length) renderWiz(true); }));

  /* ================= 4. one question at a time ================= */
  const reqBadge = (q) => (q.required ? `<span class="badge">${esc(t('required'))}</span>` : '');
  const explText = (q) => [q.simple, mode() === 'detailed' && q.detailed].filter(Boolean).join(' ');
  const answered = () => fg.answers.filter((a) => String(a || '').trim()).length;
  const missing = () => fg.questions.map((q, i) => ({ q, i })).filter((x) => x.q.required && x.q.type !== 'signature' && !String(fg.answers[x.i] || '').trim());
  const inputHtml = (q, i) => {
    const v = esc(fg.answers[i] || ''); const lbl = `<label for="wizAns">${esc(t('forms_answer'))}</label>`;
    if (q.type === 'signature') return `<p class="notice">${esc(t('fg_sign_note'))}</p>`;
    let control;
    if (q.options && q.options.length > 1) control = `<select id="wizAns"><option value="">${esc(t('fg_choose_one'))}</option>${q.options.map((o) => `<option${o === fg.answers[i] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (q.type === 'yesno') control = `<select id="wizAns"><option value="">${esc(t('fg_choose_one'))}</option>${['Yes', 'No'].map((o) => `<option value="${o}"${o === fg.answers[i] ? ' selected' : ''}>${esc(t('fg_' + o.toLowerCase()))}</option>`).join('')}</select>`;
    else if (q.type === 'address') control = `<textarea id="wizAns" rows="3" autocomplete="off">${v}</textarea>`;
    else {
      const hint = { date: 'DD/MM/YYYY', phone: '', email: 'name@example.com' }[q.type];
      const mode2 = { number: 'numeric', income: 'decimal', phone: 'tel', email: 'email' }[q.type] || 'text';
      control = `<input id="wizAns" value="${v}" autocomplete="off" inputmode="${mode2}"${hint ? ` placeholder="${esc(hint)}"` : ''} />`;
    }
    const mic = voiceOk() && !control.startsWith('<select') ? `<button type="button" class="btn ghost" id="wizMic" aria-pressed="false">${esc(t('fg_voice'))}</button>` : '';
    return `<div class="field">${lbl}${control}</div><div class="btn-row">${mic}${voiceOk() ? '' : `<span class="hint">${esc(t('fg_voice_none'))}</span>`}</div>`;
  };
  function cardHtml(q, i) {
    const l = fg.explLang, ex = explText(q);
    return `${q.section ? `<p class="fg-sec">${esc(q.section)}</p>` : ''}
      <h3 class="fg-q" id="wizQ" tabindex="-1" lang="${scriptOf(q.question) === 'en' ? '' : scriptOf(q.question)}"><span class="sr">${esc(t('fg_original'))}: </span>${esc(q.question)}${reqBadge(q)}</h3>
      ${ex ? `<p class="q-simple" lang="${l}"><strong>${esc(t(mode() === 'detailed' ? 'fg_expl_detailed' : 'fg_expl_simple'))}:</strong> ${esc(ex)}</p>` : `<p class="hint">${esc(t('fg_no_expl'))}</p>`}
      ${q.info ? `<p class="fg-info" lang="${l}"><strong>${esc(t('fg_need'))}:</strong> ${esc(q.info)}</p>` : ''}
      ${q.example ? `<p class="q-ex" lang="${l}">${esc(t('example'))}: ${esc(q.example)}</p>` : ''}
      <div class="btn-row"><button type="button" class="btn ghost" id="wizListenQ">${esc(t('fg_listen_q'))}</button><button type="button" class="btn ghost" id="wizListenE"${ex ? '' : ' disabled'}>${esc(t('fg_listen_e'))}</button></div>
      ${inputHtml(q, i)}<p id="wizNote" class="hint" role="status" aria-live="polite"></p>`;
  }
  function reviewHtml() {
    const miss = missing();
    const rows = fg.questions.map((q, i) => {
      const a = String(fg.answers[i] || '').trim();
      const st = q.type === 'signature' ? t('fg_sign_short') : a ? esc(a) : fg.skipped.has(i) ? `<em>${esc(t('fg_skipped'))}</em>` : q.required ? `<strong class="fg-miss">${esc(t('fg_missing_answer'))}</strong>` : `<em>${esc(t('fg_no_answer'))}</em>`;
      return `<li><span class="fg-rq">${esc(q.question)}${reqBadge(q)}</span><span class="fg-ra">${st}</span><button type="button" class="btn ghost" data-edit="${i}" aria-label="${esc(t('fg_edit') + ': ' + q.question)}">${esc(t('fg_edit'))}</button></li>`;
    }).join('');
    return `<h3 id="wizQ" tabindex="-1">${esc(t('fg_review'))}</h3>
      ${miss.length ? `<div class="notice warn" role="alert"><strong>${esc(t('forms_missing', { n: miss.length }))}</strong><ul>${miss.map((m) => `<li><button type="button" class="linkish" data-edit="${m.i}">${esc(m.q.question)}</button></li>`).join('')}</ul></div>` : `<p class="notice">${esc(t('fg_review_ok'))}</p>`}
      <ol class="fg-review">${rows}</ol>
      <div class="btn-row"><button type="button" class="btn ghost" id="fgCopyAns">${esc(t('copy'))}</button><button type="button" class="btn ghost" id="fgTxtAns">${esc(t('fg_dl_txt'))}</button>${fg.kind === 'pdf' ? `<button type="button" class="btn solid" id="fgToFill">${esc(t('fg_to_fill'))}</button>` : ''}</div>`;
  }
  function renderWiz(keepFocus) {
    const n = fg.questions.length; $('#frmWiz').hidden = !n; if (!n) return;
    const i = Math.min(fg.step, n); const rev = i >= n;
    $('#wizBar').max = n; $('#wizBar').value = rev ? n : i + 1;
    $('#wizTxt').textContent = rev ? t('fg_review') : t('fg_progress', { i: i + 1, n, a: answered() });
    $('#wizBack').disabled = i === 0; $('#wizNext').hidden = rev; $('#wizSkip').hidden = rev || fg.questions[i].required;
    $('#wizNext').textContent = i >= n - 1 ? t('fg_review_btn') : t('next');
    const card = $('#wizCard'); card.innerHTML = rev ? reviewHtml() : cardHtml(fg.questions[i], i);
    if (!rev) {
      const inp = $('#wizAns'); const q = fg.questions[i];
      if (inp) {
        inp.addEventListener('input', () => { fg.answers[i] = inp.value; fg.skipped.delete(i); $('#wizTxt').textContent = t('fg_progress', { i: i + 1, n, a: answered() }); });
        inp.addEventListener('change', () => { fg.answers[i] = inp.value; });
        if (inp.tagName === 'INPUT') inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#wizNext').click(); } });
      }
      $('#wizListenQ').onclick = () => speak(q.question, scriptOf(q.question));
      $('#wizListenE').onclick = () => speak([explText(q), q.info && `${t('fg_need')}: ${q.info}`, q.example && `${t('example')}: ${q.example}`].filter(Boolean).join('. '), fg.explLang);
      const mic = $('#wizMic'); if (mic) mic.onclick = () => toggleVoice(mic, inp);
    }
    if (!keepFocus) { const h = $('#wizQ'); if (h) h.focus({ preventScroll: false }); }
  }
  const go = (s) => { stopVoice(); fg.step = Math.max(0, Math.min(fg.questions.length, s)); renderWiz(); };
  $('#wizNext').onclick = () => go(fg.step + 1);
  $('#wizBack').onclick = () => go(fg.step - 1);
  $('#wizSkip').onclick = () => { fg.skipped.add(fg.step); fg.answers[fg.step] = ''; go(fg.step + 1); };
  $('#wizCard').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'); if (ed) { go(+ed.dataset.edit); return; }
    if (e.target.id === 'fgToFill') { buildFill(); $('#fgFill').hidden = false; $('#fgFill').scrollIntoView({ block: 'start' }); $('#fgFill').focus(); return; }
    if (e.target.id === 'fgCopyAns') { try { await navigator.clipboard.writeText(answersText()); toast(t('ast_copied')); } catch { toast(t('copy_failed')); } return; }
    if (e.target.id === 'fgTxtAns') download(`${baseName()}-answers.txt`, new Blob([answersText()], { type: 'text/plain;charset=utf-8' }));
  });
  const answersText = () => fg.questions.map((q, i) => `${i + 1}. ${q.question}\n   ${q.type === 'signature' ? t('fg_sign_short') : String(fg.answers[i] || '').trim() || '-'}`).join('\n');
  const baseName = () => (fg.name || 'form').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) || 'form';
  const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  $('#frmReadAll').onclick = () => {
    const v = [fg.summary, ...fg.questions.map((q, i) => `${i + 1}. ${q.question}. ${q.simple || ''}`), ...fg.steps].filter(Boolean).join(' ');
    v ? speak(v, fg.explLang) : toast(t('nothing_copy'));
  };

  /* ---------- saving progress (only on this device, only when asked) ---------- */
  const readSaved = () => { try { return JSON.parse(localStorage.getItem('ia_fg_saved') || '{}'); } catch { return {}; } };
  $('#fgSave').onclick = () => {
    if (!fg.fp) return;
    try {
      const all = readSaved(); all[fg.fp] = { at: Date.now(), step: fg.step, qs: fg.questions.map((q) => norm(q.question)), answers: fg.answers, skipped: [...fg.skipped] };
      const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 5); localStorage.setItem('ia_fg_saved', JSON.stringify(Object.fromEntries(keep)));
      say('#fgSaveMsg', t('fg_saved', { time: new Date().toLocaleTimeString() }), 'ok');
    } catch { say('#fgSaveMsg', t('fg_save_fail'), 'err'); }
  };
  function restoreOffer() {
    const s = readSaved()[fg.fp]; const box = $('#fgSaveMsg'); box.textContent = '';
    if (!s) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.textContent = t('fg_restore', { date: new Date(s.at).toLocaleString() });
    b.onclick = () => {
      const idx = new Map(s.qs.map((q, i) => [q, i]));
      fg.answers = fg.questions.map((q) => (idx.has(norm(q.question)) ? s.answers[idx.get(norm(q.question))] || '' : ''));
      fg.skipped = new Set(fg.questions.map((q, i) => i).filter((i) => idx.has(norm(fg.questions[i].question)) && s.skipped.includes(idx.get(norm(fg.questions[i].question)))));
      fg.step = Math.min(s.step, fg.questions.length); renderWiz(); buildFill(); say('#fgSaveMsg', t('fg_restored'), 'ok');
    };
    box.append(b);
  }

  /* ================= 5. audio and voice ================= */
  function speak(text, lang) { fg.last = { text, lang }; IA.speak(text, t('forms_title_short'), SPEECH[lang] || lang); }
  $('#fgRepeat').onclick = () => { if (fg.last) speak(fg.last.text, fg.last.lang); else toast(t('fg_nothing_yet')); };
  $('#frmStop').onclick = () => IA.stopSpeaking();
  $('#fgPause').onclick = () => { if (IA.tts.state === 'paused') IA.resumeSpeaking(); else if (IA.tts.state === 'speaking') IA.pauseSpeaking(); else toast(t('fg_nothing_playing')); };
  const syncPause = () => { const p = IA.tts.state === 'paused'; const b = $('#fgPause'); b.querySelector('span').textContent = t(p ? 'resume' : 'pause'); b.setAttribute('aria-pressed', String(p)); };
  document.addEventListener('ia:tts', syncPause); document.addEventListener('ia:lang', syncPause);
  const nearestRate = () => { const r = Number(IA.prefs.ttsRate) || 1; return [...$('#fgRate').options].reduce((a, o) => (Math.abs(+o.value - r) < Math.abs(+a.value - r) ? o : a)).value; };
  $('#fgRate').value = nearestRate();
  $('#fgRate').addEventListener('change', (e) => { IA.prefs.ttsRate = Number(e.target.value); IA.savePrefs(); });
  document.addEventListener('ia:prefs', () => { $('#fgRate').value = nearestRate(); });

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceOk = () => !!SR;
  let rec = null;
  function stopVoice() { if (rec) { try { rec.stop(); } catch { /* not started */ } rec = null; } const m = $('#wizMic'); if (m) { m.setAttribute('aria-pressed', 'false'); m.textContent = t('fg_voice'); } }
  function toggleVoice(btn, inp) {
    if (rec) { stopVoice(); return; }
    if (!SR) return;
    IA.stopSpeaking();
    const r = rec = new SR(); r.lang = SPEECH[fg.explLang] || 'en-IN'; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
    btn.setAttribute('aria-pressed', 'true'); btn.textContent = t('fg_voice_stop'); say('#wizNote', t('fg_listening'));
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim();
      if (said) { inp.value = (inp.value ? inp.value + ' ' : '') + said; inp.dispatchEvent(new Event('input', { bubbles: true })); say('#wizNote', t('fg_voice_got', { text: said })); }
    };
    r.onerror = (e) => { say('#wizNote', t(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'fg_voice_denied' : e.error === 'no-speech' ? 'fg_voice_nospeech' : 'fg_voice_err'), 'err'); };
    r.onend = () => { if (rec === r) { rec = null; btn.setAttribute('aria-pressed', 'false'); btn.textContent = t('fg_voice'); } };
    try { r.start(); } catch { stopVoice(); say('#wizNote', t('fg_voice_err'), 'err'); }
  }

  /* ================= 6. completing the PDF ================= */
  // fillable fields (AcroForm), read with pdf-lib and labelled from pdf.js annotations
  async function detectFields() {
    fg.fields = []; fg.fillBlock = ''; fg.rotated = false;
    try {
      await load('/vendor/pdflib/pdf-lib.min.js');
      const { PDFDocument, PDFName, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList, PDFButton, PDFSignature } = window.PDFLib; let doc;
      try { doc = await PDFDocument.load(fg.bytes.slice(0), { updateMetadata: false }); }
      catch (e) { fg.fillBlock = /encrypt/i.test(e.message || '') || fg.pw ? 'encrypted' : 'unreadable'; return; }
      if (fg.pw) { fg.fillBlock = 'encrypted'; return; }
      fg.rotated = doc.getPages().some((p) => p.getRotation().angle % 360 !== 0);
      const form = doc.getForm();
      if (form.acroForm.dict.has(PDFName.of('XFA'))) { fg.fillBlock = 'xfa'; return; }
      const kindOf = (f) => (f instanceof PDFTextField ? 'text' : f instanceof PDFCheckBox ? 'check' : f instanceof PDFDropdown ? 'dropdown' : f instanceof PDFRadioGroup ? 'radio' : f instanceof PDFOptionList ? 'list' : f instanceof PDFButton ? 'button' : f instanceof PDFSignature ? 'signature' : 'other');
      fg.fields = form.getFields().map((f) => {
        const kind = kindOf(f);
        return { name: f.getName(), kind, label: '', page: 0, options: ['dropdown', 'radio', 'list'].includes(kind) ? f.getOptions() : [], maxLen: kind === 'text' ? (f.getMaxLength() || 0) : 0, readOnly: f.isReadOnly() };
      }).filter((f) => !['button', 'signature', 'other'].includes(f.kind) && !f.readOnly);
      const byName = new Map(fg.fields.map((f) => [f.name, f]));
      for (let p = 1; p <= Math.min(fg.numPages, MAX_PAGES); p++) {
        const an = await (await fg.pdf.getPage(p)).getAnnotations();
        for (const a of an) { const f = a.fieldName && byName.get(a.fieldName); if (f && !f.page) { f.page = p; f.label = a.alternativeText || ''; } }
      }
    } catch (e) { console.error(e); fg.fields = []; fg.fillBlock ||= 'unreadable'; }
  }
  const human = (name) => String(name).replace(/[._\[\]]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
  const fieldLabel = (f) => f.label || human(f.name);
  function fieldQuestions() {
    return fg.fields.map((f) => ({ question: fieldLabel(f), section: '', simple: '', detailed: '', info: '', required: false, options: f.kind === 'check' ? [] : f.options, example: '', type: f.kind === 'check' ? 'yesno' : guessType(fieldLabel(f)), field: f.name }));
  }
  const guessType = (label) => {
    const l = label.toLowerCase();
    if (/e-?mail/.test(l)) return 'email'; if (/phone|mobile/.test(l)) return 'phone'; if (/date|birth|dob/.test(l)) return 'date';
    if (/address|city|state|district|pin/.test(l)) return 'address'; if (/name/.test(l)) return 'name'; if (/income|salary/.test(l)) return 'income'; return 'text';
  };
  const SYN = { dob: 'date of birth', mob: 'mobile', tel: 'phone', addr: 'address', fname: 'first name', lname: 'last name', dt: 'date', no: 'number', num: 'number' };
  const tokens = (s) => new Set(norm(human(s)).split(' ').flatMap((w) => (SYN[w] ? SYN[w].split(' ') : [w])).filter((w) => w.length > 1 && !['the', 'of', 'in', 'your', 'please', 'and', 'for'].includes(w)));
  function score(q, f) {
    if (q.field && q.field === f.name) return 2;
    const a = tokens(q.question), b = tokens(fieldLabel(f) + ' ' + f.name); if (!a.size || !b.size) return 0;
    let hit = 0; for (const w of a) if (b.has(w)) hit++;
    return hit / Math.min(a.size, b.size) * (hit / Math.max(a.size, b.size) * 0.5 + 0.5);
  }
  function autoMap() {
    const used = new Set(fg.map.filter((m) => m && m.startsWith('f:')).map((m) => m.slice(2)));
    const pairs = [];
    fg.questions.forEach((q, i) => { if (fg.map[i] !== undefined || q.type === 'signature') return; fg.fields.forEach((f) => { const s = score(q, f); if (s >= 0.4) pairs.push({ i, f, s }); }); });
    pairs.sort((a, b) => b.s - a.s);
    for (const p of pairs) { if (fg.map[p.i] !== undefined || used.has(p.f.name)) continue; fg.map[p.i] = 'f:' + p.f.name; used.add(p.f.name); }
    fg.questions.forEach((q, i) => { if (fg.map[i] === undefined) fg.map[i] = q.type === 'signature' ? '' : fg.fields.length ? '' : 'o'; });
  }
  // where a label is on the page, so an answer can be written next to it
  function autoPlace() {
    let cursor = { page: 1, y: Infinity };
    fg.questions.forEach((q, i) => {
      if (fg.map[i] !== 'o' || fg.pos[i]) return;
      const key = norm(q.question).slice(0, 40); if (key.length < 3) return;
      for (let p = cursor.page; p < fg.pages.length; p++) {
        const pg = fg.pages[p]; if (!pg || !pg.lines.length) continue;
        const line = pg.lines.find((l) => (p > cursor.page || l.y < cursor.y - 0.5) && (() => { const ln = norm(l.text); return ln.includes(key) || (ln.length >= 8 && key.includes(ln)); })());
        if (!line) continue;
        const blank = /(_{3,}|\.{4,})/.exec(line.text);
        let x, y = line.y;
        if (blank) x = line.x + line.w * (blank.index / line.text.length) + 3;
        else { x = line.x + line.w + 8; if (pg.width - x < 120) { x = line.x; y = line.y - line.h * 1.5; } }
        fg.pos[i] = { page: p, x, y: y + 1.5, size: Math.min(11, Math.max(7, line.h * 0.9)), auto: true }; cursor = { page: p, y: line.y }; return;
      }
    });
  }
  function buildFill() {
    const box = $('#fgFill');
    if (fg.kind !== 'pdf' || !fg.questions.length) { box.hidden = true; return; }
    box.hidden = false; autoMap(); autoPlace();
    const info = $('#fgFillInfo');
    const block = { encrypted: 'fg_block_pw', xfa: 'fg_block_xfa', unreadable: 'fg_block_unreadable' }[fg.fillBlock];
    info.classList.toggle('warn', !!block);
    info.textContent = block ? t(block) : fg.fields.length ? t('fg_fillable', { n: fg.fields.length }) : t('fg_overlay_mode');
    $('#fgPreviewFill').disabled = $('#fgDownload').disabled = !!block;
    const sel = (i) => {
      const opts = [`<option value="">${esc(t('fg_dont_add'))}</option>`, `<option value="o"${fg.map[i] === 'o' ? ' selected' : ''}>${esc(t('fg_write_page'))}</option>`];
      if (fg.fields.length) opts.push(`<optgroup label="${esc(t('fg_pdf_fields'))}">${fg.fields.map((f) => `<option value="f:${esc(f.name)}"${fg.map[i] === 'f:' + f.name ? ' selected' : ''}>${esc(fieldLabel(f))}${f.page ? ' (' + esc(t('fg_page_n', { n: f.page })) + ')' : ''}</option>`).join('')}</optgroup>`);
      return `<select data-map="${i}" aria-label="${esc(t('fg_put_in') + ': ' + fg.questions[i].question)}">${opts.join('')}</select>`;
    };
    $('#fgMap').innerHTML = `<ol class="fg-maplist">${fg.questions.map((q, i) => q.type === 'signature' ? `<li><span class="fg-mq">${esc(q.question)}</span><span class="hint">${esc(t('fg_sign_short'))}</span></li>` : `<li>
      <span class="fg-mq">${esc(q.question)}</span>
      <input data-ans="${i}" value="${esc(fg.answers[i] || '')}" aria-label="${esc(t('forms_answer') + ': ' + q.question)}" autocomplete="off" />
      <span class="fg-mp">${sel(i)}</span>
      <span class="fg-mpl">${fg.map[i] === 'o' ? `<button type="button" class="btn ghost" data-place="${i}">${esc(t('fg_place'))}</button><span class="hint" data-pst="${i}">${esc(posText(i))}</span>` : ''}</span></li>`).join('')}</ol>
      ${fg.fields.length ? `<div class="btn-row"><button type="button" class="btn ghost" id="fgAddFields">${esc(t('fg_add_fields'))}</button></div>` : ''}`;
  }
  const posText = (i) => (fg.pos[i] ? t('fg_placed', { p: fg.pos[i].page }) : t('fg_not_placed'));
  $('#fgMap').addEventListener('input', (e) => {
    const i = e.target.dataset.ans; if (i === undefined) return;
    fg.answers[+i] = e.target.value; if (e.target.value) fg.skipped.delete(+i);
  });
  $('#fgMap').addEventListener('change', (e) => {
    if (e.target.dataset.map !== undefined) { const i = +e.target.dataset.map; fg.map[i] = e.target.value; if (e.target.value === 'o' && !fg.pos[i]) autoPlace(); buildFill(); }
  });
  $('#fgMap').addEventListener('click', (e) => {
    const pl = e.target.closest('[data-place]');
    if (pl) {
      fg.placing = +pl.dataset.place; fg.view = 'orig'; renderPage(); say('#fgFillMsg', t('fg_place_help'), 'ok');
      $('#fgPrevBox').scrollIntoView({ block: 'start' }); $('#fgCanvas').classList.add('is-placing'); $('#fgCanvas').focus(); return;
    }
    if (e.target.id === 'fgAddFields') {
      const have = new Set(fg.map.filter((m) => m && m.startsWith('f:')).map((m) => m.slice(2)));
      const add = fieldQuestions().filter((q) => !have.has(q.field));
      add.forEach((q) => { fg.questions.push(q); fg.answers.push(''); fg.map[fg.questions.length - 1] = 'f:' + q.field; });
      buildFill(); renderWiz(true); say('#fgFillMsg', t('fg_added_fields', { n: add.length }), add.length ? 'ok' : '');
    }
  });
  // click on the page to say where an answer goes (PDF.js turns the click into PDF coordinates)
  $('#fgCanvas').addEventListener('click', (e) => {
    if (fg.placing < 0 || !fg.vp) return;
    const r = e.currentTarget.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    const [px, py] = fg.vp.convertToPdfPoint(x * (fg.vp.width / r.width), y * (fg.vp.height / r.height));
    fg.pos[fg.placing] = { page: fg.page, x: px, y: py, size: 11 };
    const i = fg.placing; fg.placing = -1; $('#fgCanvas').classList.remove('is-placing');
    const s = $(`[data-pst="${i}"]`); if (s) s.textContent = posText(i);
    say('#fgFillMsg', t('fg_place_done', { p: fg.page }), 'ok'); previewFilled();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fg.placing >= 0) { fg.placing = -1; $('#fgCanvas').classList.remove('is-placing'); say('#fgFillMsg', t('fg_place_cancel')); } });

  const WINANSI_OK = (ch) => { const c = ch.codePointAt(0); return c < 256 || /[\u2018\u2019\u201C\u201D\u2013\u2014\u2022\u20AC\u2026]/.test(ch); };
  const FONTS = { ta: 'tamil', hi: 'devanagari', ml: 'malayalam', te: 'telugu' };
  const runsOf = (text) => { // [{s, sc}] split where the writing system changes
    const out = []; for (const ch of text) { const sc = /\s/.test(ch) && out.length ? out[out.length - 1].sc : scriptOf(ch); const last = out[out.length - 1]; if (last && last.sc === sc) last.s += ch; else out.push({ s: ch, sc }); } return out;
  };
  const nonLatin = (text) => [...new Set(runsOf(text).map((r) => r.sc).filter((x) => x !== 'en'))];
  async function buildFilled() {
    await load('/vendor/pdflib/pdf-lib.min.js'); const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const doc = await PDFDocument.load(fg.bytes.slice(0), { updateMetadata: false });
    const warns = []; let count = 0;
    const answerOf = (i) => String(fg.answers[i] || '').replace(/₹/g, 'Rs.').trim();
    const used = new Set();
    for (let i = 0; i < fg.questions.length; i++) { const a = answerOf(i); if (a && fg.map[i]) for (const r of runsOf(a)) if (r.sc !== 'en') used.add(r.sc); }
    const helv = await doc.embedFont(StandardFonts.Helvetica); const custom = {};
    if (used.size) {
      await load('/vendor/regenerator/runtime.js'); await load('/vendor/fontkit/fontkit.umd.min.js'); doc.registerFontkit(window.fontkit);
      for (const sc of used) {
        try { const r = await fetch(`/vendor/fonts/${FONTS[sc]}/NotoSans${FONTS[sc][0].toUpperCase() + FONTS[sc].slice(1)}_400Regular.ttf`); if (!r.ok) throw new Error('font'); custom[sc] = await doc.embedFont(await r.arrayBuffer(), { subset: true }); }
        catch { warns.push(t('fg_warn_font', { lang: sc })); }
      }
    }
    const fontFor = (sc) => (sc === 'en' ? helv : custom[sc] || null);
    const safe = (s) => { let lost = false; const out = [...s].map((ch) => (WINANSI_OK(ch) ? ch : (lost = true, '?'))).join(''); return { out, lost }; };
    const form = doc.getForm(); const mapped = new Map();
    fg.questions.forEach((q, i) => { const a = answerOf(i); const m = fg.map[i]; if (!a || !m) return; if (m.startsWith('f:')) mapped.set(m.slice(2), a); });
    for (const [name, val] of mapped) {
      const meta = fg.fields.find((f) => f.name === name); if (!meta) continue;
      try {
        const field = form.getField(name);
        if (meta.kind === 'text') {
          let v = val; if (meta.maxLen && v.length > meta.maxLen) { v = v.slice(0, meta.maxLen); warns.push(t('fg_warn_trunc', { f: fieldLabel(meta), n: meta.maxLen })); }
          const scs = nonLatin(v); if (scs.length > 1) { warns.push(t('fg_warn_mixed', { f: fieldLabel(meta) })); continue; }
          const sc = scs[0] || 'en'; const font = fontFor(sc);
          if (!font) { warns.push(t('fg_warn_skip', { f: fieldLabel(meta) })); continue; }
          if (sc === 'en' && [...v].some((ch) => !WINANSI_OK(ch))) { v = safe(v).out; warns.push(t('fg_warn_chars', { f: fieldLabel(meta) })); }
          field.setText(v); field.updateAppearances(font);
        } else if (meta.kind === 'check') {
          if (/^(yes|y|true|1|checked|tick|ஆம்|हाँ|हां|അതെ|అవును)$/i.test(val)) field.check(); else field.uncheck();
        } else {
          const opt = meta.options.find((o) => norm(o) === norm(val)) || meta.options.find((o) => norm(o).includes(norm(val)) || norm(val).includes(norm(o)));
          if (!opt) { warns.push(t('fg_warn_option', { f: fieldLabel(meta) })); continue; }
          field.select(opt);
        }
        count++;
      } catch (e) { console.error(e); warns.push(t('fg_warn_skip', { f: fieldLabel(meta) })); }
    }
    try { form.updateFieldAppearances(helv); } catch { /* fields with other fonts keep their own appearance */ }
    const pages = doc.getPages(); let unplaced = 0;
    fg.questions.forEach((q, i) => {
      const a = answerOf(i); if (!a || fg.map[i] !== 'o') return;
      const pos = fg.pos[i]; if (!pos) { unplaced++; return; }
      const page = pages[pos.page - 1]; if (!page) { unplaced++; return; }
      if (page.getRotation().angle % 360 !== 0) { warns.push(t('fg_warn_rot', { p: pos.page })); return; }
      let x = pos.x; const size = pos.size || 11; const color = rgb(0.05, 0.1, 0.5); const maxW = Math.max(60, page.getWidth() - x - 24);
      const scs = nonLatin(a);
      if (scs.length > 1) {   // several writing systems: each run in its own font
        const runs = runsOf(a.replace(/\n/g, ' '));
        if (runs.some((r) => !fontFor(r.sc))) { warns.push(t('fg_warn_skip', { f: q.question })); return; }
        for (const r of runs) { const f = fontFor(r.sc); const s = r.sc === 'en' ? safe(r.s).out : r.s; page.drawText(s, { x, y: pos.y, size, font: f, color }); x += f.widthOfTextAtSize(s, size); }
      } else {
        const f = fontFor(scs[0] || 'en'); if (!f) { warns.push(t('fg_warn_skip', { f: q.question })); return; }
        let s = a; if (!scs.length) { const r = safe(a); s = r.out; if (r.lost) warns.push(t('fg_warn_chars', { f: q.question })); }
        page.drawText(s, { x, y: pos.y, size, font: f, color, maxWidth: maxW, lineHeight: size * 1.25 });
      }
      count++;
    });
    if (unplaced) warns.push(t('fg_warn_unplaced', { n: unplaced }));
    return { bytes: await doc.save(), count, warns };
  }
  async function previewFilled() {
    if (fg.fillBlock) return null;
    const btn = $('#fgPreviewFill'); busy(btn, true); say('#fgFillMsg', t('fg_building'));
    try {
      const r = await buildFilled(); const L = await pdfjs();
      if (fg.filled) { try { fg.filled.destroy(); } catch { /* ignore */ } }
      fg.filled = await L.getDocument(docParams(r.bytes.slice(0))).promise; fg.last_bytes = r.bytes; fg.view = 'filled'; fg.page = Math.min(fg.page, fg.filled.numPages);
      await renderPage();
      const w = r.warns.length ? ' ' + r.warns.join(' ') : '';
      say('#fgFillMsg', (r.count ? t('fg_built', { n: r.count }) : t('fg_nothing_added')) + w, r.warns.length || !r.count ? 'warn' : 'ok');
      return r;
    } catch (e) { console.error(e); say('#fgFillMsg', t('fg_err_fill'), 'err'); return null; }
    finally { busy(btn, false); }
  }
  $('#fgPreviewFill').onclick = async () => { await previewFilled(); $('#fgPrevBox').scrollIntoView({ block: 'center' }); };
  $('#fgDownload').onclick = async () => {
    const btn = $('#fgDownload'); busy(btn, true);
    try {
      const r = await buildFilled();
      if (!r.count) { say('#fgFillMsg', t('fg_nothing_added'), 'err'); return; }
      download(`${baseName()}-completed.pdf`, new Blob([r.bytes], { type: 'application/pdf' }));
      say('#fgFillMsg', t('fg_downloaded') + (r.warns.length ? ' ' + r.warns.join(' ') : ''), r.warns.length ? 'warn' : 'ok');
    } catch (e) { console.error(e); say('#fgFillMsg', t('fg_err_fill'), 'err'); }
    finally { busy(btn, false); }
  };

  /* ---------- page life cycle ---------- */
  document.addEventListener('ia:view', (e) => { if (e.detail === 'forms') { syncConsent(); syncPause(); if (fg.pdf) renderPage(); } else { stopVoice(); } });
  document.addEventListener('ia:lang', () => { if (fg.questions.length) renderWiz(true); });
  if (location.hash === "#/forms") syncConsent();
  // handles for the automated tests
  IA.formGuardian = { state: fg, buildFilled };
})();
