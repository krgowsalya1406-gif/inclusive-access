/* AI Assistant page: a chat (real answers from /api/ai/chat, which uses the site's own directories) and
   the "Simplify Difficult Text" tool. Nothing here invents answers: if the AI service is off or fails, the page says so. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast } = IA;
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const busyBtn = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
    }
  }
  // the language a piece of text is written in, so it is read aloud with the right voice
  const scriptOf = (text, fallback) => {
    const s = String(text); const letters = (s.match(/\p{L}/gu) || []).length; if (!letters) return fallback;
    if ((s.match(/[\u0B80-\u0BFF]/g) || []).length / letters > 0.3) return 'ta';
    if ((s.match(/[\u0900-\u097F]/g) || []).length / letters > 0.3) return 'hi';
    return /[a-z]/i.test(s) ? 'en' : fallback;
  };
  const plain = (s) => String(s).replace(/\*\*/g, '').replace(/^\s*#{1,6}\s*/gm, '').replace(/^\s*[-*\u2022]\s+/gm, '- ').trim();
  const speakable = (s) => plain(s).replace(/https?:\/\/\S+/g, '').replace(/\s+\n/g, '\n');

  // A small, safe formatter for replies: paragraphs, bullet and numbered lists, **bold** and links. Everything is escaped first.
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<]*[^\s<).,;:!?])/g, (m, a, u) => `${a}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  function format(raw) {
    const out = []; let list = null; let para = [];
    const flush = () => { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } };
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    String(raw).replace(/\r/g, '').split('\n').forEach((line) => {
      const ul = line.match(/^\s*[-*\u2022]\s+(.*)/), ol = line.match(/^\s*\d+[.)]\s+(.*)/), h = line.match(/^\s*#{1,6}\s*(.*)/);
      if (ul || ol) { flush(); const kind = ul ? 'ul' : 'ol'; if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; } out.push('<li>' + inline((ul || ol)[1]) + '</li>'); }
      else if (!line.trim()) { flush(); close(); }
      else if (h) { flush(); close(); out.push('<p><strong>' + inline(h[1]) + '</strong></p>'); }
      else { close(); para.push(line.trim()); }
    });
    flush(); close(); return out.join('');
  }

  /* ================= simplify difficult text ================= */
  const sIn = $('#simpIn'), sOut = $('#simpOut'), sOrig = $('#simpOrig'), sStat = $('#simpStatus'), sGo = $('#simpGo');
  let simpLang = IA.prefs.lang || 'en', simpTouched = false, simpDone = false;
  const sSay = (msg, kind = 'info', html = false) => { sStat.dataset.kind = kind; if (html) sStat.innerHTML = msg; else sStat.textContent = msg; };
  const setLangRadio = (l) => { const r = $(`input[name="simpLang"][value="${l}"]`); if (r) { r.checked = true; simpLang = l; } };
  setLangRadio(simpLang);
  $$('input[name="simpLang"]').forEach((r) => r.addEventListener('change', () => { simpLang = r.value; simpTouched = true; }));
  document.addEventListener('ia:lang', () => { if (!simpTouched) setLangRadio(IA.prefs.lang || 'en'); });
  const count = () => { $('#simpCount').textContent = sIn.value.length + ' / 4000'; };
  sIn.addEventListener('input', count); count();
  function showOriginal(text) {
    if (text) { sOrig.removeAttribute('data-i18n'); sOrig.dataset.ph = '0'; sOrig.textContent = text; }
    else { sOrig.dataset.i18n = 'as_orig_ph'; sOrig.dataset.ph = '1'; sOrig.textContent = t('as_orig_ph'); }
  }
  $('#simpPaste').onclick = async () => {
    try { const v = await navigator.clipboard.readText(); if (!v) throw new Error('empty'); sIn.value = v.slice(0, 4000); count(); sIn.focus(); sSay('', 'info'); }
    catch { sSay(t('as_paste_fail'), 'err'); sIn.focus(); }
  };
  $('#simpClear').onclick = () => { sIn.value = ''; sOut.value = ''; showOriginal(''); count(); sSay('', 'info'); simpDone = false; sIn.focus(); };
  sGo.onclick = async () => {
    const text = sIn.value.trim();
    if (!text) { sSay(t('simp_empty'), 'err'); sIn.focus(); return; }
    busyBtn(sGo, true); sSay(`<span class="spin" aria-hidden="true"></span>${esc(t('simp_working'))}`, 'busy', true); sOut.value = '';
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { mode: 'simplify', message: text, lang: simpLang } });
      sOut.value = r.reply; sOut.lang = simpLang; showOriginal(text); simpDone = true;
      sSay(r.note || t('simp_done'), r.ai === false ? 'err' : 'ok'); sOut.focus();
    } catch (e) { sSay(e.message, 'err'); }
    finally { busyBtn(sGo, false); }
  };
  $('#simpListen').onclick = () => { const v = sOut.value.trim(); v ? IA.speak(v, t('as_out_h'), simpLang) : toast(t('nothing_copy')); };
  $('#simpCopy').onclick = async () => { const v = sOut.value; if (!v.trim()) return toast(t('nothing_copy')); toast(t((await copyText(v)) ? 'ast_copied' : 'copy_failed')); };

})();
