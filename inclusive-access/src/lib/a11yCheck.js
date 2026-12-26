// Static accessibility checker. It reads the HTML as delivered (no JavaScript is run), so it can
// find common, mechanical problems. It cannot prove a page meets WCAG; real review needs people.
const cheerio = require('cheerio');

const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', orange: '#ffa500', purple: '#800080', maroon: '#800000', teal: '#008080', lime: '#00ff00', aqua: '#00ffff', fuchsia: '#ff00ff', olive: '#808000' };

function parseColor(v) {
  if (!v) return null;
  v = String(v).trim().toLowerCase();
  if (NAMED[v]) v = NAMED[v];
  let m = v.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split('').map((c) => parseInt(c + c, 16));
  m = v.match(/^#([0-9a-f]{6})$/);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) { const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])); return a < 1 ? null : [+m[1], +m[2], +m[3]]; }
  return null; // var(), gradients, hsl, etc.: not judged
}
function lum([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

function declarations(text) {
  const out = {};
  for (const part of String(text || '').split(';')) {
    const i = part.indexOf(':'); if (i < 0) continue;
    out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim().replace(/!important/i, '').trim();
  }
  return out;
}

// Only simple selectors (tag, .class, #id, tag.class) from <style> blocks are understood
function simpleRules($) {
  const rules = [];
  $('style').each((_, el) => {
    const css = $(el).text().replace(/\/\*[\s\S]*?\*\//g, '');
    const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
    while ((m = re.exec(css))) {
      const decl = declarations(m[2]);
      if (!decl.color && !decl['background-color'] && !decl.background) continue;
      for (const sel of m[1].split(',').map((s) => s.trim())) if (/^[a-z0-9]*([.#][\w-]+)?$/i.test(sel) && sel) rules.push({ sel, decl });
    }
  });
  return rules;
}

const text = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const snippet = ($, el) => { const h = $.html(el) || ''; return h.length > 140 ? h.slice(0, 137) + '...' : h; };

const RULES = {
  'html-lang':        { title: 'Page language is not set', severity: 'serious', wcag: '3.1.1', fix: 'Add a lang attribute to the <html> element, for example <html lang="en"> or lang="ta".' },
  'html-lang-valid':  { title: 'Page language code looks invalid', severity: 'moderate', wcag: '3.1.1', fix: 'Use a valid language code such as en, ta or hi.' },
  'doc-title':        { title: 'Page has no title', severity: 'serious', wcag: '2.4.2', fix: 'Add a short, descriptive <title> inside <head>.' },
  'img-alt':          { title: 'Image has no alternative text', severity: 'critical', wcag: '1.1.1', fix: 'Add an alt attribute that says what the image shows. Use alt="" only for purely decorative images.' },
  'img-alt-filename': { title: 'Image alternative text looks like a file name', severity: 'moderate', wcag: '1.1.1', fix: 'Replace the file name with a short description of what the image shows.' },
  'input-label':      { title: 'Form field has no label', severity: 'critical', wcag: '1.3.1 / 3.3.2 / 4.1.2', fix: 'Add a <label for="id"> that matches the field, or an aria-label. A placeholder is not a label.' },
  'button-name':      { title: 'Button has no accessible name', severity: 'critical', wcag: '4.1.2', fix: 'Put visible text inside the button, or add an aria-label that says what it does.' },
  'link-name':        { title: 'Link has no accessible name', severity: 'serious', wcag: '2.4.4 / 4.1.2', fix: 'Give the link readable text, or an aria-label if it contains only an icon.' },
  'link-vague':       { title: 'Link text is not descriptive', severity: 'minor', wcag: '2.4.4', fix: 'Replace words like "click here" or "read more" with text that says where the link goes.' },
  'heading-h1-missing': { title: 'Page has no main heading (h1)', severity: 'moderate', wcag: '1.3.1 / 2.4.6', fix: 'Add one <h1> that names the page.' },
  'heading-h1-multiple': { title: 'Page has more than one h1', severity: 'minor', wcag: '1.3.1', fix: 'Keep a single h1 and use h2 to h6 for sub-sections.' },
  'heading-skip':     { title: 'Heading levels are skipped', severity: 'moderate', wcag: '1.3.1', fix: 'Do not jump levels (for example h2 straight to h4). Go down one level at a time.' },
  'heading-empty':    { title: 'Heading is empty', severity: 'serious', wcag: '1.3.1 / 2.4.6', fix: 'Remove the empty heading or give it text.' },
  'contrast':         { title: 'Text colour may not have enough contrast', severity: 'serious', wcag: '1.4.3', fix: 'Raise the contrast to at least 4.5:1 (3:1 for large text). Darken the text or lighten the background.' },
  'landmark-main':    { title: 'Page has no main landmark', severity: 'moderate', wcag: '1.3.1 / 2.4.1', fix: 'Wrap the page\'s main content in a <main> element so screen reader users can jump to it.' },
  'skip-link':        { title: 'No skip link found', severity: 'minor', wcag: '2.4.1', fix: 'Add a first link such as <a href="#main">Skip to main content</a> that becomes visible on focus.' },
  'viewport-zoom':    { title: 'Zooming is disabled', severity: 'serious', wcag: '1.4.4', fix: 'Remove user-scalable=no and maximum-scale=1 from the viewport meta tag.' },
  'viewport-missing': { title: 'No viewport meta tag', severity: 'minor', wcag: '1.4.10', fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> so the page adapts to small screens.' },
  'tabindex-positive':{ title: 'Positive tabindex found', severity: 'moderate', wcag: '2.4.3', fix: 'Remove tabindex values above 0; they make the keyboard order confusing.' },
  'duplicate-id':     { title: 'Duplicate id values', severity: 'moderate', wcag: '4.1.1 / 1.3.1', fix: 'Each id must be unique, because labels and ARIA references point to ids.' },
  'table-headers':    { title: 'Data table has no header cells', severity: 'moderate', wcag: '1.3.1', fix: 'Use <th> for header cells (with scope="col" or "row").' },
  'iframe-title':     { title: 'Frame has no title', severity: 'serious', wcag: '4.1.2 / 2.4.1', fix: 'Add a title attribute that describes the frame\'s content.' },
  'media-captions':   { title: 'Video has no captions track', severity: 'serious', wcag: '1.2.2', fix: 'Add a <track kind="captions"> with captions for spoken content.' },
  'meta-refresh':     { title: 'Page refreshes or redirects automatically', severity: 'moderate', wcag: '2.2.1 / 3.2.5', fix: 'Remove the meta refresh, or let people control it.' },
  'click-not-keyboard': { title: 'Clickable element cannot be reached with a keyboard', severity: 'serious', wcag: '2.1.1 / 4.1.2', fix: 'Use a real <button> or <a href>, or add tabindex="0", a role and keyboard handlers (Enter and Space).' },
  'autoplay':         { title: 'Media starts playing on its own', severity: 'moderate', wcag: '1.4.2', fix: 'Do not autoplay audio or video, or provide a visible control to stop it.' }
};
const WEIGHT = { critical: 10, serious: 6, moderate: 3, minor: 1 };

function analyze(html) {
  const $ = cheerio.load(html);
  const issues = [];
  const add = (rule, el, extra = {}) => issues.push({ rule, ...RULES[rule], element: el ? snippet($, el) : undefined, ...extra });
  const passed = new Set(); const checked = new Set();
  const track = (rule, bad) => { checked.add(rule); if (!bad) passed.add(rule); };

  // page-level
  const lang = $('html').attr('lang');
  if (!lang || !lang.trim()) { add('html-lang'); track('html-lang', true); }
  else { track('html-lang', false); const ok = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang.trim()); if (!ok) add('html-lang-valid', null, { detail: `Found: "${lang}"` }); track('html-lang-valid', !ok); }
  const title = text($('head > title, title').first().text());
  if (!title) add('doc-title'); track('doc-title', !title);

  // images
  let imgBad = false;
  $('img').each((_, el) => {
    const alt = $(el).attr('alt'); const role = ($(el).attr('role') || '').toLowerCase();
    if (alt === undefined && role !== 'presentation' && role !== 'none' && !$(el).attr('aria-label') && !$(el).attr('aria-labelledby')) { add('img-alt', el); imgBad = true; }
    else if (alt && /\.(png|jpe?g|gif|svg|webp)$|^(img|image|dsc|screenshot)[-_ ]?\d*$/i.test(alt.trim())) { add('img-alt-filename', el); imgBad = true; }
  });
  $('input[type=image]').each((_, el) => { if (!$(el).attr('alt')) { add('img-alt', el); imgBad = true; } });
  track('img-alt', imgBad);

  // forms
  let formBad = false;
  const labelFor = new Set(); $('label[for]').each((_, l) => labelFor.add($(l).attr('for')));
  $('input, select, textarea').each((_, el) => {
    const type = (($(el).attr('type') || 'text')).toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) return;
    const id = $(el).attr('id');
    const named = (id && labelFor.has(id)) || $(el).closest('label').length || text($(el).attr('aria-label')) || $(el).attr('aria-labelledby') || text($(el).attr('title'));
    if (!named) { add('input-label', el); formBad = true; }
  });
  track('input-label', formBad);

  let btnBad = false;
  $('button, [role=button], input[type=submit], input[type=button]').each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const name = tag === 'input' ? text($(el).attr('value')) : text($(el).text());
    const hasImgAlt = text($(el).find('img[alt]').map((_, i) => $(i).attr('alt')).get().join(''));
    if (!name && !hasImgAlt && !text($(el).attr('aria-label')) && !$(el).attr('aria-labelledby') && !text($(el).attr('title'))) { add('button-name', el); btnBad = true; }
  });
  track('button-name', btnBad);

  // links
  let linkBad = false, vagueBad = false;
  $('a[href]').each((_, el) => {
    const label = text($(el).text()) || text($(el).find('img[alt]').map((_, i) => $(i).attr('alt')).get().join('')) || text($(el).attr('aria-label')) || text($(el).attr('title'));
    if (!label && !$(el).attr('aria-labelledby')) { add('link-name', el); linkBad = true; }
    else if (/^(click here|here|read more|more|link|learn more|this)$/i.test(label || '') && !$(el).attr('aria-label')) { add('link-vague', el); vagueBad = true; }
  });
  track('link-name', linkBad); track('link-vague', vagueBad);

  // headings
  const heads = $('h1,h2,h3,h4,h5,h6').toArray();
  const h1s = heads.filter((h) => h.tagName === 'h1');
  if (!h1s.length) add('heading-h1-missing'); track('heading-h1-missing', !h1s.length);
  if (h1s.length > 1) add('heading-h1-multiple', h1s[1], { detail: `${h1s.length} h1 elements found` }); track('heading-h1-multiple', h1s.length > 1);
  let skipBad = false, emptyBad = false, prev = 0;
  heads.forEach((h) => {
    const lvl = +h.tagName[1];
    if (!text($(h).text()) && !$(h).find('img[alt]').length && !text($(h).attr('aria-label'))) { add('heading-empty', h); emptyBad = true; }
    if (prev && lvl > prev + 1) { add('heading-skip', h, { detail: `h${prev} is followed by h${lvl}` }); skipBad = true; }
    prev = lvl;
  });
  track('heading-skip', skipBad); track('heading-empty', emptyBad);

  // landmarks / skip link
  const hasMain = $('main, [role=main]').length > 0; if (!hasMain) add('landmark-main'); track('landmark-main', !hasMain);
  const firstLinks = $('a[href^="#"]').slice(0, 4).toArray();
  const skip = firstLinks.some((a) => /skip|jump|main content|content/i.test(text($(a).text())));
  if (!skip) add('skip-link'); track('skip-link', !skip);

  // viewport
  const vp = $('meta[name=viewport]').attr('content') || '';
  if (!vp) add('viewport-missing'); track('viewport-missing', !vp);
  const zoomOff = /user-scalable\s*=\s*(no|0)/i.test(vp) || /maximum-scale\s*=\s*1(\.0)?\b/i.test(vp);
  if (zoomOff) add('viewport-zoom', null, { detail: `Found: "${vp}"` }); track('viewport-zoom', zoomOff);

  // misc
  const tabPos = $('[tabindex]').toArray().filter((e) => parseInt($(e).attr('tabindex'), 10) > 0);
  tabPos.forEach((e) => add('tabindex-positive', e)); track('tabindex-positive', tabPos.length > 0);
  const ids = {}; $('[id]').each((_, e) => { const i = $(e).attr('id'); ids[i] = (ids[i] || 0) + 1; });
  const dups = Object.keys(ids).filter((i) => ids[i] > 1);
  if (dups.length) add('duplicate-id', null, { detail: 'Repeated: ' + dups.slice(0, 5).join(', ') }); track('duplicate-id', dups.length > 0);
  let tblBad = false;
  $('table').each((_, t) => { if ($(t).find('tr').length > 1 && !$(t).find('th').length && !['presentation', 'none'].includes(($(t).attr('role') || '').toLowerCase())) { add('table-headers', t); tblBad = true; } });
  track('table-headers', tblBad);
  let frameBad = false; $('iframe, frame').each((_, f) => { if (!text($(f).attr('title')) && !text($(f).attr('aria-label'))) { add('iframe-title', f); frameBad = true; } }); track('iframe-title', frameBad);
  let capBad = false; $('video').each((_, v) => { if (!$(v).find('track[kind=captions], track[kind=subtitles]').length) { add('media-captions', v); capBad = true; } }); track('media-captions', capBad);
  const refresh = $('meta[http-equiv]').toArray().find((m) => /refresh/i.test($(m).attr('http-equiv')) && /^\s*[1-9]\d*|url=/i.test($(m).attr('content') || ''));
  if (refresh) add('meta-refresh', refresh); track('meta-refresh', !!refresh);
  let apBad = false; $('video[autoplay], audio[autoplay]').each((_, m) => { if (!$(m).is('[muted]') || $(m).is('audio')) { add('autoplay', m); apBad = true; } }); track('autoplay', apBad);

  // keyboard: elements with a click handler that a keyboard cannot reach
  let clickBad = false;
  $('[onclick]').each((_, el) => {
    const tag = el.tagName.toLowerCase(); const ti = $(el).attr('tabindex');
    if (['a', 'button', 'input', 'select', 'textarea', 'summary', 'option', 'area'].includes(tag)) return;
    if (ti !== undefined && parseInt(ti, 10) >= 0) return;
    if (['button', 'link'].includes(($(el).attr('role') || '').toLowerCase()) && ti !== undefined) return;
    add('click-not-keyboard', el); clickBad = true;
  });
  track('click-not-keyboard', clickBad);

  // contrast: inline styles and simple <style> rules only
  const rules = simpleRules($); let contrastBad = false; let contrastTested = 0;
  $('body *').each((_, el) => {
    if (!text($(el).contents().filter((_, n) => n.type === 'text').text())) return; // only elements that hold their own text
    const cls = ($(el).attr('class') || '').split(/\s+/).filter(Boolean); const id = $(el).attr('id'); const tag = el.tagName.toLowerCase();
    const matching = rules.filter(({ sel }) => sel === tag || (id && sel === '#' + id) || cls.some((c) => sel === '.' + c || sel === tag + '.' + c)).map((r) => r.decl);
    const decl = Object.assign({}, ...matching, declarations($(el).attr('style')));
    const fg = parseColor(decl.color); if (!fg) return;
    let bg = parseColor(decl['background-color'] || (decl.background && !/gradient|url/i.test(decl.background) ? decl.background.split(/\s+/)[0] : null));
    if (!bg) { // look at ancestors that declare a background
      let p = $(el).parent();
      while (p.length && !bg) {
        const pc = (p.attr('class') || '').split(/\s+/); const pt = p[0].tagName ? p[0].tagName.toLowerCase() : '';
        const pm = rules.filter(({ sel }) => sel === pt || (p.attr('id') && sel === '#' + p.attr('id')) || pc.some((c) => sel === '.' + c || sel === pt + '.' + c)).map((r) => r.decl);
        const pd = Object.assign({}, ...pm, declarations(p.attr('style')));
        bg = parseColor(pd['background-color'] || (pd.background && !/gradient|url/i.test(pd.background) ? pd.background.split(/\s+/)[0] : null));
        p = p.parent();
      }
    }
    if (!bg) bg = [255, 255, 255]; // browsers' default page background
    const size = parseFloat(decl['font-size']) || 16; const bold = /bold|[6-9]00/.test(decl['font-weight'] || '');
    const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5; const r = ratio(fg, bg); contrastTested++;
    if (r < need) { add('contrast', el, { detail: `Contrast ${r.toFixed(2)}:1, needs ${need}:1` }); contrastBad = true; }
  });
  track('contrast', contrastBad);

  // score: start at 100, subtract weighted issues with diminishing returns per rule
  const perRule = {}; issues.forEach((i) => { perRule[i.rule] = (perRule[i.rule] || 0) + 1; });
  let penalty = 0;
  for (const [rule, n] of Object.entries(perRule)) penalty += WEIGHT[RULES[rule].severity] * (1 + Math.log2(n));
  const score = Math.max(0, Math.round(100 - penalty * 2));
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 }; issues.forEach((i) => counts[i.severity]++);
  const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  const grade = score >= 90 ? 'Good' : score >= 70 ? 'Fair' : score >= 40 ? 'Needs work' : 'Poor';
  return {
    score, grade, counts, issueCount: issues.length,
    issues: issues.slice(0, 200), truncated: issues.length > 200,
    passedChecks: [...passed].map((r) => RULES[r].title.replace(/ (is|has|are|may).*$/, '')).length ? [...passed].map((r) => r) : [],
    checksRun: checked.size, contrastTested,
    stats: { elements: $('*').length, scripts: $('script').length, stylesheets: $('link[rel~=stylesheet]').length, textLength: text($('body').text()).length },
    note: 'This is an automated check of the page source. It finds common mechanical problems but cannot confirm WCAG conformance. Contrast is only judged for simple inline and <style> colours; keyboard use, focus, meaning of content and screen reader experience need testing by people.'
  };
}

module.exports = { analyze, RULES, parseColor, ratio };
