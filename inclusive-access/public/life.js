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

  /* ================= visual alert system (used by planner reminders, emergency flash and the sound watcher) ================= */
  const alertCfg = () => ({ ...DEF.alert, ...ld().alert });
  let overlay, bar, flashEnd;
  function ensureAlertUi() {
    if (overlay) return;
    overlay = document.createElement('div'); overlay.className = 'alert-flash'; overlay.setAttribute('aria-hidden', 'true'); document.body.appendChild(overlay);
    bar = document.createElement('div'); bar.className = 'alert-bar'; bar.setAttribute('role', 'alert'); bar.hidden = true;
    bar.innerHTML = '<span class="msg"></span> <button type="button" class="btn solid"></button>'; document.body.appendChild(bar);
    bar.querySelector('button').onclick = () => { bar.hidden = true; stopFlash(); };
  }
  function stopFlash() { if (overlay) { overlay.className = 'alert-flash'; overlay.style.animation = ''; } clearTimeout(flashEnd); }
  function alertUser(msg, { force = false } = {}) {
    ensureAlertUi(); const a = alertCfg();
    bar.querySelector('.msg').textContent = msg; bar.querySelector('button').textContent = t('al_banner_close'); bar.hidden = false;
    stopFlash();
    const reduce = IA.prefs.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (a.flash || force) {
      overlay.classList.add('c-' + a.color);
      const secs = Math.min(15, Math.max(2, Number(a.secs) || 5)), rate = Number(a.rate) === 2 ? 2 : 1; // never faster than 2 flashes a second
      if (reduce) overlay.classList.add('steady');
      else { overlay.style.animation = `aflash ${1 / rate}s steps(1) ${secs * rate}`; overlay.classList.add('on'); }
      flashEnd = setTimeout(stopFlash, secs * 1000 + 100);
    }
    if (a.vibrate && navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 600]);
    if (a.speak) IA.speak(msg, '');
  }
  IA.alertUser = alertUser;

  /* ================= emergency centre ================= */
  const HELP = [['112', 'em_help_112', 'tel:112'], ['102', 'em_help_102', 'tel:102'], ['1098', 'em_help_1098', 'tel:1098'], ['181', 'em_help_181', 'tel:181'], ['9415578606', 'em_help_dis', 'tel:9415578606']];
  const PRESETS = [
    ['🆘', 'I need help.', 'எனக்கு உதவி தேவை.'], ['👪', 'Please contact my family.', 'தயவுசெய்து என் குடும்பத்தினரைத் தொடர்பு கொள்ளுங்கள்.'],
    ['🏥', 'I need medical assistance.', 'எனக்கு மருத்துவ உதவி தேவை.'], ['🤐', 'I cannot speak. Please read this.', 'என்னால் பேச முடியாது. தயவுசெய்து இதைப் படியுங்கள்.'],
    ['🛡️', 'Please help me reach a safe place.', 'என்னைப் பாதுகாப்பான இடத்திற்குச் செல்ல உதவுங்கள்.'], ['📍', 'I am lost. Please help me.', 'நான் வழி தவறிவிட்டேன். தயவுசெய்து உதவுங்கள்.'],
    ['🦻', 'I cannot hear. Please write or show me.', 'என்னால் கேட்க முடியாது. தயவுசெய்து எழுதிக் காட்டுங்கள்.'], ['🦯', 'I cannot see. Please guide me.', 'என்னால் பார்க்க முடியாது. தயவுசெய்து வழிகாட்டுங்கள்.']
  ];
  let emSel = null; // {en, ta}
  const emLang = () => ($('input[name=emLang]:checked') || {}).value || 'en';
  const emText = () => (emSel ? (emLang() === 'ta' && emSel.ta ? emSel.ta : emSel.en) : '');
  const emLangCode = () => (emLang() === 'ta' && emSel && emSel.ta ? 'ta' : 'en');
  function renderEmergency() {
    $('#emHelp').innerHTML = HELP.map(([n, k, h]) => `<li><a href="${h}"><strong>${esc(n)}</strong></a> - ${esc(t(k))}</li>`).join('');
    $('#emSrc').innerHTML = t('em_src', { a: '<a href="https://india.gov.in/directory/helpline" target="_blank" rel="noopener">india.gov.in</a>', b: '<a href="https://112.gov.in/about" target="_blank" rel="noopener">112.gov.in</a>' }) + ' <a href="https://depwd.gov.in/en/others-helplines/" target="_blank" rel="noopener">depwd.gov.in</a>';
    const all = [...PRESETS.map(([i, en, ta]) => ({ icon: i, en, ta })), ...ld().msgs.map((m) => ({ icon: '💬', en: m.en, ta: m.ta, id: m.id }))];
    if (emSel && !all.includes(emSel)) emSel = all.find((x) => x.en === emSel.en) || null; // cards are rebuilt on every render
    $('#emCards').innerHTML = all.map((m, i) => `<button type="button" class="aac-card" data-i="${i}" aria-pressed="${emSel === m}"><span class="ic-big" aria-hidden="true">${m.icon}</span><span>${esc(emLang() === 'ta' && m.ta ? m.ta : m.en)}</span></button>`).join('');
    $('#emCards').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { emSel = all[i]; renderEmergency(); showSel(); }; });
    showSel();
    const s = ld();
    $('#emContact').innerHTML = s.contacts.length ? s.contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.phone)})</option>`).join('') : `<option value="">${esc(t('em_none_contacts'))}</option>`;
    $('#emConList').innerHTML = s.contacts.length ? s.contacts.map((c) => `<li><span><strong>${esc(c.name)}</strong> ${esc(c.phone)}</span> <button type="button" class="btn ghost" data-del="${esc(c.id)}">${esc(t('em_remove'))}<span class="sr"> ${esc(c.name)}</span></button></li>`).join('') : `<li>${esc(t('em_none_contacts'))}</li>`;
    $('#emMyList').innerHTML = s.msgs.length ? s.msgs.map((m) => `<li><span>${esc(m.en)}${m.ta ? ' / ' + esc(m.ta) : ''}</span> <button type="button" class="btn ghost" data-delm="${esc(m.id)}">${esc(t('em_edit'))}<span class="sr"> ${esc(m.en)}</span></button></li>`).join('') : `<li>${esc(t('em_my_none'))}</li>`;
  }
  function showSel() { const el = $('#emShow'); el.textContent = emSel ? emText() : t('em_pick'); el.classList.toggle('has', !!emSel); if (emSel) el.lang = emLangCode(); }
  const needSel = () => { if (!emSel) { toast(t('em_pick')); $('#emCards button').focus(); return false; } return true; };
  document.addEventListener('change', (e) => { if (e.target.name === 'emLang' && IA.view === 'emergency') renderEmergency(); });
  $('#emSpeak').onclick = () => { if (needSel()) IA.speak(emText(), t('nav_emergency'), emLangCode()); };
  $('#emCopy').onclick = async () => { if (!needSel()) return; try { await navigator.clipboard.writeText(emText()); toast(t('em_copied')); } catch { toast(emText()); } };
  $('#emFlash').onclick = () => { if (needSel()) alertUser(emText(), { force: true }); };
  $('#emFull').onclick = () => { if (!needSel()) return; const d = showDlg(`<p class="em-huge" lang="${emLangCode()}">${esc(emText())}</p>`, t('em_flashing')); d.classList.add('em-dlg'); };
  $('#emConForm').onsubmit = (e) => {
    e.preventDefault(); const name = $('#emConName').value.trim(), phone = $('#emConPhone').value.trim();
    if (!name || !/^\+?[0-9 ()-]{7,18}$/.test(phone)) { toast(t('em_phone_bad')); $('#emConPhone').focus(); return; }
    const s = ld(); if (s.contacts.length >= 10) { toast(t('em_max')); return; }
    update((x) => x.contacts.push({ id: uid(), name: name.slice(0, 60), phone })); $('#emConForm').reset(); renderEmergency(); toast(t('em_added'));
  };
  $('#emConList').onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) { update((x) => { x.contacts = x.contacts.filter((c) => c.id !== b.dataset.del); }); renderEmergency(); toast(t('em_removed')); } };
  $('#emMyForm').onsubmit = (e) => {
    e.preventDefault(); const en = $('#emMyEn').value.trim(), ta = $('#emMyTa').value.trim(); if (!en) return;
    if (ld().msgs.length >= 20) { toast(t('em_max')); return; }
    update((x) => x.msgs.push({ id: uid(), en: en.slice(0, 200), ta: ta.slice(0, 200) })); $('#emMyForm').reset(); renderEmergency(); toast(t('em_added'));
  };
  $('#emMyList').onclick = (e) => { const b = e.target.closest('[data-delm]'); if (b) { update((x) => { x.msgs = x.msgs.filter((m) => m.id !== b.dataset.delm); }); emSel = null; renderEmergency(); toast(t('em_removed')); } };
  const here = () => new Promise((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition((p) => ok(p.coords), () => ok(null), { timeout: 10000, maximumAge: 60000 }); });
  async function buildShare() {
    if (!needSel()) return null;
    const c = ld().contacts.find((x) => x.id === $('#emContact').value);
    let body = emText();
    if ($('#emLoc').checked) {
      $('#emShareStatus').textContent = t('em_loc_ask'); const p = await here();
      if (p) body += '\n' + t('em_loc_text', { url: `https://www.openstreetmap.org/?mlat=${p.latitude.toFixed(5)}&mlon=${p.longitude.toFixed(5)}#map=17/${p.latitude.toFixed(5)}/${p.longitude.toFixed(5)}` });
      else $('#emShareStatus').textContent = t('em_loc_fail');
    }
    return { c, body };
  }
  async function shareVia(kind) {
    if (!needSel()) return;
    if (kind !== 'native' && !ld().contacts.find((x) => x.id === $('#emContact').value)) { $('#emShareStatus').textContent = t('em_no_contact'); $('#emConName').focus(); return; }
    const c = ld().contacts.find((x) => x.id === $('#emContact').value);
    const ok = await confirmDlg(kind === 'native' ? t('em_confirm', { name: '…' }) : t('em_confirm', { name: c.name })); if (!ok) return;
    const r = await buildShare(); if (!r) return;
    if (kind === 'native') { if (navigator.share) { try { await navigator.share({ title: t('em_shared_title'), text: r.body }); } catch { /* cancelled */ } } else { try { await navigator.clipboard.writeText(r.body); toast(t('em_copied')); } catch { toast(r.body); } } return; }
    const digits = r.c.phone.replace(/[^\d+]/g, '');
    const url = kind === 'sms' ? `sms:${digits}?body=${encodeURIComponent(r.body)}` : `https://wa.me/${(digits.replace(/^\+/, '').length === 10 ? '91' : '') + digits.replace(/^\+/, '')}?text=${encodeURIComponent(r.body)}`;
    $('#emShareStatus').textContent = t('em_opened');
    if (kind === 'sms') location.href = url; else window.open(url, '_blank', 'noopener');
  }
  $('#emSms').onclick = () => shareVia('sms'); $('#emWa').onclick = () => shareVia('wa'); $('#emNative').onclick = () => shareVia('native');

  /* ================= daily planner ================= */
  const ICONS = [['🌅', 'Wake up'], ['🪥', 'Brush teeth'], ['🚿', 'Wash'], ['👕', 'Get dressed'], ['🍚', 'Eat'], ['💊', 'Take medicine'], ['🚌', 'Travel'], ['📚', 'Study'], ['🧹', 'Clean'], ['🛒', 'Shop'], ['📞', 'Call someone'], ['😴', 'Sleep'], ['⭐', 'Other']];
  const visible = (s) => s.tasks.filter((k) => k.repeat === 'daily' || k.date === day());
  function renderPlanner() {
    const s = ld(), today = day(); const list = visible(s).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    $('#plDate').textContent = new Date().toLocaleDateString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    if (!$('#plIcon').options.length) $('#plIcon').innerHTML = ICONS.map(([i, l]) => `<option value="${i}">${i} ${l}</option>`).join('');
    const done = list.filter((k) => (k.done || {})[today]).length;
    $('#plBar').style.width = list.length ? Math.round(done / list.length * 100) + '%' : '0%';
    $('#plProg').textContent = !list.length ? '' : done === list.length ? t('pl_all_done') : t('pl_done_n', { d: done, n: list.length });
    $('#plList').innerHTML = list.length ? list.map((k) => { const d = (k.done || {})[today];
      return `<li class="task ${d ? 'is-done' : ''}"><button type="button" class="task-tick" data-tick="${esc(k.id)}" aria-pressed="${!!d}"><span class="ic-big" aria-hidden="true">${esc(k.icon)}</span><span class="task-t">${esc(k.title)}${k.time ? ` <span class="meta">${esc(k.time)}</span>` : ''}</span><span class="task-s">${d ? '✔ ' + esc(t('pl_tick')) : ''}</span></button><button type="button" class="btn ghost" data-deltask="${esc(k.id)}">${esc(t('pl_del'))}<span class="sr"> ${esc(k.title)}</span></button></li>`; }).join('') : `<li class="empty">${esc(t('pl_none'))}</li>`;
  }
  $('#plList').onclick = (e) => {
    const tk = e.target.closest('[data-tick]'), dl = e.target.closest('[data-deltask]');
    if (tk) { update((s) => { const k = s.tasks.find((x) => x.id === tk.dataset.tick); if (k) { k.done = k.done || {}; k.done[day()] = !k.done[day()]; } }); renderPlanner(); const n = $(`[data-tick="${tk.dataset.tick}"]`); if (n) n.focus(); }
    if (dl) { update((s) => { s.tasks = s.tasks.filter((x) => x.id !== dl.dataset.deltask); }); renderPlanner(); toast(t('pl_deleted')); }
  };
  const addTask = (s, k) => { if (!s.tasks.some((x) => x.title === k.title && x.repeat === k.repeat)) s.tasks.push({ id: uid(), done: {}, date: day(), ...k }); };
  $('#plForm').onsubmit = (e) => {
    e.preventDefault(); const title = $('#plTitle').value.trim(); if (!title) return;
    if (ld().tasks.length >= 80) { toast(t('em_max')); return; }
    update((s) => addTask(s, { title: title.slice(0, 80), icon: $('#plIcon').value, time: $('#plTime').value, repeat: $('#plRepeat').value }));
    $('#plForm').reset(); renderPlanner(); toast(t('pl_added')); $('#plTitle').focus();
  };
  $('#plTemplate').onclick = () => { update((s) => [['🌅', 'Wake up', '07:00'], ['🪥', 'Brush teeth', ''], ['🚿', 'Wash face', ''], ['👕', 'Get dressed', ''], ['🍚', 'Eat breakfast', '']].forEach(([icon, title, time]) => addTask(s, { icon, title, time, repeat: 'daily' }))); renderPlanner(); toast(t('pl_tpl_added')); };
  $('#plNotify').onclick = async () => {
    if (!('Notification' in window)) { $('#plNote').textContent = t('pl_notif_na'); return; }
    const r = await Notification.requestPermission(); $('#plNote').textContent = r === 'granted' ? t('pl_notif_on') : t('pl_notif_off');
  };
  // Reminders only run while the page is open
  const fired = new Set();
  function checkReminders() {
    const now = new Date(), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, today = day();
    visible(ld()).forEach((k) => {
      if (!k.time || k.time !== hm || (k.done || {})[today] || fired.has(today + k.id)) return;
      fired.add(today + k.id); const msg = t('pl_reminder', { t: k.title });
      alertUser(msg);
      if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(msg); } catch { /* ignore */ } }
    });
  }
  setInterval(checkReminders, 15000); IA.checkReminders = checkReminders;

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

  /* ================= visual alerts settings + loud sound watcher ================= */
  function renderAlerts() {
    const a = alertCfg();
    $('#alFlash').checked = !!a.flash; $('#alColor').value = a.color; $('#alRate').value = String(a.rate); $('#alSecs').value = a.secs; $('#alVib').checked = !!a.vibrate; $('#alSpeak').checked = !!a.speak;
    $('#alStatus').textContent = (IA.prefs.reduceMotion ? t('al_reduced') + ' ' : '') + (navigator.vibrate ? '' : t('al_vib_na'));
  }
  const readAlerts = () => ({ flash: $('#alFlash').checked, color: $('#alColor').value, rate: Number($('#alRate').value), secs: Math.min(15, Math.max(2, Number($('#alSecs').value) || 5)), vibrate: $('#alVib').checked, speak: $('#alSpeak').checked });
  ['alFlash', 'alColor', 'alRate', 'alSecs', 'alVib', 'alSpeak'].forEach((id) => { $('#' + id).addEventListener('change', () => { update((s) => { s.alert = readAlerts(); }); $('#alStatus').textContent = t('al_saved'); }); });
  $('#alTest').onclick = () => { update((s) => { s.alert = readAlerts(); }); alertUser(t('al_test_msg')); setTimeout(() => { $('#alStatus').textContent = t('al_test_done'); }, 600); };
  let mic = null;
  async function stopMic() { if (!mic) return; mic.stream.getTracks().forEach((x) => x.stop()); cancelAnimationFrame(mic.raf); try { await mic.ctx.close(); } catch { /* closed */ } mic = null; $('#alLevel').style.width = '0%'; $('#alMic').textContent = t('al_mic_on'); $('#alSndStatus').textContent = t('al_off'); }
  $('#alMic').onclick = async () => {
    if (mic) return stopMic();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#alSndStatus').textContent = t('al_nomic'); return; }
    try {
      $('#alSndStatus').textContent = t('cp_ask'); const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx(), an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize); mic = { stream, ctx, raf: 0, last: 0 };
      const tick = () => { an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) { const d = (v - 128) / 128; sum += d * d; } const lvl = Math.min(100, Math.round(Math.sqrt(sum / buf.length) * 300));
        $('#alLevel').style.width = lvl + '%'; if (lvl >= Number($('#alThr').value) && Date.now() - mic.last > 6000) { mic.last = Date.now(); alertUser(t('al_loud')); }
        mic.raf = requestAnimationFrame(tick); };
      tick(); $('#alMic').textContent = t('al_mic_off'); $('#alSndStatus').textContent = t('al_listening');
    } catch (e) { $('#alSndStatus').textContent = e && e.name === 'NotAllowedError' ? t('al_denied') : t('al_nomic'); }
  };

  /* ================= live captions ================= */
  let rec = null, wantOn = false;
  const logText = () => $$('#cpLog li').map((li) => li.querySelector('.cp-text').textContent).join('\n');
  function addLine(text) { const li = document.createElement('li'); li.innerHTML = `<span class="meta">${esc(new Date().toLocaleTimeString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN'))}</span> <span class="cp-text"></span>`; li.querySelector('.cp-text').textContent = text; $('#cpLog').appendChild(li); li.scrollIntoView({ block: 'nearest' }); }
  function setCpUi(on) { $('#cpGoTxt').textContent = t(on ? 'cp_stop' : 'cp_start'); $('#cpGo').setAttribute('aria-pressed', String(on)); }
  function stopCaptions(msg) { wantOn = false; if (rec) { try { rec.stop(); } catch { /* not running */ } } rec = null; setCpUi(false); $('#cpLive').textContent = ''; $('#cpStatus').textContent = msg || t('cp_idle2'); }
  function startCaptions() {
    if (!SR) { $('#cpStatus').textContent = t('cp_na'); return; }
    const lang = $('#cpLang').value; wantOn = true; $('#cpStatus').textContent = t('cp_ask');
    const r = new SR(); rec = r; r.lang = lang; r.continuous = true; r.interimResults = true;
    r.onstart = () => { setCpUi(true); $('#cpStatus').textContent = t('cp_listening', { lang: $('#cpLang').selectedOptions[0].textContent }); };
    r.onresult = (ev) => { let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const res = ev.results[i]; if (res.isFinal) { const tx = res[0].transcript.trim(); if (tx) addLine(tx); } else interim += res[0].transcript; } $('#cpLive').textContent = interim; };
    r.onerror = (ev) => {
      if (ev.error === 'no-speech') { $('#cpStatus').textContent = t('cp_nospeech'); return; }
      if (ev.error === 'aborted') return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') return stopCaptions(t('cp_denied'));
      if (ev.error === 'network') return stopCaptions(t('cp_net'));
      stopCaptions(t('cp_error', { e: ev.error }));
    };
    r.onend = () => { if (wantOn && rec === r) { setTimeout(() => { if (wantOn && rec === r) { try { r.start(); } catch { /* ignore */ } } }, 250); } };
    try { r.start(); } catch { stopCaptions(t('cp_na')); }
  }
  function renderCaptions() {
    if (!SR) $('#cpStatus').textContent = t('cp_na');
    const sizeNow = Number($('#cpSize').value); $('#cpLive').style.fontSize = $('#cpLog').style.fontSize = sizeNow + 'rem';
    const s = ld().saved;
    $('#cpSaved').innerHTML = s.length ? s.map((x) => `<li><span class="meta">${esc(when(x.at))}</span><p class="pre">${esc(x.text)}</p> <button type="button" class="btn ghost" data-delcp="${esc(x.id)}">${esc(t('pl_del'))}</button></li>`).join('') : `<li>${esc(t('cp_none_saved'))}</li>`;
  }
  $('#cpGo').onclick = () => (wantOn ? stopCaptions() : startCaptions());
  $('#cpSize').oninput = renderCaptions;
  $('#cpLang').onchange = () => { if (wantOn) { stopCaptions(); startCaptions(); } };
  $('#cpCopy').onclick = async () => { const x = logText(); if (!x) { toast(t('cp_empty')); return; } try { await navigator.clipboard.writeText(x); toast(t('cp_copied')); } catch { toast(x); } };
  $('#cpDl').onclick = () => { const x = logText(); if (!x) { toast(t('cp_empty')); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([x + '\n'], { type: 'text/plain;charset=utf-8' })); a.download = 'transcript.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#cpSave').onclick = () => { const x = logText(); if (!x) { toast(t('cp_empty')); return; } update((s) => { s.saved.unshift({ id: uid(), at: new Date().toISOString(), text: x }); s.saved = s.saved.slice(0, 20); }); renderCaptions(); toast(t('cp_saved_ok')); };
  $('#cpClear').onclick = () => { $('#cpLog').innerHTML = ''; $('#cpLive').textContent = ''; toast(t('cp_cleared')); };
  $('#cpSaved').onclick = (e) => { const b = e.target.closest('[data-delcp]'); if (b) { update((s) => { s.saved = s.saved.filter((x) => x.id !== b.dataset.delcp); }); renderCaptions(); } };

  /* ================= feedback ================= */
  function fileToDataUrl(file) {
    return new Promise((ok, bad) => {
      const fr = new FileReader(); fr.onerror = () => bad(new Error(t('fb2_type')));
      fr.onload = () => {
        if (file.size <= 900 * 1024) return ok(fr.result);
        const img = new Image(); img.onerror = () => bad(new Error(t('fb2_type')));
        img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', 0.8); u.length * 0.75 > 1.1 * 1024 * 1024 ? bad(new Error(t('fb2_big'))) : ok(u); };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  $('#fb2Form').onsubmit = async (e) => {
    e.preventDefault(); const btn = $('#fb2Send'); busy(btn, true); $('#fb2Status').textContent = t('fb2_sending');
    try {
      const f = $('#fb2Shot').files[0]; let screenshot;
      if (f) { if (!/^image\/(png|jpeg|webp)$/.test(f.type)) throw new Error(t('fb2_type')); screenshot = await fileToDataUrl(f); }
      const rate = ($('input[name=fb2Rate]:checked') || {}).value;
      await api('/feedback', { method: 'POST', body: { category: $('#fb2Cat').value, message: $('#fb2Msg').value, contact: $('#fb2Contact').value, anonymous: $('#fb2Anon').checked, rating: rate ? Number(rate) : null, screenshot } });
      $('#fb2Status').textContent = t('fb2_thanks'); $('#fb2Form').reset();
    } catch (err) { $('#fb2Status').textContent = err.message; }
    finally { busy(btn, false); }
  };

  /* ================= admin: feedback, users, directory content ================= */
  async function renderAdminExtra() {
    if (!(IA.user && IA.user.isAdmin)) return;
    try {
      const f = await api('/feedback/admin/list');
      $('#admFeedback').innerHTML = f.feedback.length ? f.feedback.map((x) => `<li><p><strong>${esc(t('adm_cat_' + x.category))}</strong>${x.rating ? ' - ' + esc(t('adm_rating', { n: x.rating })) : ''} <span class="meta">${esc(when(x.created_at))} - ${esc(x.contact || t('adm_anon'))}</span></p><p class="pre">${esc(x.message)}</p>
        ${x.has_shot ? `<button type="button" class="btn ghost" data-shot="${x.id}">${esc(t('adm_shot'))}</button>` : ''}
        <div class="field"><label for="afb${x.id}">${esc(t('adm_fb_status'))}</label><select id="afb${x.id}" data-fbid="${x.id}">${['new', 'in_progress', 'resolved', 'dismissed'].map((v) => `<option value="${v}" ${x.status === v ? 'selected' : ''}>${esc(t('adm_fb_s_' + v))}</option>`).join('')}</select></div></li>`).join('') : `<li>${esc(t('adm_fb_none'))}</li>`;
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

  /* ================= collapsible sidebar (240px open, 72px collapsed) ================= */
  const root = document.documentElement, navBtn = $('#navCollapse');
  function setMini(on) {
    on ? root.setAttribute('data-nav', 'mini') : root.removeAttribute('data-nav'); store.set('ia_nav', on ? 'mini' : 'open');
    navBtn.setAttribute('aria-pressed', String(on)); navBtn.setAttribute('aria-label', t(on ? 'nav_expand' : 'nav_collapse'));
    $$('#siteNav a').forEach((a) => { const s = a.querySelector('span'); if (s) { on ? a.setAttribute('title', s.textContent) : a.removeAttribute('title'); } });
  }
  navBtn.onclick = () => setMini(root.getAttribute('data-nav') !== 'mini');
  setMini(store.get('ia_nav', 'open') === 'mini');

  /* ================= wiring ================= */
  const leave = (v) => { if (v !== 'captions' && wantOn) stopCaptions(); if (v !== 'alerts') stopMic(); };
  const onView = (v) => {
    leave(v);
    if (v === 'emergency') renderEmergency();
    if (v === 'planner') renderPlanner();
    if (v === 'living') renderLiving();
    if (v === 'alerts') renderAlerts();
    if (v === 'captions') renderCaptions();
    if (v === 'admin') renderAdminExtra();
  };
  document.addEventListener('ia:view', (e) => onView(e.detail));
  document.addEventListener('ia:auth', () => { if (IA.view === 'admin') renderAdminExtra(); });
  document.addEventListener('ia:lang', () => { onView(IA.view); setMini(root.getAttribute('data-nav') === 'mini'); if (guide) showStep(); });
  onView(IA.view);
})();
