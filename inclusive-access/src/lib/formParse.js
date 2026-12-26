// A plain, rule-based reader for pasted or scanned forms. It is used only when no AI key is set,
// and it says so. It finds lines that look like blanks to fill in (a label followed by ":" or a line of "____").
function parseForm(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const fields = [], seen = new Set();
  for (const raw of lines) {
    if (raw.length > 160) continue;
    const blank = /(_{3,}|\.{4,}|\[\s*\]|☐|□)/.test(raw);
    const colon = /^(.{2,80}?)\s*:\s*$/.test(raw) || /^(.{2,80}?)\s*:\s*(_{2,}|\.{3,})/.test(raw);
    if (!blank && !colon) continue;
    let label = raw.replace(/(_{2,}|\.{3,}|\[\s*\]|☐|□)/g, ' ').replace(/^[\d]+[.)]\s*/, '').replace(/[:*\s]+$/g, '').trim();
    if (label.length < 2 || label.length > 90) continue;
    const required = /\*|\(required\)|\(mandatory\)|\bmandatory\b|\brequired\b/i.test(raw);
    label = label.replace(/\(required\)|\(mandatory\)|\*/gi, '').trim();
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    fields.push({ question: label, simple: '', detailed: '', required, example: '', info: '', type: guessType(label), section: '' });
  }
  const steps = fields.map((f, i) => `Step ${i + 1}: Fill in "${f.question}".${f.required ? ' This one is required.' : ''}`);
  return { summary: '', questions: fields, steps, warnings: ['The AI service is not switched on, so this is only a plain list of the blanks found. Questions are not explained.'] };
}
const splitSentences = (text) => String(text).replace(/\s+/g, ' ').split(/(?<=[.!?\u0964])\s+/).map((s) => s.trim()).filter(Boolean);
// What kind of answer a field expects, guessed from its label (used when the AI does not say, and by the plain reader)
const TYPES = ['text', 'name', 'date', 'address', 'phone', 'email', 'number', 'income', 'id', 'choice', 'yesno', 'signature', 'other'];
function guessType(label) {
  const l = String(label || '').toLowerCase();
  if (/signature|sign here|கையொப்பம்|हस्ताक्षर/.test(l)) return 'signature';
  if (/e-?mail/.test(l)) return 'email';
  if (/phone|mobile|contact no|telephone|தொலைபேசி|கைபேசி|मोबाइल|फ़ोन|फोन/.test(l)) return 'phone';
  if (/date|dob|birth|\bday\b|தேதி|பிறந்த|तारीख|जन्म/.test(l)) return 'date';
  if (/income|salary|earning|annual|wages|வருமானம்|आय/.test(l)) return 'income';
  if (/aadhaar|aadhar|pan\b|passport|voter|ration card|licen[cs]e|id (no|number)|account (no|number)|ஆதார்|आधार/.test(l)) return 'id';
  if (/address|village|street|district|pin ?code|postal|city|state\b|முகவரி|पता/.test(l)) return 'address';
  if (/\bname\b|father|mother|spouse|guardian|பெயர்|नाम/.test(l)) return 'name';
  if (/yes\s*\/\s*no|\(y\/n\)|do you |are you |have you /.test(l)) return 'yesno';
  if (/\bage\b|number of|\bno\. of|amount|\bfee\b|total|வயது|उम्र/.test(l)) return 'number';
  return 'text';
}
module.exports = { parseForm, splitSentences, guessType, TYPES };
