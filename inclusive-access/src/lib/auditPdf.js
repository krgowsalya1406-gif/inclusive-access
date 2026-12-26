// Builds the PDF version of a Barrier Radar report from the real scan result (nothing is invented here).
const PDFDocument = require('pdfkit');
const { SEVERITIES } = require('./auditScore');

const COLORS = { critical: '#8b0a1f', serious: '#b4430a', moderate: '#8a5a00', minor: '#2a5db0' };
const clean = (s, n = 400) => String(s == null ? '' : s).replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '?').replace(/\r/g, '').slice(0, n);

function buildPdf(report) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'Barrier Radar accessibility report', Author: 'Inclusive Access' } });
  const W = doc.page.width - 96;
  const need = (h) => { if (doc.y + h > doc.page.height - 60) doc.addPage(); };
  const h2 = (t) => { need(40); doc.moveDown(0.8).font('Helvetica-Bold').fontSize(14).fillColor('#1b1535').text(t); doc.moveDown(0.2); };
  const p = (t, o = {}) => doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10).fillColor(o.color || '#222').text(clean(t, o.max || 600), o.opts || {});
  const code = (t) => {
    const s = clean(t, 500); need(30);
    doc.font('Courier').fontSize(8.5).fillColor('#222');
    const h = doc.heightOfString(s, { width: W - 16 }) + 10; need(h);
    const y = doc.y; doc.rect(48, y, W, h).fill('#f1eefc'); doc.fillColor('#222').text(s, 56, y + 5, { width: W - 16 }); doc.y = y + h + 4; doc.x = 48;
  };

  doc.rect(0, 0, doc.page.width, 92).fill('#5b3fd1');
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text('Barrier Radar', 48, 28);
  doc.font('Helvetica').fontSize(11).text('Accessibility audit report', 48, 58);
  doc.y = 110; doc.x = 48;
  p(`Target: ${report.target}`, { bold: true, size: 11 });
  p(`Scanned: ${report.scannedAt || ''}   |   Source: ${report.source === 'file' ? 'Uploaded HTML file' : 'Website URL'}`);
  p(`Engines: ${report.engine && report.engine.axe ? 'axe-core ' + report.engine.axe + ' + ' : ''}Inclusive Access static rules`);
  doc.moveDown(0.6);
  if (report.score === null || report.score === undefined) doc.font('Helvetica-Bold').fontSize(24).fillColor('#1b1535').text('Not scored');
  else doc.font('Helvetica-Bold').fontSize(34).fillColor('#1b1535').text(`${report.score}/100`, { continued: true }).fontSize(14).text(`   ${clean(report.grade)}`);
  const bd = report.breakdown;
  if (bd) p(`How the score is worked out: score = 100 x passed / (passed + failed weight). ${bd.passed} checks passed; failed weight ${bd.failedWeight} (critical 10, serious 6, moderate 3, minor 1 per failed check). Checks that were not run or need review add nothing.`, { size: 9, color: '#444', max: 500 });
  const cv = report.coverage;
  if (cv) { p('How it was tested:', { bold: true, size: 10 }); (cv.items || []).forEach((x) => p(`- ${x.label}: ${x.status}${x.note ? ' (' + x.note + ')' : ''}`, { size: 9, max: 300 })); }
  const c = report.counts || {};
  p(`Critical ${c.critical || 0}   Serious ${c.serious || 0}   Moderate ${c.moderate || 0}   Minor ${c.minor || 0}   |   Passed checks ${(report.passed || []).length}   |   Elements tested ${(report.stats && report.stats.elementsTested) || 0}`, { bold: true });
  (report.warnings || []).forEach((w) => p('Note: ' + w, { color: '#8a5a00' }));
  p('This is an automated audit. It cannot confirm WCAG conformance; the items under "Not tested" need a person to check them.', { color: '#444' });

  h2(`Issues (${(report.issues || []).length})`);
  if (!(report.issues || []).length) p('No issues were found by the automated checks that ran.');
  for (const sev of SEVERITIES) {
    for (const i of (report.issues || []).filter((x) => x.severity === sev)) {
      need(90);
      doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS[sev]).text(`[${sev.toUpperCase()}] ${clean(i.title, 160)}  (${i.count} element${i.count === 1 ? '' : 's'})`);
      const w = (i.wcag || []).map((x) => `WCAG ${x.sc} ${x.level || ''}`.trim()).join(', ');
      if (w) p(w + (i.source === 'axe' ? '   |   axe-core' : '   |   static rule'), { color: '#555', size: 9 });
      if (i.description) p(i.description, { max: 500 });
      if (i.impact) p('Why it matters: ' + i.impact, { max: 500 });
      if (i.fix) p('How to fix: ' + i.fix, { bold: false, max: 500 });
      (i.elements || []).slice(0, 2).forEach((e) => { p('Affected element:', { size: 9, bold: true }); code(e.html); });
      if (i.good) { p('Corrected example:', { size: 9, bold: true }); code(i.good); }
      doc.moveDown(0.5);
    }
  }
  h2(`Passed checks (${(report.passed || []).length})`);
  (report.passed || []).slice(0, 120).forEach((x) => p(`- ${x.title}${x.count ? ` (${x.count} element${x.count === 1 ? '' : 's'})` : ''}`, { size: 9 }));
  h2(`Needs manual review (${(report.review || []).length})`);
  (report.review || []).slice(0, 60).forEach((x) => p(`- ${x.title}${x.count ? ` (${x.count} element${x.count === 1 ? '' : 's'})` : ''}: ${x.description || ''}`, { size: 9, max: 400 }));
  h2('Not tested (needs a person)');
  (report.notTested || []).forEach((x) => p(`- ${x.title}: ${x.why || ''}`, { size: 9, max: 300 }));

  doc.end();
  return doc;
}
module.exports = { buildPdf, clean };
