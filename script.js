document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const titleEl = document.getElementById('title');
  const messageEl = document.getElementById('message');
  const hiscoreEl = document.getElementById('hiscore');
  const startBtn = document.getElementById('startBtn');
  const scoreEl = document.getElementById('score');
  const levelEl = document.getElementById('level');
  const livesEl = document.getElementById('lives');

  let W = 0;
  let H = 0;
  let dpr = 1;

  // ---------- Sprites ----------
  const PATTERNS = {
    squid: [
      ['00011000', '00111100', '01111110', '11011011', '11111111', '00100100', '01011010', '10100101'],
      ['00011000', '00111100', '01111110', '11011011', '11111111', '01011010', '10000001', '01000010']
    ],
    crab: [
      ['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'],
      ['00100000100', '10010001001', '10111111101', '11101110111', '11111111111', '01111111110', '00100000100', '01000000010']
    ],
    octopus: [
      ['000011110000', '011111111110', '111111111111', '111001100111', '111111111111', '000110011000', '001101101100', '110000000011'],
      ['000011110000', '011111111110', '111111111111', '111001100111', '111111111111', '001110011100', '011001100110', '001100001100']
    ]
  };

  const ROWS = [
    { type: 'squid', color: '#ff4d6d', points: 50 },
    { type: 'crab', color: '#ff9f1c', points: 40 },
    { type: 'crab', color: '#ffd60a', points: 30 },
    { type: 'octopus', color: '#4cc9f0', points: 20 },
    { type: 'octopus', color: '#80ffdb', points: 10 }
  ];

  function makeSprite(pattern, color) {
    const c = document.createElement('canvas');
    c.width = pattern[0].length;
    c.height = pattern.length;
    const g = c.getContext('2d');
    g.fillStyle = color;
    pattern.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '1') g.fillRect(x, y, 1, 1);
      }
    });
    return c;
  }

  const sprites = ROWS.map(r => PATTERNS[r.type].map(p => makeSprite(p, r.color)));

  // ---------- Game State ----------
  let state = 'menu'; // menu | playing | clear | dying | over
  let score = 0;
  let hiScore = parseInt(localStorage.getItem('alienInvadersHi') || '0', 10);
  let lives = 3;
  let level = 1;
  let stateTimer = 0;

  const player = { x: 0, y: 0, w: 48, h: 30, speed: 420, invuln: 0 };
  let aliens = [];
  let bullets = [];
  let alienBullets = [];
  let particles = [];
  let stars = [];
  let fleet = { dir: 1, baseSpeed: 30, animTimer: 0, frame: 0, fireTimer: 1, total: 0 };
  let fireTimer = 0;
  let alienSize = { w: 36, h: 24 };

  const keys = { left: false, right: false };
  let targetX = null;
  let pointerDown = false;

  hiscoreEl.textContent = `HI-SCORE: ${hiScore}`;

  // ---------- Setup ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    player.w = Math.min(W * 0.13, 56);
    player.h = player.w * 0.62;
    player.y = H - player.h - Math.max(40, H * 0.06);
    player.x = Math.max(0, Math.min(W - player.w, player.x || (W - player.w) / 2));

    if (stars.length === 0) createStars();
  }

  function createStars() {
    stars = [];
    for (let i = 0; i < 90; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        s: Math.random() * 1.8 + 0.4,
        v: Math.random() * 40 + 15
      });
    }
  }

  function createAliens() {
    aliens = [];
    const cols = W < 420 ? 6 : W < 800 ? 7 : 9;
    const rows = ROWS.length;
    alienSize.w = Math.min((W * 0.78) / cols / 1.4, 46);
    alienSize.h = alienSize.w * (8 / 12);
    const spacingX = alienSize.w * 1.4;
    const spacingY = alienSize.h * 1.7;
    const gridW = (cols - 1) * spacingX + alienSize.w;
    const startX = (W - gridW) / 2;
    const startY = 70 + Math.min(level - 1, 5) * alienSize.h * 0.4;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        aliens.push({
          x: startX + c * spacingX,
          y: startY + r * spacingY,
          w: alienSize.w,
          h: alienSize.h,
          row: r,
          col: c,
          alive: true
        });
      }
    }

    fleet.dir = 1;
    fleet.baseSpeed = 22 + level * 9;
    fleet.animTimer = 0;
    fleet.frame = 0;
    fleet.fireTimer = 1.5;
    fleet.total = aliens.length;
  }

  function startGame() {
    score = 0;
    lives = 3;
    level = 1;
    bullets = [];
    alienBullets = [];
    particles = [];
    player.x = (W - player.w) / 2;
    player.invuln = 1;
    targetX = null;
    fireTimer = 0.3;
    createAliens();
    updateHUD();
    state = 'playing';
    overlay.classList.add('hidden');
  }

  function gameOver() {
    state = 'over';
    const newHi = score > hiScore;
    if (newHi) {
      hiScore = score;
      localStorage.setItem('alienInvadersHi', String(hiScore));
    }
    titleEl.innerHTML = 'GAME<br>OVER';
    messageEl.textContent = newHi ? `NEW HIGH SCORE: ${score}!` : `You scored ${score} points on level ${level}`;
    hiscoreEl.textContent = `HI-SCORE: ${hiScore}`;
    startBtn.textContent = 'PLAY AGAIN';
    overlay.classList.remove('hidden');
  }

  function updateHUD() {
    scoreEl.textContent = score;
    levelEl.textContent = level;
    livesEl.textContent = lives > 0 ? '♥'.repeat(lives) : '—';
  }

  // ---------- Helpers ----------
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function explode(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 180 + 60;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: Math.random() * 0.5 + 0.4,
        max: 0.9,
        size: Math.random() * 3 + 2,
        color
      });
    }
  }

  function vibrate(ms) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  function hitPlayer() {
    if (player.invuln > 0 || state !== 'playing') return;
    lives--;
    updateHUD();
    explode(player.x + player.w / 2, player.y + player.h / 2, '#4cc9f0', 30);
    vibrate(200);
    if (lives <= 0) {
      state = 'dying';
      stateTimer = 1.2;
    } else {
      player.invuln = 2;
    }
  }

  // ---------- Update ----------
  function update(dt) {
    // Stars always move
    for (const s of stars) {
      s.y += s.v * dt;
      if (s.y > H) {
        s.y = 0;
        s.x = Math.random() * W;
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (state === 'dying') {
      stateTimer -= dt;
      updateBullets(dt);
      if (stateTimer <= 0) gameOver();
      return;
    }

    if (state === 'clear') {
      stateTimer -= dt;
      updatePlayer(dt);
      if (stateTimer <= 0) {
        level++;
        updateHUD();
        createAliens();
        state = 'playing';
      }
      return;
    }

    if (state !== 'playing') return;

    updatePlayer(dt);

    // Auto-fire
    fireTimer -= dt;
    if (fireTimer <= 0) {
      bullets.push({ x: player.x + player.w / 2 - 2, y: player.y - 10, w: 4, h: 14 });
      fireTimer = 0.38;
    }

    updateAliens(dt);
    updateBullets(dt);

    // Level clear
    if (!aliens.some(a => a.alive)) {
      state = 'clear';
      stateTimer = 2;
      bullets = [];
      alienBullets = [];
    }
  }

  function updatePlayer(dt) {
    if (player.invuln > 0) player.invuln -= dt;

    if (keys.left || keys.right) {
      targetX = null;
      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      player.x += dir * player.speed * dt;
    } else if (targetX !== null) {
      const goal = targetX - player.w / 2;
      player.x += (goal - player.x) * Math.min(1, dt * 14);
    }
    player.x = Math.max(4, Math.min(W - player.w - 4, player.x));
  }

  function updateAliens(dt) {
    const alive = aliens.filter(a => a.alive);
    if (alive.length === 0) return;

    const progress = 1 - alive.length / fleet.total;
    const speed = fleet.baseSpeed * (1 + progress * 2.8);

    // Animation frame
    fleet.animTimer += dt;
    const animInterval = Math.max(0.12, 0.6 - progress * 0.45);
    if (fleet.animTimer >= animInterval) {
      fleet.animTimer = 0;
      fleet.frame = 1 - fleet.frame;
    }

    // Move horizontally
    const dx = fleet.dir * speed * dt;
    for (const a of alive) a.x += dx;

    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const a of alive) {
      if (a.x < minX) minX = a.x;
      if (a.x + a.w > maxX) maxX = a.x + a.w;
      if (a.y + a.h > maxY) maxY = a.y + a.h;
    }

    const margin = 8;
    if (maxX > W - margin || minX < margin) {
      const shift = maxX > W - margin ? (W - margin) - maxX : margin - minX;
      const drop = alienSize.h * 0.6;
      for (const a of alive) {
        a.x += shift;
        a.y += drop;
      }
      fleet.dir *= -1;
      maxY += drop;
    }

    // Aliens reach player -> game over
    if (maxY >= player.y) {
      lives = 0;
      updateHUD();
      explode(player.x + player.w / 2, player.y + player.h / 2, '#4cc9f0', 30);
      vibrate(300);
      state = 'dying';
      stateTimer = 1.2;
      return;
    }

    // Alien firing from bottom-most in each column
    fleet.fireTimer -= dt;
    if (fleet.fireTimer <= 0) {
      const bottoms = {};
      for (const a of alive) {
        if (!bottoms[a.col] || a.y > bottoms[a.col].y) bottoms[a.col] = a;
      }
      const shooters = Object.values(bottoms);
      const shooter = shooters[Math.floor(Math.random() * shooters.length)];
      alienBullets.push({
        x: shooter.x + shooter.w / 2 - 2.5,
        y: shooter.y + shooter.h,
        w: 5,
        h: 12,
        v: 170 + level * 18
      });
      fleet.fireTimer = Math.max(0.3, 1.3 - level * 0.1) * (0.6 + Math.random() * 0.8);
    }
  }

  function updateBullets(dt) {
    // Player bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y -= 620 * dt;
      if (b.y + b.h < 0) {
        bullets.splice(i, 1);
        continue;
      }
      for (const a of aliens) {
        if (a.alive && overlap(b, a)) {
          a.alive = false;
          bullets.splice(i, 1);
          score += ROWS[a.row].points * level;
          updateHUD();
          explode(a.x + a.w / 2, a.y + a.h / 2, ROWS[a.row].color);
          vibrate(15);
          break;
        }
      }
    }

    // Alien bullets
    const hitbox = {
      x: player.x + player.w * 0.15,
      y: player.y + player.h * 0.2,
      w: player.w * 0.7,
      h: player.h * 0.8
    };
    for (let i = alienBullets.length - 1; i >= 0; i--) {
      const b = alienBullets[i];
      b.y += b.v * dt;
      if (b.y > H) {
        alienBullets.splice(i, 1);
        continue;
      }
      if (state === 'playing' && overlap(b, hitbox)) {
        alienBullets.splice(i, 1);
        hitPlayer();
        continue;
      }
      // Bullets cancel each other out
      for (let j = bullets.length - 1; j >= 0; j--) {
        if (overlap(b, bullets[j])) {
          explode(b.x, b.y, '#ffffff', 5);
          alienBullets.splice(i, 1);
          bullets.splice(j, 1);
          break;
        }
      }
    }
  }

  // ---------- Draw ----------
  function drawShip() {
    const { x, y, w, h } = player;

    // Engine flame
    const flame = h * (0.25 + Math.random() * 0.2);
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.4, y + h);
    ctx.lineTo(x + w * 0.5, y + h + flame);
    ctx.lineTo(x + w * 0.6, y + h);
    ctx.closePath();
    ctx.fill();

    // Hull
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w * 0.62, y + h * 0.38);
    ctx.lineTo(x + w, y + h * 0.75);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h * 0.75);
    ctx.lineTo(x + w * 0.38, y + h * 0.38);
    ctx.closePath();
    ctx.fill();

    // Cockpit
    ctx.fillStyle = '#80ffdb';
    ctx.fillRect(x + w * 0.44, y + h * 0.35, w * 0.12, h * 0.3);

    // Wing tips
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(x, y + h * 0.75, w * 0.08, h * 0.25);
    ctx.fillRect(x + w * 0.92, y + h * 0.75, w * 0.08, h * 0.25);
  }

  function draw() {
    ctx.fillStyle = '#05010f';
    ctx.fillRect(0, 0, W, H);

    // Stars
    ctx.fillStyle = '#ffffff';
    for (const s of stars) {
      ctx.globalAlpha = 0.3 + s.s / 3;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    ctx.globalAlpha = 1;

    // Ground line
    ctx.fillStyle = 'rgba(128, 255, 219, 0.25)';
    ctx.fillRect(0, player.y + player.h + 12, W, 2);

    if (state !== 'menu') {
      // Aliens
      for (const a of aliens) {
        if (!a.alive) continue;
        const img = sprites[a.row][fleet.frame];
        const dw = a.h * (img.width / img.height);
        ctx.drawImage(img, a.x + (a.w - dw) / 2, a.y, dw, a.h);
      }

      // Player
      const showShip = state !== 'dying' && state !== 'over';
      const flicker = player.invuln > 0 && Math.floor(player.invuln * 10) % 2 === 0;
      if (showShip && !flicker) drawShip();

      // Player bullets
      ctx.fillStyle = '#80ffdb';
      for (const b of bullets) ctx.fillRect(b.x, b.y, b.w, b.h);

      // Alien bullets (zigzag)
      ctx.fillStyle = '#ff4d6d';
      for (const b of alienBullets) {
        const off = Math.floor(b.y / 6) % 2 === 0 ? -1.5 : 1.5;
        ctx.fillRect(b.x + off, b.y, b.w, b.h);
      }
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Level clear banner
    if (state === 'clear') {
      ctx.fillStyle = '#ffd60a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.min(W * 0.06, 28)}px 'Press Start 2P', monospace`;
      ctx.fillText('WAVE CLEARED!', W / 2, H / 2 - 20);
      ctx.fillStyle = '#80ffdb';
      ctx.font = `${Math.min(W * 0.035, 16)}px 'Press Start 2P', monospace`;
      ctx.fillText(`LEVEL ${level + 1} INCOMING`, W / 2, H / 2 + 20);
    }
  }

  // ---------- Loop ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- Input ----------
  canvas.addEventListener('pointerdown', e => {
    pointerDown = true;
    targetX = e.clientX;
    e.preventDefault();
  });

  window.addEventListener('pointermove', e => {
    if (pointerDown || e.pointerType === 'mouse') targetX = e.clientX;
  });

  window.addEventListener('pointerup', () => { pointerDown = false; });
  window.addEventListener('pointercancel', () => { pointerDown = false; });

  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if ((e.key === 'Enter' || e.key === ' ') && (state === 'menu' || state === 'over')) {
      e.preventDefault();
      startGame();
    }
  });

  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  startBtn.addEventListener('click', startGame);
  window.addEventListener('resize', resize);

  resize();
  requestAnimationFrame(loop);
});