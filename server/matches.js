const express = require('express');
const db = require('./db');
const { requireAuth } = require('./middleware');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const rows = (await db.execute(`
    SELECT m.id, m.game_type, m.status, m.max_players, m.created_at,
           (SELECT COUNT(*) FROM match_players WHERE match_id = m.id) as players_count
    FROM matches m
    WHERE m.status IN ('waiting','active')
    ORDER BY m.created_at DESC LIMIT 30
  `)).rows;
  res.json(rows);
});

router.get('/:id', requireAuth, async (req, res) => {
  const m = (await db.execute({ sql: 'SELECT * FROM matches WHERE id = ?', args: [req.params.id] })).rows[0];
  if (!m) return res.status(404).json({ error: 'Партия не найдена' });
  
  const players = (await db.execute({
    sql: `
      SELECT mp.user_id, mp.slot, mp.score, u.email, u.avatar
      FROM match_players mp JOIN users u ON u.id = mp.user_id
      WHERE mp.match_id = ?
    `,
    args: [m.id]
  })).rows;
  
  res.json({
    id: m.id, gameType: m.game_type, status: m.status,
    state: JSON.parse(m.state || '{}'),
    players: players.map(p => ({
      userId: p.user_id, slot: p.slot, score: p.score,
      email: p.email, avatarUrl: p.avatar ? `/api/avatar/${p.user_id}` : null
    })),
    me: req.user.uid
  });
});

router.post('/:id/action', requireAuth, async (req, res) => {
  const m = (await db.execute({ sql: 'SELECT * FROM matches WHERE id = ?', args: [req.params.id] })).rows[0];
  if (!m) return res.status(404).json({ error: 'Партия не найдена' });
  
  const players = (await db.execute({ sql: 'SELECT * FROM match_players WHERE match_id = ?', args: [m.id] })).rows;
  if (!players.find(p => p.user_id === req.user.uid)) {
    return res.status(403).json({ error: 'Вы не участник партии' });
  }
  
  const state = JSON.parse(m.state || '{}');
  const handlers = { tictactoe, teamquiz, words };
  const handler = handlers[m.game_type];
  if (!handler) return res.status(400).json({ error: 'Неизвестная игра' });

  const result = handler(state, players, req.user.uid, req.body || {});
  if (result.error) return res.status(400).json({ error: result.error });

  try {
    await db.execute({
      sql: 'UPDATE matches SET state = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      args: [JSON.stringify(state), result.status || m.status, m.id]
    });

    if (result.scores) {
      for (const [uid, score] of Object.entries(result.scores)) {
        await db.execute({
          sql: 'UPDATE match_players SET score = ? WHERE match_id = ? AND user_id = ?',
          args: [score, m.id, Number(uid)]
        });
        
        // Начисляем очки в профиль при завершении
        if (result.status === 'finished' && score > 0) {
          await db.execute({
            sql: 'UPDATE profiles SET total_score = total_score + ? WHERE user_id = ?',
            args: [score * 5, Number(uid)]
          });
        }
      }
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка при сохранении хода' });
  }
});

/* ---------- Крестики-нолики ---------- */
function tictactoe(state, players, uid, action) {
  if (players.length < 2) return { error: 'Ждём второго игрока' };
  const me = players.find(p => p.user_id === uid);
  const symbol = me.slot === 0 ? 'X' : 'O';
  if (state.turn !== symbol) return { error: 'Не ваш ход' };
  const { cell } = action;
  if (cell == null || cell < 0 || cell > 8 || state.board[cell]) return { error: 'Неверный ход' };
  
  state.board[cell] = symbol;
  const winner = checkTTT(state.board);
  
  if (winner) {
    state.winner = winner;
    const scores = {};
    if (winner !== 'draw') {
      const winnerPlayer = players.find(p => p.slot === (winner === 'X' ? 0 : 1));
      scores[winnerPlayer.user_id] = 1;
    }
    return { status: 'finished', scores };
  }
  
  state.turn = symbol === 'X' ? 'O' : 'X';
  return { status: 'active' };
}

function checkTTT(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a,c,d] of lines) if (b[a] && b[a]===b[c] && b[a]===b[d]) return b[a];
  return b.every(x => x) ? 'draw' : null;
}

/* ---------- Командная викторина ---------- */
function teamquiz(state, players, uid, action) {
  const { questionIdx, choice } = action;
  if (questionIdx !== state.current) return { error: 'Вопрос уже закрыт' };
  if (state.answers[uid]) return { error: 'Вы уже ответили' };
  
  state.answers[uid] = { choice, at: Date.now() };
  
  if (Object.keys(state.answers).length === players.length) {
    const q = state.questions[state.current];
    const correct = Object.entries(state.answers)
      .filter(([_, a]) => a.choice === q.correct)
      .sort((a, b) => a[1].at - b[1].at);
    
    state.scores = state.scores || {};
    correct.forEach(([u], i) => {
      state.scores[u] = (state.scores[u] || 0) + Math.max(10 - i * 3, 3);
    });
    
    state.current++;
    state.answers = {};
    state.startedAt = Date.now();
    
    if (state.current >= state.questions.length) {
      return { status: 'finished', scores: state.scores };
    }
  }
  return { status: 'active' };
}

/* ---------- Слова ---------- */
function words(state, players, uid, action) {
  if (Date.now() > state.roundEnd) return { error: 'Раунд окончен' };
  const { words: list } = action;
  if (!Array.isArray(list)) return { error: 'Неверный формат' };
  
  state.submissions[uid] = list.slice(0, 10);
  
  if (Object.keys(state.submissions).length === players.length) {
    const all = {};
    for (const [u, arr] of Object.entries(state.submissions)) {
      for (const w of arr) {
        const key = (w || '').trim().toLowerCase();
        if (!key || !key.startsWith(state.letter.toLowerCase())) continue;
        all[key] = (all[key] || 0) + 1;
      }
    }
    
    state.scores = state.scores || {};
    for (const [u, arr] of Object.entries(state.submissions)) {
      for (const w of arr) {
        const key = (w || '').trim().toLowerCase();
        if (!key || !key.startsWith(state.letter.toLowerCase())) continue;
        state.scores[u] = (state.scores[u] || 0) + (all[key] === 1 ? 2 : 1);
      }
    }
    return { status: 'finished', scores: state.scores };
  }
  return { status: 'active' };
}

module.exports = router;