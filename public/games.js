/* ================================================================
   8 ОФЛАЙН-ИГР
   ================================================================ */

/* ---------- 1. СПАСИ ЁЛКУ ---------- */
GAME_STARTERS.catch = function() {
  const canvas = $('catch-canvas'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, groundY = H - 40;
  const GOOD = [{ e: '🎁', p: 1 }, { e: '🔔', p: 2 }, { e: '🎄', p: 2 }, { e: '⭐', p: 3 }];
  let st, running = false, paused = false, raf = null, last = 0, dead = false;
  const keys = { l: false, r: false };

  function reset() {
    st = { x: W / 2, items: [], score: 0, lives: 3, time: 60, acc: 0 };
    $('catch-over').classList.add('hidden');
    $('catch-pause').textContent = '⏸';
  }
  function hud() {
    $('catch-score').textContent = st.score;
    $('catch-lives').textContent = st.lives;
    $('catch-time').textContent = Math.ceil(st.time);
  }
  function spawn() {
    const bad = Math.random() < .22;
    let e = '🧊', p = 0;
    if (!bad) {
      const item = GOOD[(Math.random() * GOOD.length) | 0];
      e = item.e; p = item.p;
    }
    st.items.push({ x: 40 + Math.random() * (W - 80), y: -30, vy: 100 + Math.random() * 140, e, p, s: 30, bad });
  }
  function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function end() {
    running = false;
    $('catch-final').textContent = st.score;
    addRecord('catch', st.score); addScore(st.score);
    $('catch-best').textContent = getBest('catch');
    $('catch-over').classList.remove('hidden');
    if (st.score >= 50) unlockAchievement('catch_50');
    if (st.score >= 100) unlockAchievement('catch_100');
    if (st.score > 0) { Sound.win(); fireConfetti(); }
  }
  function update(dt) {
    st.time -= dt;
    if (st.time <= 0) { st.time = 0; hud(); end(); return; }
    const sp = 440;
    if (keys.l) st.x -= sp * dt;
    if (keys.r) st.x += sp * dt;
    st.x = Math.max(30, Math.min(W - 30, st.x));
    st.acc += dt;
    if (st.acc > .55) { st.acc = 0; spawn(); }
    const box = { x: st.x - 28, y: groundY - 60, w: 56, h: 70 };
    for (let i = st.items.length - 1; i >= 0; i--) {
      const it = st.items[i];
      it.y += it.vy * dt;
      const ib = { x: it.x - it.s / 2, y: it.y - it.s / 2, w: it.s, h: it.s };
      if (hit(box, ib)) {
        if (it.bad) { st.lives--; Sound.wrong(); if (st.lives <= 0) { st.lives = 0; hud(); end(); return; } }
        else { st.score += it.p; Sound.coin(); }
        st.items.splice(i, 1); hud();
      } else if (it.y > H + 40) st.items.splice(i, 1);
    }
  }
  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1e3a'); g.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 30; i++) ctx.fillRect((i * 137) % W, (i * 89) % (H - 100), 2, 2);
    ctx.fillStyle = '#eaf4ff';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H - 25);
    for (let x = 0; x < W; x += 60) ctx.quadraticCurveTo(x + 30, H - 45, x + 60, H - 25);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    st.items.forEach(it => { ctx.font = it.s + 'px serif'; ctx.fillText(it.e, it.x, it.y); });
    
    // ИСПОЛЬЗУЕМ ВЫБРАННЫЙ СКИН
    ctx.font = '60px serif'; 
    ctx.fillText(getActiveSkin(), st.x, groundY - 25);
  }
  function loop(t) {
    if (dead) return;
    if (!last) last = t;
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (running && !paused) update(dt);
    draw(); raf = requestAnimationFrame(loop);
  }
  const kd = e => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'ф') keys.l = true;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd' || e.key.toLowerCase() === 'в') keys.r = true;
  };
  const ku = e => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'ф') keys.l = false;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd' || e.key.toLowerCase() === 'в') keys.r = false;
  };
  const move = cx => {
    if (!running) return;
    const r = canvas.getBoundingClientRect();
    st.x = Math.max(30, Math.min(W - 30, (cx - r.left) * (W / r.width)));
  };
  const onM = e => move(e.clientX);
  const onT = e => { e.preventDefault(); move(e.touches[0].clientX); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  canvas.addEventListener('mousemove', onM);
  canvas.addEventListener('touchmove', onT, { passive: false });
  $('catch-over').querySelector('.restart').onclick = () => { reset(); running = true; paused = false; hud(); };
  $('catch-pause').onclick = () => {
    if (!running) return;
    paused = !paused; $('catch-pause').textContent = paused ? '▶' : '⏸';
  };
  reset(); hud(); running = true; markPlayed('catch'); loop(0);
  return () => {
    dead = true; running = false; if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    canvas.removeEventListener('mousemove', onM); canvas.removeEventListener('touchmove', onT);
  };
};

/* ---------- 2. СНЕЖНЫЙ ТИР ---------- */
GAME_STARTERS.shooter = function() {
  const area = $('shooter-area');
  let score = 0, time = 30, running = false, tick = null, spawnT = null;

  function reset() {
    area.innerHTML = '';
    score = 0; time = 30; running = true;
    $('shooter-score').textContent = 0;
    $('shooter-time').textContent = 30;
    $('shooter-over').classList.add('hidden');
    clearInterval(tick); clearTimeout(spawnT);
    tick = setInterval(() => {
      time--; $('shooter-time').textContent = time;
      if (time <= 0) end();
    }, 1000);
    schedule(); markPlayed('shooter');
  }
  function schedule() {
    if (!running) return;
    spawnT = setTimeout(() => { if (!running) return; spawnFlake(); schedule(); }, 280 + Math.random() * 380);
  }
  function spawnFlake() {
    const r = area.getBoundingClientRect(); if (!r.width) return;
    const f = document.createElement('div');
    f.className = 'snowflake-target'; f.textContent = '❄️';
    const sz = 28 + Math.random() * 30;
    f.style.fontSize = sz + 'px';
    f.style.left = Math.random() * Math.max(0, r.width - sz) + 'px';
    f.style.top = Math.random() * Math.max(0, r.height - sz) + 'px';
    f.onclick = () => {
      if (!running || f.dataset.hit) return;
      f.dataset.hit = '1'; score++; Sound.coin();
      $('shooter-score').textContent = score;
      f.style.transition = 'all .3s'; f.style.transform = 'scale(1.8)'; f.style.opacity = '0';
      setTimeout(() => f.remove(), 300);
    };
    area.appendChild(f);
    setTimeout(() => f.remove(), 2600);
  }
  function end() {
    running = false; clearInterval(tick); clearTimeout(spawnT); area.innerHTML = '';
    $('shooter-final').textContent = score;
    addRecord('shooter', score); addScore(score);
    $('shooter-best').textContent = getBest('shooter');
    $('shooter-over').classList.remove('hidden');
    if (score >= 30) unlockAchievement('shooter_30');
    if (score >= 50) unlockAchievement('shooter_50');
    if (score > 0) { Sound.win(); fireConfetti(); }
  }
  $('shooter-over').querySelector('.restart').onclick = reset;
  reset();
  return () => { running = false; clearInterval(tick); clearTimeout(spawnT); area.innerHTML = ''; };
};

/* ---------- 3. MEMORY ---------- */
GAME_STARTERS.memory = function() {
  const E = ['🎄', '🎁', '⛄', '🔔', '⭐', '🧦', '🦌', '❄️'];
  const board = $('memory-board');
  let first = null, lock = false, moves = 0, pairs = 0, start = 0, timer = null, dead = false, flipTO = null;

  function reset() {
    board.innerHTML = ''; first = null; lock = false; moves = 0; pairs = 0;
    if (flipTO) { clearTimeout(flipTO); flipTO = null; }
    $('memory-moves').textContent = 0; $('memory-pairs').textContent = 0;
    $('memory-total').textContent = E.length;
    $('memory-over').classList.add('hidden');
    const deck = [...E, ...E].sort(() => Math.random() - .5);
    deck.forEach(e => {
      const c = document.createElement('div');
      c.className = 'memory-card'; c.dataset.e = e; c.textContent = e;
      c.onclick = () => flip(c); board.appendChild(c);
    });
    start = Date.now();
    clearInterval(timer);
  }
  function flip(c) {
    if (lock || c.classList.contains('flipped') || c.classList.contains('matched')) return;
    c.classList.add('flipped'); Sound.click();
    if (!first) { first = c; return; }
    moves++; $('memory-moves').textContent = moves;
    lock = true;
    if (first.dataset.e === c.dataset.e) {
      first.classList.add('matched'); c.classList.add('matched');
      pairs++; $('memory-pairs').textContent = pairs; Sound.coin();
      first = null; lock = false;
      if (pairs === E.length) finish();
    } else {
      Sound.wrong();
      const f = first, s = c;
      flipTO = setTimeout(() => {
        if (dead) return;
        f.classList.remove('flipped'); s.classList.remove('flipped');
        first = null; lock = false; flipTO = null;
      }, 750);
    }
  }
  function finish() {
    const time = Math.round((Date.now() - start) / 1000);
    $('memory-final-moves').textContent = moves;
    $('memory-final-time').textContent = time;
    $('memory-over').classList.remove('hidden');
    const pts = Math.max(10, 200 - moves * 4 - time);
    addRecord('memory', pts); addScore(pts);
    if (moves <= 8) unlockAchievement('memory_perfect');
    fireConfetti(); Sound.win();
  }
  $('memory-over').querySelector('.restart').onclick = reset;
  reset(); markPlayed('memory');
  return () => { dead = true; if (flipTO) clearTimeout(flipTO); };
};

/* ---------- 4. 2048 ---------- */
GAME_STARTERS.g2048 = function() {
  const boardEl = $('g2048-board');
  let board, score, dead = false, over = false;

  function empty() { return board.map((v, i) => v ? -1 : i).filter(i => i >= 0); }
  function addTile() {
    const e = empty(); if (!e.length) return;
    board[e[(Math.random() * e.length) | 0]] = Math.random() < .9 ? 2 : 4;
  }
  function render() {
    boardEl.innerHTML = '';
    board.forEach(v => {
      const c = document.createElement('div');
      c.className = 'g2048-cell';
      if (v) { c.dataset.v = v; c.textContent = v; }
      boardEl.appendChild(c);
    });
  }
  function reset() {
    board = new Array(16).fill(0); score = 0; over = false;
    addTile(); addTile(); render();
    $('g2048-score').textContent = 0;
    $('g2048-best').textContent = getBest('g2048');
    $('g2048-over').classList.add('hidden');
  }
  function slide(row) {
    let arr = row.filter(v => v);
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i] === arr[i + 1]) { arr[i] *= 2; score += arr[i]; arr.splice(i + 1, 1); }
    }
    while (arr.length < 4) arr.push(0);
    return arr;
  }
  function rotate(b) {
    const n = []; for (let i = 0; i < 16; i++) n.push(b[(i % 4) * 4 + 3 - Math.floor(i / 4)]);
    return n;
  }
  function move(dir) {
    if (over) return;
    const before = board.join();
    let b = [...board];
    const rotations = { left: 0, up: 1, right: 2, down: 3 }[dir];
    for (let r = 0; r < rotations; r++) b = rotate(b);
    for (let row = 0; row < 4; row++) {
      const seg = slide(b.slice(row * 4, row * 4 + 4));
      for (let i = 0; i < 4; i++) b[row * 4 + i] = seg[i];
    }
    for (let r = 0; r < (4 - rotations) % 4; r++) b = rotate(b);
    board = b;
    if (board.join() !== before) { addTile(); render(); $('g2048-score').textContent = score; Sound.click(); }
    checkState();
  }
  function checkState() {
    if (board.includes(1024)) unlockAchievement('g2048_1024');
    if (board.includes(2048)) unlockAchievement('g2048_2048');
    if (empty().length) return;
    for (let i = 0; i < 16; i++) {
      if (i % 4 !== 3 && board[i] === board[i + 1]) return;
      if (i < 12 && board[i] === board[i + 4]) return;
    }
    over = true;
    addRecord('g2048', score); addScore(score);
    $('g2048-final').textContent = score;
    $('g2048-best').textContent = getBest('g2048');
    $('g2048-over').classList.remove('hidden');
    Sound.wrong();
  }
  const kd = e => {
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault(); move(e.key.replace('Arrow', '').toLowerCase());
    }
  };
  let sx = 0, sy = 0;
  const ts = e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
  const te = e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  };
  window.addEventListener('keydown', kd);
  boardEl.addEventListener('touchstart', ts, { passive: true });
  boardEl.addEventListener('touchend', te, { passive: true });
  $('g2048-over').querySelector('.restart').onclick = reset;
  reset(); markPlayed('g2048');
  return () => { dead = true; window.removeEventListener('keydown', kd); };
};

/* ---------- 5. ЗМЕЙКА ---------- */
GAME_STARTERS.snake = function() {
  const canvas = $('snake-canvas'), ctx = canvas.getContext('2d');
  const SZ = 20, N = 20, W = SZ * N;
  let snake, dir, food, score, timer = null, running = false, dead = false;

  function reset() {
    snake = [{ x: 10, y: 10 }]; dir = { x: 1, y: 0 }; score = 0;
    placeFood(); running = true;
    $('snake-score').textContent = 0;
    $('snake-best').textContent = getBest('snake');
    $('snake-over').classList.add('hidden');
    clearInterval(timer); timer = setInterval(tick, 130);
    draw(); markPlayed('snake');
  }
  function placeFood() {
    do { food = { x: (Math.random() * N) | 0, y: (Math.random() * N) | 0 }; }
    while (snake.some(s => s.x === food.x && s.y === food.y));
  }
  function tick() {
    if (!running || dead) return;
    const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (h.x < 0 || h.x >= N || h.y < 0 || h.y >= N || snake.some(s => s.x === h.x && s.y === h.y)) return end();
    snake.unshift(h);
    if (h.x === food.x && h.y === food.y) { score++; Sound.coin(); $('snake-score').textContent = score; placeFood(); }
    else snake.pop();
    draw();
  }
  function draw() {
    ctx.fillStyle = '#0b1e3a'; ctx.fillRect(0, 0, W, W);
    ctx.font = (SZ - 2) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('❄️', food.x * SZ + SZ / 2, food.y * SZ + SZ / 2);
    
    // Рисуем змейку с выбранным скином на голове
    snake.forEach((s, i) => {
      if (i === 0) {
        // Голова (скин)
        ctx.font = SZ + 'px serif';
        ctx.fillText(getActiveSkin(), s.x * SZ + SZ / 2, s.y * SZ + SZ / 2);
      } else {
        // Тело
        ctx.fillStyle = '#6dd3ff';
        ctx.fillRect(s.x * SZ + 1, s.y * SZ + 1, SZ - 2, SZ - 2);
      }
    });
  }
  function end() {
    running = false; clearInterval(timer);
    addRecord('snake', score); addScore(score);
    $('snake-final').textContent = score;
    $('snake-best').textContent = getBest('snake');
    $('snake-over').classList.remove('hidden');
    if (score >= 10) unlockAchievement('snake_10');
    if (score >= 30) unlockAchievement('snake_30');
    if (score > 0) Sound.wrong();
  }
  const kd = e => {
    const d = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } }[e.key];
    if (d && (d.x + dir.x !== 0 || d.y + dir.y !== 0)) { dir = d; e.preventDefault(); }
  };
  let sx = 0, sy = 0;
  canvas.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  canvas.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    const d = Math.abs(dx) > Math.abs(dy) ? { x: dx > 0 ? 1 : -1, y: 0 } : { x: 0, y: dy > 0 ? 1 : -1 };
    if (d.x + dir.x !== 0 || d.y + dir.y !== 0) dir = d;
  }, { passive: true });
  window.addEventListener('keydown', kd);
  $('snake-over').querySelector('.restart').onclick = reset;
  reset();
  return () => { dead = true; running = false; clearInterval(timer); window.removeEventListener('keydown', kd); };
};

/* ---------- 6. FLAPPY SANTA ---------- */
GAME_STARTERS.flappy = function() {
  const canvas = $('flappy-canvas'), ctx = canvas.getContext('2d');
  const W = 400, H = 500;
  let bird, pipes, score, over, started, raf, dead = false, last = 0, acc = 0;
  const GAP = 140, PIPE_W = 60;

  function reset() {
    bird = { x: 80, y: H / 2, v: 0 };
    pipes = []; score = 0; over = false; started = false; acc = 0;
    $('flappy-score').textContent = 0;
    $('flappy-best').textContent = getBest('flappy');
    $('flappy-over').classList.add('hidden');
    draw(); markPlayed('flappy');
  }
  function flap() { if (!over) { if (!started) started = true; bird.v = -320; Sound.click(); } }
  function update(dt) {
    if (!started || over) return;
    bird.v += 900 * dt; bird.y += bird.v * dt;
    if (bird.y > H - 20) return die();
    if (bird.y < 0) { bird.y = 0; bird.v = 0; }
    acc += dt;
    if (acc > 1.5) { acc = 0; pipes.push({ x: W, top: 60 + Math.random() * (H - GAP - 160), scored: false }); }
    pipes.forEach(p => { p.x -= 150 * dt; });
    for (const p of pipes) {
      if (!p.scored && p.x + PIPE_W < bird.x) { p.scored = true; score++; $('flappy-score').textContent = score; Sound.coin(); }
      if (bird.x + 15 > p.x && bird.x - 15 < p.x + PIPE_W &&
          (bird.y - 15 < p.top || bird.y + 15 > p.top + GAP)) return die();
    }
    pipes = pipes.filter(p => p.x + PIPE_W > -10);
    if (score >= 10) unlockAchievement('flappy_10');
    if (score >= 20) unlockAchievement('flappy_20');
  }
  function die() {
    over = true; addRecord('flappy', score); addScore(score);
    $('flappy-final').textContent = score;
    $('flappy-best').textContent = getBest('flappy');
    $('flappy-over').classList.remove('hidden');
    Sound.wrong();
  }
  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a3a5c'); g.addColorStop(1, '#6dd3ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2e6b3e';
    for (const p of pipes) {
      ctx.fillRect(p.x, 0, PIPE_W, p.top);
      ctx.fillRect(p.x, p.top + GAP, PIPE_W, H - p.top - GAP);
    }
    
    // ИСПОЛЬЗУЕМ ВЫБРАННЫЙ СКИН
    ctx.font = '36px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(getActiveSkin(), bird.x, bird.y);
    
    if (!started) {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Клик/пробел для старта', W / 2, H / 2);
    }
  }
  function loop(t) {
    if (dead) return;
    if (!last) last = t;
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    update(dt); draw(); raf = requestAnimationFrame(loop);
  }
  const kd = e => { if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); flap(); } };
  canvas.addEventListener('click', flap);
  canvas.addEventListener('touchstart', e => { e.preventDefault(); flap(); }, { passive: false });
  window.addEventListener('keydown', kd);
  $('flappy-over').querySelector('.restart').onclick = reset;
  reset(); loop(0);
  return () => { dead = true; if (raf) cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); };
};

/* ---------- 7. ПЯТНАШКИ ---------- */
GAME_STARTERS.puzzle15 = function() {
  const boardEl = $('puzzle-board');
  let tiles, moves, start, timer;

  function reset() {
    tiles = [...Array(15).keys()].map(n => n + 1).concat(0);
    let blank = 15;
    for (let i = 0; i < 200; i++) {
      const opts = neighbors(blank); const pick = opts[(Math.random() * opts.length) | 0];
      [tiles[blank], tiles[pick]] = [tiles[pick], tiles[blank]]; blank = pick;
    }
    moves = 0; start = Date.now();
    $('puzzle-moves').textContent = 0;
    $('puzzle-over').classList.add('hidden');
    render(); tickTimer(); markPlayed('puzzle15');
  }
  function neighbors(i) {
    const r = Math.floor(i / 4), c = i % 4, res = [];
    if (r > 0) res.push(i - 4);
    if (r < 3) res.push(i + 4);
    if (c > 0) res.push(i - 1);
    if (c < 3) res.push(i + 1);
    return res;
  }
  function render() {
    boardEl.innerHTML = '';
    tiles.forEach((v, i) => {
      const c = document.createElement('div');
      c.className = 'puzzle-cell' + (v === 0 ? ' blank' : '');
      c.textContent = v || '';
      if (v) c.onclick = () => tryMove(i);
      boardEl.appendChild(c);
    });
  }
  function tryMove(i) {
    const blank = tiles.indexOf(0);
    if (!neighbors(blank).includes(i)) return;
    [tiles[blank], tiles[i]] = [tiles[i], tiles[blank]];
    moves++; $('puzzle-moves').textContent = moves;
    Sound.click(); render(); checkWin();
  }
  function checkWin() {
    for (let i = 0; i < 15; i++) if (tiles[i] !== i + 1) return;
    clearInterval(timer);
    const time = Math.round((Date.now() - start) / 1000);
    $('puzzle-final-moves').textContent = moves;
    $('puzzle-final-time').textContent = time;
    $('puzzle-over').classList.remove('hidden');
    addRecord('puzzle15', Math.max(10, 500 - moves * 2 - time));
    addScore(Math.max(10, 500 - moves * 2 - time));
    unlockAchievement('puzzle15_solved');
    fireConfetti(); Sound.win();
  }
  function tickTimer() {
    clearInterval(timer);
    timer = setInterval(() => { $('puzzle-time').textContent = Math.round((Date.now() - start) / 1000); }, 1000);
  }
  $('puzzle-over').querySelector('.restart').onclick = reset;
  reset();
  return () => { clearInterval(timer); };
};

/* ---------- 8. SIMON ---------- */
GAME_STARTERS.simon = function() {
  const board = $('simon-board'), status = $('simon-status'), startBtn = $('simon-start');
  const pads = board.querySelectorAll('.simon-pad');
  const FREQS = [329.6, 261.6, 392, 523.3];
  let seq = [], level = 0, playing = false, accepting = false, userIdx = 0, dead = false, activeTO = null;

  function reset() {
    clearTimeout(activeTO);
    seq = []; level = 0; playing = false; accepting = false; userIdx = 0;
    $('simon-level').textContent = 1;
    $('simon-best').textContent = getBest('simon');
    status.textContent = 'Нажмите «Старт»';
    pads.forEach(p => p.classList.remove('active'));
  }
  function flash(i, dur = 350) {
    const pad = pads[i];
    pad.classList.add('active');
    Sound.play(FREQS[i], dur / 1000);
    setTimeout(() => pad.classList.remove('active'), dur);
  }
  function nextRound() {
    level++; $('simon-level').textContent = level;
    seq.push((Math.random() * 4) | 0);
    userIdx = 0; accepting = false;
    status.textContent = 'Смотрите...';
    let i = 0;
    const play = () => {
      if (dead) return;
      if (i >= seq.length) { status.textContent = 'Ваш ход'; accepting = true; return; }
      flash(seq[i]); i++;
      activeTO = setTimeout(play, 550);
    };
    activeTO = setTimeout(play, 400);
  }
  function end() {
    playing = false; accepting = false;
    addRecord('simon', level - 1); addScore(level - 1);
    $('simon-best').textContent = getBest('simon');
    status.textContent = `Проигрыш на уровне ${level}. Рекорд: ${level - 1}`;
    if (level - 1 >= 10) unlockAchievement('simon_10');
    if (level > 1) Sound.win(); else Sound.wrong();
  }
  pads.forEach((pad, i) => {
    pad.onclick = () => {
      if (!accepting) return;
      flash(i, 200);
      if (seq[userIdx] === i) {
        userIdx++;
        if (userIdx === seq.length) {
          accepting = false;
          activeTO = setTimeout(nextRound, 700);
        }
      } else {
        accepting = false; end();
      }
    };
  });
  startBtn.onclick = () => {
    if (playing) return;
    reset(); playing = true;
    nextRound(); markPlayed('simon');
  };
  reset();
  return () => { dead = true; clearTimeout(activeTO); };
};