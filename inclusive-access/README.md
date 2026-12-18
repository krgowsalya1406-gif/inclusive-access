# Inclusive Access
**Breaking Barriers, Creating Equal Opportunities** - a full-stack accessibility platform (Hackathon Problem 10: Reduced Inequalities).

## Features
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
npm test                 # API smoke test (uses TEST_DATABASE_URL for real Postgres, else in-memory)
```
Without `DATABASE_URL` the app uses a temporary in-memory database (fine for trying it out; data is lost on restart).
```bash
```

## Structure
```
server.js                 Express app, security headers, rate limits
src/db.js                 Postgres pool, schema + auto-seed
src/seedData.js           Starter directory (edit / extend)
src/routes/               auth, resources, saved, ai, feedback
src/middleware/auth.js    JWT helpers
public/                   index.html, styles.css, app.js
```

## API
| Method | Path | Notes |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | returns `{token,user}` |
| GET | /api/auth/me | Bearer token |
| PUT | /api/auth/preferences | save accessibility settings |
| GET | /api/resources?category=&tag=&state=&q= | public |
| GET | /api/resources/states | states that have local entries |
| GET/POST/DELETE | /api/saved(/:id) | Bearer token |
| POST | /api/ai/chat | `{message,history}` |
| POST | /api/feedback | optional auth |

## Before you present / deploy
- Set `DATABASE_URL` to a persistent Postgres (Render Postgres free instances expire after 30 days - upgrade or migrate for long-term use)
- Have a native speaker review the Hindi and Tamil text in `public/i18n.js`
- State entries in `src/seedData.js` point to state portals; replace them with direct scheme pages
- Verify every directory link and eligibility note in `src/seedData.js`
- Set a strong `JWT_SECRET`; serve over HTTPS
- Test with a keyboard only, a screen reader (NVDA), and 200% zoom
