const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const coinsEl = document.getElementById("coins");
const stageEl = document.getElementById("stage");
const comboEl = document.getElementById("comboBadge");
const scoreEl = document.getElementById("score");
const hiEl = document.getElementById("hi");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlaySub = document.getElementById("overlaySub");
const playBtn = document.getElementById("playBtn");
const soundBtn = document.getElementById("soundBtn");
const fsBtn = document.getElementById("fsBtn");
const jumpBtn = document.getElementById("jumpBtn");
const duckBtn = document.getElementById("duckBtn");

const HI_KEY = "super_runner_hi_v3";
let highScore = Number(localStorage.getItem(HI_KEY) || 0);

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let groundY = Math.round(viewH * 0.81);
let scale = 1;

// Fixed-timestep physics for ultra-responsive controls
const FIXED_DT = 1 / 120;
let accumulator = 0;

// Responsiveness buffers
const COYOTE_TIME = 0.085;
const JUMP_BUFFER_TIME = 0.13;
let coyoteTimer = 0;
let jumpBufferTimer = 0;
let jumpHeld = false;

function resize() {
  viewW = Math.max(320, window.innerWidth);
  viewH = Math.max(240, window.innerHeight);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const prevGround = groundY;
  groundY = Math.round(viewH * 0.81);
  scale = Math.max(0.75, Math.min(1.65, viewH / 640));

  if (state.player.grounded || state.player.y >= prevGround - 4) {
    state.player.y = groundY;
  }
}

// Retro Web Audio synth
let audioCtx = null;
let soundEnabled = true;
function playTone(freq, duration, type = "square", volume = 0.055, slideTo = null) {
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

fsBtn.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (_) {}
});

document.addEventListener("fullscreenchange", () => {
  fsBtn.textContent = document.fullscreenElement ? "EXIT FULL" : "FULLSCREEN";
  resize();
});

const STAGES = [
  { name: "Daylight Plains", skyTop: "#3b7df8", skyBot: "#9bc8ff", farHill: "#57b96b", nearHill: "#2e8b57", groundTop: "#58d854", groundSoil: "#b9460e", mortar: "#7c2a05", wm: "rgba(255,255,255,0.12)" },
  { name: "Sunset Ridge",   skyTop: "#3c2978", skyBot: "#f28b50", farHill: "#7c4d79", nearHill: "#4d2f5c", groundTop: "#79c952", groundSoil: "#8f3716", mortar: "#5c1f0b", wm: "rgba(255,235,215,0.11)" },
  { name: "Starlight Sky",  skyTop: "#090e24", skyBot: "#1e2e66", farHill: "#1d4559", nearHill: "#13293d", groundTop: "#36a868", groundSoil: "#4f2c3d", mortar: "#2e1622", wm: "rgba(210,230,255,0.09)" }
];

const state = {
  mode: "idle",
  speed: 440,
  distance: 0,
  score: 0,
  coins: 0,
  combo: 1,
  comboTimer: 0,
  stage: 1,
  time: 0,
  spawnTimer: 0.9,
  groundScroll: 0,
  cloudScroll: 0,
  farScroll: 0,
  nearScroll: 0,
  watermarkScroll: 0,
  shake: 0,
  player: {
    x: 120,
    y: 500,
    w: 44,
    h: 62,
    vy: 0,
    grounded: true,
    ducking: false,
    jumpsUsed: 0,
    maxJumps: 2,
    squashX: 1,
    squashY: 1,
    scarfPhase: 0,
    animTimer: 0,
    frame: 0
  },
  obstacles: [],
  blocks: [],
  coinPickups: [],
  rings: [],
  afterimages: [],
  floatingTexts: [],
  particles: [],
  stars: Array.from({ length: 80 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.68,
    r: 0.8 + Math.random() * 1.9,
    tw: Math.random() * Math.PI * 2
  }))
};

function pad5(n) {
  return String(Math.floor(n)).padStart(5, "0");
}
hiEl.textContent = pad5(highScore);

function resetGame() {
  state.mode = "playing";
  state.speed = 440 * scale;
  state.distance = 0;
  state.score = 0;
  state.coins = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.stage = 1;
  state.spawnTimer = 0.85;
  state.shake = 0;
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  state.obstacles = [];
  state.blocks = [];
  state.coinPickups = [];
  state.rings = [];
  state.afterimages = [];
  state.floatingTexts = [];
  state.particles = [];
  const p = state.player;
  p.x = Math.max(88, Math.round(viewW * 0.13));
  p.y = groundY;
  p.vy = 0;
  p.grounded = true;
  p.ducking = false;
  p.jumpsUsed = 0;
  p.squashX = 1;
  p.squashY = 1;
  coinsEl.textContent = "0";
  stageEl.textContent = "1";
  comboEl.textContent = "x1";
  scoreEl.textContent = "00000";
  overlay.classList.add("hidden");
}

function requestJump() {
  if (state.mode !== "playing") {
    resetGame();
    return;
  }
  jumpBufferTimer = JUMP_BUFFER_TIME;
  jumpHeld = true;
}

function releaseJump() {
  jumpHeld = false;
  // Variable jump height cut when releasing early
  if (state.mode === "playing" && state.player.vy < -280 * scale) {
    state.player.vy *= 0.62;
  }
}

function executeJump() {
  const p = state.player;
  if (p.grounded || coyoteTimer > 0) {
    p.vy = -820 * scale;
    p.grounded = false;
    p.ducking = false;
    p.jumpsUsed = 1;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    p.squashX = 0.82;
    p.squashY = 1.22;
    spawnBurst(p.x + p.w * 0.5, groundY, "#ffffff", 7);
    playTone(380, 0.12, "square", 0.055, 760);
  } else if (p.jumpsUsed < p.maxJumps) {
    // Double jump mid-air boost + ring + puff
    p.vy = -740 * scale;
    p.ducking = false;
    p.jumpsUsed += 1;
    jumpBufferTimer = 0;
    p.squashX = 0.78;
    p.squashY = 1.26;
    state.rings.push({ x: p.x + p.w * 0.5, y: p.y - 10 * scale, r: 8 * scale, maxR: 46 * scale, life: 0.34 });
    spawnBurst(p.x + p.w * 0.5, p.y - 6 * scale, "#a8e6ff", 11);
    playTone(580, 0.11, "triangle", 0.07, 1040);
  }
}

function setDuck(active) {
  if (state.mode !== "playing") return;
  const p = state.player;
  p.ducking = active && p.grounded;
  if (active && !p.grounded) {
    p.vy = Math.max(p.vy + 52 * scale, 560 * scale);
    p.squashX = 1.2;
    p.squashY = 0.82;
  }
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    e.preventDefault();
    if (!e.repeat) requestJump();
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    e.preventDefault();
    setDuck(true);
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    releaseJump();
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    setDuck(false);
  }
});

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  requestJump();
});
window.addEventListener("pointerup", () => {
  releaseJump();
  setDuck(false);
});
window.addEventListener("pointercancel", () => {
  releaseJump();
  setDuck(false);
});

jumpBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); requestJump(); });
duckBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); setDuck(true); });
playBtn.addEventListener("click", resetGame);

function spawnPattern() {
  const r = Math.random();
  const baseX = viewW + 60;

  if (r < 0.34) {
    state.obstacles.push({ type: "goomba", x: baseX, y: groundY, w: 48 * scale, h: 48 * scale, stomped: false, anim: 0 });
  } else if (r < 0.62) {
    const h = (Math.random() < 0.5 ? 78 : 114) * scale;
    state.obstacles.push({ type: "pipe", x: baseX, y: groundY, w: 66 * scale, h });
  } else if (r < 0.84) {
    state.obstacles.push({ type: "shell", x: baseX, y: groundY - 54 * scale, w: 54 * scale, h: 36 * scale, anim: 0 });
  } else {
    for (let k = 0; k < 2; k++) {
      state.obstacles.push({ type: "goomba", x: baseX + k * 56 * scale, y: groundY, w: 46 * scale, h: 46 * scale, stomped: false, anim: k * 1.4 });
    }
  }

  if (Math.random() < 0.76) {
    const size = 44 * scale;
    const bx = baseX + 145 * scale + Math.random() * 140 * scale;
    const by = groundY - 146 * scale;
    state.blocks.push({ x: bx, y: by, size, hit: false, bump: 0 });

    if (Math.random() < 0.72) {
      for (let i = 0; i < 3; i++) {
        state.coinPickups.push({
          x: bx + size + 54 * scale + i * 44 * scale,
          y: by - Math.sin((i / 2) * Math.PI) * 38 * scale,
          r: 12 * scale,
          collected: false,
          phase: i * 0.65
        });
      }
    }
  }
}

function spawnBurst(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
    const spd = (95 + Math.random() * 200) * scale;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 100 * scale,
      size: (4 + Math.random() * 5) * scale,
      life: 0.52,
      color
    });
  }
}

function addPopup(x, y, text, color = "#fff37a") {
  state.floatingTexts.push({ x, y, text, color, life: 0.85 });
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function bumpCombo() {
  state.combo = Math.min(8, state.combo + 1);
  state.comboTimer = 3.2;
  comboEl.textContent = `x${state.combo}`;
}

function gameOver() {
  state.mode = "dead";
  state.shake = 13;
  playTone(210, 0.32, "sawtooth", 0.08, 68);
  if (state.score > highScore) {
    highScore = Math.floor(state.score);
    localStorage.setItem(HI_KEY, String(highScore));
    hiEl.textContent = pad5(highScore);
  }
  overlayTitle.textContent = "GAME OVER";
  overlaySub.textContent = `Score ${pad5(state.score)}  •  Coins ${state.coins}  •  Max Combo x${state.combo}`;
  playBtn.textContent = "RUN AGAIN";
  overlay.classList.remove("hidden");
}

function stepPhysics(dt) {
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 40);

  const bgSpeed = state.mode === "playing" ? state.speed : 120 * scale;
  state.cloudScroll = (state.cloudScroll + bgSpeed * 0.14 * dt) % 960;
  state.farScroll = (state.farScroll + bgSpeed * 0.28 * dt) % 1200;
  state.nearScroll = (state.nearScroll + bgSpeed * 0.52 * dt) % 1200;
  state.watermarkScroll = (state.watermarkScroll + bgSpeed * 0.18 * dt) % 520;

  if (state.mode !== "playing") return;

  state.speed = Math.min(1040 * scale, state.speed + dt * 15 * scale);
  state.groundScroll = (state.groundScroll + state.speed * dt) % (64 * scale);

  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 1;
      comboEl.textContent = "x1";
    }
  }

  state.distance += state.speed * dt * 0.032 * (1 + (state.combo - 1) * 0.08);
  state.score = state.distance + state.coins * 30 * state.combo;
  scoreEl.textContent = pad5(state.score);

  const nextStage = 1 + Math.floor(state.score / 950);
  if (nextStage !== state.stage) {
    state.stage = nextStage;
    stageEl.textContent = String(state.stage);
    addPopup(viewW * 0.5, viewH * 0.34, `STAGE ${state.stage}!`, "#9effa8");
    playTone(587, 0.12, "triangle", 0.08, 880);
  }

  const p = state.player;
  const prevBottom = p.y;
  p.w = 44 * scale;
  p.h = 62 * scale;
  p.scarfPhase += dt * (12 + state.speed * 0.015);

  // Squash & stretch recovery
  p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
  p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

  if (p.grounded) {
    coyoteTimer = COYOTE_TIME;
  } else {
    coyoteTimer = Math.max(0, coyoteTimer - dt);
  }

  if (jumpBufferTimer > 0) {
    jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
    if (p.grounded || coyoteTimer > 0 || p.jumpsUsed < p.maxJumps) {
      executeJump();
    }
  }

  if (!p.grounded) {
    const grav = p.vy < 0 && jumpHeld ? 2050 * scale : 2650 * scale;
    p.vy += grav * dt;
    p.y += p.vy * dt;
    if (p.y >= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
      p.jumpsUsed = 0;
      p.squashX = 1.24;
      p.squashY = 0.78;
      spawnBurst(p.x + p.w * 0.5, groundY, "#eef8ee", 6);
    }
  }

  // Run cycle + motion afterimages
  const cycleRate = Math.max(11, state.speed / (34 * scale));
  p.animTimer += dt * cycleRate;
  if (p.animTimer >= 1) {
    p.animTimer -= 1;
    p.frame = (p.frame + 1) % 4;
  }

  if (!p.grounded && Math.random() < dt * 24) {
    state.afterimages.push({ x: p.x, y: p.y, h: p.ducking ? 36 * scale : p.h, alpha: 0.34 });
  }

  const pHeight = p.ducking ? 36 * scale : p.h;
  const pBox = { x: p.x + 6 * scale, y: p.y - pHeight + 4 * scale, w: p.w - 12 * scale, h: pHeight - 6 * scale };

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnPattern();
    const minGap = Math.max(0.58, 1.18 - (state.speed - 440 * scale) * 0.00075);
    state.spawnTimer = minGap + Math.random() * 0.6;
  }

  for (let i = state.blocks.length - 1; i >= 0; i--) {
    const b = state.blocks[i];
    b.x -= state.speed * dt;
    if (b.bump > 0) b.bump = Math.max(0, b.bump - dt * 5.5);

    const bBox = { x: b.x, y: b.y - b.bump * 14 * scale, w: b.size, h: b.size };
    if (!b.hit && p.vy < 0 && rectsOverlap(pBox, bBox)) {
      b.hit = true;
      b.bump = 1;
      p.vy = 110 * scale;
      state.coins += 1;
      bumpCombo();
      coinsEl.textContent = String(state.coins);
      addPopup(b.x + b.size * 0.5, b.y - 16 * scale, `+${30 * state.combo}`, "#ffd83b");
      spawnBurst(b.x + b.size * 0.5, b.y, "#ffd83b", 9);
      playTone(988, 0.09, "square", 0.06, 1318);
    }
    if (b.x + b.size < -80) state.blocks.splice(i, 1);
  }

  for (let i = state.coinPickups.length - 1; i >= 0; i--) {
    const c = state.coinPickups[i];
    c.x -= state.speed * dt;
    if (!c.collected) {
      const cBox = { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 };
      if (rectsOverlap(pBox, cBox)) {
        c.collected = true;
        state.coins += 1;
        bumpCombo();
        coinsEl.textContent = String(state.coins);
        addPopup(c.x, c.y - 10 * scale, `+${30 * state.combo}`, "#ffd83b");
        playTone(1174, 0.08, "square", 0.05, 1568);
      }
    }
    if (c.collected || c.x < -60) state.coinPickups.splice(i, 1);
  }

  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const o = state.obstacles[i];
    const mult = o.type === "shell" ? 1.22 : 1.0;
    o.x -= state.speed * mult * dt;
    o.anim += dt * 10;

    if (!o.stomped) {
      const oBox = { x: o.x + 5 * scale, y: o.y - o.h + 5 * scale, w: o.w - 10 * scale, h: o.h - 5 * scale };
      if (rectsOverlap(pBox, oBox)) {
        const stomping = (o.type === "goomba" || o.type === "shell") && p.vy > 0 && prevBottom <= o.y - o.h + 26 * scale;
        if (stomping) {
          o.stomped = true;
          p.vy = -560 * scale;
          p.grounded = false;
          p.jumpsUsed = 1;
          bumpCombo();
          state.distance += 120 * state.combo;
          state.shake = 5.5;
          p.squashX = 0.84;
          p.squashY = 1.2;
          spawnBurst(o.x + o.w * 0.5, o.y - 14 * scale, "#ffd24c", 14);
          addPopup(o.x + o.w * 0.5, o.y - 26 * scale, `STOMP x${state.combo}!`, "#ffffff");
          playTone(520, 0.11, "square", 0.07, 860);
        } else {
          gameOver();
          break;
        }
      }
    }
    if (o.x + o.w < -100) state.obstacles.splice(i, 1);
  }

  for (let i = state.rings.length - 1; i >= 0; i--) {
    const rg = state.rings[i];
    rg.r += (rg.maxR - rg.r) * Math.min(1, dt * 16);
    rg.life -= dt;
    if (rg.life <= 0) state.rings.splice(i, 1);
  }

  for (let i = state.afterimages.length - 1; i >= 0; i--) {
    const ai = state.afterimages[i];
    ai.x -= state.speed * dt;
    ai.alpha -= dt * 1.3;
    if (ai.alpha <= 0) state.afterimages.splice(i, 1);
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y -= 66 * scale * dt;
    ft.life -= dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 540 * scale * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
}

function drawBackground() {
  const theme = STAGES[(state.stage - 1) % STAGES.length];
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(1, theme.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, groundY);

  if ((state.stage - 1) % STAGES.length === 2) {
    for (const s of state.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 2.2 + s.tw));
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * viewW, s.y * groundY, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Slightly transparent tiled name watermark in the background
  ctx.save();
  ctx.font = `italic 700 ${Math.round(42 * scale)}px Georgia, serif`;
  ctx.fillStyle = theme.wm;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const stepX = 520 * scale;
  const stepY = 128 * scale;
  const offsetX = -(state.watermarkScroll * scale) % stepX;
  for (let y = stepY * 0.7; y < groundY - 24 * scale; y += stepY) {
    const rowShift = (Math.floor(y / stepY) % 2) * (stepX * 0.5);
    for (let x = offsetX - stepX + rowShift; x < viewW + stepX; x += stepX) {
      ctx.fillText("Kevin O'Reilly", x, y);
    }
  }
  ctx.restore();

  // Sun / Moon with halo
  const sunX = viewW * 0.85;
  const sunY = groundY * 0.21;
  const halo = ctx.createRadialGradient(sunX, sunY, 12 * scale, sunX, sunY, 96 * scale);
  halo.addColorStop(0, "rgba(255, 245, 190, 0.55)");
  halo.addColorStop(1, "rgba(255, 245, 190, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 96 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = (state.stage - 1) % STAGES.length === 2 ? "#fff4c2" : "#ffe680";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Clouds
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 290 - state.cloudScroll) % (viewW + 220) + (viewW + 220)) % (viewW + 220) - 110;
    const cy = (65 + (i % 3) * 48) * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 28 * scale, cy - 8 * scale, 30 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 56 * scale, cy, 22 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far hills
  ctx.fillStyle = theme.farHill;
  for (let i = 0; i < 7; i++) {
    const hx = ((i * 280 - state.farScroll) % (viewW + 320) + (viewW + 320)) % (viewW + 320) - 160;
    ctx.beginPath();
    ctx.arc(hx, groundY, 168 * scale, Math.PI, 0);
    ctx.fill();
  }

  // Near hills
  ctx.fillStyle = theme.nearHill;
  for (let i = 0; i < 6; i++) {
    const hx = ((i * 340 - state.nearScroll) % (viewW + 320) + (viewW + 320)) % (viewW + 320) - 160;
    ctx.beginPath();
    ctx.arc(hx, groundY, 112 * scale, Math.PI, 0);
    ctx.fill();
  }

  // Tiled ground
  const tile = 64 * scale;
  ctx.fillStyle = theme.groundSoil;
  ctx.fillRect(0, groundY, viewW, viewH - groundY);
  ctx.fillStyle = theme.groundTop;
  ctx.fillRect(0, groundY, viewW, 18 * scale);

  ctx.fillStyle = theme.mortar;
  for (let x = -state.groundScroll; x < viewW + tile; x += tile) {
    ctx.fillRect(x, groundY + 18 * scale, 4 * scale, viewH - groundY);
    ctx.fillRect(x, groundY + 46 * scale, tile, 4 * scale);
  }
}

function drawCoinShape(x, y, r, phase) {
  const stretch = Math.max(0.25, Math.abs(Math.cos(phase)));
  ctx.fillStyle = "#ffd83b";
  ctx.beginPath();
  ctx.ellipse(x, y, r * stretch, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5 * scale;
  ctx.strokeStyle = "#8a5600";
  ctx.stroke();
}

function drawBlocksAndCoins() {
  for (const b of state.blocks) {
    const y = b.y - b.bump * 14 * scale;
    ctx.fillStyle = b.hit ? "#8c5a2b" : "#f7b52c";
    ctx.fillRect(b.x, y, b.size, b.size);
    ctx.lineWidth = 3.5 * scale;
    ctx.strokeStyle = "#2b1908";
    ctx.strokeRect(b.x, y, b.size, b.size);
    if (!b.hit) {
      ctx.fillStyle = "#fff6cc";
      ctx.font = `900 ${Math.round(24 * scale)}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", b.x + b.size * 0.5, y + b.size * 0.5 + 1);
    }
  }

  for (const c of state.coinPickups) {
    drawCoinShape(c.x, c.y + Math.sin(state.time * 5 + c.phase) * 4 * scale, c.r, state.time * 6 + c.phase);
  }
}

function drawObstacles() {
  for (const o of state.obstacles) {
    if (o.type === "pipe") {
      ctx.fillStyle = "#2eb82e";
      ctx.fillRect(o.x + 5 * scale, o.y - o.h + 22 * scale, o.w - 10 * scale, o.h - 22 * scale);
      ctx.fillStyle = "#4be34b";
      ctx.fillRect(o.x, o.y - o.h, o.w, 24 * scale);
      ctx.lineWidth = 3.5 * scale;
      ctx.strokeStyle = "#124d12";
      ctx.strokeRect(o.x + 5 * scale, o.y - o.h + 22 * scale, o.w - 10 * scale, o.h - 22 * scale);
      ctx.strokeRect(o.x, o.y - o.h, o.w, 24 * scale);
    } else if (o.type === "goomba") {
      if (o.stomped) {
        ctx.fillStyle = "#a8521c";
        ctx.fillRect(o.x, o.y - 12 * scale, o.w, 12 * scale);
        continue;
      }
      ctx.fillStyle = "#b8581e";
      ctx.beginPath();
      ctx.arc(o.x + o.w * 0.5, o.y - 26 * scale, o.w * 0.5, Math.PI, 0);
      ctx.fill();
      const step = Math.sin(o.anim) > 0 ? 3 * scale : -3 * scale;
      ctx.fillStyle = "#2b160a";
      ctx.fillRect(o.x + 4 * scale + step, o.y - 12 * scale, 16 * scale, 12 * scale);
      ctx.fillRect(o.x + o.w - 20 * scale - step, o.y - 12 * scale, 16 * scale, 12 * scale);
      ctx.fillStyle = "#fff";
      ctx.fillRect(o.x + 10 * scale, o.y - 32 * scale, 8 * scale, 11 * scale);
      ctx.fillRect(o.x + o.w - 18 * scale, o.y - 32 * scale, 8 * scale, 11 * scale);
      ctx.fillStyle = "#111";
      ctx.fillRect(o.x + 13 * scale, o.y - 29 * scale, 4 * scale, 7 * scale);
      ctx.fillRect(o.x + o.w - 16 * scale, o.y - 29 * scale, 4 * scale, 7 * scale);
    } else if (o.type === "shell") {
      if (o.stomped) continue;
      ctx.fillStyle = "#25b84b";
      ctx.beginPath();
      ctx.ellipse(o.x + o.w * 0.5, o.y - o.h * 0.5, o.w * 0.5, o.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3.5 * scale;
      ctx.strokeStyle = "#0e4d1e";
      ctx.stroke();
      ctx.fillStyle = "#b8f5c7";
      ctx.fillRect(o.x + 10 * scale, o.y - o.h * 0.5 - 5 * scale, o.w - 20 * scale, 10 * scale);
    }
  }
}

function drawPlayer() {
  const p = state.player;

  // Motion afterimages
  for (const ai of state.afterimages) {
    ctx.fillStyle = `rgba(120, 210, 255, ${Math.max(0, ai.alpha).toFixed(2)})`;
    ctx.fillRect(ai.x + 6 * scale, ai.y - ai.h + 8 * scale, p.w - 12 * scale, ai.h - 8 * scale);
  }

  // Ground shadow
  const distRatio = Math.max(0, 1 - (groundY - p.y) / (280 * scale));
  ctx.fillStyle = `rgba(0, 0, 0, ${(0.28 * distRatio).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(p.x + p.w * 0.5, groundY + 4 * scale, p.w * 0.48 * distRatio, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const h = p.ducking ? 36 * scale : p.h;
  const bob = p.grounded && !p.ducking ? Math.abs(Math.sin(p.scarfPhase * 0.5)) * -3 * scale : 0;

  ctx.save();
  ctx.translate(p.x + p.w * 0.5, p.y + bob);
  ctx.scale(p.squashX, p.squashY);

  const top = -h;

  // Flowing red scarf
  ctx.strokeStyle = "#ff453a";
  ctx.lineWidth = 7 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-12 * scale, top + 24 * scale);
  ctx.quadraticCurveTo(
    -26 * scale,
    top + 22 * scale + Math.sin(p.scarfPhase) * 8 * scale,
    -38 * scale,
    top + 29 * scale + Math.cos(p.scarfPhase) * 9 * scale
  );
  ctx.stroke();

  // Cap
  ctx.fillStyle = "#e52521";
  ctx.fillRect(-17 * scale, top, 32 * scale, 11 * scale);
  ctx.fillRect(-17 * scale, top + 8 * scale, 38 * scale, 6 * scale);

  // Face
  ctx.fillStyle = "#ffcc99";
  ctx.fillRect(-14 * scale, top + 14 * scale, 27 * scale, p.ducking ? 10 * scale : 16 * scale);

  // Eye & mustache
  ctx.fillStyle = "#2b160a";
  ctx.fillRect(6 * scale, top + 16 * scale, 4 * scale, 6 * scale);
  if (!p.ducking) ctx.fillRect(1 * scale, top + 25 * scale, 13 * scale, 4 * scale);

  // Overalls + gold buttons
  const bodyTop = top + (p.ducking ? 24 * scale : 30 * scale);
  ctx.fillStyle = "#2255dd";
  ctx.fillRect(-15 * scale, bodyTop, 30 * scale, h - (bodyTop - top) - 9 * scale);
  ctx.fillStyle = "#ffd83b";
  ctx.fillRect(-8 * scale, bodyTop + 5 * scale, 4 * scale, 4 * scale);
  ctx.fillRect(6 * scale, bodyTop + 5 * scale, 4 * scale, 4 * scale);

  // Animated 4-frame run legs
  ctx.fillStyle = "#5c2c0c";
  if (!p.grounded) {
    ctx.fillRect(-18 * scale, -14 * scale, 15 * scale, 9 * scale);
    ctx.fillRect(6 * scale, -9 * scale, 15 * scale, 9 * scale);
  } else if (p.ducking) {
    ctx.fillRect(-16 * scale, -9 * scale, 17 * scale, 9 * scale);
    ctx.fillRect(4 * scale, -9 * scale, 16 * scale, 9 * scale);
  } else {
    const legA = Math.sin(p.frame * Math.PI * 0.5) * 9 * scale;
    const legB = -legA;
    ctx.fillRect(-11 * scale + legA, -9 * scale, 14 * scale, 9 * scale);
    ctx.fillRect(-3 * scale + legB, -9 * scale, 14 * scale, 9 * scale);
  }

  ctx.restore();
}

function drawEffects() {
  for (const rg of state.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, rg.life / 0.34);
    ctx.strokeStyle = "#b8ecff";
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.ellipse(rg.x, rg.y, rg.r, rg.r * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / 0.52);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  for (const ft of state.floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life / 0.85);
    ctx.font = `900 ${Math.round(18 * scale)}px monospace`;
    ctx.fillStyle = ft.color;
    ctx.strokeStyle = "#141824";
    ctx.lineWidth = 4 * scale;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;
}

window.addEventListener("resize", resize);
resize();

let last = performance.now();
function loop(now) {
  const frameDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    stepPhysics(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  ctx.save();
  if (state.shake > 0) {
    const sx = (Math.random() - 0.5) * state.shake;
    const sy = (Math.random() - 0.5) * state.shake;
    ctx.translate(sx, sy);
  }
  drawBackground();
  drawBlocksAndCoins();
  drawObstacles();
  drawPlayer();
  drawEffects();
  ctx.restore();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
