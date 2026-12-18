const express = require('express');
const { fetchPage, FetchError } = require('../lib/safeFetch');
const { analyze, RULES } = require('../lib/a11yCheck');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const router = express.Router();

// POST /api/checker { url }  or  { html }   (html is limited to 1 MB)
router.post('/', wrap(async (req, res) => {
  const { url, html, includeHtml } = req.body || {};
  let source, markup, finalUrl;
  if (html !== undefined && html !== '') {
    if (typeof html !== 'string') return res.status(400).json({ error: 'The HTML must be text.' });
    if (html.length > 1_000_000) return res.status(413).json({ error: 'That HTML file is too large (limit 1 MB).' });
    if (!/<[a-z!][\s\S]*>/i.test(html)) return res.status(400).json({ error: 'That does not look like an HTML file.' });
    markup = html; source = 'file';
  } else if (url) {
    if (typeof url !== 'string' || url.length > 2000) return res.status(400).json({ error: 'That does not look like a web address.' });
    try { const r = await fetchPage(url); markup = r.html; finalUrl = r.finalUrl; source = 'url'; }
    catch (e) { return res.status(e instanceof FetchError ? e.status : 502).json({ error: e.message }); }
  } else return res.status(400).json({ error: 'Enter a web address or upload an HTML file.' });
  const result = analyze(markup);
  // The page source is returned only when asked for, so the browser can run the axe-core engine on it
  res.json({ source, url: finalUrl, bytes: markup.length, ...result, ...(includeHtml === true && source === 'url' ? { html: markup } : {}) });
}));

router.get('/rules', (req, res) => res.json({ rules: Object.entries(RULES).map(([id, r]) => ({ id, ...r })) }));
module.exports = router;
