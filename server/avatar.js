const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('./db');
const config = require('./config');
const { requireAuth } = require('./middleware');

const router = express.Router();
fs.mkdirSync(config.AVATAR_DIR, { recursive: true });

router.post('/', requireAuth, express.json({ limit: '500kb' }), (req, res) => {
  const { dataUrl } = req.body || {};
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return res.status(400).json({ error: 'Неверный формат' });
  }
  const base64 = dataUrl.split(',')[1];
  const buf = Buffer.from(base64, 'base64');
  if (buf.length > 400 * 1024) {
    return res.status(413).json({ error: 'Файл больше 400 КБ' });
  }
  const filename = `u${req.user.uid}.jpg`;
  fs.writeFileSync(path.join(config.AVATAR_DIR, filename), buf);
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(filename, req.user.uid);
  res.json({ ok: true, avatarUrl: `/api/avatar/${req.user.uid}?v=${Date.now()}` });
});

router.get('/:userId', (req, res) => {
  const row = db.prepare('SELECT avatar FROM users WHERE id = ?').get(req.params.userId);
  if (!row?.avatar) return res.status(404).end();
  const filepath = path.join(config.AVATAR_DIR, row.avatar);
  if (!fs.existsSync(filepath)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(filepath);
});

router.delete('/', requireAuth, (req, res) => {
  const row = db.prepare('SELECT avatar FROM users WHERE id = ?').get(req.user.uid);
  if (row?.avatar) {
    const p = path.join(config.AVATAR_DIR, row.avatar);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    db.prepare('UPDATE users SET avatar = NULL WHERE id = ?').run(req.user.uid);
  }
  res.json({ ok: true });
});

module.exports = router;