/* Life and safety pages: Emergency Support Centre, Daily Planner, Independent Living, Visual Alerts, Live Captions,
   Feedback, extra admin lists, collapsible sidebar. Runs after app.js and uses the window.IA bridge.
   Personal data here (contacts, tasks, lists, transcripts) is kept on this device only. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast, store } = IA;
  const busy = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const when = (iso) => new Date(iso).toLocaleString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  /* ---------- device storage ---------- */
  const DEF = { contacts: [], msgs: [], tasks: [], fired: {}, shop: [], guides: [], saved: [], alert: { flash: true, color: 'amber', rate: 1, secs: 5, vibrate: true, speak: false } };
  const ld = () => ({ ...DEF, ...store.get('ia_life', {}) });
  const sv = (s) => store.set('ia_life', s);
  const update = (fn) => { const s = ld(); fn(s); sv(s); return s; };

  /* ---------- small confirm dialog (accessible, replaces window.confirm) ---------- */
  IA.confirmDlg = confirmDlg;
  function confirmDlg(msg) {
    return new Promise((res) => {
      const d = document.createElement('dialog'); d.className = 'dlg'; d.setAttribute('aria-labelledby', 'cfMsg');
      d.innerHTML = `<p id="cfMsg">${esc(msg)}</p><div class="btn-row"><button type="button" class="btn solid" value="ok">${esc(t('ok'))}</button><button type="button" class="btn ghost" value="cancel" autofocus>${esc(t('cancel'))}</button></div>`;
      document.body.appendChild(d);
      d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) d.close(b.value); });
      d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.remove(); res(ok); });
      d.showModal();
    });
  }
  function showDlg(html, title) {
    const d = document.createElement('dialog'); d.className = 'dlg wide'; d.setAttribute('aria-label', title || '');
    d.innerHTML = `${html}<div class="btn-row"><button type="button" class="btn solid" data-x autofocus>${esc(t('em_close'))}</button></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) d.close(); });
    d.addEventListener('close', () => d.remove()); d.showModal(); return d;
  }

  /* The visual alert system and the Visual Alerts page now live in alerts.js (IA.alertUser is defined there). */

  /* The Daily Planner now lives in planner.js. */

  /* ================= independent living ================= */
  const GUIDES = {
    tea: { name: 'g_tea', safe: 'lv_safe_tea', steps: ['🧼 Wash your hands.', '🫖 Ask someone to help you heat water, or use a kettle that switches itself off.', '☕ Put one tea bag, or one spoon of tea leaves, in a cup.', '💧 Pour the hot water in slowly. Keep your hands away from the steam.', '⏱️ Wait 3 minutes.', '🥄 Take the tea bag out, or strain the leaves.', '🥛 Add milk or sugar if you like, and stir.', '✅ Let it cool for a minute before you drink.'] },
    rice: { name: 'g_rice', safe: 'lv_safe_rice', steps: ['🧼 Wash your hands.', '🍚 Measure one cup of rice into a bowl.', '💧 Rinse the rice with clean water two or three times.', '🍲 Put the rice in a pot or rice cooker with two cups of water.', '🔥 Pot: cook on low heat with the lid on. Rice cooker: close the lid and press the cook button.', '⏱️ Cook for about 15 to 20 minutes, until the water is gone.', '⏹️ Switch off the heat. Keep the lid on for 5 minutes.', '🥄 Fluff the rice with a spoon and let it cool a little.'] },
    hands: { name: 'g_hands', safe: 'lv_safe_hands', steps: ['🚰 Wet your hands with clean water.', '🧼 Put soap on your hands.', '👏 Rub your palms together.', '🤲 Rub the back of each hand.', '🙌 Rub between your fingers.', '👍 Rub your thumbs and nails.', '⏱️ Keep rubbing for 20 seconds.', '💧 Rinse the soap off.', '🧻 Dry with a clean towel.'] }
  };
  let guide = null; // {name, safe, steps, i}
  function renderLiving() {
    const s = ld();
    $('#lvList').innerHTML = s.shop.length ? s.shop.map((x) => `<li><label class="check"><input type="checkbox" data-shop="${esc(x.id)}" ${x.done ? 'checked' : ''} /> <span class="${x.done ? 'is-done' : ''}">${esc(x.t)}${x.q ? ' (' + esc(x.q) + ')' : ''}</span></label> <button type="button" class="btn ghost" data-delshop="${esc(x.id)}">${esc(t('pl_del'))}<span class="sr"> ${esc(x.t)}</span></button></li>`).join('') : `<li>${esc(t('lv_empty'))}</li>`;
    const sel = $('#lvPick'), cur = sel.value;
    sel.innerHTML = '<option value="">-</option>' + Object.keys(GUIDES).map((k) => `<option value="b:${k}">${esc(t(GUIDES[k].name))}</option>`).join('') + s.guides.map((g) => `<option value="m:${esc(g.id)}">${esc(g.name)} (${esc(t('lv_mine'))})</option>`).join('');
    sel.value = cur;
    $('#lvMyGuides').innerHTML = s.guides.length ? s.guides.map((g) => `<li><span>${esc(g.name)} - ${g.steps.length}</span> <button type="button" class="btn ghost" data-delg="${esc(g.id)}">${esc(t('lv_g_del'))}<span class="sr"> ${esc(g.name)}</span></button></li>`).join('') : `<li>${esc(t('lv_none_g'))}</li>`;
  }
  $('#lvForm').onsubmit = (e) => {
    e.preventDefault(); const v = $('#lvItem').value.trim(); if (!v) return;
    if (ld().shop.length >= 100) { toast(t('em_max')); return; }
    update((s) => s.shop.push({ id: uid(), t: v.slice(0, 60), q: $('#lvQty').value.trim().slice(0, 20), done: false })); $('#lvForm').reset(); renderLiving(); $('#lvStatus').textContent = t('lv_added'); $('#lvItem').focus();
  };
  $('#lvList').onchange = (e) => { const c = e.target.closest('[data-shop]'); if (c) { update((s) => { const x = s.shop.find((y) => y.id === c.dataset.shop); if (x) x.done = c.checked; }); renderLiving(); $(`[data-shop="${c.dataset.shop}"]`).focus(); } };
  $('#lvList').onclick = (e) => { const b = e.target.closest('[data-delshop]'); if (b) { update((s) => { s.shop = s.shop.filter((y) => y.id !== b.dataset.delshop); }); renderLiving(); $('#lvItem').focus(); } };
  $('#lvClear').onclick = () => { update((s) => { s.shop = s.shop.filter((y) => !y.done); }); renderLiving(); $('#lvStatus').textContent = t('lv_cleared'); };
  const shopText = () => ld().shop.filter((x) => !x.done).map((x) => x.t + (x.q ? ' ' + x.q : '')).join(', ');
  $('#lvRead').onclick = () => { const x = shopText(); x ? IA.speak(t('lv_list_say', { t: x }), t('nav_living')) : ($('#lvStatus').textContent = t('lv_read_none')); };
  $('#lvShare').onclick = async () => { const x = ld().shop.map((y) => `${y.done ? '[x]' : '[ ]'} ${y.t}${y.q ? ' ' + y.q : ''}`).join('\n'); if (!x) { $('#lvStatus').textContent = t('lv_read_none'); return; } try { await navigator.clipboard.writeText(x); $('#lvStatus').textContent = t('lv_copied'); } catch { $('#lvStatus').textContent = x; } };
  $('#lvMic').onclick = () => {
    if (!SR) { $('#lvStatus').textContent = t('lv_stt_na'); $('#lvItem').focus(); return; }
    IA.stopCommands();
    const r = new SR(); r.lang = IA.speechLang ? IA.speechLang() : 'en-IN'; r.interimResults = false; r.maxAlternatives = 1; $('#lvStatus').textContent = t('lv_listen');
    r.onresult = (ev) => { const v = ev.results[0][0].transcript.trim(); $('#lvItem').value = v.slice(0, 60); $('#lvStatus').textContent = t('lv_heard', { t: v }); $('#lvItem').focus(); };
    r.onerror = () => { $('#lvStatus').textContent = t('cp_denied'); }; r.onend = () => {}; try { r.start(); } catch { /* already started */ }
  };
  function showStep() {
    const g = guide; if (!g) return; const n = g.steps.length;
    $('#lvBar').style.width = Math.round(Math.min(g.i, n) / n * 100) + '%';
    if (g.i >= n) { $('#lvStepN').textContent = ''; $('#lvStep').textContent = '🎉 ' + t('lv_done'); $('#lvNext').disabled = true; }
    else { $('#lvStepN').textContent = t('lv_step_of', { n: g.i + 1, m: n }); $('#lvStep').textContent = g.steps[g.i]; $('#lvNext').disabled = false; if ($('#lvAuto') && $('#lvAuto').checked) IA.speak(g.steps[g.i].replace(/^\S+\s/, ''), '', 'en'); }
    $('#lvPrev').disabled = g.i === 0;
  }
  $('#lvPick').onchange = () => {
    const v = $('#lvPick').value; if (!v) { guide = null; $('#lvGuide').hidden = true; return; }
    const [k, id] = v.split(':'); let g;
    if (k === 'b') g = { ...GUIDES[id], name: t(GUIDES[id].name), safe: t(GUIDES[id].safe) }; else { const m = ld().guides.find((x) => x.id === id); g = m && { name: m.name, safe: t('lv_safe_mine'), steps: m.steps }; }
    if (!g) return; guide = { ...g, i: 0 }; $('#lvGuide').hidden = false; $('#lvSafe').textContent = g.safe; showStep();
  };
  $('#lvNext').onclick = () => { if (guide && guide.i < guide.steps.length) { guide.i++; showStep(); $('#lvStep').focus(); } };
  $('#lvPrev').onclick = () => { if (guide && guide.i > 0) { guide.i--; showStep(); } };
  $('#lvAgain').onclick = () => { if (guide && guide.i < guide.steps.length) IA.speak(guide.steps[guide.i].replace(/^\S+\s/, ''), '', 'en'); };
  $('#lvGForm').onsubmit = (e) => {
    e.preventDefault(); const name = $('#lvGName').value.trim(), steps = $('#lvGSteps').value.split('\n').map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, 30);
    if (!name || !steps.length) { toast(t('lv_g_need')); return; }
    if (ld().guides.length >= 20) { toast(t('em_max')); return; }
    update((s) => s.guides.push({ id: uid(), name: name.slice(0, 60), steps })); $('#lvGForm').reset(); renderLiving(); toast(t('lv_g_saved'));
  };
  $('#lvMyGuides').onclick = (e) => { const b = e.target.closest('[data-delg]'); if (b) { update((s) => { s.guides = s.guides.filter((g) => g.id !== b.dataset.delg); }); guide = null; $('#lvGuide').hidden = true; $('#lvPick').value = ''; renderLiving(); } };

  /* ================= live captions ================= */
  // Uses the browser's own Web Speech API. The audio never reaches this website's server.
  let rec = null, wantOn = false, paused = false, quickEnds = 0, lastStart = 0, lines = [];
  const CP_KEY = 'ia_cp_ui', cpSizes = ['s', 'm', 'l', 'xl'];
  const cpUi = (() => { try { return JSON.parse(localStorage.getItem(CP_KEY)) || {}; } catch { return {}; } })();
  const cpSaveUi = () => { try { localStorage.setItem(CP_KEY, JSON.stringify(cpUi)); } catch { /* optional */ } };
  const cpLangName = () => $('#cpLang').selectedOptions[0].textContent;
  const logText = () => lines.map((l) => l.text).join('\n');
  const stamp = (d) => d.toLocaleTimeString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN');
  const cpEmpty = () => { $('#cpEmpty').hidden = lines.length > 0 || !!$('#cpLive').textContent; };
  const cpScroll = () => { const s = $('#cpLog'); s.scrollTop = s.scrollHeight; };
  function addLine(text) {
    const d = new Date(); lines.push({ at: d.toISOString(), text });
    const li = document.createElement('li'); li.innerHTML = `<span class="meta"></span> <span class="cp-text"></span>`;
    li.querySelector('.meta').textContent = stamp(d); li.querySelector('.cp-text').textContent = text;
    $('#cpLines').appendChild(li); $('#cpLive').textContent = ''; cpEmpty(); cpScroll();
  }
  function cpStatus(msg, state) { const s = $('#cpStatus'); s.textContent = msg; s.dataset.state = state || 'idle'; }
  // idle | starting | listening | paused
  function setCpUi(mode) {
    const on = mode === 'listening' || mode === 'starting';
    $('#cpGoTxt').textContent = t(mode === 'paused' ? 'cp2_resume' : 'cp_start'); $('#cpGo').setAttribute('aria-pressed', String(on));
    $('#cpGo').disabled = on; $('#cpPause').disabled = !on; $('#cpStop').disabled = mode === 'idle';
    $('#cpLang').disabled = false; $('#cpStage').dataset.mode = mode;
  }
  function endRec() { wantOn = false; if (rec) { const r = rec; rec = null; try { r.onstart = r.onresult = r.onerror = r.onend = null; r.stop(); } catch { /* not running */ } } }
  function stopCaptions(msg, keepState) { endRec(); paused = false; quickEnds = 0; setCpUi('idle'); $('#cpLive').textContent = ''; cpEmpty(); cpStatus(msg || t('cp_idle2'), keepState || 'idle'); }
  function pauseCaptions() { if (!wantOn) return; endRec(); paused = true; $('#cpLive').textContent = ''; setCpUi('paused'); cpStatus(t('cp2_paused'), 'paused'); $('#cpGo').focus(); }
  function startCaptions() {
    if (!SR) { cpStatus(t('cp_na'), 'error'); return; }
    endRec(); const resumed = paused; paused = false; wantOn = true; quickEnds = 0;
    setCpUi('starting'); cpStatus(t('cp_ask'), 'starting');
    IA.stopCommands(); IA.stopSpeaking();
    const r = new SR(); rec = r; r.lang = $('#cpLang').value; r.continuous = true; r.interimResults = true;
    r.onstart = () => { lastStart = Date.now(); setCpUi('listening'); cpStatus(t('cp_listening', { lang: cpLangName() }), 'listening'); };
    r.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const res = ev.results[i]; if (res.isFinal) { const tx = res[0].transcript.trim(); if (tx) addLine(tx); } else interim += res[0].transcript; }
      $('#cpLive').textContent = interim; cpEmpty(); cpScroll(); quickEnds = 0;
    };
    r.onerror = (ev) => {
      if (rec !== r) return;
      if (ev.error === 'no-speech') { cpStatus(t('cp_nospeech'), 'listening'); return; }
      if (ev.error === 'aborted') return;
      if (ev.error === 'not-allowed') return stopCaptions(t('cp_denied'), 'error');
      if (ev.error === 'service-not-allowed') return stopCaptions(t('cp2_svc'), 'error');
      if (ev.error === 'audio-capture') return stopCaptions(t('cp2_no_mic'), 'error');
      if (ev.error === 'language-not-supported') return stopCaptions(t('cp2_lang_na', { lang: cpLangName() }), 'error');
      if (ev.error === 'network') return stopCaptions(t('cp_net'), 'error');
      stopCaptions(t('cp_error', { e: ev.error }), 'error');
    };
    // Browsers end a session after a while or after silence, so listening is started again until the person stops it.
    r.onend = () => {
      if (!(wantOn && rec === r)) return;
      quickEnds = Date.now() - lastStart < 1500 ? quickEnds + 1 : 0;
      if (quickEnds >= 5) return stopCaptions(t('cp2_busy'), 'error');
      setTimeout(() => { if (wantOn && rec === r) { try { r.start(); } catch { /* ignore */ } } }, 250);
    };
    try { r.start(); } catch { stopCaptions(t('cp_na'), 'error'); return; }
    if (resumed) $('#cpPause').focus();
  }
  function applyCpUi() {
    const sz = cpSizes.includes(cpUi.size) ? cpUi.size : 'm'; $('#cpStage').dataset.size = sz;
    $$('.cp-size').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === sz)));
    $('#cpHc').checked = !!cpUi.hc; $('#cpStage').dataset.hc = cpUi.hc ? 'on' : 'off';
  }
  function renderCaptions() {
    applyCpUi(); cpEmpty();
    if (!SR) { cpStatus(t('cp_na'), 'error'); $('#cpGo').disabled = true; }
    const s = ld().saved;
    $('#cpSaved').innerHTML = s.length ? s.map((x) => { const n = String(x.text).split('\n').length; return `<li><details><summary><span class="meta">${esc(when(x.at))}${x.lang ? ' - ' + esc(x.lang) : ''}</span> <span class="meta">${esc(t('cp2_lines', { n }))}</span></summary><p class="pre">${esc(x.text)}</p></details>
      <span class="btn-row"><button type="button" class="btn ghost" data-dlcp="${esc(x.id)}">${esc(t('cp2_dl'))}<span class="sr"> ${esc(when(x.at))}</span></button><button type="button" class="btn ghost" data-delcp="${esc(x.id)}">${esc(t('pl_del'))}<span class="sr"> ${esc(when(x.at))}</span></button></span></li>`; }).join('') : `<li class="cp-none">${esc(t('cp_none_saved'))}</li>`;
  }
  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  const dayStamp = (d) => d.toISOString().slice(0, 10);
  $('#cpGo').onclick = startCaptions;
  $('#cpPause').onclick = pauseCaptions;
  $('#cpStop').onclick = () => { if (!rec && !paused) return; stopCaptions(t('cp2_stopped_kept')); $('#cpGo').focus(); };
  $$('.cp-size').forEach((b) => { b.onclick = () => { cpUi.size = b.dataset.size; cpSaveUi(); applyCpUi(); cpScroll(); }; });
  $('#cpHc').onchange = () => { cpUi.hc = $('#cpHc').checked; cpSaveUi(); applyCpUi(); };
  $('#cpLang').onchange = () => { if (wantOn) startCaptions(); };
  $('#cpCopy').onclick = async () => { const x = logText(); if (!x) { toast(t('cp_empty')); return; } try { await navigator.clipboard.writeText(x); toast(t('cp_copied')); } catch { toast(t('cp2_copy_fail')); } };
  $('#cpDl').onclick = () => {
    const x = logText(); if (!x) { toast(t('cp_empty')); return; }
    const d = new Date(), head = `${t('cp2_hdr')}\n${when(d.toISOString())} - ${cpLangName()}\n\n`;
    download(`live-captions-${dayStamp(d)}.txt`, head + lines.map((l) => `[${stamp(new Date(l.at))}] ${l.text}`).join('\n') + '\n');
  };
  $('#cpSave').onclick = () => { const x = logText(); if (!x) { toast(t('cp_empty')); return; } update((s) => { s.saved.unshift({ id: uid(), at: new Date().toISOString(), text: x, lang: cpLangName() }); s.saved = s.saved.slice(0, 20); }); renderCaptions(); toast(t('cp_saved_ok')); };
  $('#cpClear').onclick = async () => {
    if (!lines.length && !$('#cpLive').textContent) { toast(t('cp_empty')); return; }
    if (!(await confirmDlg(t('cp2_clear_q')))) { $('#cpClear').focus(); return; }
    lines = []; $('#cpLines').innerHTML = ''; $('#cpLive').textContent = ''; cpEmpty(); toast(t('cp_cleared')); $('#cpClear').focus();
  };
  $('#cpSaved').onclick = async (e) => {
    const d = e.target.closest('[data-dlcp]'), b = e.target.closest('[data-delcp]');
    if (d) { const x = ld().saved.find((y) => y.id === d.dataset.dlcp); if (x) download(`live-captions-${dayStamp(new Date(x.at))}.txt`, `${t('cp2_hdr')}\n${when(x.at)}${x.lang ? ' - ' + x.lang : ''}\n\n${x.text}\n`); }
    if (b && (await confirmDlg(t('cp2_del_q')))) { update((s) => { s.saved = s.saved.filter((x) => x.id !== b.dataset.delcp); }); renderCaptions(); toast(t('cp2_deleted')); $('#cpSavedH').focus(); }
  };
  document.addEventListener('ia:lang', () => { if (!$('#view-captions').hidden) { renderCaptions(); setCpUi(wantOn ? 'listening' : paused ? 'paused' : 'idle'); } });

  /* ================= feedback ================= */
  /* the Feedback and Support page itself lives in support.js */

  /* ================= admin: feedback, users, directory content ================= */
  async function renderAdminExtra() {
    if (!(IA.user && IA.user.isAdmin)) return;
    try {
      const f = await api('/feedback/admin/list');
      $('#admFeedback').innerHTML = f.feedback.length ? f.feedback.map((x) => `<li><p><strong>${esc(t('adm_cat_' + x.category))}</strong>${x.rating ? ' - ' + esc(t('adm_rating', { n: x.rating })) : ''} <span class="meta">${esc(when(x.created_at))} - ${esc(x.contact || t('adm_anon'))}${x.reference ? ' - ' + esc(x.reference) : ''}</span></p><p class="pre">${esc(x.message)}</p>${(x.notes || []).map((n) => `<p class="pre meta">+ ${esc(n.body)}</p>`).join('')}
        ${x.has_shot ? `<button type="button" class="btn ghost" data-shot="${x.id}">${esc(t('adm_shot'))}</button>` : ''}
        <div class="field"><label for="afb${x.id}">${esc(t('adm_fb_status'))}</label><select id="afb${x.id}" data-fbid="${x.id}">${['new', 'under_review', 'in_progress', 'resolved', 'dismissed'].map((v) => `<option value="${v}" ${x.status === v ? 'selected' : ''}>${esc(t('adm_fb_s_' + v))}</option>`).join('')}</select></div></li>`).join('') : `<li>${esc(t('adm_fb_none'))}</li>`;
      const u = await api('/admin/users');
      $('#admUsers').innerHTML = u.users.length ? u.users.map((x) => `<li><span><strong>${esc(x.name)}</strong> ${esc(x.email)} <span class="meta">${esc(when(x.created_at))}${x.isAdmin ? ' - ' + esc(t('adm_admin_tag')) : ''}</span></span> ${x.isAdmin || (IA.user && IA.user.id === x.id) ? '' : `<button type="button" class="btn ghost" data-deluser="${x.id}">${esc(t('adm_u_del'))}<span class="sr"> ${esc(x.email)}</span></button>`}</li>`).join('') : `<li>${esc(t('adm_u_none'))}</li>`;
      const r = await api('/admin/resources'); admRes = r.resources; drawRes();
    } catch (e) { $('#admFeedback').innerHTML = `<li>${esc(e.message)}</li>`; }
  }
  let admRes = [];
  function drawRes() {
    const q = $('#admResQ').value.trim().toLowerCase(), rows = admRes.filter((x) => !q || x.title.toLowerCase().includes(q)).slice(0, 40);
    $('#admRes').innerHTML = rows.map((x) => `<li><span><strong>${esc(x.title)}</strong> - ${esc(x.provider)} <span class="meta">${x.verified_on ? esc(t('adm_verified')) + ' ' + esc(String(x.verified_on).slice(0, 10)) : esc(t('adm_unverified'))}</span></span>
      <span class="btn-row"><button type="button" class="btn ghost" data-verify="${x.id}">${esc(t('adm_verify'))}<span class="sr"> ${esc(x.title)}</span></button><button type="button" class="btn ghost" data-delres="${x.id}">${esc(t('adm_res_del'))}<span class="sr"> ${esc(x.title)}</span></button></span></li>`).join('');
  }
  $('#admResQ').oninput = drawRes;
  $('#admFeedback').addEventListener('change', async (e) => { const id = e.target.dataset.fbid; if (!id) return; try { await api('/feedback/admin/' + id, { method: 'PATCH', body: { status: e.target.value } }); toast(t('adm_saved_ok')); } catch (err) { toast(err.message); } });
  $('#admFeedback').addEventListener('click', async (e) => { const b = e.target.closest('[data-shot]'); if (!b) return; try { const r = await api('/feedback/admin/' + b.dataset.shot + '/screenshot'); showDlg(`<img class="shot" alt="${esc(t('adm_shot'))}" src="${r.image.replace(/"/g, '')}" />`, t('adm_shot')); } catch (err) { toast(err.message); } });
  $('#admUsers').addEventListener('click', async (e) => { const b = e.target.closest('[data-deluser]'); if (!b || !(await confirmDlg(t('adm_u_confirm')))) return; try { await api('/admin/users/' + b.dataset.deluser, { method: 'DELETE' }); toast(t('adm_u_gone')); renderAdminExtra(); } catch (err) { toast(err.message); } });
  $('#admRes').addEventListener('click', async (e) => {
    const v = e.target.closest('[data-verify]'), d = e.target.closest('[data-delres]');
    try {
      if (v) { await api('/admin/resources/' + v.dataset.verify + '/verify', { method: 'POST' }); toast(t('adm_res_ok')); renderAdminExtra(); }
      if (d && (await confirmDlg(t('adm_res_confirm')))) { await api('/admin/resources/' + d.dataset.delres, { method: 'DELETE' }); toast(t('adm_res_gone')); renderAdminExtra(); }
    } catch (err) { toast(err.message); }
  });

  /* ================= wiring ================= */
  const leave = (v) => { if (v !== 'captions' && (wantOn || paused)) stopCaptions(); };
  const onView = (v) => {
    leave(v);
    if (v === 'living') renderLiving();
    if (v === 'captions') renderCaptions();
    if (v === 'admin') renderAdminExtra();
  };
  document.addEventListener('ia:view', (e) => onView(e.detail));
  document.addEventListener('ia:auth', () => { if (IA.view === 'admin') renderAdminExtra(); });
  document.addEventListener('ia:lang', () => { onView(IA.view); if (guide) showStep(); });
  onView(IA.view);
})();
