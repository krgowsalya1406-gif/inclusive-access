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

function parseTarget(raw) {
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw); } catch { throw new FetchError('That does not look like a web address.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new FetchError('Only http and https addresses can be checked.');
  if (u.username || u.password) throw new FetchError('Please remove the user name and password from the address.');
  if (u.port && !['80', '443'].includes(u.port)) throw new FetchError('Only the standard web ports (80 and 443) can be checked.');
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, '')) && isBlockedAddress(u.hostname.replace(/^\[|\]$/g, ''))) throw new FetchError('That address is not a public website.');
  if (u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || u.hostname.endsWith('.internal') || u.hostname.endsWith('.local')) throw new FetchError('That address is not a public website.');
  return u;
}

function once(u, opts) {
  return new Promise((resolve, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method: 'GET',
      lookup: opts.allowPrivate ? undefined : guardedLookup,
      headers: { 'User-Agent': 'InclusiveAccessChecker/1.0 (accessibility report)', Accept: 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity' },
      timeout: TIMEOUT_MS
    }, (res) => {
      const status = res.statusCode;
      if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) { res.resume(); return resolve({ redirect: new URL(res.headers.location, u).toString() }); }
      if (status >= 400) { res.resume(); return reject(new FetchError(`The website answered with an error (${status}).`, 422)); }
      const type = String(res.headers['content-type'] || '');
      if (!/html|xml/i.test(type)) { res.resume(); return reject(new FetchError('That address is not a web page (HTML).', 422)); }
      const chunks = []; let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(new FetchError('That page is too large to check (limit 1.5 MB).', 422)); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new FetchError('The website took too long to answer.', 504)));
    req.on('error', (e) => reject(e instanceof FetchError ? e : new FetchError(e.status ? e.message : 'Could not reach that website.', 502)));
    req.end();
  });
}

async function fetchPage(raw, opts = {}) {
  let u = parseTarget(String(raw || '').trim());
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const r = await once(u, opts);
    if (r.html !== undefined) return { html: r.html, finalUrl: u.toString() };
    u = parseTarget(r.redirect); // every redirect target is checked again
  }
  throw new FetchError('The website redirected too many times.', 422);
}

module.exports = { fetchPage, parseTarget, isBlockedAddress, FetchError };
