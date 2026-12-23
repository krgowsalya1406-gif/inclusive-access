# Inclusive Access
**Breaking Barriers, Creating Equal Opportunities** - a full-stack accessibility platform (Hackathon Problem 10: Reduced Inequalities).

## Features
- **Settings**: text size, adjustable line spacing, light / dark / "same as device" theme, high contrast, three colour-blind-friendly palettes, easy-read font (Atkinson Hyperlegible, bundled), reduced motion, reset; saved on the device and, when logged in, on the account
- **Speech tools**: text-to-speech with play / pause / resume / stop, speed and voice choice (English, Tamil, Hindi); dictation with live words; voice search; voice navigation commands that show what was heard
- **AI assistant** (Gemini): answers from the directory, explains the site's own features and links to the right page, and *simplifies* pasted text
- **Image description**: upload a picture, get a plain-language description or short alt text (Gemini vision, key kept on the server)
- **Website accessibility checker**: URL or HTML file, 20+ checks, score and fix list, downloadable report. Automated first check only - not a WCAG conformance test
- **Dashboard and profile**: saved items, settings summary, recent checks, change name / password
- Accessibility tools: text size, high contrast, easy-read font, line spacing, reduced motion, text-to-speech, voice commands
- Searchable directory: education, employment, government services, essential information (filter by support need)
- Accounts (JWT + bcrypt), saved resources, accessibility preferences synced per user
- AI assistant (Gemini) grounded in the directory; falls back to directory search without an API key
- Feedback form so communities can suggest missing services
- Languages: English, Hindi, Tamil (UI + assistant replies + read-aloud and voice in that language)
- Location filter: choose your state to see its services plus nationwide ones
- Installable offline-capable app (PWA); share any resource (native share sheet / WhatsApp) and print large-type lists

## Platform modules (sidebar layout)
- **Form Guardian** (`#/forms`): photo or scan of a form is read **in the browser** with Tesseract.js (English / Tamil); the text is then explained question by question by the AI service, with required-field check and a step-by-step wizard. Only the recognised text is sent to the server, never the picture. Without `GEMINI_API_KEY` it lists the blanks it finds and says plainly that nothing is explained.
- **World Reader** (`#/reader`): photo, upload or live camera -> OCR -> listen (Tamil/English) -> translate Tamil <-> English (AI) -> "describe the surroundings" (Gemini vision).
- **Barrier Radar** (`#/checker`): the original source checker plus the **axe-core** engine run in the browser on a cleaned, sandboxed copy of the page. Score, fixes, downloadable report.
- **Smart Mode** (`#/smart`): simple interface switch, simple sentences, small tick-off steps with progress, one-piece-at-a-time reader.
- **Communication Bridge** (`#/bridge`): an AAC page: sentence builder, picture cards in English, Tamil and Hindi, your own cards, favourite sentences, full-screen mode, quick profiles and "listen" for the other person (see "Communication Bridge" below).
- **Accessibility Passport** (`#/passport`): needs -> suggested settings (applied only when you press Apply), quick controls, download / load a passport file, download all data, delete account.
- **Accessible Routes** (`#/routes`): Leaflet map + OpenStreetMap data (wheelchair, ramps, entrances, lifts, toilets) shown exactly as recorded ("Not recorded" otherwise), community barrier reports (shown as unverified), admin review.
- **Emergency Support Centre** (`#/emergency`): not an emergency service (stated on the page). Verified India helpline numbers with sources and check date, ready messages in English/Tamil (speak, full screen, flash and vibrate), your own messages, trusted contacts and sending by SMS/WhatsApp **only after you confirm**; location is added only if you tick it. Contacts and messages stay on the device.
- **Daily Planner** (`#/planner`) and **Independent Living** (`#/living`): picture task cards with progress and reminders (while the page is open), shopping list (voice add, read aloud), step-by-step guides (tea, rice, hand washing, plus your own). Stored on the device.
- **Visual Alerts** (`#/alerts`): flash colour/speed/duration (max 2 flashes a second, steady colour under reduced motion), vibration, read aloud, and a loud-sound watcher (loudness only).
- **Live Captions** (`#/captions`): browser speech recognition in English, Tamil, Hindi; copy, download, save. In Chrome/Edge the audio goes to the browser's speech provider (stated on the page).
- **Feedback and support** (`#/feedback`): category, rating, anonymous option, validated screenshot; admins manage status, users and directory entries (verify date).
- **Government Schemes** (`#/schemes`): five checked entries (UDID card, ADIP assistive devices, national disability pension, two Tamil Nadu allowances), each with eligibility, how to apply, a document checklist (ticks kept on the device), the official link, its source and the date it was last checked. Anything an official page did not state is written as "not stated". Search and filters, read aloud, and Tamil translation through the AI service (says so if the key is missing). Admins can re-verify the date. Entries live in `src/seedSchemes.js`; the table is `schemes`.
- **My activity** (`#/activity`, titles only) and **Admin** (`#/admin`, emails in `ADMIN_EMAILS`).

## Stack
HTML/CSS/vanilla JS - Node.js + Express - PostgreSQL (`pg`) - Gemini API - Web Speech API - Service worker - Tesseract.js (OCR) - axe-core - Leaflet. Browser libraries are served from this site (`/vendor/...`, from `node_modules`), never from a CDN.

### Dependencies added for the platform modules
| Package | Why |
|---|---|
| `tesseract.js`, `tesseract.js-core` | OCR in the browser, so photos of forms and signs never leave the device |
| `@tesseract.js-data/eng`, `@tesseract.js-data/tam` | English and Tamil language data for the OCR (about 16 MB on disk) |
| `axe-core` | accessibility rules engine for Barrier Radar |
| `leaflet` | interactive map (tiles come from OpenStreetMap) |

External services used from the browser: OpenStreetMap tiles, Overpass (place data) and Nominatim (place search). They are free and need no key, but are volunteer-run with fair-use limits. Reports and map data are only as good as what volunteers have recorded.

## Run
```bash
npm install
cp .env.example .env     # set JWT_SECRET, DATABASE_URL, optionally GEMINI_API_KEY
npm start                # http://localhost:3000
npm test                 # API + checker tests (TEST_DATABASE_URL for real Postgres, else in-memory)
```
Without `DATABASE_URL` the app uses a temporary in-memory database (fine for trying it out; data is lost on restart).
```bash
```

## Structure
```
server.js                 Express app, security headers, rate limits
src/db.js                 Postgres pool, schema + auto-seed
src/seedData.js           Starter directory (edit / extend)
src/routes/               auth, resources, saved, ai, feedback, checker, vision
src/lib/a11yCheck.js      the accessibility rules, score and report
src/lib/safeFetch.js      fetches a public page for the checker (blocks private/internal addresses)
src/middleware/auth.js    JWT helpers
public/                   index.html, styles.css, theme-init.js, app.js (core), tools.js (newer pages),
                          i18n.js + i18n-tools.js (strings), fonts/, sw.js
```

## API
| Method | Path | Notes |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | returns `{token,user}` |
| GET | /api/auth/me | Bearer token |
| PUT | /api/auth/preferences | save settings (values are validated; unknown keys dropped) |
| PUT | /api/auth/profile, /api/auth/password | change name; change password (returns a fresh token) |
| POST | /api/checker | `{url}` or `{html}` -> score + issues. 10/min |
| POST | /api/vision | `{image(base64),mime,lang,detail(full\|short),again?}` -> `{description}`; errors are `{error,code}` (`nokey`, `key`, `quota`, `model`, `blocked`, `empty`, `large`, `type`, `mismatch`...). Needs `GEMINI_API_KEY`; optional `GEMINI_MODEL` (default chain gemini-3.8-flash, 3.6-flash, 3.5-flash-lite, tried in order on 404). Images are held in memory only. 8/min (`VISION_RATE_LIMIT` to change) |
| GET | /api/resources?category=&tag=&state=&q= | public |
| GET | /api/resources/states | states that have local entries |
| GET/POST/DELETE | /api/saved(/:id) | Bearer token |
| POST | /api/ai/chat | `{message,history,lang}` or `{mode:'simplify',message,lang}` |
| POST | /api/feedback | optional auth |
| POST | /api/ai/chat | also `{mode:'form'}` (explain a form), `{mode:'steps'}`, `{mode:'translate',to:'ta'|'en'}` |
| GET/POST/PUT/DELETE | /api/cards(/:id), PUT /api/cards/order | communication cards (name, English/Tamil/Hindi sentence, category, favourite, small picture), Bearer token |
| GET/POST/DELETE | /api/activity | private history (titles only), Bearer token |
| GET | /api/barriers?lat=&lng=&km= | public community reports near a point (no reporter details) |
| POST/DELETE | /api/barriers(/:id) | report / delete own report, Bearer token, 10 a day |
| GET/PATCH | /api/barriers/admin/(list, stats, :id) | administrators only |
| POST | /api/feedback | `{message,category,rating?,anonymous?,screenshot?}` (PNG/JPEG/WebP, 1 MB) |
| GET/PATCH | /api/feedback/admin/(list, :id, :id/screenshot) | administrators only |
| GET/DELETE | /api/admin/users(/:id) | administrators only; no password data |
| GET/POST/DELETE | /api/admin/resources(/:id, /:id/verify) | administrators only |
| GET | /api/schemes?q=&level=&state=&category= | public; list fields come back as arrays |
| POST | /api/admin/schemes/:id/verify | administrators only |
| GET | /api/auth/export | download all my data |
| DELETE | /api/auth/me | `{password}` deletes the account and its data |

## Before you present / deploy
- Set `DATABASE_URL` to a persistent Postgres (Render Postgres free instances expire after 30 days - upgrade or migrate for long-term use)
- Have a native speaker review the Hindi and Tamil text in `public/i18n.js`
- State entries in `src/seedData.js` point to state portals; replace them with direct scheme pages
- Verify every directory link and eligibility note in `src/seedData.js`
- Set a strong `JWT_SECRET`; serve over HTTPS
- Test with a keyboard only, a screen reader (NVDA), and 200% zoom

## Password reset by e-mail
Set `SMTP_HOST` (plus `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL`) and a "Forgot your password?" link appears on the log-in form. The link in the e-mail works once and expires after 1 hour; using it also signs out every existing session. Without `SMTP_HOST` the feature is switched off and the site says so honestly. The reset link is never returned by the API.

## Local directory entries
Entries in `src/seedData.js` are synced to the database at every start (matched by title): new ones are added and existing ones refreshed. The Tamil Nadu and Kanyakumari entries were checked against official sites on 18 Dec 2026. Phone numbers and scheme amounts change, so re-check them at least once a year.

## Accessibility checker: what it does and does not do
It reads the page source (no JavaScript is run) and reports missing page language and title, images without alt text, form fields and buttons without names, heading order, vague or empty links, positive tabindex, duplicate ids, tables without headers, frames without titles, videos without captions, autoplay, zoom disabled, missing main landmark / skip link, and low contrast for colours written in inline styles or simple `<style>` rules. It cannot test keyboard use, focus order, screen-reader output, meaning of content, or colours set by scripts. A high score is not proof of WCAG conformance. URL checks only fetch public web pages on ports 80/443; addresses that resolve to private, loopback or cloud-metadata ranges are refused, redirects are re-checked, and pages over 1.5 MB are refused.

## Database
New tables are created automatically at start (`CREATE TABLE IF NOT EXISTS`, no data is touched): `comm_cards`, `activity`, `barrier_reports`, `schemes` (and extra columns on `feedback` and `resources`). Existing tables (`users`, `resources`, `saved_resources`, `password_resets`, `feedback`) are unchanged. Nothing to run by hand.

## Administrators
Set `ADMIN_EMAILS=you@example.com` (comma separated). Those accounts see the Admin page. It is checked on every request, so there is no database flag to forge.

## Needs an API key
`GEMINI_API_KEY` switches on AI answers, Simplify and Image description. Without it the site still works, and those features say plainly that they are not switched on. The key lives only in the server environment.

## Roles, notifications and the Education and Employment hubs

- **Roles:** at sign-up (and in the profile) people choose General user, Student, Educator or Job seeker. Administrators are the emails in `ADMIN_EMAILS`; a role never grants admin rights. Educators can add learning materials.
- **Notifications:** a bell in the header with an unread count, a notifications page, and messages such as replies to your feedback. E-mail is only sent when `SMTP_*` is configured.
- **Education Hub (`#/learning`):** courses, scholarships and accessible books from official sources (each shows its source and the date it was checked; anything the site did not state is written as "not stated"), materials shared by educators (link, notes or a small file), bookmarks and your own progress.
- **Employment Hub (`#/jobs`):** listings that administrators add with an official apply link and a source, official job portals, a private application tracker, an employment profile and resume upload. The site never applies for you or contacts an employer, and it has no scraped or invented vacancies; the list is empty until an administrator adds some.
- **Health check:** `GET /api/health` (used for uptime monitors and Render).
- Full endpoint list: [docs/API.md](docs/API.md).

## Emergency Centre

A redesigned page (`#/emergency`) with a one-tap **CALL 112** button and a helpline directory, eight quick messages in English or Tamil (one language at a time), and a selected-message workspace that can speak (browser text-to-speech), show full screen, flash the screen, vibrate, copy or share the message. Logged-in users keep **trusted contacts** (add, edit, delete, primary, search), **personal messages** and a private **activity history** in PostgreSQL through `/api/emergency` (see `docs/API.md`). Sharing opens the person's own SMS or WhatsApp app (or the share menu) with a prefilled message after they confirm, optionally with a Google Maps link to their current location. The site never sends anything itself, so the history says "Opened in your app. Delivery not confirmed." and nothing stronger.

What could not be tested here: opening real SMS and WhatsApp apps, the browser share menu and vibration on real phones, Tamil voices on real devices, and the Tamil wording of the interface by a native speaker (the eight quick messages are standard phrases but should still be reviewed). Contacts saved by earlier versions in the browser's local storage can be moved into the account with one button.

## Visual Alerts

The Visual Alerts page (`#/alerts`, `public/alerts.js`) is also the alert engine used by the daily planner reminders and the Emergency Centre "Flash screen" button (`IA.alertUser`). Everything is stored on the device (localStorage key `ia_alerts`); nothing is sent to the server.

- **Dashboard and profiles:** visual, vibration and voice alerts each have a status and a quick test. Five editable profiles (Home, Study, Outdoor, Emergency, Night) hold separate settings; profiles can be created, renamed, activated and deleted. The old single setting is carried into Home.
- **Visual:** flash colour (amber, red, blue, green, white), speed (1, 2 or 3 flashes a second, never faster), duration (1, 3, 5, 10 s), banner, large banner, screen border, full-screen and high-contrast modes, and a preview panel that does not flash the page. Flashing is off by default. Reduced motion always gives a steady colour.
- **Vibration:** short, double, long and a validated custom pattern. Where the browser cannot vibrate (iPhone Safari, most desktops) the page says so.
- **Voice:** English, Tamil or Hindi, speed, volume and auto-announce. A Tamil or Hindi message is never read by a voice for another language; if the device has no such voice the alert is still shown and the page says why.
- **Loud sound watcher:** the microphone is requested only after "Start listening". Loudness is measured live with the Web Audio analyser (approximate level only, with a threshold and an optional sudden-jump trigger). Audio is never recorded, stored or uploaded, and the tracks stop on Stop, on leaving the page, when the tab is hidden and on pagehide. It cannot identify sounds. Calls, doorbells, timers and messages are manual test triggers only.
- **History:** the last 50 alerts (type, time, method, source), local only and clearable. Custom alert text is not stored.

Not testable in the build environment: real phone vibration hardware, real Tamil and Hindi system voices, and a real microphone (the tests use a controllable audio source standing in for the microphone).

## Communication Bridge
One module at `#/bridge` (code: `public/bridge.js`, card data: `public/bridge-data.js`, texts: `public/i18n-bridge.js`; cards API: `src/routes/cards.js`).
- **Sentence builder:** tap cards or word cards, or type. Delete last word, Clear, Speak, Stop (stops speech at once), "Speak as soon as I tap a card", save a sentence as a card or as a favourite sentence.
- **Suggestions:** fixed rules over the chosen cards (for example I + want + water gives "I want water."). Each can be accepted, edited or rejected. These are simple rules, not AI.
- **Picture cards:** Basic Needs, Feelings, Questions, Polite Words, Medical, Social, School / College and Travel, each with an icon, a label and a sentence in English, Tamil and Hindi. Search works across all languages. Star a card to keep it in Favourites.
- **My cards:** name, emoji or an uploaded picture (shrunk to 160 px in the browser), a sentence in each language, category, favourite, edit, delete, reorder. Kept on this device (`ia_cards`) unless you are logged in, then in your account (`comm_cards`); "move device cards to my account" is offered once.
- **My favourite sentences:** kept on this device only (`ia_bridge`), with categories, speak, edit, delete, show full screen.
- **Quick profiles:** Home, Hospital, School / College, Travel, Emergency put the relevant cards first.
- **Full-screen mode:** black and white, very large text, previous / next (also arrow keys), Exit (also Escape), optional automatic speech.
- **Listen:** browser speech recognition in English, Tamil or Hindi, shown as large text, with Copy, Read aloud and Clear. This site never records or stores audio, but Chrome and Edge may send it to their own speech service. Which languages work depends on the browser.
- **Limits:** speaking Tamil or Hindi needs a voice for that language on the device. If there is none the page says so and does not read it with a wrong voice; use full screen to show the message. The Tamil and Hindi wording was written with AI help and needs a native speaker's review.

### Visual Alerts dashboard layout
The page (`#/alerts`, `public/alerts.js`) is a dashboard: a header with the active profile and an Alert settings button; three overview cards (visual, vibration, voice) with On/Off, a one-line summary, Test and Settings; a horizontal profile selector (Home, Study, Outdoor, Emergency, Night, plus your own) with a collapsed "Manage profiles" section; a Live alert preview card (Preview, Save changes, Discard changes); the Loud sound watcher card (microphone status, level and percentage, threshold, sudden-jump toggle, privacy note); a grid of alert types to try with a separate Custom Alert input; and a history timeline (latest 5, View all, Clear with confirmation). Detailed settings open in a drawer (a modal sheet on small screens or at very large text) with Visual, Vibration and Voice tabs. Behaviour, storage (`ia_alerts`) and the flashing safety limits are unchanged.

## Accessible Routes (module)

- Page `#/routes`: search a town/address, use your location, filter by distance, wheelchair access, category (hospitals, colleges, schools, restaurants, public buildings, transport, shopping, public toilets) and status; map/list switching; place cards with the nine recorded access details; favourites and recently viewed (stored only on the device); share; route planning.
- Data comes only from OpenStreetMap through Overpass. "Not recorded" is never shown as accessible.
- **External services (no API key, nothing to configure on Render):** OSM tiles, Overpass (`overpass-api.de`, `overpass.kumi.systems`), Nominatim, and the FOSSGIS OSRM server `routing.openstreetmap.de` for route lines. OSRM has no wheelchair profile, so the page never claims a route is wheelchair accessible; it only lists recorded steps, `wheelchair=no` ways, raised kerbs and community reports along the route.
- Barrier reports (`POST /api/barriers`, signed-in users only): categories incl. `missing_tactile`, `wrong_info`; optional photo (JPEG/PNG/WebP, magic-byte checked, max 700 KB, visible to admins only through `GET /api/barriers/admin/:id/photo`); `place_ref` (OSM id); 20-second throttle, 10 per day, duplicate check (same category within about 30 m in 7 days). Statuses: new, approved, rejected. Public `GET /api/barriers` returns only non-rejected reports and never user ids or photos.
