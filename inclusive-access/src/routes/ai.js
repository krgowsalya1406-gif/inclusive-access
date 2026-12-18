const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');

const LANGS = { en: 'English', hi: 'Hindi', ta: 'Tamil' };

const SYSTEM = `You are the Inclusive Access assistant, helping differently abled people and underserved communities in India find education, employment, government services and essential information.
Rules: use short, plain language (reading level of a 12-year-old). Use short paragraphs or simple lists. Be warm and respectful. Never guess eligibility, amounts or deadlines - say they may vary and point to the official office or website. Prefer the DIRECTORY ENTRIES provided below when relevant and name them. For medical, legal or emergency questions, give general information only and suggest a qualified professional or helpline.`;

async function relevantResources(text) {
  const words = [...new Set(text.toLowerCase().match(/[a-z]{4,}/g) || [])].slice(0, 6);
  if (!words.length) return [];
  const params = words.flatMap((w) => [`%${w}%`, `%${w}%`, `%${w}%`]);
  const clause = words.map((_, i) => `(title ILIKE $${i * 3 + 1} OR description ILIKE $${i * 3 + 2} OR tags ILIKE $${i * 3 + 3})`).join(' OR ');
  return db.query(`SELECT title, description, provider, url, category FROM resources WHERE ${clause} LIMIT 5`, params);
}

const fallbackReply = (matches) =>
  matches.length
    ? 'The AI assistant is not switched on yet, but these directory entries may help:\n' +
      matches.map((r) => `- ${r.title} (${r.provider}): ${r.description}`).join('\n')
    : 'I could not find a match in the directory. Try different words, such as "scholarship", "job", "UDID" or "screen reader".';

router.post('/chat', wrap(async (req, res) => {
  const message = String(req.body.message || '').trim().slice(0, 1000);
  if (!message) return res.status(400).json({ error: 'Please type a question.' });

  const history = Array.isArray(req.body.history) ? req.body.history.slice(-6) : [];
  const matches = await relevantResources(message);
  const lang = LANGS[req.body.lang] || 'English';
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.json({ reply: fallbackReply(matches), sources: matches, ai: false });

  const context = matches.length
    ? 'DIRECTORY ENTRIES:\n' + matches.map((r) => `- ${r.title} | ${r.provider} | ${r.url} | ${r.description}`).join('\n')
    : 'DIRECTORY ENTRIES: none matched.';

  const contents = [
    ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: String(m.text || '').slice(0, 1000) }] })),
    { role: 'user', parts: [{ text: message }] }
  ];

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${SYSTEM}\nAlways reply in ${lang}.\n\n${context}` }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 500 }
      })
    });
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    const data = await r.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || fallbackReply(matches);
    res.json({ reply, sources: matches, ai: true });
  } catch (e) {
    console.error('AI error:', e.message);
    res.json({ reply: fallbackReply(matches), sources: matches, ai: false });
  }
}));

module.exports = router;