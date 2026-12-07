const express = require('express');
const db = require('./db');
const { requireAuth } = require('./middleware');
const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const userRes = await db.execute({ sql: 'SELECT username FROM users WHERE id = ?', args: [req.user.uid] });
  const rowRes = await db.execute({ sql: 'SELECT * FROM profiles WHERE user_id = ?', args: [req.user.uid] });
  const row = rowRes.rows[0];
  if (!row) return res.status(404).json({ error: 'Профиль не найден' });
  res.json({
    username: userRes.rows[0]?.username || '',
    total_score: row.total_score, achievements: JSON.parse(row.achievements || '[]'),
    last_bonus_date: row.last_bonus_date, currency: row.currency || 0,
    pet_level: row.pet_level || 1, pet_last_login: row.pet_last_login, active_skin: row.active_skin || '⛄'
  });
});

router.post('/', requireAuth, async (req, res) => {
  const { username, total_score, achievements, last_bonus_date, currency, active_skin } = req.body || {};
  if (username) await db.execute({ sql: 'UPDATE users SET username = ? WHERE id = ?', args: [username.trim(), req.user.uid] });
  await db.execute({
    sql: `UPDATE profiles SET total_score = ?, achievements = ?, last_bonus_date = ?, currency = ?, active_skin = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
    args: [Number(total_score) || 0, JSON.stringify(achievements || []), last_bonus_date || null, Number(currency) || 0, active_skin || '⛄', req.user.uid]
  });
  res.json({ ok: true });
});

router.post('/claim-bonus', requireAuth, async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const result = await db.execute({ sql: 'SELECT last_bonus_date, pet_last_login, pet_level FROM profiles WHERE user_id = ?', args: [req.user.uid] });
  const row = result.rows[0];
  if (row?.last_bonus_date === today) return res.status(400).json({ error: 'Бонус уже получен сегодня' });
  let newPetLevel = row.pet_level || 1;
  if (row.pet_last_login !== today) newPetLevel += 1;
  await db.execute({
    sql: `UPDATE profiles SET total_score = total_score + 100, currency = currency + 100, last_bonus_date = ?, pet_last_login = ?, pet_level = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
    args: [today, today, newPetLevel, req.user.uid]
  });
  const updatedRes = await db.execute({ sql: 'SELECT total_score, currency, pet_level FROM profiles WHERE user_id = ?', args: [req.user.uid] });
  res.json({ ok: true, bonus: 100, ...updatedRes.rows[0] });
});
module.exports = router;