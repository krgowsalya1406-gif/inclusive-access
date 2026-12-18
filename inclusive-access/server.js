require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const db = require('./src/db'); // schema + seed data

const app = express();
app.set('trust proxy', 1); // behind Render's proxy: use the real client IP for rate limiting
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '50kb' }));

const limiter = (windowMs, max) => rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false });
app.use('/api', limiter(15 * 60 * 1000, 300));
app.use('/api/auth', limiter(15 * 60 * 1000, 40));
app.use('/api/ai', limiter(60 * 1000, 15));
app.use(['/api/auth/forgot', '/api/auth/reset'], limiter(60 * 60 * 1000, 10));

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/resources', require('./src/routes/resources'));
app.use('/api/saved', require('./src/routes/saved'));
app.use('/api/ai', require('./src/routes/ai'));
app.use('/api/feedback', require('./src/routes/feedback'));

app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const PORT = process.env.PORT || 3000;
db.ready
  .then(() => app.listen(PORT, () => console.log(`Inclusive Access running on port ${PORT}`)))
  .catch((e) => { console.error('Database setup failed:', e); process.exit(1); });
