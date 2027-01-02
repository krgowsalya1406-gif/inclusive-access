const router = require('express').Router();
const wrap = require('../middleware/wrap');

const LANGS = { en: 'English', hi: 'Hindi', ta: 'Tamil', ml: 'Malayalam', te: 'Telugu' };

const { streamAnswer } = require('../lib/gemini');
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

router.post('/chat', wrap(async (req, res) => {
  // the AI helpers used by the other tools (simplify, form help, steps, translate)
  if (req.body.mode === 'simplify') return simplify(req, res);
  if (req.body.mode === 'form') return formHelp(req, res);
  if (req.body.mode === 'steps') return stepsHelp(req, res);
  if (req.body.mode === 'translate') return translateText(req, res);
  res.status(400).json({ error: 'Unknown request.' });
}));

module.exports = router;
