/* ============ УТИЛИТЫ ============ */
const $ = id => document.getElementById(id);
const SAVE_KEY = 'ny_games_v6';
const DEFAULT_SAVE = {
  username: 'Гость',
  totalScore: 0, currency: 0, achievements: [], gamesPlayed: [],
  records: {}, settings: { sound: true, theme: 'dark' },
  pet_level: 1, pet_last_login: null, active_skin: '⛄',
  lastDailyBonus: null
};
const ONLINE_GAMES = ['tictactoe', 'teamquiz', 'words'];

let currentUser = null;
let syncTimer = null;

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    return raw ? { ...DEFAULT_SAVE, ...raw } : structuredClone(DEFAULT_SAVE);
  } catch { return structuredClone(DEFAULT_SAVE); }
}
function writeSave(s) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  maybeSyncToServer();
}
function updateSave(fn) { const s = loadSave(); fn(s); writeSave(s); return s; }

/* ============ СИНХРОНИЗАЦИЯ С СЕРВЕРОМ ============ */
function maybeSyncToServer() {
  if (!currentUser) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncToServer, 800);
}
async function syncToServer() {
  if (!currentUser) return;
  const s = loadSave();
  try {
    await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: s.username,
        total_score: s.totalScore,
        achievements: s.achievements,
        last_bonus_date: s.lastDailyBonus,
        currency: s.currency,
        active_skin: s.active_skin
      })
    });
  } catch (e) { console.warn('sync failed', e); }
}
async function syncFromServer() {
  if (!currentUser) return;
  try {
    const res = await fetch('/api/profile');
    if (!res.ok) return;
    const data = await res.json();
    updateSave(s => {
      s.username = data.username || s.username;
      s.totalScore = Math.max(s.totalScore || 0, data.total_score || 0);
      s.currency = Math.max(s.currency || 0, data.currency || 0);
      s.pet_level = Math.max(s.pet_level || 1, data.pet_level || 1);
      s.pet_last_login = data.pet_last_login || s.pet_last_login;
      s.active_skin = data.active_skin || s.active_skin;
      
      const merged = new Set([...(s.achievements || []), ...(data.achievements || [])]);
      s.achievements = Array.from(merged);
      s.lastDailyBonus = data.last_bonus_date || s.lastDailyBonus;
    });
    updatePlayerBar();
    await syncToServer();
  } catch (e) { console.warn(e); }
}

/* ============ ЗВУК ============ */
const Sound = {
  ctx: null, enabled: true,
  init() { if (!this.ctx) try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.enabled = false; } },
  play(f, d = .1, t = 'sine', v = .08) {
    if (!this.enabled) return; this.init(); if (!this.ctx) return;
    const n = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = t; o.frequency.value = f;
    g.gain.setValueAtTime(v, n);
    g.gain.exponentialRampToValueAtTime(.001, n + d);
    o.connect(g).connect(this.ctx.destination); o.start(n); o.stop(n + d);
  },
  coin() { this.play(880, .06); this.play(1320, .06); },
  click() { this.play(600, .05, 'square', .05); },
  wrong() { this.play(180, .25, 'sawtooth'); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.play(f, .2), i * 100)); },
  unlock() { [784, 1047, 1319].forEach((f, i) => setTimeout(() => this.play(f, .18, 'triangle'), i * 80)); }
};

/* ============ КОНФЕТТИ ============ */
function fireConfetti(duration = 2000) {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;';
  c.width = innerWidth; c.height = innerHeight;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const colors = ['#ffd54a', '#ff5b5b', '#6dd3ff', '#4caf50', '#e91e63', '#fff'];
  const parts = Array.from({ length: 140 }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * 100,
    vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 4,
    s: 4 + Math.random() * 6, color: colors[(Math.random() * colors.length) | 0],
    rot: Math.random() * 360, vr: (Math.random() - .5) * 12
  }));
  const start = performance.now();
  (function frame(t) {
    if (t - start > duration) { c.remove(); return; }
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += .12; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillStyle = p.color; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore();
    }
    requestAnimationFrame(frame);
  })(start);
}

/* ============ ТОСТЫ ============ */
function showToast(msg, type = 'info') {
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg;
  const toasts = $('toasts');
  if (toasts) {
    toasts.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 350); }, 2800);
  }
}

/* ============ ДОСТИЖЕНИЯ ============ */
const ACHIEVEMENTS = [
  { id: 'first_game', t: 'Первые шаги', d: 'Сыграйте в любую игру', i: '🎮' },
  { id: 'all_games', t: 'Коллекционер', d: 'Сыграйте во все 8 офлайн-игр', i: '🏆' },
  { id: 'catch_50', t: 'Снеговик-профи', d: '50 очков в «Спаси Ёлку»', i: '⛄' },
  { id: 'catch_100', t: 'Мастер Ёлки', d: '100 очков в «Спаси Ёлку»', i: '🎄' },
  { id: 'shooter_30', t: 'Меткий глаз', d: '30 снежинок в Тире', i: '❄️' },
  { id: 'shooter_50', t: 'Снайпер', d: '50 снежинок в Тире', i: '🎯' },
  { id: 'memory_perfect', t: 'Суперпамять', d: 'Memory за 8 ходов', i: '🧠' },
  { id: 'g2048_1024', t: 'Тысяча', d: 'Плитка 1024', i: '🔢' },
  { id: 'g2048_2048', t: 'Победитель', d: 'Плитка 2048', i: '🎉' },
  { id: 'snake_10', t: 'Змейка', d: '10 очков', i: '🐍' },
  { id: 'snake_30', t: 'Анаконда', d: '30 очков', i: '🐲' },
  { id: 'flappy_10', t: 'Полёт', d: '10 в Flappy', i: '🦌' },
  { id: 'flappy_20', t: 'Ас', d: '20 в Flappy', i: '✈️' },
  { id: 'puzzle15_solved', t: 'Головолом', d: 'Соберите пятнашки', i: '🧩' },
  { id: 'simon_10', t: 'Ритм', d: '10 уровень Simon', i: '🎨' },
  { id: 'tictactoe_win', t: 'Стратег', d: 'Победа в крестиках-ноликах', i: '❌⭕' },
  { id: 'teamquiz_win', t: 'Эрудит', d: 'Победа в командной викторине', i: '🎅' },
  { id: 'words_master', t: 'Мастер слов', d: 'Победа в Словах', i: '📝' },
  { id: 'team_create', t: 'Капитан', d: 'Создайте команду', i: '👥' },
  { id: 'avatar_set', t: 'Со своим лицом', d: 'Загрузите аватарку', i: '🖼️' },
  { id: 'daily_bonus', t: 'Бонус', d: 'Заберите ежедневный бонус', i: '🎁' },
  { id: 'konami', t: 'Konami', d: 'Найдите секретный код', i: '🕹️' }
];

function hasAch(id) { return loadSave().achievements.includes(id); }
function unlockAchievement(id) {
  const s = loadSave();
  if (s.achievements.includes(id)) return;
  s.achievements.push(id); writeSave(s);
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (a) { showToast(`${a.i} ${a.t}`, 'success'); Sound.unlock(); updatePlayerBar(); }
}

/* ============ ИГРОК ============ */
function getLevel(total) { return Math.floor(Math.sqrt(total / 50)) + 1; }
function getActiveSkin() { return loadSave().active_skin || '⛄'; }

function addScore(n) {
  const coins = Math.floor(n / 2);
  updateSave(s => { s.totalScore += n; s.currency = (s.currency || 0) + coins; });
  if (coins > 0) showToast(`🪙 +${coins} монет`, 'success');
  updatePlayerBar();
}

function updatePlayerBar() {
  const s = loadSave();
  const el1 = $('player-level'); if (el1) el1.textContent = getLevel(s.totalScore);
  const el2 = $('player-score'); if (el2) el2.textContent = s.totalScore;
  const el3 = $('player-ach'); if (el3) el3.textContent = s.achievements.length;
  const el4 = $('player-ach-total'); if (el4) el4.textContent = ACHIEVEMENTS.length;
  
  const cur = $('user-currency'); if (cur) cur.textContent = s.currency || 0;
  const petLvl = $('pet-lvl'); if (petLvl) petLvl.textContent = s.pet_level || 1;
  
  const petAv = $('pet-avatar');
  if (petAv) {
    const lvl = s.pet_level || 1;
    if (lvl < 3) petAv.textContent = '🥚';
    else if (lvl < 6) petAv.textContent = '🐣';
    else if (lvl < 10) petAv.textContent = '🐥';
    else if (lvl < 15) petAv.textContent = '🐧';
    else petAv.textContent = '🦅';
  }
  
  updateSidebar();
}

/* ============ МАГАЗИН ПИТОМЦА ============ */
function buyPetItem(type, cost, lvlAdd) {
  const s = loadSave();
  if ((s.currency || 0) < cost) {
    showToast('Недостаточно монет!', 'error');
    Sound.wrong();
    return;
  }
  updateSave(x => {
    x.currency -= cost;
    x.pet_level = (x.pet_level || 1) + lvlAdd;
  });
  showToast(`Куплено! Питомец вырос на ${lvlAdd} ур.`, 'success');
  Sound.win();
  updatePlayerBar();
  const shopCur = $('shop-currency');
  if (shopCur) shopCur.textContent = loadSave().currency || 0;
}
window.buyPetItem = buyPetItem;

/* ============ РЕКОРДЫ ============ */
const GAME_LABELS = {
  catch: '⛄ Ёлка', shooter: '❄️ Тир', memory: '🧠 Memory',
  g2048: '🔢 2048', snake: '🐍 Змейка', flappy: '🦌 Flappy',
  puzzle15: '🧩 Пятнашки', simon: '🎨 Simon'
};
const ALL_GAMES = Object.keys(GAME_LABELS);

function addRecord(game, score, meta = {}) {
  const s = loadSave();
  const list = s.records[game] || [];
  list.push({ score, date: new Date().toISOString(), ...meta });
  list.sort((a, b) => b.score - a.score);
  s.records[game] = list.slice(0, 10);
  writeSave(s);
}
function getBest(game) {
  const l = loadSave().records[game] || [];
  return l.length ? l[0].score : 0;
}
function markPlayed(game) {
  updateSave(s => { if (!s.gamesPlayed.includes(game)) s.gamesPlayed.push(game); });
  if (!hasAch('first_game')) unlockAchievement('first_game');
  if (loadSave().gamesPlayed.length === ALL_GAMES.length) unlockAchievement('all_games');
}

/* ============ COUNTDOWN ============ */
function tickCountdown() {
  const now = new Date();
  const target = new Date(now.getFullYear() + 1, 0, 1);
  const sec = Math.max(0, Math.floor((target - now) / 1000));
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('cd-days', Math.floor(sec / 86400));
  set('cd-hours', Math.floor(sec % 86400 / 3600));
  set('cd-minutes', Math.floor(sec % 3600 / 60));
  set('cd-seconds', sec % 60);
}
setInterval(tickCountdown, 1000);

/* ============ НАВИГАЦИЯ ============ */
let currentCleanup = null;
function openScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = $(id); if (el) el.classList.add('active');
  window.scrollTo(0, 0);
}
function backToMenu() {
  if (currentCleanup) { try { currentCleanup(); } catch {} currentCleanup = null; }
  openScreen('menu');
}

const GAME_STARTERS = {};
document.querySelectorAll('.game-card').forEach(card => {
  card.addEventListener('click', async () => {
    const g = card.dataset.game;
    if (!g) return;
    if (ONLINE_GAMES.includes(g) && !currentUser) {
      showToast('Войдите, чтобы играть онлайн', 'error');
      openAuthModal('login');
      return;
    }
    if (currentCleanup) { try { currentCleanup(); } catch {} currentCleanup = null; }
    openScreen(g + '-screen');
    const starter = GAME_STARTERS[g];
    if (starter) {
      const cleanup = await starter();
      currentCleanup = typeof cleanup === 'function' ? cleanup : null;
    }
  });
});
document.querySelectorAll('.back').forEach(b => b.addEventListener('click', backToMenu));

/* ============ ТЕМА И НАСТРОЙКИ ============ */
function applyTheme(t) {
  document.body.setAttribute('data-theme', t);
}

function initSettings() {
  const s = loadSave();
  
  const themeSel = $('opt-theme');
  if (themeSel) {
    themeSel.value = s.settings.theme;
    themeSel.onchange = e => {
      const th = e.target.value;
      updateSave(x => { x.settings.theme = th; });
      applyTheme(th);
    };
  }
  applyTheme(s.settings.theme);

  const skinSel = $('opt-skin');
  if (skinSel) {
    skinSel.value = s.active_skin || '⛄';
    skinSel.onchange = e => {
      updateSave(x => { x.active_skin = e.target.value; });
      showToast('Персонаж изменён', 'success');
    };
  }

  const userInp = $('opt-username');
  if (userInp) {
    userInp.value = s.username || 'Гость';
    $('btn-save-username').onclick = () => {
      const newName = userInp.value.trim();
      if (newName) {
        updateSave(x => { x.username = newName; });
        showToast('Имя сохранено', 'success');
        updateSidebar();
      }
    };
  }

  const snd = $('opt-sound');
  if (snd) {
    snd.checked = s.settings.sound;
    snd.onchange = e => {
      updateSave(x => { x.settings.sound = e.target.checked; });
      Sound.enabled = e.target.checked;
      if (e.target.checked) Sound.coin();
    };
  }
  Sound.enabled = s.settings.sound;
  
  const resetBtn = $('btn-reset');
  if (resetBtn) {
    resetBtn.onclick = () => {
      if (confirm('Удалить локальный прогресс? Серверный останется.')) {
        localStorage.removeItem(SAVE_KEY);
        showToast('Локальный прогресс сброшен', 'success');
        updatePlayerBar();
      }
    };
  }
  initAvatar();
}

/* ============ БОНУС / ПИТОМЕЦ ============ */
async function claimDaily() {
  if (currentUser) {
    try {
      const res = await fetch('/api/profile/claim-bonus', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) { showToast(data.error || 'Ошибка', 'error'); Sound.wrong(); return; }
      await syncFromServer();
      showToast('🎁 +100 очков и монет! Питомец подрос!', 'success');
      Sound.win(); fireConfetti();
      unlockAchievement('daily_bonus');
    } catch { showToast('Ошибка сети', 'error'); }
    return;
  }
  const today = new Date().toDateString();
  const s = loadSave();
  if (s.lastDailyBonus === today) {
    showToast('Бонус уже получен. Приходите завтра!', 'error');
    Sound.wrong(); return;
  }
  
  let newPetLevel = s.pet_level || 1;
  if (s.pet_last_login !== today) {
    newPetLevel += 1;
  }

  updateSave(x => { 
    x.lastDailyBonus = today; 
    x.pet_last_login = today;
    x.pet_level = newPetLevel;
    x.totalScore += 100; 
    x.currency = (x.currency || 0) + 100;
  });
  showToast('🎁 +100 очков и монет!', 'success');
  Sound.win(); fireConfetti(); updatePlayerBar();
  unlockAchievement('daily_bonus');
}

/* ============ ШЕРИНГ ============ */
async function shareGame() {
  const s = loadSave();
  const text = `🎄 Новогодние игры! Уровень ${getLevel(s.totalScore)}, ${s.totalScore} очков. А ты?`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Новогодние игры', text, url: location.href }); } catch {}
  } else {
    try { await navigator.clipboard.writeText(text + ' ' + location.href); showToast('Скопировано!', 'success'); }
    catch { showToast('Не удалось скопировать', 'error'); }
  }
}

/* ============ KONAMI ============ */
const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
let konamiPos = 0;
window.addEventListener('keydown', e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === KONAMI[konamiPos]) {
    konamiPos++;
    if (konamiPos === KONAMI.length) {
      konamiPos = 0;
      unlockAchievement('konami');
      fireConfetti(3000); addScore(100);
      showToast('🕹️ +100 очков', 'success'); Sound.win();
    }
  } else konamiPos = 0;
});

/* ============ AUTH ============ */
let authMode = 'login';
function openAuthModal(mode) {
  authMode = mode;
  const title = $('auth-title'); if (title) title.textContent = mode === 'login' ? 'Вход' : 'Регистрация';
  const submit = $('auth-submit'); if (submit) submit.textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
  const tglText = $('auth-toggle-text'); if (tglText) tglText.textContent = mode === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?';
  const tglLink = $('auth-toggle-link'); if (tglLink) tglLink.textContent = mode === 'login' ? 'Регистрация' : 'Вход';
  const err = $('auth-error'); if (err) err.textContent = '';
  const em = $('auth-email'); if (em) em.value = '';
  const pw = $('auth-password'); if (pw) pw.value = '';
  
  const uname = $('auth-username');
  if (uname) {
    if (mode === 'register') uname.style.display = 'block';
    else uname.style.display = 'none';
    uname.value = '';
  }

  const modal = $('auth-modal'); if (modal) modal.classList.remove('hidden');
}

async function initAuth() {
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      currentUser = await res.json();
      await syncFromServer();
    }
  } catch {}
  updateSidebar();

  const closeBtn = $('auth-close'); if (closeBtn) closeBtn.onclick = () => $('auth-modal').classList.add('hidden');
  const tglLink = $('auth-toggle-link');
  if (tglLink) {
    tglLink.onclick = e => {
      e.preventDefault();
      openAuthModal(authMode === 'login' ? 'register' : 'login');
    };
  }
  
  const form = $('auth-form');
  if (form) {
    form.onsubmit = async e => {
      e.preventDefault();
      const username = $('auth-username') ? $('auth-username').value.trim() : '';
      const email = $('auth-email').value.trim();
      const password = $('auth-password').value;
      const errEl = $('auth-error');
      errEl.textContent = '';
      try {
        const res = await fetch(`/api/auth/${authMode}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, username })
        });
        const data = await res.json();
        if (!res.ok) { errEl.textContent = data.error || 'Ошибка'; return; }
        currentUser = { uid: data.uid, email: data.email, username: data.username };
        $('auth-modal').classList.add('hidden');
        await syncFromServer();
        updateSidebar();
        showToast(authMode === 'login' ? 'С возвращением!' : 'Добро пожаловать!', 'success');
        Sound.win();
      } catch { errEl.textContent = 'Ошибка сети'; }
    };
  }
}

/* ============ АВАТАРКА ============ */
function initAvatar() {
  if (!currentUser) return;
  const img = $('avatar-preview');
  if (!img) return;
  fetch(`/api/avatar/${currentUser.uid}`, { method: 'HEAD' }).then(r => {
    if (r.ok) { img.src = `/api/avatar/${currentUser.uid}?v=${Date.now()}`; img.style.display = 'block'; }
    else img.style.display = 'none';
  }).catch(() => { img.style.display = 'none'; });

  const btn = $('avatar-btn');
  if (btn) btn.onclick = () => $('avatar-input').click();
  
  const input = $('avatar-input');
  if (input) {
    input.onchange = e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const image = new Image();
        image.onload = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 256; canvas.height = 256;
          const ctx = canvas.getContext('2d');
          const min = Math.min(image.width, image.height);
          ctx.drawImage(image, (image.width - min)/2, (image.height - min)/2, min, min, 0, 0, 256, 256);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          const res = await fetch('/api/avatar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl })
          });
          if (res.ok) {
            const data = await res.json();
            img.style.display = 'block';
            img.src = data.avatarUrl;
            showToast('Аватар обновлён', 'success');
            updateSidebar();
            unlockAchievement('avatar_set');
          } else {
            showToast('Не удалось загрузить', 'error');
          }
        };
        image.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };
  }
}

/* ============ ДОСТИЖЕНИЯ / РЕКОРДЫ UI ============ */
function renderAchievements() {
  const save = loadSave();
  const box = $('achievements-list');
  if (!box) return;
  box.innerHTML = '';
  ACHIEVEMENTS.forEach(a => {
    const un = save.achievements.includes(a.id);
    const d = document.createElement('div');
    d.className = 'achievement' + (un ? ' unlocked' : '');
    d.innerHTML = `<div class="icon">${a.i}</div><div><h3>${a.t}</h3><p>${a.d}</p></div>`;
    box.appendChild(d);
  });
}
function renderRecordsTabs() {
  const tabs = $('records-tabs');
  if (!tabs) return;
  tabs.innerHTML = '';
  ALL_GAMES.forEach(g => {
    const b = document.createElement('button');
    b.textContent = GAME_LABELS[g];
    b.dataset.tab = g;
    b.onclick = () => {
      tabs.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      renderRecords(g);
    };
    tabs.appendChild(b);
  });
  if (tabs.firstChild) tabs.firstChild.classList.add('active');
}
function renderRecords(game) {
  const list = loadSave().records[game] || [];
  const box = $('records-list');
  if (!box) return;
  box.innerHTML = '';
  if (!list.length) {
    box.innerHTML = '<p style="text-align:center;color:var(--text-dim);padding:20px">Пока пусто</p>';
    return;
  }
  list.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'record-row';
    d.innerHTML = `<span class="pos">#${i + 1}</span><span><b>${r.score}</b> очк.</span><span style="color:var(--text-dim);font-size:11px">${new Date(r.date).toLocaleDateString('ru-RU')}</span>`;
    box.appendChild(d);
  });
}

/* ============ LEADERBOARD UI ============ */
async function renderLeaderboard() {
  const box = $('leaderboard-list');
  if (!box) return;
  box.innerHTML = '<p style="text-align:center;color:var(--text-dim);padding:20px">Загрузка...</p>';
  try {
    const res = await fetch('/api/leaderboard');
    const rows = await res.json();
    box.innerHTML = '';
    if (!rows.length) {
      box.innerHTML = '<p style="text-align:center;color:var(--text-dim);padding:20px">Пока нет игроков</p>';
      return;
    }
    rows.forEach(r => {
      const div = document.createElement('div');
      div.className = 'leader-row' + (r.rank <= 3 ? ` top${r.rank}` : '');
      div.innerHTML = `
        <div class="leader-rank">#${r.rank}</div>
        <img class="leader-avatar" src="${r.avatarUrl || 'icon.svg'}" onerror="this.src='icon.svg'">
        <div class="leader-info">
          <div class="leader-email">${r.email}</div>
          <div class="leader-ach">🏆 ${r.achievementsCount} достижений</div>
        </div>
        <div class="leader-score">${r.totalScore}</div>
      `;
      box.appendChild(div);
    });
  } catch {
    box.innerHTML = '<p style="text-align:center;color:var(--danger)">Не удалось загрузить</p>';
  }
}

/* ============ КОМАНДА UI ============ */
async function renderTeamScreen() {
  const box = $('team-content');
  if (!box) return;
  if (!currentUser) {
    box.innerHTML = '<p style="text-align:center;padding:20px;color:var(--text-dim)">Войдите, чтобы создавать команды</p>';
    return;
  }
  box.innerHTML = '<p style="text-align:center;color:var(--text-dim)">Загрузка...</p>';
  try {
    const res = await fetch('/api/teams/my');
    const team = await res.json();
    if (!team) {
      box.innerHTML = `
        <div class="setting-row">
          <span>Создать команду</span>
          <div style="display:flex;gap:8px;flex:1;justify-content:flex-end">
            <input type="text" id="team-name-input" placeholder="Название" class="input-text" style="max-width:180px">
            <button class="btn-secondary" id="team-create">Создать</button>
          </div>
        </div>
        <div class="setting-row">
          <span>Вступить по коду</span>
          <div style="display:flex;gap:8px;flex:1;justify-content:flex-end">
            <input type="text" id="team-code-input" placeholder="ABC123" class="input-text" maxlength="6" style="max-width:120px">
            <button class="btn-secondary" id="team-join">Вступить</button>
          </div>
        </div>
      `;
      $('team-create').onclick = async () => {
        const name = $('team-name-input').value.trim();
        if (!name) return;
        const r = await fetch('/api/teams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
        const d = await r.json();
        if (!r.ok) { showToast(d.error, 'error'); return; }
        showToast(`Команда создана! Код: ${d.inviteCode}`, 'success');
        unlockAchievement('team_create');
        Sound.win();
        renderTeamScreen();
      };
      $('team-join').onclick = async () => {
        const code = $('team-code-input').value.trim().toUpperCase();
        const r = await fetch('/api/teams/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
        const d = await r.json();
        if (!r.ok) { showToast(d.error, 'error'); return; }
        showToast('Вы вступили в команду!', 'success');
        renderTeamScreen();
      };
    } else {
      box.innerHTML = `
        <div class="team-card">
          <h3>${team.name}</h3>
          <p class="team-code">Код приглашения: <b>${team.invite_code}</b></p>
          <div class="team-members">
            ${team.members.map(m => `
              <div class="team-member">
                <img src="/api/avatar/${m.id}" class="leader-avatar" onerror="this.src='icon.svg'">
                <span>${m.email}</span>
                ${m.role === 'owner' ? '<span style="color:var(--accent)">👑</span>' : ''}
              </div>
            `).join('')}
          </div>
          <button class="btn-danger" id="team-leave">Выйти из команды</button>
        </div>
      `;
      $('team-leave').onclick = async () => {
        if (!confirm('Выйти из команды?')) return;
        await fetch('/api/teams/leave', { method: 'POST' });
        showToast('Вы вышли из команды');
        renderTeamScreen();
      };
    }
  } catch {
    box.innerHTML = '<p style="text-align:center;color:var(--danger)">Ошибка сети</p>';
  }
}

/* ============ SIDEBAR ============ */
function openSidebar() {
  updateSidebar();
  const sb = $('sidebar'); if (sb) sb.classList.add('open');
  const ov = $('sidebar-overlay'); if (ov) ov.classList.add('open');
}
function closeSidebar() {
  const sb = $('sidebar'); if (sb) sb.classList.remove('open');
  const ov = $('sidebar-overlay'); if (ov) ov.classList.remove('open');
}

function updateSidebar() {
  const s = loadSave();
  const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setTxt('sb-level', getLevel(s.totalScore));
  setTxt('sb-score', s.totalScore);
  setTxt('sb-ach', s.achievements.length);

  const avatarImg = $('sidebar-avatar');
  const avatarLetter = $('sidebar-avatar-letter');
  const emailEl = $('sidebar-email');
  const authEl = $('sidebar-auth');
  if (!avatarImg || !avatarLetter || !emailEl || !authEl) return;

  if (currentUser) {
    emailEl.textContent = currentUser.username || currentUser.email;
    avatarLetter.textContent = (currentUser.username || currentUser.email)[0].toUpperCase();

    avatarImg.onerror = () => {
      avatarImg.style.display = 'none';
      avatarLetter.style.display = 'flex';
    };
    avatarImg.onload = () => {
      avatarImg.style.display = 'block';
      avatarLetter.style.display = 'none';
    };
    avatarImg.src = `/api/avatar/${currentUser.uid}?v=${Date.now()}`;
    avatarImg.style.display = 'block';
    avatarLetter.style.display = 'flex';

    authEl.innerHTML = `<button class="btn-danger" id="sb-logout" style="width:100%">Выйти</button>`;
    $('sb-logout').onclick = async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      currentUser = null;
      updateSidebar();
      closeSidebar();
      showToast('Вы вышли');
    };
  } else {
    emailEl.textContent = 'Гость';
    avatarImg.style.display = 'none';
    avatarLetter.style.display = 'flex';
    avatarLetter.textContent = '?';

    authEl.innerHTML = `
      <button class="btn-secondary" id="sb-login" style="flex:1;min-width:100px">Войти</button>
      <button class="btn-secondary" id="sb-register" style="flex:1;min-width:100px">Регистрация</button>
    `;
    $('sb-login').onclick = () => { closeSidebar(); openAuthModal('login'); };
    $('sb-register').onclick = () => { closeSidebar(); openAuthModal('register'); };
  }
}

/* ============ КНОПКИ ============ */
const btnRandom = $('btn-random');
if (btnRandom) {
  btnRandom.onclick = () => {
    const all = [...ALL_GAMES, ...ONLINE_GAMES];
    const g = all[Math.floor(Math.random() * all.length)];
    const card = document.querySelector(`.game-card[data-game="${g}"]`);
    if (card) card.click();
  };
}

const btnSidebar = $('btn-sidebar');
if (btnSidebar) btnSidebar.onclick = openSidebar;

const sbClose = $('sidebar-close');
if (sbClose) sbClose.onclick = closeSidebar;

const sbOverlay = $('sidebar-overlay');
if (sbOverlay) sbOverlay.onclick = closeSidebar;

const btnFeed = $('btn-feed');
if (btnFeed) btnFeed.onclick = claimDaily;

const btnShop = $('btn-shop');
if (btnShop) btnShop.onclick = () => {
  const sc = $('shop-currency');
  if (sc) sc.textContent = loadSave().currency || 0;
  const sm = $('shop-modal');
  if (sm) sm.classList.remove('hidden');
};

const shopClose = $('shop-close');
if (shopClose) shopClose.onclick = () => {
  const sm = $('shop-modal');
  if (sm) sm.classList.add('hidden');
};

const sbLeaderboard = $('sb-leaderboard');
if (sbLeaderboard) sbLeaderboard.onclick = () => { closeSidebar(); openScreen('leaderboard-screen'); renderLeaderboard(); };

const sbTeams = $('sb-teams');
if (sbTeams) sbTeams.onclick = () => {
  closeSidebar();
  if (!currentUser) { showToast('Войдите в аккаунт', 'error'); openAuthModal('login'); return; }
  openScreen('team-screen'); renderTeamScreen();
};

const sbAchievements = $('sb-achievements');
if (sbAchievements) sbAchievements.onclick = () => { closeSidebar(); openScreen('achievements-screen'); renderAchievements(); };

const sbRecords = $('sb-records');
if (sbRecords) sbRecords.onclick = () => { closeSidebar(); openScreen('records-screen'); renderRecordsTabs(); renderRecords('catch'); };

const sbSettings = $('sb-settings');
if (sbSettings) sbSettings.onclick = () => { closeSidebar(); openScreen('settings-screen'); initSettings(); };

const sbShare = $('sb-share');
if (sbShare) sbShare.onclick = () => { closeSidebar(); shareGame(); };

/* ============ СНЕГ ============ */
(function() {
  const c = document.querySelector('.snow');
  if (!c) return;
  for (let i = 0; i < 40; i++) {
    const f = document.createElement('div');
    f.className = 'snowflake'; f.textContent = '❄';
    f.style.left = Math.random() * 100 + '%';
    f.style.animationDelay = Math.random() * 10 + 's';
    f.style.animationDuration = 8 + Math.random() * 8 + 's';
    f.style.fontSize = 8 + Math.random() * 14 + 'px';
    f.style.opacity = .3 + Math.random() * .6;
    c.appendChild(f);
  }
})();

/* ============ ИНИЦИАЛИЗАЦИЯ ============ */
updatePlayerBar();
tickCountdown();
initSettings();
initAuth();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}