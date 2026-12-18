const GEMINI_BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');

const LANGS = { en: 'English', hi: 'Hindi', ta: 'Tamil' };

// What the site can do. The assistant uses this to explain features and to point people to the right page.
const FEATURES = [
  { id: 'hub', re: /\b(find|directory|scheme|job|course|scholarship|search|resource|udid|certificate)/i, text: 'Find help: search the directory of courses, jobs, government schemes and rights information, filter by support need and state, then save, share, print or listen to any entry.' },
  { id: 'settings', re: /\b(text size|font|bigger|larger|contrast|dark|light mode|theme|colou?r.?blind|dyslexi|spacing|accessib\w* settings|settings|customi[sz])/i, text: 'Settings: change text size, line spacing, light/dark/high-contrast themes, colour-blind-friendly palettes, an easy-read font, reduce motion, reading voice and speed, and language. Everything is remembered, and follows you to other devices when you log in.' },
  { id: 'speech', re: /\b(speech|voice|speak|listen|read aloud|read out|dictat|microphone|text.to.speech|speech.to.text|tts)/i, text: 'Speech tools: paste or type any text and have it read aloud (play, pause, resume, stop, speed, voice), or dictate text by speaking. You can also search by voice.' },
  { id: 'image', re: /\b(image|photo|picture|describe|alt text|vision)/i, text: 'Image description: upload a photo and get a plain-language description (and short alt text) that you can listen to or copy. It needs the AI service to be switched on.' },
  { id: 'checker', re: /\b(checker|check (a )?(website|page|site)|audit|wcag|alt text|heading|contrast ratio|accessib\w* (score|report))/i, text: 'Website accessibility checker: enter a web address or upload an HTML file to get a score and a list of fixes (missing alt text, form labels, heading order, page language, some colour contrast). It is an automated first check, not a full WCAG audit.' },
  { id: 'dashboard', re: /\b(dashboard|my account|saved|profile|log ?in|sign ?in|register|password)/i, text: 'Dashboard and profile: log in to see saved resources, your settings and quick links, update your name and password.' },
  { id: 'assistant', re: /\b(assistant|chat|simplif|plain (words|language)|explain)/i, text: 'Assistant: ask questions in plain words, or paste hard text to have it rewritten in simple language.' }
];
const pagesFor = (text) => FEATURES.filter((f) => f.re.test(text)).map((f) => f.id).slice(0, 3);
const SITE_HELP = FEATURES.map((f) => '- ' + f.text).join('\n');
const SITE_Q = /\b(what can (this|you)|how (do|can) i (use|change|turn|make|find|get to)|where (is|can)|take me|open the|go to|features?|this (site|website|app)|help me (use|navigate))/i;

const SYSTEM = `You are the Inclusive Access assistant, helping differently abled people and underserved communities in India find education, employment, government services and essential information.
Rules: use short, plain language (reading level of a 12-year-old). Use short paragraphs or simple lists. Be warm and respectful. Never guess eligibility, amounts or deadlines - say they may vary and point to the official office or website. Prefer the DIRECTORY ENTRIES provided below when relevant and name them. If asked about this website itself, use SITE FEATURES. For medical, legal or emergency questions, give general information only and suggest a qualified professional or helpline.`;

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

async function gemini(system, contents, maxOut, json = false) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const r = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: maxOut, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
    signal: AbortSignal.timeout(25000)
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}`);
  const data = await r.json();
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim() || '';
}

// Rewrites hard text in plain words. Without an AI key it can only put each sentence on its own line.
async function simplify(req, res) {
  const text = String(req.body.message || '').trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: 'Please paste some text to simplify.' });
  const lang = LANGS[req.body.lang] || 'English';
  if (!process.env.GEMINI_API_KEY) {
    const lines = text.replace(/\s+/g, ' ').split(/(?<=[.!?\u0964])\s+/).join('\n');
    return res.json({ reply: lines, ai: false, note: 'The AI service is not switched on, so this only puts each sentence on its own line.' });
  }
  try {
    const reply = await gemini(`Rewrite the user's text in very simple ${lang}: short sentences, everyday words, reading level of a 10-year-old. Keep every fact, number, date and name exactly. Explain any hard term in brackets. Do not add new information. If the text is a list of steps, keep it as a numbered list. Output only the rewritten text.`, [{ role: 'user', parts: [{ text }] }], 900);
    if (!reply) throw new Error('empty');
    res.json({ reply, ai: true });
  } catch (e) {
    console.error('Simplify error:', e.message);
    res.status(502).json({ error: 'The AI service could not simplify this text right now. Please try again.' });
  }
}

const { parseForm, splitSentences } = require('../lib/formParse');
const aiFail = (res, e, what) => { console.error(what + ' error:', e.message); res.status(502).json({ error: `The AI service could not ${what} right now. Please try again.` }); };
const textOf = (req, max) => String(req.body.message || '').trim().slice(0, max);
const jsonOf = (txt) => JSON.parse(String(txt).replace(/^```(?:json)?\s*|\s*```$/g, ''));

// Form Guardian: explains the questions of a form that was read by OCR (the text, not the picture, is sent here)
async function formHelp(req, res) {
  const text = textOf(req, 8000); const lang = LANGS[req.body.lang] || 'English';
  if (text.length < 10) return res.status(400).json({ error: 'I could not find enough text in the form. Try a clearer photo.' });
  if (!process.env.GEMINI_API_KEY) return res.json({ ...parseForm(text), ai: false });
  try {
    const out = await gemini(`You help people with disabilities fill in official forms. The text below was read from a form by OCR and may contain small errors. Reply ONLY with JSON: {"summary": one or two plain sentences saying what this form is for, "questions": [{"question": the field or question as written, "simple": what it asks in very simple ${lang}, "required": true only if the form says it is required or mandatory (stars, the word required), else false, "example": a short example answer or "" if you cannot give a safe one}], "steps": [short numbered-style instructions in order, in simple ${lang}], "warnings": [things to check carefully, such as signatures, documents to attach, deadlines mentioned in the text]}. Use only what the text says. Never invent deadlines, fees or rules. Write all explanations in ${lang}.`, [{ role: 'user', parts: [{ text }] }], 2400, true);
    const j = jsonOf(out);
    res.json({ summary: String(j.summary || ''), questions: (Array.isArray(j.questions) ? j.questions : []).slice(0, 60).map((q) => ({ question: String(q.question || '').slice(0, 200), simple: String(q.simple || '').slice(0, 400), required: q.required === true, example: String(q.example || '').slice(0, 120) })).filter((q) => q.question),
      steps: (Array.isArray(j.steps) ? j.steps : []).slice(0, 40).map((x) => String(x).slice(0, 300)), warnings: (Array.isArray(j.warnings) ? j.warnings : []).slice(0, 10).map((x) => String(x).slice(0, 300)), ai: true });
  } catch (e) { aiFail(res, e, 'explain this form'); }
}

// Smart Mode: long instructions in small steps
async function stepsHelp(req, res) {
  const text = textOf(req, 4000); const lang = LANGS[req.body.lang] || 'English';
  if (!text) return res.status(400).json({ error: 'Please paste some text first.' });
  if (!process.env.GEMINI_API_KEY) return res.json({ steps: splitSentences(text).slice(0, 40), ai: false, note: 'The AI service is not switched on, so each sentence became one step.' });
  try {
    const j = jsonOf(await gemini(`Break the user's text into small steps for a person who finds long text hard. Reply ONLY with JSON {"steps": [strings]}. Each step: one short sentence in very simple ${lang}, one action only. Keep every fact, number, date and name. Do not add anything new. At most 25 steps.`, [{ role: 'user', parts: [{ text }] }], 1500, true));
    res.json({ steps: (Array.isArray(j.steps) ? j.steps : []).slice(0, 25).map((x) => String(x).slice(0, 300)).filter(Boolean), ai: true });
  } catch (e) { aiFail(res, e, 'make steps'); }
}

// World Reader: translate recognised text between Tamil and English
async function translateText(req, res) {
  const text = textOf(req, 4000); const to = req.body.to === 'ta' ? 'Tamil' : 'English';
  if (!text) return res.status(400).json({ error: 'There is no text to translate.' });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'Translation needs the AI service, which is not switched on for this site yet.' });
  try {
    const out = await gemini(`Translate the user's text into ${to}. The text was read by OCR and may contain small errors; fix only obvious ones. If it is already in ${to}, return it unchanged. Output only the translation.`, [{ role: 'user', parts: [{ text }] }], 1500);
    if (!out) throw new Error('empty');
    res.json({ translation: out, to: req.body.to === 'ta' ? 'ta' : 'en' });
  } catch (e) { aiFail(res, e, 'translate'); }
}

router.post('/chat', wrap(async (req, res) => {
  if (req.body.mode === 'simplify') return simplify(req, res);
  if (req.body.mode === 'form') return formHelp(req, res);
  if (req.body.mode === 'steps') return stepsHelp(req, res);
  if (req.body.mode === 'translate') return translateText(req, res);
  const message = String(req.body.message || '').trim().slice(0, 1000);
  if (!message) return res.status(400).json({ error: 'Please type a question.' });
  const matched = pagesFor(message);
  const siteQuestion = SITE_Q.test(message);
  // A general "what can this site do?" gets every tool; a normal question only gets page links when it clearly asks for one
  const links = siteQuestion ? (matched.length ? matched : ['settings', 'speech', 'image', 'checker', 'dashboard']) : matched.filter((id) => id !== 'hub');

  const history = Array.isArray(req.body.history) ? req.body.history.slice(-6) : [];
  const matches = await relevantResources(message);
  const lang = LANGS[req.body.lang] || 'English';
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    if (siteQuestion) return res.json({ reply: links.map((id) => FEATURES.find((f) => f.id === id).text).join('\n\n'), sources: [], links, ai: false });
    return res.json({ reply: fallbackReply(matches), sources: matches, links, ai: false });
  }

  const context = matches.length
    ? 'DIRECTORY ENTRIES:\n' + matches.map((r) => `- ${r.title} | ${r.provider} | ${r.url} | ${r.description}`).join('\n')
    : 'DIRECTORY ENTRIES: none matched.';
  const site = `\nSITE FEATURES (pages of this website):\n${SITE_HELP}`;

  const contents = [
    ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: String(m.text || '').slice(0, 1000) }] })),
    { role: 'user', parts: [{ text: message }] }
  ];

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const r = await fetch(`${GEMINI_BASE}/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${SYSTEM}\nAlways reply in ${lang}.\n\n${context}${site}` }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 500 }
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    const data = await r.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || fallbackReply(matches);
    res.json({ reply, sources: matches, links, ai: true });
  } catch (e) {
    console.error('AI error:', e.message);
    res.json({ reply: fallbackReply(matches), sources: matches, links, ai: false });
  }
}));

module.exports = router;