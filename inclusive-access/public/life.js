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
  const DEF = { contacts: [], msgs: [], tasks: [], fired: {}, shop: [], guides: [], routine: { day: '', done: {} }, saved: [], alert: { flash: true, color: 'amber', rate: 1, secs: 5, vibrate: true, speak: false } };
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
  // Built-in guides: each step starts with a picture (emoji), then the words. Steps of the person's own guides are {t: text, p: picture}.
  const GUIDES = {
    tea: { icon: '☕', name: 'g_tea', safe: 'lv_safe_tea', steps: ['🧼 Wash your hands.', '🫖 Ask someone to help you heat water, or use a kettle that switches itself off.', '☕ Put one tea bag, or one spoon of tea leaves, in a cup.', '💧 Pour the hot water in slowly. Keep your hands away from the steam.', '⏱️ Wait 3 minutes.', '🥄 Take the tea bag out, or strain the leaves.', '🥛 Add milk or sugar if you like, and stir.', '✅ Let it cool for a minute before you drink.'] },
    rice: { icon: '🍚', name: 'g_rice', safe: 'lv_safe_rice', steps: ['🧼 Wash your hands.', '🍚 Measure one cup of rice into a bowl.', '💧 Rinse the rice with clean water two or three times.', '🍲 Put the rice in a pot or rice cooker with two cups of water.', '🔥 Pot: cook on low heat with the lid on. Rice cooker: close the lid and press the cook button.', '⏱️ Cook for about 15 to 20 minutes, until the water is gone.', '⏹️ Switch off the heat. Keep the lid on for 5 minutes.', '🥄 Fluff the rice with a spoon and let it cool a little.'] },
    hands: { icon: '🧼', name: 'g_hands', safe: 'lv_safe_hands', steps: ['🚰 Wet your hands with clean water.', '🧼 Put soap on your hands.', '👏 Rub your palms together.', '🤲 Rub the back of each hand.', '🙌 Rub between your fingers.', '👍 Rub your thumbs and nails.', '⏱️ Keep rubbing for 20 seconds.', '💧 Rinse the soap off.', '🧻 Dry with a clean towel.'] },
    teeth: { icon: '🪥', name: 'g_teeth', safe: 'lv_safe_none', steps: ['🪥 Pick up your toothbrush and wet it.', '🧴 Put a pea-sized amount of toothpaste on the brush.', '😁 Brush the front of your teeth in small circles.', '🦷 Brush the back of your teeth.', '↔️ Brush the tops of your teeth, where you chew.', '👅 Gently brush your tongue.', '⏱️ Keep brushing for 2 minutes in total.', '💧 Spit out the toothpaste. Do not swallow it.', '🥤 Rinse your mouth and your brush with water.'] },
    bath: { icon: '🚿', name: 'g_bath', safe: 'lv_safe_bath', steps: ['🧺 Get a clean towel and clean clothes ready.', '🚿 Turn on the water. Test it with your hand so it is warm, not hot.', '🧴 Wet your body and your hair.', '🧼 Wash your hair with shampoo, then rinse.', '🧽 Wash your body with soap, from top to bottom.', '💧 Rinse all the soap off.', '🔒 Turn off the water.', '🧻 Dry yourself well with the towel.', '👕 Put on your clean clothes.'] },
    dress: { icon: '👕', name: 'g_dress', safe: 'lv_safe_none', steps: ['🌦️ Look at the weather and choose what to wear.', '🧺 Lay your clothes out on the bed.', '🩲 Put on your underwear first.', '👕 Put on your shirt or top.', '👖 Put on your trousers or skirt.', '🧦 Put on your socks.', '👟 Put on your shoes and tie or fasten them.', '🪞 Check yourself in the mirror.'] },
    room: { icon: '🧹', name: 'g_room', safe: 'lv_safe_none', steps: ['🪟 Open a window to let fresh air in.', '🗑️ Pick up rubbish and put it in the bin.', '🧺 Put dirty clothes in the laundry basket.', '🛏️ Make your bed.', '📚 Put things back where they belong.', '🧹 Sweep the floor.', '🧽 Wipe the table and shelves with a damp cloth.', '✅ Look around. Your room is clean.'] },
    laundry: { icon: '👚', name: 'g_laundry', safe: 'lv_safe_laundry', steps: ['🧺 Sort dark clothes and light clothes into two piles.', '🧼 Put one pile in the washing machine, or in a bucket.', '🧴 Add the right amount of detergent.', '⚙️ Close the door and start the wash.', '⏱️ Wait until the wash has finished.', '👕 Take the clothes out and shake them.', '☀️ Hang them up to dry in the sun or on a rack.', '📦 When they are dry, fold them and put them away.'] },
    meal: { icon: '🥗', name: 'g_meal', safe: 'lv_safe_meal', steps: ['🧼 Wash your hands.', '🥗 Choose what you will make, for example a sandwich or a salad.', '🧺 Put all the food and tools you need on the table.', '🥒 Wash the vegetables and fruit.', '🔪 Ask someone to help with cutting, or use a safe tool.', '🍞 Put the food together.', '🍽️ Put it on a plate and sit down to eat slowly.', '🧽 Wash your plate and clean the table.'] },
    organize: { icon: '🗂️', name: 'g_organize', safe: 'lv_safe_none', steps: ['📍 Choose one place to tidy, such as a drawer or a shelf.', '📤 Take everything out.', '🗑️ Throw away what you do not need.', '🗂️ Put similar things together.', '🏷️ Give each group a box, a basket or a label.', '📥 Put the things back, with the ones you use most in front.', '🔑 Keep important things, like keys and papers, in one fixed place.', '✅ Check that you can find everything.'] }
  };
  const GORDER = ['tea', 'rice', 'hands', 'teeth', 'bath', 'dress', 'room', 'laundry', 'meal', 'organize'];
  let guide = null; // {id, name, safe, steps: [{t, p?, icon}], i, done:Set}
  const stepOf = (s) => {
    if (typeof s === 'string') { const m = /^(\S+)\s+([\s\S]*)$/.exec(s); return m ? { icon: m[1], t: m[2] } : { icon: '👉', t: s }; }
    return { icon: '📝', t: s.t || '', p: s.p || '' };
  };
  const QICON = { milk: '🥛', rice: '🍚', soap: '🧼', bread: '🍞', eggs: '🥚', sugar: '🧂', veg: '🥕', water: '💧' };
  const QUICK = ['milk', 'rice', 'soap', 'bread', 'eggs', 'sugar', 'veg', 'water'];
  function renderLiving() {
    const s = ld(), left = s.shop.filter((x) => !x.done).length;
    $('#lvList').innerHTML = s.shop.length ? s.shop.map((x) => `<li class="lv-item${x.done ? ' is-bought' : ''}"><label class="check lv-check"><input type="checkbox" data-shop="${esc(x.id)}" ${x.done ? 'checked' : ''} /> <span class="lv-item-t ${x.done ? 'is-done' : ''}">${esc(x.t)}${x.q ? ' <small>(' + esc(x.q) + ')</small>' : ''}</span><span class="sr"> - ${esc(t('lv2_bought'))}</span></label> <button type="button" class="btn ghost lv-rm" data-delshop="${esc(x.id)}" aria-label="${esc(t('lv2_remove'))} ${esc(x.t)}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-x"/></svg><span class="lv-rm-t">${esc(t('lv2_remove'))}</span></button></li>`).join('') : `<li class="empty">${esc(t('lv_empty'))}</li>`;
    $('#lvCount').textContent = s.shop.length ? t('lv2_count', { b: s.shop.length - left, n: s.shop.length }) : '';
    $('#lvQuick').innerHTML = QUICK.map((k) => `<li><button type="button" class="btn ghost lv-q" data-quick="${k}"><span aria-hidden="true">${QICON[k]}</span> ${esc(t('lv3_q_' + k))}</button></li>`).join('');
    $('#lvActs').innerHTML = GORDER.map((k) => `<li><button type="button" class="lv-act" data-act="b:${k}"><span class="lv-act-ic" aria-hidden="true">${GUIDES[k].icon}</span><span class="lv-act-n">${esc(t(GUIDES[k].name))}</span><span class="lv-act-s">${esc(t('lv3_n_steps', { n: GUIDES[k].steps.length }))}</span></button></li>`).join('');
    $('#lvMyGuides').innerHTML = s.guides.length ? s.guides.map((g) => `<li><span>${esc(g.name)} - ${esc(t('lv2_n_steps', { n: g.steps.length }))}</span> <span class="btn-row"><button type="button" class="btn ghost" data-opg="${esc(g.id)}">${esc(t('lv_open'))}<span class="sr"> ${esc(g.name)}</span></button><button type="button" class="btn ghost" data-editg="${esc(g.id)}">${esc(t('lv2_edit'))}<span class="sr"> ${esc(g.name)}</span></button><button type="button" class="btn ghost" data-delg="${esc(g.id)}">${esc(t('lv_g_del'))}<span class="sr"> ${esc(g.name)}</span></button></span></li>`).join('') : `<li class="empty">${esc(t('lv_none_g'))}</li>`;
  }
  // adds one item; returns true when it was added (an item already waiting on the list is not added twice)
  function addItem(text, qty = '') {
    const v = String(text || '').trim().slice(0, 60); if (!v) return false;
    const st = ld();
    if (st.shop.some((x) => !x.done && x.t.toLowerCase() === v.toLowerCase())) { $('#lvStatus').textContent = t('lv3_dup', { t: v }); return false; }
    if (st.shop.length >= 100) { toast(t('em_max')); return false; }
    update((d) => d.shop.push({ id: uid(), t: v, q: String(qty || '').trim().slice(0, 20), done: false }));
    renderLiving(); $('#lvStatus').textContent = ''; $('#lvSr').textContent = t('lv3_added_sr', { t: v }); return true;
  }
  $('#lvForm').onsubmit = (e) => {
    e.preventDefault(); const v = $('#lvItem').value.trim();
    if (!v) { $('#lvStatus').textContent = t('lv3_type_first'); $('#lvItem').focus(); return; }
    if (addItem(v, $('#lvQty').value)) $('#lvForm').reset();
    $('#lvItem').focus();
  };
  $('#lvQuick').onclick = (e) => { const b = e.target.closest('[data-quick]'); if (!b) return; addItem(t('lv3_q_' + b.dataset.quick)); const nb = $(`#lvQuick [data-quick="${b.dataset.quick}"]`); if (nb) nb.focus(); };
  $('#lvList').onchange = (e) => { const c = e.target.closest('[data-shop]'); if (c) { update((s) => { const x = s.shop.find((y) => y.id === c.dataset.shop); if (x) x.done = c.checked; }); renderLiving(); $(`[data-shop="${c.dataset.shop}"]`).focus(); } };
  $('#lvList').onclick = (e) => { const b = e.target.closest('[data-delshop]'); if (b) { update((s) => { s.shop = s.shop.filter((y) => y.id !== b.dataset.delshop); }); renderLiving(); $('#lvItem').focus(); } };
  $('#lvClear').onclick = () => { if (!ld().shop.some((y) => y.done)) { $('#lvStatus').textContent = t('lv2_none_done'); return; } update((s) => { s.shop = s.shop.filter((y) => !y.done); }); renderLiving(); $('#lvStatus').textContent = t('lv_cleared'); };
  const shopText = () => ld().shop.filter((x) => !x.done).map((x) => x.t + (x.q ? ' ' + x.q : '')).join(', ');
  const listText = () => ld().shop.map((y) => `${y.done ? '[x]' : '[ ]'} ${y.t}${y.q ? ' ' + y.q : ''}`).join('\n');
  $('#lvRead').onclick = () => { const x = shopText(); x ? IA.speak(t('lv_list_say', { t: x }), t('nav_living')) : ($('#lvStatus').textContent = t('lv_read_none')); };
  $('#lvCopy').onclick = async () => { const x = listText(); if (!x) { $('#lvStatus').textContent = t('lv_read_none'); return; } try { await navigator.clipboard.writeText(x); $('#lvStatus').textContent = t('lv_copied'); } catch { $('#lvStatus').textContent = t('copy_failed'); } };
  $('#lvShare').onclick = async () => {
    const x = listText(); if (!x) { $('#lvStatus').textContent = t('lv_read_none'); return; }
    if (navigator.share) { try { await navigator.share({ title: t('lv2_shop'), text: x }); $('#lvStatus').textContent = t('lv2_shared'); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    $('#lvCopy').click(); // browsers without sharing: copy instead
  };
  $('#lvMic').onclick = () => {
    if (!SR) { $('#lvStatus').textContent = t('lv_stt_na'); $('#lvItem').focus(); return; }
    IA.stopCommands();
    const r = new SR(); r.lang = IA.speechLang ? IA.speechLang() : 'en-IN'; r.interimResults = false; r.maxAlternatives = 1; $('#lvStatus').textContent = t('lv_listen'); $('#lvMic').setAttribute('aria-pressed', 'true');
    r.onresult = (ev) => {
      const v = ev.results[0][0].transcript.trim(); if (!v) return;
      // "milk and rice" or "milk, rice" becomes two items
      const parts = v.split(/\s*(?:,|\band\b|\bthen\b|\u0BAE\u0BB1\u0BCD\u0BB1\u0BC1\u0BAE\u0BCD|\u0914\u0930)\s*/i).map((x) => x.trim()).filter(Boolean).slice(0, 8);
      const added = parts.filter((x) => addItem(x));
      if (added.length) { $('#lvStatus').textContent = ''; $('#lvSr').textContent = t('lv3_added_sr', { t: added.join(', ') }); }
      else if (!$('#lvStatus').textContent) $('#lvStatus').textContent = t('lv_heard', { t: v });
      $('#lvMic').focus();
    };
    r.onerror = (ev) => { $('#lvStatus').textContent = t(ev && ev.error === 'no-speech' ? 'lv3_nospeech' : 'cp_denied'); };
    r.onend = () => { $('#lvMic').setAttribute('aria-pressed', 'false'); };
    try { r.start(); } catch { /* already started */ }
  };

  /* ---- guides ---- */
  const stepSay = (g, i) => g.steps[i].t;
  function showStep() {
    const g = guide; if (!g) return; const n = g.steps.length, fin = g.i >= n;
    $('#lvGTitle').textContent = g.name; $('#lvSafe').textContent = g.safe;
    const pct = Math.round(Math.min(g.i + 1, n) / n * 100); $('#lvBar').style.width = pct + '%'; $('#lvProg').setAttribute('aria-valuenow', String(pct)); $('#lvProg').setAttribute('aria-valuetext', fin ? t('lv_done') : t('lv_step_of', { n: g.i + 1, m: n }));
    $('#lvOverview').innerHTML = g.steps.map((s, i) => `<li class="${g.done.has(i) ? 'done' : ''}${i === g.i ? ' current' : ''}"><input type="checkbox" id="lvo${i}" data-oi="${i}" ${g.done.has(i) ? 'checked' : ''} /><label for="lvo${i}">${s.icon ? `<span aria-hidden="true">${esc(s.icon)}</span> ` : ''}${esc(s.t)}</label></li>`).join('');
    $('#lvOvN').textContent = t('lv2_completed', { d: g.done.size, n });
    if (fin) {
      $('#lvStepN').textContent = ''; $('#lvPic').innerHTML = '<span class="lv-emoji" aria-hidden="true">🎉</span>'; $('#lvStep').textContent = t('lv_done'); $('#lvNext').disabled = true; $('#lvDone').closest('label').hidden = true; $('#lvHear').hidden = true; $('#lvProg').setAttribute('aria-valuenow', '100');
    } else {
      const s = g.steps[g.i]; $('#lvDone').closest('label').hidden = false; $('#lvHear').hidden = false; $('#lvDone').checked = g.done.has(g.i);
      $('#lvStepN').textContent = t('lv_step_of', { n: g.i + 1, m: n });
      $('#lvPic').innerHTML = s.p ? `<img src="${esc(s.p)}" alt="${esc(t('lv2_pic_alt', { n: g.i + 1 }))}" />` : `<span class="lv-emoji" aria-hidden="true">${esc(s.icon)}</span>`;
      $('#lvStep').textContent = s.t; $('#lvNext').disabled = false;
      if ($('#lvAuto').checked) IA.speak(stepSay(g, g.i), '', 'en');
    }
    $('#lvPrev').disabled = g.i === 0;
  }
  function openGuide(v, focus = true) {
    const [k, id] = v.split(':'); let g;
    if (k === 'b' && GUIDES[id]) g = { name: t(GUIDES[id].name), safe: t(GUIDES[id].safe), steps: GUIDES[id].steps.map(stepOf) };
    else { const m = ld().guides.find((x) => x.id === id); g = m && { name: m.name, safe: t('lv_safe_mine'), steps: m.steps.map(stepOf) }; }
    if (!g) return;
    guide = { ...g, id: v, i: 0, done: new Set() }; selectLvTab('guides'); $('#lvPick').hidden = true; $('#lvGuide').hidden = false; renderLiving(); showStep();
    if (focus) { $('#lvGTitle').focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }
  }
  const closeGuide = () => { const was = guide && guide.id; IA.stopSpeaking(); guide = null; $('#lvGuide').hidden = true; $('#lvPick').hidden = false; renderLiving(); const b = was && $(`#lvActs [data-act="${was}"]`); (b || $('#lvActs .lv-act')).focus(); };
  $('#lvActs').onclick = (e) => { const b = e.target.closest('[data-act]'); if (b) openGuide(b.dataset.act); };
  $('#lvNext').onclick = () => { if (guide && guide.i < guide.steps.length) { guide.done.add(guide.i); guide.i++; showStep(); $('#lvStep').focus(); } };
  $('#lvPrev').onclick = () => { if (guide && guide.i > 0) { guide.i--; showStep(); } };
  $('#lvHear').onclick = () => { if (guide && guide.i < guide.steps.length) IA.speak(stepSay(guide, guide.i), '', 'en'); };
  $('#lvAgain').onclick = () => { if (guide && guide.i < guide.steps.length) IA.speak(stepSay(guide, guide.i), '', 'en'); };
  $('#lvDone').onchange = (e) => { if (!guide) return; e.target.checked ? guide.done.add(guide.i) : guide.done.delete(guide.i); const keep = guide.i; showStep(); $('#lvDone').focus(); guide.i = keep; };
  $('#lvOverview').onchange = (e) => { const c = e.target.closest('[data-oi]'); if (!c || !guide) return; const i = +c.dataset.oi; c.checked ? guide.done.add(i) : guide.done.delete(i); showStep(); $('#lvo' + i).focus(); };
  $('#lvAll').onclick = () => { if (guide) IA.speak(guide.steps.map((s, i) => `${t('lv_step_of', { n: i + 1, m: guide.steps.length })}. ${s.t}`).join(' '), guide.name, 'en'); };
  $('#lvRestart').onclick = () => { if (guide) { IA.stopSpeaking(); guide.i = 0; guide.done = new Set(); showStep(); $('#lvStep').focus(); } };
  $('#lvCloseG').onclick = closeGuide;

  /* ---- my own guide: a title and steps, each with words and an optional picture (shrunk and kept on this device) ---- */
  let editing = null; // id of the guide being edited, or null
  const rowHtml = (s = {}) => {
    const n = $$('#lvGRows > li').length + 1;
    return `<li class="lv-row"><div class="field"><label>${esc(t('lv2_step_n', { n }))}<textarea rows="2" maxlength="200" class="lv-rt">${esc(s.t || '')}</textarea></label></div>
      <div class="field"><label>${esc(t('lv2_step_pic'))}<input type="file" accept="image/*" class="lv-rf" /></label>
        <div class="lv-prev" ${s.p ? '' : 'hidden'}><img alt="" src="${esc(s.p || '')}" class="lv-pimg" /><button type="button" class="btn ghost" data-rmpic>${esc(t('lv2_rm_pic'))}</button></div></div>
      <button type="button" class="btn ghost" data-rmstep>${esc(t('lv2_rm_step'))}</button></li>`;
  };
  function renumberRows() { $$('#lvGRows > li').forEach((li, i) => { const l = li.querySelector('.lv-rt').closest('label'); l.firstChild.textContent = t('lv2_step_n', { n: i + 1 }); }); }
  function resetForm(rows = [{}]) { editing = null; $('#lvGName').value = ''; $('#lvGRows').innerHTML = ''; rows.forEach((s) => $('#lvGRows').insertAdjacentHTML('beforeend', rowHtml(s))); renumberRows(); $('#lvGCancel').hidden = true; $('#lvGSave').textContent = t('lv2_save_guide'); }
  $('#lvAddStep').onclick = () => { if ($$('#lvGRows > li').length >= 30) { toast(t('em_max')); return; } $('#lvGRows').insertAdjacentHTML('beforeend', rowHtml()); renumberRows(); $$('#lvGRows .lv-rt').pop().focus(); };
  $('#lvGRows').onclick = (e) => {
    const rs = e.target.closest('[data-rmstep]'), rp = e.target.closest('[data-rmpic]');
    if (rs) { const li = rs.closest('li'); if ($$('#lvGRows > li').length <= 1) { li.querySelector('.lv-rt').value = ''; return; } li.remove(); renumberRows(); $('#lvAddStep').focus(); }
    if (rp) { const pv = rp.closest('.lv-prev'); pv.hidden = true; pv.querySelector('img').removeAttribute('src'); pv.closest('li').querySelector('.lv-rf').value = ''; }
  };
  function shrink(file) { // picture -> small JPEG data URL
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const k = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.7)); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); }; im.src = u;
    });
  }
  $('#lvGRows').addEventListener('change', async (e) => {
    const f = e.target.closest('.lv-rf'); if (!f || !f.files[0]) return;
    if (!/^image\//.test(f.files[0].type)) { $('#lvGStatus').textContent = t('lv2_pic_bad'); f.value = ''; return; }
    try { const url = await shrink(f.files[0]), pv = f.closest('li').querySelector('.lv-prev'); pv.querySelector('img').src = url; pv.hidden = false; $('#lvGStatus').textContent = t('lv2_pic_ok'); } catch { $('#lvGStatus').textContent = t('lv2_pic_bad'); f.value = ''; }
  });
  $('#lvGForm').onsubmit = (e) => {
    e.preventDefault(); const name = $('#lvGName').value.trim().slice(0, 60);
    const steps = $$('#lvGRows > li').map((li) => { const tx = li.querySelector('.lv-rt').value.trim().slice(0, 200), img = li.querySelector('.lv-pimg'), pv = li.querySelector('.lv-prev'); return { t: tx, p: !pv.hidden && img.getAttribute('src') ? img.getAttribute('src') : '' }; }).filter((s) => s.t || s.p).map((s) => ({ ...s, t: s.t || '...' }));
    if (!name) { $('#lvGStatus').textContent = t('lv2_need_title'); $('#lvGName').focus(); return; }
    if (!steps.length) { $('#lvGStatus').textContent = t('lv_g_need'); $$('#lvGRows .lv-rt')[0].focus(); return; }
    if (!editing && ld().guides.length >= 20) { toast(t('em_max')); return; }
    const before = JSON.stringify(ld().guides);
    update((s) => { if (editing) { const g = s.guides.find((x) => x.id === editing); if (g) { g.name = name; g.steps = steps; } } else s.guides.push({ id: uid(), name, steps }); });
    if (JSON.stringify(ld().guides) === before) { $('#lvGStatus').textContent = t('lv2_store_full'); return; } // the device refused to store it (too many pictures)
    const wasEdit = !!editing; resetForm(); renderLiving(); $('#lvGStatus').textContent = t(wasEdit ? 'lv2_updated' : 'lv_g_saved'); toast(t(wasEdit ? 'lv2_updated' : 'lv_g_saved'));
  };
  $('#lvGCancel').onclick = () => { resetForm(); $('#lvGStatus').textContent = ''; };
  $('#lvMyGuides').onclick = async (e) => {
    const d = e.target.closest('[data-delg]'), o = e.target.closest('[data-opg]'), ed = e.target.closest('[data-editg]');
    if (o) openGuide('m:' + o.dataset.opg);
    if (ed) {
      const g = ld().guides.find((x) => x.id === ed.dataset.editg); if (!g) return;
      resetForm(g.steps.map((s) => (typeof s === 'string' ? { t: s } : s))); editing = g.id; $('#lvGName').value = g.name; $('#lvGCancel').hidden = false; $('#lvGSave').textContent = t('lv2_save_changes'); $('#lvGName').focus(); $('#lvGForm').scrollIntoView({ block: 'nearest' });
    }
    if (d) {
      if (!(await confirmDlg(t('lv2_del_q')))) return;
      update((s) => { s.guides = s.guides.filter((g) => g.id !== d.dataset.delg); });
      if (guide && guide.id === 'm:' + d.dataset.delg) closeGuide(); if (editing === d.dataset.delg) resetForm(); renderLiving();
    }
  };
  resetForm();

  /* ---- the four tabs ---- */
  const LV_TABS = ['shop', 'guides', 'own', 'routine'];
  function selectLvTab(name, focus) {
    if (!LV_TABS.includes(name)) name = 'shop';
    LV_TABS.forEach((k) => { const on = k === name, tab = $('#lvTab_' + k); tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; $('#lvP_' + k).hidden = !on; });
    if (name !== 'guides' && guide) IA.stopSpeaking();
    if (name === 'routine') renderRoutine();
    if (focus) $('#lvTab_' + name).focus();
  }
  $$('.lv-tab').forEach((b) => { b.addEventListener('click', () => selectLvTab(b.dataset.lt)); });
  $('.lv-tabs').addEventListener('keydown', (e) => {
    const i = LV_TABS.indexOf(document.activeElement && document.activeElement.dataset.lt); if (i < 0) return;
    const to = { ArrowRight: (i + 1) % 4, ArrowLeft: (i + 3) % 4, Home: 0, End: 3 }[e.key]; if (to === undefined) return;
    e.preventDefault(); selectLvTab(LV_TABS[to], true);
  });

  /* ---- daily routine: morning / afternoon / night checklists; the ticks are kept for today and start fresh the next day ---- */
  const ROUTINE = {
    morning: [['m1', '💧'], ['m2', '🚽'], ['m3', '🪥'], ['m4', '🚿'], ['m5', '👕'], ['m6', '🍳'], ['m7', '💊']],
    afternoon: [['a1', '🍛'], ['a2', '💧'], ['a3', '💊'], ['a4', '🚶'], ['a5', '🧹']],
    night: [['n1', '🍽️'], ['n2', '🪥'], ['n3', '💊'], ['n4', '🚪'], ['n5', '👕'], ['n6', '🛏️']]
  };
  const nowPart = () => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'night'; };
  const routineToday = () => { const r = ld().routine || {}; return r.day === day() ? r.done || {} : {}; }; // a tick from an earlier day no longer counts
  function renderRoutine() {
    const done = routineToday(), cur = nowPart();
    $('#lvRou').innerHTML = Object.keys(ROUTINE).map((part) => {
      const items = ROUTINE[part], n = items.filter(([id]) => done[id]).length;
      return `<section class="lv-rou-card${part === cur ? ' is-now' : ''}" aria-labelledby="lvR_${part}"><h3 id="lvR_${part}"><span aria-hidden="true">${{ morning: '🌅', afternoon: '☀️', night: '🌙' }[part]}</span> ${esc(t('lv3_r_' + part))}${part === cur ? ` <span class="lv-now">${esc(t('lv3_now'))}</span>` : ''}</h3>
        <p class="meta lv-rou-n" id="lvRN_${part}">${esc(n === items.length ? t('lv3_r_all') : t('lv3_r_count', { d: n, n: items.length }))}</p>
        <ul class="check-list lv-rou-list">${items.map(([id, ic]) => `<li><label class="check lv-check"><input type="checkbox" data-rou="${id}" ${done[id] ? 'checked' : ''} /> <span aria-hidden="true" class="lv-rou-ic">${ic}</span> <span class="${done[id] ? 'is-done' : ''}">${esc(t('lv3_r_' + id))}</span></label></li>`).join('')}</ul></section>`;
    }).join('');
  }
  $('#lvRou').onchange = (e) => {
    const c = e.target.closest('[data-rou]'); if (!c) return;
    update((s) => { const r = s.routine && s.routine.day === day() ? s.routine : { day: day(), done: {} }; if (c.checked) r.done[c.dataset.rou] = true; else delete r.done[c.dataset.rou]; s.routine = r; });
    renderRoutine(); const nc = $(`[data-rou="${c.dataset.rou}"]`); if (nc) nc.focus();
    $('#lvRouStatus').textContent = c.checked ? t('lv3_r_ticked') : '';
  };
  $('#lvRouReset').onclick = async () => {
    if (!Object.keys(routineToday()).length) { $('#lvRouStatus').textContent = t('lv3_r_none'); return; }
    if (!(await confirmDlg(t('lv3_r_reset_q')))) { $('#lvRouReset').focus(); return; }
    update((s) => { s.routine = { day: day(), done: {} }; }); renderRoutine(); $('#lvRouStatus').textContent = t('lv3_r_cleared'); $('#lvRouReset').focus();
  };
  // a new day starts while the page is open: show fresh lists
  let routineDay = day();
  const newDayCheck = () => { if (routineDay !== day()) { routineDay = day(); if (!$('#lvP_routine').hidden) renderRoutine(); } };
  setInterval(newDayCheck, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) newDayCheck(); });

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
    if (v === 'living') { renderLiving(); if ($('#lvP_routine') && !$('#lvP_routine').hidden) renderRoutine(); }
    if (v === 'captions') renderCaptions();
    if (v === 'admin') renderAdminExtra();
  };
  document.addEventListener('ia:view', (e) => onView(e.detail));
  document.addEventListener('ia:auth', () => { if (IA.view === 'admin') renderAdminExtra(); });
  document.addEventListener('ia:lang', () => { onView(IA.view); if (guide) { const k = { i: guide.i, done: guide.done }; openGuide(guide.id, false); guide.i = k.i; guide.done = k.done; showStep(); } });
  onView(IA.view);
})();
