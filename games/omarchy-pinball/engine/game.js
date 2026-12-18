.pragma library

// =============================================================================
// OMARCHY PINBALL — Retro Neon Pixel Pinball with O-Maze Bumpers & 3-Ball Multiball
// =============================================================================

var WORLD_HEIGHT = 292;
var TABLE_W = 216;
var TABLE_H = 248;
var GRAVITY = 310;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    ballsLeft: 3,
    multiplier: 1,
    multiballActive: false,
    combo: 0,
    newRecordEvent: null,
    sfxQueue: [],
    balls: [],
    leftFlip:  { px: 62,  py: 222, len: 40, restAng: 0.44,  upAng: -0.52, ang: 0.44,  prevAng: 0.44,  held: false },
    rightFlip: { px: 154, py: 222, len: 40, restAng: 2.70,  upAng: 3.66,  ang: 2.70,  prevAng: 2.70,  held: false },
    bumpers: [
      { x: 108, y: 74,  r: 15, flash: 0, label: "O", pts: 150, color: "brightCyan" },
      { x: 72,  y: 104, r: 13, flash: 0, label: "M", pts: 120, color: "brightMagenta" },
      { x: 144, y: 104, r: 13, flash: 0, label: "A", pts: 120, color: "brightYellow" }
    ],
    targets: [
      { x: 14,  y: 84,  w: 6, h: 14, lit: false, ch: "O" },
      { x: 14,  y: 104, w: 6, h: 14, lit: false, ch: "M" },
      { x: 14,  y: 124, w: 6, h: 14, lit: false, ch: "A" },
      { x: 14,  y: 144, w: 6, h: 14, lit: false, ch: "R" },
      { x: 196, y: 92,  w: 6, h: 14, lit: false, ch: "C" },
      { x: 196, y: 112, w: 6, h: 14, lit: false, ch: "H" },
      { x: 196, y: 132, w: 6, h: 14, lit: false, ch: "Y" }
    ],
    // Table guide rails & slingshots
    walls: [
      // Top arched corners
      { x1: 8,   y1: 42,  x2: 40,  y2: 10,  kick: 0 },
      { x1: 40,  y1: 10,  x2: 176, y2: 10,  kick: 0 },
      { x1: 176, y1: 10,  x2: 208, y2: 42,  kick: 0 },
      // Outer left & right rails
      { x1: 8,   y1: 42,  x2: 8,   y2: 184, kick: 0 },
      { x1: 208, y1: 42,  x2: 208, y2: 184, kick: 0 },
      // Inlane funnels to flippers
      { x1: 8,   y1: 184, x2: 64,  y2: 222, kick: 0 },
      { x1: 208, y1: 184, x2: 152, y2: 222, kick: 0 },
      // Slingshot triangles (bouncy!)
      { x1: 30,  y1: 162, x2: 52,  y2: 194, kick: 215 },
      { x1: 186, y1: 162, x2: 164, y2: 194, kick: 215 }
    ],
    particles: [],
    shockwaves: [],
    popups: [],
    nudgeCd: 0,
    tiltCount: 0,
    tiltDecay: 0,
    tiltTimer: 0,
    plungerReady: false,
    plungerCharge: 0,
    ballSaveTimer: 5.0,
    input: { left: false, right: false, leftShift: false, rightShift: false, nudge: false, plunger: false }
  };

  launchBall(state, 1, manualMode);
  return state;
}

function launchBall(state, count, usePlunger) {
  state.ballSaveTimer = 5.0;
  if (usePlunger && (count || 1) === 1) {
    state.plungerReady = true;
    state.plungerCharge = 0;
    state.balls.push({
      x: 194, y: 176, vx: 0, vy: 0, r: 4.5, trail: [], stuckTimer: 0, onPlunger: true
    });
    return;
  }
  state.plungerReady = false;
  for (var i = 0; i < (count || 1); i++) {
    state.balls.push({
      x: 190 - i * 16,
      y: 165 - i * 18,
      vx: -85 - Math.random() * 55,
      vy: -250 - Math.random() * 45,
      r: 4.5,
      trail: [],
      stuckTimer: 0,
      onPlunger: false
    });
  }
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
      size: Math.random() < 0.45 ? 3 : 2, life: 0.28 + Math.random() * 0.30, maxLife: 0.58, colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({ x: x, y: y, vy: -22, text: text, colorKey: colorKey || "brightFg", life: 1.0, maxLife: 1.0 });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({ x: x, y: y, r: 4, maxR: maxR || 40, life: 0.26, maxLife: 0.26, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false; state.input.right = false;
  state.input.leftShift = false; state.input.rightShift = false;
  state.input.nudge = false; state.input.plunger = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  spawnShockwave(state, TABLE_W * 0.5, 130, 56, "cyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, TABLE_W * 0.5, 130, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0; state.ballsLeft = 3; state.multiplier = 1;
  state.multiballActive = false; state.combo = 0; state.phase = "playing";
  state.tiltCount = 0; state.tiltTimer = 0;
  state.balls = [];
  for (var i = 0; i < state.targets.length; i++) state.targets[i].lit = false;
  launchBall(state, 1, state.manualMode);
}
function nextStage(state) { launchBall(state, 1, false); }
function generateRandom(state) { restartGame(state); }
function jumpToStage(state) { restartGame(state); }

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") state.input.left = active;
  else if (name === "right") state.input.right = active;
  else if (name === "leftShift") state.input.leftShift = active;
  else if (name === "rightShift") state.input.rightShift = active;
  else if (name === "primary" || name === "down") {
    if (state.plungerReady) {
      if (active) {
        state.input.plunger = true;
      } else if (state.input.plunger) {
        state.input.plunger = false;
        releasePlunger(state);
      }
    } else if (active && name === "primary") {
      state.input.nudge = true;
    }
  } else if (name === "up" || name === "rotCW") {
    if (active && !state.plungerReady) state.input.nudge = true;
  }
}

function releasePlunger(state) {
  if (!state.plungerReady) return;
  state.plungerReady = false;
  var power = 0.45 + 0.55 * Math.min(1, state.plungerCharge);
  state.plungerCharge = 0;
  for (var i = 0; i < state.balls.length; i++) {
    if (state.balls[i].onPlunger) {
      state.balls[i].onPlunger = false;
      state.balls[i].vx = -75 - power * 65;
      state.balls[i].vy = -215 - power * 145;
      state.ballSaveTimer = 5.0;
    }
  }
  emitSfx(state, "spring");
}

function collideSegment(ball, x1, y1, x2, y2, restitution, extraKick, angularVel, px, py) {
  var dx = x2 - x1, dy = y2 - y1;
  var lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return false;
  var t = Math.max(0, Math.min(1, ((ball.x - x1) * dx + (ball.y - y1) * dy) / lenSq));
  var cx = x1 + t * dx, cy = y1 + t * dy;
  var nx = ball.x - cx, ny = ball.y - cy;
  var dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist < 0.0001) return false;
  nx /= dist; ny /= dist;

  // Push ball out
  ball.x = cx + nx * (ball.r + 0.15);
  ball.y = cy + ny * (ball.r + 0.15);

  // Flipper surface velocity if rotating!
  var surfVx = 0, surfVy = 0;
  if (angularVel) {
    var rx = cx - px, ry = cy - py;
    surfVx = -angularVel * ry;
    surfVy = angularVel * rx;
  }
  var rvx = ball.vx - surfVx;
  var rvy = ball.vy - surfVy;
  var vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    var imp = -(1 + restitution) * vn;
    ball.vx += (imp + extraKick) * nx;
    ball.vy += (imp + extraKick) * ny;
    if (angularVel && Math.abs(angularVel) > 2) {
      // Crisp flipper launch impulse!
      ball.vx += surfVx * 0.55;
      ball.vy += surfVy * 0.65 - 110;
    }
    return true;
  }
  return false;
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
  if (state.nudgeCd > 0) state.nudgeCd = Math.max(0, state.nudgeCd - dt);
  if (state.ballSaveTimer > 0) state.ballSaveTimer = Math.max(0, state.ballSaveTimer - dt);
  if (state.tiltTimer > 0) state.tiltTimer = Math.max(0, state.tiltTimer - dt);
  if (state.tiltCount > 0) {
    state.tiltDecay += dt;
    if (state.tiltDecay >= 2.2) { state.tiltDecay = 0; state.tiltCount = Math.max(0, state.tiltCount - 1); }
  }
  if (state.plungerReady) {
    if (!state.manualMode) {
      state.plungerCharge = 0.85;
      releasePlunger(state);
    } else if (state.input.plunger) {
      state.plungerCharge = Math.min(1, state.plungerCharge + dt * 1.15);
    }
  }

  for (var bi = 0; bi < state.bumpers.length; bi++) {
    if (state.bumpers[bi].flash > 0) state.bumpers[bi].flash = Math.max(0, state.bumpers[bi].flash - dt);
  }
  updateEffects(state, dt);

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  // Flipper controls (Manual with A/D, Arrows, L/R Shift, Z/Slash, or Smart Auto-AI)
  var wantLeft = false, wantRight = false;
  if (state.manualMode) {
    if (state.tiltTimer <= 0) {
      wantLeft = state.input.left || state.input.leftShift;
      wantRight = state.input.right || state.input.rightShift;
    }
    if (state.input.nudge && state.nudgeCd <= 0 && !state.plungerReady) {
      state.nudgeCd = 0.55;
      state.tiltCount++;
      state.tiltDecay = 0;
      if (state.tiltCount >= 3) {
        state.tiltTimer = 2.2;
        state.tiltCount = 0;
        state.shakeMag = 5.0; state.shakeTime = 0.28;
        spawnPopup(state, TABLE_W * 0.5, 130, "TILT! FLIPPERS LOCKED", "brightRed");
        emitSfx(state, "hurt");
      } else {
        state.shakeMag = 2.5; state.shakeTime = 0.12;
        for (var nb = 0; nb < state.balls.length; nb++) {
          if (state.balls[nb].onPlunger) continue;
          state.balls[nb].vy -= 75;
          state.balls[nb].vx += (Math.random() - 0.5) * 60;
        }
        emitSfx(state, "lock");
      }
    }
    state.input.nudge = false;
  } else {
    for (var ai = 0; ai < state.balls.length; ai++) {
      var ab = state.balls[ai];
      if (ab.y > 192 && ab.y < 236 && ab.vy > -30) {
        if (ab.x > 52 && ab.x < 108) wantLeft = true;
        if (ab.x >= 108 && ab.x < 164) wantRight = true;
      }
    }
  }

  var lf = state.leftFlip, rf = state.rightFlip;
  if (wantLeft && !lf.held) emitSfx(state, "rotate");
  if (wantRight && !rf.held) emitSfx(state, "rotate");
  lf.held = wantLeft; rf.held = wantRight;

  // Sub-step physics 5x per frame for zero tunneling!
  var subSteps = 5;
  var sdt = dt / subSteps;
  for (var st = 0; st < subSteps; st++) {
    lf.prevAng = lf.ang;
    rf.prevAng = rf.ang;
    var lTarget = lf.held ? lf.upAng : lf.restAng;
    var rTarget = rf.held ? rf.upAng : rf.restAng;
    var flipSpd = 18.0;
    lf.ang += Math.max(-flipSpd * sdt, Math.min(flipSpd * sdt, lTarget - lf.ang));
    rf.ang += Math.max(-flipSpd * sdt, Math.min(flipSpd * sdt, rTarget - rf.ang));
    var lAngVel = (lf.ang - lf.prevAng) / sdt;
    var rAngVel = (rf.ang - rf.prevAng) / sdt;

    var lx2 = lf.px + Math.cos(lf.ang) * lf.len;
    var ly2 = lf.py + Math.sin(lf.ang) * lf.len;
    var rx2 = rf.px + Math.cos(rf.ang) * rf.len;
    var ry2 = rf.py + Math.sin(rf.ang) * rf.len;

    for (var bIdx = state.balls.length - 1; bIdx >= 0; bIdx--) {
      var ball = state.balls[bIdx];
      if (ball.onPlunger) {
        ball.x = 194;
        ball.y = 176 + state.plungerCharge * 14;
        continue;
      }
      ball.vy += GRAVITY * sdt;
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;

      // Clamp max velocity
      var spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 440) { ball.vx *= 440 / spd; ball.vy *= 440 / spd; }

      // Walls & slingshots
      for (var wi = 0; wi < state.walls.length; wi++) {
        var wl = state.walls[wi];
        if (collideSegment(ball, wl.x1, wl.y1, wl.x2, wl.y2, 0.72, wl.kick, 0, 0, 0) && wl.kick > 0) {
          state.score += 50 * state.multiplier;
          spawnBurst(state, ball.x, ball.y, "brightCyan", 5);
          emitSfx(state, "spring");
        }
      }

      // Flippers
      collideSegment(ball, lf.px, lf.py, lx2, ly2, 0.55, 0, lAngVel, lf.px, lf.py);
      collideSegment(ball, rf.px, rf.py, rx2, ry2, 0.55, 0, rAngVel, rf.px, rf.py);

      // O-Maze Pop Bumpers!
      for (var bmp = 0; bmp < state.bumpers.length; bmp++) {
        var bm = state.bumpers[bmp];
        var dx = ball.x - bm.x, dy = ball.y - bm.y;
        var dist = Math.hypot(dx, dy);
        if (dist < ball.r + bm.r && dist > 0.01) {
          var nx = dx / dist, ny = dy / dist;
          ball.x = bm.x + nx * (ball.r + bm.r + 0.5);
          ball.y = bm.y + ny * (ball.r + bm.r + 0.5);
          ball.vx = nx * 270;
          ball.vy = ny * 270;
          bm.flash = 0.22;
          state.combo++;
          var pts = bm.pts * state.multiplier;
          state.score += pts;
          state.shakeMag = 2.0; state.shakeTime = 0.08;
          spawnShockwave(state, bm.x, bm.y, 32, bm.color);
          spawnBurst(state, bm.x + nx * bm.r, bm.y + ny * bm.r, bm.color, 7);
          emitSfx(state, "pkg", state.combo);
        }
      }

      // OMARCHY Drop Targets!
      for (var ti = 0; ti < state.targets.length; ti++) {
        var tg = state.targets[ti];
        if (ball.x + ball.r > tg.x && ball.x - ball.r < tg.x + tg.w &&
            ball.y + ball.r > tg.y && ball.y - ball.r < tg.y + tg.h) {
          ball.vx = (tg.x < TABLE_W * 0.5) ? Math.abs(ball.vx) + 45 : -Math.abs(ball.vx) - 45;
          if (!tg.lit) {
            tg.lit = true;
            state.score += 250 * state.multiplier;
            spawnBurst(state, tg.x + tg.w * 0.5, tg.y + tg.h * 0.5, "brightGreen", 8);
            spawnPopup(state, TABLE_W * 0.5, tg.y, tg.ch + " LIT! +" + (250 * state.multiplier), "brightGreen");
            emitSfx(state, "clear1");
            // Check all 7 OMARCHY targets lit -> OVERCLOCK 3-BALL MULTIBALL!
            var allLit = true;
            for (var tl = 0; tl < state.targets.length; tl++) { if (!state.targets[tl].lit) { allLit = false; break; } }
            if (allLit) {
              for (var tr = 0; tr < state.targets.length; tr++) state.targets[tr].lit = false;
              state.multiplier = Math.min(8, state.multiplier + 1);
              state.multiballActive = true;
              state.score += 2000;
              state.impactFlashTimer = 0.09; state.impactFlashColor = "brightCyan";
              spawnShockwave(state, TABLE_W * 0.5, 110, 90, "brightCyan");
              spawnPopup(state, TABLE_W * 0.5, 96, "OMARCHY MULTIBALL!", "brightCyan");
              emitSfx(state, "tetris");
              launchBall(state, 2);
            }
          }
        }
      }

      // Drain at bottom
      if (ball.y > TABLE_H + 10) {
        state.balls.splice(bIdx, 1);
      }
    }
  }

  // Record smooth ball trails + auto-kick failsafe if a ball ever stalls!
  for (var tb = 0; tb < state.balls.length; tb++) {
    var b2 = state.balls[tb];
    b2.trail.push({ x: b2.x, y: b2.y });
    if (b2.trail.length > 8) b2.trail.shift();
    if (!b2.onPlunger) {
      if (Math.hypot(b2.vx, b2.vy) < 18) {
        b2.stuckTimer = (b2.stuckTimer || 0) + dt;
        if (b2.stuckTimer >= 2.2) {
          b2.stuckTimer = 0;
          b2.vy = -240;
          b2.vx = (TABLE_W * 0.5 - b2.x) * 1.4;
          spawnShockwave(state, b2.x, b2.y, 26, "brightYellow");
          spawnPopup(state, b2.x, b2.y - 8, "UNSTUCK!", "brightYellow");
          emitSfx(state, "spring");
        }
      } else {
        b2.stuckTimer = 0;
      }
    }
  }

  if (state.balls.length === 0) {
    if (state.ballSaveTimer > 0) {
      spawnPopup(state, TABLE_W * 0.5, 195, "BALL SAVED!", "brightCyan");
      emitSfx(state, "levelup");
      launchBall(state, 1);
      state.ballSaveTimer = 0;
    } else {
      state.ballsLeft--;
      state.multiballActive = false;
      state.combo = 0;
      emitSfx(state, state.ballsLeft > 0 ? "hurt" : "gameover");
      if (state.ballsLeft <= 0) {
        state.phase = "gameover";
        state.phaseTimer = 0;
      } else {
        launchBall(state, 1, state.manualMode);
      }
    }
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
    p.x += p.vx * dt; p.y += p.vy * dt;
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
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
  }
}

function drawCard(ctx, x, y, w, h, title, pal, borderCol) {
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.90;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(x + 1, y + 1, w - 2, 11);
  ctx.strokeStyle = borderCol || pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = borderCol || pal.accent;
  ctx.fillText(title, x + 5, y + 9);
}

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  var grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, pal.darkerBg);
  grad.addColorStop(0.55, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - TABLE_W) * 0.5 + shakeX);
  var oy = Math.round(26 + shakeY);

  // Side Telemetry Cards
  var sideW = Math.min(92, Math.floor((viewW - TABLE_W - 28) * 0.5));
  if (sideW >= 68) {
    var lx = ox - sideW - 10;
    var rx = ox + TABLE_W + 10;
    drawCard(ctx, lx, oy + 6, sideW, 134, "OMARCHY BANK", pal, pal.brightGreen);
    for (var ti = 0; ti < state.targets.length; ti++) {
      var tg = state.targets[ti];
      var ty = oy + 26 + ti * 15;
      ctx.fillStyle = tg.lit ? pal.brightGreen : pal.lightBg;
      ctx.fillRect(lx + 8, ty - 7, 11, 10);
      ctx.font = "bold 7px monospace";
      ctx.fillStyle = tg.lit ? pal.darkerBg : pal.fg;
      ctx.fillText(tg.ch, lx + 11, ty);
      ctx.fillStyle = tg.lit ? pal.brightGreen : pal.darkFg;
      ctx.fillText(tg.lit ? "LIT!" : "TARGET", lx + 25, ty);
    }

    drawCard(ctx, rx, oy + 6, sideW, 134, "CABINET", pal, pal.accent);
    var rows = [
      ["SCORE", String(state.score), pal.brightFg],
      ["BEST", String(Math.max(state.bestScore, state.score)), pal.brightYellow],
      ["MULT", state.multiplier + "x", pal.brightCyan],
      ["BALLS", "● ".repeat(Math.max(0, state.ballsLeft)).trim() || "0", pal.brightRed],
      ["MODE", state.multiballActive ? "MULTIBALL!" : "STANDARD", state.multiballActive ? pal.brightGreen : pal.fg]
    ];
    for (var sr = 0; sr < rows.length; sr++) {
      var sy = oy + 28 + sr * 22;
      ctx.font = "bold 6px monospace"; ctx.fillStyle = pal.darkFg; ctx.fillText(rows[sr][0], rx + 6, sy);
      ctx.font = "bold 8px monospace"; ctx.fillStyle = rows[sr][2]; ctx.fillText(rows[sr][1], rx + 6, sy + 9);
    }
  }

  // Table Deck Backdrop
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(ox + 4, oy + 4, TABLE_W - 8, TABLE_H - 8);
  ctx.globalAlpha = 1;

  // Decorative Omarchy O-Maze watermark in center deck
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 2;
  ctx.strokeRect(ox + 72, oy + 126, 72, 54);
  ctx.strokeRect(ox + 86, oy + 138, 44, 30);
  ctx.globalAlpha = 1;

  // Rails & Slingshots
  for (var wi = 0; wi < state.walls.length; wi++) {
    var wl = state.walls[wi];
    ctx.strokeStyle = wl.kick > 0 ? pal.brightCyan : pal.accent;
    ctx.lineWidth = wl.kick > 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(ox + wl.x1, oy + wl.y1);
    ctx.lineTo(ox + wl.x2, oy + wl.y2);
    ctx.stroke();
  }

  // OMARCHY Drop Targets
  for (var t2 = 0; t2 < state.targets.length; t2++) {
    var tg2 = state.targets[t2];
    ctx.fillStyle = tg2.lit ? pal.brightGreen : pal.brightRed;
    ctx.fillRect(ox + tg2.x, oy + tg2.y, tg2.w, tg2.h);
  }

  // Pop Bumpers
  for (var bmIdx = 0; bmIdx < state.bumpers.length; bmIdx++) {
    var bm = state.bumpers[bmIdx];
    var col = bm.flash > 0 ? pal.brightFg : palColor(pal, bm.color);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(ox + bm.x, oy + bm.y, bm.r + (bm.flash > 0 ? 1.5 : 0), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath(); ctx.arc(ox + bm.x, oy + bm.y, bm.r - 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = col;
    ctx.fillText(bm.label, ox + bm.x, oy + bm.y + 3.5);
    ctx.textAlign = "left";
  }

  // Spring Plunger Launcher visual (when ready to launch in manual mode)
  if (state.plungerReady) {
    var springTop = oy + 181 + state.plungerCharge * 14;
    var springBot = oy + 206;
    ctx.strokeStyle = state.plungerCharge > 0.65 ? pal.brightYellow : pal.brightCyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + 190, springTop); ctx.lineTo(ox + 198, springTop);
    ctx.moveTo(ox + 194, springTop); ctx.lineTo(ox + 194, springBot);
    ctx.stroke();
    // Charge bar
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(ox + 201, oy + 168, 4, 34);
    var chH = Math.round(34 * state.plungerCharge);
    ctx.fillStyle = state.plungerCharge > 0.7 ? pal.brightRed : pal.brightGreen;
    ctx.fillRect(ox + 201, oy + 202 - chH, 4, chH);
    ctx.font = "bold 6.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("HOLD SPACE TO LAUNCH", ox + TABLE_W * 0.5, oy + 158);
    ctx.textAlign = "left";
  }

  // Flippers
  var flips = [state.leftFlip, state.rightFlip];
  for (var fi = 0; fi < flips.length; fi++) {
    var fl = flips[fi];
    ctx.strokeStyle = state.tiltTimer > 0 ? pal.muted : (fl.held ? pal.brightYellow : pal.brightCyan);
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ox + fl.px, oy + fl.py);
    ctx.lineTo(ox + fl.px + Math.cos(fl.ang) * fl.len, oy + fl.py + Math.sin(fl.ang) * fl.len);
    ctx.stroke();
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath(); ctx.arc(ox + fl.px, oy + fl.py, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineCap = "butt";

  // Pinballs & trails
  for (var b = 0; b < state.balls.length; b++) {
    var ball = state.balls[b];
    for (var tr = 0; tr < ball.trail.length; tr++) {
      ctx.globalAlpha = (tr / ball.trail.length) * 0.35;
      ctx.fillStyle = pal.brightCyan;
      ctx.beginPath(); ctx.arc(ox + ball.trail[tr].x, oy + ball.trail[tr].y, ball.r * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.brightFg;
    ctx.beginPath(); ctx.arc(ox + ball.x, oy + ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Effects
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(oy + pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(oy + pop.y) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(oy + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.fillStyle = state.multiballActive ? pal.brightCyan : pal.accent;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("OMARCHY PINBALL", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = state.multiballActive ? pal.brightCyan : pal.brightGreen;
  ctx.fillText(state.multiballActive ? "OVERCLOCK MULTIBALL!" : ("MULT " + state.multiplier + "x  •  BALLS " + state.ballsLeft), viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 232, 38, "PLAYER 1 JOINED!", "L/R SHIFT or A/D FLIP • SPACE LAUNCH/NUDGE", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "GAME OVER", "SCORE " + state.score + "  •  NEW BALL...", pal.brightRed, pal, 1);
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : ((state.stageBannerTimer > 0 || state.waveBannerTimer > 0 || state.sectorBannerTimer > 0 || state.workspaceBannerTimer > 0) ? 88 : 56);
    drawBanner(ctx, viewW, toastY, 168, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[L-SHIFT/A/←] LEFT  [R-SHIFT/D/→] RIGHT  [SPACE] LAUNCH/NUDGE  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
