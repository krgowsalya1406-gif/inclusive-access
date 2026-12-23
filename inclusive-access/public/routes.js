/* Accessible Routes: place discovery on a Leaflet / OpenStreetMap map, access details, route planning,
   barrier reports. Uses only real data: places come from OpenStreetMap (Overpass), routes from the OpenStreetMap
   routing service, reports from this site's database. Nothing is invented; "not recorded" is never treated as "accessible".
   Saved and recently viewed places stay on this device. No API keys are used or needed. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, $$, esc, t, api, toast, store } = IA;
  const busy = (btn, on) => { btn.disabled = on; btn.setAttribute('aria-busy', String(on)); };
  const spinner = (msg) => `<span class="spin" aria-hidden="true"></span>${esc(msg)}`;
  const scripts = {};
  const loadScript = (src) => (scripts[src] ||= new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; bad(new Error(src)); }; document.head.appendChild(s); }));
  const loadCss = (href) => (scripts[href] ||= new Promise((ok, bad) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = ok; l.onerror = () => { delete scripts[href]; bad(new Error(href)); }; document.head.appendChild(l); }));
  const LOC = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };
  const loc = () => LOC[IA.prefs.lang] || 'en-IN';
  const fmtDate = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }); };

  const rt = { map: null, lg: null, rlg: null, pick: null, pickMark: null, center: { lat: 8.1833, lng: 77.4119 }, items: [], reports: [], cats: [], shown: [], sel: null, from: null, to: null, routes: [], ri: 0, view: 'both' };
  const WC = { yes: 'y', designated: 'y', limited: 'l', no: 'n' };
  const LETTER = { y: 'Y', l: 'L', n: 'N', u: '?' };
  const SYM = { y: '✓', l: '~', n: '✕', u: '?' };
  const haversine = (a, b) => { const R = 6371000, r = (x) => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const pinIcon = (cls, ch) => window.L.divIcon({ className: '', html: `<div class="pin ${cls}">${ch}</div>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
  const km = (m) => (m < 950 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

  /* ---------- device storage: saved + recent places ---------- */
  const getL = (k) => { const v = store.get(k, []); return Array.isArray(v) ? v : []; };
  const keep = (it) => ({ id: it.id, name: it.name || '', kind: it.kind, lat: it.lat, lng: it.lng, cls: it.cls });
  const isFav = (id) => getL('ia_rt_fav').some((x) => x.id === id);

  /* ---------- map ---------- */
  async function initMap() {
    if (rt.map) { rt.map.invalidateSize(); return; }
    try { await loadCss('/vendor/leaflet/leaflet.css'); await loadScript('/vendor/leaflet/leaflet.js'); }
    catch { $('#rtStatus').textContent = t('routes_lib_fail'); return; }
    rt.map = window.L.map('rtMap', { zoomControl: true }).setView([rt.center.lat, rt.center.lng], 14);
    const tiles = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, keepBuffer: 4, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' });
    // Tell the person clearly if the map provider is not answering (never silently show a blank or error tile)
    let bad = 0, good = 0; const note = $('#rtTileNote');
    tiles.on('tileload', () => { good++; if (note && good > 0) note.hidden = true; });
    tiles.on('tileerror', () => { bad++; if (note && bad >= 3 && good === 0) note.hidden = false; });
    tiles.addTo(rt.map);
    rt.lg = window.L.layerGroup().addTo(rt.map); rt.rlg = window.L.layerGroup().addTo(rt.map);
    rt.map.on('click', (e) => setPick(e.latlng.lat, e.latlng.lng));
    setPick(rt.center.lat, rt.center.lng, true);
  }
  function setPick(lat, lng, quiet) {
    rt.center = { lat, lng }; rt.pick = { lat, lng, name: '', ref: '' };
    if (rt.map) { if (rt.pickMark) rt.pickMark.setLatLng([lat, lng]); else rt.pickMark = window.L.marker([lat, lng], { title: t('routes_chosen'), keyboard: false, zIndexOffset: 1000 }).addTo(rt.map); }
    showPick(); if (!quiet) $('#rtStatus').textContent = t('routes_chosen_hint');
  }
  function showPick() {
    const p = rt.pick, s = p ? t('routes_chosen_at', { lat: p.lat.toFixed(5), lng: p.lng.toFixed(5) }) : t('rt2_loc_none');
    $('#rtPick').textContent = s; $('#rtPickShow').textContent = p && p.name ? `${p.name} (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})` : s;
  }

  /* ---------- finding places ---------- */
  const geocode = async (q) => {
    const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('geo'); const a = await res.json(); return a.length ? { lat: +a[0].lat, lng: +a[0].lon, label: a[0].display_name } : null;
  };
  $('#rtSearchForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const q = $('#rtQuery').value.trim(); if (!q) { $('#rtStatus').textContent = t('routes_need_q'); $('#rtQuery').focus(); return; }
    $('#rtStatus').innerHTML = spinner(t('routes_searching'));
    try {
      const g = await geocode(q); if (!g) { $('#rtStatus').textContent = t('routes_notfound'); return; }
      await initMap(); rt.map.setView([g.lat, g.lng], 16); setPick(g.lat, g.lng, true); $('#rtStatus').textContent = t('routes_found_place', { name: g.label.slice(0, 80) });
    } catch { $('#rtStatus').textContent = t('routes_search_fail'); }
  });
  const here = () => new Promise((ok, bad) => { if (!navigator.geolocation) return bad(Object.assign(new Error('none'), { code: 0 })); navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), bad, { enableHighAccuracy: true, timeout: 15000 }); });
  const geoMsg = (err) => (!err || err.code === 0 ? t('routes_geo_none') : err.code === 1 ? t('routes_geo_denied') : t('routes_geo_fail'));
  $('#rtLocate').onclick = async () => {
    $('#rtStatus').innerHTML = spinner(t('routes_locating'));
    try { const p = await here(); await initMap(); rt.map.setView([p.lat, p.lng], 16); setPick(p.lat, p.lng, true); $('#rtStatus').textContent = t('routes_located'); }
    catch (err) { $('#rtStatus').textContent = geoMsg(err); }
  };

  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  async function overpass(q) {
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
  const placesQuery = (lat, lng, r) => {
    const a = `(around:${r},${lat},${lng})`;
    return `[out:json][timeout:25];(nwr["wheelchair"]${a};nwr["toilets:wheelchair"]${a};node["highway"="elevator"]${a};nwr["ramp:wheelchair"]${a};`
      + `nwr["name"]["amenity"~"^(hospital|clinic|doctors|college|university|school|restaurant|cafe|townhall|library|post_office|community_centre|courthouse|police|bus_station)$"]${a};`
      + `nwr["name"]["railway"~"^(station|halt)$"]${a};nwr["name"]["shop"~"^(mall|supermarket|department_store)$"]${a};nwr["amenity"="toilets"]${a};);out center meta tags 300;`;
  };

  /* what kind of place is it? */
  const CAT_ORDER = ['health', 'college', 'school', 'food', 'public', 'transport', 'shopping', 'toilets', 'other'];
  function catKey(tg) {
    const a = tg.amenity || '';
    if (['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy'].includes(a) || tg.healthcare) return 'health';
    if (['college', 'university'].includes(a)) return 'college';
    if (['school', 'kindergarten'].includes(a)) return 'school';
    if (['restaurant', 'cafe', 'fast_food', 'food_court', 'pub', 'bar'].includes(a)) return 'food';
    if (['townhall', 'library', 'post_office', 'police', 'fire_station', 'community_centre', 'courthouse', 'public_building'].includes(a) || ['public', 'government'].includes(tg.building) || tg.office === 'government') return 'public';
    if (['station', 'halt', 'tram_stop'].includes(tg.railway) || tg.public_transport === 'station' || ['bus_station', 'ferry_terminal'].includes(a) || tg.highway === 'bus_stop') return 'transport';
    if (['mall', 'supermarket', 'department_store'].includes(tg.shop) || tg.shop) return 'shopping';
    if (a === 'toilets') return 'toilets';
    return 'other';
  }
  const kindOf = (tags) => ['amenity', 'shop', 'tourism', 'leisure', 'healthcare', 'office', 'public_transport', 'railway', 'highway', 'building'].map((k) => tags[k] && `${k === 'highway' && tags[k] === 'elevator' ? 'lift' : tags[k]}`.replace(/_/g, ' ')).find(Boolean) || t('routes_place_generic');
  const addressOf = (tg) => tg['addr:full'] || [[tg['addr:housenumber'], tg['addr:street']].filter(Boolean).join(' '), tg['addr:suburb'] || tg['addr:neighbourhood'], tg['addr:city'] || tg['addr:town'] || tg['addr:village'], tg['addr:postcode']].filter(Boolean).join(', ');
  function toItem(el) {
    const tags = el.tags || {}, lat = el.lat ?? (el.center && el.center.lat), lng = el.lon ?? (el.center && el.center.lon);
    if (lat == null || lng == null) return null;
    const wc = tags.wheelchair, lift = tags.highway === 'elevator';
    return { id: `${el.type}/${el.id}`, lat, lng, name: tags.name || tags['name:en'] || null, kind: kindOf(tags), cat: lift ? 'other' : catKey(tags), wc, cls: WC[wc] || 'u', tags, lift, ts: el.timestamp || '', addr: addressOf(tags) };
  }

  /* the nine access details, each only from what is recorded */
  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
  function features(it) {
    const tg = it.tags, F = [], add = (key, cls, detail) => F.push({ key, cls, detail: detail || '' });
    add('entrance', tg.entrance && tg.wheelchair ? (WC[tg.wheelchair] || 'u') : 'u', tg.entrance ? String(tg.entrance).replace(/_/g, ' ') : '');
    const rw = tg['ramp:wheelchair'] || (tg.ramp === 'yes' ? 'yes' : tg.ramp === 'no' ? 'no' : '');
    add('ramp', rw ? (WC[rw] || 'u') : 'u', '');
    const sc = tg.step_count != null ? num(tg.step_count) : null;
    add('stepfree', sc === null ? 'u' : sc === 0 ? 'y' : 'n', sc ? t('rt2_steps_n', { n: sc }) : '');
    const tw = tg['toilets:wheelchair'] || (tg.amenity === 'toilets' ? tg.wheelchair : '');
    add('toilet', tw ? (WC[tw] || 'u') : 'u', '');
    add('lift', it.lift || tg.elevator === 'yes' ? 'y' : tg.elevator === 'no' ? 'n' : 'u', it.lift ? t('row_lift_here') : '');
    const cd = tg['capacity:disabled'];
    add('parking', cd === 'no' ? 'n' : cd != null && num(cd) > 0 ? 'y' : tg.parking_space === 'disabled' ? 'y' : 'u', num(cd) > 0 ? t('rt2_spaces_n', { n: num(cd) }) : '');
    const w = num(tg['door:width'] ?? tg['entrance:width']);
    add('wide', w === null ? 'u' : w >= 0.9 ? 'y' : 'l', w === null ? '' : t('rt2_width_rec', { w: String(tg['door:width'] ?? tg['entrance:width']) }));
    const tp = tg.tactile_paving;
    add('tactile', tp === 'yes' ? 'y' : tp === 'no' ? 'n' : ['incomplete', 'partial'].includes(tp) ? 'l' : 'u', '');
    const au = tg['traffic_signals:sound'] || tg.speech_output || tg['speech_output:en'] || tg.audio_description;
    add('audio', au ? (au === 'no' ? 'n' : 'y') : 'u', '');
    return F;
  }
  const stText = (c) => t('rt2_st_' + c);
  const statusText = (it) => (it.cls === 'y' ? t('wc_yes') : it.cls === 'l' ? t('wc_limited') : it.cls === 'n' ? t('wc_no') : t('wc_unknown'));
  const nameOf = (it) => it.name || `${it.kind[0].toUpperCase()}${it.kind.slice(1)}`;
  const catLabel = (c) => t('bar_' + c);
  const badge = (cls) => `<span class="rt-badge s-${cls}"><span aria-hidden="true">${SYM[cls]}</span> ${esc(stText(cls))}</span>`;

  function detailsHtml(it) {
    const tg = it.tags, F = features(it);
    const rows = [[t('row_wc'), it.wc ? `${t('wc_val_' + it.wc) || it.wc}` : t('wc_unknown'), '']];
    F.forEach((f) => rows.push([t('rt2_ft_' + f.key), f.cls === 'u' ? stText('u') : stText(f.cls) + (f.detail ? ` (${f.detail})` : ''), f.cls]));
    if (tg['wheelchair:description']) rows.push([t('row_notes'), tg['wheelchair:description'], '']);
    return `<dl class="rt-dl">${rows.map(([k, v, c]) => `<div><dt>${esc(k)}</dt><dd>${c ? `<span class="rt-dot s-${c}" aria-hidden="true">${SYM[c]}</span> ` : ''}${esc(v)}</dd></div>`).join('')}</dl>`;
  }
  const osmDir = (it) => `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=%3B${it.lat}%2C${it.lng}`;

  /* ---------- filtering, sorting ---------- */
  const ACC_ORDER = { y: 0, l: 1, u: 2, n: 3 };
  function filtered() {
    const yes = $('#rtYes').checked, cat = $('#rtCatF').value, st = $('#rtStF').value, q = $('#rtName').value.trim().toLowerCase(), sort = $('#rtSort').value;
    let list = rt.items.filter((i) => (!yes || i.cls === 'y') && (cat === 'all' || i.cat === cat) && (st === 'all' || st === i.cls) && (!q || `${nameOf(i)} ${i.kind} ${i.addr}`.toLowerCase().includes(q)))
      .map((i) => ({ ...i, d: haversine(rt.center, i) }));
    list.sort((a, b) => (sort === 'name' ? nameOf(a).localeCompare(nameOf(b)) : sort === 'acc' ? ACC_ORDER[a.cls] - ACC_ORDER[b.cls] || a.d - b.d : a.d - b.d));
    let reps = [];
    if (cat === 'all' && (st === 'all' || st === 'r') && !yes) reps = rt.reports.filter((r) => !q || `${r.place_name} ${r.description}`.toLowerCase().includes(q)).map((r) => ({ ...r, d: haversine(rt.center, r) })).sort((a, b) => a.d - b.d);
    if (st === 'r') list = [];
    return { list, reps };
  }
  const anyFilter = () => $('#rtYes').checked || $('#rtCatF').value !== 'all' || $('#rtStF').value !== 'all' || $('#rtName').value.trim() || $('#rtSort').value !== 'dist';

  function popupHtml(it, idx) {
    const F = features(it).filter((f) => f.cls !== 'u').slice(0, 3);
    return `<div class="rt-pop"><h3>${esc(nameOf(it))}</h3><p class="meta">${esc(t('rt2_c_' + it.cat))} · ${esc(it.kind)}</p>
      <p>${badge(it.cls)}</p><p class="meta">${esc(it.addr || t('rt2_addr_none'))} · ${km(it.d)}</p>
      ${F.length ? `<ul class="rt-pl">${F.map((f) => `<li>${SYM[f.cls]} ${esc(t('rt2_ft_' + f.key))}: ${esc(stText(f.cls))}</li>`).join('')}</ul>` : `<p class="meta">${esc(t('routes_no_more'))}</p>`}
      <p class="meta">${esc(it.ts ? t('rt2_updated', { d: fmtDate(it.ts) }) : t('rt2_updated_none'))}</p>
      <div class="btn-row"><button type="button" class="btn ghost sm" data-pop="details" data-i="${idx}">${esc(t('rt2_details'))}</button><button type="button" class="btn ghost sm" data-pop="route" data-i="${idx}">${esc(t('rt2_route_here'))}</button>
        <a class="btn ghost sm" href="${esc(osmDir(it))}" target="_blank" rel="noopener noreferrer">${esc(t('rt2_dir'))}</a><button type="button" class="btn ghost sm" data-pop="report" data-i="${idx}">${esc(t('rt2_report_b'))}</button></div></div>`;
  }
  function repPopup(r) { return `<div class="rt-pop"><h3>${esc(catLabel(r.category))}</h3><p><span class="rt-badge s-r"><span aria-hidden="true">!</span> ${esc(t('rt2_unver'))}</span></p>${r.place_name ? `<p><strong>${esc(r.place_name)}</strong></p>` : ''}<p>${esc(r.description)}</p><p class="meta">${esc(fmtDate(r.created_at))}</p></div>`; }

  function renderPlaces() {
    if (!rt.map) return;
    rt.lg.clearLayers(); const { list, reps } = filtered(), html = [];
    list.forEach((it, idx) => {
      const nm = nameOf(it), fav = isFav(it.id);
      const mk = window.L.marker([it.lat, it.lng], { icon: pinIcon(it.cls, LETTER[it.cls]), title: `${nm}: ${statusText(it)}`, alt: nm, keyboard: true }).addTo(rt.lg);
      mk.bindPopup(popupHtml(it, idx), { maxWidth: 300 }); mk.on('click', () => remember(it)); it.marker = mk; it.idx = idx;
      html.push(`<li class="rt-pc" id="rtp${idx}" data-id="${esc(it.id)}"><div class="rt-pc-h"><span class="lg ${it.cls}" aria-hidden="true">${LETTER[it.cls]}</span><div><h3>${esc(nm)}</h3><p class="meta">${esc(t('rt2_c_' + it.cat))} · ${esc(it.kind)} · ${km(it.d)}</p></div>${badge(it.cls)}</div>
        <p class="meta">${esc(it.addr || t('rt2_addr_none'))}</p>${detailsHtml(it)}
        <p class="meta">${esc(it.ts ? t('rt2_updated', { d: fmtDate(it.ts) }) : t('rt2_updated_none'))}</p>
        <div class="btn-row"><button type="button" class="btn ghost sm" data-show="${idx}">${esc(t('routes_show_map'))}</button><button type="button" class="btn ghost sm" data-route="${idx}">${esc(t('rt2_route_here'))}</button>
          <a class="btn ghost sm" href="${esc(osmDir(it))}" target="_blank" rel="noopener noreferrer">${esc(t('rt2_dir'))}<span class="sr"> ${esc(nm)}</span></a>
          <button type="button" class="btn ghost sm" data-fav="${idx}" aria-pressed="${fav}">${esc(t(fav ? 'rt2_saved_b' : 'rt2_save'))}<span class="sr"> ${esc(nm)}</span></button>
          <button type="button" class="btn ghost sm" data-share="${idx}">${esc(t('rt2_share'))}<span class="sr"> ${esc(nm)}</span></button>
          <button type="button" class="btn ghost sm" data-rep="${idx}">${esc(t('rt2_report_b'))}<span class="sr"> ${esc(nm)}</span></button></div>
        <details class="rt-more"><summary>${esc(t('rt2_more'))}</summary><div class="btn-row"><button type="button" class="btn ghost sm" data-wrong="${idx}">${esc(t('rt2_wrong'))}</button><a class="btn ghost sm" href="https://www.openstreetmap.org/${esc(it.id)}" target="_blank" rel="noopener noreferrer">${esc(t('routes_osm'))}</a></div></details></li>`);
    });
    reps.forEach((r) => {
      window.L.marker([r.lat, r.lng], { icon: pinIcon('r', '!'), title: `${t('routes_report_lg')}: ${catLabel(r.category)}`, keyboard: true }).addTo(rt.lg).bindPopup(repPopup(r), { maxWidth: 280 });
      html.push(`<li class="rt-pc rt-rep"><div class="rt-pc-h"><span class="lg r" aria-hidden="true">!</span><div><h3>${esc(catLabel(r.category))}</h3><p class="meta">${esc(km(r.d))} · ${esc(fmtDate(r.created_at))}</p></div><span class="rt-badge s-r"><span aria-hidden="true">!</span> ${esc(t('rt2_unver'))}</span></div>${r.place_name ? `<p><strong>${esc(r.place_name)}</strong></p>` : ''}<p>${esc(r.description)}</p></li>`);
    });
    $('#rtList').innerHTML = html.join(''); rt.shown = list;
    $('#rtCount').textContent = html.length ? t('rt2_count', { n: list.length, m: reps.length }) : '';
    const empty = $('#rtEmpty');
    if (!html.length) {
      const noItems = !rt.items.length && !rt.reports.length;
      empty.hidden = false;
      empty.innerHTML = `<p class="rt-empty-ic" aria-hidden="true">🗺️</p><h3>${esc(t(noItems ? 'rt2_empty_none' : 'rt2_empty_h'))}</h3><p>${esc(t(noItems ? 'rt2_empty_none_p' : 'rt2_empty_p'))}</p>
        <ul class="rt-tips"><li>${esc(t('rt2_tip_dist'))}</li><li>${esc(t('rt2_tip_filters'))}</li><li>${esc(t('rt2_tip_move'))}</li></ul>
        <div class="btn-row"><button type="button" class="btn solid" id="rtEBig">${esc(t('rt2_e_big'))}</button>${anyFilter() ? `<button type="button" class="btn ghost" id="rtEClear">${esc(t('rt2_clear'))}</button>` : ''}</div>`;
    } else { empty.hidden = true; empty.innerHTML = ''; }
  }
  $('#rtEmpty').addEventListener('click', (e) => {
    if (e.target.closest('#rtEClear')) clearFilters();
    if (e.target.closest('#rtEBig')) { const s = $('#rtRadius'), i = Math.min(s.options.length - 1, s.selectedIndex + 1); if (i === s.selectedIndex) { toast(t('rt2_max_dist')); return; } s.selectedIndex = i; $('#rtGo').click(); }
  });

  /* ---------- saved + recent ---------- */
  function remember(it) { const k = keep(it); store.set('ia_rt_recent', [k, ...getL('ia_rt_recent').filter((x) => x.id !== it.id)].slice(0, 8)); renderMini(); }
  function renderMini() {
    const row = (x, kind) => `<li><button type="button" class="btn ghost sm" data-go="${esc(x.id)}" data-k="${kind}">${esc(x.name || x.kind)}<span class="sr">: ${esc(t('routes_show_map'))}</span></button>${kind === 'fav' ? `<button type="button" class="btn ghost sm" data-unfav="${esc(x.id)}">${esc(t('rt2_remove'))}<span class="sr"> ${esc(x.name || x.kind)}</span></button>` : ''}</li>`;
    const f = getL('ia_rt_fav'), r = getL('ia_rt_recent');
    $('#rtFavList').innerHTML = f.length ? f.map((x) => row(x, 'fav')).join('') : `<li class="meta">${esc(t('rt2_none_saved'))}</li>`;
    $('#rtRecList').innerHTML = r.length ? r.map((x) => row(x, 'rec')).join('') : `<li class="meta">${esc(t('rt2_none_recent'))}</li>`;
    $('#rtRecClear').hidden = !r.length;
  }
  async function goTo(x) { await initMap(); rt.map.setView([x.lat, x.lng], 17); setPick(x.lat, x.lng, true); rt.pick.name = x.name || ''; rt.pick.ref = x.id; showPick(); $('#rtGo').click(); $('#rtMap').scrollIntoView({ block: 'center' }); }
  $('#view-routes').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { const x = getL(g.dataset.k === 'fav' ? 'ia_rt_fav' : 'ia_rt_recent').find((y) => y.id === g.dataset.go); if (x) goTo(x); }
    const u = e.target.closest('[data-unfav]');
    if (u) { store.set('ia_rt_fav', getL('ia_rt_fav').filter((x) => x.id !== u.dataset.unfav)); renderMini(); renderPlaces(); toast(t('rt2_fav_removed')); }
  });
  $('#rtRecClear').onclick = () => { store.set('ia_rt_recent', []); renderMini(); toast(t('rt2_recent_cleared')); };

  /* ---------- place actions (list cards and map popups share them) ---------- */
  const placeAt = (i) => rt.shown[+i];
  function toRoute(it) { rt.to = { lat: it.lat, lng: it.lng, label: nameOf(it) }; $('#rtTo').value = nameOf(it); $('#rtPlan').scrollIntoView({ block: 'start' }); $('#rtFrom').focus({ preventScroll: true }); toast(t('rt2_dest_set', { n: nameOf(it) })); }
  function toReport(it, wrong) {
    rt.pick = { lat: it.lat, lng: it.lng, name: nameOf(it), ref: it.id }; if (rt.pickMark) rt.pickMark.setLatLng([it.lat, it.lng]); showPick();
    $('#rtPlace').value = nameOf(it); if (wrong) $('#rtCat').value = 'wrong_info'; $('#rtRepStatus').textContent = t('rt2_prefill', { n: nameOf(it) });
    $('#rtReport').scrollIntoView({ block: 'start' }); $('#rtCat').focus({ preventScroll: true });
  }
  async function share(it) {
    const text = `${nameOf(it)} (${it.kind}): ${statusText(it)}. ${it.addr || ''} https://www.openstreetmap.org/${it.id}`.replace(/\s+/g, ' ').trim();
    if (navigator.share) { try { await navigator.share({ title: nameOf(it), text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); toast(t('rt2_copied')); } catch { toast(text); }
  }
  function toggleFav(it) {
    const f = getL('ia_rt_fav'), on = f.some((x) => x.id === it.id);
    store.set('ia_rt_fav', on ? f.filter((x) => x.id !== it.id) : [keep(it), ...f].slice(0, 30)); toast(t(on ? 'rt2_fav_removed' : 'rt2_fav_added')); renderMini();
    const b = document.querySelector(`[data-fav="${it.idx}"]`); if (b) { b.setAttribute('aria-pressed', String(!on)); b.firstChild.textContent = t(on ? 'rt2_save' : 'rt2_saved_b'); }
  }
  function act(kind, it) {
    if (!it) return;
    if (kind === 'show') { rt.map.setView([it.lat, it.lng], 18); it.marker.openPopup(); remember(it); $('#rtMap').scrollIntoView({ block: 'center' }); }
    if (kind === 'route') toRoute(it);
    if (kind === 'fav') toggleFav(it);
    if (kind === 'share') share(it);
    if (kind === 'rep') toReport(it, false);
    if (kind === 'wrong') toReport(it, true);
    if (kind === 'details') { const c = $(`#rtp${it.idx}`); if (c) { if (rt.view === 'map') setView('both'); c.scrollIntoView({ block: 'center' }); const h = c.querySelector('h3'); h.tabIndex = -1; h.focus({ preventScroll: true }); remember(it); } }
  }
  $('#rtList').addEventListener('click', (e) => {
    for (const k of ['show', 'route', 'fav', 'share', 'rep', 'wrong']) { const b = e.target.closest(`[data-${k}]`); if (b) { act(k, placeAt(b.dataset[k])); return; } }
  });
  $('#rtMap').addEventListener('click', (e) => { const b = e.target.closest('[data-pop]'); if (b) act(b.dataset.pop, placeAt(b.dataset.i)); });

  /* ---------- controls ---------- */
  function fillSelects() {
    const keepV = (s) => s.value;
    const fill = (sel, opts) => { const v = keepV(sel); sel.innerHTML = opts.map(([val, lbl]) => `<option value="${val}">${esc(lbl)}</option>`).join(''); if (opts.some((o) => o[0] === v)) sel.value = v; };
    fill($('#rtCatF'), [['all', t('rt2_c_all')], ...CAT_ORDER.map((c) => [c, t('rt2_c_' + c)])]);
    fill($('#rtStF'), [['all', t('rt2_s_all')], ['y', stText('y')], ['l', stText('l')], ['n', stText('n')], ['u', stText('u')], ['r', t('rt2_unver')]]);
    fill($('#rtSort'), [['dist', t('rt2_o_dist')], ['name', t('rt2_o_name')], ['acc', t('rt2_o_acc')]]);
    const cats = rt.cats.length ? rt.cats : ['no_ramp', 'steps_only', 'lift_broken', 'narrow_entrance', 'no_accessible_toilet', 'blocked_path', 'no_dropped_kerb', 'bad_surface', 'missing_tactile', 'other', 'wrong_info'];
    fill($('#rtCat'), cats.map((c) => [c, catLabel(c)]));
  }
  ['#rtYes', '#rtCatF', '#rtStF', '#rtSort'].forEach((s) => $(s).addEventListener('change', () => renderPlaces()));
  $('#rtName').addEventListener('input', () => renderPlaces());
  function clearFilters() { $('#rtYes').checked = false; $('#rtCatF').value = 'all'; $('#rtStF').value = 'all'; $('#rtSort').value = 'dist'; $('#rtName').value = ''; $('#rtRadius').value = '600'; renderPlaces(); toast(t('rt2_cleared')); }
  $('#rtClear').onclick = clearFilters;
  function setView(v) {
    rt.view = v; $('#rtGrid').dataset.view = v; $('#rtMapCol').hidden = v === 'list'; $('#rtListCol').hidden = v === 'map';
    [['both', '#rtVBoth'], ['map', '#rtVMap'], ['list', '#rtVList']].forEach(([k, s]) => $(s).setAttribute('aria-pressed', String(k === v)));
    if (v !== 'list' && rt.map) setTimeout(() => rt.map.invalidateSize(), 50);
  }
  $('#rtVBoth').onclick = () => setView('both'); $('#rtVMap').onclick = () => setView('map'); $('#rtVList').onclick = () => setView('list');

  async function loadReports(lat, lng, kmR) {
    try { const r = await api(`/barriers?lat=${lat}&lng=${lng}&km=${Math.max(0.5, kmR)}`); rt.cats = r.categories; return r.reports; } catch { return []; }
  }
  $('#rtGo').onclick = async () => {
    await initMap(); if (!rt.map) return;
    const btn = $('#rtGo'); busy(btn, true); $('#rtStatus').innerHTML = spinner(t('routes_loading'));
    const r = +$('#rtRadius').value;
    try {
      const [els, reps] = await Promise.all([overpass(placesQuery(rt.center.lat, rt.center.lng, r)), loadReports(rt.center.lat, rt.center.lng, r / 1000)]);
      rt.reports = reps; fillSelects(); const seen = new Set(); rt.items = els.map(toItem).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
      renderPlaces(); rt.map.fitBounds(window.L.latLng(rt.center.lat, rt.center.lng).toBounds(r * 2), { maxZoom: 17 });
      const shown = rt.shown.length;
      $('#rtStatus').textContent = shown ? t('routes_count', { n: shown, r }) : t('routes_none_found');
      if (IA.logActivity) IA.logActivity('route', t('act_route'));
    } catch (e) { console.error(e); $('#rtStatus').textContent = t('routes_data_fail'); }
    finally { busy(btn, false); }
  };
  $('#rtRefresh').onclick = () => $('#rtGo').click();

  /* ---------- route planner ---------- */
  const PROFILE = { foot: 'routed-foot', bike: 'routed-bike', car: 'routed-car' };
  const ps = (m) => { $('#rtPlanStatus').textContent = m; };
  const useMe = async (which) => {
    try { const p = await here(); rt[which] = { ...p, label: t('rt2_my_loc') }; $(which === 'from' ? '#rtFrom' : '#rtTo').value = t('rt2_my_loc'); ps(''); }
    catch (err) { ps(geoMsg(err)); }
  };
  $('#rtFromMe').onclick = () => useMe('from'); $('#rtToPick').onclick = () => { if (!rt.pick) { ps(t('rt2_loc_none')); return; } rt.to = { lat: rt.pick.lat, lng: rt.pick.lng, label: t('rt2_pick_lbl') }; $('#rtTo').value = rt.to.label; };
  $('#rtFromPick').onclick = () => { if (!rt.pick) { ps(t('rt2_loc_none')); return; } rt.from = { lat: rt.pick.lat, lng: rt.pick.lng, label: t('rt2_pick_lbl') }; $('#rtFrom').value = rt.from.label; };
  $('#rtToSel').onclick = () => { const it = rt.sel || (rt.shown[0] && null); if (!it) { ps(t('rt2_no_sel')); return; } toRoute(it); };
  $('#rtList').addEventListener('click', (e) => { const c = e.target.closest('.rt-pc[data-id]'); if (c) { const it = rt.shown.find((x) => x.id === c.dataset.id); if (it) rt.sel = it; } }, true);
  $('#rtMap').addEventListener('click', (e) => { const b = e.target.closest('[data-pop]'); if (b) { const it = placeAt(b.dataset.i); if (it) rt.sel = it; } }, true);
  ['#rtFrom', '#rtTo'].forEach((s, i) => $(s).addEventListener('input', () => { rt[i ? 'to' : 'from'] = null; }));

  async function resolve(which) {
    if (rt[which]) return rt[which];
    const q = $(which === 'from' ? '#rtFrom' : '#rtTo').value.trim(); if (!q) throw Object.assign(new Error('need'), { which });
    const g = await geocode(q); if (!g) throw Object.assign(new Error('nf'), { which, q }); rt[which] = { lat: g.lat, lng: g.lng, label: q }; return rt[which];
  }
  const sample = (pts, n) => { if (pts.length <= n) return pts; const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round(i * (pts.length - 1) / (n - 1))]); return out; };
  function distToLine(p, line) { // metres from a point to the nearest vertex pair (flat-earth approximation is fine at street scale)
    let best = Infinity; const kx = Math.cos(p.lat * Math.PI / 180) * 111320, ky = 110540;
    for (let i = 0; i < line.length - 1; i++) {
      const ax = (line[i][0] - p.lng) * kx, ay = (line[i][1] - p.lat) * ky, bx = (line[i + 1][0] - p.lng) * kx, by = (line[i + 1][1] - p.lat) * ky, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const u = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0; best = Math.min(best, Math.hypot(ax + u * dx, ay + u * dy));
    }
    return best;
  }
  async function checkRoute(route) {
    const line = route.geometry.coordinates, pts = sample(line, 60).map((c) => `${c[1].toFixed(5)},${c[0].toFixed(5)}`).join(',');
    const around = `(around:20,${pts})`;
    const q = `[out:json][timeout:25];(way["highway"="steps"]${around};way["wheelchair"="no"]${around};node["wheelchair"="no"]${around};node["kerb"="raised"]${around};);out center tags 100;`;
    const lats = line.map((c) => c[1]), lngs = line.map((c) => c[0]), mid = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
    const radius = Math.max(0.3, haversine({ lat: Math.min(...lats), lng: Math.min(...lngs) }, { lat: Math.max(...lats), lng: Math.max(...lngs) }) / 2000 + 0.1);
    const [els, reps] = await Promise.all([overpass(q).catch(() => null), loadReports(mid.lat, mid.lng, radius)]);
    const near = reps.filter((r) => distToLine(r, line) <= 30);
    if (els === null) return { checked: false, steps: [], noWc: [], kerbs: [], reports: near };
    const at = (el) => ({ lat: el.lat ?? (el.center && el.center.lat), lng: el.lon ?? (el.center && el.center.lon), id: `${el.type}/${el.id}`, name: (el.tags && el.tags.name) || '' });
    const steps = els.filter((e) => e.tags && e.tags.highway === 'steps').map(at), noWc = els.filter((e) => e.tags && e.tags.wheelchair === 'no' && e.tags.highway !== 'steps' && e.tags.kerb !== 'raised').map(at), kerbs = els.filter((e) => e.tags && e.tags.kerb === 'raised').map(at);
    return { checked: true, steps, noWc, kerbs, reports: near };
  }
  const score = (c) => c.steps.length * 3 + c.noWc.length * 2 + c.kerbs.length + c.reports.length * 2 + (c.checked ? 0 : 0.5);
  const phrase = (s, mod, name) => {
    const m = mod ? t('rt2_m_' + mod.replace(/ /g, '_')) : '', n = name || t('rt2_noname');
    if (s.maneuver.type === 'depart') return t('rt2_d_depart', { n });
    if (s.maneuver.type === 'arrive') return t('rt2_d_arrive');
    if (['turn', 'end of road', 'fork', 'on ramp', 'off ramp'].includes(s.maneuver.type) && mod) return t('rt2_d_turn', { m, n });
    return t('rt2_d_cont', { n });
  };
  function drawRoute() {
    if (!rt.map) return; rt.rlg.clearLayers(); const r = rt.routes[rt.ri]; if (!r) return;
    const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#5b3fd1', muted = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#54496f';
    rt.routes.forEach((x, i) => { if (i !== rt.ri) window.L.polyline(x.geometry.coordinates.map((c) => [c[1], c[0]]), { color: muted, weight: 4, opacity: .7, dashArray: '8 8' }).addTo(rt.rlg); });
    const pl = window.L.polyline(r.geometry.coordinates.map((c) => [c[1], c[0]]), { color: brand, weight: 7, opacity: .95 }).addTo(rt.rlg);
    const c = r.geometry.coordinates;
    window.L.marker([c[0][1], c[0][0]], { icon: pinIcon('s', 'A'), title: t('rt2_from'), keyboard: false }).addTo(rt.rlg); window.L.marker([c[c.length - 1][1], c[c.length - 1][0]], { icon: pinIcon('s', 'B'), title: t('rt2_to'), keyboard: false }).addTo(rt.rlg);
    const mark = (list, ch, label) => list.forEach((p) => { if (p.lat != null) window.L.marker([p.lat, p.lng], { icon: pinIcon(ch === '!' ? 'r' : 'n', ch), title: label, alt: label, keyboard: true }).addTo(rt.rlg).bindPopup(`<strong>${esc(label)}</strong>${p.name ? '<br>' + esc(p.name) : ''}`); });
    mark(r.check.steps, 'S', t('rt2_pin_steps')); mark(r.check.noWc, 'N', t('rt2_pin_nowc')); mark(r.check.kerbs, 'K', t('rt2_pin_kerb')); mark(r.check.reports, '!', t('rt2_unver'));
    rt.map.fitBounds(pl.getBounds(), { padding: [30, 30] });
  }
  function renderRoute() {
    const out = $('#rtRouteOut'); if (!rt.routes.length) { out.hidden = true; out.innerHTML = ''; return; }
    const r = rt.routes[rt.ri], c = r.check, mode = $('#rtMode').value, w = [];
    if (c.steps.length) w.push(t('rt2_warn_steps', { n: c.steps.length })); if (c.noWc.length) w.push(t('rt2_warn_no', { n: c.noWc.length })); if (c.kerbs.length) w.push(t('rt2_warn_kerb', { n: c.kerbs.length })); if (c.reports.length) w.push(t('rt2_warn_rep', { n: c.reports.length }));
    const steps = (r.legs[0] && r.legs[0].steps) || [];
    out.hidden = false;
    out.innerHTML = `<h3 tabindex="-1" id="rtRouteH">${esc(t('rt2_route_n', { n: rt.ri + 1 }))}${rt.ri === rt.best ? ` <span class="rt-badge s-y"><span aria-hidden="true">★</span> ${esc(t('rt2_recommended'))}</span>` : ''}</h3>
      <p class="rt-big">${esc(t('rt2_dist_time', { d: km(r.distance), m: Math.max(1, Math.round(r.duration / 60)) }))}</p>
      ${mode === 'foot' ? `<p class="meta">${esc(t('rt2_time_note'))}</p>` : ''}
      <div class="rt-warn ${w.length || !c.checked ? 'has' : ''}" role="group" aria-label="${esc(t('rt2_warn_head'))}"><p><strong>${esc(t('rt2_warn_head'))}</strong></p>
        ${!c.checked ? `<p>${esc(t('rt2_chk_fail'))}</p>` : ''}${w.length ? `<ul>${w.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : c.checked ? `<p>${esc(t('rt2_warn_none'))}</p>` : ''}
        <p>${esc(t('rt2_never'))}</p></div>
      ${rt.routes.length > 1 ? `<div class="btn-row" role="group" aria-label="${esc(t('rt2_alts'))}">${rt.routes.map((x, i) => `<button type="button" class="btn ${i === rt.ri ? 'solid' : 'ghost'} sm" data-ri="${i}" aria-pressed="${i === rt.ri}">${esc(t('rt2_route_n', { n: i + 1 }))}: ${esc(km(x.distance))}, ${Math.max(1, Math.round(x.duration / 60))} min · ${x.check.steps.length + x.check.noWc.length + x.check.kerbs.length + x.check.reports.length} ${esc(t('rt2_recorded'))}</button>`).join('')}</div>` : ''}
      ${steps.length ? `<details class="mt"><summary>${esc(t('rt2_dirs'))}</summary><ol class="rt-steps">${steps.map((s) => `<li>${esc(phrase(s, s.maneuver.modifier, s.name))}${s.distance ? ` <span class="meta">(${esc(km(s.distance))})</span>` : ''}</li>`).join('')}</ol></details>` : ''}`;
    $('#rtRouteH').scrollIntoView({ block: 'nearest' });
  }
  $('#rtRouteOut').addEventListener('click', (e) => { const b = e.target.closest('[data-ri]'); if (b) { rt.ri = +b.dataset.ri; drawRoute(); renderRoute(); const n = document.querySelector(`[data-ri="${rt.ri}"]`); if (n) n.focus(); } });
  $('#rtPlanClear').onclick = () => { rt.routes = []; if (rt.rlg) rt.rlg.clearLayers(); renderRoute(); ps(t('rt2_cleared_route')); };
  $('#rtPlanForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('#rtPlanGo');
    busy(btn, true); $('#rtPlanStatus').innerHTML = spinner(t('rt2_planning'));
    try {
      let a, b;
      try { a = await resolve('from'); b = await resolve('to'); }
      catch (err) { if (err.message === 'need') { ps(t(err.which === 'from' ? 'rt2_need_from' : 'rt2_need_to')); $(err.which === 'from' ? '#rtFrom' : '#rtTo').focus(); return; } if (err.message === 'nf') { ps(t('rt2_nf', { q: err.q })); return; } throw err; }
      await initMap(); if (!rt.map) return;
      const url = `https://routing.openstreetmap.de/${PROFILE[$('#rtMode').value]}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson&alternatives=true&steps=true`;
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error('route ' + res.status);
      const j = await res.json(); if (!j.routes || !j.routes.length) { rt.routes = []; renderRoute(); ps(t('rt2_route_none')); return; }
      rt.routes = j.routes.slice(0, 3); ps(t('rt2_checking'));
      await Promise.all(rt.routes.map(async (r) => { r.check = await checkRoute(r).catch(() => ({ checked: false, steps: [], noWc: [], kerbs: [], reports: [] })); }));
      rt.best = rt.routes.reduce((bi, r, i, arr) => (score(r.check) < score(arr[bi].check) ? i : bi), 0); rt.ri = rt.best;
      drawRoute(); renderRoute(); ps(t('rt2_route_ready', { n: rt.ri + 1 }));
      if (IA.logActivity) IA.logActivity('route', t('act_route'));
    } catch (err) { console.error(err); rt.routes = []; renderRoute(); ps(t('rt2_route_fail')); }
    finally { busy(btn, false); }
  });

  /* ---------- barrier report (with optional photo) ---------- */
  let photoData = null;
  const blobToB64 = (b) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = bad; r.readAsDataURL(b); });
  async function shrinkPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.8, 0.65, 0.5]) { const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (blob && blob.size <= 600 * 1024) return blobToB64(blob); }
      return null;
    } finally { URL.revokeObjectURL(url); }
  }
  $('#rtPhoto').addEventListener('change', async () => {
    const f = $('#rtPhoto').files[0], st = $('#rtRepStatus'); photoData = null; $('#rtPhotoBox').hidden = true;
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { st.textContent = t('rt2_photo_bad'); $('#rtPhoto').value = ''; return; }
    if (f.size > 15 * 1024 * 1024) { st.textContent = t('rt2_photo_big'); $('#rtPhoto').value = ''; return; }
    try { photoData = await shrinkPhoto(f); } catch { photoData = null; }
    if (!photoData) { st.textContent = t('rt2_photo_big'); $('#rtPhoto').value = ''; return; }
    $('#rtPhotoPrev').src = 'data:image/jpeg;base64,' + photoData; $('#rtPhotoBox').hidden = false; st.textContent = '';
  });
  $('#rtPhotoRm').onclick = () => { photoData = null; $('#rtPhoto').value = ''; $('#rtPhotoBox').hidden = true; $('#rtPhoto').focus(); };
  $('#rtRepForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const st = $('#rtRepStatus');
    if (!IA.user) { st.textContent = t('routes_login'); IA.openAuth(); return; }
    if (!rt.pick) { st.textContent = t('routes_need_pick'); return; }
    const desc = $('#rtDesc').value.trim(); if (desc.length < 5) { st.textContent = t('routes_need_desc'); $('#rtDesc').focus(); return; }
    const btn = $('#rtRepForm button[type=submit]'); busy(btn, true);
    try {
      await api('/barriers', { method: 'POST', body: { lat: rt.pick.lat, lng: rt.pick.lng, category: $('#rtCat').value, place_name: $('#rtPlace').value, place_ref: rt.pick.ref || '', description: desc, photo: photoData || undefined } });
      $('#rtDesc').value = ''; $('#rtPlace').value = ''; photoData = null; $('#rtPhoto').value = ''; $('#rtPhotoBox').hidden = true; rt.pick.ref = ''; rt.pick.name = ''; showPick();
      st.textContent = t('rt2_sent'); toast(t('rt2_sent_short'));
      rt.reports = await loadReports(rt.center.lat, rt.center.lng, Math.max(0.5, +$('#rtRadius').value / 1000)); renderPlaces();
    } catch (err) { st.textContent = err.message; }
    finally { busy(btn, false); }
  });

  /* ---------- wiring ---------- */
  function onShow() { fillSelects(); renderMini(); showPick(); initMap().then(() => { if (rt.map) { setTimeout(() => rt.map.invalidateSize(), 100); } }); }
  document.addEventListener('ia:view', (e) => { if (e.detail === 'routes') onShow(); });
  document.addEventListener('ia:lang', () => { if (IA.view === 'routes') { fillSelects(); renderMini(); showPick(); renderPlaces(); if (rt.routes.length) renderRoute(); } });
  setView('both'); fillSelects();
  if (IA.view === 'routes') onShow();
})();
