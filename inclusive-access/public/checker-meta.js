/* Reference data for the Barrier Radar audit: WCAG 2.0 / 2.1 / 2.2 success criteria, plain-language user impact and
   code examples for the common rules. These are explanations of known rules; they never contain scan results. */
(() => {
  'use strict';
  // success criterion: [name, level, WCAG version that introduced it]
  const WCAG = {
    '1.1.1': ['Non-text Content', 'A', '2.0'], '1.2.1': ['Audio-only and Video-only (Prerecorded)', 'A', '2.0'], '1.2.2': ['Captions (Prerecorded)', 'A', '2.0'],
    '1.2.3': ['Audio Description or Media Alternative (Prerecorded)', 'A', '2.0'], '1.2.5': ['Audio Description (Prerecorded)', 'AA', '2.0'],
    '1.3.1': ['Info and Relationships', 'A', '2.0'], '1.3.2': ['Meaningful Sequence', 'A', '2.0'], '1.3.3': ['Sensory Characteristics', 'A', '2.0'],
    '1.3.4': ['Orientation', 'AA', '2.1'], '1.3.5': ['Identify Input Purpose', 'AA', '2.1'], '1.4.1': ['Use of Color', 'A', '2.0'], '1.4.2': ['Audio Control', 'A', '2.0'],
    '1.4.3': ['Contrast (Minimum)', 'AA', '2.0'], '1.4.4': ['Resize Text', 'AA', '2.0'], '1.4.5': ['Images of Text', 'AA', '2.0'], '1.4.10': ['Reflow', 'AA', '2.1'],
    '1.4.11': ['Non-text Contrast', 'AA', '2.1'], '1.4.12': ['Text Spacing', 'AA', '2.1'], '1.4.13': ['Content on Hover or Focus', 'AA', '2.1'],
    '2.1.1': ['Keyboard', 'A', '2.0'], '2.1.2': ['No Keyboard Trap', 'A', '2.0'], '2.1.4': ['Character Key Shortcuts', 'A', '2.1'],
    '2.2.1': ['Timing Adjustable', 'A', '2.0'], '2.2.2': ['Pause, Stop, Hide', 'A', '2.0'], '2.3.1': ['Three Flashes or Below Threshold', 'A', '2.0'],
    '2.4.1': ['Bypass Blocks', 'A', '2.0'], '2.4.2': ['Page Titled', 'A', '2.0'], '2.4.3': ['Focus Order', 'A', '2.0'], '2.4.4': ['Link Purpose (In Context)', 'A', '2.0'],
    '2.4.5': ['Multiple Ways', 'AA', '2.0'], '2.4.6': ['Headings and Labels', 'AA', '2.0'], '2.4.7': ['Focus Visible', 'AA', '2.0'], '2.4.11': ['Focus Not Obscured (Minimum)', 'AA', '2.2'],
    '2.5.3': ['Label in Name', 'A', '2.1'], '2.5.8': ['Target Size (Minimum)', 'AA', '2.2'],
    '3.1.1': ['Language of Page', 'A', '2.0'], '3.1.2': ['Language of Parts', 'AA', '2.0'], '3.2.1': ['On Focus', 'A', '2.0'], '3.2.2': ['On Input', 'A', '2.0'],
    '3.2.5': ['Change on Request', 'AAA', '2.0'], '3.3.1': ['Error Identification', 'A', '2.0'], '3.3.2': ['Labels or Instructions', 'A', '2.0'], '3.3.3': ['Error Suggestion', 'AA', '2.0'],
    '3.3.7': ['Redundant Entry', 'A', '2.2'], '3.3.8': ['Accessible Authentication (Minimum)', 'AA', '2.2'],
    '4.1.1': ['Parsing', 'A', '2.0 (obsolete in 2.2)'], '4.1.2': ['Name, Role, Value', 'A', '2.0'], '4.1.3': ['Status Messages', 'AA', '2.1']
  };
  const PRINCIPLE = { 1: 'Perceivable', 2: 'Operable', 3: 'Understandable', 4: 'Robust' };
  const slug = (n) => n.toLowerCase().replace(/[(),]/g, '').replace(/\s+/g, '-');
  const wcagRef = (sc) => { const w = WCAG[sc]; return w ? { sc, name: w[0], level: w[1], ver: w[2], principle: PRINCIPLE[sc[0]], url: `https://www.w3.org/WAI/WCAG22/Understanding/${slug(w[0])}` } : { sc, name: '', level: '', ver: '', principle: PRINCIPLE[sc[0]] || 'Other', url: '' }; };
  // axe tags such as wcag143 / wcag1410 / wcag2411 -> "1.4.3" / "1.4.10" / "2.4.11"
  const scFromTag = (tag) => { const m = /^wcag(\d)(\d)(\d{1,2})$/.exec(tag); return m ? `${m[1]}.${m[2]}.${+m[3]}` : null; };

  const TYPES = { images: 'Images and media', forms: 'Forms and inputs', contrast: 'Colour and contrast', structure: 'Headings and structure', links: 'Links and buttons',
    aria: 'ARIA', keyboard: 'Keyboard and focus', language: 'Language and title', tables: 'Tables', landmarks: 'Landmarks', other: 'Other' };
  const AXE_CAT = { 'cat.text-alternatives': 'images', 'cat.time-and-media': 'images', 'cat.forms': 'forms', 'cat.color': 'contrast', 'cat.sensory-and-visual-cues': 'contrast',
    'cat.structure': 'structure', 'cat.semantics': 'structure', 'cat.name-role-value': 'links', 'cat.aria': 'aria', 'cat.keyboard': 'keyboard', 'cat.language': 'language',
    'cat.parsing': 'structure', 'cat.tables': 'tables' };
  const CAT_IMPACT = {
    images: 'People who cannot see the image, or who use a screen reader, miss the information it carries.',
    forms: 'People using screen readers or voice control cannot tell what a field is for, so forms become hard or impossible to complete.',
    contrast: 'People with low vision, colour blindness, or anyone in bright light may be unable to read the content.',
    structure: 'Screen reader users rely on headings, lists and other structure to understand and move around a page.',
    links: 'Assistive technology cannot announce what the control does, so people may not know what it will do.',
    aria: 'Wrong ARIA can make assistive technology announce misleading or no information, which is often worse than no ARIA at all.',
    keyboard: 'People who cannot use a mouse (motor disability, screen reader users, switch users) may not be able to reach or operate the content.',
    language: 'Screen readers may use the wrong voice or pronunciation, and people cannot tell pages apart in tabs or history.',
    tables: 'Screen reader users cannot tell which header belongs to which cell.',
    landmarks: 'Keyboard and screen reader users cannot jump straight to the main content or navigation.',
    other: 'This can make the page harder to use for some people with disabilities.'
  };

  // Static rules (checked on the server). type + user impact + examples.
  const STATIC = {
    'html-lang': { type: 'language', impact: 'Screen readers cannot pick the right voice and pronunciation.', bad: '<html>', good: '<html lang="en">' },
    'html-lang-valid': { type: 'language', impact: 'An invalid language code is ignored, so screen readers fall back to the wrong voice.', bad: '<html lang="english">', good: '<html lang="en">' },
    'doc-title': { type: 'language', impact: 'The title is the first thing a screen reader announces, and it labels the browser tab.', bad: '<head></head>', good: '<head><title>Contact us - Example Co</title></head>' },
    'img-alt': { type: 'images', impact: 'Blind and low-vision people hear "image" or a file name instead of what the picture shows.', bad: '<img src="team.jpg">', good: '<img src="team.jpg" alt="The five team members outside the office">' },
    'img-alt-filename': { type: 'images', impact: 'A file name read aloud tells the listener nothing about the picture.', bad: '<img src="a.jpg" alt="IMG_1234.jpg">', good: '<img src="a.jpg" alt="Ramp at the main entrance">' },
    'input-label': { type: 'forms', impact: 'Screen reader and voice-control users cannot tell what to type, and a placeholder alone disappears while typing.', bad: '<input type="text" placeholder="Name">', good: '<label for="n">Name</label>\n<input type="text" id="n">' },
    'button-name': { type: 'links', impact: 'A button with no name is announced only as "button", so people cannot tell what it does.', bad: '<button><svg>...</svg></button>', good: '<button aria-label="Close dialog"><svg aria-hidden="true">...</svg></button>' },
    'link-name': { type: 'links', impact: 'A link with no text is read as just "link" (or its URL), so people cannot tell where it goes.', bad: '<a href="/cart"><img src="cart.svg"></a>', good: '<a href="/cart" aria-label="Shopping cart"><img src="cart.svg" alt=""></a>' },
    'link-vague': { type: 'links', impact: 'Screen reader users often list all links on a page; "click here" repeated ten times is meaningless.', bad: '<a href="/report">Click here</a>', good: '<a href="/report">Read the 2025 annual report</a>' },
    'heading-h1-missing': { type: 'structure', impact: 'Screen reader users jump to the main heading to find out what the page is about.', bad: '<h2>Welcome</h2>', good: '<h1>Welcome</h1>' },
    'heading-h1-multiple': { type: 'structure', impact: 'Several top-level headings make the outline of the page unclear.', bad: '<h1>Home</h1> ... <h1>News</h1>', good: '<h1>Home</h1> ... <h2>News</h2>' },
    'heading-skip': { type: 'structure', impact: 'Skipped levels make people wonder whether content is missing and break the page outline.', bad: '<h2>Services</h2>\n<h4>Pricing</h4>', good: '<h2>Services</h2>\n<h3>Pricing</h3>' },
    'heading-empty': { type: 'structure', impact: 'An empty heading is announced as a heading with nothing in it, and appears in heading lists.', bad: '<h2></h2>', good: '<h2>Opening hours</h2>' },
    'contrast': { type: 'contrast', impact: 'Pale text on a pale background is hard or impossible to read for people with low vision.', bad: '<p style="color:#aaa;background:#fff">Text</p>', good: '<p style="color:#595959;background:#fff">Text</p>' },
    'landmark-main': { type: 'landmarks', impact: 'Keyboard and screen reader users cannot jump straight to the main content.', bad: '<div class="content">...</div>', good: '<main id="main">...</main>' },
    'skip-link': { type: 'keyboard', impact: 'Keyboard users must tab through every menu link on every page before reaching the content.', bad: '<body><nav>...</nav>', good: '<body><a href="#main" class="skip">Skip to main content</a><nav>...</nav>' },
    'viewport-zoom': { type: 'contrast', impact: 'People with low vision cannot enlarge the page on a phone.', bad: '<meta name="viewport" content="width=device-width, user-scalable=no">', good: '<meta name="viewport" content="width=device-width, initial-scale=1">' },
    'viewport-missing': { type: 'structure', impact: 'Without a viewport tag phones show a tiny desktop page that must be zoomed.', bad: '<head>...</head>', good: '<meta name="viewport" content="width=device-width, initial-scale=1">' },
    'tabindex-positive': { type: 'keyboard', impact: 'A positive tabindex makes the keyboard order jump around unpredictably.', bad: '<a href="/x" tabindex="3">', good: '<a href="/x">' },
    'duplicate-id': { type: 'structure', impact: 'Labels and ARIA references point to ids; a repeated id sends them to the wrong element.', bad: '<div id="d"></div><div id="d"></div>', good: '<div id="d1"></div><div id="d2"></div>' },
    'table-headers': { type: 'tables', impact: 'Screen readers cannot tell which header belongs to a cell.', bad: '<tr><td>Name</td><td>Age</td></tr>', good: '<tr><th scope="col">Name</th><th scope="col">Age</th></tr>' },
    'iframe-title': { type: 'structure', impact: 'Screen readers announce an untitled frame as "frame" with no hint of its content.', bad: '<iframe src="map.html"></iframe>', good: '<iframe src="map.html" title="Map of our office"></iframe>' },
    'media-captions': { type: 'images', impact: 'Deaf and hard-of-hearing people cannot follow the spoken content.', bad: '<video src="talk.mp4"></video>', good: '<video src="talk.mp4">\n  <track kind="captions" src="talk.vtt" srclang="en" label="English">\n</video>' },
    'meta-refresh': { type: 'keyboard', impact: 'Automatic refreshes can take away reading time and disorient screen reader users.', bad: '<meta http-equiv="refresh" content="5">', good: '(remove the tag, or give a visible way to turn it off)' },
    'autoplay': { type: 'images', impact: 'Sound that starts by itself talks over screen readers and startles people.', bad: '<audio src="a.mp3" autoplay></audio>', good: '<audio src="a.mp3" controls></audio>' },
    'click-not-keyboard': { type: 'keyboard', impact: 'People who cannot use a mouse cannot reach or activate this control at all.', bad: '<div onclick="open()">Menu</div>', good: '<button type="button" onclick="open()">Menu</button>' }
  };

  // Engine (axe-core) rules we have specific wording for. Other rules use the category wording above plus axe's own help text.
  const AXE = {
    'image-alt': { impact: STATIC['img-alt'].impact, bad: STATIC['img-alt'].bad, good: STATIC['img-alt'].good },
    'input-image-alt': { impact: STATIC['img-alt'].impact, bad: '<input type="image" src="go.png">', good: '<input type="image" src="go.png" alt="Search">' },
    'label': { impact: STATIC['input-label'].impact, bad: STATIC['input-label'].bad, good: STATIC['input-label'].good },
    'select-name': { impact: STATIC['input-label'].impact, bad: '<select><option>A</option></select>', good: '<label for="s">Country</label>\n<select id="s"><option>A</option></select>' },
    'button-name': { impact: STATIC['button-name'].impact, bad: STATIC['button-name'].bad, good: STATIC['button-name'].good },
    'link-name': { impact: STATIC['link-name'].impact, bad: STATIC['link-name'].bad, good: STATIC['link-name'].good },
    'color-contrast': { type: 'contrast', impact: STATIC.contrast.impact, bad: STATIC.contrast.bad, good: STATIC.contrast.good },
    'html-has-lang': { impact: STATIC['html-lang'].impact, bad: STATIC['html-lang'].bad, good: STATIC['html-lang'].good },
    'html-lang-valid': { impact: STATIC['html-lang-valid'].impact, bad: STATIC['html-lang-valid'].bad, good: STATIC['html-lang-valid'].good },
    'document-title': { impact: STATIC['doc-title'].impact, bad: STATIC['doc-title'].bad, good: STATIC['doc-title'].good },
    'heading-order': { impact: STATIC['heading-skip'].impact, bad: STATIC['heading-skip'].bad, good: STATIC['heading-skip'].good },
    'empty-heading': { impact: STATIC['heading-empty'].impact, bad: STATIC['heading-empty'].bad, good: STATIC['heading-empty'].good },
    'page-has-heading-one': { impact: STATIC['heading-h1-missing'].impact, bad: STATIC['heading-h1-missing'].bad, good: STATIC['heading-h1-missing'].good },
    'landmark-one-main': { type: 'landmarks', impact: STATIC['landmark-main'].impact, bad: STATIC['landmark-main'].bad, good: STATIC['landmark-main'].good },
    'region': { type: 'landmarks', impact: 'Content outside landmarks is skipped by people who navigate by region.', bad: '<div>Page content</div>', good: '<main>Page content</main>' },
    'meta-viewport': { impact: STATIC['viewport-zoom'].impact, bad: STATIC['viewport-zoom'].bad, good: STATIC['viewport-zoom'].good },
    'tabindex': { impact: STATIC['tabindex-positive'].impact, bad: STATIC['tabindex-positive'].bad, good: STATIC['tabindex-positive'].good },
    'duplicate-id': { impact: STATIC['duplicate-id'].impact, bad: STATIC['duplicate-id'].bad, good: STATIC['duplicate-id'].good },
    'duplicate-id-aria': { impact: STATIC['duplicate-id'].impact, bad: STATIC['duplicate-id'].bad, good: STATIC['duplicate-id'].good },
    'frame-title': { impact: STATIC['iframe-title'].impact, bad: STATIC['iframe-title'].bad, good: STATIC['iframe-title'].good },
    'video-caption': { impact: STATIC['media-captions'].impact, bad: STATIC['media-captions'].bad, good: STATIC['media-captions'].good },
    'meta-refresh': { impact: STATIC['meta-refresh'].impact, bad: STATIC['meta-refresh'].bad, good: STATIC['meta-refresh'].good },
    'aria-valid-attr': { bad: '<div aria-labeledby="t">', good: '<div aria-labelledby="t">' },
    'aria-valid-attr-value': { bad: '<div aria-labelledby="missing-id">', good: '<div aria-labelledby="title-id">' },
    'aria-allowed-attr': { bad: '<div role="presentation" aria-label="x">', good: '<div role="region" aria-label="x">' },
    'aria-required-attr': { bad: '<div role="checkbox">', good: '<div role="checkbox" aria-checked="false" tabindex="0">' },
    'aria-roles': { bad: '<div role="buton">', good: '<div role="button">' },
    'aria-hidden-focus': { type: 'keyboard', bad: '<div aria-hidden="true"><a href="/x">Link</a></div>', good: '<div aria-hidden="true"><a href="/x" tabindex="-1">Link</a></div>' },
    'list': { type: 'structure', bad: '<ul><div>Item</div></ul>', good: '<ul><li>Item</li></ul>' },
    'listitem': { type: 'structure', bad: '<div><li>Item</li></div>', good: '<ul><li>Item</li></ul>' },
    'td-has-header': { type: 'tables', bad: STATIC['table-headers'].bad, good: STATIC['table-headers'].good },
    'scrollable-region-focusable': { type: 'keyboard', bad: '<div style="overflow:auto;height:80px">...</div>', good: '<div style="overflow:auto;height:80px" tabindex="0" role="region" aria-label="Terms">...</div>' },
    'nested-interactive': { type: 'keyboard', bad: '<button><a href="/x">Go</a></button>', good: '<a href="/x" class="button">Go</a>' },
    'link-in-text-block': { type: 'contrast', bad: '<p>Read <a href="/x" style="text-decoration:none">more</a></p>', good: '<p>Read <a href="/x">more</a></p>' },
    'svg-img-alt': { type: 'images', bad: '<svg role="img">...</svg>', good: '<svg role="img" aria-label="Sales rising">...</svg>' },
    'autocomplete-valid': { type: 'forms', bad: '<input autocomplete="mail">', good: '<input type="email" autocomplete="email">' },
    'target-size': { type: 'keyboard', impact: 'Small targets are hard to hit for people with tremor or limited dexterity, and on touch screens.', bad: '<a href="/x" style="padding:0;font-size:10px">x</a>', good: '<a href="/x" style="display:inline-block;min-width:24px;min-height:24px">x</a>' },
    'skip-link': { type: 'keyboard', bad: '<a href="#nope">Skip</a>', good: '<a href="#main">Skip to main content</a>\n...\n<main id="main">' },
    'bypass': { type: 'keyboard', impact: STATIC['skip-link'].impact, bad: STATIC['skip-link'].bad, good: STATIC['skip-link'].good }
  };
  // axe rules that do the same job as one of our static rules (the engine result wins when both report a problem)
  const EQUIV = { 'html-lang': 'html-has-lang', 'html-lang-valid': 'html-lang-valid', 'doc-title': 'document-title', 'img-alt': 'image-alt', 'input-label': 'label', 'button-name': 'button-name',
    'link-name': 'link-name', 'heading-empty': 'empty-heading', 'heading-h1-missing': 'page-has-heading-one', 'landmark-main': 'landmark-one-main', 'viewport-zoom': 'meta-viewport',
    'tabindex-positive': 'tabindex', 'duplicate-id': 'duplicate-id', 'iframe-title': 'frame-title', 'media-captions': 'video-caption', 'meta-refresh': 'meta-refresh', 'contrast': 'color-contrast',
    'heading-skip': 'heading-order', 'skip-link': 'bypass' };

  // Things no automatic tool can confirm. They are listed so nobody mistakes "no issues found" for "accessible".
  const NOT_TESTED = [
    { title: 'Keyboard operation', why: 'Whether every control can be reached and used with Tab, Enter, Space and arrow keys, in a sensible order, with no keyboard trap (WCAG 2.1.1, 2.1.2, 2.4.3).' },
    { title: 'Visible focus', why: 'Whether the focused element is clearly visible as you tab through the page (WCAG 2.4.7, 2.4.11).' },
    { title: 'Screen reader experience', why: 'How the page is actually announced by NVDA, JAWS, VoiceOver or TalkBack, including whether alt text and labels make sense (WCAG 1.1.1, 4.1.2).' },
    { title: 'Quality of text alternatives', why: 'A tool can see that alt text exists, not whether it describes the image well.' },
    { title: 'Captions and audio description', why: 'Whether captions, transcripts and audio descriptions are accurate and complete (WCAG 1.2.x).' },
    { title: 'Zoom and reflow', why: 'Whether the page works at 200% text size and 400% zoom without losing content (WCAG 1.4.4, 1.4.10, 1.4.12).' },
    { title: 'Content added by scripts', why: 'Scripts on the scanned page are not run, so menus, dialogs and content that JavaScript adds are not tested.' },
    { title: 'Stylesheets on other files', why: 'Linked stylesheets are not loaded, so colour contrast is only judged where colours are set in the page itself.' },
    { title: 'Clear language and consistent navigation', why: 'Plain language, consistent navigation, helpful error messages (WCAG 3.x) need human judgement.' },
    { title: 'Motion, flashing and timing', why: 'Animations, flashing content and time limits (WCAG 2.2.x, 2.3.1) need a person to watch and try them.' }
  ];
  const TIPS = {
    wcag: 'WCAG (Web Content Accessibility Guidelines) is the international standard for accessible web content. Levels are A (basic), AA (the usual legal target) and AAA (highest).',
    axe: 'axe-core is a widely used open-source accessibility testing engine. It runs here in your browser on the page source.',
    alt: 'Alt text is a short written description of an image that screen readers read aloud.',
    aria: 'ARIA is a set of attributes that add accessibility information to elements when plain HTML cannot.',
    contrast: 'Contrast ratio compares text and background brightness. WCAG AA needs 4.5:1 for normal text and 3:1 for large text.',
    landmark: 'Landmarks (main, nav, header, footer) are page regions people using screen readers can jump between.',
    score: 'The score starts at 100. Every failed rule subtracts points by severity (critical 10, serious 6, moderate 3, minor 1), with a smaller extra cost when the same rule fails many times. It is a guide, not a certification.',
    review: '"Needs review" means the engine found something it could not decide automatically, so a person must look.'
  };
  window.IA_CHK_META = { WCAG, PRINCIPLE, wcagRef, scFromTag, TYPES, AXE_CAT, CAT_IMPACT, STATIC, AXE, EQUIV, NOT_TESTED, TIPS };
})();
