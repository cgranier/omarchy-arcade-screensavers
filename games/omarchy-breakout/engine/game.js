.pragma library

// =============================================================================
// OMARCHY BREAKOUT — Neon Pixel-Art Arkanoid with Omarchy Logo Brick Mosaics
// =============================================================================

var WORLD_HEIGHT = 292;
var PLAY_W = 416;

// Brick mosaics (16 cols x 9 rows; '.'=empty, C/Y/M/G/R/A/O = theme color, uppercase 2HP armor on 'X')
var MOSAICS = [
  {
    name: "O-MAZE CORE",
    rows: [
      "..AAAAAAAAAAAA..",
      "..A..........A..",
      "..A.CCCCCCCC.A..",
      "..A.C......C.A..",
      "..A.C.YYYY.C.A..",
      "..A...Y..Y...A..",
      "..A.CCC..CCC.A..",
      "..A..........A..",
      "..AAAAAAAAAAAA.."
    ]
  },
  {
    name: "OMARCHY WORDMARK",
    rows: [
      ".CC.M.M.AA.RR...",
      "C..CMMM.A.AR.R..",
      "C..CM.M.AA.RR...",
      ".CC.M.M.A.AR.R..",
      "................",
      "..GGG.H.H.Y.Y...",
      ".G....HHH..Y....",
      ".G....H.H..Y....",
      "..GGG.H.H..Y...."
    ]
  },
  {
    name: "ARCH FORTRESS",
    rows: [
      ".......AA.......",
      "......ACCA......",
      ".....ACYYCA.....",
      "....ACYYYYCA....",
      "...ACC....CCA...",
      "..AACC....CCAA..",
      ".AA..GGGGGG..AA.",
      "AA..G.MMMM.G..AA",
      "RRRR........RRRR"
    ]
  },
  {
    name: "HYPER MATRIX",
    rows: [
      "CC.GG.YY.MM.RR..",
      ".CC.GG.YY.MM.RR.",
      "..CC.GG.YY.MM.RR",
      "AA.CC.GG.YY.MM..",
      ".AA.CC.GG.YY.MM.",
      "..AA.CC.GG.YY.MM",
      "RR.MM.YY.GG.CC..",
      ".RR.MM.YY.GG.CC.",
      "..AAAAAAAAAAAA.."
    ]
  }
];

var CAPSULES = [
  { kind: "multi", label: "MULTIBALL x3", color: "brightCyan" },
  { kind: "wide",  label: "WIDE PADDLE",  color: "brightGreen" },
  { kind: "fire",  label: "FIREBALL!",    color: "brightYellow" },
  { kind: "laser", label: "LASER PADDLE", color: "brightMagenta" }
];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function colorKeyForChar(ch) {
  switch (ch) {
    case "C": return "brightCyan";
    case "Y": return "brightYellow";
    case "M": return "brightMagenta";
    case "G": return "brightGreen";
    case "R": return "brightRed";
    case "H": return "orange";
    default:  return "accent";
  }
}

function buildStageBricks(stageIdx) {
  var m = MOSAICS[((stageIdx % MOSAICS.length) + MOSAICS.length) % MOSAICS.length];
  var bricks = [];
  var cols = 16;
  var bw = 22, bh = 11, gap = 2;
  var totalW = cols * (bw + gap) - gap;
  var startX = Math.round((PLAY_W - totalW) * 0.5);
  var startY = 44;

  for (var r = 0; r < m.rows.length; r++) {
    var line = m.rows[r];
    for (var c = 0; c < line.length; c++) {
      var ch = line.charAt(c);
      if (ch === "." || ch === " ") continue;
      var armor = (r === 0 || ch === "Y") ? 2 : 1;
      bricks.push({
        x: startX + c * (bw + gap),
        y: startY + r * (bh + gap),
        w: bw, h: bh,
        hp: armor, maxHp: armor,
        colorKey: colorKeyForChar(ch)
      });
    }
  }
  return { name: m.name, bricks: bricks };
}

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startStage = Math.max(0, opts.initialStage || 0);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    stageIdx: startStage,
    stageName: "",
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    stageBannerTimer: 1.5,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    lives: 3,
    combo: 0,
    overclocked: false,
    newRecordEvent: null,
    sfxQueue: [],
    paddle: {
      x: PLAY_W * 0.5,
      y: 262,
      baseW: 70,
      w: 70,
      h: 8,
      wideTimer: 0,
      laserTimer: 0,
      fireCd: 0,
      dashTimer: 0,
      dashCd: 0
    },
    serveGraceTimer: 0.65,
    serveHeld: manualMode,
    pointerX: -1,
    fireballTimer: 0,
    balls: [],
    bricks: [],
    capsules: [],
    lasers: [],
    particles: [],
    shockwaves: [],
    popups: [],
    input: { left: false, right: false, primary: false, dash: false }
  };

  loadStage(state, startStage);
  return state;
}

function spawnBall(state, x, y, vx, vy) {
  state.balls.push({
    x: x, y: y, vx: vx, vy: vy, r: 4, trail: []
  });
}

function loadStage(state, stageIdx) {
  state.stageIdx = stageIdx;
  var built = buildStageBricks(stageIdx);
  state.stageName = built.name;
  state.bricks = built.bricks;
  state.capsules = [];
  state.lasers = [];
  state.balls = [];
  state.stageBannerTimer = 1.5;
  state.serveGraceTimer = 0.65;
  state.serveHeld = state.manualMode;
  state.paddle.x = PLAY_W * 0.5;
  var ang = -Math.PI * 0.38 - Math.random() * 0.24;
  var spd = 158 + Math.min(55, stageIdx * 14);
  spawnBall(state, PLAY_W * 0.5, 248, Math.cos(ang) * spd, Math.sin(ang) * spd);
}

function loadSavedScores(state, obj) {
  if (!state || !obj || typeof obj !== "object") return;
  var best = Number(obj.bestScore || 0);
  if (isFinite(best) && best > state.bestScore) state.bestScore = best;
}

function setThemeName(state, name, announce) {
  if (!state) return;
  var clean = String(name || "").replace(/^\s+|\s+$/g, "").replace(/[-_]+/g, " ").toUpperCase();
  if (!clean) return;
  var changed = state.themeName !== "" && state.themeName !== clean;
  state.themeName = clean;
  if (announce && changed) {
    state.themeToastTimer = 1.8;
    state.impactFlashTimer = 0.045;
    state.impactFlashColor = "accent";
  }
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (state.sfxQueue.length < 16) state.sfxQueue.push({ name: name, extra: extra || 0 });
}

function spawnBurst(state, x, y, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    var spd = 25 + Math.random() * 95;
    state.particles.push({
      x: x, y: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      size: Math.random() < 0.45 ? 3 : 2, life: 0.30 + Math.random() * 0.32, maxLife: 0.62, colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({ x: x, y: y, vy: -22, text: text, colorKey: colorKey || "brightFg", life: 1.0, maxLife: 1.0 });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({ x: x, y: y, r: 4, maxR: maxR || 44, life: 0.28, maxLife: 0.28, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false; state.input.right = false; state.input.primary = false; state.input.dash = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.stageBannerTimer = 0;
  state.hitstopTimer = 0.05;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  spawnShockwave(state, state.paddle.x, state.paddle.y, 48, "cyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, state.paddle.x, state.paddle.y - 14, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0; state.lives = 3; state.combo = 0; state.overclocked = false;
  state.fireballTimer = 0; state.paddle.wideTimer = 0; state.paddle.laserTimer = 0;
  state.phase = "playing";
  loadStage(state, 0);
}
function nextStage(state) { loadStage(state, state.stageIdx + 1); }
function generateRandom(state) { loadStage(state, state.stageIdx + 1); }
function jumpToStage(state, idx) { loadStage(state, Math.max(0, idx || 0)); }

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") { state.input.left = active; if (active) state.pointerX = -1; }
  else if (name === "right") { state.input.right = active; if (active) state.pointerX = -1; }
  else if (name === "primary" || name === "up" || name === "rotCW") {
    state.input.primary = active;
    if (active && state.serveHeld) {
      state.serveHeld = false;
      state.serveGraceTimer = 0;
      emitSfx(state, "rotate");
    }
  }
  else if (name === "secondary" || name === "hold") { if (active) state.input.dash = true; }
}

function setPointer(state, normX) {
  if (!state || !state.manualMode) return;
  state.pointerX = Math.max(0, Math.min(1, normX)) * PLAY_W;
}

function hitBrick(state, bi, fromFireball) {
  var br = state.bricks[bi];
  br.hp = fromFireball ? 0 : (br.hp - 1);
  state.combo++;
  if (state.combo >= 8 && !state.overclocked) {
    state.overclocked = true;
    spawnPopup(state, br.x + br.w * 0.5, br.y, "OVERCLOCKED!", "brightGreen");
  }
  var pts = (br.hp <= 0 ? 50 : 20) * (state.overclocked ? 2 : 1);
  state.score += pts;
  spawnBurst(state, br.x + br.w * 0.5, br.y + br.h * 0.5, br.colorKey, br.hp <= 0 ? 8 : 4);
  emitSfx(state, br.hp <= 0 ? "pkg" : "move", state.combo);

  if (br.hp <= 0) {
    if (Math.random() < 0.16 && state.capsules.length < 3) {
      var cap = CAPSULES[Math.floor(Math.random() * CAPSULES.length)];
      state.capsules.push({ x: br.x + br.w * 0.5, y: br.y + br.h * 0.5, kind: cap.kind, label: cap.label, color: cap.color });
    }
    state.bricks.splice(bi, 1);
  }
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);
  if (state.hitstopTimer > 0) { state.hitstopTimer = Math.max(0, state.hitstopTimer - dt); return; }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.1) restartGame(state);
    return;
  }

  var pad = state.paddle;
  if (pad.wideTimer > 0) pad.wideTimer = Math.max(0, pad.wideTimer - dt);
  if (pad.laserTimer > 0) pad.laserTimer = Math.max(0, pad.laserTimer - dt);
  if (pad.fireCd > 0) pad.fireCd = Math.max(0, pad.fireCd - dt);
  if (pad.dashTimer > 0) pad.dashTimer = Math.max(0, pad.dashTimer - dt);
  if (pad.dashCd > 0) pad.dashCd = Math.max(0, pad.dashCd - dt);
  if (state.fireballTimer > 0) state.fireballTimer = Math.max(0, state.fireballTimer - dt);

  var targetW = pad.wideTimer > 0 ? 96 : pad.baseW;
  pad.w += (targetW - pad.w) * Math.min(1, 10 * dt);

  // Move paddle (Manual or Smooth Predictive Edge-Spin Auto-AI!)
  var moveDir = 0;
  var wantFire = false;
  if (state.manualMode) {
    if (state.input.left) moveDir -= 1;
    if (state.input.right) moveDir += 1;
    wantFire = state.input.primary;
    if (state.input.dash && pad.dashCd <= 0) {
      pad.dashTimer = 0.16; pad.dashCd = 0.9;
      emitSfx(state, "dash");
    }
    state.input.dash = false;
  } else {
    // Track lowest descending ball, adding slight purposeful edge offset so angles stay lively!
    var targetX = PLAY_W * 0.5;
    var bestY = -1;
    for (var bi = 0; bi < state.balls.length; bi++) {
      var b = state.balls[bi];
      if (b.vy > 0 && b.y > bestY) {
        bestY = b.y;
        targetX = b.x + Math.sin(state.time * 1.9 + bi) * 14;
      }
    }
    if (bestY < 0 && state.capsules.length > 0) targetX = state.capsules[0].x;
    else if (bestY < 0 && state.balls.length > 0) targetX = state.balls[0].x;
    var diff = targetX - pad.x;
    if (Math.abs(diff) > 3) moveDir = Math.max(-1, Math.min(1, diff / 18));
    wantFire = pad.laserTimer > 0;
  }

  var padSpd = pad.dashTimer > 0 ? 420 : 255;
  if (state.manualMode && state.pointerX >= 0 && moveDir === 0) {
    var clampedPtr = Math.max(pad.w * 0.5 + 4, Math.min(PLAY_W - pad.w * 0.5 - 4, state.pointerX));
    pad.x += (clampedPtr - pad.x) * Math.min(1, 22 * dt);
  } else {
    pad.x = Math.max(pad.w * 0.5 + 4, Math.min(PLAY_W - pad.w * 0.5 - 4, pad.x + moveDir * padSpd * dt));
  }

  // Twin Laser Cannon
  if (wantFire && pad.laserTimer > 0 && pad.fireCd <= 0) {
    pad.fireCd = 0.24;
    state.lasers.push({ x: pad.x - pad.w * 0.36, y: pad.y - 6 });
    state.lasers.push({ x: pad.x + pad.w * 0.36, y: pad.y - 6 });
    emitSfx(state, "jump");
  }

  for (var li = state.lasers.length - 1; li >= 0; li--) {
    var lz = state.lasers[li];
    lz.y -= 320 * dt;
    if (lz.y < 24) { state.lasers.splice(li, 1); continue; }
    for (var k = state.bricks.length - 1; k >= 0; k--) {
      var br = state.bricks[k];
      if (lz.x >= br.x && lz.x <= br.x + br.w && lz.y >= br.y && lz.y <= br.y + br.h) {
        hitBrick(state, k, false);
        state.lasers.splice(li, 1);
        break;
      }
    }
  }

  if (state.serveHeld && state.manualMode) {
    if (state.balls.length === 1) {
      state.balls[0].x = pad.x;
      state.balls[0].y = pad.y - 10;
    }
    return;
  }
  if (state.serveGraceTimer > 0) {
    state.serveGraceTimer = Math.max(0, state.serveGraceTimer - dt);
    if (state.balls.length === 1) {
      state.balls[0].x = pad.x;
      state.balls[0].y = pad.y - 10;
    }
    return;
  }

  // Update balls
  for (var i = state.balls.length - 1; i >= 0; i--) {
    var ball = state.balls[i];
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 9) ball.trail.shift();

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Wall bounces
    if (ball.x - ball.r < 4) { ball.x = 4 + ball.r; ball.vx = Math.abs(ball.vx); emitSfx(state, "lock"); }
    if (ball.x + ball.r > PLAY_W - 4) { ball.x = PLAY_W - 4 - ball.r; ball.vx = -Math.abs(ball.vx); emitSfx(state, "lock"); }
    if (ball.y - ball.r < 26) { ball.y = 26 + ball.r; ball.vy = Math.abs(ball.vy); emitSfx(state, "lock"); }

    // Paddle bounce with spin control
    if (ball.vy > 0 && ball.y + ball.r >= pad.y - 4 && ball.y - ball.r <= pad.y + 6 &&
        ball.x >= pad.x - pad.w * 0.5 - 3 && ball.x <= pad.x + pad.w * 0.5 + 3) {
      var rel = (ball.x - pad.x) / (pad.w * 0.5);
      rel = Math.max(-0.92, Math.min(0.92, rel));
      var spd = Math.min(265, Math.hypot(ball.vx, ball.vy) * 1.012);
      var ang = -Math.PI * 0.5 + rel * 1.05;
      ball.vx = Math.cos(ang) * spd;
      ball.vy = Math.sin(ang) * spd;
      ball.y = pad.y - 4 - ball.r;
      state.combo = 0;
      state.overclocked = false;
      spawnBurst(state, ball.x, pad.y - 4, "brightCyan", 5);
      emitSfx(state, "rotate");
    }

    // Brick collisions
    for (var j = state.bricks.length - 1; j >= 0; j--) {
      var br2 = state.bricks[j];
      if (ball.x + ball.r > br2.x && ball.x - ball.r < br2.x + br2.w &&
          ball.y + ball.r > br2.y && ball.y - ball.r < br2.y + br2.h) {
        var fire = state.fireballTimer > 0;
        if (!fire) {
          var overlapL = (ball.x + ball.r) - br2.x;
          var overlapR = (br2.x + br2.w) - (ball.x - ball.r);
          var overlapT = (ball.y + ball.r) - br2.y;
          var overlapB = (br2.y + br2.h) - (ball.y - ball.r);
          if (Math.min(overlapL, overlapR) < Math.min(overlapT, overlapB)) ball.vx = -ball.vx;
          else ball.vy = -ball.vy;
        }
        hitBrick(state, j, fire);
        break;
      }
    }

    // Prevent endless near-horizontal bounce loops!
    var curSpd = Math.hypot(ball.vx, ball.vy);
    var minVy = 52;
    if (curSpd > minVy && Math.abs(ball.vy) < minVy) {
      ball.vy = (ball.vy >= 0 ? 1 : -1) * minVy;
      ball.vx = (ball.vx >= 0 ? 1 : -1) * Math.sqrt(Math.max(1, curSpd * curSpd - minVy * minVy));
    }

    // Bottom out
    if (ball.y > WORLD_HEIGHT + 8) {
      state.balls.splice(i, 1);
    }
  }

  // All balls lost
  if (state.balls.length === 0) {
    state.lives--;
    state.combo = 0;
    state.overclocked = false;
    state.shakeMag = 4.0; state.shakeTime = 0.22;
    emitSfx(state, state.lives > 0 ? "hurt" : "gameover");
    if (state.lives <= 0) {
      state.phase = "gameover";
      state.phaseTimer = 0;
    } else {
      state.serveGraceTimer = 0.65;
      state.serveHeld = state.manualMode;
      spawnBall(state, pad.x, 244, 92 * (Math.random() < 0.5 ? 1 : -1), -135);
    }
  }

  // Capsules
  for (var ci = state.capsules.length - 1; ci >= 0; ci--) {
    var cap = state.capsules[ci];
    cap.y += 88 * dt;
    if (cap.y > WORLD_HEIGHT - 12) { state.capsules.splice(ci, 1); continue; }
    if (Math.abs(cap.x - pad.x) < pad.w * 0.5 + 6 && Math.abs(cap.y - pad.y) < 10) {
      if (cap.kind === "multi" && state.balls.length > 0) {
        var ref = state.balls[0];
        spawnBall(state, ref.x, ref.y, -ref.vx + 45, -Math.abs(ref.vy));
        spawnBall(state, ref.x, ref.y, ref.vx - 45, -Math.abs(ref.vy));
      } else if (cap.kind === "wide") {
        pad.wideTimer = 12.0;
      } else if (cap.kind === "fire") {
        state.fireballTimer = 8.0;
      } else if (cap.kind === "laser") {
        pad.laserTimer = 10.0;
      }
      state.score += 200;
      spawnShockwave(state, pad.x, pad.y, 44, cap.color);
      spawnPopup(state, pad.x, pad.y - 14, cap.label, cap.color);
      emitSfx(state, "levelup");
      state.capsules.splice(ci, 1);
    }
  }

  // Stage Clear!
  if (state.bricks.length === 0) {
    state.score += 1000;
    spawnShockwave(state, PLAY_W * 0.5, 120, 95, "brightGreen");
    spawnPopup(state, PLAY_W * 0.5, 120, "MOSAIC SHATTERED! +1000", "brightGreen");
    emitSfx(state, "victory");
    loadStage(state, state.stageIdx + 1);
  }

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i]; p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 180 * dt;
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s]; sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(s, 1); continue; }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j]; pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "orange": return pal.orange;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
  }
}

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  var grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, pal.darkerBg);
  grad.addColorStop(0.6, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - PLAY_W) * 0.5 + shakeX);

  // Arena frame
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.65;
  ctx.fillRect(ox + 2, 24, PLAY_W - 4, WORLD_HEIGHT - 40);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox + 3, 25, PLAY_W - 6, WORLD_HEIGHT - 42);

  // Bricks
  for (var i = 0; i < state.bricks.length; i++) {
    var br = state.bricks[i];
    var col = palColor(pal, br.colorKey);
    ctx.fillStyle = col;
    ctx.fillRect(ox + br.x, br.y + shakeY, br.w, br.h);
    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = br.hp >= 2 ? 0.16 : 0.35;
    ctx.fillRect(ox + br.x + 2, br.y + 2 + shakeY, br.w - 4, br.h - 4);
    ctx.globalAlpha = 1;
    // Top specular highlight
    ctx.fillStyle = pal.brightFg;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(ox + br.x + 1, br.y + 1 + shakeY, br.w - 2, 1.5);
    ctx.globalAlpha = 1;
  }

  // Capsules
  for (var ci = 0; ci < state.capsules.length; ci++) {
    var cap = state.capsules[ci];
    ctx.fillStyle = palColor(pal, cap.color);
    ctx.fillRect(Math.round(ox + cap.x - 8), Math.round(cap.y - 4 + shakeY), 16, 8);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(ox + cap.x - 5), Math.round(cap.y - 1 + shakeY), 10, 2);
  }

  // Lasers
  for (var li = 0; li < state.lasers.length; li++) {
    ctx.fillStyle = pal.brightMagenta;
    ctx.fillRect(Math.round(ox + state.lasers[li].x - 1), Math.round(state.lasers[li].y + shakeY), 2, 8);
  }

  // Paddle
  var pad = state.paddle;
  var px = Math.round(ox + pad.x - pad.w * 0.5);
  var py = Math.round(pad.y - 4 + shakeY);
  ctx.fillStyle = pad.laserTimer > 0 ? pal.brightMagenta : (pad.wideTimer > 0 ? pal.brightGreen : pal.accent);
  ctx.fillRect(px, py, Math.round(pad.w), pad.h);
  ctx.fillStyle = pal.brightCyan;
  ctx.fillRect(px + 4, py + 1.5, Math.round(pad.w) - 8, 2);
  if (pad.laserTimer > 0) {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(px + 2, py - 3, 3, 3);
    ctx.fillRect(px + Math.round(pad.w) - 5, py - 3, 3, 3);
  }

  // Balls & glowing ribbon trail (plus aim arrow when held for launch!)
  for (var bi = 0; bi < state.balls.length; bi++) {
    var ball = state.balls[bi];
    var bCol = state.fireballTimer > 0 ? pal.brightYellow : pal.brightCyan;
    for (var ti = 0; ti < ball.trail.length; ti++) {
      ctx.globalAlpha = (ti / ball.trail.length) * (pal.isLight ? 0.48 : 0.35);
      ctx.fillStyle = bCol;
      var tr = ball.trail[ti];
      ctx.beginPath(); ctx.arc(ox + tr.x, tr.y + shakeY, ball.r * (0.4 + 0.5 * ti / ball.trail.length), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = bCol;
    ctx.beginPath(); ctx.arc(ox + ball.x, ball.y + shakeY, ball.r, 0, Math.PI * 2); ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = pal.brightFg;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.round(ox + ball.x - 1.5), Math.round(ball.y - 1.5 + shakeY), 2, 2);

    if (state.serveHeld && state.manualMode && bi === 0) {
      var aimAng = Math.atan2(ball.vy, ball.vx);
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + ball.x, ball.y + shakeY);
      ctx.lineTo(ox + ball.x + Math.cos(aimAng) * 22, ball.y + shakeY + Math.sin(aimAng) * 22);
      ctx.stroke();
      ctx.font = "bold 6.5px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.brightYellow;
      ctx.fillText("PRESS SPACE TO LAUNCH", ox + pad.x, pad.y - 26);
      ctx.textAlign = "left";
    }
  }

  // Shockwaves, Particles, Popups
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox + sw.x, sw.y + shakeY, sw.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(pt.y + shakeY), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(pop.y + shakeY) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(pop.y + shakeY));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("OMARCHY BREAKOUT", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("STAGE " + (state.stageIdx + 1) + ": " + state.stageName + "  •  BALLS " + state.lives, viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 224, 38, "PLAYER 1 JOINED!", "A/D PADDLE • SPACE LASER • SHIFT DASH", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "OUT OF BALLS", "SCORE " + state.score + "  •  RESTARTING...", pal.brightRed, pal, 1);
  } else if (state.stageBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 190, 24, "STAGE " + (state.stageIdx + 1) + " • " + state.stageName, "", pal.accent, pal, Math.min(1, state.stageBannerTimer * 1.6));
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : ((state.stageBannerTimer > 0 || state.waveBannerTimer > 0 || state.sectorBannerTimer > 0 || state.workspaceBannerTimer > 0) ? 88 : 56);
    drawBanner(ctx, viewW, toastY, 168, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.78;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.globalAlpha = 1;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] PADDLE  [SPACE] LASER  [SHIFT] DASH  [1-4] STAGE  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
  } else if (state.showAttractHint) {
    ctx.fillStyle = pal.fg;
    ctx.globalAlpha = 0.70 + 0.30 * Math.sin(state.time * 3.0);
    ctx.fillText("PRESS SPACE TO PLAY  •  MOVE MOUSE OR ESC TO EXIT", viewW * 0.5, WORLD_HEIGHT - 4);
    ctx.globalAlpha = 0.72;
    ctx.textAlign = "right";
    ctx.font = "6px monospace";
    ctx.fillStyle = pal.fg;
    ctx.fillText("@cgranier • Neon", viewW - 8, WORLD_HEIGHT - 4);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "left";

  ctx.fillStyle = pal.isLight ? "rgba(0,0,0,0.020)" : "rgba(0,0,0,0.065)";
  for (var sl = 0; sl < WORLD_HEIGHT; sl += 4) ctx.fillRect(0, sl, viewW, 1);
  ctx.restore();
}

function drawBanner(ctx, viewW, by, bw, bh, title, sub, borderCol, pal, alpha, credit) {
  var bx = Math.round((viewW - bw) * 0.5);
  var h = credit ? Math.max(bh, 47) : bh;
  ctx.globalAlpha = alpha * 0.94;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, h);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, h - 2);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 10px monospace";
  ctx.fillStyle = borderCol;
  ctx.fillText(title, bx + bw * 0.5, sub ? (by + 16) : (by + h * 0.5 + 3.5));
  if (sub) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightFg;
    ctx.fillText(sub, bx + bw * 0.5, by + 29);
  }
  if (credit) {
    ctx.font = "6.5px monospace";
    ctx.fillStyle = pal.fg;
    ctx.globalAlpha = alpha * 0.82;
    ctx.fillText(credit, bx + bw * 0.5, by + 41);
    ctx.globalAlpha = alpha;
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}
