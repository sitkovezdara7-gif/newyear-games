require('dotenv').config?.();
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const config = require('./server/config');

const authRouter = require('./server/auth');
const profileRouter = require('./server/profile');
const avatarRouter = require('./server/avatar');
const teamsRouter = require('./server/teams');
const leaderboardRouter = require('./server/leaderboard');
const matchesRouter = require('./server/matches');
const matchmakingRouter = require('./server/matchmaking');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// API
app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/avatar', avatarRouter);
app.use('/api/teams', teamsRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/matches', matchesRouter);
app.use('/api/matchmaking', matchmakingRouter);

// Статика
const PUBLIC_DIR = path.join(__dirname, 'public');
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// SPA fallback (кроме /api)
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`🎄 Сервер доступен на порту ${config.PORT}`);
});