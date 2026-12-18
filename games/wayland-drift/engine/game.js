.pragma library

// =============================================================================
// WAYLAND DRIFT — Glowing Vector-Line Asteroids around the Omarchy O-Maze Core
// =============================================================================

var WORLD_HEIGHT = 292;
var ARENA_W = 480;
var ARENA_H = 256; // Playable space between top bar (22) and bottom bar (14)

var ROCK_TAGS = ["X11", "BLOAT", "LEGACY", "XORG", "SWAP", "CORE"];
var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function makeRockPolygon(radius) {
  var pts = [];
  var verts = 9 + Math.floor(Math.random() * 4);
  for (var i = 0; i < verts; i++) {
    var ang = (i / verts) * Math.PI * 2;
    var r = radius * (0.72 + Math.random() * 0.36);
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }
  return pts;
}

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startWave = Math.max(1, (opts.initialStage || 0) + 1);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    wave: startWave,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    waveBannerTimer: 1.5,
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
    ship: {
      x: ARENA_W * 0.5,
      y: ARENA_H * 0.5,
      vx: 0,
      vy: 0,
      angle: -Math.PI * 0.5,
      fireCd: 0,
      warpCd: 0,
      invuln: 1.4,
      thrusting: false,
      spreadTimer: 0,
      shieldTimer: 0
    },
    rocks: [],
    ufo: null,
    ufoTimer: 16.0,
    bullets: [],
    ufoBullets: [],
    powerups: [],
    particles: [],
    shockwaves: [],
    popups: [],
    stars: [],
    input: { left: false, right: false, thrust: false, fire: false, warp: false }
  };

  for (var i = 0; i < 60; i++) {
    state.stars.push({
      x: (i * 89 + 11) % ARENA_W,
      y: (i * 53 + 7) % ARENA_H,
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.7
    });
  }

  spawnWave(state, startWave);
  return state;
}

function spawnRock(state, x, y, sizeTier) {
  var radius = sizeTier === 3 ? 21 : (sizeTier === 2 ? 13 : 7.5);
  var spd = (sizeTier === 3 ? 24 : (sizeTier === 2 ? 40 : 58)) + Math.min(30, (state.wave - 1) * 4);
  var ang = Math.random() * Math.PI * 2;
  state.rocks.push({
    x: x, y: y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    angle: Math.random() * Math.PI * 2,
    rotSpd: (Math.random() - 0.5) * 2.2,
    tier: sizeTier,
    r: radius,
    poly: makeRockPolygon(radius),
    tag: ROCK_TAGS[Math.floor(Math.random() * ROCK_TAGS.length)],
    colorKey: sizeTier === 3 ? "brightRed" : (sizeTier === 2 ? "brightYellow" : "brightMagenta")
  });
}

function spawnWave(state, waveNum) {
  state.wave = waveNum;
  state.rocks = [];
  state.ufo = null;
  state.ufoBullets = [];
  state.waveBannerTimer = 1.5;
  var count = Math.min(8, 3 + waveNum);
  for (var i = 0; i < count; i++) {
    var x = Math.random() * ARENA_W;
    var y = Math.random() * ARENA_H;
    // Keep generous safe radius around ship on wave start
    if (Math.hypot(x - state.ship.x, y - state.ship.y) < 110) {
      x = (x + ARENA_W * 0.5) % ARENA_W;
    }
    spawnRock(state, x, y, 3);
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
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    var spd = 25 + Math.random() * 110;
    state.particles.push({
      x: x, y: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      life: 0.30 + Math.random() * 0.35, maxLife: 0.65, colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({ x: x, y: y, vy: -20, text: text, colorKey: colorKey || "brightFg", life: 1.0, maxLife: 1.0 });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({ x: x, y: y, r: 4, maxR: maxR || 44, life: 0.28, maxLife: 0.28, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false; state.input.right = false;
  state.input.thrust = false; state.input.fire = false; state.input.warp = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.waveBannerTimer = 0;
  state.ship.invuln = Math.max(state.ship.invuln, 2.2);
  state.hitstopTimer = 0.05;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  spawnShockwave(state, state.ship.x, state.ship.y, 48, "cyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, state.ship.x, state.ship.y - 12, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0; state.lives = 3; state.combo = 0; state.overclocked = false;
  state.phase = "playing";
  state.ship.x = ARENA_W * 0.5; state.ship.y = ARENA_H * 0.5;
  state.ship.vx = 0; state.ship.vy = 0; state.ship.invuln = 1.5;
  state.bullets = [];
  spawnWave(state, 1);
}
function nextStage(state) { spawnWave(state, state.wave + 1); }
function generateRandom(state) { spawnWave(state, state.wave + 1); }
function jumpToStage(state, idx) { spawnWave(state, Math.max(1, (idx || 0) + 1)); }

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") state.input.left = active;
  else if (name === "right") state.input.right = active;
  else if (name === "up" || name === "rotCW") state.input.thrust = active;
  else if (name === "primary") state.input.fire = active;
  else if (name === "secondary" || name === "hold") { if (active) state.input.warp = true; }
}

function wrapDelta(a, b, max) {
  var d = b - a;
  if (d > max * 0.5) d -= max;
  if (d < -max * 0.5) d += max;
  return d;
}

function computeAi(state) {
  var sh = state.ship;
  var turn = 0, thrust = false, fire = false, warp = false;

  // Find nearest rock or UFO
  var nearest = null, minDist = 1e9;
  for (var i = 0; i < state.rocks.length; i++) {
    var rk = state.rocks[i];
    var dx = wrapDelta(sh.x, rk.x, ARENA_W);
    var dy = wrapDelta(sh.y, rk.y, ARENA_H);
    var d = Math.hypot(dx, dy);
    if (d < minDist) { minDist = d; nearest = { obj: rk, dx: dx, dy: dy, d: d }; }
  }
  if (state.ufo) {
    var udx = wrapDelta(sh.x, state.ufo.x, ARENA_W);
    var udy = wrapDelta(sh.y, state.ufo.y, ARENA_H);
    var ud = Math.hypot(udx, udy);
    if (ud < minDist * 1.35) { minDist = ud; nearest = { obj: state.ufo, dx: udx, dy: udy, d: ud }; }
  }

  if (nearest) {
    // Lead target velocity cleanly!
    var leadT = Math.min(0.65, nearest.d / 310);
    var aimX = nearest.dx + (nearest.obj.vx || 0) * leadT;
    var aimY = nearest.dy + (nearest.obj.vy || 0) * leadT;
    var desiredAng = Math.atan2(aimY, aimX);
    var diff = desiredAng - sh.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) > 0.08) turn = diff > 0 ? 1 : -1;
    if (Math.abs(diff) < 0.24 && nearest.d < 210) fire = true;
    // Evade if a rock gets close, else cruise gracefully
    if (nearest.d < 46 && sh.warpCd <= 0) warp = true;
    else if (nearest.d > 110 && Math.hypot(sh.vx, sh.vy) < 75 && Math.abs(diff) < 0.9) thrust = true;
    else if (nearest.d < 72 && Math.abs(diff) > 1.3) thrust = true;
  }
  return { turn: turn, thrust: thrust, fire: fire, warp: warp };
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.waveBannerTimer > 0) state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);
  if (state.hitstopTimer > 0) { state.hitstopTimer = Math.max(0, state.hitstopTimer - dt); return; }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  var sh = state.ship;
  if (sh.fireCd > 0) sh.fireCd = Math.max(0, sh.fireCd - dt);
  if (sh.warpCd > 0) sh.warpCd = Math.max(0, sh.warpCd - dt);
  if (sh.invuln > 0) sh.invuln = Math.max(0, sh.invuln - dt);
  if (sh.spreadTimer > 0) sh.spreadTimer = Math.max(0, sh.spreadTimer - dt);
  if (sh.shieldTimer > 0) sh.shieldTimer = Math.max(0, sh.shieldTimer - dt);

  var turn = 0, thrust = false, fire = false, warp = false;
  if (state.manualMode) {
    if (state.input.left) turn -= 1;
    if (state.input.right) turn += 1;
    thrust = state.input.thrust;
    fire = state.input.fire;
    warp = state.input.warp;
    state.input.warp = false;
  } else {
    var ai = computeAi(state);
    turn = ai.turn; thrust = ai.thrust; fire = ai.fire; warp = ai.warp;
  }

  sh.angle += turn * 4.4 * dt;
  sh.thrusting = thrust;
  if (thrust) {
    sh.vx += Math.cos(sh.angle) * 210 * dt;
    sh.vy += Math.sin(sh.angle) * 210 * dt;
    if (Math.random() < 0.45) {
      state.particles.push({
        x: sh.x - Math.cos(sh.angle) * 8,
        y: sh.y - Math.sin(sh.angle) * 8,
        vx: -Math.cos(sh.angle) * 70 + (Math.random() - 0.5) * 35,
        vy: -Math.sin(sh.angle) * 70 + (Math.random() - 0.5) * 35,
        life: 0.22, maxLife: 0.22, colorKey: "brightCyan"
      });
    }
  }
  sh.vx *= Math.pow(0.992, dt * 60);
  sh.vy *= Math.pow(0.992, dt * 60);
  var spd = Math.hypot(sh.vx, sh.vy);
  if (spd > 185) { sh.vx *= 185 / spd; sh.vy *= 185 / spd; }

  if (warp && sh.warpCd <= 0) {
    sh.warpCd = 2.0;
    sh.invuln = Math.max(sh.invuln, 0.55);
    spawnShockwave(state, sh.x, sh.y, 38, "brightCyan");
    sh.x = (sh.x + Math.cos(sh.angle) * 78 + ARENA_W) % ARENA_W;
    sh.y = (sh.y + Math.sin(sh.angle) * 78 + ARENA_H) % ARENA_H;
    spawnShockwave(state, sh.x, sh.y, 44, "brightCyan");
    spawnPopup(state, sh.x, sh.y - 10, "WARP!", "brightCyan");
    emitSfx(state, "dash");
  }

  sh.x = (sh.x + sh.vx * dt + ARENA_W) % ARENA_W;
  sh.y = (sh.y + sh.vy * dt + ARENA_H) % ARENA_H;

  if (fire && sh.fireCd <= 0) {
    sh.fireCd = sh.spreadTimer > 0 ? 0.14 : 0.16;
    var angles = sh.spreadTimer > 0 ? [sh.angle - 0.18, sh.angle, sh.angle + 0.18] : [sh.angle];
    for (var ai2 = 0; ai2 < angles.length; ai2++) {
      var ba = angles[ai2];
      state.bullets.push({
        x: sh.x + Math.cos(ba) * 10,
        y: sh.y + Math.sin(ba) * 10,
        vx: Math.cos(ba) * 320 + sh.vx * 0.25,
        vy: Math.sin(ba) * 320 + sh.vy * 0.25,
        life: 0.85
      });
    }
    emitSfx(state, "jump");
  }

  // Hostile Clock UFO spawning & behavior
  state.ufoTimer -= dt;
  if (!state.ufo && state.ufoTimer <= 0) {
    state.ufoTimer = 14.0;
    var leftSide = Math.random() < 0.5;
    state.ufo = {
      x: leftSide ? 0 : ARENA_W,
      y: 32 + Math.random() * (ARENA_H - 64),
      vx: leftSide ? 68 : -68,
      vy: 0,
      fireCd: 1.1
    };
  }
  if (state.ufo) {
    var u = state.ufo;
    u.x += u.vx * dt;
    u.y += Math.sin(state.time * 3.0) * 32 * dt;
    u.fireCd -= dt;
    if (u.fireCd <= 0) {
      u.fireCd = 1.75;
      var angU = Math.atan2(sh.y - u.y, sh.x - u.x);
      state.ufoBullets.push({ x: u.x, y: u.y, vx: Math.cos(angU) * 125, vy: Math.sin(angU) * 125, life: 1.8 });
      emitSfx(state, "clock");
    }
    if (u.x < -20 || u.x > ARENA_W + 20) state.ufo = null;
  }

  // Bullets
  for (var bi = state.bullets.length - 1; bi >= 0; bi--) {
    var b = state.bullets[bi];
    b.life -= dt;
    if (b.life <= 0) { state.bullets.splice(bi, 1); continue; }
    b.x = (b.x + b.vx * dt + ARENA_W) % ARENA_W;
    b.y = (b.y + b.vy * dt + ARENA_H) % ARENA_H;

    // Hit UFO -> drops a Spread Shot or Shield Powerup Orb!
    if (state.ufo && Math.hypot(b.x - state.ufo.x, b.y - state.ufo.y) < 13) {
      state.score += 500;
      var dropKind = Math.random() < 0.55 ? "spread" : "shield";
      state.powerups.push({
        x: state.ufo.x, y: state.ufo.y,
        kind: dropKind,
        label: dropKind === "spread" ? "TRIPLE CANNON!" : "ENERGY SHIELD!",
        color: dropKind === "spread" ? "brightCyan" : "brightGreen",
        life: 11.0
      });
      spawnShockwave(state, state.ufo.x, state.ufo.y, 56, "brightYellow");
      spawnBurst(state, state.ufo.x, state.ufo.y, "brightYellow", 22);
      spawnPopup(state, state.ufo.x, state.ufo.y, "CLOCK UFO +500", "brightYellow");
      emitSfx(state, "bosshit");
      state.ufo = null;
      state.bullets.splice(bi, 1);
      continue;
    }

    // Hit rocks
    for (var ri = state.rocks.length - 1; ri >= 0; ri--) {
      var rk = state.rocks[ri];
      if (Math.hypot(b.x - rk.x, b.y - rk.y) < rk.r + 3) {
        var pts = rk.tier === 3 ? 50 : (rk.tier === 2 ? 100 : 150);
        state.score += pts;
        state.combo++;
        spawnBurst(state, rk.x, rk.y, rk.colorKey, rk.tier * 4 + 4);
        if (rk.tier === 3) spawnPopup(state, rk.x, rk.y, "RM -RF " + rk.tag, "brightGreen");
        emitSfx(state, "stomp", state.combo);
        if (rk.tier > 1) {
          spawnRock(state, rk.x, rk.y, rk.tier - 1);
          spawnRock(state, rk.x, rk.y, rk.tier - 1);
        }
        state.rocks.splice(ri, 1);
        state.bullets.splice(bi, 1);
        break;
      }
    }
  }

  // UFO Bullets
  for (var ubi = state.ufoBullets.length - 1; ubi >= 0; ubi--) {
    var ub = state.ufoBullets[ubi];
    ub.life -= dt;
    if (ub.life <= 0) { state.ufoBullets.splice(ubi, 1); continue; }
    ub.x = (ub.x + ub.vx * dt + ARENA_W) % ARENA_W;
    ub.y = (ub.y + ub.vy * dt + ARENA_H) % ARENA_H;
    if (sh.invuln <= 0 && sh.shieldTimer <= 0 && Math.hypot(ub.x - sh.x, ub.y - sh.y) < 9) {
      state.ufoBullets.splice(ubi, 1);
      damageShip(state);
    }
  }

  // Powerups dropped by Clock UFOs
  for (var pui = state.powerups.length - 1; pui >= 0; pui--) {
    var pu = state.powerups[pui];
    pu.life -= dt;
    if (pu.life <= 0) { state.powerups.splice(pui, 1); continue; }
    if (Math.hypot(pu.x - sh.x, pu.y - sh.y) < 15) {
      if (pu.kind === "spread") sh.spreadTimer = 10.0;
      else sh.shieldTimer = 10.0;
      state.score += 250;
      spawnShockwave(state, sh.x, sh.y, 44, pu.color);
      spawnPopup(state, sh.x, sh.y - 12, pu.label, pu.color);
      emitSfx(state, "levelup");
      state.powerups.splice(pui, 1);
    }
  }

  // Rocks movement + ship collision
  for (var rj = 0; rj < state.rocks.length; rj++) {
    var r2 = state.rocks[rj];
    r2.x = (r2.x + r2.vx * dt + ARENA_W) % ARENA_W;
    r2.y = (r2.y + r2.vy * dt + ARENA_H) % ARENA_H;
    r2.angle += r2.rotSpd * dt;

    if (sh.invuln <= 0 && sh.shieldTimer <= 0 && Math.hypot(r2.x - sh.x, r2.y - sh.y) < r2.r + 6) {
      damageShip(state);
    }
  }

  if (state.rocks.length === 0) {
    state.score += 500 * state.wave;
    spawnShockwave(state, ARENA_W * 0.5, ARENA_H * 0.5, 95, "brightGreen");
    spawnPopup(state, ARENA_W * 0.5, ARENA_H * 0.5, "SECTOR CLEAR! +" + (500 * state.wave), "brightGreen");
    emitSfx(state, "victory");
    spawnWave(state, state.wave + 1);
  }

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function damageShip(state) {
  var sh = state.ship;
  state.lives--;
  sh.invuln = 2.0;
  sh.x = ARENA_W * 0.5; sh.y = ARENA_H * 0.5;
  sh.vx = 0; sh.vy = 0;
  state.combo = 0;
  state.shakeMag = 4.5; state.shakeTime = 0.25;
  spawnBurst(state, sh.x, sh.y, "brightRed", 22);
  emitSfx(state, state.lives > 0 ? "hurt" : "gameover");
  if (state.lives <= 0) {
    state.phase = "gameover";
    state.phaseTimer = 0;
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

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, width, height);
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - ARENA_W) * 0.5 + shakeX);
  var oy = Math.round(22 + shakeY);

  // Deep space stars
  for (var s = 0; s < state.stars.length; s++) {
    var st = state.stars[s];
    ctx.globalAlpha = pal.isLight ? 0.35 : (0.3 + 0.5 * (0.5 + 0.5 * Math.sin(state.time * 2.2 + st.phase)));
    ctx.fillStyle = (s % 5 === 0) ? pal.accent : pal.fg;
    ctx.fillRect(Math.round(ox + st.x), Math.round(oy + st.y), st.size, st.size);
  }
  ctx.globalAlpha = 1;

  // Subtle pulsing vector Omarchy O-Maze Core in background center!
  var cx = ox + ARENA_W * 0.5;
  var cy = oy + ARENA_H * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.time * 0.08);
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = pal.isLight ? 0.16 : 0.14;
  ctx.lineWidth = 2;
  ctx.strokeRect(-44, -44, 88, 88);
  ctx.strokeRect(-26, -26, 52, 52);
  ctx.strokeRect(-10, -10, 20, 20);
  ctx.restore();
  ctx.globalAlpha = 1;

  // Arena vector border
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = 0.35;
  ctx.strokeRect(ox + 0.5, oy + 0.5, ARENA_W - 1, ARENA_H - 1);
  ctx.globalAlpha = 1;

  // Vector Asteroids + Ship clipped cleanly to arena with seamless screen-wrap ghost rendering!
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, ARENA_W, ARENA_H);
  ctx.clip();

  for (var i = 0; i < state.rocks.length; i++) {
    var rk = state.rocks[i];
    var wrapXs = [0];
    if (rk.x < rk.r + 4) wrapXs.push(ARENA_W);
    else if (rk.x > ARENA_W - rk.r - 4) wrapXs.push(-ARENA_W);
    var wrapYs = [0];
    if (rk.y < rk.r + 4) wrapYs.push(ARENA_H);
    else if (rk.y > ARENA_H - rk.r - 4) wrapYs.push(-ARENA_H);

    for (var wx = 0; wx < wrapXs.length; wx++) {
      for (var wy = 0; wy < wrapYs.length; wy++) {
        var rx = ox + rk.x + wrapXs[wx];
        var ry = oy + rk.y + wrapYs[wy];
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rk.angle);
        ctx.strokeStyle = palColor(pal, rk.colorKey);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rk.poly[0][0], rk.poly[0][1]);
        for (var v = 1; v < rk.poly.length; v++) ctx.lineTo(rk.poly[v][0], rk.poly[v][1]);
        ctx.closePath();
        ctx.fillStyle = pal.bg;
        ctx.globalAlpha = 0.55;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
        ctx.restore();

        if (rk.tier === 3) {
          ctx.font = "bold 6px monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = pal.fg;
          ctx.fillText(rk.tag, Math.round(rx), Math.round(ry + 2));
          ctx.textAlign = "left";
        }
      }
    }
  }

  // UFO Powerup Orbs
  for (var pdi = 0; pdi < state.powerups.length; pdi++) {
    var pdu = state.powerups[pdi];
    var pulse = 5.5 + Math.sin(state.time * 9) * 1.4;
    ctx.strokeStyle = palColor(pal, pdu.color);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(ox + pdu.x, oy + pdu.y, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = palColor(pal, pdu.color);
    ctx.beginPath(); ctx.arc(ox + pdu.x, oy + pdu.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  // Hostile Clock UFO
  if (state.ufo) {
    var u = state.ufo;
    ctx.save();
    ctx.translate(ox + u.x, oy + u.y);
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, 0); ctx.lineTo(-6, -6); ctx.lineTo(6, -6); ctx.lineTo(12, 0);
    ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath();
    ctx.fillStyle = pal.bg; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
    ctx.restore();
  }

  // Vector Bullets
  ctx.fillStyle = pal.brightCyan;
  for (var bi = 0; bi < state.bullets.length; bi++) {
    ctx.fillRect(Math.round(ox + state.bullets[bi].x - 1.5), Math.round(oy + state.bullets[bi].y - 1.5), 3, 3);
  }
  ctx.fillStyle = pal.brightRed;
  for (var ubi = 0; ubi < state.ufoBullets.length; ubi++) {
    ctx.fillRect(Math.round(ox + state.ufoBullets[ubi].x - 2), Math.round(oy + state.ufoBullets[ubi].y - 2), 4, 4);
  }

  // Vector Triangle Ship (seamless ghost wrap + translucent shield shimmer instead of vanishing!)
  var sh = state.ship;
  if (state.phase !== "gameover") {
    var sWrapX = [0];
    if (sh.x < 14) sWrapX.push(ARENA_W); else if (sh.x > ARENA_W - 14) sWrapX.push(-ARENA_W);
    var sWrapY = [0];
    if (sh.y < 14) sWrapY.push(ARENA_H); else if (sh.y > ARENA_H - 14) sWrapY.push(-ARENA_H);
    for (var swx = 0; swx < sWrapX.length; swx++) {
      for (var swy = 0; swy < sWrapY.length; swy++) {
        ctx.save();
        ctx.translate(ox + sh.x + sWrapX[swx], oy + sh.y + sWrapY[swy]);
        if (sh.shieldTimer > 0 || sh.invuln > 0) {
          ctx.strokeStyle = sh.shieldTimer > 0 ? pal.brightGreen : pal.brightCyan;
          ctx.globalAlpha = 0.55 + 0.35 * Math.sin(state.time * 24);
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2); ctx.stroke();
          if (sh.invuln > 0) ctx.globalAlpha = 0.55 + 0.35 * Math.sin(state.time * 28);
          else ctx.globalAlpha = 1;
        }
        ctx.rotate(sh.angle);
        if (sh.thrusting) {
          ctx.strokeStyle = pal.brightYellow;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-6, -3);
          ctx.lineTo(-12 - Math.random() * 5, 0);
          ctx.lineTo(-6, 3);
          ctx.stroke();
        }
        ctx.strokeStyle = sh.spreadTimer > 0 ? pal.brightYellow : pal.brightCyan;
        ctx.fillStyle = pal.bg;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-7, -6.5);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Shockwaves, Particles, Popups
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(oy + pt.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(oy + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.fillStyle = pal.brightCyan;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("WAYLAND DRIFT", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("WAVE " + state.wave + "  •  SHIPS " + state.lives + "  •  ROCKS " + state.rocks.length, viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 232, 38, "PLAYER 1 JOINED!", "A/D ROTATE • W THRUST • SPACE FIRE • SHIFT WARP", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "DRIFT TERMINATED", "SCORE " + state.score + "  •  RESPAWNING...", pal.brightRed, pal, 1);
  } else if (state.waveBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 178, 24, "VECTOR SECTOR " + state.wave, "", pal.brightCyan, pal, Math.min(1, state.waveBannerTimer * 1.6));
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
    ctx.fillText("[A/D] ROTATE  [W/↑] THRUST  [SPACE] FIRE  [SHIFT] WARP  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
