// Upload checks shared by the learning and employment routes: size limit and real file signatures (not the name or the type the browser claims).
const MAX_BYTES = 1.5 * 1024 * 1024;

function detect(buf) {
  if (buf.length > 4 && buf.slice(0, 4).toString() === '%PDF') return 'application/pdf';
  if (buf.length > 4 && buf[0] === 0x89 && buf.slice(1, 4).toString() === 'PNG') return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 3 && buf[3] === 4) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'; // .docx is a zip
  if (buf.length && !buf.includes(0)) { try { new TextDecoder('utf-8', { fatal: true }).decode(buf); return 'text/plain; charset=utf-8'; } catch { return null; } }
  return null;
}

// Returns { buf, mime } or { error }
function readUpload(b64, allowed) {
  const raw = String(b64 || '').replace(/^data:[^,]*,/, '');
  if (!raw) return { error: 'Please choose a file.' };
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) return { error: 'The file is empty.' };
  if (buf.length > MAX_BYTES) return { error: 'The file is too large (limit 1.5 MB).' };
  const mime = detect(buf);
  if (!mime || !allowed.includes(mime)) return { error: 'This file type is not allowed.' };
  return { buf, mime };
}

// A file name that is safe to show and to send in a download header
const safeName = (n, fallback = 'file') => String(n || fallback).replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/^\.+/, '').slice(0, 80) || fallback;

const httpsUrl = (u) => { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; } };

module.exports = { readUpload, safeName, httpsUrl, MAX_BYTES };
