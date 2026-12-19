/* Government Schemes finder. Content comes from /api/schemes (each entry has an official source and a last-checked date).
   Document ticks are kept on this device only. Runs after app.js. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA) return;
  const { $, esc, t, api, toast, store } = IA;
  const TTS_LANG = (s) => (/[\u0B80-\u0BFF]/.test(s) ? 'ta' : 'en');
  let all = [], loaded = false;
  const ticks = () => store.get('ia_scdocs', {});
  const stale = (d) => d && (Date.now() - new Date(d).getTime()) > 183 * 864e5;
  const fmt = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString(IA.prefs.lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '-');
  const text = (s) => [s.title, s.summary, t('sc_elig'), ...s.eligibility, t('sc_how'), ...s.how_to_apply, t('sc_docs'), ...s.documents].map((x) => String(x).replace(/[.\s]+$/, '')).join('. ') + '.';

  function card(s) {
    const tk = ticks()[s.slug] || [];
    const lvl = s.level === 'national' ? t('sc_nat') : t('sc_st', { s: s.state });
    const docs = s.documents.map((d, i) => `<li><label class="check"><input type="checkbox" data-doc="${esc(s.slug)}:${i}" ${tk.includes(i) ? 'checked' : ''} /> <span>${esc(d)}</span></label></li>`).join('');
    return `<li class="sc-card" data-slug="${esc(s.slug)}">
      <h3 class="sc-t">${esc(s.title)}</h3>
      <p class="meta sc-meta"><span class="badge">${esc(lvl)}</span> ${esc(t('sc_verified', { d: fmt(s.verified_on) }))}</p>
      ${stale(s.verified_on) ? `<p class="notice warn">${esc(t('sc_old'))}</p>` : ''}
      <p class="sc-sum">${esc(s.summary)}</p>
      <details><summary>${esc(t('sc_elig'))} / ${esc(t('sc_how'))} / ${esc(t('sc_docs'))}</summary>
        <h4>${esc(t('sc_elig'))}</h4><ul>${s.eligibility.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>${esc(t('sc_how'))}</h4><ol>${s.how_to_apply.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
        <h4>${esc(t('sc_docs'))}</h4><p class="meta">${esc(t('sc_docs_note'))}</p><ul class="check-list">${docs}</ul><p class="meta" data-ready="${esc(s.slug)}"></p>
        ${s.notes ? `<p class="meta"><strong>${esc(t('sc_notes'))}:</strong> ${esc(s.notes)}</p>` : ''}
      </details>
      <div class="sc-actions">
        ${s.apply_url ? `<a class="btn solid" href="${esc(s.apply_url)}" target="_blank" rel="noopener">${esc(t('sc_apply'))}<span class="sr"> ${esc(t('new_tab'))}</span></a>` : ''}
        <a class="btn ghost" href="${esc(s.source_url)}" target="_blank" rel="noopener">${esc(t('sc_source'))}: ${esc(s.source_name)}<span class="sr"> ${esc(t('new_tab'))}</span></a>
        <button type="button" class="btn ghost" data-listen="${esc(s.slug)}">${esc(t('sc_listen'))}<span class="sr"> ${esc(s.title)}</span></button>
        <button type="button" class="btn ghost" data-trans="${esc(s.slug)}">${esc(t('sc_trans'))}<span class="sr"> ${esc(s.title)}</span></button>
      </div>
      <div class="sc-trans" data-out="${esc(s.slug)}" hidden></div>
    </li>`;
  }
  function ready(slug) { const s = all.find((x) => x.slug === slug); const el = document.querySelector(`[data-ready="${slug}"]`); if (s && el) el.textContent = t('sc_docs_have', { h: (ticks()[slug] || []).length, n: s.documents.length }); }
  function draw() {
    $('#scList').innerHTML = all.length ? all.map(card).join('') : `<li>${esc(t('sc_none'))}</li>`;
    $('#scCount').textContent = loaded ? (all.length ? t('sc_count', { n: all.length }) : t('sc_none')) : '';
    all.forEach((s) => ready(s.slug));
  }
  async function load() {
    const p = new URLSearchParams(); const q = $('#scQ').value.trim(), lv = $('#scLevel').value, c = $('#scCat').value;
    if (q) p.set('q', q); if (lv) p.set('level', lv); if (c) p.set('category', c);
    if ($('#scMine').checked && IA.prefs.state) p.set('state', IA.prefs.state);
    $('#scCount').textContent = t('sc_loading');
    try { all = (await api('/schemes?' + p)).schemes; loaded = true; draw(); }
    catch (e) { all = []; loaded = false; $('#scList').innerHTML = `<li>${esc(e.message || t('sc_err'))}</li>`; $('#scCount').textContent = ''; }
  }
  let timer; const soon = () => { clearTimeout(timer); timer = setTimeout(load, 250); };
  $('#scForm').addEventListener('submit', (e) => { e.preventDefault(); load(); });
  $('#scQ').addEventListener('input', soon);
  ['scLevel', 'scCat', 'scMine'].forEach((id) => $('#' + id).addEventListener('change', load));
  $('#scList').addEventListener('change', (e) => {
    const c = e.target.closest('[data-doc]'); if (!c) return; const [slug, i] = c.dataset.doc.split(':'), n = Number(i), m = ticks(); const cur = new Set(m[slug] || []);
    c.checked ? cur.add(n) : cur.delete(n); m[slug] = [...cur]; store.set('ia_scdocs', m); ready(slug);
  });
  $('#scList').addEventListener('click', async (e) => {
    const l = e.target.closest('[data-listen]'), tr = e.target.closest('[data-trans]');
    if (l) { const s = all.find((x) => x.slug === l.dataset.listen); if (s) IA.speak(text(s), s.title, 'en'); }
    if (tr) {
      const s = all.find((x) => x.slug === tr.dataset.trans); if (!s) return; const out = document.querySelector(`[data-out="${s.slug}"]`);
      tr.disabled = true; tr.setAttribute('aria-busy', 'true'); out.hidden = false; out.textContent = t('sc_trans_busy');
      try {
        const r = await api('/ai/chat', { method: 'POST', body: { mode: 'translate', message: text(s).slice(0, 3500), to: 'ta' } });
        out.innerHTML = `<h4>${esc(t('sc_trans_title'))}</h4><p class="pre" lang="ta"></p>`; out.querySelector('p').textContent = r.translation;
      } catch (err) { out.textContent = err.message; }
      finally { tr.disabled = false; tr.removeAttribute('aria-busy'); }
    }
  });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'schemes') load(); });
  document.addEventListener('ia:lang', () => { if (IA.view === 'schemes') draw(); });
  if (IA.view === 'schemes') load();

  /* admin: verification dates */
  IA.loadAdminSchemes = async () => {
    const box = document.getElementById('admSchemes'); if (!box) return;
    try { const r = await api('/schemes'); box.innerHTML = r.schemes.map((s) => `<li><span><strong>${esc(s.title)}</strong> <span class="meta">${esc(t('sc_verified', { d: fmt(s.verified_on) }))}</span></span> <button type="button" class="btn ghost" data-vsc="${s.id}">${esc(t('adm_sc_verify'))}<span class="sr"> ${esc(s.title)}</span></button></li>`).join(''); }
    catch (e) { box.innerHTML = `<li>${esc(e.message)}</li>`; }
  };
  const adm = document.getElementById('admSchemes');
  if (adm) adm.addEventListener('click', async (e) => { const b = e.target.closest('[data-vsc]'); if (!b) return; try { await api('/admin/schemes/' + b.dataset.vsc + '/verify', { method: 'POST' }); toast(t('adm_res_ok')); IA.loadAdminSchemes(); } catch (err) { toast(err.message); } });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'admin' && IA.user && IA.user.isAdmin) IA.loadAdminSchemes(); });
  document.addEventListener('ia:auth', () => { if (IA.view === 'admin' && IA.user && IA.user.isAdmin) IA.loadAdminSchemes(); });
})();
