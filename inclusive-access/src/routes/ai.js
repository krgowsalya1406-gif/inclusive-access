const GEMINI_BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests
const router = require('express').Router();
const db = require('../db');
const wrap = require('../middleware/wrap');

const LANGS = { en: 'English', hi: 'Hindi', ta: 'Tamil', ml: 'Malayalam', te: 'Telugu' };

// What the site can do. The assistant uses this to explain features and to point people to the right page.
const FEATURES = [
  { id: 'settings', re: /\b(text size|font|bigger|larger|contrast|dark|light mode|theme|colou?r.?blind|dyslexi|spacing|accessib\w* settings|settings|customi[sz])/i, text: 'Settings: change text size, line spacing, light/dark/high-contrast themes, colour-blind-friendly palettes, an easy-read font, reduce motion, reading voice and speed, and language. Everything is remembered, and follows you to other devices when you log in.' },
  { id: 'speech', re: /\b(speech|voice|speak|listen|read aloud|read out|dictat|microphone|text.to.speech|speech.to.text|tts)/i, text: 'Speech tools: paste or type any text and have it read aloud (play, pause, resume, stop, speed, voice), or dictate text by speaking. You can also search by voice.' },
  { id: 'image', re: /\b(image|photo|picture|describe|alt text|vision)/i, text: 'Image description: upload a photo and get a plain-language description (and short alt text) that you can listen to or copy. It needs the AI service to be switched on.' },
  { id: 'checker', re: /\b(checker|check (a )?(website|page|site)|audit|wcag|alt text|heading|contrast ratio|accessib\w* (score|report))/i, text: 'Website accessibility checker: enter a web address or upload an HTML file to get a score and a list of fixes (missing alt text, form labels, heading order, page language, some colour contrast). It is an automated first check, not a full WCAG audit.' },
  { id: 'profile', re: /\b(my account|profile|log ?in|sign ?in|register|password)/i, text: 'Profile: log in to update your name and password.' },
  { id: 'assistant', re: /\b(assistant|chat|simplif|plain (words|language)|explain)/i, text: 'Assistant: ask questions in plain words, or paste hard text to have it rewritten in simple language.' }
];
const pagesFor = (text) => FEATURES.filter((f) => f.re.test(text)).map((f) => f.id).slice(0, 3);
const SITE_HELP = FEATURES.map((f) => '- ' + f.text).join('\n');
const SITE_Q = /\b(what can (this|you)|how (do|can) i (use|change|turn|make|find|get to)|where (is|can)|take me|open the|go to|features?|this (site|website|app)|help me (use|navigate))/i;

const SYSTEM = `You are the Inclusive Access assistant, helping differently abled people and underserved communities in India find education, employment, government services and essential information.
Rules: use short, plain language (reading level of a 12-year-old). Use short paragraphs or simple lists. Be warm and respectful. Never guess eligibility, amounts or deadlines - say they may vary and point to the official office or website. Prefer the DIRECTORY ENTRIES provided below when relevant and name them. Only state eligibility, amounts, deadlines or benefits if they appear in a directory entry, and even then say they must be confirmed with the official source. Never tell a person they qualify or will receive a benefit. If the entries do not cover the question, say so plainly instead of guessing. Do not invent websites, phone numbers or offices. If asked about this website itself, use SITE FEATURES. For medical, legal or emergency questions, give general information only and suggest a qualified professional or helpline.`;

const STOP = new Set(['what', 'which', 'where', 'when', 'whom', 'whose', 'how', 'does', 'have', 'with', 'that', 'this', 'there', 'their', 'about', 'available', 'find', 'help', 'person', 'persons', 'people', 'disabled', 'disability', 'disabilities', 'can', 'should', 'would', 'could', 'from', 'into', 'your', 'please', 'tell', 'need', 'want', 'know', 'show', 'give', 'get', 'for', 'and', 'the', 'are', 'you', 'inclusive', 'access', 'apply', 'use']);
const stem = (w) => (w.length > 5 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const keywords = (text) => [...new Set((text.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !STOP.has(w)).map(stem))].filter((w) => w.length >= 4 || /^(job|udid|pwd|nhfdc|nsap)$/.test(w)).slice(0, 6);
const likeClause = (cols, words, from = 0) => words.map((_, i) => '(' + cols.map((c, j) => `${c} ILIKE $${from + i * cols.length + j + 1}`).join(' OR ') + ')').join(' OR ');
const likeParams = (cols, words) => words.flatMap((w) => cols.map(() => `%${w}%`));

async function relevantResources(text) {
  const words = keywords(text);
  if (!words.length) return [];
  const cols = ['title', 'description', 'tags'];
  return db.query(`SELECT title, description, provider, url, category FROM resources WHERE ${likeClause(cols, words)} LIMIT 5`, likeParams(cols, words));
}

// Schemes, jobs and learning items from the site's own directories. These are what the assistant may quote for those topics.
const JOB_Q = /\b(jobs?|employ\w*|work|vacanc\w*|career|hiring|recruit\w*)\b/i;
const SCHEME_Q = /\b(schemes?|benefits?|pension|yojana|certificate|udid|allowance|subsid\w*|rights?|entitle\w*|government)\b/i;
const LEARN_Q = /\b(scholar\w*|courses?|learn\w*|study|college|school|training|skill\w*|education)\b/i;
async function directoryMatches(text) {
  const words = keywords(text); const out = [];
  const safe = async (fn) => { try { return await fn(); } catch (e) { console.error('Directory lookup:', e.message); return []; } };
  if (SCHEME_Q.test(text) || words.length) {
    const cols = ['title', 'summary', 'category'];
    let rows = words.length ? await safe(() => db.query(`SELECT title, summary, source_name, source_url, state FROM schemes WHERE ${likeClause(cols, words)} ORDER BY id LIMIT 4`, likeParams(cols, words))) : [];
    if (!rows.length && SCHEME_Q.test(text)) rows = await safe(() => db.query('SELECT title, summary, source_name, source_url, state FROM schemes ORDER BY id LIMIT 4'));
    rows.forEach((r) => out.push({ kind: 'Scheme', title: r.title, description: r.summary, provider: r.source_name, url: r.source_url, category: 'scheme' }));
  }
  if (JOB_Q.test(text)) {
    const cols = ['title', 'description', 'category', 'employer'];
    let rows = words.length ? await safe(() => db.query(`SELECT title, employer, description, apply_url, source_name FROM jobs WHERE active = TRUE AND (${likeClause(cols, words)}) ORDER BY id DESC LIMIT 4`, likeParams(cols, words))) : [];
    if (!rows.length) rows = await safe(() => db.query('SELECT title, employer, description, apply_url, source_name FROM jobs WHERE active = TRUE ORDER BY id DESC LIMIT 4'));
    rows.forEach((r) => out.push({ kind: 'Job', title: `${r.title} at ${r.employer}`, description: r.description, provider: r.source_name, url: r.apply_url, category: 'job' }));
    // No job listings have been added yet: point to the employment entries of the resource directory instead of inventing any
    if (!rows.length) (await safe(() => db.query("SELECT title, description, provider, url FROM resources WHERE category = 'employment' ORDER BY id LIMIT 4"))).forEach((r) => out.push({ kind: 'Employment resource', title: r.title, description: r.description, provider: r.provider, url: r.url, category: 'employment' }));
  }
  if (LEARN_Q.test(text) || words.length) {
    const cols = ['title', 'description', 'category'];
    let rows = words.length ? await safe(() => db.query(`SELECT title, description, source_name, url FROM learning_items WHERE ${likeClause(cols, words)} ORDER BY id LIMIT 3`, likeParams(cols, words))) : [];
    rows.forEach((r) => out.push({ kind: 'Learning', title: r.title, description: r.description, provider: r.source_name || 'Inclusive Access', url: r.url || '', category: 'learning' }));
  }
  return out.slice(0, 8);
}

const fallbackReply = (matches, down = false) =>
  matches.length
    ? (down ? 'The AI assistant could not answer right now, but these directory entries may help:\n' : 'The AI assistant is not switched on yet, but these directory entries may help:\n') +
      matches.map((r) => `- ${r.title} (${r.provider}): ${r.description}`).join('\n')
    : 'I could not find a match in the directory. Try different words, such as "scholarship", "job", "UDID" or "screen reader".';

// Gemini models are retired from time to time and the service is sometimes slow, so a few current models are tried in turn
// (GEMINI_MODEL first, if set). A missing, busy or slow model moves on to the next; other errors stop at once.
const FALLBACK_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const modelList = () => [...new Set([process.env.GEMINI_MODEL, ...FALLBACK_MODELS].filter(Boolean))];
async function gemini(system, contents, maxOut, json = false, temperature = 0.3) {
  const started = Date.now(); let lastErr = new Error('Gemini unavailable');
  for (const model of modelList()) {
    const left = 40000 - (Date.now() - started); if (left < 3000) break;
    try {
      const r = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature, maxOutputTokens: maxOut, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
        signal: AbortSignal.timeout(Math.min(18000, left))
      });
      if (!r.ok) { lastErr = new Error(`Gemini ${r.status} ${model}`); if ([404, 429, 500, 503].includes(r.status)) continue; throw lastErr; }
      const data = await r.json();
      // parts marked "thought" are the model's private reasoning, not the answer
      const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
      if (text) return text;
      lastErr = new Error(`Gemini empty ${model}`);
    } catch (e) {
      lastErr = e; if (e.name !== 'TimeoutError' && e.name !== 'AbortError' && !/^Gemini (404|429|500|503|empty)/.test(e.message)) throw e;
      console.error('Gemini try failed:', model, e.name === 'TimeoutError' ? 'timeout' : e.message);
    }
  }
  throw lastErr;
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
    const reply = await gemini(`Rewrite the user's text in very simple ${lang}: short sentences, everyday words, reading level of a 10-year-old. Keep every fact, number, date and name exactly. Explain any hard term in brackets. Do not add new information. If the text is a list of steps, keep it as a numbered list. Output only the rewritten text.`, [{ role: 'user', parts: [{ text }] }], 3000);
    if (!reply) throw new Error('empty');
    res.json({ reply, ai: true });
  } catch (e) {
    console.error('Simplify error:', e.message);
    res.status(502).json({ error: 'The AI service could not simplify this text right now. Please try again.' });
  }
}

const { parseForm, splitSentences, guessType, TYPES } = require('../lib/formParse');
const aiFail = (res, e, what) => { console.error(what + ' error:', e.message); res.status(502).json({ error: `The AI service could not ${what} right now. Please try again.` }); };
const textOf = (req, max) => String(req.body.message || '').trim().slice(0, max);
const jsonOf = (txt) => JSON.parse(String(txt).replace(/^```(?:json)?\s*|\s*```$/g, ''));

// Form Guardian: explains the questions of a form. The text was read on the user's device (digital PDF text or OCR) and is
// sent only after the user agreed. The original questions are copied as written; only the explanations use the chosen language.
async function formHelp(req, res) {
  const text = textOf(req, 8000); const lang = LANGS[req.body.lang] || 'English';
  if (text.length < 10) return res.status(400).json({ error: 'I could not find enough text in the form. Try a clearer photo.' });
  if (!process.env.GEMINI_API_KEY) return res.json({ ...parseForm(text), ai: false });
  const part = Number(req.body.part) > 1 ? ' This is a later part of the same form.' : '';
  try {
    const out = await gemini(`You help people, including people with disabilities and people who find forms hard, to fill in forms. The text below was read from a form (a PDF or a photo) and may contain small reading errors, page numbers or repeated headers.${part} Reply ONLY with JSON: {"title": the form's title as written or "", "summary": one or two plain sentences in ${lang} saying what this form is for, "questions": [{"question": the field or question copied EXACTLY as written in the form, in the form's own language, never translated, "section": the heading of the section it belongs to as written or "", "simple": what it asks, in very simple ${lang}, "detailed": in ${lang}, why a form usually asks this and what kind of answer is expected, in one to three short sentences, "info": in ${lang}, what the person needs to have ready or know to answer, or "", "required": true only if the form itself says it is required or mandatory (stars, the word required or mandatory), else false, "type": one of text, name, date, address, phone, email, number, income, id, choice, yesno, signature, other, "options": [the choices written on the form if it is a choice, else []], "example": a short, obviously fictional example of the format (such as 25/03/1990 for a date) or "" if you cannot give a safe one}], "steps": [short instructions in order, in simple ${lang}], "warnings": [things to check carefully, such as signatures, documents to attach, or deadlines that the text states, in ${lang}]}. List questions in the order they appear. Do not list headings, instructions or office-use-only boxes as questions. Use only what the text says. Never invent deadlines, fees, documents or rules, and never promise that the form will be accepted. If something is unclear, say it is unclear.`, [{ role: 'user', parts: [{ text }] }], 7000, true);
    const j = jsonOf(out);
    const str = (v, n) => String(v == null ? '' : v).slice(0, n);
    res.json({ title: str(j.title, 200), summary: str(j.summary, 600),
      questions: (Array.isArray(j.questions) ? j.questions : []).slice(0, 50).map((q) => ({ question: str(q.question, 240), section: str(q.section, 120), simple: str(q.simple, 500), detailed: str(q.detailed, 700), info: str(q.info, 300),
        required: q.required === true, type: TYPES.includes(q.type) ? q.type : guessType(q.question), options: (Array.isArray(q.options) ? q.options : []).slice(0, 20).map((o) => str(o, 80)).filter(Boolean), example: str(q.example, 120) })).filter((q) => q.question),
      steps: (Array.isArray(j.steps) ? j.steps : []).slice(0, 40).map((x) => str(x, 300)), warnings: (Array.isArray(j.warnings) ? j.warnings : []).slice(0, 10).map((x) => str(x, 300)), ai: true });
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
    const out = await gemini(`Translate the user's text into ${to}. The text was read by OCR and may contain small errors; fix only obvious ones. If it is already in ${to}, return it unchanged. Output only the translation.`, [{ role: 'user', parts: [{ text }] }], 3000);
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
  const links = siteQuestion ? (matched.length ? matched : ['settings', 'speech', 'image', 'checker']) : matched.filter((id) => id !== 'hub');

  const history = Array.isArray(req.body.history) ? req.body.history.slice(-6) : [];
  const seen = new Set(); // the same entry can match twice
  const matches = [...(await relevantResources(message)), ...(await directoryMatches(message))].filter((r) => !seen.has(r.title) && seen.add(r.title)).slice(0, 10);
  const lang = LANGS[req.body.lang] || 'English';
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    if (siteQuestion) return res.json({ reply: links.map((id) => FEATURES.find((f) => f.id === id).text).join('\n\n'), sources: [], links, ai: false });
    return res.json({ reply: fallbackReply(matches), sources: matches, links, ai: false });
  }

  const context = matches.length
    ? 'DIRECTORY ENTRIES:\n' + matches.map((r) => `- ${r.kind ? '[' + r.kind + '] ' : ''}${r.title} | ${r.provider} | ${r.url} | ${String(r.description || '').slice(0, 300)}`).join('\n')
    : 'DIRECTORY ENTRIES: none matched.';
  const site = `\nSITE FEATURES (pages of this website):\n${SITE_HELP}`;

  const contents = [
    ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: String(m.text || '').slice(0, 1000) }] })),
    { role: 'user', parts: [{ text: message }] }
  ];

  try {
    const reply = await gemini(`${SYSTEM}\nAlways reply in ${lang}.\n\n${context}${site}`, contents, 1600, false, 0.4) || fallbackReply(matches);
    res.json({ reply, sources: matches, links, ai: true });
  } catch (e) {
    console.error('AI error:', e.message);
    res.json({ reply: fallbackReply(matches, true), sources: matches, links, ai: false, unavailable: true });
  }
}));

module.exports = router;