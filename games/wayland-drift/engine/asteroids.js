.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND DRIFT 2.0 — Vector Asteroids, Hostile Hunters, Mines & Chain Novas
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ellipse/roundRect,
// fully deterministic RNG via state.rng).
// =============================================================================

var ROCK_SPECS = {
  standard: {
    id: "standard",
    minWave: 1,
    radii: { 3: 20.0, 2: 12.5, 1: 7.5 },
    hp: { 3: 1, 2: 1, 1: 1 },
    speed: { 3: 24, 2: 39, 1: 56 },
    score: { 3: 50, 2: 90, 1: 140 },
    colorKey: "brightRed",
    tierColors: { 3: "brightRed", 2: "brightYellow", 1: "brightMagenta" },
    splitKind: "standard",
    splitCount: 2,
    splitToSmall: false,
    tags: ["X11", "BLOAT", "LEGACY", "XORG", "SWAP", "CORE"]
  },
  armored: {
    id: "armored",
    minWave: 2,
    radii: { 3: 21.0, 2: 13.5, 1: 8.0 },
    hp: { 3: 2, 2: 2, 1: 1 },
    speed: { 3: 20, 2: 32, 1: 48 },
    score: { 3: 120, 2: 160, 1: 190 },
    colorKey: "brightCyan",
    tierColors: { 3: "brightCyan", 2: "brightCyan", 1: "cyan" },
    splitKind: "standard",
    splitCount: 2,
    splitToSmall: false,
    tags: ["KMS", "DRM", "GLIBC", "MESA", "UDEV", "INIT"]
  },
  crystal: {
    id: "crystal",
    minWave: 4,
    radii: { 3: 18.0, 2: 11.5, 1: 7.0 },
    hp: { 3: 1, 2: 1, 1: 1 },
    speed: { 3: 36, 2: 52, 1: 70 },
    score: { 3: 150, 2: 175, 1: 210 },
    colorKey: "brightMagenta",
    tierColors: { 3: "brightMagenta", 2: "brightMagenta", 1: "accent" },
    splitKind: "crystal",
    splitCount: 2,
    splitToSmall: true,
    tags: ["SHARD", "PRISM", "GLSL", "SPIRV", "RAY", "LUX"]
  },
  volatile: {
    id: "volatile",
    minWave: 7,
    radii: { 3: 19.5, 2: 12.5, 1: 8.0 },
    hp: { 3: 1, 2: 1, 1: 1 },
    speed: { 3: 22, 2: 34, 1: 48 },
    score: { 3: 160, 2: 190, 1: 220 },
    colorKey: "brightYellow",
    coreColorKey: "brightRed",
    tierColors: { 3: "brightYellow", 2: "brightYellow", 1: "orange" },
    splitKind: null,
    splitCount: 0,
    splitToSmall: false,
    blastRadius: 46,
    blastDelay: 0.48,
    tags: ["NOVA", "VOLT", "FLUX", "ION", "CORE", "PULSE"]
  }
};

var MAX_ACTIVE_HUNTERS = 2;
var MAX_ACTIVE_MINES = 4;
var MAX_BOSS_DEBRIS_ROCKS = 12;
var MAX_TOTAL_ROCKS = 24;

// -----------------------------------------------------------------------------
// Deterministic RNG Helpers
// -----------------------------------------------------------------------------

function _ensureRng(state) {
  if (!state.rng) state.rng = Mechanics.makeRng(771337);
  return state.rng;
}

function _ensureContainers(state) {
  if (!state.rocks) state.rocks = [];
  if (!state.hunters) state.hunters = [];
  if (!state.mines) state.mines = [];
  if (!state.ufoBullets) state.ufoBullets = [];
  if (!state.powerups) state.powerups = [];
  if (!state.pendingBlasts) state.pendingBlasts = [];
}

// -----------------------------------------------------------------------------
// Vector Polygon Builders (Deterministic)
// -----------------------------------------------------------------------------

function _makeStandardPoly(rng, radius) {
  var pts = [];
  var verts = rng.int(9, 12);
  for (var i = 0; i < verts; i++) {
    var ang = (i / verts) * Math.PI * 2;
    var r = radius * rng.range(0.74, 1.08);
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }
  return pts;
}

function _makeArmoredPoly(rng, radius) {
  var pts = [];
  var verts = 6;
  var jitter = rng.range(-0.08, 0.08);
  for (var i = 0; i < verts; i++) {
    var ang = (i / verts) * Math.PI * 2 + jitter;
    var r = radius * (i % 2 === 0 ? 1.02 : 0.96);
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }
  return pts;
}

function _makeCrystalPoly(rng, radius) {
  var stretch = rng.range(1.16, 1.28);
  var width = rng.range(0.50, 0.60);
  return [
    [radius * stretch, 0],
    [radius * 0.28, radius * width],
    [-radius * 0.52, radius * (width * 0.82)],
    [-radius * (stretch * 0.94), 0],
    [-radius * 0.52, -radius * (width * 0.82)],
    [radius * 0.28, -radius * width]
  ];
}

function _makeVolatilePoly(rng, radius) {
  var pts = [];
  var verts = 8;
  for (var i = 0; i < verts; i++) {
    var ang = (i / verts) * Math.PI * 2;
    var r = radius * (i % 2 === 0 ? rng.range(0.96, 1.06) : rng.range(0.76, 0.86));
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }
  return pts;
}

function _makePolyForKind(rng, kind, radius) {
  if (kind === "armored") return _makeArmoredPoly(rng, radius);
  if (kind === "crystal") return _makeCrystalPoly(rng, radius);
  if (kind === "volatile") return _makeVolatilePoly(rng, radius);
  return _makeStandardPoly(rng, radius);
}

// -----------------------------------------------------------------------------
// Fair Spawn-Ring & Trajectory Protection
// -----------------------------------------------------------------------------

function _findSafeSpawnPos(state, minDist) {
  var rng = _ensureRng(state);
  var sh = state.ship || { x: Mechanics.ARENA_W * 0.5, y: Mechanics.ARENA_H * 0.5 };
  var safeR = minDist || Mechanics.BALANCE.safeSpawnRadius;

  for (var attempt = 0; attempt < 24; attempt++) {
    var x = rng.range(0, Mechanics.ARENA_W);
    var y = rng.range(0, Mechanics.ARENA_H);
    if (Mechanics.wrapDist(x, y, sh.x, sh.y) >= safeR) {
      return { x: x, y: y };
    }
  }

  // Deterministic fallback: opposite side of the toroidal arena
  var ox = Mechanics.wrapX(sh.x + Mechanics.ARENA_W * 0.5 + rng.range(-44, 44));
  var oy = Mechanics.wrapY(sh.y + Mechanics.ARENA_H * 0.5 + rng.range(-28, 28));
  if (Mechanics.wrapDist(ox, oy, sh.x, sh.y) < safeR) {
    ox = Mechanics.wrapX(sh.x + Mechanics.ARENA_W * 0.5);
    oy = Mechanics.wrapY(sh.y + Mechanics.ARENA_H * 0.5);
  }
  return { x: ox, y: oy };
}

function _safeInitialVelocity(state, x, y, spd, rockR) {
  var rng = _ensureRng(state);
  var sh = state.ship;
  var ang = rng.range(0, Math.PI * 2);

  if (!sh) {
    return { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd };
  }

  var dx = Mechanics.wrapDelta(x, sh.x, Mechanics.ARENA_W);
  var dy = Mechanics.wrapDelta(y, sh.y, Mechanics.ARENA_H);
  var toShipAng = Math.atan2(dy, dx);
  var vx = Math.cos(ang) * spd;
  var vy = Math.sin(ang) * spd;

  // Verify closest approach over the first 1.6s so no rock rockets at the ship
  var spdSq = vx * vx + vy * vy;
  var tClosest = spdSq > 0.001 ? Mechanics.clamp((dx * vx + dy * vy) / spdSq, 0, 1.6) : 0;
  var cx = dx - vx * tClosest;
  var cy = dy - vy * tClosest;
  var minApproach = Math.sqrt(cx * cx + cy * cy);
  var minSafeApproach = (rockR || 20) + Mechanics.SHIP_HIT_R + 58;

  if (minApproach < minSafeApproach) {
    // Redirect tangentially or away from the ship
    var sign = rng.next() < 0.5 ? 1 : -1;
    ang = toShipAng + sign * rng.range(1.45, 2.55);
    vx = Math.cos(ang) * spd;
    vy = Math.sin(ang) * spd;
  }

  return { vx: vx, vy: vy };
}

// -----------------------------------------------------------------------------
// Rock Creation & Spawners
// -----------------------------------------------------------------------------

function _createRock(state, kind, x, y, tier, velOverride) {
  var rng = _ensureRng(state);
  var spec = ROCK_SPECS[kind] || ROCK_SPECS.standard;
  var t = Mechanics.clamp(tier || 3, 1, 3);
  var r = spec.radii[t] || 12.5;
  var maxHp = spec.hp[t] || 1;
  var waveScale = Math.min(24, Math.max(0, (state.wave || 1) - 1) * 2.6);
  var baseSpd = (spec.speed[t] || 32) + waveScale;

  var vel;
  if (velOverride) {
    vel = velOverride;
  } else {
    var ang = rng.range(0, Math.PI * 2);
    vel = { vx: Math.cos(ang) * baseSpd, vy: Math.sin(ang) * baseSpd };
  }

  var colorKey = (spec.tierColors && spec.tierColors[t]) ? spec.tierColors[t] : spec.colorKey;
  var tagList = spec.tags || ROCK_SPECS.standard.tags;
  var rotRange = kind === "crystal" ? 2.8 : (kind === "armored" ? 1.1 : 1.9);

  return {
    id: (state._entSeq = (state._entSeq || 0) + 1),
    kind: spec.id,
    x: Mechanics.wrapX(x),
    y: Mechanics.wrapY(y),
    vx: vel.vx,
    vy: vel.vy,
    angle: rng.range(0, Math.PI * 2),
    rotSpd: rng.range(-rotRange, rotRange),
    tier: t,
    r: r,
    hp: maxHp,
    maxHp: maxHp,
    hurtTimer: 0,
    grazeCd: 0,
    phase: rng.range(0, Math.PI * 2),
    poly: _makePolyForKind(rng, spec.id, r),
    tag: tagList[rng.int(0, tagList.length - 1)],
    colorKey: colorKey,
    coreColorKey: spec.coreColorKey || null
  };
}

function _buildWaveRockRoster(state, waveNum) {
  var rng = _ensureRng(state);
  var isBossWave = (waveNum % 3 === 0);
  var sec = Mechanics.getSectorIdx(waveNum);
  var loop = Mechanics.getLoopCount(waveNum);

  if (isBossWave) {
    if (waveNum === 3) return ["standard", "standard", "armored"];
    if (waveNum === 6) return ["standard", "armored", "crystal"];
    if (waveNum === 9) return ["standard", "armored", "crystal", "volatile"];
    return ["standard", "armored", "crystal", "volatile"];
  }

  // Non-boss waves: 4 rocks in Wave 1 scaling cleanly up to 7 in Sector 4
  if (waveNum === 1) return ["standard", "standard", "standard", "standard"];
  if (waveNum === 2) return ["standard", "standard", "standard", "standard", "armored"];
  if (waveNum === 4) return ["standard", "standard", "armored", "crystal", "crystal"];
  if (waveNum === 5) return ["standard", "standard", "armored", "armored", "crystal", "crystal"];
  if (waveNum === 7) return ["standard", "standard", "armored", "crystal", "volatile", "volatile"];
  if (waveNum === 8) return ["standard", "armored", "armored", "crystal", "volatile", "volatile"];
  if (waveNum === 10) return ["standard", "standard", "armored", "armored", "crystal", "crystal", "volatile"];
  if (waveNum === 11) return ["standard", "armored", "armored", "crystal", "crystal", "volatile", "volatile"];

  // Loop 2+ non-boss waves (cap at 7 rocks, mixed archetypes)
  var count = Math.min(7, 4 + sec + Math.min(1, loop));
  var pool = ["standard", "armored", "crystal", "volatile"];
  var list = ["standard", "armored", "crystal", "volatile"];
  while (list.length < count) {
    list.push(pool[rng.int(0, pool.length - 1)]);
  }
  return list.slice(0, count);
}

function spawnWaveEntities(state, waveNum) {
  _ensureContainers(state);
  var rng = _ensureRng(state);
  var w = Math.max(1, waveNum || 1);
  state.wave = w;
  state.rocks = [];
  state.hunters = [];
  state.mines = [];
  state.ufoBullets = [];
  state.pendingBlasts = [];
  state.ufo = null;

  var sec = Mechanics.getSectorIdx(w);
  var isBossWave = (w % 3 === 0);
  state.hunterTimer = isBossWave ? Math.max(9.0, 14.0 - sec * 1.5) : Math.max(5.2, 10.5 - sec * 1.7);

  var roster = _buildWaveRockRoster(state, w);
  for (var i = 0; i < roster.length; i++) {
    var kind = roster[i];
    var spec = ROCK_SPECS[kind] || ROCK_SPECS.standard;
    var pos = _findSafeSpawnPos(state, Mechanics.BALANCE.safeSpawnRadius);
    var waveScale = Math.min(22, Math.max(0, w - 1) * 2.4);
    var spd = (spec.speed[3] || 24) + waveScale;
    var vel = _safeInitialVelocity(state, pos.x, pos.y, spd, spec.radii[3]);
    var rk = _createRock(state, kind, pos.x, pos.y, 3, vel);
    // Tiny deterministic stagger in rotation
    rk.phase = rng.range(0, Math.PI * 2);
    state.rocks.push(rk);
  }
}

function spawnBossDebris(state, x, y, count) {
  _ensureContainers(state);
  var rng = _ensureRng(state);
  var n = Math.min(Math.max(1, count || 2), 4);
  var sh = state.ship;
  var sec = Mechanics.getSectorIdx(state.wave || 1);

  for (var i = 0; i < n; i++) {
    if (state.rocks.length >= MAX_BOSS_DEBRIS_ROCKS) break;
    var ang = (Math.PI * 2 * i) / n + rng.range(-0.35, 0.35);
    var sx = Mechanics.wrapX(x + Math.cos(ang) * 18);
    var sy = Mechanics.wrapY(y + Math.sin(ang) * 18);
    if (sh && Mechanics.wrapDist(sx, sy, sh.x, sh.y) < 52) {
      var away = Math.atan2(Mechanics.wrapDelta(sh.y, sy, Mechanics.ARENA_H), Mechanics.wrapDelta(sh.x, sx, Mechanics.ARENA_W));
      sx = Mechanics.wrapX(sh.x + Math.cos(away) * 60);
      sy = Mechanics.wrapY(sh.y + Math.sin(away) * 60);
      ang = away + rng.range(-0.5, 0.5);
    }
    var kind = (sec >= 1 && rng.next() < 0.35) ? "crystal" : "standard";
    var spd = rng.range(38, 56);
    var vel = { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd };
    state.rocks.push(_createRock(state, kind, sx, sy, 1, vel));
  }
  Mechanics.spawnBurst(state, x, y, "brightYellow", 8);
}

// -----------------------------------------------------------------------------
// Hostile Vector Craft Creation (clock_ufo, hunter, minelayer)
// -----------------------------------------------------------------------------

function _createHunter(state, kind, x, y) {
  var rng = _ensureRng(state);
  var sec = Mechanics.getSectorIdx(state.wave || 1);
  var loop = Mechanics.getLoopCount(state.wave || 1);

  if (kind === "hunter") {
    var sh = state.ship;
    var initAng = sh
      ? Math.atan2(Mechanics.wrapDelta(y, sh.y, Mechanics.ARENA_H), Mechanics.wrapDelta(x, sh.x, Mechanics.ARENA_W))
      : rng.range(0, Math.PI * 2);
    var chaseSpd = Mechanics.clamp(74 + sec * 6 + loop * 4, 74, 94);
    return {
      id: (state._entSeq = (state._entSeq || 0) + 1),
      kind: "hunter",
      x: Mechanics.wrapX(x),
      y: Mechanics.wrapY(y),
      vx: Math.cos(initAng) * (chaseSpd * 0.55),
      vy: Math.sin(initAng) * (chaseSpd * 0.55),
      angle: initAng,
      aimAngle: initAng,
      chaseSpd: chaseSpd,
      flankDir: rng.next() < 0.5 ? 1 : -1,
      r: 9.5,
      hp: 2,
      maxHp: 2,
      hurtTimer: 0,
      grazeCd: 0,
      fireCd: rng.range(1.4, 2.0),
      chargeTimer: 0,
      chargeDuration: 0.50,
      life: 24.0,
      phase: rng.range(0, Math.PI * 2),
      colorKey: "brightRed"
    };
  }

  if (kind === "minelayer") {
    var mAng = rng.range(0, Math.PI * 2);
    var mSpd = 46 + sec * 3;
    return {
      id: (state._entSeq = (state._entSeq || 0) + 1),
      kind: "minelayer",
      x: Mechanics.wrapX(x),
      y: Mechanics.wrapY(y),
      vx: Math.cos(mAng) * mSpd,
      vy: Math.sin(mAng) * mSpd,
      angle: rng.range(0, Math.PI * 2),
      steerTimer: rng.range(2.2, 4.0),
      r: 11.5,
      hp: 3,
      maxHp: 3,
      hurtTimer: 0,
      grazeCd: 0,
      mineCd: rng.range(1.6, 2.4),
      chargeTimer: 0,
      chargeDuration: 0,
      life: 24.0,
      phase: rng.range(0, Math.PI * 2),
      colorKey: "brightMagenta"
    };
  }

  // Default: clock_ufo
  var dir = rng.next() < 0.5 ? 1 : -1;
  var uSpd = 66 + sec * 5 + Math.min(12, loop * 4);
  return {
    id: (state._entSeq = (state._entSeq || 0) + 1),
    kind: "clock_ufo",
    x: Mechanics.wrapX(x),
    y: Mechanics.wrapY(y),
    vx: dir * uSpd,
    vy: 0,
    angle: 0,
    aimAngle: 0,
    r: 11.0,
    hp: (state.wave || 1) >= 4 ? 2 : 1,
    maxHp: (state.wave || 1) >= 4 ? 2 : 1,
    hurtTimer: 0,
    grazeCd: 0,
    fireCd: rng.range(1.2, 1.7),
    chargeTimer: 0,
    chargeDuration: 0.45,
    life: 16.0,
    phase: rng.range(0, Math.PI * 2),
    colorKey: "brightYellow"
  };
}

function spawnBossHunters(state, x, y, count) {
  _ensureContainers(state);
  var rng = _ensureRng(state);
  var n = Math.min(Math.max(1, count || 1), MAX_ACTIVE_HUNTERS);
  var sh = state.ship;

  for (var i = 0; i < n; i++) {
    if (state.hunters.length >= MAX_ACTIVE_HUNTERS) break;
    var ang = rng.range(0, Math.PI * 2);
    var sx = Mechanics.wrapX(x + Math.cos(ang) * 26);
    var sy = Mechanics.wrapY(y + Math.sin(ang) * 26);
    if (sh && Mechanics.wrapDist(sx, sy, sh.x, sh.y) < Mechanics.BALANCE.safeSpawnRadius * 0.72) {
      var safe = _findSafeSpawnPos(state, Mechanics.BALANCE.safeSpawnRadius);
      sx = safe.x;
      sy = safe.y;
    }
    var h = _createHunter(state, "hunter", sx, sy);
    h.fireCd = 1.65;
    state.hunters.push(h);
    Mechanics.spawnShockwave(state, sx, sy, 26, "brightRed");
  }
  Mechanics.emitSfx(state, "clock");
}

function _spawnPeriodicHunter(state) {
  if (state.hunters.length >= MAX_ACTIVE_HUNTERS) return;
  var rng = _ensureRng(state);
  var w = state.wave || 1;
  var kind = "clock_ufo";

  if (w >= 7) {
    var hasMinelayer = false;
    for (var i = 0; i < state.hunters.length; i++) {
      if (state.hunters[i].kind === "minelayer") { hasMinelayer = true; break; }
    }
    var roll = rng.next();
    if (!hasMinelayer && roll < 0.30) kind = "minelayer";
    else if (roll < 0.65) kind = "hunter";
    else kind = "clock_ufo";
  } else if (w >= 4) {
    kind = rng.next() < 0.50 ? "hunter" : "clock_ufo";
  }

  var pos = _findSafeSpawnPos(state, Mechanics.BALANCE.safeSpawnRadius);
  var h = _createHunter(state, kind, pos.x, pos.y);
  state.hunters.push(h);
  Mechanics.spawnShockwave(state, h.x, h.y, 28, h.colorKey);
  Mechanics.emitSfx(state, "clock");
}

function _spawnProximityMine(state, x, y) {
  if (state.mines.length >= MAX_ACTIVE_MINES) return false;
  var rng = _ensureRng(state);
  var driftAng = rng.range(0, Math.PI * 2);
  var driftSpd = rng.range(3, 8);
  state.mines.push({
    id: (state._entSeq = (state._entSeq || 0) + 1),
    x: Mechanics.wrapX(x),
    y: Mechanics.wrapY(y),
    vx: Math.cos(driftAng) * driftSpd,
    vy: Math.sin(driftAng) * driftSpd,
    angle: rng.range(0, Math.PI * 2),
    rotSpd: rng.range(-1.4, 1.4),
    r: 7.5,
    triggerR: 42,
    blastR: 30,
    hp: 1,
    maxHp: 1,
    hurtTimer: 0,
    grazeCd: 0,
    armed: false,
    detonateTimer: 0,
    detonateDuration: Math.max(0.55, Mechanics.BALANCE.telegraphSec),
    life: 18.0,
    phase: rng.range(0, Math.PI * 2),
    colorKey: "brightMagenta"
  });
  return true;
}

// -----------------------------------------------------------------------------
// Chain Nova Blast Resolution (Never Damages Player!)
// -----------------------------------------------------------------------------

function _detonateChainBlast(state, x, y, radius, chainDepth, labelOnHit) {
  Mechanics.spawnShockwave(state, x, y, radius, "brightYellow");
  Mechanics.spawnShockwave(state, x, y, radius * 0.62, "brightRed");
  Mechanics.spawnBurst(state, x, y, "brightYellow", 16);
  Mechanics.triggerShake(state, 3.2, 0.16);
  Mechanics.emitSfx(state, "bosshit");

  // Snapshot targets first so splice/push during damage calls cannot shift indices
  var hitRocks = [];
  for (var ri = 0; ri < state.rocks.length; ri++) {
    var rk = state.rocks[ri];
    if (Mechanics.wrapDist(x, y, rk.x, rk.y) <= radius + rk.r) {
      hitRocks.push(rk);
    }
  }
  var hitMines = [];
  for (var mi = 0; mi < state.mines.length; mi++) {
    var mn = state.mines[mi];
    if (Mechanics.wrapDist(x, y, mn.x, mn.y) <= radius + mn.r) {
      hitMines.push(mn);
    }
  }
  var hitHunters = [];
  for (var hi = 0; hi < state.hunters.length; hi++) {
    var hn = state.hunters[hi];
    if (Mechanics.wrapDist(x, y, hn.x, hn.y) <= radius + hn.r) {
      hitHunters.push(hn);
    }
  }

  var kills = 0;
  var opts = { fromChain: true, chainDepth: (chainDepth || 0) + 1 };

  for (var a = 0; a < hitRocks.length; a++) {
    var rIdx = state.rocks.indexOf(hitRocks[a]);
    if (rIdx >= 0 && damageRock(state, rIdx, 99, opts)) kills++;
  }
  for (var b = 0; b < hitMines.length; b++) {
    var mIdx = state.mines.indexOf(hitMines[b]);
    if (mIdx >= 0 && damageMine(state, mIdx, 99, opts)) kills++;
  }
  for (var c = 0; c < hitHunters.length; c++) {
    var hIdx = state.hunters.indexOf(hitHunters[c]);
    if (hIdx >= 0 && damageHunter(state, hIdx, 2, opts)) kills++;
  }

  if (kills > 0 && labelOnHit) {
    var bonus = 150 * kills;
    Mechanics.registerKillScore(state, bonus, x, y - 8, labelOnHit + " +" + bonus, "brightYellow");
  }
}

// -----------------------------------------------------------------------------
// Damage API: damageRock, damageHunter, damageMine
// -----------------------------------------------------------------------------

function damageRock(state, idx, dmg, opts) {
  if (!state || !state.rocks || idx < 0 || idx >= state.rocks.length) return false;
  var rk = state.rocks[idx];
  var amount = (dmg === undefined || dmg === null) ? 1 : dmg;
  rk.hp -= amount;
  rk.hurtTimer = 0.14;

  if (rk.hp > 0) {
    Mechanics.spawnBurst(state, rk.x, rk.y, "brightCyan", 6);
    Mechanics.emitSfx(state, "hit");
    if (rk.kind === "armored" && rk.hp === 1) {
      Mechanics.spawnPopup(state, rk.x, rk.y - 10, "CRACKED!", "brightCyan");
    }
    return false;
  }

  state.rocks.splice(idx, 1);
  var spec = ROCK_SPECS[rk.kind] || ROCK_SPECS.standard;
  var basePts = spec.score[rk.tier] || 50;
  var fromChain = !!(opts && opts.fromChain);
  var chainDepth = (opts && opts.chainDepth) || 0;

  var label = "";
  if (!fromChain && rk.tier === 3) {
    if (rk.kind === "volatile") label = "NOVA ARMED!";
    else if (rk.kind === "armored") label = "ARMOR BREAK!";
    else if (rk.kind === "crystal") label = "SHARD SPLIT!";
    else label = "RM -RF " + rk.tag;
  }

  Mechanics.registerKillScore(
    state,
    basePts,
    rk.x,
    rk.y,
    label,
    rk.kind === "volatile" ? "brightYellow" : "brightGreen"
  );
  Mechanics.spawnBurst(state, rk.x, rk.y, rk.colorKey, rk.tier * 4 + 5);
  Mechanics.emitSfx(state, "stomp", state.combo);

  if (rk.kind === "volatile" && chainDepth <= 4) {
    _ensureContainers(state);
    var delay = spec.blastDelay || 0.48;
    var blastR = spec.blastRadius || 46;
    state.pendingBlasts.push({
      x: rk.x,
      y: rk.y,
      r: blastR,
      timer: delay,
      maxTimer: delay,
      chainDepth: chainDepth,
      label: "CHAIN NOVA!"
    });
    Mechanics.spawnTelegraph(state, "ring", rk.x, rk.y, rk.x, rk.y, delay, "brightYellow", blastR);
    Mechanics.spawnShockwave(state, rk.x, rk.y, 18, "brightRed");
  } else if (rk.tier > 1 && spec.splitKind && spec.splitCount > 0 && state.rocks.length < MAX_TOTAL_ROCKS) {
    var rng = _ensureRng(state);
    var childTier = spec.splitToSmall ? 1 : (rk.tier - 1);
    var childSpec = ROCK_SPECS[spec.splitKind] || ROCK_SPECS.standard;
    var waveScale = Math.min(24, Math.max(0, (state.wave || 1) - 1) * 2.5);
    var baseAng = Math.atan2(rk.vy, rk.vx);
    for (var s = 0; s < spec.splitCount; s++) {
      if (state.rocks.length >= MAX_TOTAL_ROCKS) break;
      var spread = (s === 0 ? -1 : 1) * rng.range(0.55, 1.15);
      var cAng = baseAng + spread;
      var cSpd = (childSpec.speed[childTier] || 42) + waveScale + rng.range(-4, 8);
      var cx = Mechanics.wrapX(rk.x + Math.cos(cAng) * 5);
      var cy = Mechanics.wrapY(rk.y + Math.sin(cAng) * 5);
      state.rocks.push(_createRock(state, spec.splitKind, cx, cy, childTier, {
        vx: Math.cos(cAng) * cSpd,
        vy: Math.sin(cAng) * cSpd
      }));
    }
  }

  return true;
}

function damageHunter(state, idx, dmg, opts) {
  if (!state || !state.hunters || idx < 0 || idx >= state.hunters.length) return false;
  var h = state.hunters[idx];
  var amount = (dmg === undefined || dmg === null) ? 1 : dmg;
  h.hp -= amount;
  h.hurtTimer = 0.14;

  if (h.hp > 0) {
    Mechanics.spawnBurst(state, h.x, h.y, h.colorKey, 6);
    Mechanics.emitSfx(state, "hit");
    return false;
  }

  state.hunters.splice(idx, 1);
  var rng = _ensureRng(state);
  var fromChain = !!(opts && opts.fromChain);

  var pts = 500;
  var label = "CLOCK UFO +500";
  var dropPowerup = true;

  if (h.kind === "hunter") {
    pts = 400;
    label = "DART KO +400";
    dropPowerup = rng.next() < 0.45;
  } else if (h.kind === "minelayer") {
    pts = 550;
    label = "DAEMON KO +550";
    dropPowerup = rng.next() < 0.55;
  }

  Mechanics.registerKillScore(state, pts, h.x, h.y, fromChain ? "" : label, h.colorKey);
  if (dropPowerup) {
    Mechanics.spawnPowerup(state, h.x, h.y);
  }
  Mechanics.spawnShockwave(state, h.x, h.y, 52, h.colorKey);
  Mechanics.spawnBurst(state, h.x, h.y, h.colorKey, 20);
  Mechanics.triggerHitstop(state, 0.035);
  Mechanics.triggerShake(state, 3.4, 0.18);
  Mechanics.emitSfx(state, "bosshit");
  return true;
}

function damageMine(state, idx, dmg, opts) {
  if (!state || !state.mines || idx < 0 || idx >= state.mines.length) return false;
  var m = state.mines[idx];
  var amount = (dmg === undefined || dmg === null) ? 1 : dmg;
  m.hp -= amount;
  m.hurtTimer = 0.12;

  if (m.hp > 0) {
    Mechanics.spawnBurst(state, m.x, m.y, "brightMagenta", 5);
    Mechanics.emitSfx(state, "hit");
    return false;
  }

  state.mines.splice(idx, 1);
  var fromChain = !!(opts && opts.fromChain);
  var chainDepth = (opts && opts.chainDepth) || 0;

  Mechanics.registerKillScore(state, 180, m.x, m.y, fromChain ? "" : "MINE BLAST!", "brightCyan");
  if (chainDepth < 4) {
    _detonateChainBlast(state, m.x, m.y, 44, chainDepth, "CHAIN NOVA!");
  } else {
    Mechanics.spawnShockwave(state, m.x, m.y, 40, "brightCyan");
    Mechanics.spawnBurst(state, m.x, m.y, "brightYellow", 12);
    Mechanics.emitSfx(state, "bosshit");
  }
  return true;
}

// -----------------------------------------------------------------------------
// Main Update Loop: updateAsteroidsAndHunters
// -----------------------------------------------------------------------------

function _angleDiff(from, to) {
  var d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function updateAsteroidsAndHunters(state, dt) {
  if (!state) return;
  _ensureContainers(state);
  var rng = _ensureRng(state);
  var sh = state.ship;
  var sec = Mechanics.getSectorIdx(state.wave || 1);
  var loop = Mechanics.getLoopCount(state.wave || 1);
  var aliveShip = !!(sh && state.phase !== "gameover");

  // 1. Tick pending telegraphed volatile shock-blasts
  for (var pb = state.pendingBlasts.length - 1; pb >= 0; pb--) {
    var bl = state.pendingBlasts[pb];
    bl.timer -= dt;
    if (bl.timer <= 0) {
      state.pendingBlasts.splice(pb, 1);
      _detonateChainBlast(state, bl.x, bl.y, bl.r, bl.chainDepth, bl.label || "CHAIN NOVA!");
    }
  }

  // 2. Move & rotate rocks + ship collision / near-miss graze
  for (var ri = 0; ri < state.rocks.length; ri++) {
    var rk = state.rocks[ri];
    rk.x = Mechanics.wrapX(rk.x + rk.vx * dt);
    rk.y = Mechanics.wrapY(rk.y + rk.vy * dt);
    rk.angle += rk.rotSpd * dt;
    if (rk.hurtTimer > 0) rk.hurtTimer = Math.max(0, rk.hurtTimer - dt);
    if (rk.grazeCd > 0) rk.grazeCd = Math.max(0, rk.grazeCd - dt);

    if (aliveShip) {
      var rd = Mechanics.wrapDist(rk.x, rk.y, sh.x, sh.y);
      if (rd < rk.r + Mechanics.SHIP_HIT_R) {
        if (sh.invuln <= 0) {
          Mechanics.applyShipDamage(state, "rock");
          // Nudge rock softly away so it does not stay overlapping on recovery
          var awayAng = Math.atan2(
            Mechanics.wrapDelta(sh.y, rk.y, Mechanics.ARENA_H),
            Mechanics.wrapDelta(sh.x, rk.x, Mechanics.ARENA_W)
          );
          var rSpd = Math.sqrt(rk.vx * rk.vx + rk.vy * rk.vy) || 30;
          rk.vx = Math.cos(awayAng) * rSpd;
          rk.vy = Math.sin(awayAng) * rSpd;
        }
      } else if (rd < rk.r + Mechanics.GRAZE_R && sh.invuln <= 0 && rk.grazeCd <= 0) {
        rk.grazeCd = 0.65;
        Mechanics.registerGraze(state, rk.x, rk.y);
      }
    }
  }

  // 3. Periodic hostile hunter spawning (fair timer, max 2 active, outside safeSpawnRadius)
  if (state.phase === "playing") {
    if (state.hunterTimer === undefined || state.hunterTimer === null) {
      state.hunterTimer = 10.5;
    }
    state.hunterTimer -= dt;
    if (state.hunterTimer <= 0) {
      var isBossWave = ((state.wave || 1) % 3 === 0);
      var baseCd = Math.max(4.8, 13.5 - sec * 2.6 - Math.min(2.0, loop * 0.7));
      state.hunterTimer = baseCd + (isBossWave ? 3.2 : 0);
      if (state.hunters.length < MAX_ACTIVE_HUNTERS) {
        _spawnPeriodicHunter(state);
      }
    }
  }

  // 4. Update hostile craft (clock_ufo, hunter, minelayer)
  for (var hi = state.hunters.length - 1; hi >= 0; hi--) {
    var h = state.hunters[hi];
    if (h.hurtTimer > 0) h.hurtTimer = Math.max(0, h.hurtTimer - dt);
    if (h.grazeCd > 0) h.grazeCd = Math.max(0, h.grazeCd - dt);
    h.life -= dt;

    if (h.life <= 0) {
      Mechanics.spawnShockwave(state, h.x, h.y, 22, h.colorKey);
      state.hunters.splice(hi, 1);
      continue;
    }

    var hdx = aliveShip ? Mechanics.wrapDelta(h.x, sh.x, Mechanics.ARENA_W) : 0;
    var hdy = aliveShip ? Mechanics.wrapDelta(h.y, sh.y, Mechanics.ARENA_H) : 0;
    var hDist = Math.sqrt(hdx * hdx + hdy * hdy);
    var toShipAng = Math.atan2(hdy, hdx);

    if (h.kind === "clock_ufo") {
      h.vy = Math.sin((state.time || 0) * 2.8 + h.phase) * 28;
      h.x = Mechanics.wrapX(h.x + h.vx * dt);
      h.y = Mechanics.wrapY(h.y + h.vy * dt);

      if (h.chargeTimer > 0) {
        h.chargeTimer -= dt;
        if (h.chargeTimer <= 0 && aliveShip) {
          var uAng = Math.atan2(hdy, hdx);
          var uSpd = 108 + sec * 16 + Math.min(16, loop * 6);
          if (Mechanics.fireEnemyBullet(state, h.x, h.y, Math.cos(uAng) * uSpd, Math.sin(uAng) * uSpd, {
            color: "brightYellow",
            r: 2.8,
            life: 2.2
          })) {
            Mechanics.emitSfx(state, "clock");
          }
          h.fireCd = Math.max(1.05, 1.95 - sec * 0.25);
        }
      } else if (aliveShip) {
        h.fireCd -= dt;
        if (h.fireCd <= 0) {
          if (hDist >= Mechanics.BALANCE.pointBlankSealDist) {
            h.chargeDuration = 0.45;
            h.chargeTimer = 0.45;
            h.aimAngle = toShipAng;
            Mechanics.spawnTelegraph(state, "ring", h.x, h.y, h.x, h.y, 0.45, "brightYellow", 18);
          } else {
            h.fireCd = 0.35;
          }
        }
      }
    } else if (h.kind === "hunter") {
      if (h.chargeTimer > 0) {
        // Stop briefly to telegraph shot cleanly
        var brake = Math.pow(0.84, dt * 60);
        h.vx *= brake;
        h.vy *= brake;
        h.x = Mechanics.wrapX(h.x + h.vx * dt);
        h.y = Mechanics.wrapY(h.y + h.vy * dt);
        h.angle = h.aimAngle;
        h.chargeTimer -= dt;

        if (h.chargeTimer <= 0 && aliveShip) {
          var dSpd = 118 + sec * 17 + Math.min(18, loop * 6);
          if (Mechanics.fireEnemyBullet(state, h.x, h.y, Math.cos(h.aimAngle) * dSpd, Math.sin(h.aimAngle) * dSpd, {
            color: "brightRed",
            r: 2.7,
            life: 2.1
          })) {
            Mechanics.emitSfx(state, "clock");
          }
          h.fireCd = Math.max(1.25, 2.35 - sec * 0.30);
        }
      } else {
        if (aliveShip) {
          var desiredAng = hDist < 62 ? (toShipAng + h.flankDir * 1.35) : toShipAng;
          var diff = _angleDiff(h.angle, desiredAng);
          var maxTurn = 3.2 * dt;
          h.angle += Mechanics.clamp(diff, -maxTurn, maxTurn);
        }
        var targetVx = Math.cos(h.angle) * h.chaseSpd;
        var targetVy = Math.sin(h.angle) * h.chaseSpd;
        var blend = Math.min(1, dt * 3.8);
        h.vx += (targetVx - h.vx) * blend;
        h.vy += (targetVy - h.vy) * blend;
        h.x = Mechanics.wrapX(h.x + h.vx * dt);
        h.y = Mechanics.wrapY(h.y + h.vy * dt);

        if (aliveShip) {
          h.fireCd -= dt;
          if (h.fireCd <= 0) {
            if (hDist >= Mechanics.BALANCE.pointBlankSealDist && hDist < 220) {
              h.chargeDuration = 0.50;
              h.chargeTimer = 0.50;
              h.aimAngle = toShipAng;
              h.angle = toShipAng;
              Mechanics.spawnTelegraph(state, "ring", h.x, h.y, h.x, h.y, 0.50, "brightRed", 18);
            } else {
              h.fireCd = 0.35;
            }
          }
        }
      }
    } else if (h.kind === "minelayer") {
      h.angle += 1.15 * dt;
      h.steerTimer -= dt;
      if (h.steerTimer <= 0) {
        h.steerTimer = rng.range(2.2, 4.0);
        var curAng = Math.atan2(h.vy, h.vx) + rng.range(-0.85, 0.85);
        var mSpd = Math.sqrt(h.vx * h.vx + h.vy * h.vy) || 48;
        h.vx = Math.cos(curAng) * mSpd;
        h.vy = Math.sin(curAng) * mSpd;
      }
      h.x = Mechanics.wrapX(h.x + h.vx * dt);
      h.y = Mechanics.wrapY(h.y + h.vy * dt);

      if (aliveShip) {
        h.mineCd -= dt;
        if (h.mineCd <= 0) {
          h.mineCd = Math.max(2.7, 3.9 - sec * 0.25);
          if (state.mines.length < MAX_ACTIVE_MINES && hDist >= Math.max(72, Mechanics.BALANCE.pointBlankSealDist)) {
            if (_spawnProximityMine(state, h.x, h.y)) {
              Mechanics.spawnShockwave(state, h.x, h.y, 16, "brightMagenta");
              Mechanics.emitSfx(state, "coin");
            }
          }
        }
      }
    }

    // Hunter vs Ship collision & near-miss graze
    if (aliveShip) {
      var hdNow = Mechanics.wrapDist(h.x, h.y, sh.x, sh.y);
      if (hdNow < h.r + Mechanics.SHIP_HIT_R) {
        if (sh.invuln <= 0) {
          Mechanics.applyShipDamage(state, h.kind);
          var pushAng = Math.atan2(
            Mechanics.wrapDelta(sh.y, h.y, Mechanics.ARENA_H),
            Mechanics.wrapDelta(sh.x, h.x, Mechanics.ARENA_W)
          );
          h.vx = Math.cos(pushAng) * 70;
          h.vy = Math.sin(pushAng) * 70;
        }
      } else if (hdNow < h.r + Mechanics.GRAZE_R && sh.invuln <= 0 && h.grazeCd <= 0) {
        h.grazeCd = 0.65;
        Mechanics.registerGraze(state, h.x, h.y);
      }
    }
  }

  // 5. Update Vector Proximity Mines (cap 4, telegraphed pop on proximity)
  for (var mi = state.mines.length - 1; mi >= 0; mi--) {
    var m = state.mines[mi];
    m.x = Mechanics.wrapX(m.x + m.vx * dt);
    m.y = Mechanics.wrapY(m.y + m.vy * dt);
    m.angle += m.rotSpd * dt;
    if (m.hurtTimer > 0) m.hurtTimer = Math.max(0, m.hurtTimer - dt);
    if (m.grazeCd > 0) m.grazeCd = Math.max(0, m.grazeCd - dt);
    m.life -= dt;

    if (!m.armed && m.life <= 0) {
      state.mines.splice(mi, 1);
      continue;
    }

    var md = aliveShip ? Mechanics.wrapDist(m.x, m.y, sh.x, sh.y) : 9999;

    if (!m.armed) {
      if (aliveShip && md < m.r + Mechanics.SHIP_HIT_R && sh.invuln <= 0) {
        state.mines.splice(mi, 1);
        Mechanics.spawnShockwave(state, m.x, m.y, m.blastR, "brightRed");
        Mechanics.spawnBurst(state, m.x, m.y, "brightRed", 14);
        Mechanics.applyShipDamage(state, "mine");
        continue;
      }
      if (aliveShip && md < m.triggerR) {
        m.armed = true;
        m.detonateDuration = Math.max(0.55, Mechanics.BALANCE.telegraphSec);
        m.detonateTimer = m.detonateDuration;
        Mechanics.spawnTelegraph(state, "ring", m.x, m.y, m.x, m.y, m.detonateDuration, "brightRed", m.blastR);
        Mechanics.emitSfx(state, "clock");
      }
      if (aliveShip && md < m.r + Mechanics.GRAZE_R && sh.invuln <= 0 && m.grazeCd <= 0) {
        m.grazeCd = 0.70;
        Mechanics.registerGraze(state, m.x, m.y);
      }
    } else {
      m.detonateTimer -= dt;
      if (m.detonateTimer <= 0) {
        state.mines.splice(mi, 1);
        Mechanics.spawnShockwave(state, m.x, m.y, m.blastR, "brightRed");
        Mechanics.spawnBurst(state, m.x, m.y, "brightYellow", 14);
        Mechanics.triggerShake(state, 2.8, 0.15);
        Mechanics.emitSfx(state, "bosshit");
        if (aliveShip && sh.invuln <= 0) {
          if (md < m.blastR + Mechanics.SHIP_HIT_R) {
            Mechanics.applyShipDamage(state, "mine");
          } else if (md < m.blastR + Mechanics.GRAZE_R) {
            Mechanics.registerGraze(state, m.x, m.y);
          }
        }
        // Collateral damage to rocks caught inside the proximity blast
        var blastRocks = [];
        for (var bri = 0; bri < state.rocks.length; bri++) {
          if (Mechanics.wrapDist(m.x, m.y, state.rocks[bri].x, state.rocks[bri].y) <= m.blastR + state.rocks[bri].r) {
            blastRocks.push(state.rocks[bri]);
          }
        }
        for (var brj = 0; brj < blastRocks.length; brj++) {
          var bIdx = state.rocks.indexOf(blastRocks[brj]);
          if (bIdx >= 0) damageRock(state, bIdx, 1, { fromChain: true, chainDepth: 1 });
        }
      }
    }
  }

  // 6. Update Enemy Bullets (state.ufoBullets) + hits & grazes
  for (var ubi = state.ufoBullets.length - 1; ubi >= 0; ubi--) {
    if (ubi >= state.ufoBullets.length) {
      ubi = state.ufoBullets.length;
      continue;
    }
    var ub = state.ufoBullets[ubi];
    if (!ub) continue;
    ub.life -= dt;
    if (ub.life <= 0) {
      state.ufoBullets.splice(ubi, 1);
      continue;
    }
    ub.x = Mechanics.wrapX(ub.x + ub.vx * dt);
    ub.y = Mechanics.wrapY(ub.y + ub.vy * dt);

    if (aliveShip && state.phase !== "gameover") {
      var br = ub.r || 2.6;
      var bd = Mechanics.wrapDist(ub.x, ub.y, sh.x, sh.y);
      if (bd < br + Mechanics.SHIP_HIT_R) {
        if (sh.invuln <= 0) {
          state.ufoBullets.splice(ubi, 1);
          Mechanics.applyShipDamage(state, ub.fromBoss ? "boss_bullet" : "hunter_bullet");
          if (ubi > state.ufoBullets.length) ubi = state.ufoBullets.length;
          continue;
        }
      } else if (!ub.grazed && bd < br + Mechanics.GRAZE_R && sh.invuln <= 0) {
        ub.grazed = true;
        Mechanics.registerGraze(state, ub.x, ub.y);
      }
    }
  }
}

// -----------------------------------------------------------------------------
// Auto-AI Threat Query: getThreatTargets
// -----------------------------------------------------------------------------

function getThreatTargets(state) {
  var list = [];
  if (!state) return list;

  if (state.hunters) {
    for (var i = 0; i < state.hunters.length; i++) {
      var h = state.hunters[i];
      list.push({
        kind: "hunter",
        subKind: h.kind,
        x: h.x,
        y: h.y,
        vx: h.vx || 0,
        vy: h.vy || 0,
        r: h.r,
        hp: h.hp,
        priority: h.kind === "clock_ufo" ? 1.55 : 1.45,
        obj: h
      });
    }
  }

  if (state.mines) {
    for (var m = 0; m < state.mines.length; m++) {
      var mn = state.mines[m];
      list.push({
        kind: "mine",
        subKind: mn.armed ? "armed_mine" : "mine",
        x: mn.x,
        y: mn.y,
        vx: mn.vx || 0,
        vy: mn.vy || 0,
        r: mn.r,
        hp: mn.hp,
        priority: mn.armed ? 1.60 : 1.15,
        obj: mn
      });
    }
  }

  if (state.rocks) {
    for (var r = 0; r < state.rocks.length; r++) {
      var rk = state.rocks[r];
      var pri = 1.0;
      if (rk.kind === "volatile") pri = 1.25;
      else if (rk.kind === "crystal") pri = 1.15;
      else if (rk.kind === "armored") pri = 1.08;
      list.push({
        kind: "rock",
        subKind: rk.kind,
        x: rk.x,
        y: rk.y,
        vx: rk.vx || 0,
        vy: rk.vy || 0,
        r: rk.r,
        hp: rk.hp,
        tier: rk.tier,
        priority: pri,
        obj: rk
      });
    }
  }

  return list;
}

// -----------------------------------------------------------------------------
// Seamless Toroidal Vector Rendering: renderAsteroidsAndHunters
// -----------------------------------------------------------------------------

function _forWrapCopies(ox, oy, x, y, margin, drawFn) {
  var wx0 = 0;
  var wx1 = 0;
  var hasWx = false;
  if (x < margin) { wx1 = Mechanics.ARENA_W; hasWx = true; }
  else if (x > Mechanics.ARENA_W - margin) { wx1 = -Mechanics.ARENA_W; hasWx = true; }

  var wy0 = 0;
  var wy1 = 0;
  var hasWy = false;
  if (y < margin) { wy1 = Mechanics.ARENA_H; hasWy = true; }
  else if (y > Mechanics.ARENA_H - margin) { wy1 = -Mechanics.ARENA_H; hasWy = true; }

  drawFn(ox + x + wx0, oy + y + wy0);
  if (hasWx) drawFn(ox + x + wx1, oy + y + wy0);
  if (hasWy) drawFn(ox + x + wx0, oy + y + wy1);
  if (hasWx && hasWy) drawFn(ox + x + wx1, oy + y + wy1);
}

function _tracePoly(ctx, poly, scale) {
  var sc = scale || 1.0;
  ctx.beginPath();
  ctx.moveTo(poly[0][0] * sc, poly[0][1] * sc);
  for (var v = 1; v < poly.length; v++) {
    ctx.lineTo(poly[v][0] * sc, poly[v][1] * sc);
  }
  ctx.closePath();
}

function _drawRockAt(ctx, rx, ry, rk, t, pal) {
  var fillAlpha = pal.isLight ? 0.76 : 0.56;
  var strokeW = pal.isLight ? 1.9 : 1.6;
  var mainCol = rk.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, rk.colorKey);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(rk.angle);

  // Outer hull fill + glow stroke
  _tracePoly(ctx, rk.poly, 1.0);
  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = fillAlpha;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = rk.kind === "armored" ? strokeW + 0.35 : strokeW;
  ctx.stroke();

  if (rk.kind === "armored") {
    // Double-walled hexagonal inner armor ring + corner struts
    _tracePoly(ctx, rk.poly, 0.66);
    ctx.strokeStyle = rk.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, "cyan");
    ctx.lineWidth = 1.15;
    ctx.globalAlpha = 0.85;
    ctx.stroke();

    ctx.beginPath();
    for (var s = 0; s < rk.poly.length; s += 2) {
      ctx.moveTo(rk.poly[s][0] * 0.66, rk.poly[s][1] * 0.66);
      ctx.lineTo(rk.poly[s][0], rk.poly[s][1]);
    }
    ctx.globalAlpha = 0.55;
    ctx.stroke();

    // Visual fracture cracks at HP 1!
    if (rk.hp < rk.maxHp) {
      var cr = rk.r * 0.85;
      ctx.strokeStyle = Mechanics.palColor(pal, "brightYellow");
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.moveTo(-cr * 0.72, -cr * 0.38);
      ctx.lineTo(-cr * 0.14, -cr * 0.05);
      ctx.lineTo(cr * 0.22, -cr * 0.28);
      ctx.lineTo(cr * 0.70, cr * 0.22);
      ctx.moveTo(-cr * 0.14, -cr * 0.05);
      ctx.lineTo(-cr * 0.26, cr * 0.52);
      ctx.lineTo(cr * 0.12, cr * 0.78);
      ctx.stroke();
    }
  } else if (rk.kind === "crystal") {
    // Sleek faceted diamond spine & inner gleam
    ctx.strokeStyle = pal.brightFg;
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = pal.isLight ? 0.55 : 0.65;
    ctx.beginPath();
    ctx.moveTo(rk.poly[0][0] * 0.88, 0);
    ctx.lineTo(rk.poly[3][0] * 0.88, 0);
    ctx.moveTo(rk.poly[1][0] * 0.85, rk.poly[1][1] * 0.85);
    ctx.lineTo(rk.poly[4][0] * 0.85, rk.poly[4][1] * 0.85);
    ctx.stroke();
  } else if (rk.kind === "volatile") {
    // Pulsing unstable inner core
    var pulse = 0.5 + 0.5 * Math.sin(t * 11.5 + rk.phase);
    var coreR = rk.r * (0.28 + 0.16 * pulse);
    var coreCol = Mechanics.palColor(pal, rk.coreColorKey || "brightRed");
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.75 + 0.25 * pulse;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.45 + 0.45 * pulse;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // 4 radial instability ticks
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    for (var k = 0; k < 4; k++) {
      var ka = k * Math.PI * 0.5;
      ctx.moveTo(Math.cos(ka) * (coreR + 2), Math.sin(ka) * (coreR + 2));
      ctx.lineTo(Math.cos(ka) * (rk.r * 0.76), Math.sin(ka) * (rk.r * 0.76));
    }
    ctx.stroke();
  } else if (rk.tier >= 2) {
    // Subtle inner vector contour for classic standard rocks
    _tracePoly(ctx, rk.poly, 0.58);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 0.85;
    ctx.globalAlpha = 0.28;
    ctx.stroke();
  }

  ctx.restore();
  ctx.globalAlpha = 1;

  if (rk.tier === 3) {
    ctx.font = "bold 5.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = 0.75;
    ctx.fillText(rk.tag, Math.round(rx) + 1, Math.round(ry + 2) + 1);
    ctx.fillStyle = rk.kind === "volatile" ? Mechanics.palColor(pal, "brightYellow") : pal.fg;
    ctx.globalAlpha = 0.92;
    ctx.fillText(rk.tag, Math.round(rx), Math.round(ry + 2));
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;
  }
}

function _drawHunterAt(ctx, hx, hy, h, t, pal) {
  var mainCol = h.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, h.colorKey);
  var fillAlpha = pal.isLight ? 0.82 : 0.70;
  var strokeW = pal.isLight ? 1.9 : 1.6;

  // Charge telegraph ring & sightline
  if (h.chargeTimer > 0 && h.chargeDuration > 0) {
    var frac = Mechanics.clamp(1 - h.chargeTimer / h.chargeDuration, 0, 1);
    var ringR = h.r + 2 + (1 - frac) * 14;
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = 0.45 + 0.50 * Math.abs(Math.sin(t * 28));
    ctx.beginPath();
    ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    if (h.kind === "hunter") {
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(h.aimAngle) * (h.r + 2), hy + Math.sin(h.aimAngle) * (h.r + 2));
      ctx.lineTo(hx + Math.cos(h.aimAngle) * (h.r + 24), hy + Math.sin(h.aimAngle) * (h.r + 24));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(hx, hy);

  if (h.kind === "clock_ufo") {
    ctx.strokeStyle = mainCol;
    ctx.fillStyle = pal.bg;
    ctx.lineWidth = strokeW;
    // Saucer body
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-6, -5.5);
    ctx.lineTo(6, -5.5);
    ctx.lineTo(12, 0);
    ctx.lineTo(7, 5);
    ctx.lineTo(-7, 5);
    ctx.closePath();
    ctx.globalAlpha = fillAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    // Horizon seam + clock hands inside dome
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();

    ctx.strokeStyle = Mechanics.palColor(pal, "brightCyan");
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, -1, 3.2, 0, Math.PI * 2);
    ctx.moveTo(0, -1);
    ctx.lineTo(Math.cos(t * 5.0) * 2.5, -1 + Math.sin(t * 5.0) * 2.5);
    ctx.stroke();
  } else if (h.kind === "hunter") {
    // Sleek Vector Dart interceptor
    ctx.rotate(h.angle);
    ctx.strokeStyle = mainCol;
    ctx.fillStyle = pal.bg;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-3, -7.5);
    ctx.lineTo(-9, -5.5);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 5.5);
    ctx.lineTo(-3, 7.5);
    ctx.closePath();
    ctx.globalAlpha = fillAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    // Inner cockpit chevron
    ctx.strokeStyle = Mechanics.palColor(pal, "brightYellow");
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-2, -2.5);
    ctx.lineTo(-2, 2.5);
    ctx.closePath();
    ctx.stroke();
  } else if (h.kind === "minelayer") {
    // Heavy geometric Daemon Minelayer
    ctx.rotate(h.angle);
    ctx.strokeStyle = mainCol;
    ctx.fillStyle = pal.bg;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(5, -9);
    ctx.lineTo(-5, -9);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-5, 9);
    ctx.lineTo(5, 9);
    ctx.closePath();
    ctx.globalAlpha = fillAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    // Inner counter-rotating daemon core
    ctx.rotate(-h.angle * 2.2);
    ctx.strokeStyle = Mechanics.palColor(pal, "brightYellow");
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-4, -4, 8, 8);
  }

  ctx.restore();
  ctx.globalAlpha = 1;

  // Compact HP pips when damaged on multi-HP hunters
  if (h.maxHp > 1 && h.hp < h.maxHp) {
    var totalW = h.maxHp * 4 - 1;
    var startX = Math.round(hx - totalW * 0.5);
    var pipY = Math.round(hy + h.r + 3);
    for (var p = 0; p < h.maxHp; p++) {
      ctx.fillStyle = p < h.hp ? mainCol : pal.muted;
      ctx.globalAlpha = p < h.hp ? 0.95 : 0.45;
      ctx.fillRect(startX + p * 4, pipY, 3, 2);
    }
    ctx.globalAlpha = 1;
  }
}

function _drawMineAt(ctx, mx, my, m, t, pal) {
  var pulse = 0.5 + 0.5 * Math.sin(t * (m.armed ? 26 : 8) + m.phase);
  var col = m.armed
    ? Mechanics.palColor(pal, pulse > 0.5 ? "brightRed" : "brightYellow")
    : Mechanics.palColor(pal, "brightMagenta");

  if (m.armed && m.detonateDuration > 0) {
    var frac = Mechanics.clamp(1 - m.detonateTimer / m.detonateDuration, 0, 1);
    // Outer blast zone preview ring
    ctx.strokeStyle = Mechanics.palColor(pal, "brightRed");
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.30 + 0.35 * pulse;
    ctx.beginPath();
    ctx.arc(mx, my, m.blastR, 0, Math.PI * 2);
    ctx.stroke();

    // Shrinking countdown ring
    ctx.strokeStyle = Mechanics.palColor(pal, "brightYellow");
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(mx, my, 6 + (1 - frac) * (m.blastR - 6), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(m.angle);

  // 4 spikes
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-m.r - 2.5, 0); ctx.lineTo(m.r + 2.5, 0);
  ctx.moveTo(0, -m.r - 2.5); ctx.lineTo(0, m.r + 2.5);
  ctx.stroke();

  // Diamond body
  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = pal.isLight ? 0.85 : 0.72;
  ctx.beginPath();
  ctx.moveTo(0, -m.r * 0.78);
  ctx.lineTo(m.r * 0.78, 0);
  ctx.lineTo(0, m.r * 0.78);
  ctx.lineTo(-m.r * 0.78, 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();

  // Glowing center node
  ctx.fillStyle = m.armed ? Mechanics.palColor(pal, "brightRed") : Mechanics.palColor(pal, "brightYellow");
  ctx.globalAlpha = 0.55 + 0.45 * pulse;
  ctx.beginPath();
  ctx.arc(0, 0, 2.2 + pulse * 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.globalAlpha = 1;
}

function _drawPendingBlastAt(ctx, bx, by, bl, t, pal) {
  var frac = Mechanics.clamp(1 - bl.timer / bl.maxTimer, 0, 1);
  var pulse = 0.5 + 0.5 * Math.sin(t * 28);
  var yCol = Mechanics.palColor(pal, "brightYellow");
  var rCol = Mechanics.palColor(pal, "brightRed");

  // Outer chain-nova boundary ring
  ctx.strokeStyle = yCol;
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = 0.35 + 0.45 * pulse;
  ctx.beginPath();
  ctx.arc(bx, by, bl.r, 0, Math.PI * 2);
  ctx.stroke();

  // Expanding inner pressure ring
  ctx.strokeStyle = rCol;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.55 + 0.40 * frac;
  ctx.beginPath();
  ctx.arc(bx, by, 5 + frac * (bl.r - 5), 0, Math.PI * 2);
  ctx.stroke();

  // Radial flare spokes
  ctx.strokeStyle = yCol;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.70;
  ctx.beginPath();
  for (var i = 0; i < 6; i++) {
    var ang = (Math.PI * 2 * i) / 6 + t * 3.0;
    ctx.moveTo(bx + Math.cos(ang) * 4, by + Math.sin(ang) * 4);
    ctx.lineTo(bx + Math.cos(ang) * (10 + frac * 14), by + Math.sin(ang) * (10 + frac * 14));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function _drawPowerupAt(ctx, px, py, pu, t, pal) {
  if (pu.life < 2.4 && Math.sin(t * 24) < 0) return;
  var col = Mechanics.palColor(pal, pu.color || "brightCyan");
  var pulse = 6.8 + Math.sin(t * 8.5) * 1.2;

  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, pulse, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(t * 1.8);
  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = pal.isLight ? 0.85 : 0.72;
  ctx.beginPath();
  ctx.moveTo(0, -5.2);
  ctx.lineTo(5.2, 0);
  ctx.lineTo(0, 5.2);
  ctx.lineTo(-5.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.0;
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;

  if (pu.short) {
    ctx.font = "bold 5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = col;
    ctx.fillText(pu.short, Math.round(px), Math.round(py + 1.8));
    ctx.textAlign = "left";
  }
}

function _drawEnemyBulletAt(ctx, bx, by, ub, pal) {
  var col = Mechanics.palColor(pal, ub.color || "brightRed");
  var r = ub.r || 2.6;

  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(bx, by - r - 0.8);
  ctx.lineTo(bx + r + 0.8, by);
  ctx.lineTo(bx, by + r + 0.8);
  ctx.lineTo(bx - r - 0.8, by);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(Math.round(bx - 0.8), Math.round(by - 0.8), 1.6, 1.6);
}

function renderAsteroidsAndHunters(ctx, ox, oy, state, pal) {
  if (!ctx || !state || !pal) return;
  var t = state.time || 0;

  // 1. Pending Volatile Nova Blasts
  if (state.pendingBlasts) {
    for (var pb = 0; pb < state.pendingBlasts.length; pb++) {
      var bl = state.pendingBlasts[pb];
      _forWrapCopies(ox, oy, bl.x, bl.y, bl.r + 4, function (dx, dy) {
        _drawPendingBlastAt(ctx, dx, dy, bl, t, pal);
      });
    }
  }

  // 2. Vector Asteroids
  if (state.rocks) {
    for (var ri = 0; ri < state.rocks.length; ri++) {
      var rk = state.rocks[ri];
      _forWrapCopies(ox, oy, rk.x, rk.y, rk.r + 6, function (dx, dy) {
        _drawRockAt(ctx, dx, dy, rk, t, pal);
      });
    }
  }

  // 3. Vector Proximity Mines
  if (state.mines) {
    for (var mi = 0; mi < state.mines.length; mi++) {
      var mn = state.mines[mi];
      var mMargin = mn.armed ? (mn.blastR + 4) : (mn.r + 6);
      _forWrapCopies(ox, oy, mn.x, mn.y, mMargin, function (dx, dy) {
        _drawMineAt(ctx, dx, dy, mn, t, pal);
      });
    }
  }

  // 4. Powerup Orbs
  if (state.powerups) {
    for (var pi = 0; pi < state.powerups.length; pi++) {
      var pu = state.powerups[pi];
      _forWrapCopies(ox, oy, pu.x, pu.y, 12, function (dx, dy) {
        _drawPowerupAt(ctx, dx, dy, pu, t, pal);
      });
    }
  }

  // 5. Hostile Vector Craft
  if (state.hunters) {
    for (var hi = 0; hi < state.hunters.length; hi++) {
      var h = state.hunters[hi];
      _forWrapCopies(ox, oy, h.x, h.y, h.r + 22, function (dx, dy) {
        _drawHunterAt(ctx, dx, dy, h, t, pal);
      });
    }
  }

  // 6. Enemy Bullets (state.ufoBullets)
  if (state.ufoBullets) {
    for (var ubi = 0; ubi < state.ufoBullets.length; ubi++) {
      var ub = state.ufoBullets[ubi];
      _forWrapCopies(ox, oy, ub.x, ub.y, (ub.r || 2.6) + 4, function (dx, dy) {
        _drawEnemyBulletAt(ctx, dx, dy, ub, pal);
      });
    }
  }

  ctx.globalAlpha = 1;
}
