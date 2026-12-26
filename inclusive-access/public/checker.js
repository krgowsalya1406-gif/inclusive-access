/* Barrier Radar: accessibility audit dashboard. A page is fetched safely by the server (/api/checker), checked with the
   Inclusive Access static rules there and with the axe-core engine here in the browser, then both results are merged.
   Nothing is invented: a check that could not run is listed as "not tested", never as passed. */
(() => {
  'use strict';
  const IA = window.IA, M = window.IA_CHK_META;
  if (!IA || !M) return;
  const { $, $$, esc, t, api, toast } = IA;
  const SEVS = ['critical', 'serious', 'moderate', 'minor'];
  const WEIGHT = { critical: 10, serious: 6, moderate: 3, minor: 1 };
  const SYM = { critical: '●', serious: '▲', moderate: '■', minor: '◆' };
  const OK = { 'html-lang': 'Page language is set', 'html-lang-valid': 'Page language code is valid', 'doc-title': 'Page has a title', 'img-alt': 'Images have alternative text', 'input-label': 'Form fields have labels',
    'button-name': 'Buttons have names', 'link-name': 'Links have names', 'link-vague': 'Link text is descriptive', 'heading-h1-missing': 'Page has a main heading', 'heading-h1-multiple': 'Only one main heading',
    'heading-skip': 'Heading levels are in order', 'heading-empty': 'No empty headings', 'contrast': 'Text colours set in the page have enough contrast', 'landmark-main': 'Page has a main landmark', 'skip-link': 'Skip link present',
    'viewport-zoom': 'Zooming is allowed', 'viewport-missing': 'Viewport tag present', 'tabindex-positive': 'No positive tabindex', 'duplicate-id': 'No duplicate ids', 'table-headers': 'Data tables have header cells',
    'iframe-title': 'Frames have titles', 'media-captions': 'Videos have a captions track', 'meta-refresh': 'No automatic refresh', 'autoplay': 'No autoplaying media', 'click-not-keyboard': 'Clickable elements can be reached by keyboard' };
  const S = { report: null, html: null, scans: [], f: { q: '', sev: '', prin: '', level: '', type: '', src: '' }, manual: new Set(), tab: 'issues', pick: new Set(), compare: null, busy: false, mode: 'url', file: null, saved: null, fromHistory: false };

  const te = (k, v) => String((I18N.en && I18N.en[k]) || k).replace(/\{(\w+)\}/g, (m, n) => (v && v[n] != null ? v[n] : m)); // English text, for the PDF
  function coverageItems(c, tt) {
    return [
      { label: tt('cx_cov_static'), status: c.static.status, note: tt('cx_cov_n_static', { n: c.static.rules }) },
      { label: tt('cx_cov_axe'), status: c.axe.status, note: c.axe.status === 'done' ? tt('cx_cov_n_axe') + '. ' + (c.axe.source === 'url' ? (c.axe.linked ? tt('cx_cov_n_css', { a: c.axe.fetched, b: c.axe.linked }) : '') : tt('cx_cov_n_cssfile')) : c.axe.err },
      { label: tt('cx_cov_js'), status: 'no', note: tt('cx_cov_n_js') },
      { label: tt('cx_cov_manual'), status: 'no', note: tt('cx_cov_n_manual') }
    ];
  }
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleString(); } catch { return iso || ''; } };
  const trunc = (s, n) => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
    }
  }
  // Same formula as the server (src/lib/auditScore.js): 100 x passed / (passed + failed weight). Untested work adds nothing.
  function scoreOf(issues, passedCount) {
    const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 }; let fw = 0;
    issues.forEach((i) => { counts[i.severity]++; fw += WEIGHT[i.severity]; });
    const failed = {}; SEVS.forEach((k) => { failed[k] = { rules: counts[k], weight: counts[k] * WEIGHT[k] }; });
    const passed = Math.max(0, passedCount | 0), tested = passed + issues.length, breakdown = { passed, tested, failedWeight: fw, failed };
    if (!tested) return { score: null, grade: 'Not scored', counts, breakdown };
    let score = Math.round((100 * passed) / (passed + fw)); if (fw > 0) score = Math.min(score, 99);
    return { score, grade: score >= 90 ? 'Good' : score >= 70 ? 'Fair' : score >= 40 ? 'Needs work' : 'Poor', counts, breakdown };
  }
  const gradeKey = (g) => 'cx_g_' + String(g).toLowerCase().replace(/\s+/g, '_');

  /* ---------- axe-core in a sandboxed, script-free copy of the page ---------- */
  function cleanPage(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html'); // inert: nothing runs while parsing
    doc.querySelectorAll('script, noscript, base, iframe, frame, frameset, object, embed, applet, meta[http-equiv], link[rel~=import], link[rel~=prefetch], link[rel~=preload]').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((n) => {
      for (const at of [...n.attributes]) {
        if (/^on/i.test(at.name) || (/^(href|src|action|formaction|xlink:href|srcdoc)$/i.test(at.name) && /^\s*(javascript|data:text\/html)/i.test(at.value))) n.removeAttribute(at.name);
      }
    });
    const csp = doc.createElement('meta'); csp.httpEquiv = 'Content-Security-Policy';
    csp.content = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:";
    (doc.head || doc.documentElement.insertBefore(doc.createElement('head'), doc.body)).prepend(csp);
    const ax = doc.createElement('script'); ax.src = '/vendor/axe/axe.min.js'; (doc.body || doc.documentElement).appendChild(ax);
    return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
  }
  async function runAxe(html) {
    const fr = document.createElement('iframe');
    fr.setAttribute('sandbox', 'allow-same-origin allow-scripts');
    fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.title = 'checked page';
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none';
    fr.srcdoc = cleanPage(html);
    const ready = new Promise((ok, bad) => {
      fr.onload = () => (fr.contentWindow && fr.contentWindow.axe ? ok() : bad(new Error('axe did not load')));
      setTimeout(() => bad(new Error('timeout')), 15000);
    });
    document.body.appendChild(fr);
    try {
      await ready;
      const w = fr.contentWindow;
      const res = await Promise.race([
        w.axe.run(fr.contentDocument, { resultTypes: ['violations', 'passes', 'incomplete', 'inapplicable'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }),
        new Promise((_, bad) => setTimeout(() => bad(new Error('axe timeout')), 40000))
      ]);
      return { violations: res.violations, passes: res.passes, incomplete: res.incomplete, inapplicable: res.inapplicable, version: w.axe.version };
    } finally { fr.remove(); }
  }

  /* ---------- turning raw results into one report ---------- */
  const catType = (tags) => { for (const g of tags) if (M.AXE_CAT[g]) return M.AXE_CAT[g]; return 'other'; };
  const wcagList = (scs) => [...new Set(scs)].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(M.wcagRef);
  const openTag = (h) => { const m = /^<[^>]+>/.exec(String(h || '').trim()); return m ? m[0] : null; };
  const addAttr = (tag, a) => tag.replace(/^<([a-zA-Z0-9-]+)/, `<$1 ${a}`);
  // A corrected version of the real element, for the few rules where the fix is mechanical.
  function autoFix(rule, html) {
    const tag = openTag(html); if (!tag) return null;
    switch (rule) {
      case 'image-alt': case 'img-alt': case 'input-image-alt': return /\balt\s*=/i.test(tag) ? null : { bad: tag, good: addAttr(tag, 'alt="Describe what the image shows"') };
      case 'button-name': case 'link-name': case 'label': case 'input-label': case 'select-name': return { bad: tag, good: addAttr(tag, 'aria-label="Describe the purpose"') };
      case 'frame-title': case 'iframe-title': return { bad: tag, good: addAttr(tag, 'title="Describe the frame"') };
      case 'html-has-lang': case 'html-lang': return { bad: tag, good: '<html lang="en">' };
      case 'tabindex': case 'tabindex-positive': return { bad: tag, good: tag.replace(/\s*tabindex\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '') };
      case 'click-not-keyboard': return { bad: tag, good: addAttr(tag, 'tabindex="0" role="button"') };
      default: return null;
    }
  }
  function buildReport({ r, axe, axeErr, target, source }) {
    const issues = [], passed = [], review = [];
    const axeFailIds = new Set(axe ? axe.violations.map((v) => v.id) : []);
    const axePassIds = new Set(axe ? axe.passes.map((v) => v.id) : []);
    const targets = new Set();
    if (axe) {
      [axe.violations, axe.passes, axe.incomplete].forEach((list) => list.forEach((v) => v.nodes.forEach((n) => targets.add(String(n.target)))));
      axe.violations.forEach((v) => {
        const m = M.AXE[v.id] || {}; const type = m.type || catType(v.tags);
        const els = v.nodes.slice(0, 5).map((n) => ({ html: trunc(n.html, 300), selector: trunc(String(n.target), 160) }));
        const first = v.nodes[0] || {}; const fx = autoFix(v.id, first.html);
        const summary = String(first.failureSummary || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x, n) => (n === 0 ? x : '• ' + x)).join('\n');
        issues.push({ key: 'axe:' + v.id, rule: v.id, source: 'axe', title: v.help, severity: SEVS.includes(v.impact) ? v.impact : 'minor', type, count: v.nodes.length,
          wcag: wcagList(v.tags.map(M.scFromTag)), description: v.description, impact: m.impact || M.CAT_IMPACT[type] || M.CAT_IMPACT.other,
          fix: summary || v.help, bad: fx ? fx.bad : m.bad || (els[0] ? els[0].html : ''), good: fx ? fx.good : m.good || '', auto: !!fx, real: !fx && !m.bad && !!els[0], helpUrl: v.helpUrl, elements: els });
      });
      axe.passes.forEach((p) => passed.push({ title: p.help, rule: p.id, source: 'axe', count: p.nodes.length, wcag: wcagList(p.tags.map(M.scFromTag)).map((w) => w.sc) }));
      axe.incomplete.forEach((v) => review.push({ title: v.help, rule: v.id, source: 'axe', count: v.nodes.length, description: v.description, helpUrl: v.helpUrl, wcag: wcagList(v.tags.map(M.scFromTag)).map((w) => w.sc),
        elements: v.nodes.slice(0, 3).map((n) => ({ html: trunc(n.html, 240), selector: trunc(String(n.target), 120) })) }));
    }
    // static rules from the server
    const groups = new Map();
    (r.issues || []).forEach((i) => { if (!groups.has(i.rule)) groups.set(i.rule, []); groups.get(i.rule).push(i); });
    groups.forEach((list, rule) => {
      const eq = M.EQUIV[rule]; if (axe && eq && axeFailIds.has(eq)) return; // the engine already reports it
      const m = M.STATIC[rule] || {}; const f = list[0];
      const sc = String(f.wcag || '').split('/').map((x) => x.trim()).filter((x) => /^\d\.\d\.\d+$/.test(x));
      const fx = autoFix(rule, list.find((x) => x.element) && list.find((x) => x.element).element);
      const details = [...new Set(list.map((x) => x.detail).filter(Boolean))].slice(0, 4);
      issues.push({ key: 'static:' + rule, rule, source: 'static', title: f.title, severity: f.severity, type: m.type || 'other', count: list.length, wcag: wcagList(sc),
        description: f.title + (details.length ? '. ' + details.join('; ') : '.'), impact: m.impact || M.CAT_IMPACT[m.type || 'other'], fix: f.fix, bad: fx ? fx.bad : m.bad || '', good: fx ? fx.good : m.good || '', auto: !!fx,
        helpUrl: '', elements: list.filter((x) => x.element).slice(0, 5).map((x) => ({ html: trunc(x.element, 300), selector: '' })) });
    });
    (r.passedChecks || []).forEach((rule) => {
      const eq = M.EQUIV[rule]; if (axe && eq && (axePassIds.has(eq) || axeFailIds.has(eq))) return;
      passed.push({ title: OK[rule] || rule, rule, source: 'static', count: 0, wcag: [] });
    });
    const order = Object.fromEntries(SEVS.map((s, i) => [s, i]));
    issues.sort((a, b) => order[a.severity] - order[b.severity] || b.count - a.count);
    passed.sort((a, b) => a.title.localeCompare(b.title));
    const sc = scoreOf(issues, passed.length); const st = r.stats || {}; const css = r.css || null;
    const warnings = [];
    if (st.scripts > 0 && st.textLength < 200) warnings.push('js');
    if (!axe) warnings.push('axe');
    if (source === 'url' && css && css.failed && css.failed.length) warnings.push('cssfail');
    else if (source === 'file' && st.stylesheets > 0) warnings.push('css');
    if (sc.score === null) warnings.push('nothing');
    const coverage = { static: { status: 'done', rules: r.checksRun || 0 }, axe: { status: axe ? 'done' : 'notrun', err: axeErr || '', source, fetched: css ? css.fetched : 0, linked: css ? css.linked : 0 }, js: { status: 'no' }, manual: { status: 'no' } };
    return { target, source, scannedAt: new Date().toISOString(), ...sc, issues, passed, review,
      notTested: M.NOT_TESTED.map((x) => ({ ...x })), warnings, coverage, css, axeError: axeErr || '',
      engine: { axe: axe ? axe.version : null, staticRules: r.checksRun || 0, axeRules: axe ? axe.violations.length + axe.passes.length + axe.incomplete.length + axe.inapplicable.length : 0 },
      stats: { elementsTested: axe ? targets.size : 0, elementsInSource: st.elements || 0, passedChecks: passed.length, reviewItems: review.length } };
  }

  /* ---------- progress / skeleton / states ---------- */
  const STEPS = ['cx_step_fetch', 'cx_step_static', 'cx_step_axe', 'cx_step_build'];
  function showProgress(i, target) {
    const box = $('#cxProg'); box.hidden = false;
    $('#cxProgBar').style.width = Math.round(((i + 0.5) / STEPS.length) * 100) + '%';
    $('#cxProgBar').parentElement.setAttribute('aria-valuenow', String(Math.round(((i + 0.5) / STEPS.length) * 100)));
    $('#cxProgTarget').textContent = target || '';
    $('#cxSteps').innerHTML = STEPS.map((k, n) => `<li class="${n < i ? 'done' : n === i ? 'now' : ''}"${n === i ? ' aria-current="step"' : ''}><span class="cx-dot" aria-hidden="true">${n < i ? '✓' : n + 1}</span>${esc(t(k))}</li>`).join('');
  }
  const hideProgress = () => { $('#cxProg').hidden = true; };
  function setBusy(on) {
    S.busy = on; const b = $('#chkGo'); b.disabled = on; b.setAttribute('aria-busy', String(on));
    b.querySelector('.cx-go-t').textContent = on ? t('cx_scanning') : t(S.mode === 'file' ? 'cx_go_file' : 'cx_go');
    $('#cxSkel').hidden = !on; if (on) { $('#chkOut').hidden = true; $('#cxEmpty').hidden = true; $('#cxError').hidden = true; $('#cxCompare').hidden = true; }
  }
  function showError(msg) {
    hideProgress(); setBusy(false);
    const e = $('#cxError'); e.hidden = false; $('#cxErrMsg').textContent = msg; $('#chkStatus').textContent = msg;
    $('#cxEmpty').hidden = !!S.report; e.focus();
  }

  /* ---------- the scan ---------- */
  async function scan() {
    if (S.busy) return;
    const urlIn = $('#chkUrl'); let body, target, source = S.mode, html = null;
    $('#chkStatus').textContent = '';
    if (S.mode === 'file') {
      const f = S.file;
      if (!f) { $('#chkStatus').textContent = t('cx_need'); $('#cxFileBtn').focus(); return; }
      if (!/\.html?$/i.test(f.name) && !/html/i.test(f.type)) { $('#chkStatus').textContent = t('cx_file_type'); return; }
      if (f.size > 1_000_000) { $('#chkStatus').textContent = t('cx_file_big'); return; }
      html = await f.text(); body = { html }; target = f.name;
    } else {
      let u = urlIn.value.trim();
      if (!u) { $('#chkStatus').textContent = t('cx_need'); urlIn.focus(); return; }
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      urlIn.value = u; body = { url: u, includeHtml: true }; target = u;
    }
    setBusy(true); showProgress(0, target);
    try {
      const r = await api('/checker', { method: 'POST', body });
      showProgress(1, target); await new Promise((ok) => setTimeout(ok, 250));
      showProgress(2, target);
      const markup = html || r.html; let axe = null, axeErr = '';
      if (markup) { try { axe = await runAxe(markup); } catch (e) { axeErr = e.message || 'failed'; } } else axeErr = 'no source';
      showProgress(3, target);
      S.report = buildReport({ r, axe, axeErr, target: r.url || target, source }); S.html = markup; S.fromHistory = false; S.saved = null;
      S.f = { q: '', sev: '', prin: '', level: '', type: '', src: '' }; S.tab = 'issues'; S.manual = new Set();
      hideProgress(); setBusy(false); render();
      $('#chkStatus').textContent = t('cx_done', { n: S.report.score });
      $('#chkOut').focus();
      if (IA.logActivity) IA.logActivity('checker', t('act_checker'));
      await saveScan();
    } catch (err) { showError(err instanceof TypeError ? t('cx_err_net') : err.message || t('err_generic')); }
  }
  async function saveScan() {
    if (!IA.user || !S.report || S.fromHistory || S.report.score === null) return;
    try { const r = await api('/checker/scans', { method: 'POST', body: { report: S.report } }); S.saved = r.id; toast(t('cx_h_saved')); await loadHistory(); }
    catch { toast(t('cx_h_save_fail')); }
  }

  /* ---------- rendering the dashboard ---------- */
  const tip = (k) => `<button type="button" class="cx-tip" data-tip="${k}" aria-label="${esc(t('cx_tip_' + k + '_q'))}" title="${esc(t('cx_tip_' + k))}">?</button>`;
  const ring = (score) => {
    const C = 2 * Math.PI * 70, none = score === null, off = C * (1 - (none ? 0 : score) / 100);
    return `<svg class="cx-ring" viewBox="0 0 160 160" role="img" aria-label="${esc(t('cx_score'))}: ${none ? esc(t('cx_not_scored')) : score + ' ' + esc(t('cx_of100'))}"><circle class="bg" cx="80" cy="80" r="70"/>${none ? '' : `<circle class="fg" cx="80" cy="80" r="70" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>`}<text x="80" y="${none ? 92 : 88}" text-anchor="middle" class="num"${none ? ' style="font-size:30px"' : ''}>${none ? '–' : score}</text>${none ? '' : '<text x="80" y="110" text-anchor="middle" class="sub">/ 100</text>'}</svg>`;
  };
  function howScore(r) {
    const b = r.breakdown; if (!b) return '';
    if (r.score === null) return `<details class="cx-how"><summary>${esc(t('cx_how'))}</summary><p>${esc(t('cx_nothing'))}</p></details>`;
    return `<details class="cx-how"><summary>${esc(t('cx_how'))}</summary><div class="cx-howbody"><p>${esc(t('cx_how_formula'))}</p>
      <div class="cx-tablewrap"><table class="cx-table"><thead><tr><th scope="col">${esc(t('cx_how_h_sev'))}</th><th scope="col">${esc(t('cx_how_h_n'))}</th><th scope="col">${esc(t('cx_how_h_w'))}</th><th scope="col">${esc(t('cx_how_h_t'))}</th></tr></thead><tbody>
      <tr><th scope="row">${esc(t('cx_passed'))}</th><td>${b.passed}</td><td>–</td><td>${b.passed}</td></tr>
      ${SEVS.map((s) => `<tr><th scope="row">${sevBadge(s)}</th><td>${b.failed[s].rules}</td><td>${WEIGHT[s]}</td><td>${b.failed[s].weight}</td></tr>`).join('')}
      </tbody></table></div>
      <p><b>${esc(t('cx_how_result'))}:</b> 100 × ${b.passed} ÷ (${b.passed} + ${b.failedWeight}) = <b>${r.score}</b></p>
      <p class="hint">${esc(t('cx_how_excl', { n: r.review.length }))} ${esc(t('cx_how_cap'))}</p></div></details>`;
  }
  const sevBadge = (s) => `<span class="cx-sev" data-sev="${s}"><span aria-hidden="true">${SYM[s]}</span> ${esc(t('cx_sev_' + s))}</span>`;
  function statusChart(r) {
    const parts = [['pass', r.passed.length, t('cx_passed')], ['fail', r.issues.length, t('cx_failed')], ['review', r.review.length, t('cx_review')]], tot = parts.reduce((a, x) => a + x[1], 0);
    return `<section class="cx-card" aria-labelledby="cxC4"><h3 id="cxC4">${esc(t('cx_chart_status'))}</h3>${tot ? `<div class="cx-stack st" role="img" aria-label="${esc(parts.map((x) => x[2] + ' ' + x[1]).join(', '))}">${parts.filter((x) => x[1]).map((x) => `<span data-st="${x[0]}" style="flex:${x[1]}"></span>`).join('')}</div>` : `<p class="hint">${esc(t('cx_chart_none'))}</p>`}
      <ul class="cx-legend">${parts.map((x) => `<li><span class="cx-st" data-st="${x[0]}"><span aria-hidden="true">${{ pass: '✓', fail: '✕', review: '?' }[x[0]]}</span> ${esc(x[2])}</span> <b>${x[1]}</b></li>`).join('')}<li><span class="cx-st" data-st="no"><span aria-hidden="true">–</span> ${esc(t('cx_tab_manual'))}</span> <b>${r.notTested.length}</b></li></ul></section>`;
  }
  function coverageCard(r) {
    const sym = { done: '✓', notrun: '✕', no: '–' }, key = { done: 'cx_cov_done', notrun: 'cx_cov_notrun', no: 'cx_cov_no' };
    return `<section class="cx-card" aria-labelledby="cxCov"><h3 id="cxCov">${esc(t('cx_cov_title'))}</h3><ul class="cx-list cov">${coverageItems(r.coverage, t).map((x) => `<li><span class="cx-st" data-st="${x.status}"><span aria-hidden="true">${sym[x.status]}</span> ${esc(t(key[x.status]))}</span><div><b>${esc(x.label)}</b><br><small>${esc(x.note)}</small></div></li>`).join('')}</ul></section>`;
  }
  function checklistCard(r) {
    const n = S.manual.size;
    return `<section class="cx-card" aria-labelledby="cxChk"><h3 id="cxChk">${esc(t('cx_check_title'))}</h3><p class="hint">${esc(t('cx_check_lead'))}</p>
      <ul class="cx-checks">${r.notTested.map((x, i) => `<li><label><input type="checkbox" data-manual="${i}"${S.manual.has(i) ? ' checked' : ''}> <span><b>${esc(x.title)}</b><small>${esc(x.why)}</small></span></label></li>`).join('')}</ul>
      <p class="hint" id="cxChkN" role="status" aria-live="polite">${esc(t('cx_check_n', { n, m: r.notTested.length }))}</p></section>`;
  }
  function distribution(r) {
    const total = SEVS.reduce((a, s) => a + r.counts[s], 0);
    const bar = total ? `<div class="cx-stack" role="img" aria-label="${esc(SEVS.map((s) => `${t('cx_sev_' + s)} ${r.counts[s]}`).join(', '))}">${SEVS.filter((s) => r.counts[s]).map((s) => `<span data-sev="${s}" style="flex:${r.counts[s]}"></span>`).join('')}</div>` : `<p class="hint">${esc(t('cx_chart_none'))}</p>`;
    const legend = `<ul class="cx-legend">${SEVS.map((s) => `<li>${sevBadge(s)} <b>${r.counts[s]}</b></li>`).join('')}</ul>`;
    const rows = (map, labelFn) => { const mx = Math.max(1, ...Object.values(map)); const e = Object.entries(map).sort((a, b) => b[1] - a[1]); return e.length ? `<ul class="cx-bars">${e.map(([k, v]) => `<li><span class="lb">${esc(labelFn(k))}</span><span class="tr"><span style="width:${Math.round((v / mx) * 100)}%"></span></span><b>${v}</b></li>`).join('')}</ul>` : `<p class="hint">${esc(t('cx_chart_none'))}</p>`; };
    const prin = {}, type = {};
    r.issues.forEach((i) => { const p = i.wcag.length ? [...new Set(i.wcag.map((w) => w.principle))] : ['Best practice']; p.forEach((x) => { prin[x] = (prin[x] || 0) + 1; }); type[i.type] = (type[i.type] || 0) + 1; });
    return `<div class="cx-charts"><section class="cx-card" aria-labelledby="cxC1"><h3 id="cxC1">${esc(t('cx_chart_sev'))}</h3>${bar}${legend}</section>
      <section class="cx-card" aria-labelledby="cxC2"><h3 id="cxC2">${esc(t('cx_chart_prin'))} ${tip('wcag')}</h3>${rows(prin, (k) => t('cx_p_' + k.toLowerCase().replace(/\s+/g, '_')))}</section>
      <section class="cx-card" aria-labelledby="cxC3"><h3 id="cxC3">${esc(t('cx_chart_type'))}</h3>${rows(type, (k) => t('cx_type_' + k))}</section>
      ${statusChart(r)}</div>`;
  }
  function render() {
    const r = S.report, out = $('#chkOut');
    if (!r) { out.hidden = true; $('#cxEmpty').hidden = false; return; }
    $('#cxEmpty').hidden = true; out.hidden = false;
    const tile = (n, label, extra = '') => `<div class="cx-tile${extra}"><b>${n}</b><span>${esc(label)}</span></div>`;
    const warn = r.warnings.map((w) => `<p class="cx-warn" role="note"><span aria-hidden="true">⚠</span> ${esc(t('cx_w_' + w))}${w === 'axe' && r.axeError ? ` (${esc(r.axeError)})` : ''}</p>`).join('');
    out.innerHTML = `
      <section class="cx-card cx-summary" aria-labelledby="cxSumT">
        ${ring(r.score)}
        <div class="cx-sum-main">
          <h2 id="cxSumT">${esc(t('cx_score'))} ${tip('score')}</h2>
          <p class="cx-grade"><b>${esc(t(gradeKey(r.grade)))}</b>${r.score === null ? '' : ' · ' + esc(t('cx_of100'))}</p>
          <p class="cx-meta"><span>${esc(t(r.source === 'file' ? 'cx_source_file' : 'cx_source_url'))}:</span> <b class="cx-target">${esc(r.target)}</b></p>
          <p class="cx-meta"><span>${esc(t('cx_scanned'))}:</span> ${esc(fmtDate(r.scannedAt))}${S.fromHistory ? ` · <i>${esc(t('cx_saved_scan'))}</i>` : ''}</p>
          <p class="cx-meta"><span>${esc(t('cx_engine'))}:</span> ${r.engine.axe ? `axe-core ${esc(r.engine.axe)} ${tip('axe')} + ` : ''}${esc(t('cx_static_rules'))}</p>
          <div class="cx-actions">
            <button type="button" class="btn solid" data-act="rescan"${r.source === 'file' && !S.file ? ' disabled' : ''}><svg class="ic" aria-hidden="true"><use href="#i-radar"/></svg> ${esc(t('cx_rescan'))}</button>
            <button type="button" class="btn ghost" data-act="pdf"><svg class="ic" aria-hidden="true"><use href="#i-download"/></svg> ${esc(t('cx_pdf'))}</button>
            <button type="button" class="btn ghost" data-act="copysum"><svg class="ic" aria-hidden="true"><use href="#i-copy"/></svg> ${esc(t('cx_copysum'))}</button>
            <button type="button" class="btn ghost" data-act="cmpprev">${esc(t('cx_cmp_prev'))}</button>
          </div>
          ${howScore(r)}
        </div>
      </section>
      ${warn}
      <div class="cx-tiles">
        ${SEVS.map((s) => `<div class="cx-tile" data-sev="${s}"><b>${r.counts[s]}</b><span>${sevBadge(s)}</span></div>`).join('')}
        ${tile(r.stats.passedChecks, t('cx_passed'), ' ok')}${tile(r.issues.length, t('cx_failed'))}${tile(r.stats.reviewItems, t('cx_review'))}
        ${tile(r.engine.axe ? r.stats.elementsTested : r.stats.elementsInSource, r.engine.axe ? t('cx_tested') : t('cx_in_source'))}
      </div>
      ${distribution(r)}
      <div class="cx-charts two">${coverageCard(r)}${checklistCard(r)}</div>
      <div class="cx-tabs" role="group" aria-label="${esc(t('cx_tabs'))}">
        ${[['issues', r.issues.length], ['passed', r.passed.length], ['review', r.review.length], ['wcag', ''], ['manual', r.notTested.length]].map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${esc(t('cx_tab_' + k))}${n !== '' ? ` <span class="cx-n">${n}</span>` : ''}</button>`).join('')}
      </div>
      <div id="cxPane"></div>
      <p class="hint cx-limits">${esc(t('cx_note'))}</p>`;
    renderPane();
  }
  function renderPane() {
    const r = S.report, p = $('#cxPane'); if (!r || !p) return;
    $$('#chkOut [data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === S.tab)));
    if (S.tab === 'issues') { p.innerHTML = explorerShell(r); Object.entries({ cxFSev: 'sev', cxFPrin: 'prin', cxFLevel: 'level', cxFType: 'type', cxFSrc: 'src' }).forEach(([id, k]) => { const el = $('#' + id); if (el) el.value = S.f[k]; }); renderIssues(); }
    else if (S.tab === 'passed') p.innerHTML = r.passed.length ? `<ul class="cx-list">${r.passed.map((x) => `<li><span class="cx-okmark" aria-hidden="true">✓</span><div><b>${esc(x.title)}</b>${x.count ? ` <span class="cx-chip">${esc(t('cx_elems', { n: x.count }))}</span>` : ''}<br><small>${esc(t(x.source === 'axe' ? 'cx_f_engine' : 'cx_f_static'))}${x.wcag.length ? ' · WCAG ' + esc(x.wcag.join(', ')) : ''}</small></div></li>`).join('')}</ul>` : `<p class="cx-emptyline">${esc(t('cx_pass_none'))}</p>`;
    else if (S.tab === 'review') p.innerHTML = `<p class="hint">${esc(t('cx_tip_review'))}</p>` + (r.review.length ? `<ul class="cx-list">${r.review.map((x) => `<li><span class="cx-okmark q" aria-hidden="true">?</span><div><b>${esc(x.title)}</b> <span class="cx-chip">${esc(t('cx_elems', { n: x.count }))}</span><br><small>${esc(x.description)}${x.wcag.length ? ' · WCAG ' + esc(x.wcag.join(', ')) : ''}</small>${x.elements.slice(0, 2).map((e) => `<pre class="cx-code"><code>${esc(e.html)}</code></pre>`).join('')}${x.helpUrl ? `<a href="${esc(x.helpUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('cx_i_learn'))}</a>` : ''}</div></li>`).join('')}</ul>` : `<p class="cx-emptyline">${esc(t('cx_review_none'))}</p>`);
    else if (S.tab === 'wcag') p.innerHTML = wcagMap(r);
    else p.innerHTML = `<p class="hint">${esc(t('cx_manual_lead'))}</p><ul class="cx-list">${r.notTested.map((x) => `<li><span class="cx-okmark n" aria-hidden="true">–</span><div><b>${esc(x.title)}</b><br><small>${esc(x.why)}</small></div></li>`).join('')}</ul>`;
  }
  function wcagMap(r) {
    const rows = new Map();
    const put = (sc, st) => { if (!rows.has(sc) || st === 'fail') rows.set(sc, st); };
    r.passed.forEach((x) => (x.wcag || []).forEach((sc) => put(sc, 'pass')));
    r.review.forEach((x) => (x.wcag || []).forEach((sc) => { if (rows.get(sc) !== 'fail') rows.set(sc, rows.get(sc) === 'pass' ? 'pass' : 'review'); }));
    r.issues.forEach((i) => i.wcag.forEach((w) => put(w.sc, 'fail')));
    const list = [...rows.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!list.length) return `<p class="cx-emptyline">${esc(t('cx_map_none'))}</p>`;
    return `<p class="hint">${esc(t('cx_map_lead'))}</p><div class="cx-tablewrap"><table class="cx-table"><caption class="sr">${esc(t('cx_tab_wcag'))}</caption><thead><tr><th scope="col">${esc(t('cx_map_sc'))}</th><th scope="col">${esc(t('cx_map_name'))}</th><th scope="col">${esc(t('cx_f_level'))}</th><th scope="col">WCAG</th><th scope="col">${esc(t('cx_map_status'))}</th></tr></thead><tbody>${list.map((sc) => { const w = M.wcagRef(sc), s = rows.get(sc); return `<tr><th scope="row">${esc(sc)}</th><td>${w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.name)}</a>` : esc(w.name)}</td><td>${esc(w.level)}</td><td>${esc(w.ver)}</td><td><span class="cx-status ${s}">${esc(t('cx_st_' + s))}</span></td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function explorerShell(r) {
    const sel = (id, label, opts) => `<div class="field"><label for="${id}">${esc(label)}</label><select id="${id}"><option value="">${esc(t('cx_f_all'))}</option>${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></div>`;
    return `<section class="cx-card cx-explorer" aria-labelledby="cxExT"><h3 id="cxExT">${esc(t('cx_ex_title'))}</h3>
      <div class="cx-filters">
        <div class="field cx-search"><label for="cxQ">${esc(t('cx_f_search'))}</label><input id="cxQ" type="search" autocomplete="off" value="${esc(S.f.q)}" /></div>
        ${sel('cxFSev', t('cx_f_sev'), SEVS.map((s) => [s, t('cx_sev_' + s)]))}
        ${sel('cxFPrin', t('cx_f_prin'), ['Perceivable', 'Operable', 'Understandable', 'Robust', 'Best practice'].map((p) => [p, t('cx_p_' + p.toLowerCase().replace(/\s+/g, '_'))]))}
        ${sel('cxFLevel', t('cx_f_level'), [['A', 'A'], ['AA', 'AA'], ['AAA', 'AAA']])}
        ${sel('cxFType', t('cx_f_type'), Object.keys(M.TYPES).filter((k) => r.issues.some((i) => i.type === k)).map((k) => [k, t('cx_type_' + k)]))}
        ${sel('cxFSrc', t('cx_f_src'), [['axe', t('cx_f_engine')], ['static', t('cx_f_static')]])}
      </div>
      <div class="cx-toolbar"><p id="cxCount" class="hint" role="status" aria-live="polite"></p>
        <button type="button" class="btn ghost" data-act="reset">${esc(t('cx_f_reset'))}</button>
        <button type="button" class="btn ghost" data-act="expand">${esc(t('cx_f_expand'))}</button>
        <button type="button" class="btn ghost" data-act="collapse">${esc(t('cx_f_collapse'))}</button></div>
      <div id="cxIssues"></div></section>`;
  }
  function filtered() {
    const f = S.f, q = f.q.trim().toLowerCase();
    return S.report.issues.filter((i) => {
      if (f.sev && i.severity !== f.sev) return false;
      if (f.type && i.type !== f.type) return false;
      if (f.src && i.source !== f.src) return false;
      if (f.prin && !(f.prin === 'Best practice' ? !i.wcag.length : i.wcag.some((w) => w.principle === f.prin))) return false;
      if (f.level && !i.wcag.some((w) => w.level === f.level)) return false;
      if (q && !(`${i.title} ${i.description} ${i.fix} ${i.rule} ${i.wcag.map((w) => w.sc + ' ' + w.name).join(' ')} ${i.elements.map((e) => e.html).join(' ')}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }
  const codeBlock = (label, code, note) => code ? `<div class="cx-codewrap"><p class="cx-lbl">${esc(label)}${note ? ` <small>(${esc(note)})</small>` : ''}</p><pre class="cx-code" tabindex="0"><code>${esc(code)}</code></pre></div>` : '';
  function issueCard(i, idx) {
    const w = i.wcag.length ? i.wcag.map((x) => `<span class="cx-chip" title="${esc(x.name)}">WCAG ${esc(x.sc)} · ${esc(x.level)}${x.ver ? ' · ' + esc(x.ver.split(' ')[0]) : ''}</span>`).join(' ') : `<span class="cx-chip">${esc(t('cx_f_bp'))}</span>`;
    return `<details class="cx-issue" data-sev="${i.severity}" data-i="${idx}"><summary><span class="cx-sum-row">${sevBadge(i.severity)}<b class="cx-ititle">${esc(i.title)}</b><span class="cx-chip cnt">${esc(t('cx_elems', { n: i.count }))}</span></span><span class="cx-sum-row">${w}</span></summary>
      <div class="cx-ibody">
        <p>${esc(i.description)}</p>
        <h4>${esc(t('cx_i_why'))}</h4><p>${esc(i.impact)}</p>
        <h4>${esc(t('cx_i_wcag'))}</h4><p>${i.wcag.length ? i.wcag.map((x) => `${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.sc)} ${esc(x.name)}</a>` : esc(x.sc)} (${esc(t('cx_f_level'))} ${esc(x.level)}, WCAG ${esc(x.ver)})`).join('; ') : esc(t('cx_f_bp'))}</p>
        <h4>${esc(t('cx_i_elements'))}</h4>${i.elements.length ? i.elements.map((e) => `${e.selector ? `<p class="cx-sel"><code>${esc(e.selector)}</code></p>` : ''}<pre class="cx-code" tabindex="0"><code>${esc(e.html)}</code></pre>`).join('') : `<p class="hint">${esc(t('cx_i_noel'))}</p>`}
        ${i.count > i.elements.length ? `<p class="hint">${esc(t('cx_i_more', { n: i.count - i.elements.length }))}</p>` : ''}
        <h4>${esc(t('cx_i_fix'))}</h4><p>${esc(i.fix)}</p>
        ${codeBlock(t('cx_i_bad'), i.bad, i.auto || i.real ? t('cx_i_auto') : t('cx_i_generic'))}${i.good ? codeBlock(t('cx_i_good'), i.good, i.auto ? t('cx_i_auto') : t('cx_i_generic')) : `<p class="hint">${esc(t('cx_i_noexample'))}</p>`}
        <div class="cx-actions"><button type="button" class="btn solid" data-act="copyfix" data-i="${idx}">${esc(t('cx_i_copyfix'))}</button>${i.helpUrl ? `<a class="btn ghost" href="${esc(i.helpUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('cx_i_learn'))}</a>` : ''}</div>
      </div></details>`;
  }
  function renderIssues() {
    const box = $('#cxIssues'); if (!box) return;
    const all = S.report.issues, list = filtered();
    $('#cxCount').textContent = t('cx_f_count', { n: list.length, m: all.length });
    box.innerHTML = list.length ? list.map((i) => issueCard(i, all.indexOf(i))).join('') : `<p class="cx-emptyline">${esc(all.length ? t('cx_f_none') : t('cx_no_issues'))}</p>`;
  }
  function fixText(i) {
    return [`${i.title} (${t('cx_sev_' + i.severity)}${i.wcag.length ? ', WCAG ' + i.wcag.map((w) => w.sc).join(', ') : ''})`, '', i.fix, i.good ? '\n' + t('cx_i_good') + ':\n' + i.good : ''].join('\n').trim();
  }
  function summaryText(r) {
    const lines = ['Barrier Radar - accessibility report', `${r.target}`, `${t('cx_score')}: ${r.score}/100 (${r.grade})`, SEVS.map((s) => `${s}: ${r.counts[s]}`).join(', '), `${t('cx_passed')}: ${r.passed.length}`, ''];
    r.issues.forEach((i) => lines.push(`[${i.severity.toUpperCase()}] ${i.title} - ${i.count}${i.wcag.length ? ' (WCAG ' + i.wcag.map((w) => w.sc).join(', ') + ')' : ''}`));
    lines.push('', t('cx_note')); return lines.join('\n');
  }
  async function pdf(btn, report) {
    const rep0 = report || S.report; btn.disabled = true; const old = btn.innerHTML; btn.textContent = t('cx_pdf_busy');
    try {
      const rep = { ...rep0, scannedAt: fmtDate(rep0.scannedAt), coverage: { items: coverageItems(rep0.coverage, te) } };
      const res = await fetch('/api/checker/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: rep }) });
      if (!res.ok) throw new Error('pdf');
      const blob = await res.blob(); const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'barrier-radar-' + siteName(rep0.target).replace(/[^a-z0-9.-]+/gi, '-') + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(t('cx_pdf_done'));
    } catch { toast(t('cx_pdf_fail')); } finally { btn.disabled = false; btn.innerHTML = old; }
  }

  /* ---------- history and comparison ---------- */
  async function loadHistory() {
    if (!IA.user) { S.scans = []; renderHistory(); return; }
    try { S.scans = (await api('/checker/scans')).scans; } catch { S.scans = []; }
    renderHistory();
  }
  const siteName = (target) => { try { return new URL(target).hostname.replace(/^www\./, ''); } catch { return String(target || ''); } };
  const band = (n) => (n >= 90 ? 'good' : n >= 70 ? 'fair' : n >= 40 ? 'work' : 'poor');
  function renderHistory() {
    const box = $('#cxHist'); if (!box) return;
    if (!IA.user) {
      box.innerHTML = `<div class="cx-hempty"><svg class="ic big" aria-hidden="true" focusable="false"><use href="#i-shield"/></svg><h3>${esc(t('cx_h_g_t'))}</h3><ul class="cx-benefits"><li>${esc(t('cx_h_g_1'))}</li><li>${esc(t('cx_h_g_2'))}</li><li>${esc(t('cx_h_g_3'))}</li></ul><p class="hint">${esc(t('cx_h_guest'))}</p><button type="button" class="btn solid" data-act="signin">${esc(t('cx_h_signin'))}</button></div>`; return;
    }
    if (!S.scans.length) { box.innerHTML = `<div class="cx-hempty"><svg class="ic big" aria-hidden="true" focusable="false"><use href="#i-radar"/></svg><h3>${esc(t('cx_h_empty_t'))}</h3><p>${esc(t('cx_h_empty_p'))}</p><button type="button" class="btn solid" data-act="gotoscan">${esc(t('cx_h_empty_b'))}</button></div>`; return; }
    const best = Math.max(...S.scans.map((s) => s.score));
    box.innerHTML = `<p class="cx-hstats">${esc(t('cx_h_stats', { n: S.scans.length, s: S.scans[0].score, b: best }))}</p>
      <div class="cx-toolbar"><button type="button" class="btn solid" data-act="cmppick"${S.pick.size === 2 ? '' : ' aria-disabled="true"'}>${esc(t('cx_h_compare'))}</button><span class="hint" id="cxPickN" role="status" aria-live="polite">${esc(t('cx_h_sel_n', { n: S.pick.size }))}</span><button type="button" class="btn ghost" data-act="clearhist">${esc(t('cx_h_clear'))}</button></div>
      <ul class="cx-hist">${S.scans.map((s) => `<li>
        <label class="cx-pick"><input type="checkbox" data-pick="${s.id}"${S.pick.has(s.id) ? ' checked' : ''} aria-label="${esc(t('cx_h_select', { t: siteName(s.target) }))}"></label>
        <span class="cx-score-pill" data-band="${band(s.score)}" aria-label="${esc(t('cx_score'))} ${s.score}">${s.score}</span>
        <div class="cx-h-main"><b class="cx-hname">${esc(siteName(s.target))}</b>
          <span class="cx-hurl">${esc(s.target)}</span>
          <small>${esc(t('cx_h_when'))}: ${esc(fmtDate(s.created_at))} · ${esc(t(s.source === 'file' ? 'cx_source_file' : 'cx_source_url'))}</small>
          <span class="cx-hcounts">${SEVS.map((k) => `<span class="cx-sev" data-sev="${k}"><span aria-hidden="true">${SYM[k]}</span> ${esc(t('cx_sev_' + k))} ${(s.counts && s.counts[k]) || 0}</span>`).join('')}</span></div>
        <div class="cx-h-act"><button type="button" class="btn solid" data-act="hview" data-id="${s.id}">${esc(t('cx_h_report'))}</button><button type="button" class="btn ghost" data-act="hpdf" data-id="${s.id}">${esc(t('cx_h_pdf'))}</button><button type="button" class="btn ghost" data-act="hprev" data-id="${s.id}">${esc(t('cx_h_cmp_prev'))}</button>${s.source === 'url' ? `<button type="button" class="btn ghost" data-act="hrescan" data-id="${s.id}">${esc(t('cx_h_rescan'))}</button>` : ''}<button type="button" class="btn ghost danger" data-act="hdel" data-id="${s.id}" aria-label="${esc(t('cx_h_delete'))}: ${esc(siteName(s.target))}">${esc(t('cx_h_delete'))}</button></div></li>`).join('')}</ul>`;
  }
  function normalize(r) { // reports saved by an earlier version may lack newer fields
    r.passed = r.passed || []; r.review = r.review || []; r.warnings = r.warnings || []; r.notTested = r.notTested || M.NOT_TESTED.map((x) => ({ ...x }));
    r.issues.forEach((i) => { i.wcag = i.wcag || []; i.elements = i.elements || []; });
    if (!r.breakdown) Object.assign(r, scoreOf(r.issues, r.passed.length));
    if (!r.coverage || !r.coverage.static) r.coverage = { static: { status: 'done', rules: (r.engine && r.engine.staticRules) || 0 }, axe: { status: r.engine && r.engine.axe ? 'done' : 'notrun', err: '', source: r.source, fetched: 0, linked: 0 }, js: { status: 'no' }, manual: { status: 'no' } };
    r.stats = r.stats || { elementsTested: 0, elementsInSource: 0, passedChecks: r.passed.length, reviewItems: r.review.length };
    return r;
  }
  async function getScan(id) { return normalize((await api('/checker/scans/' + id)).report); }
  function compare(a, b) { // a = earlier, b = later
    const ka = new Map(a.issues.map((i) => [i.key, i])), kb = new Map(b.issues.map((i) => [i.key, i]));
    const fixed = a.issues.filter((i) => !kb.has(i.key)), added = b.issues.filter((i) => !ka.has(i.key)), same = b.issues.filter((i) => ka.has(i.key));
    S.compare = { a, b, fixed, added, same }; renderCompare();
  }
  function renderCompare() {
    const c = S.compare, box = $('#cxCompare'); if (!c) { box.hidden = true; return; }
    const d = c.b.score - c.a.score; const list = (arr) => arr.length ? `<ul class="cx-list">${arr.map((i) => `<li><div>${sevBadge(i.severity)} <b>${esc(i.title)}</b> <span class="cx-chip">${esc(t('cx_elems', { n: i.count }))}</span></div></li>`).join('')}</ul>` : `<p class="hint">${esc(t('cx_c_none'))}</p>`;
    box.hidden = false;
    box.innerHTML = `<h2 id="cxCmpT">${esc(t('cx_c_title'))}</h2><div class="cx-cmp-scores"><div><small>${esc(t('cx_c_before'))} · ${esc(fmtDate(c.a.scannedAt))}</small><b>${c.a.score}</b></div><div class="cx-delta" data-d="${d > 0 ? 'up' : d < 0 ? 'down' : 'same'}"><small>${esc(t('cx_c_change'))}</small><b>${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '= '}${d}</b></div><div><small>${esc(t('cx_c_after'))} · ${esc(fmtDate(c.b.scannedAt))}</small><b>${c.b.score}</b></div></div>
      <div class="cx-cmp-cols"><section><h3>${esc(t('cx_c_fixed'))} (${c.fixed.length})</h3>${list(c.fixed)}</section><section><h3>${esc(t('cx_c_new'))} (${c.added.length})</h3>${list(c.added)}</section><section><h3>${esc(t('cx_c_same'))} (${c.same.length})</h3>${list(c.same)}</section></div>
      <button type="button" class="btn ghost" data-act="cmpclose">${esc(t('cx_c_close'))}</button>`;
    box.setAttribute('tabindex', '-1'); box.focus(); box.scrollIntoView({ block: 'start' });
  }

  /* ---------- tooltips ---------- */
  let tipEl = null;
  function closeTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
  function openTip(btn) {
    const same = tipEl && tipEl.dataset.for === btn.dataset.tip; closeTip(); if (same) return;
    tipEl = document.createElement('div'); tipEl.className = 'cx-tipbox'; tipEl.setAttribute('role', 'status'); tipEl.dataset.for = btn.dataset.tip; tipEl.textContent = t('cx_tip_' + btn.dataset.tip);
    document.body.appendChild(tipEl);
    const b = btn.getBoundingClientRect(), w = Math.min(320, innerWidth - 24);
    tipEl.style.width = w + 'px'; tipEl.style.left = Math.max(12, Math.min(innerWidth - w - 12, b.left + scrollX - w / 2 + b.width / 2)) + 'px'; tipEl.style.top = (b.bottom + scrollY + 8) + 'px';
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTip(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.cx-tip') && !e.target.closest('.cx-tipbox')) closeTip(); });

  /* ---------- wiring ---------- */
  function setMode(m) {
    S.mode = m;
    $$('#cxModes [data-mode]').forEach((b) => { const on = b.dataset.mode === m; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#cxPanelUrl').hidden = m !== 'url'; $('#cxPanelFile').hidden = m !== 'file';
    $('#chkGo').querySelector('.cx-go-t').textContent = t(m === 'file' ? 'cx_go_file' : 'cx_go'); $('#chkStatus').textContent = '';
  }
  function setFile(f) {
    S.file = f || null; $('#cxFileChip').hidden = !f; $('#cxFileName').textContent = f ? `${f.name} · ${(f.size / 1024).toFixed(1)} KB` : '';
    $('#cxDrop').classList.toggle('has', !!f); if (f && f.size > 1_000_000) $('#chkStatus').textContent = t('cx_file_big');
  }
  $('#cxModes').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
  $('#cxModes').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = S.mode === 'url' ? 'file' : 'url'; setMode(next); $(`#cxModes [data-mode="${next}"]`).focus(); e.preventDefault();
  });
  $('#chkFile').addEventListener('change', (e) => setFile(e.target.files[0]));
  $('#cxFileBtn').addEventListener('click', () => $('#chkFile').click());
  $('#cxFileDel').addEventListener('click', () => { $('#chkFile').value = ''; setFile(null); $('#cxFileBtn').focus(); });
  const drop = $('#cxDrop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) setFile(f); });
  $('#chkForm').addEventListener('submit', (e) => { e.preventDefault(); scan(); });
  $('#cxRetry').addEventListener('click', () => scan());

  async function onAct(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act, r = S.report;
    if (a === 'rescan') {
      if (r.source === 'url') { setMode('url'); $('#chkUrl').value = r.target; scan(); } else if (S.file) { setMode('file'); scan(); }
    } else if (a === 'pdf') pdf(b);
    else if (a === 'copysum') toast(t((await copyText(summaryText(r))) ? 'cx_copied' : 'cx_copy_fail'));
    else if (a === 'copyfix') toast(t((await copyText(fixText(r.issues[+b.dataset.i]))) ? 'cx_i_copied' : 'cx_copy_fail'));
    else if (a === 'cmpprev') {
      if (!IA.user) { toast(t('cx_h_guest')); return IA.openAuth(); }
      await loadHistory();
      const prev = S.scans.find((s) => s.target === r.target && String(s.id) !== String(S.saved));
      if (!prev) { toast(t('cx_none_prev')); return; }
      try { compare(await getScan(prev.id), r); } catch (err) { toast(err.message); }
    } else if (a === 'reset') { S.f = { q: '', sev: '', prin: '', level: '', type: '', src: '' }; renderPane(); }
    else if (a === 'expand' || a === 'collapse') $$('#cxIssues details').forEach((d) => { d.open = a === 'expand'; });
    else if (a === 'signin') IA.openAuth();
    else if (a === 'gotoscan') { $('#chkForm').scrollIntoView(); (S.mode === 'file' ? $('#cxFileBtn') : $('#chkUrl')).focus(); }
    else if (a === 'hpdf') { try { await pdf(b, await getScan(b.dataset.id)); } catch (err) { toast(err.message); } }
    else if (a === 'hprev') {
      const i = S.scans.findIndex((x) => String(x.id) === b.dataset.id), cur = S.scans[i];
      const prev = S.scans.slice(i + 1).find((x) => x.target === cur.target);
      if (!prev) { toast(t('cx_h_nonprev')); return; }
      try { compare(await getScan(prev.id), await getScan(cur.id)); } catch (err) { toast(err.message); }
    }
    else if (a === 'cmpclose') { S.compare = null; renderCompare(); }
    else if (a === 'hview') { try { S.report = await getScan(b.dataset.id); S.fromHistory = true; S.saved = b.dataset.id; S.tab = 'issues'; S.html = null; render(); $('#chkOut').focus(); $('#chkOut').scrollIntoView(); } catch (err) { toast(err.message); } }
    else if (a === 'hrescan') { const s = S.scans.find((x) => String(x.id) === b.dataset.id); if (s) { setMode('url'); $('#chkUrl').value = s.target; $('#chkForm').scrollIntoView(); scan(); } }
    else if (a === 'hdel') { try { await api('/checker/scans/' + b.dataset.id, { method: 'DELETE' }); S.pick.delete(+b.dataset.id); toast(t('cx_h_deleted')); await loadHistory(); } catch (err) { toast(err.message); } }
    else if (a === 'clearhist') { if (await IA.confirmDlg(t('cx_h_clear_q'))) { try { await api('/checker/scans', { method: 'DELETE' }); S.pick.clear(); await loadHistory(); } catch (err) { toast(err.message); } } }
    else if (a === 'cmppick') {
      if (S.pick.size !== 2) { toast(t('cx_h_pick2')); return; }
      const [x, y] = [...S.pick].sort((p, q) => p - q);
      try { compare(await getScan(x), await getScan(y)); } catch (err) { toast(err.message); }
    }
  }
  $('#chkOut').addEventListener('click', (e) => { const tb = e.target.closest('[data-tab]'); if (tb) { S.tab = tb.dataset.tab; renderPane(); return; } const tp = e.target.closest('.cx-tip'); if (tp) { openTip(tp); return; } onAct(e); });
  $('#cxHistWrap').addEventListener('click', (e) => { const tp = e.target.closest('.cx-tip'); if (tp) { openTip(tp); return; } onAct(e); });
  $('#cxCompare').addEventListener('click', onAct); $('#cxError').addEventListener('click', (e) => { if (e.target.closest('.cx-tip')) openTip(e.target.closest('.cx-tip')); });
  $('#cxForm2').addEventListener('click', (e) => { const tp = e.target.closest('.cx-tip'); if (tp) openTip(tp); });
  $('#cxHist').addEventListener('change', (e) => { const c = e.target.closest('[data-pick]'); if (!c) return; const id = +c.dataset.pick; if (c.checked) { if (S.pick.size >= 2) { c.checked = false; toast(t('cx_h_pick2')); return; } S.pick.add(id); } else S.pick.delete(id); renderHistory(); const nb = $(`#cxHist [data-pick="${id}"]`); if (nb) nb.focus(); });
  $('#chkOut').addEventListener('change', (e) => { const c = e.target.closest('[data-manual]'); if (!c) return; if (c.checked) S.manual.add(+c.dataset.manual); else S.manual.delete(+c.dataset.manual); $('#cxChkN').textContent = t('cx_check_n', { n: S.manual.size, m: S.report.notTested.length }); });
  $('#chkOut').addEventListener('input', (e) => { if (e.target.id === 'cxQ') { S.f.q = e.target.value; renderIssues(); } });
  $('#chkOut').addEventListener('change', (e) => {
    const m = { cxFSev: 'sev', cxFPrin: 'prin', cxFLevel: 'level', cxFType: 'type', cxFSrc: 'src' }[e.target.id];
    if (m) { S.f[m] = e.target.value; renderIssues(); }
  });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'checker') loadHistory(); });
  document.addEventListener('ia:auth', () => { S.pick.clear(); loadHistory(); });
  document.addEventListener('ia:lang', () => {
    setMode(S.mode); setBusy(S.busy); renderHistory(); if (S.report) { const keep = { ...S.f }; render(); S.f = keep; } if (S.compare) renderCompare();
  });
  setMode('url'); renderHistory(); render();
  if (IA.view === 'checker') loadHistory();
})();
