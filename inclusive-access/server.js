require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const db = require('./src/db'); // schema + seed data

const app = express();
app.set('trust proxy', 1); // behind Render's proxy: use the real client IP for rate limiting
app.disable('x-powered-by');
// Same defaults as helmet, plus what the tools need:
//  - blob: images (preview of a chosen picture), OpenStreetMap map tiles
//  - worker-src + wasm-unsafe-eval: the in-browser OCR engine (Tesseract.js, served from this site)
//  - connect-src: OpenStreetMap's Overpass and Nominatim services for the Route Intelligence map
const d = helmet.contentSecurityPolicy.getDefaultDirectives();
// Helmet's default is Referrer-Policy: no-referrer. OpenStreetMap's tile servers refuse requests that carry no
// Referer ("403 Access blocked"), so send the site's origin on cross-origin requests instead.
app.use(helmet({ referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, contentSecurityPolicy: { directives: {
  ...d,
  'script-src': [...d['script-src'], "'wasm-unsafe-eval'"],
  'worker-src': ["'self'", 'blob:'],
  'media-src': ["'self'", 'blob:'], // spoken Tamil and Hindi from the voice service
  'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
  'connect-src': ["'self'", 'blob:', 'data:', 'https://overpass-api.de', 'https://overpass.kumi.systems', 'https://nominatim.openstreetmap.org', 'https://routing.openstreetmap.de']
} } }));
// Larger bodies only where needed (HTML upload for the checker, a photo for image description)
app.use('/api/checker', express.json({ limit: '1.2mb' }));
app.use('/api/vision', express.json({ limit: '8mb' }));
app.use('/api/feedback', express.json({ limit: '1.6mb' })); // optional screenshot
app.use('/api/barriers', express.json({ limit: '1.2mb' })); // optional report photo (about 700 KB)
app.use(['/api/learning', '/api/jobs/profile/resume'], express.json({ limit: '2.4mb' })); // a base64 file up to 1.5 MB
app.use('/api/planner', express.json({ limit: '600kb' })); // the whole plan is sent in one sync
app.use(express.json({ limit: '50kb' }));

const limiter = (windowMs, max) => rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false });
app.use('/api', limiter(15 * 60 * 1000, 300));
app.use('/api/auth', limiter(15 * 60 * 1000, 40));
app.use('/api/ai', limiter(60 * 1000, 15));
app.use('/api/speak', limiter(60 * 1000, 40));
app.use(['/api/learning', '/api/jobs', '/api/emergency'], limiter(60 * 1000, 120));
app.post('/api/checker', limiter(60 * 1000, 10)); // a scan fetches a page, so it is the costly call
app.use('/api/checker', limiter(60 * 1000, 90));
app.use('/api/vision', rateLimit({ windowMs: 60 * 1000, max: Number(process.env.VISION_RATE_LIMIT) || 8, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'You are sending pictures too quickly. Please wait a minute and try again.', code: 'quota' }) }));
app.use(['/api/auth/forgot', '/api/auth/reset'], limiter(60 * 60 * 1000, 10));

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/resources', require('./src/routes/resources'));
app.use('/api/saved', require('./src/routes/saved'));
app.use('/api/ai', require('./src/routes/ai'));
app.use('/api/speak', require('./src/routes/speak'));
app.use('/api/checker', require('./src/routes/checker'));
app.use('/api/vision', require('./src/routes/vision'));
app.use('/api/feedback', require('./src/routes/feedback'));
app.use('/api/activity', require('./src/routes/activity'));
app.use('/api/cards', require('./src/routes/cards'));
app.use('/api/emergency', require('./src/routes/emergency'));
app.use('/api/barriers', require('./src/routes/barriers'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api/schemes', require('./src/routes/schemes'));
app.use('/api/forum', require('./src/routes/forum'));
app.use('/api/notifications', require('./src/routes/notifications'));
app.use('/api/learning', require('./src/routes/learning'));
app.use('/api/jobs', require('./src/routes/jobs'));
app.use('/api/planner', require('./src/routes/planner'));

// Health check for Render and uptime monitors: no secrets, no user data
app.get('/api/health', async (req, res) => {
  const out = { status: 'ok', uptimeSeconds: Math.round(process.uptime()), database: 'ok', ai: process.env.GEMINI_API_KEY ? 'configured' : 'not configured' };
  try { await db.one('SELECT 1 AS ok'); } catch (e) { out.status = 'degraded'; out.database = 'unreachable'; }
  res.status(out.status === 'ok' ? 200 : 503).json(out);
});

// Third-party browser libraries are served from this site (installed with npm), never from a CDN
const nm = (p) => path.join(__dirname, 'node_modules', p);
const vendor = { maxAge: '7d' };
app.use('/vendor/mediapipe', express.static(nm('@mediapipe/tasks-audio'), vendor)); // on-device sound recognition (the model is public/vendor/yamnet)
app.use('/vendor/tesseract', express.static(nm('tesseract.js/dist'), vendor));
app.use('/vendor/tesseract-core', express.static(nm('tesseract.js-core'), vendor));
app.use('/vendor/tessdata', express.static(nm('@tesseract.js-data/eng/4.0.0_best_int'), vendor));
app.use('/vendor/tessdata', express.static(nm('@tesseract.js-data/tam/4.0.0_best_int'), vendor));
app.use('/vendor/pdfjs', express.static(nm('pdfjs-dist'), vendor));
app.use('/vendor/pdflib', express.static(nm('pdf-lib/dist'), vendor));
app.use('/vendor/fontkit', express.static(nm('@pdf-lib/fontkit/dist'), vendor));
for (const sc of ['tamil', 'devanagari', 'malayalam', 'telugu']) app.use('/vendor/fonts/' + sc, express.static(nm('@expo-google-fonts/noto-sans-' + sc + '/400Regular'), vendor)); // fonts for typing answers onto PDFs
app.use('/vendor/regenerator', express.static(nm('regenerator-runtime'), vendor)); // needed by pdf-lib's font shaper for Indic scripts
app.use('/vendor/leaflet', express.static(nm('leaflet/dist'), vendor));
app.use('/vendor/axe', express.static(nm('axe-core'), vendor));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large. Please choose a smaller one.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const PORT = process.env.PORT || 3000;
db.ready
  .then(() => app.listen(PORT, () => console.log(`Inclusive Access running on port ${PORT}`)))
  .catch((e) => { console.error('Database setup failed:', e); process.exit(1); });
