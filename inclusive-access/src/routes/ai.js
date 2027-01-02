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

// Used by the simple tools below (simplify, form help, steps, translate). It shares the assistant's engine, which tries
// fast models first, keeps thinking low, and skips a model that has just failed. GEMINI_MODEL (if set) is tried first.
const { streamAnswer, GeminiError } = require('../lib/gemini');
async function gemini(system, contents, maxOut, json = false, temperature = 0.3) {
  const r = await streamAnswer({ system, contents, maxOut, json, temperature, search: false, totalMs: 40000, firstTokenMs: 9000 });
  return r.text.trim();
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

const chatLib = require('../lib/assistantChat');
const FRIENDLY = {
  nokey: 'The AI service is not switched on for this site yet.',
  key: 'The Gemini API key on the server was refused. The site owner needs to check GEMINI_API_KEY.',
  quota: 'The AI service is busy or its free limit is used up for now. Please try again in a minute.',
  timeout: 'The AI service took too long to answer. Please try again.',
  empty: 'No answer came back. Please try again or ask in different words.',
  blocked: 'The AI service could not answer this one. Please ask in different words.',
  service: 'The AI service had a problem. Please try again.',
  cut: 'The answer was cut short. You can press Regenerate to try again.'
};

// Everything both chat routes need: the checked conversation, the site's own directory entries, and the instructions.
async function prepareChat(body) {
  const message = String(body.message || '').trim().slice(0, 4000);
  if (!message) return { status: 400, error: 'Please type a message.' };
  const att = chatLib.cleanAttachments(body.attachments);
  if (att.error) return { status: 400, error: att.error };
  const history = chatLib.cleanHistory(body.history);
  // a short follow-up ("and for my son?") is matched against the directory and the search rule together with the questions before it
  const earlier = history.filter((m) => m.role === 'user').slice(-2).map((m) => m.parts[0].text.slice(0, 200)).join(' ');
  const probe = message.length < 40 && earlier ? earlier + ' ' + message : message;
  const seen = new Set();
  const matches = [...(await relevantResources(probe)), ...(await directoryMatches(probe))].filter((r) => !seen.has(r.title) && seen.add(r.title)).slice(0, 8);
  const lang = LANGS[body.lang] ? body.lang : 'en';
  const directory = matches.length
    ? 'DIRECTORY (entries from this website; use them only when they help):\n' + matches.map((r) => `- ${r.kind ? '[' + r.kind + '] ' : ''}${r.title} | ${r.provider} | ${r.url} | ${String(r.description || '').slice(0, 260)}`).join('\n')
    : 'DIRECTORY: no matching entry.';
  const hasDoc = att.parts.length > 0;
  const system = chatLib.buildSystem({ lang, directory, site: `SITE FEATURES (pages of this website):\n${SITE_HELP}`, hasDoc, regen: body.regen === true, todayIso: new Date().toISOString().slice(0, 10) });
  const userParts = [...att.parts, { text: message }];
  const contents = [...history, { role: 'user', parts: userParts }];
  const siteQuestion = SITE_Q.test(message);
  const matched = pagesFor(message);
  const links = siteQuestion ? (matched.length ? matched : ['settings', 'speech', 'image', 'checker']) : matched.filter((id) => id !== 'hub');
  return { message, contents, system, matches, links, hasDoc, search: chatLib.needsSearch(probe, hasDoc), regen: body.regen === true };
}
// Directory entries the answer actually used are shown as sources; a search adds official (government) pages.
const sourcesFor = (p, text, found) => [
  ...p.matches.filter((r) => text.toLowerCase().includes(String(r.title).toLowerCase().slice(0, 40))),
  ...chatLib.officialSources(found).map((s) => ({ title: s.title, provider: 'Official source', url: s.url }))
].slice(0, 6);

// Same answer as one JSON reply (used when streaming is not possible).
router.post('/chat', wrap(async (req, res) => {
  if (req.body.mode === 'simplify') return simplify(req, res);
  if (req.body.mode === 'form') return formHelp(req, res);
  if (req.body.mode === 'steps') return stepsHelp(req, res);
  if (req.body.mode === 'translate') return translateText(req, res);
  const p = await prepareChat(req.body);
  if (p.error) return res.status(p.status).json({ error: p.error });
  if (!process.env.GEMINI_API_KEY) return res.json({ reply: fallbackReply(p.matches), sources: p.matches, links: p.links, ai: false });
  try {
    const r = await streamAnswer({ system: p.system, contents: p.contents, maxOut: 2048, temperature: p.regen ? 0.8 : 0.5, search: p.search });
    res.json({ reply: r.text.trim(), sources: sourcesFor(p, r.text, r.sources), links: p.links, ai: true });
  } catch (e) {
    console.error('AI error:', e.code || e.message);
    res.json({ reply: fallbackReply(p.matches, true), sources: p.matches, links: p.links, ai: false, unavailable: true, code: e.code || 'service' });
  }
}));

// Streaming chat (Server-Sent Events): the reply appears word by word, like ChatGPT.
router.post('/chat/stream', wrap(async (req, res) => {
  const p = await prepareChat(req.body);
  if (p.error) return res.status(p.status).json({ error: p.error });
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  const ac = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ac.abort(); });   // the person pressed Stop or left the page
  const ping = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 8000);
  send('meta', { search: p.search });
  try {
    if (!process.env.GEMINI_API_KEY) { send('done', { reply: fallbackReply(p.matches), sources: p.matches, links: p.links, ai: false }); return; }
    const r = await streamAnswer({ system: p.system, contents: p.contents, maxOut: 2048, temperature: p.regen ? 0.8 : 0.5, search: p.search, signal: ac.signal, onDelta: (t) => send('delta', { t }) });
    send('done', { reply: r.text.trim(), sources: sourcesFor(p, r.text, r.sources), links: p.links, ai: true, searched: r.searched });
  } catch (e) {
    if (e.code === 'aborted') return;
    console.error('AI stream error:', e.code || e.message);
    send('error', { code: e.code || 'service', error: FRIENDLY[e.code] || FRIENDLY.service, partial: e.partial || '', sources: p.matches.slice(0, 4) });
  } finally { clearInterval(ping); if (!res.writableEnded) res.end(); }
}));

module.exports = router;
