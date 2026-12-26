const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const coinsEl = document.getElementById("coins");
const scoreEl = document.getElementById("score");
const hiEl = document.getElementById("hi");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySub = document.getElementById("overlaySub");
const playBtn = document.getElementById("playBtn");
const soundBtn = document.getElementById("soundBtn");

const W = canvas.width;
const H = canvas.height;
const GROUND_Y = 304;

const HI_KEY = "super_runner_hi_v1";
let highScore = Number(localStorage.getItem(HI_KEY) || 0);
hiEl.textContent = pad5(highScore);

let audioCtx = null;
let soundEnabled = true;
function playTone(freq, duration, type = "square", volume = 0.08, slideTo = null) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch (_) {}
}

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? "SFX: ON" : "SFX: OFF";
});

const state = {
  mode: "idle",
  speed: 360,
  distance: 0,
  score: 0,
  coins: 0,
  time: 0,
  spawnTimer: 1.1,
  groundScroll: 0,
  cloudScroll: 0,
  hillScroll: 0,
  player: {
    x: 96,
    y: GROUND_Y,
    w: 32,
    h: 44,
    vy: 0,
    grounded: true,
    ducking: false,
    animTimer: 0,
    frame: 0
  },
  obstacles: [],
  blocks: [],
  floatingCoins: [],
  particles: []
};

function pad5(n) {
  return String(Math.floor(n)).padStart(5, "0");
}

function resetGame() {
  state.mode = "playing";
  state.speed = 360;
  state.distance = 0;
  state.score = 0;
  state.coins = 0;
  state.spawnTimer = 0.95;
  state.obstacles = [];
  state.blocks = [];
  state.floatingCoins = [];
  state.particles = [];
  state.player.y = GROUND_Y;
  state.player.vy = 0;
  state.player.grounded = true;
  state.player.ducking = false;
  coinsEl.textContent = "0";
  scoreEl.textContent = "00000";
  overlay.classList.add("hidden");
}

function jump() {
  if (state.mode !== "playing") {
    resetGame();
    return;
  }
  const p = state.player;
  if (p.grounded) {
    p.vy = -660;
    p.grounded = false;
    p.ducking = false;
    playTone(340, 0.12, "square", 0.07, 680);
  }
}

function setDuck(active) {
  if (state.mode !== "playing") return;
  const p = state.player;
  p.ducking = active && p.grounded;
  if (active && !p.grounded) {
    p.vy = Math.max(p.vy + 180, 320);
  }
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    e.preventDefault();
    jump();
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    e.preventDefault();
    setDuck(true);
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowDown" || e.code === "KeyS") {
    setDuck(false);
  }
});

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  jump();
});

playBtn.addEventListener("click", resetGame);

function spawnPattern() {
  const r = Math.random();
  if (r < 0.42) {
    state.obstacles.push({
      type: "goomba",
      x: W + 40,
      y: GROUND_Y,
      w: 36,
      h: 36,
      stomped: false,
      anim: 0
    });
  } else if (r < 0.72) {
    const h = Math.random() < 0.5 ? 54 : 74;
    state.obstacles.push({
      type: "pipe",
      x: W + 40,
      y: GROUND_Y,
      w: 48,
      h
    });
  } else {
    state.obstacles.push({
      type: "shell",
      x: W + 40,
      y: GROUND_Y - 38,
      w: 38,
      h: 28,
      anim: 0
    });
  }

  if (Math.random() < 0.65) {
    const bx = W + 140 + Math.random() * 140;
    const by = GROUND_Y - 102;
    state.blocks.push({
      x: bx,
      y: by,
      size: 34,
      hit: false,
      bump: 0
    });
  }
}

function spawnBurst(x, y, color) {
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
    const spd = 70 + Math.random() * 120;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 60,
      life: 0.45,
      color
    });
  }
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function gameOver() {
  state.mode = "dead";
  playTone(220, 0.28, "sawtooth", 0.09, 75);
  if (state.score > highScore) {
    highScore = Math.floor(state.score);
    localStorage.setItem(HI_KEY, String(highScore));
    hiEl.textContent = pad5(highScore);
  }
  overlayTitle.textContent = "GAME OVER";
  overlaySub.textContent = `Score: ${pad5(state.score)}  •  Coins: ${state.coins}`;
  playBtn.textContent = "PLAY AGAIN";
  overlay.classList.remove("hidden");
}

function update(dt) {
  state.time += dt;
  state.cloudScroll = (state.cloudScroll + state.speed * 0.14 * dt) % W;
  state.hillScroll = (state.hillScroll + state.speed * 0.28 * dt) % W;

  if (state.mode !== "playing") return;

  state.speed = Math.min(760, state.speed + dt * 11);
  state.groundScroll = (state.groundScroll + state.speed * dt) % 48;

  state.distance += state.speed * dt * 0.04;
  state.score = state.distance + state.coins * 25;
  scoreEl.textContent = pad5(state.score);

  const p = state.player;
  const prevBottom = p.y;
  if (!p.grounded) {
    p.vy += 1850 * dt;
    p.y += p.vy * dt;
    if (p.y >= GROUND_Y) {
      p.y = GROUND_Y;
      p.vy = 0;
      p.grounded = true;
    }
  }

  p.animTimer += dt * (state.speed / 360);
  if (p.animTimer >= 0.12) {
    p.animTimer = 0;
    p.frame = (p.frame + 1) % 2;
  }

  const pHeight = p.ducking ? 26 : p.h;
  const pBox = {
    x: p.x + 5,
    y: p.y - pHeight + 3,
    w: p.w - 10,
    h: pHeight - 4
  };

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnPattern();
    const minGap = Math.max(0.68, 1.35 - (state.speed - 360) * 0.0014);
    state.spawnTimer = minGap + Math.random() * 0.65;
  }

  for (let i = state.blocks.length - 1; i >= 0; i--) {
    const b = state.blocks[i];
    b.x -= state.speed * dt;
    if (b.bump > 0) b.bump = Math.max(0, b.bump - dt * 5);

    const bBox = { x: b.x, y: b.y - b.bump * 10, w: b.size, h: b.size };
    if (!b.hit && p.vy < 0 && rectsOverlap(pBox, bBox)) {
      b.hit = true;
      b.bump = 1;
      p.vy = 90;
      state.coins += 1;
      coinsEl.textContent = String(state.coins);
      state.floatingCoins.push({ x: b.x + b.size / 2, y: b.y - 10, vy: -140, life: 0.55 });
      playTone(988, 0.09, "square", 0.07, 1318);
    }

    if (b.x + b.size < -40) state.blocks.splice(i, 1);
  }

  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const o = state.obstacles[i];
    const moveMult = o.type === "shell" ? 1.18 : 1.0;
    o.x -= state.speed * moveMult * dt;
    o.anim += dt * 8;

    if (!o.stomped) {
      const oBox = { x: o.x + 4, y: o.y - o.h + 4, w: o.w - 8, h: o.h - 4 };
      if (rectsOverlap(pBox, oBox)) {
        const stomping =
          (o.type === "goomba" || o.type === "shell") &&
          p.vy > 0 &&
          prevBottom <= o.y - o.h + 18;

        if (stomping) {
          o.stomped = true;
          p.vy = -420;
          p.grounded = false;
          state.score += 100;
          spawnBurst(o.x + o.w / 2, o.y - 12, "#ffd24c");
          playTone(520, 0.1, "square", 0.08, 780);
        } else {
          gameOver();
          break;
        }
      }
    }

    if (o.x + o.w < -60) state.obstacles.splice(i, 1);
  }

  for (let i = state.floatingCoins.length - 1; i >= 0; i--) {
    const fc = state.floatingCoins[i];
    fc.y += fc.vy * dt;
    fc.life -= dt;
    if (fc.life <= 0) state.floatingCoins.splice(i, 1);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 360 * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
}

function drawBackground() {
  ctx.fillStyle = "#5c94fc";
  ctx.fillRect(0, 0, W, GROUND_Y);

  ctx.fillStyle = "#eef6ff";
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 270 - state.cloudScroll) % (W + 140) + (W + 140)) % (W + 140) - 70;
    const cy = 54 + (i % 2) * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy - 6, 24, 0, Math.PI * 2);
    ctx.arc(cx + 46, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#48b058";
  for (let i = 0; i < 4; i++) {
    const hx = ((i * 310 - state.hillScroll) % (W + 220) + (W + 220)) % (W + 220) - 110;
    ctx.beginPath();
    ctx.arc(hx, GROUND_Y, 110, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = "#c84c0c";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = "#58d854";
  ctx.fillRect(0, GROUND_Y, W, 14);

  ctx.fillStyle = "#963304";
  for (let x = -state.groundScroll; x < W + 48; x += 48) {
    ctx.fillRect(x, GROUND_Y + 14, 3, H - GROUND_Y - 14);
    ctx.fillRect(x, GROUND_Y + 34, 48, 3);
  }
}

function drawBlocks() {
  for (const b of state.blocks) {
    const y = b.y - b.bump * 10;
    ctx.fillStyle = b.hit ? "#8c5a2b" : "#f7b52c";
    ctx.fillRect(b.x, y, b.size, b.size);
    ctx.strokeStyle = "#2b1908";
    ctx.lineWidth = 3;
    ctx.strokeRect(b.x, y, b.size, b.size);

    if (!b.hit) {
      ctx.fillStyle = "#fff5cc";
      ctx.font = "900 20px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", b.x + b.size / 2, y + b.size / 2 + 1);
    }
  }

  for (const fc of state.floatingCoins) {
    ctx.fillStyle = "#ffd83b";
    ctx.beginPath();
    ctx.ellipse(fc.x, fc.y, 7, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a5600";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawObstacles() {
  for (const o of state.obstacles) {
    if (o.type === "pipe") {
      ctx.fillStyle = "#2eb82e";
      ctx.fillRect(o.x + 4, o.y - o.h + 16, o.w - 8, o.h - 16);
      ctx.fillStyle = "#45dc45";
      ctx.fillRect(o.x, o.y - o.h, o.w, 18);
      ctx.strokeStyle = "#124d12";
      ctx.lineWidth = 3;
      ctx.strokeRect(o.x + 4, o.y - o.h + 16, o.w - 8, o.h - 16);
      ctx.strokeRect(o.x, o.y - o.h, o.w, 18);
    } else if (o.type === "goomba") {
      if (o.stomped) {
        ctx.fillStyle = "#a8521c";
        ctx.fillRect(o.x, o.y - 10, o.w, 10);
        continue;
      }
      ctx.fillStyle = "#b8581e";
      ctx.beginPath();
      ctx.arc(o.x + o.w / 2, o.y - 20, 18, Math.PI, 0);
      ctx.fill();
      const step = Math.sin(o.anim) > 0 ? 2 : -2;
      ctx.fillStyle = "#2b160a";
      ctx.fillRect(o.x + 3 + step, o.y - 9, 12, 9);
      ctx.fillRect(o.x + 21 - step, o.y - 9, 12, 9);
      ctx.fillStyle = "#fff";
      ctx.fillRect(o.x + 8, o.y - 24, 6, 8);
      ctx.fillRect(o.x + 22, o.y - 24, 6, 8);
      ctx.fillStyle = "#111";
      ctx.fillRect(o.x + 10, o.y - 22, 3, 5);
      ctx.fillRect(o.x + 23, o.y - 22, 3, 5);
    } else if (o.type === "shell") {
      if (o.stomped) continue;
      ctx.fillStyle = "#25b84b";
      ctx.beginPath();
      ctx.ellipse(o.x + o.w / 2, o.y - o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0e4d1e";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#b8f5c7";
      ctx.fillRect(o.x + 8, o.y - o.h / 2 - 4, o.w - 16, 8);
    }
  }
}

function drawPlayer() {
  const p = state.player;
  const h = p.ducking ? 26 : p.h;
  const top = p.y - h;

  ctx.fillStyle = "#e52521";
  ctx.fillRect(p.x + 4, top, 24, 8);
  ctx.fillRect(p.x + 4, top + 6, 28, 4);

  ctx.fillStyle = "#ffcc99";
  ctx.fillRect(p.x + 6, top + 10, 20, p.ducking ? 8 : 12);

  ctx.fillStyle = "#3b1d0a";
  ctx.fillRect(p.x + 21, top + 12, 3, 4);
  if (!p.ducking) ctx.fillRect(p.x + 17, top + 18, 10, 3);

  const bodyTop = top + (p.ducking ? 18 : 22);
  ctx.fillStyle = "#2255dd";
  ctx.fillRect(p.x + 5, bodyTop, 22, h - (bodyTop - top) - 6);

  ctx.fillStyle = "#5c2c0c";
  const legOffset = p.grounded && !p.ducking ? (p.frame === 0 ? 3 : -3) : 0;
  ctx.fillRect(p.x + 3 + legOffset, p.y - 7, 11, 7);
  ctx.fillRect(p.x + 18 - legOffset, p.y - 7, 11, 7);
}

function drawParticles() {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / 0.45);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  update(dt);
  drawBackground();
  drawBlocks();
  drawObstacles();
  drawPlayer();
  drawParticles();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
