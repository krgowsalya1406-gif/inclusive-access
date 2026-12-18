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

## Stack
HTML/CSS/vanilla JS - Node.js + Express - PostgreSQL (`pg`) - Gemini API - Web Speech API - Service worker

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
| POST | /api/vision | `{image(base64),mime,lang,detail}` -> description. Needs `GEMINI_API_KEY`. 8/min |
| GET | /api/resources?category=&tag=&state=&q= | public |
| GET | /api/resources/states | states that have local entries |
| GET/POST/DELETE | /api/saved(/:id) | Bearer token |
| POST | /api/ai/chat | `{message,history,lang}` or `{mode:'simplify',message,lang}` |
| POST | /api/feedback | optional auth |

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

## Needs an API key
`GEMINI_API_KEY` switches on AI answers, Simplify and Image description. Without it the site still works, and those features say plainly that they are not switched on. The key lives only in the server environment.
