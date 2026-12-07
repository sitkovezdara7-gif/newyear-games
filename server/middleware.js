const jwt = require('jsonwebtoken');
const config = require('./config');

function requireAuth(req, res, next) {
  try {
    const token = req.cookies.token;
    if (!token) throw new Error('no token');
    req.user = jwt.verify(token, config.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Не авторизован' });
  }
}

function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies?.token;
    if (token) req.user = jwt.verify(token, config.JWT_SECRET);
  } catch {}
  next();
}

module.exports = { requireAuth, optionalAuth };