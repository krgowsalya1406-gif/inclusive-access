/* Twelve extra tools, reachable only from AI Tools (#/more/<id>) */
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener', className: 'btn soft' });
  const map = (q) => 'https://www.google.com/maps/search/' + encodeURIComponent(q);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } };
  const say = (s) => window.speechSynthesis && speechSynthesis.speak(new SpeechSynthesisUtterance(s));
  const field = (label, input) => { input.id = 'mt-' + label.replace(/\W/g, ''); return el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input); };
  const button = (textContent, onclick) => el('button', { type: 'button', className: 'btn', textContent, onclick });
  const checklist = (box, key, items) => { const done = load(key, []); items.forEach((i) => {
    const c = el('input', { type: 'checkbox', checked: done.includes(i), onchange: () => { const s = new Set(load(key, [])); c.checked ? s.add(i) : s.delete(i); save(key, [...s]); } });
    box.append(el('p', {}, el('label', {}, c, ' ' + i))); }); };
  const directory = (box, rows) => {
    const q = el('input', { type: 'search' }), list = el('ul');
    const draw = () => { list.replaceChildren(...rows.filter((r) => r.slice(0, 2).join(' ').toLowerCase().includes(q.value.toLowerCase()))
      .map(([name, info, url]) => el('li', { className: 'panel' }, el('h3', { textContent: name }), el('p', { textContent: info }), link('Open ' + name, url)))); };
    q.oninput = draw; box.append(field('Search this list', q), list); draw();
  };
  const finder = (box, what) => {
    const place = el('input', { placeholder: 'City or district' });
    box.append(field('Where?', place), button('Search on map', () => window.open(map(what + ' in ' + (place.value || 'India')), '_blank', 'noopener')),
      el('p', { textContent: 'Map results are not verified for accessibility. Phone first and ask about ramps, lifts, toilets and sign language support.' }));
  };

  const T = [
    ['schemes', 'Government Schemes & Benefits', 'Find official schemes and check eligibility.', 'rights', (b) => directory(b, [
      ['myScheme', 'Government scheme finder with eligibility filters.', 'https://www.myscheme.gov.in/'],
      ['DEPwD', 'Department of Empowerment of Persons with Disabilities.', 'https://depwd.gov.in/en/'],
      ['ADIP', 'Assistance to buy or fit aids and appliances.', 'https://adip.depwd.gov.in/'],
      ['National Trust', 'Support for autism, cerebral palsy, intellectual and multiple disabilities.', 'https://thenationaltrust.gov.in/']])],
    ['udid', 'UDID Assistance Centre', 'Prepare, apply for and track your UDID card.', 'rights', (b) => {
      b.append(el('p', { textContent: 'Applying is free. Keep these ready (the portal shows the exact requirements):' }));
      checklist(b, 'ia_udid', ['Recent photograph', 'Signature or thumb impression', 'Aadhaar or other identity proof', 'Address proof', 'Existing disability certificate, if any']);
      b.append(link('Apply or track on the UDID portal', 'https://www.swavlambancard.gov.in/'), link('Official UDID guide', 'https://depwd.gov.in/en/udid-scheme/')); }],
    ['scholarships', 'Scholarship Finder', 'Official scholarships by study level.', 'learnwork', (b) => directory(b, [
      ['National Scholarship Portal', 'School (pre-matric, post-matric) and college scholarships, including for students with disabilities.', 'https://scholarships.gov.in/'],
      ['DEPwD schemes', 'Top class education, overseas scholarship and fellowship notices for postgraduate and research study.', 'https://depwd.gov.in/en/'],
      ['AICTE', 'Scholarships for technical education, diploma and degree.', 'https://www.aicte-india.org/']])],
    ['ngo', 'NGO & Rehabilitation Directory', 'Check NGOs and find rehabilitation centres.', 'support', (b) => { directory(b, [
      ['NGO Darpan', 'Government register of NGOs.', 'https://ngodarpan.gov.in/'],
      ['Rehabilitation Council of India', 'Check recognised professionals and institutes.', 'https://rehabcouncil.nic.in/'],
      ['National Trust', 'Registered organisations and schemes.', 'https://thenationaltrust.gov.in/']]); finder(b, 'disability rehabilitation centre'); }],
    ['hospitals', 'Accessible Hospital Finder', 'Search hospitals near a place.', 'support', (b) => { finder(b, 'wheelchair accessible hospital');
      b.append(el('p', { textContent: 'Emergency: call 112, or 108 for an ambulance where available.' }), link('Official health facility registry', 'https://facility.abdm.gov.in/')); }],
    ['sign', 'Sign Language Learning Centre', 'Practise everyday words with official ISL resources.', 'learnwork', (b) => {
      b.append(link('ISLRTC: official Indian Sign Language dictionary and lessons', 'https://islrtc.nic.in/'), el('p', { textContent: 'Look up each word there, practise it, then tick it off. Saved on this device.' }));
      checklist(b, 'ia_isl', ['Hello', 'Thank you', 'Please', 'Sorry', 'Yes', 'No', 'Help', 'Water', 'Food', 'Toilet', 'Doctor', 'Family']); }],
    ['currency', 'Currency Recognition', 'Read the value on a rupee note from a photo.', 'vision', (b) => {
      const out = el('p', { role: 'status' }), file = el('input', { type: 'file', accept: 'image/*', capture: 'environment' });
      file.onchange = async () => { if (!file.files[0]) return; out.textContent = 'Reading the note…';
        try {
          if (!window.Tesseract) await new Promise((ok, no) => document.head.append(el('script', { src: '/vendor/tesseract/tesseract.min.js', onload: ok, onerror: no })));
          const w = await Tesseract.createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract-core', langPath: '/vendor/tessdata', workerBlobURL: false });
          const { data } = await w.recognize(file.files[0]); await w.terminate();
          const found = [...new Set(data.text.match(/\b(500|200|100|50|20|10)\b/g) || [])];
          out.textContent = found.length === 1 ? `This looks like ${found[0]} rupees. Please confirm before paying. This does not detect fake notes.` : 'Not sure. Flatten the note, use good light and try again.';
        } catch { out.textContent = 'Could not read the photo. Please try again.'; }
        say(out.textContent); };
      b.append(field('Photograph one note', file), out, link('RBI: how to identify notes', 'https://www.rbi.org.in/')); }],
    ['forum', 'Community Support Forum', 'Share questions and encouragement.', 'support', forum],
    ['rights', 'Disability Rights & Legal Help', 'Know your rights and draft a complaint.', 'rights', (b) => {
      b.append(el('p', { textContent: 'The Rights of Persons with Disabilities Act, 2016 covers equality, non-discrimination, education, employment and accessibility. Free legal aid: NALSA helpline 15100.' }),
        link('NALSA', 'https://nalsa.gov.in/'), link('Chief Commissioner for Persons with Disabilities', 'https://ccdisabilities.nic.in/'), link('RPwD Act on India Code', 'https://www.indiacode.nic.in/'));
      const who = el('input'), what = el('textarea', { rows: 4 }), out = el('textarea', { rows: 10, readOnly: true });
      b.append(field('Office or organisation', who), field('What happened, with dates', what), button('Draft complaint', () => {
        out.value = `To: ${who.value}\nSubject: Complaint under the Rights of Persons with Disabilities Act, 2016\n\n${what.value}\n\nI request that this be looked into and a written reply given.\n\nName:\nUDID number (if any):\nContact:\nDate:`; }), field('Your draft (check it before sending)', out)); }],
    ['caregiver', 'Caregiver Support Centre', 'Daily care checklist and helplines.', 'support', (b) => {
      b.append(el('p', { textContent: 'Stress support, free and 24 hours: Tele-MANAS 14416.' }), link('Tele-MANAS', 'https://telemanas.mohfw.gov.in/'), el('h3', { textContent: 'Care checklist' }));
      checklist(b, 'ia_care', ['Medicines given as prescribed', 'Meals and water', 'Exercise or therapy', 'Emergency numbers kept handy', 'A break for the caregiver']);
      const n = el('textarea', { rows: 5, value: load('ia_care_note', '') }); n.oninput = () => save('ia_care_note', n.value); b.append(field('Care notes (saved on this device)', n)); }],
    ['assistive', 'Assistive Technology Directory', 'Devices and software by need.', 'vision', (b) => directory(b, [
      ['NVDA', 'Vision: free screen reader for Windows.', 'https://www.nvaccess.org/'],
      ['ALIMCO', 'Mobility, hearing and vision: government manufacturer of aids.', 'https://www.alimco.in/'],
      ['ADIP', 'All disabilities: help with the cost of aids.', 'https://adip.depwd.gov.in/'],
      ['Sugamya Pustakalaya', 'Vision and print disability: accessible online library.', 'https://library.daisyindia.org/'],
      ['Live Transcribe', 'Hearing: live captions on Android.', 'https://www.android.com/accessibility/live-transcribe/']])],
    ['colleges', 'Accessible School & College Finder', 'Search and ask the right questions.', 'learnwork', (b) => { finder(b, 'inclusive school or college');
      b.append(el('h3', { textContent: 'Ask before admission' }));
      checklist(b, 'ia_college', ['Ramps and lifts to all classrooms', 'Accessible toilets', 'Scribe and extra exam time', 'Sign language or captions', 'Accessible study material']);
      b.append(link('UDISE+ schools', 'https://udiseplus.gov.in/'), link('NIRF college rankings', 'https://www.nirfindia.org/')); }]
  ];

  async function forum(box) {
    let token = load('ia_token', null); try { token = token || localStorage.getItem('ia_token'); } catch { /* storage off */ }
    const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    const status = el('p', { role: 'status' }), list = el('ul'), text = el('textarea', { rows: 3, maxLength: 1000 });
    const call = async (path, opts) => { const r = await fetch('/api/forum' + path, { headers, ...opts }); const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; };
    const run = async (fn) => { try { if (fn) await fn(); const { posts } = await call('');
      list.replaceChildren(...posts.map((p) => el('li', { className: 'panel' }, el('strong', { textContent: p.name }), el('p', { textContent: p.body }),
        ...(token ? [button('Delete my post', () => run(() => call('/' + p.id, { method: 'DELETE' })))] : [])))); status.textContent = posts.length ? '' : 'No posts yet. Start the conversation.';
    } catch (e) { status.textContent = e.message; } };
    box.append(el('p', { textContent: 'Posts are public. Do not share phone numbers, ID numbers or medical details. Log in to post.' }), field('Your message', text),
      button('Post message', () => run(async () => { await call('', { method: 'POST', body: JSON.stringify({ body: text.value }) }); text.value = ''; })), status, list);
    run();
  }

  const names = { rights: 'Rights & benefits', learnwork: 'Learning', support: 'Care & community', vision: 'Assistive tools' };
  Object.entries(names).forEach(([g, label]) => {
    $('#toolCats').append(el('button', { type: 'button', textContent: label }));
    const b = $('#toolCats').lastChild; b.dataset.tcat = 'mt-' + g; b.setAttribute('aria-pressed', 'false');
    const ul = el('ul', { className: 'tool-grid' });
    T.filter((t) => t[3] === g).forEach(([id, title, desc]) => {
      const icon = el('span', { className: 'tool-ic' }); icon.setAttribute('aria-hidden', 'true');
      icon.textContent = { schemes: '🏛️', udid: '🪪', scholarships: '🎓', ngo: '🤝', hospitals: '🏥', sign: '🤟', currency: '💵', forum: '💬', rights: '⚖️', caregiver: '❤️', assistive: '🦽', colleges: '🏫' }[id];
      ul.append(el('li', { className: 'tool-card' }, icon, el('h3', { textContent: title }), el('p', { textContent: desc }), el('a', { className: 'btn soft', href: '#/more/' + id, textContent: 'Open', ariaLabel: 'Open ' + title })));
    });
    const s = el('section', { className: 'tool-group' }, el('h2', { textContent: label }), ul); s.dataset.group = 'mt-' + g;
    $('#view-tools .tool-group').parentNode.append(s);
  });

  const view = el('div', { className: 'view', id: 'view-more', hidden: true }); view.dataset.view = 'more';
  $('#view-tools').after(view);
  function route() {
    const tool = T.find((t) => location.hash === '#/more/' + t[0]);
    if (!tool) { view.hidden = true; return; }
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v !== view; });
    document.querySelectorAll('#siteNav a[data-route]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.route === 'tools'));
    const h = el('h1', { textContent: tool[1], tabIndex: -1 }), body = el('section', { className: 'section' });
    view.replaceChildren(el('a', { href: '#/tools', className: 'btn soft', textContent: 'Back to AI Tools' }), el('header', { className: 'page-head' }, h), body);
    tool[4](body); document.title = tool[1] + ' - Inclusive Access'; window.scrollTo(0, 0); h.focus();
  }
  window.addEventListener('hashchange', route); window.addEventListener('load', route);
})();
