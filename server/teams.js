const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const { requireAuth } = require('./middleware');
const router = express.Router();
const genCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();

router.get('/', async (req, res) => {
  const rows = (await db.execute(`SELECT t.id, t.name, t.invite_code, t.owner_id, (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as members_count FROM teams t ORDER BY members_count DESC LIMIT 50`)).rows;
  res.json(rows);
});

router.get('/my', requireAuth, async (req, res) => {
  const row = (await db.execute({ sql: 'SELECT t.* FROM teams t JOIN team_members tm ON tm.team_id = t.id WHERE tm.user_id = ?', args: [req.user.uid] })).rows[0];
  if (!row) return res.json(null);
  const members = (await db.execute({ sql: 'SELECT u.id, u.email, u.avatar, tm.role FROM team_members tm JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ? ORDER BY tm.joined_at', args: [row.id] })).rows;
  res.json({ ...row, members });
});

router.post('/', requireAuth, async (req, res) => {
  const { name } = req.body || {};
  if (!name || name.trim().length < 3) return res.status(400).json({ error: 'Название минимум 3 символа' });
  const existing = (await db.execute({ sql: 'SELECT 1 FROM team_members WHERE user_id = ?', args: [req.user.uid] })).rows[0];
  if (existing) return res.status(400).json({ error: 'Вы уже в команде' });
  try {
    const code = genCode();
    const info = await db.execute({ sql: 'INSERT INTO teams (name, invite_code, owner_id) VALUES (?, ?, ?)', args: [name.trim(), code, req.user.uid] });
    await db.execute({ sql: 'INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)', args: [Number(info.lastInsertRowid), req.user.uid, 'owner'] });
    res.json({ ok: true, teamId: Number(info.lastInsertRowid), inviteCode: code });
  } catch (e) { res.status(409).json({ error: 'Имя уже занято' }); }
});

router.post('/join', requireAuth, async (req, res) => {
  const { code } = req.body || {};
  const team = (await db.execute({ sql: 'SELECT id FROM teams WHERE invite_code = ?', args: [(code || '').toUpperCase()] })).rows[0];
  if (!team) return res.status(404).json({ error: 'Команда не найдена' });
  const existing = (await db.execute({ sql: 'SELECT 1 FROM team_members WHERE user_id = ?', args: [req.user.uid] })).rows[0];
  if (existing) return res.status(400).json({ error: 'Вы уже в команде' });
  await db.execute({ sql: 'INSERT INTO team_members (team_id, user_id) VALUES (?, ?)', args: [team.id, req.user.uid] });
  res.json({ ok: true });
});

router.post('/leave', requireAuth, async (req, res) => {
  const member = (await db.execute({ sql: 'SELECT team_id, role FROM team_members WHERE user_id = ?', args: [req.user.uid] })).rows[0];
  if (!member) return res.status(400).json({ error: 'Вы не в команде' });
  await db.execute({ sql: 'DELETE FROM team_members WHERE user_id = ?', args: [req.user.uid] });
  if (member.role === 'owner') {
    const next = (await db.execute({ sql: 'SELECT user_id FROM team_members WHERE team_id = ? LIMIT 1', args: [member.team_id] })).rows[0];
    if (next) {
      await db.execute({ sql: 'UPDATE team_members SET role = ? WHERE user_id = ?', args: ['owner', next.user_id] });
      await db.execute({ sql: 'UPDATE teams SET owner_id = ? WHERE id = ?', args: [next.user_id, member.team_id] });
    } else { await db.execute({ sql: 'DELETE FROM teams WHERE id = ?', args: [member.team_id] }); }
  }
  res.json({ ok: true });
});
module.exports = router;