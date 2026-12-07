/* ================================================================
   3 ОНЛАЙН-ИГРЫ (polling каждые 1.5 сек)
   ================================================================ */

let pollInterval = null;

function stopPolling() {
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
}

async function createMatch(gameType) {
  const res = await fetch('/api/matchmaking', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameType })
  });
  const data = await res.json();
  if (!res.ok) { showToast(data.error, 'error'); return null; }
  return data.matchId;
}

async function joinMatch(matchId) {
  const res = await fetch(`/api/matchmaking/${matchId}/join`, { method: 'POST' });
  return res.ok;
}

async function getMatchState(matchId) {
  const res = await fetch(`/api/matches/${matchId}`);
  return res.ok ? await res.json() : null;
}

async function sendAction(matchId, action) {
  const res = await fetch(`/api/matches/${matchId}/action`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action)
  });
  const data = await res.json();
  if (!res.ok) showToast(data.error, 'error');
  return data;
}

function startPolling(matchId, callback) {
  stopPolling();
  pollInterval = setInterval(async () => {
    const m = await getMatchState(matchId);
    if (m) callback(m);
  }, 1500);
}

/* ---------- КРЕСТИКИ-НОЛИКИ ---------- */
GAME_STARTERS.tictactoe = async function() {
  markPlayed('tictactoe');
  const matchId = await createMatch('tictactoe');
  if (!matchId) { openScreen('menu'); return; }
  $('ttt-status').textContent = 'Ожидание второго игрока...';
  $('ttt-result').classList.add('hidden');
  renderTTT(null, matchId);

  startPolling(matchId, m => {
    renderTTT(m, matchId);
    if (m.status === 'finished') {
      stopPolling();
      const myScore = m.players.find(p => p.userId === m.me)?.score || 0;
      const oppScore = m.players.find(p => p.userId !== m.me)?.score || 0;
      $('ttt-result').classList.remove('hidden');
      $('ttt-result-text').textContent =
        myScore > oppScore ? '🏆 Победа!' :
        myScore < oppScore ? '😢 Поражение' : '🤝 Ничья';
      if (myScore > oppScore) { fireConfetti(); Sound.win(); unlockAchievement('tictactoe_win'); }
    }
  });

  return () => { stopPolling(); };
};

function renderTTT(m, matchId) {
  const board = $('ttt-board');
  if (!m) { board.innerHTML = ''; return; }
  const me = m.players.find(p => p.userId === m.me);
  const symbol = me ? (me.slot === 0 ? 'X' : 'O') : '?';
  $('ttt-me').textContent = symbol;
  $('ttt-turn').textContent = m.state.turn || '-';
  const myTurn = m.status === 'active' && m.state.turn === symbol;

  board.innerHTML = '';
  (m.state.board || new Array(9).fill(null)).forEach((v, i) => {
    const cell = document.createElement('div');
    cell.className = 'ttt-cell' + (v ? ' filled ' + v.toLowerCase() : '');
    cell.textContent = v || '';
    if (myTurn && !v) cell.onclick = () => sendAction(matchId, { cell: i });
    board.appendChild(cell);
  });

  if (m.status === 'waiting') {
    $('ttt-status').textContent = `Ожидание игроков (${m.players.length}/2)...`;
  } else if (m.status === 'active') {
    $('ttt-status').textContent = myTurn ? '🎯 Ваш ход' : `Ход ${m.state.turn}`;
  }
}

/* ---------- КОМАНДНАЯ ВИКТОРИНА ---------- */
GAME_STARTERS.teamquiz = async function() {
  markPlayed('teamquiz');
  const matchId = await createMatch('teamquiz');
  if (!matchId) { openScreen('menu'); return; }
  $('tq-status').textContent = 'Ожидание игроков (минимум 2)...';
  $('tq-result').classList.add('hidden');
  renderTeamQuiz(null, matchId);

  startPolling(matchId, m => {
    renderTeamQuiz(m, matchId);
    if (m.status === 'finished') {
      stopPolling();
      $('tq-result').classList.remove('hidden');
      const box = $('tq-scores');
      box.innerHTML = m.players
        .sort((a, b) => b.score - a.score)
        .map((p, i) => `<p>#${i + 1} ${p.email} — <b>${p.score}</b></p>`)
        .join('');
      fireConfetti(); Sound.win();
      const myScore = m.players.find(p => p.userId === m.me)?.score || 0;
      const maxScore = Math.max(...m.players.map(p => p.score));
      if (myScore === maxScore && myScore > 0) unlockAchievement('teamquiz_win');
    }
  });

  return () => { stopPolling(); };
};

function renderTeamQuiz(m, matchId) {
  if (!m) return;
  $('tq-count').textContent = m.players.length;
  const box = $('tq-content');

  if (m.status === 'waiting') {
    $('tq-qnum').textContent = '0';
    $('tq-status').textContent = `Ожидание игроков (${m.players.length})...`;
    box.innerHTML = '<p class="hint">Ждём ещё игроков. Откройте сайт в другом окне и войдите под другим аккаунтом.</p>';
    return;
  }

  const s = m.state;
  const total = s.questions?.length || 0;
  if (s.current >= total) { box.innerHTML = ''; return; }

  $('tq-qnum').textContent = `${s.current + 1}/${total}`;
  $('tq-status').textContent = `Ответили: ${Object.keys(s.answers || {}).length} из ${m.players.length}`;

  const q = s.questions[s.current];
  const iAnswered = s.answers && s.answers[m.me];
  box.innerHTML = `
    <div class="quiz-box">
      <h2>${q.q}</h2>
      <div class="answers">
        ${q.a.map((text, i) => `
          <button class="answer-btn" data-i="${i}" ${iAnswered ? 'disabled' : ''}>
            ${text}
          </button>
        `).join('')}
      </div>
    </div>
  `;
  if (!iAnswered) {
    box.querySelectorAll('.answer-btn').forEach(btn => {
      btn.onclick = async () => {
        await sendAction(matchId, { questionIdx: s.current, choice: Number(btn.dataset.i) });
        box.querySelectorAll('.answer-btn').forEach(b => b.disabled = true);
      };
    });
  }
}

/* ---------- СЛОВА ---------- */
GAME_STARTERS.words = async function() {
  markPlayed('words');
  const matchId = await createMatch('words');
  if (!matchId) { openScreen('menu'); return; }
  $('words-status').textContent = 'Ожидание игроков (минимум 2)...';
  $('words-result').classList.add('hidden');
  let timerInterval = null;
  renderWords(null, matchId);

  startPolling(matchId, m => {
    renderWords(m, matchId);
    if (m.status === 'active' && !timerInterval) {
      timerInterval = setInterval(() => {
        const left = Math.max(0, Math.ceil((m.state.roundEnd - Date.now()) / 1000));
        $('words-timer').textContent = left;
      }, 250);
    }
    if (m.status === 'finished') {
      stopPolling();
      if (timerInterval) clearInterval(timerInterval);
      $('words-result').classList.remove('hidden');
      const box = $('words-scores');
      box.innerHTML = m.players
        .sort((a, b) => b.score - a.score)
        .map((p, i) => `<p>#${i + 1} ${p.email} — <b>${p.score}</b></p>`)
        .join('');
      fireConfetti(); Sound.win();
      const myScore = m.players.find(p => p.userId === m.me)?.score || 0;
      const maxScore = Math.max(...m.players.map(p => p.score));
      if (myScore === maxScore && myScore > 0) unlockAchievement('words_master');
    }
  });

  return () => { stopPolling(); if (timerInterval) clearInterval(timerInterval); };
};

function renderWords(m, matchId) {
  if (!m) return;
  $('words-count').textContent = m.players.length;
  const box = $('words-content');
  if (m.status === 'waiting') {
    $('words-status').textContent = `Ожидание игроков (${m.players.length})...`;
    box.innerHTML = '<p class="hint">Откройте сайт в другом окне и войдите под другим аккаунтом.</p>';
    return;
  }
  const s = m.state;
  const submitted = s.submissions?.[m.me];
  $('words-status').textContent = submitted
    ? 'Ждём остальных игроков...'
    : `Буква: ${s.letter}. Введите слова через запятую`;

  if (!submitted) {
    box.innerHTML = `
      <div class="quiz-box">
        <input type="text" id="words-input" class="input-text"
               placeholder="слово1, слово2, слово3" style="width:100%">
        <button class="restart" id="words-submit" style="margin-top:12px;width:100%">Отправить</button>
      </div>
    `;
    $('words-submit').onclick = async () => {
      const raw = $('words-input').value;
      const words = raw.split(',').map(w => w.trim()).filter(Boolean);
      if (!words.length) return;
      await sendAction(matchId, { words });
    };
  } else {
    box.innerHTML = '';
  }
}