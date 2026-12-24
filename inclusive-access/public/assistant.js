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

  /* ================= tabs ================= */
  const tabs = [$('#astTabChat'), $('#astTabSimp')];
  const panels = [$('#astChatPanel'), $('#astSimpPanel')];
  function selectTab(i, focus) {
    tabs.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; panels[j].hidden = i !== j; });
    if (focus) tabs[i].focus();
  }
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => selectTab(i));
    b.addEventListener('keydown', (e) => {
      const k = e.key; let n = -1;
      if (k === 'ArrowRight' || k === 'ArrowDown') n = (i + 1) % tabs.length; else if (k === 'ArrowLeft' || k === 'ArrowUp') n = (i + tabs.length - 1) % tabs.length;
      else if (k === 'Home') n = 0; else if (k === 'End') n = tabs.length - 1;
      if (n >= 0) { e.preventDefault(); selectTab(n, true); }
    });
  });

  /* ================= chat ================= */
  const log = $('#chatLog'), input = $('#chatInput'), sendBtn = $('#chatSend'), welcome = $('#astWelcome');
  const st = { history: [], busy: false, last: '' };
  const PAGE_LABEL = { settings: 'nav_settings', speech: 'nav_speech', image: 'nav_image', checker: 'nav_checker', assistant: 'nav_assistant' };
  const scrollDown = () => { log.scrollTop = log.scrollHeight; };
  const hasMessages = () => !!log.querySelector('.ast-msg');

  function updateSend() { sendBtn.disabled = st.busy || !input.value.trim(); }
  function autosize() {
    input.style.height = 'auto'; input.style.height = input.value ? Math.min(input.scrollHeight, 168) + 'px' : '';
    const n = input.value.length; $('#astCount').textContent = n > 800 ? t('ast_limit', { n }) : '';
    updateSend();
  }
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!sendBtn.disabled) $('#chatForm').requestSubmit(); }
  });

  const avatar = () => `<span class="ast-av" aria-hidden="true">${ic('i-bot')}</span>`;
  function addUser(text) {
    const d = document.createElement('div'); d.className = 'ast-msg me';
    d.innerHTML = `<div class="ast-bub"><span class="sr">${esc(t('ast_you'))}: </span><div class="ast-txt"></div></div>`;
    d.querySelector('.ast-txt').textContent = text; log.appendChild(d); scrollDown(); return d;
  }
  function addTyping() {
    const d = document.createElement('div'); d.className = 'ast-msg bot ast-typing';
    d.innerHTML = `${avatar()}<div class="ast-bub"><span class="sr">${esc(t('ast_typing'))}</span><span class="ast-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>`;
    log.appendChild(d); scrollDown(); return d;
  }
  function actionBtn(cls, icon, label) { return `<button type="button" class="ast-act ${cls}" aria-label="${esc(label)}" title="${esc(label)}">${ic(icon)}<span>${esc(label)}</span></button>`; }

  function botMessage(reply, r = {}) {
    const d = document.createElement('div'); d.className = 'ast-msg bot';
    const links = (r.links || []).filter((l) => PAGE_LABEL[l]);
    const srcs = (r.sources || []).filter((s) => /^https?:\/\//.test(s.url || '')).slice(0, 5);
    const notice = r.ai === false ? t(r.unavailable ? 'ast_notice_down' : 'ast_notice_off') : '';
    d.innerHTML = `${avatar()}<div class="ast-bub"><span class="sr">${esc(t('ast_bot'))}: </span>
      ${notice ? `<p class="ast-notice" role="note">${esc(notice)}</p>` : ''}
      <div class="ast-txt">${format(reply)}</div>
      ${srcs.length ? `<div class="ast-src"><strong>${esc(t('ast_sources'))}</strong><ul>${srcs.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.provider ? ` <span>(${esc(s.provider)})</span>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${links.length ? `<div class="msg-links">${links.map((l) => `<button type="button" class="btn ghost" data-go="${l}">${esc(t('open'))}: ${esc(t(PAGE_LABEL[l]))}</button>`).join('')}</div>` : ''}
      <div class="ast-acts">${actionBtn('ast-copy', 'i-copy', t('ast_copy'))}${actionBtn('ast-listen', 'i-speaker', t('ast_listen'))}</div></div>`;
    d.dataset.text = reply; d.dataset.lang = scriptOf(reply, IA.prefs.lang);
    return d;
  }
  function errorMessage(msg) {
    const d = document.createElement('div'); d.className = 'ast-msg bot ast-error';
    d.innerHTML = `${avatar()}<div class="ast-bub"><p class="ast-notice err" role="alert">${esc(msg)}</p><div class="ast-acts"><button type="button" class="ast-act ast-retry">${ic('i-play')}<span>${esc(t('ast_retry'))}</span></button></div></div>`;
    return d;
  }

  async function ask(text, retry = false) {
    text = String(text || '').trim().slice(0, 1000);
    if (!text || st.busy) return;
    IA.navigate && IA.view !== 'assistant' && IA.navigate('assistant');
    selectTab(0);
    st.busy = true; st.last = text; welcome.hidden = true;
    if (!retry) { addUser(text); st.history.push({ role: 'user', text }); }
    const typing = addTyping(); updateSend(); log.setAttribute('aria-busy', 'true');
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { message: text, history: st.history.slice(0, -1), lang: IA.prefs.lang } });
      const bubble = botMessage(r.reply, r); typing.replaceWith(bubble);
      st.history.push({ role: 'model', text: r.reply });
    } catch (e) {
      typing.replaceWith(errorMessage(e && e.message && !/failed to fetch|networkerror|load failed/i.test(e.message) ? e.message : t('ast_err')));
      if (!retry) st.history.pop();
    } finally { st.busy = false; log.removeAttribute('aria-busy'); updateSend(); scrollDown(); }
  }

  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = input.value.trim(); if (!v || st.busy) return;
    input.value = ''; autosize(); ask(v); input.focus();
  });
  $$('.ast-sug').forEach((b) => b.addEventListener('click', () => ask(b.querySelector('span').textContent)));

  // copy / listen / retry (one handler for every message)
  log.addEventListener('click', async (e) => {
    const btn = e.target.closest('.ast-act'); if (!btn) return;
    const msg = btn.closest('.ast-msg');
    if (btn.classList.contains('ast-retry')) { msg.remove(); ask(st.last, true); return; }
    const text = msg && msg.dataset.text; if (!text) return;
    if (btn.classList.contains('ast-copy')) {
      const ok = await copyText(plain(text)); toast(t(ok ? 'ast_copied' : 'copy_failed'));
      if (ok) { const sp = btn.querySelector('span'); const old = sp.textContent; sp.textContent = t('ast_copied'); setTimeout(() => { sp.textContent = old; }, 1600); }
    } else if (btn.classList.contains('ast-listen')) {
      const on = btn.dataset.sp === '1' && IA.tts.state !== 'idle';
      $$('.ast-listen', log).forEach((x) => { x.dataset.sp = '0'; x.querySelector('span').textContent = t('ast_listen'); x.setAttribute('aria-label', t('ast_listen')); });
      if (on) { IA.stopSpeaking(); return; }
      btn.dataset.sp = '1'; btn.querySelector('span').textContent = t('ast_stop'); btn.setAttribute('aria-label', t('ast_stop'));
      IA.speak(speakable(text), t('ast_bot'), msg.dataset.lang);
    }
  });

  // new conversation / clear
  function reset() {
    if (IA.tts && IA.tts.state !== 'idle') IA.stopSpeaking();
    $$('.ast-msg', log).forEach((m) => m.remove()); st.history = []; st.last = ''; welcome.hidden = false; log.scrollTop = 0; input.value = ''; autosize();
  }
  $('#astNew').onclick = async () => { if (hasMessages() && !(await IA.confirmDlg(t('ast_new_q')))) return; reset(); input.focus(); };
  $('#astClear').onclick = async () => { if (!hasMessages()) { toast(t('ast_cleared')); return; } if (!(await IA.confirmDlg(t('ast_clear_q')))) return; reset(); toast(t('ast_cleared')); input.focus(); };

  // voice input where the browser supports it
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('#chatMic'); let rec = null;
  if (SR) mic.hidden = false;
  const micMsg = (code) => (code === 'not-allowed' || code === 'service-not-allowed' ? t('toast_mic') : code === 'language-not-supported' ? t('stt_lang_unsupported') : code === 'network' ? t('stt_network') : code === 'no-speech' || code === 'aborted' ? '' : t('stt_error'));
  const micUi = (on) => { mic.setAttribute('aria-pressed', String(on)); mic.classList.toggle('on', on); mic.querySelector('.sr').textContent = t(on ? 'ast_mic_stop' : 'ast_mic'); $('#astMicStatus').textContent = on ? t('ast_mic_on') : ''; };
  mic.onclick = () => {
    if (rec) { try { rec.stop(); } catch { /* already stopped */ } return; }
    const r = new SR(); r.lang = IA.speechLang(); r.interimResults = true; r.continuous = false;
    const base = input.value.trim(); let failed = false;
    r.onresult = (e) => { let txt = ''; for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript; input.value = (base ? base + ' ' : '') + txt; autosize(); };
    r.onerror = (e) => { failed = true; const m = micMsg(e.error); if (m) toast(m); };
    r.onend = () => { rec = null; micUi(false); input.focus(); if (failed) return; };
    try { rec = r; r.start(); micUi(true); } catch { rec = null; toast(t('stt_error')); }
  };
  document.addEventListener('ia:view', (e) => { if (e.detail !== 'assistant' && rec) { try { rec.stop(); } catch { /* ignore */ } } });

  // is the AI service on?
  let cfgAsked = false;
  const askConfig = () => { if (cfgAsked) return; cfgAsked = true; api('/auth/config').then((c) => { if (c && c.aiEnabled === false) { $('#astState').textContent = t('ast_off'); $('#astState').dataset.off = '1'; } }).catch(() => {}); };
  document.addEventListener('ia:view', (e) => { if (e.detail === 'assistant') askConfig(); });
  if (IA.view === 'assistant') askConfig();
  document.addEventListener('ia:lang', () => { const s = $('#astState'); s.textContent = t(s.dataset.off ? 'ast_off' : 'ast_ready'); autosize(); });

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

  window.IAAssistant = { ask };
  autosize();
})();
