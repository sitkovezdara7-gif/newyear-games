const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('./db');
const config = require('./config');
const { requireAuth } = require('./middleware');
const router = express.Router();
fs.mkdirSync(config.AVATAR_DIR, { recursive: true });

router.post('/', requireAuth, express.json({ limit: '500kb' }), async (req, res) => {
  const { dataUrl } = req.body || {};
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return res.status(400).json({ error: 'Неверный формат' });
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  if (buf.length > 400 * 1024) return res.status(413).json({ error: 'Файл больше 400 КБ' });
  const filename = `u${req.user.uid}.jpg`;
  fs.writeFileSync(path.join(config.AVATAR_DIR, filename), buf);
  await db.execute({ sql: 'UPDATE users SET avatar = ? WHERE id = ?', args: [filename, req.user.uid] });
  res.json({ ok: true, avatarUrl: `/api/avatar/${req.user.uid}?v=${Date.now()}` });
});

router.get('/:userId', async (req, res) => {
  const row = (await db.execute({ sql: 'SELECT avatar FROM users WHERE id = ?', args: [req.params.userId] })).rows[0];
  if (!row?.avatar) return res.status(404).end();
  const filepath = path.join(config.AVATAR_DIR, row.avatar);
  if (!fs.existsSync(filepath)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(filepath);
});
module.exports = router;