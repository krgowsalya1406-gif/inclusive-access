const jwt = require('jsonwebtoken');
const db = require('../db');
const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';

const sign = (user) => jwt.sign({ id: user.id }, SECRET, { expiresIn: '7d' });

function readToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// A token is only valid if it was issued after the user's last password change.
async function verified(token) {
  const payload = jwt.verify(token, SECRET);
  const row = await db.one('SELECT password_changed_at FROM users WHERE id = $1', [payload.id]);
  if (!row) throw new Error('no such user');
  if (row.password_changed_at && payload.iat < Math.floor(new Date(row.password_changed_at).getTime() / 1000)) throw new Error('stale token');
  return payload.id;
}

async function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  try {
    req.userId = await verified(token);
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
}

async function requireAdmin(req, res, next) {
  requireAuth(req, res, async () => {
    const u = await db.one('SELECT email FROM users WHERE id = $1', [req.userId]);
    if (!u || !db.isAdminEmail(u.email)) return res.status(403).json({ error: 'This area is for administrators.' });
    next();
  });
}

async function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try { req.userId = await verified(token); } catch { /* ignore */ }
  }
  next();
}

module.exports = { sign, requireAuth, requireAdmin, optionalAuth };
