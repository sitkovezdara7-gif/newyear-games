const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const { requireAuth } = require('./middleware');

const router = express.Router();
const genCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.invite_code, t.owner_id,
           (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as members_count
    FROM teams t ORDER BY members_count DESC, t.created_at DESC LIMIT 50
  `).all();
  res.json(rows);
});

router.get('/my', requireAuth, (req, res) => {
  const row = db.prepare(`
    SELECT t.* FROM teams t
    JOIN team_members tm ON tm.team_id = t.id
    WHERE tm.user_id = ?
  `).get(req.user.uid);
  if (!row) return res.json(null);
  const members = db.prepare(`
    SELECT u.id, u.email, u.avatar, tm.role
    FROM team_members tm JOIN users u ON u.id = tm.user_id
    WHERE tm.team_id = ? ORDER BY tm.joined_at
  `).all(row.id);
  res.json({ ...row, members });
});

router.post('/', requireAuth, (req, res) => {
  const { name } = req.body || {};
  if (!name || name.trim().length < 3) {
    return res.status(400).json({ error: 'Название минимум 3 символа' });
  }
  if (db.prepare('SELECT 1 FROM team_members WHERE user_id = ?').get(req.user.uid)) {
    return res.status(400).json({ error: 'Вы уже в команде' });
  }
  try {
    const code = genCode();
    const info = db.prepare('INSERT INTO teams (name, invite_code, owner_id) VALUES (?, ?, ?)')
      .run(name.trim(), code, req.user.uid);
    db.prepare('INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)')
      .run(info.lastInsertRowid, req.user.uid, 'owner');
    res.json({ ok: true, teamId: info.lastInsertRowid, inviteCode: code });
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Имя уже занято' });
    }
    res.status(500).json({ error: 'Ошибка' });
  }
});

router.post('/join', requireAuth, (req, res) => {
  const { code } = req.body || {};
  const team = db.prepare('SELECT id FROM teams WHERE invite_code = ?')
    .get((code || '').toUpperCase());
  if (!team) return res.status(404).json({ error: 'Команда не найдена' });
  if (db.prepare('SELECT 1 FROM team_members WHERE user_id = ?').get(req.user.uid)) {
    return res.status(400).json({ error: 'Вы уже в команде' });
  }
  db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(team.id, req.user.uid);
  res.json({ ok: true });
});

router.post('/leave', requireAuth, (req, res) => {
  const member = db.prepare('SELECT team_id, role FROM team_members WHERE user_id = ?').get(req.user.uid);
  if (!member) return res.status(400).json({ error: 'Вы не в команде' });
  db.prepare('DELETE FROM team_members WHERE user_id = ?').run(req.user.uid);
  if (member.role === 'owner') {
    const next = db.prepare('SELECT user_id FROM team_members WHERE team_id = ? LIMIT 1').get(member.team_id);
    if (next) {
      db.prepare('UPDATE team_members SET role = ? WHERE user_id = ?').run('owner', next.user_id);
      db.prepare('UPDATE teams SET owner_id = ? WHERE id = ?').run(next.user_id, member.team_id);
    } else {
      db.prepare('DELETE FROM teams WHERE id = ?').run(member.team_id);
    }
  }
  res.json({ ok: true });
});

router.get('/search-users', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  if (q.length < 2) return res.json([]);
  const rows = db.prepare(`
    SELECT u.id, u.email, u.avatar, t.name as team_name
    FROM users u
    LEFT JOIN team_members tm ON tm.user_id = u.id
    LEFT JOIN teams t ON t.id = tm.team_id
    WHERE LOWER(u.email) LIKE ? OR LOWER(t.name) LIKE ?
    LIMIT 20
  `).all(`%${q}%`, `%${q}%`);
  res.json(rows.map(r => ({
    userId: r.id, email: r.email,
    avatarUrl: r.avatar ? `/api/avatar/${r.id}` : null,
    teamName: r.team_name
  })));
});

module.exports = router;