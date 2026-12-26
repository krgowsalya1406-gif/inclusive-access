const express = require('express');
const { fetchPage, FetchError } = require('../lib/safeFetch');
const { analyze, RULES } = require('../lib/a11yCheck');
const { inlineStyles } = require('../lib/cssInline');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { scoreOf } = require('../lib/auditScore');
const { buildPdf, clean } = require('../lib/auditPdf');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const router = express.Router();

// POST /api/checker { url }  or  { html }   (html is limited to 1 MB)
router.post('/', wrap(async (req, res) => {
  const { url, html, includeHtml } = req.body || {};
  let source, markup, finalUrl, css = null, renderMarkup = null;
  if (html !== undefined && html !== '') {
    if (typeof html !== 'string') return res.status(400).json({ error: 'The HTML must be text.' });
    if (html.length > 1_000_000) return res.status(413).json({ error: 'That HTML file is too large (limit 1 MB).' });
    if (!/<[a-z!][\s\S]*>/i.test(html)) return res.status(400).json({ error: 'That does not look like an HTML file.' });
    markup = html; source = 'file';
  } else if (url) {
    if (typeof url !== 'string' || url.length > 2000) return res.status(400).json({ error: 'That does not look like a web address.' });
    try { const r = await fetchPage(url); markup = r.html; finalUrl = r.finalUrl; source = 'url'; if (includeHtml === true) { const inl = await inlineStyles(markup, finalUrl); renderMarkup = inl.html; css = inl.info; } }
    catch (e) { return res.status(e instanceof FetchError ? e.status : 502).json({ error: e.message }); }
  } else return res.status(400).json({ error: 'Enter a web address or upload an HTML file.' });
  const result = analyze(markup);
  // The page source is returned only when asked for, so the browser can run the axe-core engine on it
  res.json({ source, url: finalUrl, bytes: markup.length, ...result, ...(css ? { css } : {}), ...(includeHtml === true && source === 'url' ? { html: renderMarkup || markup } : {}) });
}));

// ---- scan history (signed-in people only) and PDF export ----
const KEEP_SCANS = 30;
const MAX_RESULT = 700_000;
function prepare(body) {
  const r = body && body.report;
  if (!r || typeof r !== 'object' || !Array.isArray(r.issues)) return null;
  const issues = r.issues.slice(0, 300).filter((i) => i && typeof i === 'object').map((i) => ({ ...i, count: Math.max(1, parseInt(i.count, 10) || 1) }));
  const sc = scoreOf(issues, Array.isArray(r.passed) ? r.passed.length : 0); // always worked out here, never trusted from the browser
  return { ...r, issues, ...sc, target: clean(r.target, 300) };
}
router.post('/scans', requireAuth, wrap(async (req, res) => {
  const rep = prepare(req.body);
  if (!rep) return res.status(400).json({ error: 'There is no scan result to save.' });
  if (rep.score === null) return res.status(422).json({ error: 'Nothing could be tested on this page, so there is no result to save.' });
  const json = JSON.stringify(rep);
  if (json.length > MAX_RESULT) return res.status(413).json({ error: 'That scan result is too large to save.' });
  const row = await db.query('INSERT INTO checker_scans (user_id, target, source, score, grade, counts, result, formula) VALUES ($1,$2,$3,$4,$5,$6,$7,2) RETURNING id, created_at',
    [req.userId, rep.target, rep.source === 'file' ? 'file' : 'url', rep.score, rep.grade, JSON.stringify(rep.counts), json]);
  await db.query('DELETE FROM checker_scans WHERE user_id = $1 AND id NOT IN (SELECT id FROM checker_scans WHERE user_id = $1 ORDER BY id DESC LIMIT ' + KEEP_SCANS + ')', [req.userId]);
  res.status(201).json({ id: row[0].id, created_at: row[0].created_at, score: rep.score, grade: rep.grade, counts: rep.counts });
}));
router.get('/scans', requireAuth, wrap(async (req, res) => {
  const rows = await db.query('SELECT id, target, source, score, grade, counts, created_at FROM checker_scans WHERE user_id = $1 ORDER BY id DESC LIMIT ' + KEEP_SCANS, [req.userId]);
  res.json({ scans: rows.map((r) => ({ ...r, counts: JSON.parse(r.counts || '{}') })), keep: KEEP_SCANS });
}));
router.get('/scans/:id', requireAuth, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const rows = Number.isInteger(id) ? await db.query('SELECT id, created_at, result FROM checker_scans WHERE id = $1 AND user_id = $2', [id, req.userId]) : [];
  if (!rows.length) return res.status(404).json({ error: 'That scan was not found.' });
  res.json({ id: rows[0].id, created_at: rows[0].created_at, report: JSON.parse(rows[0].result) });
}));
router.delete('/scans/:id', requireAuth, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isInteger(id)) await db.query('DELETE FROM checker_scans WHERE id = $1 AND user_id = $2', [id, req.userId]);
  res.json({ deleted: true });
}));
router.delete('/scans', requireAuth, wrap(async (req, res) => { await db.query('DELETE FROM checker_scans WHERE user_id = $1', [req.userId]); res.json({ cleared: true }); }));

// POST /api/checker/pdf { report } -> the report as a PDF file
router.post('/pdf', wrap(async (req, res) => {
  const rep = prepare(req.body);
  if (!rep) return res.status(400).json({ error: 'There is no scan result to export.' });
  const doc = buildPdf(rep);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="barrier-radar-report.pdf"');
  doc.pipe(res);
}));

router.get('/rules', (req, res) => res.json({ rules: Object.entries(RULES).map(([id, r]) => ({ id, ...r })) }));
module.exports = router;
