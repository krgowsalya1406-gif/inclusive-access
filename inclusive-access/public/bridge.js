/* Communication Bridge: an AAC (augmentative and alternative communication) page.
   Sentence builder, picture cards (cards are in bridge-data.js), rule-based sentence suggestions, custom cards, favourite
   sentences, "listen to the other person", full-screen mode.
   Where things are kept: custom cards on this device by default (key ia_cards) or in the account when signed in (/api/cards);
   favourites, favourite sentences and settings on this device only (key ia_bridge).
   Microphone audio is never recorded or sent by this site. The suggestions are fixed rules, not AI. */
(() => {
  'use strict';
  const IA = window.IA, D = window.BRIDGE_DATA; if (!IA || !D) return;
  const { $, $$, esc, t, api, toast, store } = IA;
  const I18N = window.I18N;
  const LANGS = ['en', 'ta', 'hi'], IDX = { en: 0, ta: 1, hi: 2 }, NAMES = { en: 'English', ta: 'தமிழ்', hi: 'हिन्दी' };
  const ENNAMES = { en: 'English', ta: 'Tamil', hi: 'Hindi' };
  const CATS = D.cats, KEY = 'ia_bridge';
  const normCat = (c) => (CATS.includes(c) || c === 'general' ? c : (D.legacyCats[c] || 'needs')); // older saved items keep working
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ic = (n) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#l-${n}"/></svg>`;

  /* ---------- settings kept on this device ---------- */
  const SEED = [
    ['Please wait.', 'தயவுசெய்து காத்திருங்கள்.', 'कृपया प्रतीक्षा कीजिए।', 'general'],
    ['I cannot speak.', 'என்னால் பேச முடியாது.', 'मेरे लिए बोलना संभव नहीं है।', 'general'],
    ['I need water.', 'எனக்குத் தண்ணீர் வேண்டும்.', 'मुझे पानी चाहिए।', 'needs'],
    ['I want to go home.', 'நான் வீட்டிற்குப் போக வேண்டும்.', 'मुझे घर जाना है।', 'social'],
    ['I need medical assistance.', 'எனக்கு மருத்துவ உதவி தேவை.', 'मुझे चिकित्सा सहायता चाहिए।', 'medical']
  ];
  const stored = store.get(KEY, {}) || {};
  const S = { lang: 'en', group: 'needs', favs: [], sentences: null, big: false, bsize: 'm', hc: false, fsAuto: false, hearLang: 'en', ...stored };
  if (!LANGS.includes(S.lang)) S.lang = 'en'; if (!LANGS.includes(S.hearLang)) S.hearLang = 'en';
  if (!Array.isArray(S.favs)) S.favs = [];
  if (!Array.isArray(S.sentences)) S.sentences = SEED.map((x) => ({ id: uid(), text: x[0], lang: 'en', cat: x[3], tr: [x[0], x[1], x[2]] }));
  const persist = () => { try { store.set(KEY, S); } catch { /* storage full or blocked */ } };
  S.sentences.forEach((s) => { s.cat = normCat(s.cat); });
  persist();
  const lang = () => S.lang, li = () => IDX[S.lang];

  /* ---------- cards: built-in and the person's own ---------- */
  const br = { mine: [], local: [], editing: null, tokens: [], rejected: new Set(), pic: '', q: '', sFilter: 'all', mFilter: 'all', sEditing: null, logged: false, tab: 'quick', prevTab: 'quick' };
  const ensureLocal = () => {
    const raw = store.get('ia_cards', []); br.local = Array.isArray(raw) ? raw : [];
    let ch = false; br.local.forEach((c) => { if (!c.lid) { c.lid = uid(); ch = true; } if (!c.category) { c.category = 'needs'; ch = true; } else if (D.legacyCats[c.category]) { c.category = D.legacyCats[c.category]; ch = true; } });
    if (ch) store.set('ia_cards', br.local);
  };
  ensureLocal();
  const BUILT = D.cards.concat(D.words);
  const keyOf = (c) => (c.builtin ? (c.cat === 'words' ? 'w:' + c.id : c.id) : 'c:' + (c.id != null ? c.id : c.lid));
  const mineKey = (c) => 'c:' + (c.id != null ? c.id : c.lid);
  const builtinList = () => BUILT.map((c) => ({ ...c, builtin: true }));
  const all = () => builtinList().concat(br.mine.map((c) => ({ ...c, builtin: false, cat: normCat(c.category) === 'general' ? 'needs' : normCat(c.category) })));
  const labelOf = (c, l) => (c.builtin ? c.l[IDX[l]] : c.label);
  function textOf(c, l) { // the sentence (or word) to say, in language l
    if (c.builtin) return c.cat === 'words' ? c.w[IDX[l]] : c.s[IDX[l]];
    return c['text_' + l] || c.text_en || c.text_ta || c.text_hi || c.label;
  }
  const textLang = (c, l) => (c.builtin ? l : (c['text_' + l] ? l : (c.text_en ? 'en' : c.text_ta ? 'ta' : c.text_hi ? 'hi' : l)));
  const isFav = (c) => (c.builtin ? S.favs.includes(keyOf(c)) : !!c.favourite);
  const pic = (c) => (c.picture ? `<img src="${esc(c.picture)}" alt="" width="64" height="64" />` : esc(c.icon || '💬'));

  /* ---------- speech ---------- */
  // Tamil or Hindi letters decide the voice language; plain Latin text is English; text with no letters keeps the chosen language.
  function scriptOf(text, fallback) {
    const letters = (String(text).match(/\p{L}/gu) || []).length; if (!letters) return fallback;
    const ta = (String(text).match(/[\u0B80-\u0BFF]/g) || []).length, hi = (String(text).match(/[\u0900-\u097F]/g) || []).length;
    return ta / letters > 0.3 ? 'ta' : hi / letters > 0.3 ? 'hi' : 'en';
  }
  const synthOk = () => !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  function voiceState(l) { // 'ok' | 'unsupported' | 'novoice'
    if (!synthOk()) return 'unsupported';
    if (l === 'en') return 'ok';
    let voices = []; try { voices = window.speechSynthesis.getVoices() || []; } catch { /* treated as no list */ }
    if (!voices.length) return 'ok'; // some browsers fill the list late: try anyway
    const pre = l; return voices.some((v) => String(v.lang || '').toLowerCase().startsWith(pre)) ? 'ok' : 'novoice';
  }
  function say(el, key, vars) {
    const n = typeof el === 'string' ? $(el) : el; const msg = key ? t(key, vars) : ''; if (n) n.textContent = msg;
    if (n && n.id === 'brStatus') ['#brMiniStatus', '#brFavStatus'].forEach((s) => { const m = $(s); if (m) m.textContent = msg; }); // the same message where the person is working
  }
  // speak text in language l. Never reads Tamil or Hindi with an English voice.
  function speak(text, l, statusSel) {
    text = String(text || '').trim();
    if (!text) { say(statusSel, 'bridge_empty'); return false; }
    const v = voiceState(l);
    if (v === 'unsupported') { say(statusSel, 'br2_no_tts'); return false; }
    if (v === 'novoice') { say(statusSel, 'br2_no_voice', { lang: ENNAMES[l] }); return false; }
    say(statusSel, ''); IA.speak(text, t('nav_bridge'), l);
    if (!br.logged) { br.logged = true; if (IA.logActivity) IA.logActivity('communicate', t('act_bridge')); }
    return true;
  }

  /* ---------- sentence builder ---------- */
  const text$ = () => $('#brText');
  function capital(s) { return s.replace(/^(\s*)(\p{Ll})/u, (m, a, b) => a + b.toUpperCase()); }
  function syncTokens() { const v = text$().value; br.tokens = br.tokens.filter((k) => v.includes(k.text.trim())); renderStrip(); renderSugg(); }
  function append(c) {
    const l = lang(), el = text$(); let txt = textOf(c, l); const tl = textLang(c, l);
    if (c.cat === 'words' && el.value.trim() === '' && l === 'en') txt = capital(txt);
    const v = el.value, sep = v && !/\s$/.test(v) ? ' ' : '';
    el.value = v + sep + txt;
    br.tokens.push({ id: c.cat === 'words' || c.builtin ? c.id : 'c', text: txt, icon: c.icon, picture: c.picture, label: labelOf(c, l) });
    renderStrip(); renderSugg();
    if (c.open) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); say('#brStatus', 'br2_type_name'); return; }
    say('#brStatus', ''); if ($('#brAuto').checked) speak(el.value, scriptOf(el.value, tl), '#brStatus');
  }
  function renderStrip() {
    $('#brStrip').innerHTML = br.tokens.map((k, i) => `<li><span class="em" aria-hidden="true">${k.picture ? `<img src="${esc(k.picture)}" alt="" width="28" height="28" />` : esc(k.icon || '💬')}</span><span>${esc(k.label)}</span><button type="button" class="br-x" data-rm="${i}" aria-label="${esc(t('br2_remove', { name: k.label }))}">×</button></li>`).join('');
    $('#brStrip').hidden = !br.tokens.length; updateMini();
  }
  $('#brStrip').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return; const k = br.tokens[+b.dataset.rm]; if (!k) return;
    const el = text$(), i = el.value.lastIndexOf(k.text.trim());
    if (i >= 0) el.value = (el.value.slice(0, i) + el.value.slice(i + k.text.trim().length)).replace(/\s{2,}/g, ' ').trim();
    br.tokens.splice(+b.dataset.rm, 1); renderStrip(); renderSugg(); el.focus();
  });
  function suggestions() {
    const ids = new Set(br.tokens.map((k) => k.id)); if (!ids.size) return [];
    const out = [], cur = text$().value.trim(), i = li();
    for (const r of D.rules) {
      if (!r.all.every((x) => ids.has(x))) continue;
      if (r.any && !r.any.some((x) => ids.has(x))) continue;
      if (r.none && r.none.some((x) => ids.has(x))) continue;
      const s = r.s[i]; if (s && !out.includes(s)) out.push(s);
    }
    return out.filter((s) => s !== cur && !br.rejected.has(s)).slice(0, 3);
  }
  function renderSugg() {
    const list = suggestions(), box = $('#brSugg'); box.hidden = !list.length;
    $('#brSuggList').innerHTML = list.map((s, i) => `<li><span class="br-sugg-t" lang="${lang()}">${esc(s)}</span><span class="btn-row"><button type="button" class="btn solid" data-sa="accept" data-i="${i}" aria-label="${esc(t('br2_accept') + ': ' + s)}">${esc(t('br2_accept'))}</button><button type="button" class="btn" data-sa="edit" data-i="${i}" aria-label="${esc(t('br2_edit') + ': ' + s)}">${esc(t('br2_edit'))}</button><button type="button" class="btn ghost" data-sa="reject" data-i="${i}" aria-label="${esc(t('br2_reject') + ': ' + s)}">${esc(t('br2_reject'))}</button></span></li>`).join('');
  }
  $('#brSuggList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sa]'); if (!b) return; const s = suggestions()[+b.dataset.i]; if (!s) return;
    const el = text$();
    if (b.dataset.sa === 'reject') { br.rejected.add(s); renderSugg(); say('#brStatus', 'br2_rejected'); el.focus(); return; }
    el.value = s; br.tokens = []; br.rejected.clear(); renderStrip(); renderSugg();
    if (b.dataset.sa === 'edit') { el.focus(); el.setSelectionRange(s.length, s.length); say('#brStatus', 'br2_edit_it'); }
    else { say('#brStatus', 'br2_accepted'); $('#brSpeak').focus(); if ($('#brAuto').checked) speak(s, scriptOf(s, lang()), '#brStatus'); }
  });
  text$().addEventListener('input', syncTokens);
  $('#brSpeak').onclick = () => speak(text$().value, scriptOf(text$().value, lang()), '#brStatus');
  $('#brStop').onclick = () => { IA.stopSpeaking(); say('#brStatus', 'br2_stopped'); };
  $('#brClear').onclick = () => { text$().value = ''; br.tokens = []; br.rejected.clear(); renderStrip(); renderSugg(); say('#brStatus', 'br2_cleared'); text$().focus(); };
  $('#brBack').onclick = () => { text$().value = text$().value.trim().split(/\s+/).slice(0, -1).join(' '); syncTokens(); text$().focus(); };
  $('#brSave').onclick = () => {
    const v = text$().value.trim(); if (!v) { say('#brStatus', 'bridge_empty'); return; }
    showTab('mine', { scroll: false }); startEdit(null); const l = lang();
    $('#brf' + { en: 'En', ta: 'Ta', hi: 'Hi' }[l]).value = v; $('#brfLabel').value = v.split(/\s+/).slice(0, 3).join(' ').slice(0, 40); $('#brfCat').value = 'needs';
    $('#brfLabel').scrollIntoView({ block: 'center' }); $('#brfLabel').focus(); $('#brfLabel').select(); say('#brfStatus', 'bridge_save_hint');
  };
  $('#brFav').onclick = () => {
    const v = text$().value.trim(); if (!v) { say('#brStatus', 'bridge_empty'); return; }
    if (S.sentences.some((x) => !x.tr && x.text === v && x.lang === lang())) { say('#brStatus', 'br2_already_saved'); return; }
    if (S.sentences.length >= 100) { say('#brStatus', 'br2_s_max'); return; }
    S.sentences.push({ id: uid(), text: v.slice(0, 200), lang: lang(), cat: 'general' }); persist(); renderSentences(); say('#brStatus', 'br2_sentence_saved');
  };
  $('#brAuto').checked = store.get('ia_bauto', false); $('#brAuto').onchange = (e) => store.set('ia_bauto', e.target.checked);
  $$('input[name=brLang]').forEach((r) => r.addEventListener('change', () => { if (!r.checked) return; S.lang = r.value; persist(); renderQuick(); renderCards(); renderSugg(); renderMine(); }));

  /* ---------- categories, search, grid ---------- */
  const catLabel = (c) => t(c === 'general' ? 'br2_general' : 'bg_' + c);
  const groups = () => ['words'].concat(CATS, ['mine']);
  const groupLabel = (g) => (g === 'favs' ? t('br2_favs') : g === 'words' ? t('br2_words') : g === 'mine' ? t('br2_mine_tab') : t('bg_' + g));
  function cardsFor(g) {
    const A = all();
    if (g === 'favs') return A.filter(isFav);
    if (g === 'words') return A.filter((c) => c.builtin && c.cat === 'words');
    if (g === 'mine') return A.filter((c) => !c.builtin);
    return A.filter((c) => c.cat === g && c.cat !== 'words');
  }
  const norm = (s) => String(s || '').toLowerCase();
  function searchCards(q) {
    q = norm(q).trim(); if (!q) return null;
    return all().filter((c) => LANGS.some((l) => norm(labelOf(c, l)).includes(q) || norm(textOf(c, l)).includes(q)) || norm(c.label).includes(q));
  }
  const cardHtml = (c) => {
    const l = lang();
      const k = keyOf(c), fav = isFav(c), lab = labelOf(c, l), sent = textOf(c, c.builtin ? l : textLang(c, l)), tl = textLang(c, l);
      return `<li class="aac-item"><button type="button" class="aac-card" data-c="${esc(k)}" lang="${tl}"><span class="em" aria-hidden="true">${pic(c)}</span><span class="aac-l">${esc(lab)}</span>${c.cat === 'words' ? '' : `<span class="aac-s">${esc(sent)}</span>`}</button>
        <span class="aac-tools"><button type="button" class="aac-say" data-say="${esc(k)}" aria-label="${esc(t('br2_say_card', { name: lab }))}">${ic('volume')}</button><button type="button" class="aac-fav" data-fav="${esc(k)}" aria-pressed="${fav}" aria-label="${esc(t('br2_fav_card', { name: lab }))}">${ic('star')}</button></span></li>`;
  };
  function renderFavCards() {
    const f = all().filter(isFav); $('#brFavGrid').classList.toggle('big', !!S.big);
    $('#brFavGrid').innerHTML = f.map(cardHtml).join(''); $('#brFavNote').textContent = f.length ? t('br2_count', { n: f.length, name: t('br4_fav_cards') }) : t('br2_no_favs');
  }
  let shown = [];
  function renderCards() {
    if (!groups().includes(S.group)) S.group = 'needs'; // older saved choice 'favs' now lives in the Favourites tab
    $('#brTabs').innerHTML = groups().map((g) => `<button type="button" data-g="${g}" aria-pressed="${g === S.group && br.q === ''}">${esc(groupLabel(g))}</button>`).join('');
    const sr = searchCards(br.q); shown = sr || cardsFor(S.group); const l = lang();
    $('#brGrid').classList.toggle('big', !!S.big);
    $('#brGrid').innerHTML = shown.map(cardHtml).join('');
    renderFavCards();
    $('#brGridNote').textContent = sr ? t('br2_results', { n: shown.length, q: br.q }) : (shown.length ? t('br2_count', { n: shown.length, name: groupLabel(S.group) }) : t(S.group === 'favs' ? 'br2_no_favs' : S.group === 'mine' ? 'bridge_none' : 'br2_no_cards'));
  }
  const findCard = (k) => all().find((c) => keyOf(c) === k);
  $('#brTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { S.group = b.dataset.g; br.q = ''; $('#brSearch').value = ''; persist(); renderCards(); } });
  const gridClick = (e) => {
    const card = e.target.closest('[data-c]'), sy = e.target.closest('[data-say]'), fv = e.target.closest('[data-fav]');
    if (card) { const c = findCard(card.dataset.c); if (c) append(c); }
    if (sy) { const c = findCard(sy.dataset.say); if (c) { const l = lang(); speak(textOf(c, c.builtin ? l : textLang(c, l)), c.builtin ? l : textLang(c, l), '#brStatus'); } }
    if (fv) toggleFav(fv.dataset.fav, fv);
  };
  $('#brGrid').addEventListener('click', gridClick); $('#brFavGrid').addEventListener('click', gridClick);
  async function toggleFav(k, btn) {
    const c = findCard(k); if (!c) return;
    if (c.builtin) { S.favs = S.favs.includes(k) ? S.favs.filter((x) => x !== k) : S.favs.concat(k); persist(); }
    else { const m = br.mine.find((x) => mineKey(x) === k); if (!m) return; m.favourite = !m.favourite; await saveMine(m); }
    renderCards(); renderMine(); const nb = $(`#view-bridge [data-fav="${CSS.escape(k)}"]:not([hidden])`); const vis = [...$$(`#view-bridge [data-fav="${CSS.escape(k)}"]`)].find((x) => x.offsetParent); if (vis) vis.focus(); else if (nb && nb.offsetParent) nb.focus();
    if (shown.length || $('#brFavGrid').children.length) say(br.tab === 'favs' ? '#brFavNote' : '#brGridNote', isFav(findCard(k)) ? 'br2_fav_on' : 'br2_fav_off', { name: labelOf(findCard(k), lang()) });
  }
  let st = 0; $('#brSearch').addEventListener('input', (e) => { clearTimeout(st); st = setTimeout(() => { br.q = e.target.value.trim(); renderCards(); }, 120); });
  $('#brBig').checked = !!S.big; $('#brBig').onchange = (e) => { S.big = e.target.checked; persist(); renderCards(); };

  /* ---------- my own cards: device by default, account when signed in ---------- */
  async function loadMine() {
    ensureLocal();
    if (IA.user) { try { br.mine = (await api('/cards')).cards; } catch { br.mine = []; } } else br.mine = br.local;
    renderMine(); renderCards();
  }
  async function saveMine(m) { // after a change to one card
    if (IA.user) { try { await api('/cards/' + m.id, { method: 'PUT', body: m }); } catch (err) { toast(err.message); } } else store.set('ia_cards', br.local);
  }
  function fillCats(sel, withGeneral) { sel.innerHTML = (withGeneral ? ['general'] : []).concat(CATS).map((c) => `<option value="${c}">${esc(catLabel(c))}</option>`).join(''); }
  function renderMine() {
    const used = CATS.filter((c) => br.mine.some((m) => normCat(m.category) === c)), cats = used.length > 1 ? ['all'].concat(used) : [];
    if (!cats.includes(br.mFilter)) br.mFilter = 'all';
    $('#brMineCats').hidden = !cats.length;
    $('#brMineCats').innerHTML = cats.map((c) => `<button type="button" data-mc="${c}" aria-pressed="${c === br.mFilter}">${esc(c === 'all' ? t('br2_all') : catLabel(c))}</button>`).join('');
    $('#brMine').innerHTML = br.mine.length ? br.mine.map((c, i) => {
      if (br.mFilter !== 'all' && normCat(c.category) !== br.mFilter) return '';
      const k = mineKey(c), n = br.mine.length; const l = lang(), tl = textLang({ ...c, builtin: false }, l);
      return `<li class="aac-item"><button type="button" class="aac-card" data-c="${esc(k)}" lang="${tl}"><span class="em" aria-hidden="true">${pic(c)}</span><span class="aac-l">${esc(c.label)}</span><span class="aac-s">${esc(textOf({ ...c, builtin: false }, l))}</span></button>
        <span class="aac-tools wrap"><span class="br-cat">${esc(catLabel(normCat(c.category) === 'general' ? 'needs' : normCat(c.category)))}</span>
        <button type="button" class="btn ghost" data-act="edit" data-i="${i}" aria-label="${esc(t('br2_edit_card', { name: c.label }))}">${ic('pencil')}</button>
        <button type="button" class="aac-fav" data-act="fav" data-i="${i}" aria-pressed="${!!c.favourite}" aria-label="${esc(t('br2_fav_card', { name: c.label }))}">${ic('star')}</button>
        <button type="button" class="btn ghost" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${esc(t('br2_up', { name: c.label }))}">↑</button>
        <button type="button" class="btn ghost" data-act="down" data-i="${i}" ${i === n - 1 ? 'disabled' : ''} aria-label="${esc(t('br2_down', { name: c.label }))}">↓</button>
        <button type="button" class="btn ghost emc-del" data-del="${i}" aria-label="${esc(t('bridge_delete', { name: c.label }))}">${ic('trash')}</button></span></li>`;
    }).join('') : `<li class="small">${esc(t('bridge_none'))}</li>`;
    $('#brMineNote').textContent = t(IA.user ? 'bridge_note_acct' : 'bridge_note_dev');
    $('#brMove').hidden = !(IA.user && br.local.length);
  }
  $('#brMineCats').addEventListener('click', (e) => { const x = e.target.closest('[data-mc]'); if (x) { br.mFilter = x.dataset.mc; renderMine(); } });
  function startEdit(i) {
    br.editing = i === null ? null : br.mine[i]; const c = br.editing;
    $('#brFormT').textContent = t(c ? 'br2_edit_card_h' : 'br2_add_card'); $('#brfSubmit').textContent = t(c ? 'br2_save_changes' : 'bridge_add'); $('#brfCancel').hidden = !c;
    $('#brfLabel').value = c ? c.label : ''; $('#brfIcon').value = c ? c.icon || '' : ''; $('#brfEn').value = c ? c.text_en || '' : ''; $('#brfTa').value = c ? c.text_ta || '' : ''; $('#brfHi').value = c ? c.text_hi || '' : '';
    $('#brfCat').value = c ? (normCat(c.category) === 'general' ? 'needs' : normCat(c.category)) : 'needs'; $('#brfFav').checked = !!(c && c.favourite); setPic(c ? c.picture || '' : ''); $('#brfPic').value = ''; say('#brfStatus', '');
  }
  function setPic(d) { br.pic = d || ''; $('#brfPicWrap').hidden = !br.pic; if (br.pic) $('#brfPicImg').src = br.pic; else $('#brfPicImg').removeAttribute('src'); }
  $('#brfPicClear').onclick = () => { setPic(''); $('#brfPic').value = ''; $('#brfIcon').focus(); };
  $('#brfPic').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { setPic(await readPic(f)); say('#brfStatus', 'br2_pic_ok'); } catch (err) { setPic(''); $('#brfPic').value = ''; $('#brfStatus').textContent = err.message; }
  });
  function readPic(file) { // shrink to at most 160 px so it stays small on the device and in the account
    return new Promise((res, rej) => {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return rej(new Error(t('br2_pic_type')));
      if (file.size > 8e6) return rej(new Error(t('br2_pic_big')));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 160 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(t('br2_pic_bad'))); }; img.src = url;
    });
  }
  $('#brfCancel').onclick = () => { startEdit(null); $('#brfLabel').focus(); };
  $('#brMine').addEventListener('click', async (e) => {
    const card = e.target.closest('[data-c]'), a = e.target.closest('[data-act]'), d = e.target.closest('[data-del]');
    if (card) { const c = findCard(card.dataset.c); if (c) append(c); return; }
    if (a) {
      const i = +a.dataset.i, c = br.mine[i]; if (!c) return;
      if (a.dataset.act === 'edit') { startEdit(i); $('#brForm').scrollIntoView({ block: 'center' }); $('#brfLabel').focus(); return; }
      if (a.dataset.act === 'fav') { c.favourite = !c.favourite; await saveMine(c); renderMine(); renderCards(); const nb = $(`#brMine [data-act=fav][data-i="${i}"]`); if (nb) nb.focus(); return; }
      const j = a.dataset.act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= br.mine.length) return;
      [br.mine[i], br.mine[j]] = [br.mine[j], br.mine[i]];
      if (IA.user) { try { br.mine = (await api('/cards/order', { method: 'PUT', body: { ids: br.mine.map((x) => x.id) } })).cards; } catch (err) { toast(err.message); } } else store.set('ia_cards', br.local);
      renderMine(); renderCards(); const nb = $(`#brMine [data-act=${a.dataset.act}][data-i="${j}"]`) || $(`#brMine [data-act=${a.dataset.act === 'up' ? 'down' : 'up'}][data-i="${j}"]`); if (nb) nb.focus(); say('#brfStatus', 'br2_moved', { name: c.label }); return;
    }
    if (d) {
      const i = +d.dataset.del, c = br.mine[i]; if (!c) return;
      if (!(await IA.confirmDlg(t('br2_del_q', { name: c.label })))) return;
      if (IA.user) { try { await api('/cards/' + c.id, { method: 'DELETE' }); } catch (err) { return toast(err.message); } } else { br.local.splice(i, 1); store.set('ia_cards', br.local); }
      if (br.editing === c) startEdit(null);
      await loadMine(); $('#brfLabel').focus(); toast(t('bridge_deleted'));
    }
  });
  $('#brForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = { label: $('#brfLabel').value.trim(), icon: $('#brfIcon').value.trim(), picture: br.pic, text_en: $('#brfEn').value.trim(), text_ta: $('#brfTa').value.trim(), text_hi: $('#brfHi').value.trim(), category: $('#brfCat').value, favourite: $('#brfFav').checked };
    if (!c.label || !(c.text_en || c.text_ta || c.text_hi)) { say('#brfStatus', 'bridge_f_need'); $('#brfLabel').focus(); return; }
    try {
      if (br.editing) {
        const m = br.editing; Object.assign(m, c);
        if (IA.user) await api('/cards/' + m.id, { method: 'PUT', body: c }); else store.set('ia_cards', br.local);
        say('#brfStatus', 'br2_card_saved'); startEdit(null);
      } else {
        if (IA.user) await api('/cards', { method: 'POST', body: c });
        else { if (br.local.length >= 60) throw new Error(t('bridge_f_max')); br.local.push({ ...c, lid: uid() }); store.set('ia_cards', br.local); }
        ['brfLabel', 'brfIcon', 'brfEn', 'brfTa', 'brfHi'].forEach((id) => { $('#' + id).value = ''; }); $('#brfFav').checked = false; setPic(''); $('#brfPic').value = ''; say('#brfStatus', 'bridge_added');
      }
      await loadMine();
    } catch (err) { $('#brfStatus').textContent = err.message; }
  });
  $('#brMove').onclick = async () => {
    try { for (const c of br.local) { const { lid, ...rest } = c; await api('/cards', { method: 'POST', body: rest }); } br.local = []; store.set('ia_cards', []); await loadMine(); toast(t('bridge_moved')); }
    catch (err) { $('#brfStatus').textContent = err.message; }
  };

  /* ---------- my favourite sentences (this device only) ---------- */
  const sText = (s) => (s.tr ? s.tr[li()] : s.text), sLang = (s) => (s.tr ? lang() : s.lang);
  function renderSentences() {
    const cats = ['all'].concat(['general'].concat(CATS).filter((c) => S.sentences.some((s) => s.cat === c)));
    if (!cats.includes(br.sFilter)) br.sFilter = 'all';
    $('#brsCats').innerHTML = cats.map((c) => `<button type="button" data-sc="${c}" aria-pressed="${c === br.sFilter}">${esc(c === 'all' ? t('br2_all') : catLabel(c))}</button>`).join('');
    const list = S.sentences.filter((s) => br.sFilter === 'all' || s.cat === br.sFilter);
    $('#brsList').innerHTML = list.length ? list.map((s) => `<li><span class="br-s-t" lang="${sLang(s)}">${esc(sText(s))}</span><span class="br-cat">${esc(catLabel(s.cat))}</span>
      <span class="btn-row"><button type="button" class="btn solid" data-sa="speak" data-id="${s.id}" aria-label="${esc(t('br2_s_speak', { text: sText(s) }))}">${ic('volume')} <span>${esc(t('bridge_speak'))}</span></button>
      <button type="button" class="btn" data-sa="use" data-id="${s.id}" aria-label="${esc(t('br2_s_use', { text: sText(s) }))}">${esc(t('br2_s_use_b'))}</button>
      <button type="button" class="btn" data-sa="show" data-id="${s.id}" aria-label="${esc(t('br2_s_show', { text: sText(s) }))}">${ic('expand')}</button>
      <button type="button" class="btn ghost" data-sa="edit" data-id="${s.id}" aria-label="${esc(t('br2_s_edit', { text: sText(s) }))}">${ic('pencil')}</button>
      <button type="button" class="btn ghost emc-del" data-sa="del" data-id="${s.id}" aria-label="${esc(t('br2_s_del', { text: sText(s) }))}">${ic('trash')}</button></span></li>`).join('') : `<li class="small">${esc(t('br2_s_none'))}</li>`;
  }
  $('#brsCats').addEventListener('click', (e) => { const b = e.target.closest('[data-sc]'); if (b) { br.sFilter = b.dataset.sc; renderSentences(); } });
  function sEdit(s) {
    br.sEditing = s; $('#brsSubmit').textContent = t(s ? 'br2_save_changes' : 'br2_s_add'); $('#brsCancel').hidden = !s;
    $('#brsText').value = s ? sText(s) : ''; $('#brsLang').value = s ? sLang(s) : lang(); $('#brsCat').value = s ? s.cat : 'general'; say('#brsStatus', '');
  }
  $('#brsCancel').onclick = () => { sEdit(null); $('#brsText').focus(); };
  $('#brsForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = $('#brsText').value.trim();
    if (!v) { say('#brsStatus', 'br2_s_need'); $('#brsText').focus(); return; }
    if (br.sEditing) { Object.assign(br.sEditing, { text: v, lang: $('#brsLang').value, cat: $('#brsCat').value }); delete br.sEditing.tr; say('#brsStatus', 'br2_s_updated'); }
    else { if (S.sentences.length >= 100) { say('#brsStatus', 'br2_s_max'); return; } S.sentences.push({ id: uid(), text: v, lang: $('#brsLang').value, cat: $('#brsCat').value }); say('#brsStatus', 'br2_sentence_saved'); $('#brsText').value = ''; }
    persist(); sEdit(null); renderSentences(); if ($('#brsStatus').textContent === '') say('#brsStatus', 'br2_sentence_saved');
  });
  $('#brsList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sa]'); if (!b) return; const s = S.sentences.find((x) => x.id === b.dataset.id); if (!s) return;
    const a = b.dataset.sa;
    if (a === 'speak') speak(sText(s), sLang(s), '#brsStatus');
    if (a === 'use') { text$().value = sText(s); br.tokens = []; renderStrip(); renderSugg(); showTab('build'); text$().focus(); say('#brStatus', 'br2_s_used'); }
    if (a === 'show') { const list = S.sentences.filter((x) => br.sFilter === 'all' || x.cat === br.sFilter); openFull(list.map((x) => ({ text: sText(x), lang: sLang(x), label: catLabel(x.cat), icon: '💬' })), list.indexOf(s)); }
    if (a === 'edit') { sEdit(s); $('#brsText').focus(); }
    if (a === 'del') { if (!(await IA.confirmDlg(t('br2_s_del_q', { text: sText(s) })))) return; S.sentences = S.sentences.filter((x) => x !== s); persist(); if (br.sEditing === s) sEdit(null); renderSentences(); say('#brsStatus', 'br2_s_deleted'); $('#brsText').focus(); }
  });

  /* ---------- full-screen communication mode ---------- */
  let fs = null;
  function openFull(slides, start) {
    if (!slides.length) { say('#brStatus', 'bridge_empty'); return; }
    if (fs) closeFull();
    const prev = document.activeElement, d = document.createElement('dialog'); d.className = 'br-full'; d.setAttribute('aria-label', t('br2_fs_label'));
    d.innerHTML = `<div class="br-fs-top"><span class="br-fs-count" id="fsCount" aria-live="polite"></span>
      <fieldset class="br-fs-lang"><legend class="sr">${esc(t('bridge_lang'))}</legend>${LANGS.map((l) => `<label><input type="radio" name="fsLang" value="${l}" ${l === lang() ? 'checked' : ''}/> <span>${NAMES[l]}</span></label>`).join('')}</fieldset>
      <label class="br-fs-auto"><input type="checkbox" id="fsAuto" ${S.fsAuto ? 'checked' : ''}/> <span>${esc(t('br2_fs_auto'))}</span></label>
      <button type="button" class="btn br-fs-exit" id="fsExit">${esc(t('br2_fs_exit'))}</button></div>
      <div class="br-fs-body" id="fsBody"><div class="br-fs-em" id="fsEm" aria-hidden="true"></div><p class="br-fs-label" id="fsLabel"></p><p class="br-fs-text" id="fsText" aria-live="polite"></p></div>
      <div class="br-fs-nav"><button type="button" class="btn" id="fsPrev">← ${esc(t('br2_fs_prev'))}</button><button type="button" class="btn solid" id="fsSpeak">${ic('volume')} ${esc(t('bridge_speak'))}</button><button type="button" class="btn" id="fsStop">${esc(t('stop'))}</button><button type="button" class="btn" id="fsNext">${esc(t('br2_fs_next'))} →</button></div>`;
    document.body.appendChild(d); fs = { d, slides, i: Math.max(0, start || 0), prev };
    const cur = () => fs.slides[fs.i], flang = () => $('input[name=fsLang]:checked', d).value;
    const render = (spk) => {
      const s = cur(), l = flang(), txt = typeof s.get === 'function' ? s.get(l) : s.text, sl = typeof s.get === 'function' ? s.getLang(l) : (s.lang || l);
      $('#fsEm', d).innerHTML = s.picture ? `<img src="${esc(s.picture)}" alt="" />` : esc(s.icon || ''); $('#fsLabel', d).textContent = s.label || ''; const tx = $('#fsText', d); tx.textContent = txt; tx.lang = sl;
      $('#fsCount', d).textContent = `${fs.i + 1} / ${fs.slides.length}`; $('#fsPrev', d).disabled = fs.i === 0; $('#fsNext', d).disabled = fs.i === fs.slides.length - 1;
      if (spk && $('#fsAuto', d).checked) fsSpeak();
    };
    const fsSpeak = () => { const s = cur(), l = flang(), txt = typeof s.get === 'function' ? s.get(l) : s.text, sl = typeof s.get === 'function' ? s.getLang(l) : (s.lang || l); const v = voiceState(sl); if (v !== 'ok') { $('#fsText', d).setAttribute('data-warn', t(v === 'novoice' ? 'br2_no_voice' : 'br2_no_tts', { lang: ENNAMES[sl] })); toast(t(v === 'novoice' ? 'br2_no_voice' : 'br2_no_tts', { lang: ENNAMES[sl] })); return; } IA.speak(txt, t('nav_bridge'), sl); };
    $('#fsPrev', d).onclick = () => { if (fs.i > 0) { fs.i--; render(true); } };
    $('#fsNext', d).onclick = () => { if (fs.i < fs.slides.length - 1) { fs.i++; render(true); } };
    $('#fsSpeak', d).onclick = fsSpeak; $('#fsStop', d).onclick = () => IA.stopSpeaking(); $('#fsExit', d).onclick = closeFull;
    $('#fsAuto', d).onchange = (e) => { S.fsAuto = e.target.checked; persist(); };
    $$('input[name=fsLang]', d).forEach((r) => r.addEventListener('change', () => render(false)));
    d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); $('#fsNext', d).click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#fsPrev', d).click(); } });
    d.addEventListener('cancel', (e) => { e.preventDefault(); closeFull(); });
    d.showModal(); render(false); $('#fsExit', d).focus();
    try { if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); } catch { /* the page is already full-window, so this is optional */ }
  }
  function closeFull() {
    if (!fs) return; const { d, prev } = fs; fs = null; IA.stopSpeaking();
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* ignore */ }
    d.close(); d.remove(); if (prev && document.contains(prev) && prev.focus) prev.focus();
  }
  document.addEventListener('fullscreenchange', () => { /* leaving browser full screen keeps the page full-window until Exit */ });
  $('#brFull').onclick = () => {
    const slides = [], v = text$().value.trim();
    if (v) slides.push({ text: v, lang: lang(), label: t('bridge_text'), icon: '💬' });
    shown.forEach((c) => slides.push({ get: (l) => textOf(c, c.builtin ? l : textLang(c, l)).trim(), getLang: (l) => (c.builtin ? l : textLang(c, l)), label: labelOf(c, lang()), icon: c.icon, picture: c.picture }));
    if (!slides.length) { say('#brStatus', 'bridge_empty'); return; }
    openFull(slides, 0);
  };

  /* ---------- listen to the other person ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let hear = null;
  const hearLang = () => ($('input[name=brHearLang]:checked') || {}).value || 'en';
  function stopHearing(msg) {
    if (hear) { const h = hear; hear = null; h.onend = null; try { h.stop(); } catch { /* already stopped */ } }
    $('#brHear').setAttribute('aria-pressed', 'false'); $('#brHearTxt').textContent = t('bridge_hear'); $('#brHearState').textContent = msg || t('br2_not_listening'); $('#brHearState').classList.remove('on');
  }
  $('#brHear').onclick = () => {
    if (!SR) { $('#brHearStatus').textContent = t('stt_unsupported'); return; }
    if (hear) { stopHearing(); $('#brHearStatus').textContent = ''; return; }
    IA.stopCommands();
    const r = new SR(), hl = hearLang(); r.lang = I18N.speech[hl]; r.continuous = true; r.interimResults = true;
    let finalText = $('#brHeard').value ? $('#brHeard').value + ' ' : '';
    r.onresult = (ev) => { let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const tr = ev.results[i][0].transcript; if (ev.results[i].isFinal) finalText += tr + ' '; else interim += tr; } $('#brHeard').value = (finalText + interim).trim(); };
    r.onerror = (ev) => {
      const denied = ev.error === 'not-allowed' || ev.error === 'service-not-allowed';
      $('#brHearStatus').textContent = denied ? t('br2_mic_denied') : ev.error === 'no-speech' ? t('stt_nospeech') : ev.error === 'language-not-supported' ? t('br2_lang_unsupported', { lang: ENNAMES[hl] }) : t('stt_stopped');
      if (ev.error !== 'no-speech') stopHearing(denied ? t('br2_not_listening') : '');
    };
    r.onend = () => { if (hear === r) { try { r.start(); } catch { stopHearing(); } } };
    try {
      r.start(); hear = r; $('#brHear').setAttribute('aria-pressed', 'true'); $('#brHearTxt').textContent = t('bridge_hear_stop');
      $('#brHearState').textContent = t('br2_listening', { lang: ENNAMES[hl] }); $('#brHearState').classList.add('on'); $('#brHearStatus').textContent = t('br2_mic_note');
    } catch { $('#brHearStatus').textContent = t('stt_stopped'); }
  };
  $$('input[name=brHearLang]').forEach((r) => r.addEventListener('change', () => { if (!r.checked) return; S.hearLang = r.value; persist(); if (hear) { stopHearing(); $('#brHear').click(); } }));
  $('#brHearClear').onclick = () => { $('#brHeard').value = ''; say('#brHearStatus', 'br2_heard_cleared'); };
  $('#brHearRead').onclick = () => speak($('#brHeard').value, scriptOf($('#brHeard').value, hearLang()), '#brHearStatus');
  $('#brHearCopy').onclick = async () => {
    const v = $('#brHeard').value.trim(); if (!v) { say('#brHearStatus', 'nothing_copy'); return; }
    try { await navigator.clipboard.writeText(v); say('#brHearStatus', 'br2_copied'); }
    catch { const el = $('#brHeard'); el.removeAttribute('readonly'); el.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } el.setAttribute('readonly', ''); say('#brHearStatus', ok ? 'br2_copied' : 'br2_copy_fail'); }
  };

  /* ---------- quick communication: ten ready sentences, one tap to speak ---------- */
  const QUICK = [
    ['🆘', ['I need help.', 'எனக்கு உதவி தேவை.', 'मुझे मदद चाहिए।']], ['🍽️', ['I am hungry.', 'எனக்குப் பசிக்கிறது.', 'मुझे भूख लगी है।']],
    ['🥤', ['I am thirsty.', 'எனக்குத் தாகமாக இருக்கிறது.', 'मुझे प्यास लगी है।']], ['🤒', ['I am feeling unwell.', 'எனக்கு உடல்நிலை சரியில்லை.', 'मेरी तबीयत ठीक नहीं है।']],
    ['😣', ['I am in pain.', 'எனக்கு வலிக்கிறது.', 'मुझे दर्द हो रहा है।']], ['👨‍👩‍👧', ['Please call my family.', 'தயவுசெய்து என் குடும்பத்தினரை அழையுங்கள்.', 'कृपया मेरे परिवार को बुलाइए।']],
    ['🚻', ['I need to use the toilet.', 'நான் கழிவறையைப் பயன்படுத்த வேண்டும்.', 'मुझे शौचालय जाना है।']], ['🤷', ["I don't understand.", 'எனக்குப் புரியவில்லை.', 'मुझे समझ नहीं आया।']],
    ['🐢', ['Please speak slowly.', 'தயவுசெய்து மெதுவாகப் பேசுங்கள்.', 'कृपया धीरे बोलिए।']], ['🙏', ['Thank you.', 'நன்றி.', 'धन्यवाद।']]
  ];
  function renderQuick() {
    const l = lang();
    $('#brQuickList').innerHTML = QUICK.map((q, i) => `<li><button type="button" class="br-q" data-q="${i}" lang="${l}" aria-label="${esc(t('br3_q_say', { text: q[1][IDX[l]] }))}"><span class="em" aria-hidden="true">${q[0]}</span><span class="br-q-t">${esc(q[1][IDX[l]])}</span></button></li>`).join('');
  }
  $('#brQuickList').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (!b) return; const l = lang(); speak(QUICK[Number(b.dataset.q)][1][IDX[l]], l, '#brQuickStatus'); });

  /* ---------- text size and high contrast for this page (kept on this device) ---------- */
  const SIZES = ['s', 'm', 'l', 'xl'];
  function applyLook() {
    const v = $('#view-bridge'), sz = SIZES.includes(S.bsize) ? S.bsize : 'm';
    v.dataset.bsize = sz; v.dataset.hc = S.hc ? 'on' : 'off';
    $$('.br-size').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bs === sz))); $('#brHc').checked = !!S.hc;
  }
  $$('.br-size').forEach((b) => { b.onclick = () => { S.bsize = b.dataset.bs; persist(); applyLook(); }; });
  $('#brHc').onchange = () => { S.hc = $('#brHc').checked; persist(); applyLook(); };

  /* ---------- six tabs: one feature at a time ---------- */
  const TABS = ['quick', 'build', 'cards', 'mine', 'favs', 'listen'];
  function updateMini() { const v = text$().value.trim(); $('#brMiniText').textContent = v || t('br4_mini_empty'); $('#brMiniSpeak').disabled = !v; }
  function showTab(id, opts = {}) {
    if (!TABS.includes(id)) id = 'quick';
    if (id !== br.tab) { br.prevTab = br.tab; if (br.tab === 'listen') stopHearing(); }
    br.tab = id;
    TABS.forEach((x) => {
      const on = x === id, tb = $('#brTab_' + x), p = $('#brP_' + x);
      tb.setAttribute('aria-selected', String(on)); tb.tabIndex = on ? 0 : -1; p.hidden = !on;
    });
    if (id === 'build' || id === 'cards') updateMini();
    if (opts.focus) { const tb = $('#brTab_' + id); tb.focus(); }
    if (opts.scroll !== false) { const top = $('#view-bridge .br-tabs'); if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' }); }
  }
  $$('.br-tab').forEach((tb) => { tb.onclick = () => showTab(tb.dataset.bt); });
  $('#view-bridge .br-tabs').addEventListener('keydown', (e) => {
    const i = TABS.indexOf(br.tab); let n = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % TABS.length; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + TABS.length - 1) % TABS.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = TABS.length - 1;
    if (n < 0) return; e.preventDefault(); showTab(TABS[n], { focus: true, scroll: false });
  });
  $$('.br-back').forEach((x) => { x.onclick = () => { const to = br.prevTab && br.prevTab !== br.tab ? br.prevTab : 'quick'; showTab(to, { focus: true }); }; });
  $('#brMiniOpen').onclick = () => { showTab('build'); text$().focus(); };
  $('#brMiniSpeak').onclick = () => { const v = text$().value.trim(); if (v) speak(v, scriptOf(v, lang()), '#brMiniStatus'); };
  text$().addEventListener('input', updateMini);

  /* ---------- page wiring ---------- */
  function renderStatic() {
    applyLook(); renderQuick(); fillCats($('#brfCat'), false); fillCats($('#brsCat'), true); renderCards(); renderMine(); renderSentences(); renderStrip(); renderSugg();
    $('#brBig').checked = !!S.big; const r = $(`input[name=brLang][value=${lang()}]`); if (r) r.checked = true; const h = $(`input[name=brHearLang][value=${S.hearLang}]`); if (h) h.checked = true;
  }
  function enter() { renderStatic(); loadMine(); showTab(br.tab, { scroll: false }); }
  document.addEventListener('ia:view', (e) => { if (e.detail === 'bridge') enter(); else { stopHearing(); if (fs) closeFull(); br.tab = 'quick'; br.prevTab = 'quick'; } });
  document.addEventListener('ia:auth', () => { if (IA.view === 'bridge') loadMine(); });
  document.addEventListener('ia:lang', () => { if (IA.view === 'bridge') { const a = $('#brfCat').value, b = $('#brsCat').value; renderStatic(); $('#brfCat').value = a; $('#brsCat').value = b; } });
  document.addEventListener('ia:voices', () => { if (IA.view === 'bridge') renderSugg(); });
  window.addEventListener('pagehide', () => stopHearing());
  renderStatic();
  if (IA.view === 'bridge' || /^#\/bridge/.test(location.hash)) enter();
})();
