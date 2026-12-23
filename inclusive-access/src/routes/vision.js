// Describes an uploaded image for people who cannot see it, using Google Gemini (vision).
// The key stays on the server (GEMINI_API_KEY); the browser never sees it.
const express = require('express');
const GEMINI_BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests
const router = express.Router();
// Current stable Gemini models with image input. gemini-2.0-flash (the old default) was shut down by Google on 1 June 2026,
// which is why descriptions stopped working. GEMINI_MODEL (if set) is tried first, then these.
const FALLBACK_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'];
const models = () => [...new Set([process.env.GEMINI_MODEL, ...FALLBACK_MODELS].filter(Boolean))];
const fail = (res, status, code, error) => res.status(status).json({ error, code });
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
  if (!process.env.GEMINI_API_KEY) return fail(res, 503, 'nokey', 'Image description is not switched on for this site yet (no GEMINI_API_KEY is set on the server).');
  if (typeof image !== 'string' || !image) return fail(res, 400, 'noimage', 'Please choose an image.');
  if (!(mime in TYPES)) return fail(res, 400, 'type', 'Please use a JPG, PNG, WebP or GIF image.');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(image)) return fail(res, 400, 'invalid', 'The image data is not valid.');
  const buf = Buffer.from(image, 'base64');
  if (!buf.length) return fail(res, 400, 'empty', 'The image is empty.');
  if (buf.length > MAX_BYTES) return fail(res, 413, 'large', 'That image is too large. Please use one under 5 MB.');
  if (!looksLike(mime, buf)) return fail(res, 400, 'mismatch', 'The file does not match its image type.');
  const language = LANGS[lang] || 'English';
  const again = req.body.again === true;
  const prompt = (detail === 'short'
    ? 'Write alt text for this image for a screen reader: one short, meaningful sentence under 125 characters. Say what matters most. Do not start with "image of" or "picture of". No extra detail.'
    : 'Describe this image for a blind or low-vision person, in simple, plain words. Start with one sentence that sums up the whole image. Then describe what is visible: the people (how many, what they are doing, clothes, expressions), the objects, the surroundings, the activities, colours and anything else that matters to understand it. Quote any visible text exactly. Say what the image seems to be for if that is clear. Do not guess the names of real people. Say plainly if something is unclear.')
    + (again ? ' Use different wording from a typical first answer.' : '')
    + ` Write the answer in ${language}.`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: buf.toString('base64') } }] }],
    // Newer Gemini models spend part of this budget on internal "thinking", so it is generous. Short alt text needs little.
    generationConfig: { temperature: again ? 0.7 : 0.2, maxOutputTokens: detail === 'short' ? 1024 : 3072 }
  });
  let r = null, lastStatus = 0, apiMsg = '';
  // The browser gives up after 60 seconds, so all attempts together stay under that.
  const deadline = Date.now() + 55000;
  for (const model of models()) {
    const left = deadline - Date.now();
    if (left < 3000) break;
    try {
      r = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body, signal: AbortSignal.timeout(Math.min(25000, left))
      });
    } catch (e) {
      console.error('Vision API no reply', model, e.name);
      r = null; lastStatus = 0; // slow or unreachable: try the next one
      continue;
    }
    if (r.ok) break;
    lastStatus = r.status;
    try { apiMsg = String(((await r.json()).error || {}).message || ''); } catch { apiMsg = ''; }
    // Only the status code and Google's reason text are logged, never the image or the prompt.
    console.error('Vision API error', r.status, model, apiMsg.slice(0, 160));
    if (![404, 500, 503].includes(r.status)) break; // missing or busy model: try the next one
    r = null;
  }
  if (!r || !r.ok) {
    if (!lastStatus) return fail(res, 504, 'timeout', 'The image service took too long or could not be reached. Check your connection and try again.');
    if (lastStatus === 404) return fail(res, 502, 'model', 'The image service model is no longer available. The site owner needs to update the GEMINI_MODEL setting.');
    if (lastStatus === 429) return fail(res, 429, 'quota', 'The image service is busy or its free limit is used up for now. Please try again in a minute or later.');
    if (lastStatus === 400 && /api key/i.test(apiMsg)) return fail(res, 502, 'key', 'The Gemini API key on the server is not valid. The site owner needs to check GEMINI_API_KEY.');
    if (lastStatus === 401 || lastStatus === 403) return fail(res, 502, 'key', 'The Gemini API key on the server was refused or is not allowed to use this service. The site owner needs to check GEMINI_API_KEY.');
    if (lastStatus === 400) return fail(res, 502, 'rejected', 'The image service could not accept this image. Try a different image.');
    return fail(res, 502, 'service', 'The image service had a problem. Please try again.');
  }
  let data;
  try { data = await r.json(); } catch { return fail(res, 502, 'empty', 'The image service sent a reply that could not be read. Please try again.'); }
  const cand = data.candidates && data.candidates[0];
  // "thought" parts are the model's private reasoning, not the answer.
  const out = cand && cand.content && cand.content.parts && cand.content.parts.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  if (!out) {
    const why = (cand && cand.finishReason) || (data.promptFeedback && data.promptFeedback.blockReason) || '';
    return fail(res, 502, /SAFETY|BLOCK|PROHIB|IMAGE_SAFETY/i.test(why) ? 'blocked' : 'empty', /SAFETY|BLOCK|PROHIB|IMAGE_SAFETY/i.test(why) ? 'The service could not describe this image.' : 'No description came back. Please try again or use another image.');
  }
  res.json({ description: out, lang: LANGS[lang] ? lang : 'en' });
}));

module.exports = router;
