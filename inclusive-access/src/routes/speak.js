// Spoken Tamil and Hindi for devices that have no voice of their own. The text is sent to Google's Gemini speech
// service, which returns audio; nothing is stored. The browser asks for this only when the device has no matching voice.
const router = require('express').Router();
const GEMINI_BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests
const NAMES = { ta: 'Tamil', hi: 'Hindi' };
const MODELS = [process.env.GEMINI_TTS_MODEL, 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'].filter(Boolean);

function wav(pcm, rate = 24000) { // 16-bit mono PCM -> WAV file
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

router.post('/', async (req, res) => {
  const lang = String(req.body.lang || ''), text = String(req.body.text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!NAMES[lang]) return res.status(400).json({ error: 'Spoken voice is available for Tamil and Hindi only.' });
  if (!text) return res.status(400).json({ error: 'There is no text to speak.' });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'The voice service is not switched on for this site yet.' });
  let last = null;
  for (const model of MODELS) {
    try {
      const r = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Read this aloud in ${NAMES[lang]}, clearly and at a calm pace: ${text}` }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } }
        })
      });
      if (!r.ok) { last = new Error(`TTS ${r.status} ${model}`); if ([404, 429, 500, 503].includes(r.status)) continue; throw last; }
      const j = await r.json(); const part = ((j.candidates || [])[0]?.content?.parts || []).find((p) => p.inlineData && p.inlineData.data);
      if (!part) { last = new Error('TTS empty ' + model); continue; }
      res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
      return res.send(wav(Buffer.from(part.inlineData.data, 'base64')));
    } catch (e) { last = e; console.error('Speak try failed:', model, e.name === 'TimeoutError' ? 'timeout' : e.message); }
  }
  console.error('Speak error:', last && last.message);
  res.status(502).json({ error: 'The voice service could not speak this right now. Please try again.' });
});
module.exports = router;
