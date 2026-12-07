const express = require('express');
const db = require('./db');
const { requireAuth } = require('./middleware');

const router = express.Router();

const CONFIGS = {
  tictactoe: { max: 2, init: () => ({ board: Array(9).fill(null), turn: 'X', winner: null }) },
  teamquiz: {
    max: 8,
    init: () => ({
      questions: [
        { q: 'Столица России?', a: ['Москва','СПб','Казань','Сочи'], correct: 0 },
        { q: '2+2*2?', a: ['8','6','4','2'], correct: 1 },
        { q: 'Сколько цветов в радуге?', a: ['5','6','7','8'], correct: 2 },
        { q: 'Год основания Москвы?', a: ['1147','1000','1200','1300'], correct: 0 },
        { q: 'Самая длинная река?', a: ['Амазонка','Нил','Янцзы','Волга'], correct: 0 }
      ],
      current: 0, answers: {}, scores: {}, startedAt: Date.now()
    })
  },
  words: {
    max: 6,
    init: () => ({
      letter: ['П','К','С','М','Б'][Math.floor(Math.random()*5)],
      roundEnd: Date.now() + 60000,
      submissions: {}, scores: {}
    })
  }
};

router.post('/', requireAuth, async (req, res) => {
  const { gameType } = req.body || {};
  const cfg = CONFIGS[gameType];
  if (!cfg) return res.status(400).json({ error: 'Неизвестная игра' });
  
  try {
    const info = await db.execute({
      sql: `INSERT INTO matches (game_type, host_id, status, state, max_players) VALUES (?, ?, 'waiting', ?, ?)`,
      args: [gameType, req.user.uid, JSON.stringify(cfg.init()), cfg.max]
    });
    const matchId = Number(info.lastInsertRowid);
    
    await db.execute({
      sql: 'INSERT INTO match_players (match_id, user_id, slot) VALUES (?, ?, 0)',
      args: [matchId, req.user.uid]
    });
    
    res.json({ ok: true, matchId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка при создании партии' });
  }
});

router.post('/:id/join', requireAuth, async (req, res) => {
  const m = (await db.execute({ sql: 'SELECT * FROM matches WHERE id = ?', args: [req.params.id] })).rows[0];
  if (!m) return res.status(404).json({ error: 'Партия не найдена' });
  if (m.status === 'finished') return res.status(400).json({ error: 'Партия окончена' });
  
  const already = (await db.execute({ sql: 'SELECT 1 FROM match_players WHERE match_id = ? AND user_id = ?', args: [m.id, req.user.uid] })).rows[0];
  if (already) return res.json({ ok: true });
  
  const players = (await db.execute({ sql: 'SELECT * FROM match_players WHERE match_id = ?', args: [m.id] })).rows;
  if (players.length >= m.max_players) return res.status(400).json({ error: 'Партия заполнена' });
  
  const slot = Math.max(...players.map(p => p.slot)) + 1;
  
  try {
    await db.execute({
      sql: 'INSERT INTO match_players (match_id, user_id, slot) VALUES (?, ?, ?)',
      args: [m.id, req.user.uid, slot]
    });
    
    if (players.length + 1 >= m.max_players) {
      await db.execute({
        sql: "UPDATE matches SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        args: [m.id]
      });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка при подключении к партии' });
  }
});

module.exports = router;