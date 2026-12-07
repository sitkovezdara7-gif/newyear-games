const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const config = require('./config');
const { requireAuth } = require('./middleware');

const router = express.Router();

function setCookie(res, token) {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.IS_PROD,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

router.post('/register', async (req, res) => {
  const { email, password, username } = req.body || {};
  if (!email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Email и пароль (мин. 6 символов) обязательны' });
  }
  try {
    const hash = await bcrypt.hash(password, 10);
    const defaultName = username ? username.trim() : email.split('@')[0];
    const info = db.prepare('INSERT INTO users (email, password_hash, username) VALUES (?, ?, ?)')
      .run(email.trim().toLowerCase(), hash, defaultName);
    db.prepare('INSERT INTO profiles (user_id) VALUES (?)').run(info.lastInsertRowid);
    
    const token = jwt.sign(
      { uid: info.lastInsertRowid, email: email.trim().toLowerCase() },
      config.JWT_SECRET, { expiresIn: '7d' }
    );
    setCookie(res, token);
    res.json({ ok: true, uid: info.lastInsertRowid, email: email.trim().toLowerCase(), username: defaultName });
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Этот email уже зарегистрирован' });
    }
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  const token = jwt.sign({ uid: user.id, email: user.email }, config.JWT_SECRET, { expiresIn: '7d' });
  setCookie(res, token);
  res.json({ ok: true, uid: user.id, email: user.email, username: user.username || user.email.split('@')[0] });
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT username, email FROM users WHERE id = ?').get(req.user.uid);
  res.json({ uid: req.user.uid, email: req.user.email, username: user?.username || req.user.email.split('@')[0] });
});

module.exports = router;