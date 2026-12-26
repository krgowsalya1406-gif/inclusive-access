// Tests for communication cards, activity, barrier reports, admin, passport, data export/delete and the form/steps/translate AI modes.
process.env.PORT = '3997'; delete process.env.DATABASE_URL; delete process.env.GEMINI_API_KEY; process.env.ADMIN_EMAILS = 'boss@x.com';
const assert = require('assert');
const B = 'http://localhost:3997';
const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await r.json(); } catch { data = null; } return { status: r.status, data };
};
(async () => {
  require('../server'); await new Promise((r) => setTimeout(r, 2000));
  const reg = async (name, email) => (await call('/api/auth/register', { method: 'POST', body: { name, email, password: 'password1' } })).data;
  const a = await reg('Alice Test', 'alice@x.com'), boss = await reg('Boss Admin', 'boss@x.com');
  assert.strictEqual(a.user.isAdmin, false); assert.strictEqual(boss.user.isAdmin, true, 'admin from ADMIN_EMAILS');
  let r;
  const reg2 = async (name, email, role) => (await call('/api/auth/register', { method: 'POST', body: { name, email, password: 'password1', role } })).data;

  // health check, roles, notifications
  r = await call('/api/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'ok'); assert.strictEqual(r.data.database, 'ok'); assert.ok(!JSON.stringify(r.data).match(/secret|password|postgres/i), 'health leaks nothing');
  const stu = await reg2('Dana Student', 'dana@x.com', 'student'); assert.strictEqual(stu.user.role, 'student');
  const odd = await reg2('Eve Odd', 'eve@x.com', 'administrator'); assert.strictEqual(odd.user.role, 'general', 'unknown roles (including administrator) fall back to general');
  r = await call('/api/auth/profile', { method: 'PUT', token: stu.token, body: { name: 'Dana Student', role: 'educator' } }); assert.strictEqual(r.data.user.role, 'educator');
  r = await call('/api/auth/profile', { method: 'PUT', token: stu.token, body: { name: 'Dana Student', role: 'administrator' } }); assert.strictEqual(r.data.user.role, 'educator', 'a bad role is ignored, not applied');
  assert.strictEqual(stu.user.isAdmin, false, 'a role never grants admin');
  r = await call('/api/notifications'); assert.strictEqual(r.status, 401);
  r = await call('/api/notifications', { token: stu.token }); assert.strictEqual(r.data.items.length, 1, 'welcome note'); assert.strictEqual(r.data.unread, 1); const nid = r.data.items[0].id;
  r = await call('/api/notifications/' + nid + '/read', { method: 'POST', token: odd.token }); r = await call('/api/notifications?unread=1', { token: stu.token }); assert.strictEqual(r.data.unread, 1, "someone else cannot mark my notification read");
  r = await call('/api/notifications/' + nid, { method: 'DELETE', token: odd.token }); r = await call('/api/notifications', { token: stu.token }); assert.strictEqual(r.data.items.length, 1, "someone else cannot delete my notification");
  r = await call('/api/notifications/' + nid + '/read', { method: 'POST', token: stu.token }); r = await call('/api/notifications', { token: stu.token }); assert.strictEqual(r.data.unread, 0);
  await call('/api/feedback', { method: 'POST', token: stu.token, body: { message: 'The captions page is great.', category: 'suggestion' } });
  r = await call('/api/feedback/admin/list', { token: boss.token }); const fb = r.data.items ? r.data.items[0] : r.data.feedback[0];
  r = await call('/api/feedback/admin/' + fb.id, { method: 'PATCH', token: boss.token, body: { status: 'resolved' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/notifications', { token: stu.token }); assert.ok(r.data.items[0].title.includes('resolved') && r.data.unread === 1, 'feedback reply notifies the sender');
  r = await call('/api/notifications/read-all', { method: 'POST', token: stu.token }); r = await call('/api/notifications', { token: stu.token }); assert.strictEqual(r.data.unread, 0);
  r = await call('/api/notifications/' + r.data.items[0].id, { method: 'DELETE', token: stu.token }); r = await call('/api/notifications', { token: stu.token }); assert.strictEqual(r.data.items.length, 1);

  // education hub
  r = await call('/api/learning'); assert.strictEqual(r.status, 200); assert.ok(r.data.items.length >= 4, 'official starting entries'); assert.ok(r.data.items.every((i) => i.source_name && i.verified_on && (i.url || i.has_file)), 'every entry shows its source, a verified date and a link');
  const swayam = r.data.items.find((i) => i.title.startsWith('SWAYAM'));
  r = await call('/api/learning?q=scholarship'); assert.strictEqual(r.data.items.length, 1); r = await call('/api/learning?category=accessible-books'); assert.strictEqual(r.data.items.length, 1);
  r = await call("/api/learning?q=%25"); assert.strictEqual(r.data.items.length, 0, 'wildcards are escaped');
  r = await call('/api/learning', { method: 'POST', body: { title: 'x' } }); assert.strictEqual(r.status, 401);
  const note = { title: 'Reading with a screen reader', description: 'Short lesson on headings and landmarks.', simple_text: 'Use headings to move fast.', category: 'skills' };
  r = await call('/api/learning', { method: 'POST', token: odd.token, body: note }); assert.strictEqual(r.status, 403, 'a general user cannot upload');
  r = await call('/api/learning', { method: 'POST', token: stu.token, body: { ...note, url: 'javascript:alert(1)' } }); assert.strictEqual(r.status, 400, 'bad links refused');
  r = await call('/api/learning', { method: 'POST', token: stu.token, body: { ...note, file: Buffer.from('MZ\x90\x00\x03').toString('base64'), file_name: 'evil.exe' } }); assert.strictEqual(r.status, 400, 'executables refused by signature');
  r = await call('/api/learning', { method: 'POST', token: stu.token, body: { ...note, file: Buffer.alloc(1.6 * 1024 * 1024, 65).toString('base64') } }); assert.strictEqual(r.status, 400, 'too large refused');
  r = await call('/api/learning', { method: 'POST', token: stu.token, body: { ...note, file: Buffer.from('%PDF-1.4 fake').toString('base64'), file_name: '../../My lesson<script>.pdf' } }); assert.strictEqual(r.status, 201); const mat = r.data.id;
  r = await fetch(B + '/api/learning/' + mat + '/file'); assert.strictEqual(r.headers.get('content-type'), 'application/pdf'); assert.ok(/^attachment; filename="[^"<>\/]+"$/.test(r.headers.get('content-disposition')), r.headers.get('content-disposition')); assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  r = await call('/api/learning/' + mat, { method: 'DELETE', token: odd.token }); assert.strictEqual(r.status, 403, "someone else cannot delete another educator's material");
  r = await call('/api/learning/' + swayam.id, { method: 'DELETE', token: stu.token }); assert.strictEqual(r.status, 403, 'a seeded entry cannot be deleted by an educator');
  r = await call('/api/learning/' + swayam.id + '/progress', { method: 'PUT', token: odd.token, body: { bookmarked: true, status: 'learning' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/learning/' + swayam.id + '/progress', { method: 'PUT', token: odd.token, body: { status: 'bogus' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/learning?view=bookmarked', { token: odd.token }); assert.strictEqual(r.data.items.length, 1); assert.strictEqual(r.data.items[0].status, 'learning');
  r = await call('/api/learning/summary', { token: odd.token }); assert.deepStrictEqual([r.data.bookmarked, r.data.learning, r.data.done, r.data.canUpload], [1, 1, 0, false]);
  r = await call('/api/learning?view=bookmarked', { token: stu.token }); assert.strictEqual(r.data.items.length, 0, 'progress is private');
  r = await call('/api/learning/' + mat, { method: 'DELETE', token: stu.token }); assert.strictEqual(r.status, 200);

  // employment hub
  r = await call('/api/jobs'); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.items.length, 0, 'no invented vacancies'); assert.ok(r.data.portals.length >= 1 && r.data.portals.every((p) => p.url.startsWith('https://') && p.verified_on));
  const job = { title: 'Data entry operator', employer: 'Example Trust', location: 'Nagercoil', remote: false, category: 'office', apply_url: 'https://example.org/apply', source_name: 'Employer careers page', accessibility_info: 'Ground-floor office.' };
  r = await call('/api/jobs/admin', { method: 'POST', token: stu.token, body: job }); assert.strictEqual(r.status, 403, 'only admins add listings');
  r = await call('/api/jobs/admin', { method: 'POST', token: boss.token, body: { ...job, apply_url: 'not a link' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/jobs/admin', { method: 'POST', token: boss.token, body: { ...job, source_name: '' } }); assert.strictEqual(r.status, 400, 'a source is required');
  r = await call('/api/jobs/admin', { method: 'POST', token: boss.token, body: job }); assert.strictEqual(r.status, 201); const jobId = r.data.id;
  await call('/api/jobs/admin', { method: 'POST', token: boss.token, body: { ...job, title: 'Remote support agent', remote: true, category: 'customer-support', location: 'India' } });
  r = await call('/api/jobs'); assert.strictEqual(r.data.items.length, 2);
  r = await call('/api/jobs?remote=1'); assert.strictEqual(r.data.items.length, 1); r = await call('/api/jobs?location=nager'); assert.strictEqual(r.data.items.length, 1); r = await call('/api/jobs?category=office&q=data'); assert.strictEqual(r.data.items.length, 1);
  r = await call("/api/jobs?q=%27%3B%20DROP%20TABLE%20jobs%3B--"); assert.strictEqual(r.status, 200); r = await call('/api/jobs'); assert.strictEqual(r.data.items.length, 2, 'SQL text is harmless');
  r = await call('/api/jobs/tracker'); assert.strictEqual(r.status, 401);
  r = await call('/api/jobs/tracker', { method: 'POST', token: stu.token, body: { job_id: jobId } }); assert.strictEqual(r.status, 201); const tid = r.data.id;
  r = await call('/api/jobs/tracker', { method: 'POST', token: stu.token, body: { job_id: jobId } }); assert.strictEqual(r.status, 409, 'no duplicates');
  r = await call('/api/jobs/tracker', { method: 'POST', token: stu.token, body: { title: 'Teacher (found on a notice board)', employer: 'Local school', status: 'applied' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/jobs/tracker/' + tid, { method: 'PUT', token: odd.token, body: { status: 'offer' } }); assert.strictEqual(r.status, 404, "someone else's tracker entry is not reachable");
  r = await call('/api/jobs/tracker/' + tid, { method: 'PUT', token: stu.token, body: { status: 'interview', notes: 'Call on Monday' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/jobs/tracker/' + tid, { method: 'PUT', token: stu.token, body: { status: 'hired!!' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/jobs/tracker', { token: stu.token }); assert.strictEqual(r.data.items.length, 2); assert.ok(r.data.items.some((i) => i.status === 'interview' && i.notes === 'Call on Monday'));
  r = await call('/api/jobs/tracker', { token: odd.token }); assert.strictEqual(r.data.items.length, 0);
  r = await call('/api/jobs/profile', { method: 'PUT', token: stu.token, body: { headline: 'Maths teacher', skills: 'Braille, Excel', work_needs: 'Screen reader' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/jobs/profile/resume', { method: 'PUT', token: stu.token, body: { file: Buffer.from('MZ\x90\x00').toString('base64'), file_name: 'cv.pdf' } }); assert.strictEqual(r.status, 400, 'resume must really be PDF or docx');
  r = await call('/api/jobs/profile/resume', { method: 'PUT', token: stu.token, body: { file: Buffer.from('%PDF-1.4 resume').toString('base64'), file_name: 'My CV.pdf' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/jobs/profile', { token: stu.token }); assert.strictEqual(r.data.profile.resume_name, 'My CV.pdf'); assert.strictEqual(r.data.profile.headline, 'Maths teacher'); assert.ok(!('resume_data' in r.data.profile));
  r = await fetch(B + '/api/jobs/profile/resume'); assert.strictEqual(r.status, 401, 'resume needs login');
  r = await fetch(B + '/api/jobs/profile/resume', { headers: { Authorization: 'Bearer ' + odd.token } }); assert.strictEqual(r.status, 404, "another user cannot see my resume");
  r = await fetch(B + '/api/jobs/profile/resume', { headers: { Authorization: 'Bearer ' + stu.token } }); assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get('cache-control'), 'private, no-store');
  r = await call('/api/auth/export', { token: stu.token }); assert.strictEqual(r.data.jobTracker.length, 2); assert.ok(!JSON.stringify(r.data).includes('JVBER'), 'export never embeds the resume bytes');
  r = await call('/api/jobs/profile/resume', { method: 'DELETE', token: stu.token }); r = await call('/api/jobs/profile', { token: stu.token }); assert.strictEqual(r.data.profile.resume_name, null);
  r = await call('/api/jobs/admin/' + jobId, { method: 'PATCH', token: boss.token, body: { active: false } }); r = await call('/api/jobs'); assert.strictEqual(r.data.items.length, 1, 'hidden listings leave the public list');
  r = await call('/api/jobs/admin/' + jobId, { method: 'DELETE', token: boss.token }); r = await call('/api/jobs/tracker', { token: stu.token }); assert.strictEqual(r.data.items.length, 2, 'my tracker keeps its entry after a listing is removed');

  // communication cards
  r = await call('/api/cards'); assert.strictEqual(r.status, 401);
  r = await call('/api/cards', { method: 'POST', token: a.token, body: { label: '' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/cards', { method: 'POST', token: a.token, body: { label: 'Water', text_en: 'I need water.', text_ta: 'எனக்குத் தண்ணீர் வேண்டும்.', icon: '💧' } }); assert.strictEqual(r.status, 201);
  const cardId = r.data.card.id;
  r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 1);
  r = await call('/api/cards', { token: boss.token }); assert.strictEqual(r.data.cards.length, 0, 'cards are private');
  r = await call('/api/cards/' + cardId, { method: 'DELETE', token: boss.token }); r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 1, 'cannot delete another user\'s card');
  // edit, favourite, Hindi sentence, category, picture and order
  r = await call('/api/cards/' + cardId, { method: 'PUT', token: boss.token, body: { label: 'X', text_en: 'x' } }); assert.strictEqual(r.status, 404, 'cannot edit another user\'s card');
  r = await call('/api/cards/' + cardId, { method: 'PUT', token: a.token, body: { label: '' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/cards/' + cardId, { method: 'PUT', token: a.token, body: { label: 'Drink', text_en: 'I need a drink.', text_hi: 'मुझे पानी चाहिए।', icon: '🥤', category: 'bogus', favourite: true, picture: 'javascript:alert(1)' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.card.text_hi, 'मुझे पानी चाहिए।'); assert.strictEqual(r.data.card.category, 'needs', 'unknown category falls back'); assert.strictEqual(r.data.card.favourite, true); assert.strictEqual(r.data.card.picture, '', 'only image data URLs are kept');
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  r = await call('/api/cards', { method: 'POST', token: a.token, body: { label: 'Bus', text_hi: 'बस कहाँ है?', category: 'travel', picture: png } }); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.card.picture, png); assert.strictEqual(r.data.card.category, 'travel');
  const card2 = r.data.card.id;
  r = await call('/api/cards/order', { method: 'PUT', token: a.token, body: { ids: [card2, cardId] } }); assert.deepStrictEqual(r.data.cards.map((c) => c.id), [card2, cardId], 'reorder');
  r = await call('/api/cards/order', { method: 'PUT', token: boss.token, body: { ids: [cardId, card2] } }); r = await call('/api/cards', { token: a.token }); assert.deepStrictEqual(r.data.cards.map((c) => c.id), [card2, cardId], 'cannot reorder another user\'s cards');
  r = await call('/api/cards/' + card2, { method: 'DELETE', token: a.token });
  r = await call('/api/cards/' + cardId, { method: 'DELETE', token: a.token }); r = await call('/api/cards', { token: a.token }); assert.strictEqual(r.data.cards.length, 0);

  // activity
  r = await call('/api/activity', { method: 'POST', token: a.token, body: { kind: 'hack', title: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/activity', { method: 'POST', token: a.token, body: { kind: 'form', title: 'Scholarship form' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/activity', { token: a.token }); assert.strictEqual(r.data.activity[0].title, 'Scholarship form');
  r = await call('/api/activity', { method: 'DELETE', token: a.token }); r = await call('/api/activity', { token: a.token }); assert.strictEqual(r.data.activity.length, 0);

  // barrier reports
  const rep = { lat: 8.1774, lng: 77.4344, category: 'no_ramp', description: 'No ramp at the main gate, only three steps.', place_name: 'Town hall' };
  r = await call('/api/barriers', { method: 'POST', body: rep }); assert.strictEqual(r.status, 401, 'login needed to report');
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, lat: 999 } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, category: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: { ...rep, description: 'no' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers', { method: 'POST', token: a.token, body: rep }); assert.strictEqual(r.status, 201); const rid = r.data.id;
  r = await call('/api/barriers?lat=8.18&lng=77.43&km=3'); assert.strictEqual(r.data.reports.length, 1); assert.ok(!('user_id' in r.data.reports[0]), 'reporter identity not exposed');
  r = await call('/api/barriers?lat=13.08&lng=80.27'); assert.strictEqual(r.data.reports.length, 0, 'far away: none');
  r = await call('/api/barriers?lat=abc&lng=1'); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers/admin/list', { token: a.token }); assert.strictEqual(r.status, 403, 'normal users are not admins');
  r = await call('/api/barriers/admin/list'); assert.strictEqual(r.status, 401);
  r = await call('/api/barriers/admin/list', { token: boss.token }); assert.strictEqual(r.data.reports.length, 1);
  r = await call('/api/barriers/admin/stats', { token: boss.token }); assert.ok(r.data.users >= 2 && r.data.reportsNew === 1);
  r = await call('/api/barriers/admin/' + rid, { method: 'PATCH', token: boss.token, body: { status: 'weird' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/barriers/admin/' + rid, { method: 'PATCH', token: boss.token, body: { status: 'dismissed' } });
  r = await call('/api/barriers?lat=8.18&lng=77.43'); assert.strictEqual(r.data.reports.length, 0, 'dismissed reports disappear from the map');

  // passport preferences are validated
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { needs: ['visual', 'cognitive'], simpleMode: true, readingMode: 'focus' } });
  assert.deepStrictEqual(r.data.preferences, { needs: ['visual', 'cognitive'], simpleMode: true, readingMode: 'focus' });
  r = await call('/api/auth/preferences', { method: 'PUT', token: a.token, body: { needs: ['visual', 'hacker'], simpleMode: 'yes', readingMode: 'x' } }); assert.deepStrictEqual(r.data.preferences, {});

  // AI modes without a key
  const FORM = 'APPLICATION FOR SCHOLARSHIP\nFull name *: ________\nDate of birth (required): ______\n3. Mobile number:\nParent occupation: ........\nSignature: ______\nPlease attach two photographs.';
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'form', message: 'hi', lang: 'en' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'form', message: FORM, lang: 'en' } });
  const names = r.data.questions.map((q) => q.question); assert.deepStrictEqual(names, ['Full name', 'Date of birth', 'Mobile number', 'Parent occupation', 'Signature']);
  assert.deepStrictEqual(r.data.questions.map((q) => q.required), [true, true, false, false, false]); assert.strictEqual(r.data.ai, false); assert.ok(r.data.warnings[0].includes('not switched on'));
  assert.deepStrictEqual(r.data.questions.map((q) => q.type), ['name', 'date', 'phone', 'text', 'signature'], 'field types are guessed from the labels');
  assert.ok(r.data.questions.every((q) => q.simple === '' && q.detailed === '' && 'info' in q && 'section' in q), 'plain reader adds no made-up explanations');
  const { guessType } = require('../src/lib/formParse');
  assert.strictEqual(guessType('Annual family income'), 'income'); assert.strictEqual(guessType('E-mail address'), 'email'); assert.strictEqual(guessType('முகவரி'), 'address'); assert.strictEqual(guessType('Residential address'), 'address');
  // the libraries Form Guardian needs are served from this site (PDF reader and worker, PDF writer, fonts for Tamil, Hindi, Malayalam and Telugu answers)
  for (const u of ['/vendor/pdfjs/build/pdf.min.js', '/vendor/pdfjs/build/pdf.worker.min.js', '/vendor/pdfjs/cmaps/78-EUC-H.bcmap', '/vendor/pdfjs/standard_fonts/FoxitFixed.pfb', '/vendor/pdflib/pdf-lib.min.js', '/vendor/fontkit/fontkit.umd.min.js', '/vendor/regenerator/runtime.js',
    '/vendor/fonts/tamil/NotoSansTamil_400Regular.ttf', '/vendor/fonts/devanagari/NotoSansDevanagari_400Regular.ttf', '/vendor/fonts/malayalam/NotoSansMalayalam_400Regular.ttf', '/vendor/fonts/telugu/NotoSansTelugu_400Regular.ttf']) {
    const res = await fetch(B + u); assert.strictEqual(res.status, 200, u + ' is served'); await res.arrayBuffer();
  }
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'steps', message: 'Open the file. Check the name. Sign at the bottom.' } }); assert.deepStrictEqual(r.data.steps, ['Open the file.', 'Check the name.', 'Sign at the bottom.']);
  r = await call('/api/ai/chat', { method: 'POST', body: { mode: 'translate', message: 'EXIT', to: 'ta' } }); assert.strictEqual(r.status, 503); assert.ok(r.data.error.includes('not switched on'));

  // export + delete
  await call('/api/cards', { method: 'POST', token: a.token, body: { label: 'Hi', text_en: 'Hello' } });
  r = await call('/api/auth/export', { token: a.token }); assert.strictEqual(r.data.profile.email, 'alice@x.com'); assert.strictEqual(r.data.communicationCards.length, 1); assert.ok(!JSON.stringify(r.data).includes('password'), 'no password data in export');
  r = await call('/api/auth/me', { method: 'DELETE', token: a.token, body: { password: 'wrong' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/auth/me', { method: 'DELETE', token: a.token, body: { password: 'password1' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/auth/me', { token: a.token }); assert.strictEqual(r.status, 401, 'account is gone');
  r = await call('/api/auth/login', { method: 'POST', body: { email: 'alice@x.com', password: 'password1' } }); assert.strictEqual(r.status, 401);
    const carol = await reg('Carol Test', 'carol@x.com');
  // feedback: categories, rating, screenshot validation, anonymity, admin management
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString('base64');
  r = await call('/api/feedback', { method: 'POST', body: { message: 'ok' } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback', { method: 'POST', body: { message: 'Button does not work', rating: 9 } }); assert.strictEqual(r.status, 400);
  r = await call('/api/feedback', { method: 'POST', body: { message: 'Button does not work', screenshot: Buffer.from('<script>alert(1)</script>').toString('base64') } }); assert.strictEqual(r.status, 400, 'non-image refused');
  r = await call('/api/feedback', { method: 'POST', token: carol.token, body: { message: 'Button does not work on Routes', category: 'broken', rating: 2, screenshot: PNG } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback', { method: 'POST', token: carol.token, body: { message: 'Please add more services', anonymous: true, contact: 'me@x.com' } }); assert.strictEqual(r.status, 201);
  r = await call('/api/feedback/admin/list', { token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/feedback/admin/list', { token: boss.token }); assert.ok(r.data.feedback.length >= 2);
  const fbAnon = r.data.feedback.find((f) => f.message.startsWith('Please add')); assert.strictEqual(fbAnon.contact, null, 'anonymous drops contact');
  assert.ok(!('user_id' in fbAnon), 'reporter never shown');
  const fbShot = r.data.feedback.find((f) => f.has_shot);
  r = await call('/api/feedback/admin/' + fbShot.id + '/screenshot', { token: boss.token }); assert.ok(r.data.image.startsWith('data:image/png;base64,'));
  r = await call('/api/feedback/admin/' + fbShot.id, { method: 'PATCH', token: boss.token, body: { status: 'resolved' } }); assert.strictEqual(r.status, 200);
  r = await call('/api/feedback/admin/' + fbShot.id, { method: 'PATCH', token: boss.token, body: { status: 'nope' } }); assert.strictEqual(r.status, 400);

  // admin: users and directory content
  r = await call('/api/admin/users', { token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/admin/users'); assert.strictEqual(r.status, 401);
  r = await call('/api/admin/users', { token: boss.token }); assert.ok(r.data.users.length >= 2); assert.ok(!('password_hash' in r.data.users[0]) && !('preferences' in r.data.users[0]));
  const bossRow = r.data.users.find((u) => u.email === 'boss@x.com'); const aliceRow = r.data.users.find((u) => u.email === 'carol@x.com');
  r = await call('/api/admin/users/' + bossRow.id, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 400);
  r = await call('/api/admin/resources', { token: boss.token }); const res0 = r.data.resources[0]; assert.ok(res0);
  r = await call('/api/admin/resources/' + res0.id + '/verify', { method: 'POST', token: carol.token }); assert.strictEqual(r.status, 403);
  r = await call('/api/admin/resources/' + res0.id + '/verify', { method: 'POST', token: boss.token }); assert.strictEqual(r.status, 200);
  r = await call('/api/admin/resources', { token: boss.token }); assert.ok(r.data.resources.find((x) => x.id === res0.id).verified_on, 'verified date stored');
  r = await call('/api/admin/users/' + aliceRow.id, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 200);
  r = await call('/api/auth/me', { token: carol.token }); assert.ok(r.status === 401 || r.status === 404, 'deleted user cannot log in with old token');
  // government schemes: every entry carries an official source and a verified date
  r = await call('/api/schemes'); assert.strictEqual(r.status, 200); assert.ok(r.data.schemes.length >= 5);
  for (const sc of r.data.schemes) { assert.ok(/^https:\/\//.test(sc.source_url), 'source link: ' + sc.slug); assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(sc.verified_on), 'verified date: ' + sc.slug); assert.ok(Array.isArray(sc.eligibility) && Array.isArray(sc.documents) && sc.eligibility.length, 'lists: ' + sc.slug); }
  assert.strictEqual(r.data.schemes[0].level, 'national', 'national first');
  r = await call('/api/schemes?level=state'); assert.ok(r.data.schemes.length >= 2 && r.data.schemes.every((x) => x.state === 'Tamil Nadu'));
  r = await call('/api/schemes?state=Tamil%20Nadu'); assert.ok(r.data.schemes.some((x) => x.level === 'national') && r.data.schemes.some((x) => x.state === 'Tamil Nadu'));
  r = await call('/api/schemes?state=Kerala'); assert.ok(r.data.schemes.every((x) => x.state === 'All India'), 'no Tamil Nadu schemes for another state');
  r = await call('/api/schemes?category=pension'); assert.deepStrictEqual(r.data.schemes.map((x) => x.slug), ['igndps']);
  r = await call('/api/schemes?q=assistive'); assert.ok(r.data.schemes.some((x) => x.slug === 'adip'));
  r = await call('/api/schemes?q=zzzznothing'); assert.strictEqual(r.data.schemes.length, 0);
  r = await call("/api/schemes?q=%27%20OR%201%3D1%20--"); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.schemes.length, 0, 'injection is just text');
  const sid = (await call('/api/schemes')).data.schemes[0].id;
  r = await call('/api/admin/schemes/' + sid + '/verify', { method: 'POST', token: carol.token }); assert.ok(r.status === 403 || r.status === 401);
  r = await call('/api/admin/schemes/' + sid + '/verify', { method: 'POST', token: boss.token }); assert.strictEqual(r.status, 200);

  // ---- Emergency Centre: contacts, messages, activity ----
  const A = (await reg2('Emma Em', 'emma@x.com', 'general')).token, E = '/api/emergency';
  r = await call(E); assert.strictEqual(r.status, 401, 'login required');
  r = await call(E + '/contacts', { method: 'POST', token: A, body: { name: 'Mum', phone: 'abc' } }); assert.strictEqual(r.status, 400, 'bad phone');
  r = await call(E + '/contacts', { method: 'POST', token: A, body: { name: '', phone: '9876543210' } }); assert.strictEqual(r.status, 400, 'name required');
  r = await call(E + '/contacts', { method: 'POST', token: A, body: { name: 'Mum', phone: '+91 98765 43210', relationship: 'Mother' } }); assert.strictEqual(r.status, 201); assert.strictEqual(r.data.contact.is_primary, true, 'first contact is primary');
  const c1 = r.data.contact.id;
  r = await call(E + '/contacts', { method: 'POST', token: A, body: { name: 'Raj', phone: '9000011111', relationship: 'Friend' } }); const c2 = r.data.contact.id; assert.strictEqual(r.data.contact.is_primary, false);
  r = await call(E + '/contacts/' + c2 + '/primary', { method: 'POST', token: A }); assert.strictEqual(r.data.contacts.filter((x) => x.is_primary).length, 1); assert.strictEqual(r.data.contacts[0].id, c2);
  r = await call(E + '/contacts/' + c1, { method: 'PUT', token: A, body: { name: 'Amma', phone: '9876543210', relationship: 'Mother' } }); assert.strictEqual(r.data.contact.name, 'Amma');
  r = await call(E + '/contacts/' + c1, { method: 'PUT', token: boss.token, body: { name: 'Hacked', phone: '9876543210' } }); assert.strictEqual(r.status, 404, 'cannot edit another user\'s contact');
  r = await call(E + '/contacts/' + c1, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 404);
  r = await call(E + '/contacts/' + c2, { method: 'DELETE', token: A }); assert.strictEqual(r.data.contacts.length, 1); assert.strictEqual(r.data.contacts[0].is_primary, true, 'primary moves on when the primary is deleted');
  r = await call(E + '/messages', { method: 'POST', token: A, body: { text_en: '', text_ta: 'x' } }); assert.strictEqual(r.status, 400);
  r = await call(E + '/messages', { method: 'POST', token: A, body: { text_en: 'I am allergic to nuts.', text_ta: '' } }); assert.strictEqual(r.status, 201); const m1 = r.data.message.id;
  r = await call(E + '/messages/' + m1, { method: 'PUT', token: A, body: { text_en: 'I am allergic to peanuts.', text_ta: 'எனக்கு வேர்க்கடலை ஒவ்வாமை.' } }); assert.strictEqual(r.data.message.text_ta.length > 0, true);
  r = await call(E + '/messages/' + m1, { method: 'DELETE', token: boss.token }); assert.strictEqual(r.status, 404);
  r = await call(E + '/activity', { method: 'POST', token: A, body: { message: 'I need help.', method: 'telepathy' } }); assert.strictEqual(r.status, 400, 'unknown method');
  r = await call(E + '/activity', { method: 'POST', token: A, body: { message: 'I need help.', language: 'en', contact_id: c1, method: 'sms', with_location: true, status: 'delivered' } });
  assert.strictEqual(r.status, 201); assert.strictEqual(r.data.activity.status, 'opened', 'a client can never record "delivered"'); assert.strictEqual(r.data.activity.contact_name, 'Amma');
  r = await call(E + '/activity', { method: 'POST', token: A, body: { message: 'x', method: 'sms', contact_id: 999999 } }); assert.strictEqual(r.data.activity.contact_name, '', 'unknown contact id is ignored');
  r = await call(E, { token: A }); assert.strictEqual(r.data.contacts.length, 1); assert.strictEqual(r.data.messages.length, 1); assert.strictEqual(r.data.activity.length, 2);
  r = await call(E, { token: boss.token }); assert.strictEqual(r.data.contacts.length + r.data.messages.length + r.data.activity.length, 0, 'records are private');
  r = await call(E + '/import', { method: 'POST', token: boss.token, body: { contacts: [{ name: 'Old', phone: '9111122222' }, { name: 'Bad', phone: 'zz' }, { name: 'Old again', phone: '91111 22222' }], messages: [{ en: 'Old msg', ta: '' }, { en: '' }] } });
  assert.strictEqual(r.data.contactsAdded, 1); assert.strictEqual(r.data.messagesAdded, 1);
  r = await call('/api/auth/export', { token: A }); assert.ok(r.data.emergencyContacts.length === 1 && r.data.emergencyActivity.length === 2, 'export includes emergency data');
  r = await call(E + '/activity', { method: 'DELETE', token: A }); r = await call(E, { token: A }); assert.strictEqual(r.data.activity.length, 0);
    console.log('module tests passed'); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
