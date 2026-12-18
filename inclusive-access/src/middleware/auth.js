const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';

const sign = (user) => jwt.sign({ id: user.id }, SECRET, { expiresIn: '7d' });

function readToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  try {
    req.userId = jwt.verify(token, SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
}

function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try { req.userId = jwt.verify(token, SECRET).id; } catch { /* ignore */ }
  }
  next();
}

module.exports = { sign, requireAuth, optionalAuth };
