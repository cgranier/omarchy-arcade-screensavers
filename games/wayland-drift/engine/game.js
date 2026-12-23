.pragma library
.import "mechanics.js" as Mechanics
.import "sectors.js" as Sectors
.import "asteroids.js" as Asteroids
.import "ship.js" as Ship
.import "bosses.js" as Bosses

// =============================================================================
// WAYLAND DRIFT 2.0 — Thin Zero-G Vector Coordinator, Smart Auto-AI & HUD
// =============================================================================

var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;
var ARENA_W = Mechanics.ARENA_W;
var ARENA_H = Mechanics.ARENA_H;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A",
  "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var seed = Number(opts.seed || opts.initialSeed || 0) || 771337;
  var initStage = Math.max(0, Number(opts.initialStage || 0));
  // Stages 0..3 map to Sectors 1..4 (waves 1, 4, 7, 10)
  var startWave = initStage < 4 ? (initStage * 3 + 1) : (initStage + 1);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Mechanics.makeRng(seed),
    time: 0,
    wave: startWave,
    sectorIdx: Mechanics.getSectorIdx(startWave),
    safeRingTimer: 1.65,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    waveBannerTimer: 1.6,
    bossWarningTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing", // "playing" | "gameover"
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    lives: 3,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    grazeCd: 0,
    grazeCount: 0,
    overclocked: false,
    lastUpgradeDropTime: null,
    newRecordEvent: null,
    sfxQueue: [],
    _sfxLast: {},
    telemetry: Mechanics.createTelemetry(),
    sector: Sectors.createSectorState(seed),
    ship: Ship.createShipState(),
    rocks: [],
    hunters: [],
    mines: [],
    pendingBlasts: [],
    boss: null,
    hunterTimer: 12.0,
    bullets: [],
    ufoBullets: [],
    powerups: [],
    particles: [],
    shockwaves: [],
    popups: [],
    telegraphs: [],
    input: {
      left: false, right: false, thrust: false, brake: false, fire: false, warp: false,
      pointerActive: false, pointerPressed: false, pointerX: 0.5, pointerY: 0.5
    }
  };

  if (initStage >= 1 && initStage < 4) state.ship.weaponLv = 2;
  if (initStage >= 2 && initStage < 4) state.ship.weaponLv = 3;
  spawnWave(state, startWave, false);
  return state;
}

function spawnWave(state, waveNum, isTransition) {
  var w = Math.max(1, waveNum || 1);
  state.wave = w;
  state.sectorIdx = Mechanics.getSectorIdx(w);
  state.bullets = [];
  state.ufoBullets = [];
  state.telegraphs = [];
  state.boss = null;
  state.safeRingTimer = 1.6;
  state.waveBannerTimer = 1.65;
  state.bossWarningTimer = (w % 3 === 0) ? 1.85 : 0;
  Sectors.resetSectorHazards(state);

  if (isTransition && (w - 1) % 3 === 0 && w > 1 && state.lives < Mechanics.MAX_LIVES) {
    if (state.lives < 3) {
      state.lives++;
      Mechanics.spawnPopup(state, state.ship.x, state.ship.y - 18, "+1 EXTRA SHIP!", "brightYellow");
    }
  }

  Asteroids.spawnWaveEntities(state, w);
  if (w % 3 === 0) {
    Bosses.spawnBoss(state, w);
    Mechanics.emitSfx(state, "bosshit");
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
    Mechanics.triggerFlash(state, "accent", 0.045);
  }
}

function clearInputs(state) { Ship.clearInputs(state); }
function setInput(state, name, active) { Ship.setInput(state, name, active); }
function setPointer(state, normX, normY, active, pressed) { Ship.setPointer(state, normX, normY, active, pressed); }

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  Ship.clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.waveBannerTimer = 0;
  state.ship.invuln = Math.max(state.ship.invuln, Mechanics.BALANCE.dropInInvulnSec);
  state.safeRingTimer = 1.4;
  Mechanics.triggerHitstop(state, 0.05);
  Mechanics.triggerFlash(state, "brightCyan", 0.06);
  Mechanics.spawnShockwave(state, state.ship.x, state.ship.y, 48, "brightCyan");
  Mechanics.emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  Ship.clearInputs(state);
  Mechanics.spawnPopup(state, state.ship.x, state.ship.y - 12, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.rng = Mechanics.makeRng(state.seed || 771337);
  state.time = 0;
  state.score = 0;
  state.lives = 3;
  state.combo = 0;
  state.maxCombo = 0;
  state.comboTimer = 0;
  state.grazeCd = 0;
  state.grazeCount = 0;
  state.overclocked = false;
  state.lastUpgradeDropTime = null;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.hitstopTimer = 0;
  state.impactFlashTimer = 0;
  state.shakeTime = 0;
  state.dropInBannerTimer = 0;
  state.sfxQueue = [];
  state._sfxLast = {};
  state._entSeq = 0;
  state._bulletSeq = 0;
  state.telemetry = Mechanics.createTelemetry();
  state.sector = Sectors.createSectorState(state.seed || 771337);
  state.powerups = [];
  state.particles = [];
  state.shockwaves = [];
  state.popups = [];
  state.telegraphs = [];
  state.pendingBlasts = [];
  Ship.resetShip(state, false);
  spawnWave(state, 1, false);
}

function nextStage(state) {
  spawnWave(state, state.wave + 1, false);
}

function generateRandom(state, seed) {
  state.seed = (seed && seed > 0) ? Number(seed) : (((state.seed || 771337) * 1664525 + 1013904223) >>> 0);
  state.rng = Mechanics.makeRng(state.seed);
  spawnWave(state, state.wave + 1, false);
}

function jumpToStage(state, idx) {
  var sIdx = Math.max(0, Number(idx || 0));
  var targetWave = sIdx < 4 ? (sIdx * 3 + 1) : (sIdx + 1);
  if (sIdx >= 1 && state.ship.weaponLv < 2) state.ship.weaponLv = 2;
  if (sIdx >= 2 && state.ship.weaponLv < 3) state.ship.weaponLv = 3;
  spawnWave(state, targetWave, false);
}

// =============================================================================
// SMART ZERO-G VECTOR AUTO-AI (Attract Mode Showcase)
// =============================================================================
function pointToSegDist(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1;
  var dy = y2 - y1;
  var lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  var t = Mechanics.clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function computeAttractAi(state) {
  var sh = state.ship;
  var turn = 0, thrust = false, brake = false, fire = false, warp = false;

  // 1. Check beams (Ion Arcs & Boss Lasers) — warp or thrust clear!
  var dangers = Sectors.getSectorHazardZones(state).concat(Bosses.getBossDangerZones(state));
  for (var di = 0; di < dangers.length; di++) {
    var dz = dangers[di];
    var distBeam = pointToSegDist(sh.x, sh.y, dz.x1, dz.y1, dz.x2, dz.y2);
    if (distBeam < (dz.halfW || 8) + 18) {
      if (dz.urgent && sh.warpCd <= 0) return { turn: 0, thrust: false, brake: false, fire: true, warp: true };
      var nx = -(dz.y2 - dz.y1);
      var ny = (dz.x2 - dz.x1);
      var angEsc = Math.atan2(ny, nx);
      var dEsc = angEsc - sh.angle;
      while (dEsc > Math.PI) dEsc -= Math.PI * 2;
      while (dEsc < -Math.PI) dEsc += Math.PI * 2;
      return { turn: dEsc > 0 ? 1 : -1, thrust: Math.abs(dEsc) < 1.1, brake: false, fire: false, warp: false };
    }
  }

  // 2. Check close incoming enemy bullets & boss body — warp or dodge if imminent!
  for (var bi = 0; bi < state.ufoBullets.length; bi++) {
    var eb = state.ufoBullets[bi];
    var bdx = Mechanics.wrapDelta(eb.x, sh.x, ARENA_W);
    var bdy = Mechanics.wrapDelta(eb.y, sh.y, ARENA_H);
    var rvx = eb.vx - sh.vx;
    var rvy = eb.vy - sh.vy;
    var rSpdSq = rvx * rvx + rvy * rvy;
    var tCl = rSpdSq > 1 ? Mechanics.clamp((bdx * rvx + bdy * rvy) / rSpdSq, 0, 0.48) : 0;
    var mX = bdx - rvx * tCl;
    var mY = bdy - rvy * tCl;
    var mDist = Math.hypot(mX, mY);
    if (mDist < 13 && tCl > 0.01) {
      if (tCl < 0.24 && sh.warpCd <= 0) return { turn: 0, thrust: false, brake: false, fire: true, warp: true };
      var bLen = Math.sqrt(rSpdSq) || 1;
      var px = -rvy / bLen;
      var py = rvx / bLen;
      if (px * mX + py * mY < 0) { px = -px; py = -py; }
      var perp = Math.atan2(py, px);
      var dA = perp - sh.angle;
      while (dA > Math.PI) dA -= Math.PI * 2;
      while (dA < -Math.PI) dA += Math.PI * 2;
      return { turn: dA > 0 ? 1 : -1, thrust: Math.abs(dA) < 1.1, brake: false, fire: false, warp: false };
    }
  }
  if (state.boss && state.boss.hp > 0) {
    var bossDist = Mechanics.wrapDist(sh.x, sh.y, state.boss.x, state.boss.y) - state.boss.r;
    if (bossDist < 34) {
      if (sh.warpCd <= 0) return { turn: 0, thrust: false, brake: false, fire: true, warp: true };
      var bx = Mechanics.wrapDelta(state.boss.x, sh.x, ARENA_W);
      var by = Mechanics.wrapDelta(state.boss.y, sh.y, ARENA_H);
      var bAway = Math.atan2(by, bx);
      var dB = bAway - sh.angle;
      while (dB > Math.PI) dB -= Math.PI * 2;
      while (dB < -Math.PI) dB += Math.PI * 2;
      return { turn: dB > 0 ? 1 : -1, thrust: Math.abs(dB) < 1.1, brake: false, fire: false, warp: false };
    }
  }

  // 3. Grab nearby safe powerup
  for (var p = 0; p < state.powerups.length; p++) {
    var pu = state.powerups[p];
    var pd = Mechanics.wrapDist(sh.x, sh.y, pu.x, pu.y);
    if (pd < 115) {
      var pdx = Mechanics.wrapDelta(sh.x, pu.x, ARENA_W);
      var pdy = Mechanics.wrapDelta(sh.y, pu.y, ARENA_H);
      var pAng = Math.atan2(pdy, pdx);
      var pdiff = pAng - sh.angle;
      while (pdiff > Math.PI) pdiff -= Math.PI * 2;
      while (pdiff < -Math.PI) pdiff += Math.PI * 2;
      return { turn: Math.abs(pdiff) > 0.1 ? (pdiff > 0 ? 1 : -1) : 0, thrust: Math.abs(pdiff) < 0.7, brake: false, fire: false, warp: false };
    }
  }

  // 4. Lead nearest threat (hunters > boss parts > rocks)
  var targets = Asteroids.getThreatTargets(state);
  var bossTargets = Bosses.getBossTargets(state);
  for (var bt = 0; bt < bossTargets.length; bt++) targets.push(bossTargets[bt]);

  var best = null;
  var bestScore = -1e9;
  var nearestDangerDist = 1e9;
  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    var dx = Mechanics.wrapDelta(sh.x, t.x, ARENA_W);
    var dy = Mechanics.wrapDelta(sh.y, t.y, ARENA_H);
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < nearestDangerDist) nearestDangerDist = d;
    var prio = (t.kind === "hunter" || t.kind === "clock_ufo" || t.kind === "minelayer") ? 75 : (t.isPart ? 60 : (t.isBoss ? 45 : 0));
    var sc = prio - d;
    if (sc > bestScore) { bestScore = sc; best = { obj: t, dx: dx, dy: dy, d: d }; }
  }

  if (best) {
    var leadT = Math.min(0.60, best.d / 320);
    var aimX = best.dx + (best.obj.vx || 0) * leadT;
    var aimY = best.dy + (best.obj.vy || 0) * leadT;
    var desired = Math.atan2(aimY, aimX);
    var diff = desired - sh.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) > 0.08) turn = diff > 0 ? 1 : -1;
    if (Math.abs(diff) < 0.25 && best.d < 235) fire = true;
    var spd = Math.hypot(sh.vx, sh.vy);
    if (nearestDangerDist < 42 && sh.warpCd <= 0) warp = true;
    else if (best.d > 125 && spd < 82 && Math.abs(diff) < 0.85) thrust = true;
    else if (nearestDangerDist < 68 && Math.abs(diff) > 1.35) thrust = true;
    else if (spd > 130) brake = true;
  }

  return { turn: turn, thrust: thrust, brake: brake, fire: fire, warp: warp };
}

// =============================================================================
// MAIN SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.waveBannerTimer > 0) state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.bossWarningTimer > 0) state.bossWarningTimer = Math.max(0, state.bossWarningTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  Mechanics.updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.3) restartGame(state);
    return;
  }

  Mechanics.stepCombo(state, dt);

  // Sector backdrop & telegraphed sector hazards (Ion Arcs, Gravity Pulses)
  Sectors.updateSector(state, dt);

  // Ship controls (manual or Attract AI)
  var controls = null;
  if (!state.manualMode) {
    controls = computeAttractAi(state);
  }
  Ship.stepShip(state, dt, controls);

  // Asteroids, Hunters, Mines, Enemy Bullets & Boss
  Asteroids.updateAsteroidsAndHunters(state, dt);
  Bosses.updateBoss(state, dt, {
    onSpawnDebris: function (x, y, count) {
      Asteroids.spawnBossDebris(state, x, y, count);
    },
    onSpawnHunters: function (x, y, count) {
      Asteroids.spawnBossHunters(state, x, y, count);
    }
  });

  // Player bullets vs Boss, Hunters, Mines & Rocks
  Ship.stepPlayerBullets(state, dt, {
    hitBoss: function (bl) {
      return Bosses.checkBossBulletHit(state, bl);
    },
    hitHunters: function (bl) {
      for (var hi = state.hunters.length - 1; hi >= 0; hi--) {
        var h = state.hunters[hi];
        if (bl.pierce && bl.hitIds && bl.hitIds["h_" + h.id]) continue;
        if (Mechanics.wrapDist(bl.x, bl.y, h.x, h.y) < (h.r || 12) + 3) {
          if (bl.pierce && bl.hitIds) bl.hitIds["h_" + h.id] = true;
          Asteroids.damageHunter(state, hi, bl.dmg || 1);
          return true;
        }
      }
      return false;
    },
    hitMines: function (bl) {
      for (var mi = state.mines.length - 1; mi >= 0; mi--) {
        var m = state.mines[mi];
        if (bl.pierce && bl.hitIds && bl.hitIds["m_" + m.id]) continue;
        if (Mechanics.wrapDist(bl.x, bl.y, m.x, m.y) < (m.r || 7) + 3) {
          if (bl.pierce && bl.hitIds) bl.hitIds["m_" + m.id] = true;
          Asteroids.damageMine(state, mi, bl.dmg || 1);
          return true;
        }
      }
      return false;
    },
    hitRocks: function (bl) {
      for (var ri = state.rocks.length - 1; ri >= 0; ri--) {
        var rk = state.rocks[ri];
        if (bl.pierce && bl.hitIds && bl.hitIds["r_" + rk.id]) continue;
        if (Mechanics.wrapDist(bl.x, bl.y, rk.x, rk.y) < rk.r + 3.5) {
          if (bl.pierce && bl.hitIds) bl.hitIds["r_" + rk.id] = true;
          Asteroids.damageRock(state, ri, bl.dmg || 1);
          return true;
        }
      }
      return false;
    }
  });

  // Wave cleared when all rocks, hunters, AND boss are cleared!
  var bossAlive = !!(state.boss && state.boss.hp > 0);
  if (!bossAlive && state.rocks.length === 0 && state.hunters.length === 0 && state.phase === "playing") {
    var bonus = 450 + state.wave * 150;
    state.score += bonus;
    if (state.telemetry) state.telemetry.wavesCleared++;
    Mechanics.spawnShockwave(state, ARENA_W * 0.5, ARENA_H * 0.5, 95, "brightGreen");
    Mechanics.spawnPopup(state, ARENA_W * 0.5, ARENA_H * 0.5, "WAVE " + state.wave + " CLEARED! +" + bonus, "brightGreen");
    Mechanics.emitSfx(state, "victory");
    spawnWave(state, state.wave + 1, true);
  }

  Mechanics.recordTelemetry(state);

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

// =============================================================================
// RENDERER & HUD (Zero hardcoded colors, zero ctx.ellipse/roundRect)
// =============================================================================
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
  ctx.font = "bold 9.5px monospace";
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

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, width, height);
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? Math.sin(state.time * 95) * state.shakeMag : 0;
  var shakeY = state.shakeTime > 0 ? Math.cos(state.time * 112) * state.shakeMag * 0.8 : 0;
  var ox = Math.round((viewW - ARENA_W) * 0.5 + shakeX);
  var oy = Math.round(Mechanics.TOP_BAR_H + shakeY);

  // 1. Sector Backdrop, Stars, O-Maze Core & Safe-Ring Aura
  Sectors.renderSectorBackdrop(ctx, ox, oy, state, pal);

  // 2. Arena-clipped Vector Gameplay Layer
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, ARENA_W, ARENA_H);
  ctx.clip();

  Sectors.renderSectorHazards(ctx, ox, oy, state, pal);
  Mechanics.renderTelegraphs(ctx, ox, oy, state, pal);
  Asteroids.renderAsteroidsAndHunters(ctx, ox, oy, state, pal);
  Bosses.renderBoss(ctx, ox, oy, state, pal);
  Ship.renderBullets(ctx, ox, oy, state, pal);
  Ship.renderShip(ctx, ox, oy, state, pal);

  ctx.restore();

  // 3. Shockwaves, Particles, Popups & Impact Flash
  Mechanics.renderEffects(ctx, ox, oy, state, pal);
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 3.8);
    ctx.fillStyle = Mechanics.palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, Mechanics.TOP_BAR_H, viewW, WORLD_HEIGHT - Mechanics.TOP_BAR_H);
    ctx.globalAlpha = 1;
  }

  // 4. Boss HUD
  Bosses.renderBossHud(ctx, viewW, state, pal);

  // 5. Top Bar HUD
  var sec = Sectors.getSector(state.wave);
  var rank = Mechanics.getRankInfo(state.combo);
  var sh = state.ship;

  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, Mechanics.TOP_BAR_H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : Mechanics.palColor(pal, sec.accentKey);
  ctx.fillRect(0, Mechanics.TOP_BAR_H - 1, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 8.5px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("WAYLAND DRIFT", 23, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 7.5px monospace";
  if (sh.powerKind) {
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText(sh.powerKind.toUpperCase() + " " + sh.powerTimer.toFixed(1) + "s  •  LV" + sh.weaponLv + "  •  SHIPS " + state.lives, viewW * 0.5, 14);
  } else {
    ctx.fillStyle = pal.brightGreen;
    ctx.fillText(sec.shortName + " W" + state.wave + "  •  LV" + sh.weaponLv + (sh.shieldTimer > 0 ? "+SH" : "") + "  •  SHIPS " + state.lives, viewW * 0.5, 14);
  }

  ctx.textAlign = "right";
  if (state.combo >= 4) {
    ctx.fillStyle = Mechanics.palColor(pal, rank.color);
    ctx.fillText(rank.grade + " x" + state.combo + "  SCORE " + state.score, viewW - 8, 14);
  } else {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  }
  ctx.textAlign = "left";

  // 6. Contextual Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 240, 40, "PLAYER 1 JOINED!", "A/D ROTATE • W THRUST • SPACE FIRE • SHIFT WARP", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 214, 42, "DRIFT TERMINATED", "SCORE " + state.score + "  •  WAVE " + state.wave + "  •  RESPAWNING...", pal.brightRed, pal, 1);
  } else if (state.bossWarningTimer > 0 && state.boss) {
    drawBanner(ctx, viewW, 56, 224, 34, "WARNING: " + state.boss.name, sec.name + " — WAVE " + state.wave, pal.brightRed, pal, Math.min(1, state.bossWarningTimer * 1.5));
  } else if (state.waveBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 210, 32, sec.name + " — WAVE " + state.wave, sec.subtitle, Mechanics.palColor(pal, sec.accentKey), pal, Math.min(1, state.waveBannerTimer * 1.6));
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 110 : ((state.waveBannerTimer > 0 || state.bossWarningTimer > 0) ? 98 : 56);
    drawBanner(ctx, viewW, toastY, 170, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // 7. Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.80;
  ctx.fillRect(0, WORLD_HEIGHT - Mechanics.BOT_BAR_H, viewW, Mechanics.BOT_BAR_H);
  ctx.globalAlpha = 1;
  ctx.font = viewW < 460 ? "bold 6px monospace" : "bold 6.5px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] AIM  [W/S] THRUST/BRAKE  [SPACE] FIRE  [SHIFT] WARP  [1-4] SECTOR  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
