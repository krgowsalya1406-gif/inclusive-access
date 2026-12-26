// Fetches a public web page for the accessibility checker without letting a visitor reach
// private networks, cloud metadata services or this server itself (SSRF protection).
const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');

const MAX_BYTES = 1.5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

class FetchError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function ipv4Blocked(ip) {
  const [a, b, c] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||        // carrier-grade NAT
    (a === 169 && b === 254) ||                   // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 198 && (b === 18 || b === 19));
}

function isBlockedAddress(ip) {
  if (net.isIPv4(ip)) return ipv4Blocked(ip);
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return ipv4Blocked(mapped[1]);
    if (v === '::' || v === '::1') return true;
    if (/^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff')) return true; // unique-local, link-local, multicast
    return false;
  }
  return true; // not an IP at all: refuse
}

// Runs at connection time, so the address that was checked is the address that is used (no DNS rebinding)
function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    const ok = addresses.find((a) => !isBlockedAddress(a.address));
    if (!ok || addresses.some((a) => isBlockedAddress(a.address))) return callback(new FetchError('That address is not a public website.'));
    if (options && options.all) return callback(null, [ok]);
    callback(null, ok.address, ok.family);
  });
}

function parseTarget(raw, opts = {}) {
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw); } catch { throw new FetchError('That does not look like a web address.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new FetchError('Only http and https addresses can be checked.');
  if (u.username || u.password) throw new FetchError('Please remove the user name and password from the address.');
  if (!opts.allowPrivate && u.port && !['80', '443'].includes(u.port)) throw new FetchError('Only the standard web ports (80 and 443) can be checked.');
  if (!opts.allowPrivate && net.isIP(u.hostname.replace(/^\[|\]$/g, '')) && isBlockedAddress(u.hostname.replace(/^\[|\]$/g, ''))) throw new FetchError('That address is not a public website.');
  if (u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || u.hostname.endsWith('.internal') || u.hostname.endsWith('.local')) throw new FetchError('That address is not a public website.');
  return u;
}

function statusMessage(status) {
  if (status === 401 || status === 403) return `The website refused the request (${status}). The page may need a sign-in, or the site may block automated checks. Try saving the page as an HTML file and uploading it instead.`;
  if (status === 404 || status === 410) return `That page was not found (${status}). Check the address for typing mistakes.`;
  if (status === 429) return 'The website says it received too many requests (429). Wait a few minutes and try again.';
  if (status >= 500) return `The website had a problem on its side (${status}). Try again later.`;
  return `The website answered with an error (${status}).`;
}
function networkMessage(e) {
  const c = e && e.code;
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN') return 'We could not find that website. Check the spelling of the address.';
  if (c === 'ECONNREFUSED') return 'The website refused the connection. It may be down.';
  if (c === 'ECONNRESET' || c === 'EPIPE') return 'The connection to the website was cut off. Try again.';
  if (c === 'ETIMEDOUT' || c === 'EHOSTUNREACH' || c === 'ENETUNREACH') return 'The website could not be reached from our server.';
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|HOSTNAME_MISMATCH/i.test(String(c) + ' ' + String(e && e.message))) return "The website's security certificate is not valid, so it cannot be checked safely.";
  return 'Could not reach that website.';
}

function once(u, opts) {
  return new Promise((resolve, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method: 'GET',
      lookup: opts.allowPrivate ? undefined : guardedLookup,
      headers: { 'User-Agent': 'InclusiveAccessChecker/1.0 (accessibility report)', Accept: opts.kind === 'css' ? 'text/css,*/*;q=0.1' : 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity' },
      timeout: TIMEOUT_MS
    }, (res) => {
      const status = res.statusCode;
      if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) { res.resume(); return resolve({ redirect: new URL(res.headers.location, u).toString() }); }
      if (status >= 400) { res.resume(); return reject(new FetchError(statusMessage(status), 422)); }
      const type = String(res.headers['content-type'] || '');
      if (opts.kind === 'css' ? !/css|text\/plain|octet-stream/i.test(type) : !/html|xml/i.test(type)) { res.resume(); return reject(new FetchError(opts.kind === 'css' ? 'That stylesheet is not CSS.' : `That address is not a web page (it returned ${type.split(';')[0] || 'an unknown file type'}). Barrier Radar checks HTML pages.`, 422)); }
      const chunks = []; let size = 0; const limit = opts.maxBytes || MAX_BYTES;
      res.on('data', (c) => {
        size += c.length;
        if (size > limit) { req.destroy(new FetchError(opts.kind === 'css' ? 'That stylesheet is too large.' : 'That page is too large to check (limit 1.5 MB).', 422)); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new FetchError('The website took too long to answer.', 504)));
    req.on('error', (e) => reject(e instanceof FetchError ? e : new FetchError(e.status ? e.message : networkMessage(e), 502)));
    req.end();
  });
}

async function fetchPage(raw, opts = {}) {
  let u = parseTarget(String(raw || '').trim(), opts);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const r = await once(u, opts);
    if (r.html !== undefined) return { html: r.html, finalUrl: u.toString() };
    u = parseTarget(r.redirect, opts); // every redirect target is checked again
  }
  throw new FetchError('The website redirected too many times.', 422);
}

// Fetches one stylesheet (same address checks, size and time limits as a page)
async function fetchCss(raw, opts = {}) {
  let u = parseTarget(String(raw || '').trim(), opts);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const r = await once(u, { ...opts, kind: 'css', maxBytes: 500 * 1024 });
    if (r.html !== undefined) return { css: r.html, finalUrl: u.toString() };
    u = parseTarget(r.redirect, opts);
  }
  throw new FetchError('Too many redirects.', 422);
}

module.exports = { fetchPage, fetchCss, parseTarget, isBlockedAddress, FetchError };
