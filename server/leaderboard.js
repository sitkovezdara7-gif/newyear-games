const express = require('express');
const db = require('./db');
const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.email, u.avatar, p.total_score, p.achievements
    FROM users u JOIN profiles p ON p.user_id = u.id
    ORDER BY p.total_score DESC LIMIT 10
  `).all();
  res.json(rows.map((r, i) => ({
    rank: i + 1,
    userId: r.id,
    email: r.email,
    avatarUrl: r.avatar ? `/api/avatar/${r.id}` : null,
    totalScore: r.total_score,
    achievementsCount: JSON.parse(r.achievements || '[]').length
  })));
});

module.exports = router;