// Describes an uploaded image for people who cannot see it, using Google Gemini (vision).
// The key stays on the server (GEMINI_API_KEY); the browser never sees it.
const express = require('express');
const GEMINI_BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests
const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const TYPES = { 'image/jpeg': 'ffd8ff', 'image/png': '89504e47', 'image/webp': null, 'image/gif': '47494638' };
const MAX_BYTES = 5 * 1024 * 1024;
const LANGS = { en: 'English', ta: 'Tamil', hi: 'Hindi' };

function looksLike(type, buf) {
  if (type === 'image/webp') return buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
  return buf.slice(0, TYPES[type].length / 2).toString('hex') === TYPES[type];
}

// POST /api/vision { image: "<base64>", mime: "image/png", lang: "en"|"ta"|"hi", detail: "short"|"full" }
router.post('/', wrap(async (req, res) => {
  const { image, mime, lang = 'en', detail = 'full' } = req.body || {};
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'Image description is not switched on for this site yet (no GEMINI_API_KEY is set on the server).' });
  if (typeof image !== 'string' || !image) return res.status(400).json({ error: 'Please choose an image.' });
  if (!(mime in TYPES)) return res.status(400).json({ error: 'Please use a JPG, PNG, WebP or GIF image.' });
  if (!/^[A-Za-z0-9+/=\s]+$/.test(image)) return res.status(400).json({ error: 'The image data is not valid.' });
  const buf = Buffer.from(image, 'base64');
  if (!buf.length) return res.status(400).json({ error: 'The image is empty.' });
  if (buf.length > MAX_BYTES) return res.status(413).json({ error: 'That image is too large. Please use one under 5 MB.' });
  if (!looksLike(mime, buf)) return res.status(400).json({ error: 'The file does not match its image type.' });
  const language = LANGS[lang] || 'English';
  const prompt = (detail === 'short'
    ? 'Write one short alt-text sentence (under 125 characters) for this image.'
    : 'Describe this image for a blind or low-vision person. Start with one sentence summary. Then give the important details: people, objects, setting, colours, and any visible text (quote it exactly). Say what the image seems to be for if it is clear. Do not guess names of people. Say plainly if something is unclear.')
    + ` Use simple, plain words. Write the answer in ${language}.`;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  let r;
  try {
    r = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: buf.toString('base64') } }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 700 } }),
      signal: AbortSignal.timeout(25000)
    });
  } catch (e) {
    return res.status(504).json({ error: 'The image service took too long or could not be reached. Please try again.' });
  }
  if (!r.ok) {
    console.error('Vision API error', r.status);
    const msg = r.status === 429 ? 'The image service is busy right now. Please try again in a minute.'
      : (r.status === 400 || r.status === 403) ? 'The image service refused the request. Check that the server key is valid.'
      : 'The image service had a problem. Please try again.';
    return res.status(502).json({ error: msg });
  }
  const data = await r.json();
  const cand = data.candidates && data.candidates[0];
  const out = cand && cand.content && cand.content.parts && cand.content.parts.map((p) => p.text || '').join('').trim();
  if (!out) return res.status(502).json({ error: cand && cand.finishReason === 'SAFETY' ? 'The service could not describe this image.' : 'No description came back. Please try another image.' });
  res.json({ description: out, lang: LANGS[lang] ? lang : 'en' });
}));

module.exports = router;
