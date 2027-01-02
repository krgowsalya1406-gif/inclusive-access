/* One place that talks to Gemini for the assistant: streaming answers, several models tried in turn, and self-healing.
   - A model that fails (slow, busy, retired) is put at the back of the queue for a while, so the next question does not wait for it again.
   - "Thinking" is kept low so answers start quickly; a model that refuses that setting is asked again without it.
   - Google Search grounding (for official, current facts) is used when a model accepts it and is left out when it does not.
   The API key is read from GEMINI_API_KEY here and is never sent to the browser. */
const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'; // override only for tests

const DEFAULT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const NOT_CHAT = /embed|tts|audio|live|imagen|image-generation|aqa|gemma|learnlm|robotics|computer-use/i;
const usable = (m) => /^gemini-/i.test(m) && !NOT_CHAT.test(m);

const badUntil = new Map();        // model -> time until which it is tried last
const noThinking = new Set();      // models that refuse the thinking setting
const noSearch = new Set();
const searchCool = new Map();    // model -> time until which Google Search grounding is skipped (its own quota ran out)        // models that refuse Google Search grounding
const now = () => Date.now();

function models() {
  const own = process.env.GEMINI_MODEL;
  if (own && !usable(own)) console.error('Assistant: GEMINI_MODEL is not a chat-capable Gemini model, ignored');
  const all = [...new Set([own && usable(own) ? own : null, ...DEFAULT_MODELS].filter(Boolean))];
  return [...all.filter((m) => (badUntil.get(m) || 0) <= now()), ...all.filter((m) => (badUntil.get(m) || 0) > now())];
}
const demote = (m, ms = 120000) => badUntil.set(m, now() + ms);
const promote = (m) => badUntil.delete(m);

class GeminiError extends Error { constructor(code, message, status = 0) { super(message); this.code = code; this.status = status; } }

/* Streams one answer.
   opts: { system, contents, maxOut, temperature, search, signal, onDelta(text), firstTokenMs, totalMs }
   Returns { text, model, sources:[{title,url}], searched }.
   Throws GeminiError with code: nokey | key | quota | timeout | empty | blocked | service | aborted */
async function streamAnswer(opts) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError('nokey', 'The AI service is not switched on for this site yet.');
  const started = now(); const totalMs = opts.totalMs || 55000;
  let lastStatus = 0, lastMsg = '', blocked = false, sawEmpty = false;
  const queue = [...models(), ...models()]; // a second pass is the only retry
  const gone = new Set();
  let guard = 0, run429 = 0, waited = false;
  while (queue.length && guard++ < 16) {
    if (opts.signal && opts.signal.aborted) throw new GeminiError('aborted', 'Stopped.');
    // every model just said "quota": that is usually a per-minute limit, so wait a few seconds once before the second pass
    if (run429 >= models().length && !waited && totalMs - (now() - started) > 15000) {
      waited = true; run429 = 0;
      await new Promise((res) => { const tm = setTimeout(res, 6000); if (opts.signal) opts.signal.addEventListener('abort', () => { clearTimeout(tm); res(); }, { once: true }); });
      if (opts.signal && opts.signal.aborted) throw new GeminiError('aborted', 'Stopped.');
    }
    const model = queue.shift();
    if (gone.has(model)) continue;
    const left = totalMs - (now() - started);
    if (left < 4000) break;
    const wantSearch = !!opts.search && !noSearch.has(model) && !((searchCool.get(model) || 0) > now());
    const gen = { temperature: opts.temperature ?? 0.5, maxOutputTokens: opts.maxOut || 2048 };
    if (opts.json) gen.responseMimeType = 'application/json';
    if (!noThinking.has(model)) gen.thinkingConfig = { thinkingLevel: 'low' };
    const body = { systemInstruction: { parts: [{ text: opts.system }] }, contents: opts.contents, generationConfig: gen };
    if (wantSearch) body.tools = [{ google_search: {} }];

    const ac = new AbortController();
    const onAbort = () => ac.abort();
    if (opts.signal) opts.signal.addEventListener('abort', onAbort, { once: true });
    // If nothing has arrived after this long, give up on this model. Once words flow, only the overall limit applies.
    const firstMs = Math.min(opts.firstTokenMs || (wantSearch ? 14000 : 9000), left);
    let first = setTimeout(() => ac.abort(), firstMs); let timedOut = false; first.unref && first.unref();
    const overall = setTimeout(() => { timedOut = true; ac.abort(); }, left); overall.unref && overall.unref();
    let text = '', any = false; const sources = new Map(); let finish = '';
    try {
      const r = await fetch(`${BASE}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ac.signal
      });
      if (!r.ok) {
        lastStatus = r.status; let msg = ''; try { msg = String(((await r.json()).error || {}).message || ''); } catch { /* not JSON */ }
        lastMsg = msg; console.error('Assistant API error', r.status, model, msg.slice(0, 160));
        if (r.status === 400 && /think/i.test(msg) && !noThinking.has(model)) { noThinking.add(model); queue.unshift(model); continue; }
        if ([400, 403].includes(r.status) && wantSearch && /search|ground|tool/i.test(msg)) { noSearch.add(model); queue.unshift(model); continue; }
        if (r.status === 404) { gone.add(model); demote(model, 6 * 3600000); continue; }
        if ([401, 403].includes(r.status) || (r.status === 400 && /api key/i.test(msg))) throw new GeminiError('key', 'The Gemini API key on the server is not valid or is not allowed to use this service.', r.status);
        if (r.status === 429 && wantSearch) { searchCool.set(model, now() + 10 * 60000); queue.unshift(model); continue; } // the grounding quota is separate and small: answer without it
        if ([429, 500, 502, 503, 504].includes(r.status)) { if (r.status === 429) run429++; demote(model); continue; }
        throw new GeminiError('service', 'The AI service rejected the request.', r.status);
      }
      const decoder = new TextDecoder(); let buf = '';
      for await (const chunk of r.body) {
        buf += decoder.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
          if (!line.startsWith('data:')) continue;
          let j; try { j = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (j.promptFeedback && j.promptFeedback.blockReason) blocked = true;
          const c = j.candidates && j.candidates[0]; if (!c) continue;
          if (c.finishReason) finish = c.finishReason;
          for (const p of (c.content && c.content.parts) || []) {
            if (p.thought || !p.text) continue; // "thought" parts are the model's private reasoning
            if (!any) { any = true; clearTimeout(first); }
            text += p.text; if (opts.onDelta) opts.onDelta(p.text);
          }
          const gm = c.groundingMetadata;
          if (gm && Array.isArray(gm.groundingChunks)) gm.groundingChunks.forEach((g) => { if (g.web && g.web.uri) sources.set(g.web.uri, { title: g.web.title || '', url: g.web.uri }); });
        }
      }
      if (text.trim()) { promote(model); return { text, model, sources: [...sources.values()], searched: wantSearch, finish }; }
      sawEmpty = true; lastStatus = 200; if (/SAFETY|BLOCK|PROHIB/i.test(finish)) blocked = true;
      console.error('Assistant empty answer', model, finish || 'EMPTY'); if (blocked) break;
    } catch (e) {
      if (e instanceof GeminiError) throw e;
      if (opts.signal && opts.signal.aborted) throw new GeminiError('aborted', 'Stopped.');
      if (any) { // words were already sent to the person: keep them and say the answer was cut short
        const err = new GeminiError('cut', 'The answer was cut short.'); err.partial = text; throw err;
      }
      lastStatus = 0; console.error('Assistant no reply', model, timedOut ? 'total-timeout' : e.name === 'AbortError' ? 'slow' : e.message);
      demote(model); continue;
    } finally {
      clearTimeout(first); clearTimeout(overall);
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
    }
  }
  if (sawEmpty && blocked) throw new GeminiError('blocked', 'The AI service could not answer this one.');
  if (sawEmpty) throw new GeminiError('empty', 'No answer came back.');
  if (lastStatus === 429) throw new GeminiError('quota', 'The AI service is busy or its free limit is used up for now.', 429);
  if (!lastStatus) throw new GeminiError('timeout', 'The AI service took too long to answer.');
  throw new GeminiError('service', `The AI service had a problem (${lastStatus}).`, lastStatus);
}

module.exports = { streamAnswer, GeminiError, models, _state: { badUntil, noThinking, noSearch } };
