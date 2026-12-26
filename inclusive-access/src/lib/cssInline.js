// Fetches the stylesheets a page links to (with the same address checks as the page itself) and puts them into the page,
// so colour contrast and visibility can be judged by the browser engine. Failures are reported, never hidden.
const cheerio = require('cheerio');
const { fetchCss, FetchError } = require('./safeFetch');

const MAX_LINKS = 10, MAX_IMPORTS = 5, MAX_TOTAL = 1.5 * 1024 * 1024;
const why = (e) => (e instanceof FetchError ? e.message : 'Could not be fetched.');

async function inlineStyles(html, baseUrl, opts = {}) {
  const info = { linked: 0, fetched: 0, imports: 0, bytes: 0, skipped: 0, failed: [] };
  const $ = cheerio.load(html);
  const links = $('link[rel~="stylesheet" i][href]').toArray().filter((el) => !/^\s*print\s*$/i.test($(el).attr('media') || ''));
  info.linked = links.length;
  if (!links.length) return { html, info };
  const take = links.slice(0, MAX_LINKS); info.skipped = links.length - take.length;
  const results = await Promise.allSettled(take.map((el) => {
    let abs; try { abs = new URL($(el).attr('href'), baseUrl).toString(); } catch { return Promise.reject(new FetchError('The stylesheet address is not valid.')); }
    return fetchCss(abs, opts);
  }));
  let importBudget = MAX_IMPORTS;
  for (let i = 0; i < take.length; i++) {
    const el = take[i], r = results[i], href = $(el).attr('href');
    if (r.status !== 'fulfilled') { info.failed.push({ url: trim(href), reason: why(r.reason) }); continue; }
    let css = r.value.css;
    const imports = [...css.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi)];
    css = css.replace(/@import[^;]*;/gi, '');
    for (const m of imports) {
      if (importBudget <= 0) { info.skipped++; continue; }
      importBudget--;
      try { const abs = new URL(m[1], r.value.finalUrl).toString(); const sub = await fetchCss(abs, opts); css = sub.css.replace(/@import[^;]*;/gi, '') + '\n' + css; info.imports++; }
      catch (e) { info.failed.push({ url: trim(m[1]), reason: why(e) }); }
    }
    if (info.bytes + css.length > MAX_TOTAL) { info.skipped++; continue; }
    info.bytes += css.length; info.fetched++;
    const media = $(el).attr('media');
    $(el).replaceWith(`<style data-from="${$('<i>').text(trim(href)).html().replace(/"/g, '&quot;')}"${media ? ` media="${$('<i>').text(media).html().replace(/"/g, '&quot;')}"` : ''}>${css.replace(/<\/style/gi, '<\\/style')}</style>`);
  }
  return { html: $.html(), info };
}
const trim = (s) => String(s || '').slice(0, 200);
module.exports = { inlineStyles };
