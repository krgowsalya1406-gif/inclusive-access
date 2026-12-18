# Inclusive Access
**Breaking Barriers, Creating Equal Opportunities** - a full-stack accessibility platform (Hackathon Problem 10: Reduced Inequalities).

## Features
- Accessibility tools: text size, high contrast, easy-read font, line spacing, reduced motion, text-to-speech, voice commands
- Searchable directory: education, employment, government services, essential information (filter by support need)
- Accounts (JWT + bcrypt), saved resources, accessibility preferences synced per user
- AI assistant (Gemini) grounded in the directory; falls back to directory search without an API key
- Feedback form so communities can suggest missing services

## Stack
HTML/CSS/vanilla JS - Node.js + Express - SQLite (better-sqlite3) - Gemini API - Web Speech API

## Run
```bash
npm install
cp .env.example .env     # set JWT_SECRET, optionally GEMINI_API_KEY
npm start                # http://localhost:3000
```

## Structure
```
server.js                 Express app, security headers, rate limits
src/db.js                 Schema + auto-seed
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
| GET | /api/resources?category=&tag=&q= | public |
| GET/POST/DELETE | /api/saved(/:id) | Bearer token |
| POST | /api/ai/chat | `{message,history}` |
| POST | /api/feedback | optional auth |

## Before you present / deploy
- Verify every directory link and eligibility note in `src/seedData.js`
- Set a strong `JWT_SECRET`; serve over HTTPS
- Test with a keyboard only, a screen reader (NVDA), and 200% zoom
