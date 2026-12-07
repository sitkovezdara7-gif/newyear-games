const express = require('express');
const db = require('./db');
const { requireAuth } = require('./middleware');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const user = db.prepare('SELECT username FROM users WHERE id = ?').get(req.user.uid);
  const row = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.user.uid);
  if (!row) return res.status(404).json({ error: 'Профиль не найден' });
  res.json({
    username: user?.username || '',
    total_score: row.total_score,
    achievements: JSON.parse(row.achievements || '[]'),
    last_bonus_date: row.last_bonus_date,
    currency: row.currency || 0,
    pet_level: row.pet_level || 1,
    pet_last_login: row.pet_last_login,
    active_skin: row.active_skin || '⛄'
  });
});

router.post('/', requireAuth, (req, res) => {
  const { username, total_score, achievements, last_bonus_date, currency, active_skin } = req.body || {};
  
  if (username) {
    db.prepare('UPDATE users SET username = ? WHERE id = ?').run(username.trim(), req.user.uid);
  }
  
  db.prepare(`
    UPDATE profiles
    SET total_score = ?, achievements = ?, last_bonus_date = ?, currency = ?, active_skin = ?, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ?
  `).run(
    Number(total_score) || 0,
    JSON.stringify(Array.isArray(achievements) ? achievements : []),
    last_bonus_date || null,
    Number(currency) || 0,
    active_skin || '⛄',
    req.user.uid
  );
  res.json({ ok: true });
});

router.post('/claim-bonus', requireAuth, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const row = db.prepare('SELECT last_bonus_date, pet_last_login, pet_level FROM profiles WHERE user_id = ?').get(req.user.uid);
  
  if (row?.last_bonus_date === today) {
    return res.status(400).json({ error: 'Бонус уже получен сегодня' });
  }

  // Логика роста питомца: если заходил не сегодня, повышаем уровень
  let newPetLevel = row.pet_level || 1;
  if (row.pet_last_login !== today) {
    newPetLevel += 1;
  }

  db.prepare(`
    UPDATE profiles 
    SET total_score = total_score + 100, currency = currency + 100, last_bonus_date = ?, pet_last_login = ?, pet_level = ?, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ?
  `).run(today, today, newPetLevel, req.user.uid);
  
  const updated = db.prepare('SELECT total_score, currency, pet_level FROM profiles WHERE user_id = ?').get(req.user.uid);
  res.json({ ok: true, bonus: 100, total_score: updated.total_score, currency: updated.currency, pet_level: updated.pet_level });
});

module.exports = router;