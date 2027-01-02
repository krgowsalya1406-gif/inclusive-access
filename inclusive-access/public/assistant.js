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
  // Conversations are kept only in this browser (localStorage). Attached files are kept in memory for follow-up questions in
  // the open conversation, but are never written to storage. Replies stream in word by word from /api/ai/chat/stream.
  const log = $('#chatLog'), input = $('#chatInput'), sendBtn = $('#chatSend'), welcome = $('#astWelcome');
  const KEY = 'ia.chats.v1', MAX_CHATS = 40, MAX_TURNS = 60;
  const st = { busy: false, ctrl: null, atts: [], stopped: false };
  const PAGE_LABEL = { settings: 'nav_settings', speech: 'nav_speech', image: 'nav_image', checker: 'nav_checker', assistant: 'nav_assistant' };
  const scrollDown = () => { log.scrollTop = log.scrollHeight; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ----- saved chats
  function loadStore() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((c) => c && c.id && Array.isArray(c.messages)) : []; } catch { return []; } }
  let chats = loadStore();
  let cur = null;   // the open conversation: { id, title, updated, messages: [{ role, text, files?, sources?, links?, ai? }], docs: [] }
  function persist() {
    chats.sort((a, b) => b.updated - a.updated); chats = chats.slice(0, MAX_CHATS);
    try { localStorage.setItem(KEY, JSON.stringify(chats.map((c) => ({ id: c.id, title: c.title, updated: c.updated, messages: c.messages.slice(-MAX_TURNS) })))); } catch { /* storage full or blocked: the chat still works during this visit */ }
  }
  const blankChat = () => ({ id: uid(), title: '', updated: Date.now(), messages: [], docs: [] });
  const fmtDate = (ts) => { try { return new Intl.DateTimeFormat(IA.prefs.lang || 'en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(ts); } catch { return ''; } };

  function renderHistory() {
    const ul = $('#astHistList'); ul.innerHTML = '';
    if (!chats.length) { const li = document.createElement('li'); li.className = 'ast-hempty'; li.textContent = t('ast_hist_empty'); ul.appendChild(li); }
    chats.slice().sort((a, b) => b.updated - a.updated).forEach((c) => {
      const li = document.createElement('li'); li.className = 'ast-hi'; li.dataset.id = c.id;
      if (cur && cur.id === c.id) li.setAttribute('aria-current', 'true');
      li.innerHTML = `<button type="button" class="open"><span class="t"></span><span class="d"></span></button><button type="button" class="del">${ic('i-trash')}<span class="sr"></span></button>`;
      li.querySelector('.t').textContent = c.title || t('ast_untitled'); li.querySelector('.d').textContent = fmtDate(c.updated);
      li.querySelector('.del .sr').textContent = t('ast_hist_del', { title: c.title || t('ast_untitled') });
      ul.appendChild(li);
    });
    $('#astHistAll').hidden = !chats.length;
  }
  const setSide = (open) => { $('#astSide').dataset.open = String(open); $('#astScrim').hidden = !open; $('#astHistBtn').setAttribute('aria-expanded', String(open)); };
  $('#astHistBtn').onclick = () => { const open = $('#astSide').dataset.open !== 'true'; setSide(open); if (open) ($('#astSide .ast-hi .open') || $('#astNewSide')).focus(); };
  $('#astSideClose').onclick = () => { setSide(false); $('#astHistBtn').focus(); };
  $('#astScrim').onclick = () => setSide(false);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#astSide').dataset.open === 'true') { setSide(false); $('#astHistBtn').focus(); } });

  // ----- drawing messages
  const avatar = () => `<span class="ast-av" aria-hidden="true">${ic('i-bot')}</span>`;
  function actionBtn(cls, icon, label) { return `<button type="button" class="ast-act ${cls}" aria-label="${esc(label)}" title="${esc(label)}">${ic(icon)}<span>${esc(label)}</span></button>`; }
  function userDom(m) {
    const d = document.createElement('div'); d.className = 'ast-msg me';
    d.innerHTML = `<div class="ast-bub"><span class="sr">${esc(t('ast_you'))}: </span><div class="ast-files" hidden></div><div class="ast-txt"></div></div>`;
    const box = d.querySelector('.ast-files');
    (m.files || []).forEach((f) => { const c = document.createElement('span'); c.className = 'ast-file'; c.innerHTML = ic('i-clip') + '<span></span>'; c.lastChild.textContent = f; box.appendChild(c); box.hidden = false; });
    d.querySelector('.ast-txt').textContent = m.text; return d;
  }
  function botDom(m) {
    const d = document.createElement('div'); d.className = 'ast-msg bot';
    const links = (m.links || []).filter((l) => PAGE_LABEL[l]);
    const srcs = (m.sources || []).filter((s) => /^https?:\/\//.test(s.url || '')).slice(0, 6);
    const notice = m.ai === false ? t(m.unavailable ? 'ast_notice_down' : 'ast_notice_off') : '';
    d.innerHTML = `${avatar()}<div class="ast-bub"><span class="sr">${esc(t('ast_bot'))}: </span>
      ${notice ? `<p class="ast-notice" role="note">${esc(notice)}</p>` : ''}
      <div class="ast-txt">${format(m.text)}</div>
      ${srcs.length ? `<div class="ast-src"><strong>${esc(t('ast_sources'))}</strong><ul>${srcs.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.provider ? ` <span>(${esc(s.provider)})</span>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${links.length ? `<div class="msg-links">${links.map((l) => `<button type="button" class="btn ghost" data-go="${l}">${esc(t('open'))}: ${esc(t(PAGE_LABEL[l]))}</button>`).join('')}</div>` : ''}
      <div class="ast-acts">${actionBtn('ast-copy', 'i-copy', t('ast_copy'))}${actionBtn('ast-listen', 'i-speaker', t('ast_listen'))}${actionBtn('ast-regen', 'i-refresh', t('ast_regen'))}</div></div>`;
    d.dataset.text = m.text; d.dataset.lang = scriptOf(m.text, IA.prefs.lang); return d;
  }
  function typingDom() {
    const d = document.createElement('div'); d.className = 'ast-msg bot ast-typing';
    d.innerHTML = `${avatar()}<div class="ast-bub"><span class="sr">${esc(t('ast_typing'))}</span><span class="ast-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="ast-wait" aria-hidden="true"></span></div>`;
    return d;
  }
  function errorDom(msg, partial) {
    const d = document.createElement('div'); d.className = 'ast-msg bot ast-error';
    d.innerHTML = `${avatar()}<div class="ast-bub">${partial ? `<div class="ast-txt">${format(partial)}</div>` : ''}<p class="ast-notice err" role="alert">${esc(msg)}</p><div class="ast-acts"><button type="button" class="ast-act ast-retry">${ic('i-refresh')}<span>${esc(t('ast_retry'))}</span></button></div></div>`;
    return d;
  }
  // Regenerate is offered on the newest answer only
  function refreshActions() { const all = $$('.ast-msg.bot:not(.ast-typing):not(.ast-error)', log); all.forEach((m, i) => { const r = m.querySelector('.ast-regen'); if (r) r.hidden = i !== all.length - 1 || st.busy; }); }
  function renderChat() {
    $$('.ast-msg', log).forEach((m) => m.remove());
    welcome.hidden = cur.messages.length > 0;
    cur.messages.forEach((m) => log.appendChild(m.role === 'user' ? userDom(m) : botDom(m)));
    refreshActions(); log.scrollTop = cur.messages.length ? log.scrollHeight : 0;
  }
  function openChat(c) {
    if (st.busy) stopGen();
    if (IA.tts && IA.tts.state !== 'idle') IA.stopSpeaking();
    cur = c; st.atts = []; renderAtt(); renderChat(); renderHistory(); setSide(false);
  }
  function newChat() {
    if (cur && !cur.messages.length) { st.atts = []; renderAtt(); renderChat(); input.focus(); setSide(false); return; }
    openChat(blankChat()); input.focus();
  }

  // ----- composer
  function updateSend() {
    const empty = !input.value.trim() && !st.atts.length;
    sendBtn.disabled = !st.busy && empty;
    const stop = st.busy; sendBtn.dataset.mode = stop ? 'stop' : 'send';
    sendBtn.querySelector('use').setAttribute('href', stop ? '#i-stop' : '#i-send');
    sendBtn.querySelector('.sr').textContent = t(stop ? 'ast_stop_gen' : 'ast_send');
  }
  function autosize() {
    input.style.height = 'auto'; input.style.height = input.value ? Math.min(input.scrollHeight, 168) + 'px' : '';
    const n = input.value.length; $('#astCount').textContent = n > 3400 ? t('ast_limit', { n }) : '';
    updateSend();
  }
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!st.busy && !sendBtn.disabled) $('#chatForm').requestSubmit(); } });

  // ----- attachments (photo, PDF or text file)
  const MAX_PDF = 6 * 1024 * 1024, MAX_IMG_IN = 20 * 1024 * 1024, MAX_TXT = 200 * 1024;
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  async function imageDoc(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    let side = 1600, q = 0.85, out = '';
    for (let i = 0; i < 4; i++) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q).split(',')[1]; if (out.length * 0.75 < 4.5 * 1024 * 1024) break; side = Math.round(side * 0.7); q = 0.75;
    }
    if (bmp.close) bmp.close(); return { mime: 'image/jpeg', name: file.name, data: out, kind: 'image' };
  }
  async function addFile(f) {
    try {
      let doc;
      if (/^image\/(jpeg|png|webp|gif)$/.test(f.type)) { if (f.size > MAX_IMG_IN) return toast(t('ast_att_big')); doc = await imageDoc(f); }
      else if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) { if (f.size > MAX_PDF) return toast(t('ast_att_big')); doc = { mime: 'application/pdf', name: f.name, data: await b64(f), kind: 'pdf' }; }
      else if (f.type === 'text/plain' || /\.txt$/i.test(f.name)) { if (f.size > MAX_TXT) return toast(t('ast_att_big')); doc = { mime: 'text/plain', name: f.name, text: (await f.text()).slice(0, 20000), kind: 'text' }; }
      else return toast(t('ast_att_bad'));
      st.atts = [...st.atts, doc].slice(-2); renderAtt(); input.focus();
    } catch { toast(t('ast_att_bad')); }
  }
  function renderAtt() {
    const box = $('#astAtt'); box.hidden = !st.atts.length; box.innerHTML = '';
    st.atts.forEach((a, i) => {
      const c = document.createElement('span'); c.className = 'ast-chip'; c.innerHTML = `${ic(a.kind === 'image' ? 'i-image' : 'i-form')}<span class="n"></span><button type="button" data-i="${i}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-x"/></svg><span class="sr"></span></button>`;
      c.querySelector('.n').textContent = a.name; c.querySelector('.sr').textContent = t('ast_att_remove', { name: a.name }); box.appendChild(c);
    });
    updateSend();
  }
  $('#astAtt').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; st.atts.splice(Number(b.dataset.i), 1); renderAtt(); input.focus(); });
  $('#chatAttach').onclick = () => $('#chatFile').click();
  $('#chatFile').onchange = async (e) => { for (const f of [...e.target.files].slice(0, 2)) await addFile(f); e.target.value = ''; };

  // ----- sending and streaming
  const errText = (code) => t('ast_e_' + code) || t('ast_e_service');
  const docsBody = () => (cur.docs || []).map((d) => (d.kind === 'text' ? { mime: 'text/plain', name: d.name, text: d.text } : { mime: d.mime, name: d.name, data: d.data }));
  function stopGen() { st.stopped = true; if (st.ctrl) st.ctrl.abort(); }

  async function run(regen) {
    // the conversation so far, ending with the message to answer
    const msgs = cur.messages; const last = msgs[msgs.length - 1];
    const history = msgs.slice(0, -1).map((m) => ({ role: m.role, text: m.text }));
    st.busy = true; st.stopped = false; updateSend(); refreshActions(); log.setAttribute('aria-busy', 'true');
    const typing = typingDom(); log.appendChild(typing); scrollDown();
    let bubble = null, txtEl = null, acc = '', raf = 0, cut = false;
    const waitEl = typing.querySelector('.ast-wait');
    const ctrl = new AbortController(); st.ctrl = ctrl; const overall = setTimeout(() => { cut = true; ctrl.abort(); }, 110000);
    const paint = () => { raf = 0; if (txtEl) { txtEl.innerHTML = format(acc); scrollDown(); } };
    const showBubble = () => {
      if (bubble) return; bubble = botDom({ text: '' }); bubble.classList.add('streaming'); bubble.querySelector('.ast-acts').hidden = true;
      txtEl = bubble.querySelector('.ast-txt'); typing.replaceWith(bubble);
    };
    const finishWith = (fin) => {   // fin: { text, sources, links, ai }
      const m = { role: 'model', text: fin.text, sources: fin.sources, links: fin.links, ai: fin.ai };
      cur.messages.push(m); cur.updated = Date.now(); persist();
      const d = botDom(m); (bubble || typing).replaceWith(d); bubble = d;
    };
    try {
      const r = await fetch('/api/ai/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ message: last.text, history, lang: IA.prefs.lang, attachments: docsBody(), regen: !!regen }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || t('ast_e_service')), { http: true }); }
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', ev = '', finished = false;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          else if (line.startsWith('data:')) {
            let d; try { d = JSON.parse(line.slice(5)); } catch { continue; }
            if (ev === 'meta') { if (d.search && waitEl) waitEl.textContent = t('ast_searching'); }
            else if (ev === 'delta') { showBubble(); acc += d.t; if (!raf) raf = requestAnimationFrame(paint); }
            else if (ev === 'done') { finished = true; if (raf) cancelAnimationFrame(raf); finishWith({ text: d.reply || acc, sources: d.sources, links: d.links, ai: d.ai, unavailable: !d.ai }); }
            else if (ev === 'error') {
              finished = true; if (raf) cancelAnimationFrame(raf);
              const e = errorDom(errText(d.code), d.partial || acc); (bubble || typing).replaceWith(e); bubble = e;
            }
          }
        }
      }
      if (!finished) throw new Error('cut');
    } catch (e) {
      if (raf) cancelAnimationFrame(raf);
      if (st.stopped && !cut) {   // the person pressed Stop: keep what has been written
        if (acc.trim()) finishWith({ text: acc, ai: true }); else { (bubble || typing).remove(); }
        toast(t('ast_stopped'));
      } else {
        const msg = cut ? errText('timeout') : e && e.http ? e.message : acc ? errText('cut') : t('ast_err');
        const d = errorDom(msg, acc); (bubble || typing).replaceWith(d); bubble = d;
      }
    } finally {
      clearTimeout(overall); st.busy = false; st.ctrl = null; log.removeAttribute('aria-busy'); updateSend(); refreshActions(); renderHistory(); scrollDown();
    }
  }

  async function send(text, opts = {}) {
    if (st.busy) return;
    IA.navigate && IA.view !== 'assistant' && IA.navigate('assistant'); selectTab(0);
    text = String(text || '').trim().slice(0, 4000);
    if (!text && !st.atts.length) return;
    if (!cur) cur = blankChat();
    if (!text) text = t('ast_doc_default');
    const files = st.atts.map((a) => a.name);
    if (st.atts.length) cur.docs = [...(cur.docs || []), ...st.atts].slice(-2);
    const m = { role: 'user', text, files }; cur.messages.push(m);
    if (!cur.title) cur.title = text.slice(0, 48);
    cur.updated = Date.now(); if (!chats.includes(cur)) chats.push(cur); persist(); renderHistory();
    st.atts = []; renderAtt(); welcome.hidden = true; log.appendChild(userDom(m)); scrollDown();
    await run(false);
  }
  async function regenerate() {
    if (st.busy || !cur) return;
    const i = cur.messages.length - 1; if (i < 1 || cur.messages[i].role !== 'model') return;
    cur.messages.pop(); persist(); const bots = $$('.ast-msg.bot', log); bots[bots.length - 1].remove();
    await run(true);
  }

  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (st.busy) { stopGen(); return; }
    const v = input.value.trim(); if (!v && !st.atts.length) return;
    input.value = ''; autosize(); send(v); input.focus();
  });
  $$('.ast-sug').forEach((b) => b.addEventListener('click', () => { if (b.dataset.act === 'attach') { $('#chatFile').click(); return; } send(b.querySelector('span').textContent); }));

  // copy / listen / regenerate / retry (one handler for every message)
  log.addEventListener('click', async (e) => {
    const btn = e.target.closest('.ast-act'); if (!btn) return;
    const msg = btn.closest('.ast-msg');
    if (btn.classList.contains('ast-retry')) {
      msg.remove(); const last = cur.messages[cur.messages.length - 1];
      if (last && last.role === 'user') run(false); return;
    }
    if (btn.classList.contains('ast-regen')) { regenerate(); return; }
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

  // history list, new chat, clear chat
  $('#astHistList').addEventListener('click', async (e) => {
    const li = e.target.closest('.ast-hi'); if (!li) return;
    const c = chats.find((x) => x.id === li.dataset.id); if (!c) return;
    if (e.target.closest('.del')) {
      if (!(await IA.confirmDlg(t('ast_hist_del_q', { title: c.title || t('ast_untitled') })))) return;
      chats = chats.filter((x) => x !== c); persist();
      if (cur === c) { cur = null; openChat(blankChat()); } else renderHistory();
      toast(t('ast_hist_deleted')); return;
    }
    openChat(c); input.focus();
  });
  $('#astHistAll').onclick = async () => {
    if (!(await IA.confirmDlg(t('ast_hist_all_q')))) return;
    chats = []; persist(); cur = null; openChat(blankChat()); toast(t('ast_hist_deleted'));
  };
  $('#astNew').onclick = newChat; $('#astNewSide').onclick = newChat;
  $('#astClear').onclick = async () => {
    if (!cur || !cur.messages.length) { toast(t('ast_cleared')); return; }
    if (!(await IA.confirmDlg(t('ast_clear_q')))) return;
    if (st.busy) stopGen();
    cur.messages = []; cur.docs = []; cur.title = ''; chats = chats.filter((c) => c !== cur); persist(); st.atts = []; renderAtt(); renderChat(); renderHistory(); toast(t('ast_cleared')); input.focus();
  };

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
  document.addEventListener('ia:lang', () => { const s = $('#astState'); s.textContent = t(s.dataset.off ? 'ast_off' : 'ast_ready'); autosize(); renderHistory(); renderAtt(); if (!st.busy && cur) renderChat(); });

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

  window.IAAssistant = { ask: (text) => send(text) };
  cur = blankChat(); renderChat(); renderHistory(); autosize();
})();
