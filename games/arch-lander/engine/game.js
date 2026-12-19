.pragma library

// =============================================================================
// ARCH-LANDER — Retro Vector Lunar Lander across Neon Omarchy Canyons
// =============================================================================

var WORLD_HEIGHT = 292;
var ARENA_W = 460;
var ARENA_H = 256; // Playable space between top bar (22) and bottom bar (14)

var GRAVITY = 38.0;          // Authentic lunar gravity (u/s^2) — readable, rewarding descent
var THRUST_ACCEL = 122.0;    // Main retro thruster acceleration (u/s^2) — crisp 3.2x TWR saves
var ROT_SPEED = 2.95;        // Smooth controllable RCS rotation speed (rad/s)
var FUEL_BURN_MAIN = 9.5;    // Fuel/sec for main thruster
var FUEL_BURN_STAB = 4.2;    // Fuel/sec for auto-level stabilizer
var SAFE_ANGLE = 0.36;       // Max tilt radians (~20.6 deg) for safe touchdown
var SAFE_VY = 44.0;          // Max downward vertical speed for safe touchdown
var SAFE_VX = 32.0;          // Max horizontal speed for safe touchdown
var LANDER_FOOT_Y = 9.2;     // Bottom of extended landing struts from center

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

var CANYON_NAMES = [
  "MARE ARCHIUM", "HYPR CRATER", "WAYLAND RIDGE", "PACMAN BASIN",
  "KERNEL CHASM", "DOTFILE CANYON", "AUR PLATEAU", "SYSTEMD TRENCH"
];

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function makeRng(seed) {
  var s = (seed >>> 0) || 1337;
  return function() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startStage = Math.max(1, (opts.initialStage || 0) + 1);
  var seed = opts.initialSeed ? Number(opts.initialSeed) : 0;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    stage: startStage,
    seedCounter: seed > 0 ? seed : 104729,
    canyonName: CANYON_NAMES[(startStage - 1) % CANYON_NAMES.length],
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    stageBannerTimer: 1.5,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing", // "playing" | "landed" | "crashed" | "gameover"
    phaseTimer: 0,
    lastResultTitle: "",
    lastResultSub: "",
    score: 0,
    bestScore: 0,
    lives: 3,
    landings: 0,
    streak: 0,
    newRecordEvent: null,
    sfxQueue: [],
    ship: {
      x: ARENA_W * 0.22,
      y: 34,
      vx: 22,
      vy: 4,
      angle: 0,
      fuel: 100,
      maxFuel: 100,
      thrusting: false,
      stabilizing: false,
      rcsTurn: 0,
      legExt: 0.2,
      lowFuelWarned: false,
      thrustSfxCd: 0,
      stabSfxCd: 0,
      landedPadIdx: -1
    },
    aiTargetPad: 0,
    terrain: [],
    bgRidge: [],
    pads: [],
    stars: [],
    particles: [],
    shockwaves: [],
    popups: [],
    input: {
      left: false,
      right: false,
      thrustUp: false,
      thrustPrimary: false,
      stabilize: false
    }
  };

  for (var i = 0; i < 68; i++) {
    state.stars.push({
      x: (i * 83 + 17) % ARENA_W,
      y: (i * 47 + 9) % (ARENA_H - 36),
      size: (i % 7 === 0) ? 2 : 1,
      depth: (i % 3 === 0) ? 0.14 : ((i % 3 === 1) ? 0.08 : 0.04),
      phase: i * 0.85
    });
  }

  buildStage(state, startStage, seed > 0 ? seed : (startStage * 7919 + 421));
  return state;
}

function buildStage(state, stageNum, customSeed) {
  state.stage = stageNum;
  state.canyonName = CANYON_NAMES[(stageNum - 1) % CANYON_NAMES.length];
  state.stageBannerTimer = 1.5;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.particles = [];
  state.shockwaves = [];

  var seed = customSeed || (stageNum * 7919 + state.seedCounter);
  state.seedCounter = (state.seedCounter + 1013) >>> 0;
  var rand = makeRng(seed);

  // Three horizontal zones for the 3 landing pads (1x, 2x, 4x)
  var mults = [1, 2, 4];
  // Fisher-Yates shuffle so 4x pad moves around every stage
  for (var m = mults.length - 1; m > 0; m--) {
    var swapIdx = Math.floor(rand() * (m + 1));
    var tmp = mults[m];
    mults[m] = mults[swapIdx];
    mults[swapIdx] = tmp;
  }

  var zones = [
    { minX: 34, maxX: 146 },
    { minX: 174, maxX: 286 },
    { minX: 314, maxX: 426 }
  ];

  var pads = [];
  for (var z = 0; z < 3; z++) {
    var mult = mults[z];
    var w = mult === 1
      ? Math.max(48, Math.round(62 - (stageNum - 1) * 1.5))
      : (mult === 2
        ? Math.max(36, Math.round(46 - (stageNum - 1) * 1.2))
        : Math.max(26, Math.round(34 - (stageNum - 1) * 0.8)));

    var span = Math.max(4, (zones[z].maxX - zones[z].minX) - w);
    var x1 = Math.round(zones[z].minX + rand() * span);
    var x2 = x1 + w;

    // 4x pad sits slightly deeper or on a dramatic shelf, always plenty of clearance
    var padY = mult === 4
      ? Math.round(176 + rand() * 54)
      : Math.round(164 + rand() * 62);
    padY = clamp(padY, 158, ARENA_H - 22);

    var colorKey = mult === 1 ? "brightGreen" : (mult === 2 ? "brightCyan" : "brightYellow");
    pads.push({
      x1: x1,
      x2: x2,
      cx: (x1 + x2) * 0.5,
      w: w,
      y: padY,
      mult: mult,
      colorKey: colorKey,
      label: mult + "x"
    });
  }
  state.pads = pads;

  // Build jagged neon lunar canyon terrain smoothly incorporating each flat pad
  var pts = [];
  var leftWallY = Math.round(92 + rand() * 34);
  pts.push({ x: 0, y: leftWallY });

  function addJaggedSegment(ax, ay, bx, by, peakBias) {
    var dx = bx - ax;
    if (dx <= 10) return;
    var steps = Math.max(2, Math.min(7, Math.round(dx / 15)));
    for (var k = 1; k < steps; k++) {
      var t = k / steps;
      var px = Math.round(ax + dx * t);
      var base = ay + (by - ay) * t;
      // Raise dramatic jagged ridges between pads, never blocking upper flight lane
      var arch = Math.sin(t * Math.PI);
      var ridgeLift = arch * (peakBias + rand() * 28);
      var jag = (rand() - 0.5) * 26;
      var py = clamp(Math.round(base - ridgeLift + jag), 96, ARENA_H - 12);
      pts.push({ x: px, y: py });
    }
  }

  // Left canyon wall down into pad 0 shoulder
  var p0 = pads[0];
  var p0LeftX = Math.max(10, p0.x1 - 7);
  var p0LeftY = clamp(p0.y - Math.round(4 + rand() * 14), 106, ARENA_H - 16);
  addJaggedSegment(0, leftWallY, p0LeftX, p0LeftY, 12);
  pts.push({ x: p0LeftX, y: p0LeftY });
  pts.push({ x: p0.x1, y: p0.y });
  pts.push({ x: p0.x2, y: p0.y });

  // Between pad 0 -> pad 1 -> pad 2
  for (var pi = 0; pi < 2; pi++) {
    var cur = pads[pi];
    var nxt = pads[pi + 1];
    var shR = Math.min(cur.x2 + 7, nxt.x1 - 12);
    var shRY = clamp(cur.y - Math.round(4 + rand() * 16), 106, ARENA_H - 16);
    var shL = Math.max(shR + 6, nxt.x1 - 7);
    var shLY = clamp(nxt.y - Math.round(4 + rand() * 16), 106, ARENA_H - 16);

    pts.push({ x: shR, y: shRY });
    addJaggedSegment(shR, shRY, shL, shLY, 32 + Math.min(20, (stageNum - 1) * 3));
    pts.push({ x: shL, y: shLY });
    pts.push({ x: nxt.x1, y: nxt.y });
    pts.push({ x: nxt.x2, y: nxt.y });
  }

  // Pad 2 shoulder up to right canyon wall
  var p2 = pads[2];
  var p2RightX = Math.min(ARENA_W - 10, p2.x2 + 7);
  var p2RightY = clamp(p2.y - Math.round(4 + rand() * 14), 106, ARENA_H - 16);
  var rightWallY = Math.round(92 + rand() * 34);
  pts.push({ x: p2RightX, y: p2RightY });
  addJaggedSegment(p2RightX, p2RightY, ARENA_W, rightWallY, 12);
  pts.push({ x: ARENA_W, y: rightWallY });

  state.terrain = pts;

  // Distant parallax lunar ridge silhouette
  var bgPts = [];
  var bgSteps = 18;
  for (var b = 0; b <= bgSteps; b++) {
    var bx = Math.round((b / bgSteps) * ARENA_W);
    var by = Math.round(138 + Math.sin(b * 0.9 + stageNum) * 26 + (rand() - 0.5) * 28);
    bgPts.push({ x: bx, y: clamp(by, 82, 198) });
  }
  state.bgRidge = bgPts;

  spawnShip(state, rand);
}

function spawnShip(state, rand) {
  var r = rand || Math.random;
  // Spawn high in the canyon sky with gentle orbital entry drift
  var fromLeft = r() < 0.5;
  var sh = state.ship;
  sh.x = fromLeft ? (62 + r() * 75) : (ARENA_W - 62 - r() * 75);
  sh.y = 28 + r() * 12;
  sh.vx = fromLeft ? (10 + r() * 11) : -(10 + r() * 11);
  sh.vy = 1 + r() * 4;
  sh.angle = 0;
  sh.fuel = 100;
  sh.maxFuel = 100;
  sh.thrusting = false;
  sh.stabilizing = false;
  sh.rcsTurn = 0;
  sh.legExt = 0.2;
  sh.lowFuelWarned = false;
  sh.thrustSfxCd = 0;
  sh.stabSfxCd = 0;
  sh.landedPadIdx = -1;

  state.phase = "playing";
  state.phaseTimer = 0;
  state.aiTargetPad = pickBestAiPad(state);
}

function pickBestAiPad(state) {
  // Prioritize the highest multiplier (4x) pad if reachable with comfortable fuel
  var sh = state.ship;
  var bestIdx = 0;
  var bestScore = -1e9;
  for (var i = 0; i < state.pads.length; i++) {
    var p = state.pads[i];
    var dist = Math.abs(p.cx - sh.x);
    // Strongly favor 4x, then 2x, with mild preference against extreme cross-canyon trips on low fuel
    var val = p.mult * 140 - dist * 0.35;
    if (val > bestScore) {
      bestScore = val;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function getTerrainY(state, x) {
  var pts = state.terrain;
  if (!pts || pts.length === 0) return ARENA_H - 16;
  if (x <= pts[0].x) return pts[0].y;
  var last = pts.length - 1;
  if (x >= pts[last].x) return pts[last].y;
  for (var i = 0; i < last; i++) {
    var a = pts[i];
    var b = pts[i + 1];
    if (x >= a.x && x <= b.x) {
      var span = b.x - a.x;
      if (span <= 0.0001) return a.y;
      var t = (x - a.x) / span;
      return a.y + (b.y - a.y) * t;
    }
  }
  return pts[last].y;
}

function getHighestPeakBetween(state, x1, x2) {
  var lo = Math.min(x1, x2);
  var hi = Math.max(x1, x2);
  var minY = ARENA_H;
  var pts = state.terrain;
  for (var i = 0; i < pts.length; i++) {
    if (pts[i].x >= lo && pts[i].x <= hi) {
      if (pts[i].y < minY) minY = pts[i].y;
    }
  }
  minY = Math.min(minY, getTerrainY(state, lo), getTerrainY(state, hi));
  return minY;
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

function spawnBurst(state, x, y, colorKey, count, speedScale) {
  var sc = speedScale || 1.0;
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.65;
    var spd = (24 + Math.random() * 98) * sc;
    state.particles.push({
      x: x,
      y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 12,
      life: 0.30 + Math.random() * 0.42,
      maxLife: 0.72,
      size: (i % 3 === 0) ? 2.5 : 1.8,
      gravity: 34,
      colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({
    x: clamp(x, 48, ARENA_W - 48),
    y: clamp(y, 24, ARENA_H - 18),
    vy: -18,
    text: text,
    colorKey: colorKey || "brightFg",
    life: 1.35,
    maxLife: 1.35
  });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({
    x: x,
    y: y,
    r: 4,
    maxR: maxR || 46,
    life: 0.34,
    maxLife: 0.34,
    colorKey: colorKey || "brightCyan"
  });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false;
  state.input.right = false;
  state.input.thrustUp = false;
  state.input.thrustPrimary = false;
  state.input.stabilize = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.stageBannerTimer = 0;
  state.hitstopTimer = 0.05;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "brightCyan";
  // Give the dropping-in player a clean fuel top-up and gentle stabilization
  if (state.phase === "playing") {
    state.ship.fuel = Math.max(state.ship.fuel, 85);
    state.ship.vy = Math.min(state.ship.vy, 12);
    state.ship.angle *= 0.35;
  }
  spawnShockwave(state, state.ship.x, state.ship.y, 48, "brightCyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) {
    triggerDropIn(state);
    return;
  }
  state.manualMode = false;
  clearInputs(state);
  state.aiTargetPad = pickBestAiPad(state);
  spawnPopup(state, state.ship.x, state.ship.y - 14, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.lives = 3;
  state.landings = 0;
  state.streak = 0;
  state.phase = "playing";
  state.phaseTimer = 0;
  buildStage(state, 1, 1 * 7919 + 421);
}

function nextStage(state) {
  buildStage(state, state.stage + 1, 0);
}

function generateRandom(state, seed) {
  var s = seed ? Number(seed) : ((Math.floor(state.time * 1000) + state.seedCounter * 17) >>> 0);
  buildStage(state, state.stage + 1, s || 9973);
}

function jumpToStage(state, idx) {
  var target = Math.max(1, (idx || 0) + 1);
  buildStage(state, target, target * 7919 + 421);
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") state.input.left = !!active;
  else if (name === "right") state.input.right = !!active;
  else if (name === "up" || name === "rotCW") state.input.thrustUp = !!active;
  else if (name === "primary") state.input.thrustPrimary = !!active;
  else if (name === "secondary" || name === "hold") state.input.stabilize = !!active;
}

// =============================================================================
// SMART AUTO-AI (Smooth PD Controller for Screensaver Attract Mode)
// =============================================================================
function computeAi(state) {
  var sh = state.ship;
  var pad = state.pads[state.aiTargetPad] || state.pads[0];
  if (!pad) return { turn: 0, thrust: false, stabilize: false };

  var dx = pad.cx - sh.x;
  var absDx = Math.abs(dx);
  var alt = pad.y - (sh.y + LANDER_FOOT_Y);
  var groundBelow = getTerrainY(state, sh.x) - (sh.y + LANDER_FOOT_Y);
  var peakY = getHighestPeakBetween(state, sh.x, pad.cx);

  // Desired horizontal velocity: smooth proportional ramp toward pad center
  var maxHorizSpd = alt < 24 ? 14 : (absDx > 95 ? 52 : 34);
  var desiredVx = clamp(dx * 0.68, -maxHorizSpd, maxHorizSpd);
  if (absDx < 2.2) desiredVx = 0;

  // Desired vertical profile: clear intermediate ridges safely, then glide softly onto pad
  var desiredVy;
  if (absDx > Math.max(10, pad.w * 0.34)) {
    // Transit phase: stay cleanly above any intervening jagged peaks
    var safeCruiseY = Math.min(peakY - 28, pad.y - Math.min(82, absDx * 0.42 + 24));
    safeCruiseY = clamp(safeCruiseY, 26, pad.y - 26);
    var yErr = safeCruiseY - sh.y;
    desiredVy = clamp(yErr * 0.85, -28, 20);
  } else {
    // Final descent corridor directly over the pad!
    if (alt > 60) desiredVy = 25;
    else if (alt > 28) desiredVy = 17;
    else if (alt > 10) desiredVy = 11;
    else desiredVy = 7.5;
  }

  // Emergency terrain clearance guard when not yet aligned over target pad
  if (absDx > pad.w * 0.42 && groundBelow < 26) {
    desiredVy = Math.min(desiredVy, -18);
  }

  // PD acceleration commands
  var axCmd = (desiredVx - sh.vx) * 2.55;
  var ayCmd = (desiredVy - sh.vy) * 3.1 - GRAVITY;

  // Tightly level out during final touchdown flare
  var maxTilt = (alt < 18 && absDx < pad.w * 0.42) ? 0.14 : (alt < 36 ? 0.30 : 0.48);
  var desiredAngle = 0;
  if (alt < 12 && absDx < pad.w * 0.38 && Math.abs(sh.vx) < 10) {
    desiredAngle = clamp(axCmd * 0.0022, -0.09, 0.09);
  } else {
    desiredAngle = clamp(Math.atan2(axCmd, Math.max(36, -ayCmd)), -maxTilt, maxTilt);
  }

  var angErr = normalizeAngle(desiredAngle - sh.angle);
  var turn = 0;
  if (angErr > 0.032) turn = 1;
  else if (angErr < -0.032) turn = -1;

  // Feather main retro thruster smoothly to track vertical & horizontal velocity
  var cosA = Math.max(0.45, Math.cos(sh.angle));
  var thrustNeeded = (-ayCmd) / cosA;
  var alignedForPush = (Math.abs(angErr) < 0.36);

  var thrust = false;
  if (sh.fuel > 0) {
    if (sh.vy > desiredVy + 2.2) {
      thrust = true;
    } else if (thrustNeeded > THRUST_ACCEL * 0.42 && alignedForPush && sh.vy > desiredVy - 4.5) {
      thrust = true;
    } else if (absDx > 24 && Math.abs(desiredVx - sh.vx) > 8 && Math.abs(angErr) < 0.22 && sh.vy > -18) {
      thrust = true;
    }
    // Never climb wildly right before touchdown
    if (alt < 16 && absDx < pad.w * 0.38 && sh.vy < 4.5) {
      thrust = false;
    }
  }

  // Precision stabilizer during final flare if angle or descent speed drifts
  var stabilize = false;
  if (alt < 16 && absDx < pad.w * 0.42 && (Math.abs(sh.angle) > 0.12 || sh.vy > 21)) {
    stabilize = true;
  }

  return { turn: turn, thrust: thrust, stabilize: stabilize };
}

// =============================================================================
// GAME SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "landed") {
    state.phaseTimer += dt;
    state.ship.thrusting = false;
    state.ship.stabilizing = false;
    state.ship.rcsTurn = 0;
    state.ship.legExt = Math.min(1, state.ship.legExt + dt * 4);
    if (state.phaseTimer >= 1.65) {
      buildStage(state, state.stage + 1, 0);
    }
    return;
  }

  if (state.phase === "crashed") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 1.45) {
      spawnShip(state);
    }
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) {
      restartGame(state);
    }
    return;
  }

  var sh = state.ship;
  if (sh.thrustSfxCd > 0) sh.thrustSfxCd = Math.max(0, sh.thrustSfxCd - dt);
  if (sh.stabSfxCd > 0) sh.stabSfxCd = Math.max(0, sh.stabSfxCd - dt);

  var turn = 0;
  var thrust = false;
  var stabilize = false;

  if (state.manualMode) {
    if (state.input.left) turn -= 1;
    if (state.input.right) turn += 1;
    thrust = !!(state.input.thrustUp || state.input.thrustPrimary);
    stabilize = !!state.input.stabilize;
  } else {
    var ai = computeAi(state);
    turn = ai.turn;
    thrust = ai.thrust;
    stabilize = ai.stabilize;
  }

  // Rotation with crisp RCS feel
  sh.rcsTurn = turn;
  if (turn !== 0) {
    sh.angle = normalizeAngle(sh.angle + turn * ROT_SPEED * dt);
    // Tiny directional RCS puff particles
    if (Math.random() < 0.45) {
      var side = turn > 0 ? -1 : 1;
      var cosR = Math.cos(sh.angle), sinR = Math.sin(sh.angle);
      var lx = side * 4.5, ly = -5.5;
      var px = sh.x + lx * cosR - ly * sinR;
      var py = sh.y + lx * sinR + ly * cosR;
      state.particles.push({
        x: px,
        y: py,
        vx: sh.vx + side * cosR * 36 + (Math.random() - 0.5) * 10,
        vy: sh.vy + side * sinR * 36 + (Math.random() - 0.5) * 10,
        life: 0.14,
        maxLife: 0.14,
        size: 1.4,
        gravity: 0,
        colorKey: "brightCyan"
      });
    }
  }

  // Precision Auto-Level / Hover Stabilizer burst (Shift)
  sh.stabilizing = stabilize;
  if (stabilize) {
    // Always damp tilt swiftly toward upright (gyro stabilization)
    var levelStep = Math.min(Math.abs(sh.angle), 6.2 * dt);
    sh.angle -= (sh.angle > 0 ? levelStep : -levelStep);

    // If fuel remains, cushion vertical descent & gently trim horizontal drift
    if (sh.fuel > 0) {
      sh.fuel = Math.max(0, sh.fuel - FUEL_BURN_STAB * dt);
      if (sh.vy > 10) {
        sh.vy -= Math.min(sh.vy - 10, 96 * dt);
      }
      sh.vx *= Math.pow(0.935, dt * 60);
      if (sh.stabSfxCd <= 0) {
        emitSfx(state, "dash");
        sh.stabSfxCd = 0.36;
      }
      if (Math.random() < 0.65) {
        state.particles.push({
          x: sh.x + (Math.random() - 0.5) * 10,
          y: sh.y + 6,
          vx: sh.vx * 0.25 + (Math.random() - 0.5) * 28,
          vy: 42 + Math.random() * 25,
          life: 0.18,
          maxLife: 0.18,
          size: 1.6,
          gravity: 0,
          colorKey: "brightCyan"
        });
      }
    }
  }

  // Lunar gravity
  sh.vy += GRAVITY * dt;

  // Main Retro Thruster
  var activeThrust = thrust && sh.fuel > 0;
  sh.thrusting = activeThrust;
  if (activeThrust) {
    sh.fuel = Math.max(0, sh.fuel - FUEL_BURN_MAIN * dt);
    sh.vx += Math.sin(sh.angle) * THRUST_ACCEL * dt;
    sh.vy -= Math.cos(sh.angle) * THRUST_ACCEL * dt;

    if (sh.thrustSfxCd <= 0) {
      emitSfx(state, "swim");
      sh.thrustSfxCd = 0.24;
    }

    // Exhaust plume particles
    var cosT = Math.cos(sh.angle), sinT = Math.sin(sh.angle);
    var ex = sh.x - sinT * 7.2;
    var ey = sh.y + cosT * 7.2;
    for (var p = 0; p < 2; p++) {
      var spread = (Math.random() - 0.5) * 26;
      state.particles.push({
        x: ex + (Math.random() - 0.5) * 2.5,
        y: ey + (Math.random() - 0.5) * 2.5,
        vx: sh.vx * 0.2 - sinT * (78 + Math.random() * 44) + cosT * spread,
        vy: sh.vy * 0.2 + cosT * (78 + Math.random() * 44) + sinT * spread,
        life: 0.16 + Math.random() * 0.16,
        maxLife: 0.32,
        size: (p === 0) ? 2.1 : 1.5,
        gravity: 12,
        colorKey: (p === 0) ? "brightYellow" : "orange"
      });
    }

    // Lunar regolith dust kick-up when hovering close to ground
    var gDist = getTerrainY(state, sh.x) - (sh.y + LANDER_FOOT_Y);
    if (gDist < 34 && gDist > 0 && Math.random() < 0.6) {
      var gy = getTerrainY(state, sh.x);
      var dir = Math.random() < 0.5 ? -1 : 1;
      state.particles.push({
        x: sh.x + (Math.random() - 0.5) * 10,
        y: gy - 1,
        vx: dir * (28 + Math.random() * 42),
        vy: -(8 + Math.random() * 20),
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        size: 1.5,
        gravity: 38,
        colorKey: "fg"
      });
    }
  }

  // Low fuel warning cue (once per ship)
  if (!sh.lowFuelWarned && sh.fuel <= 20 && sh.fuel > 0) {
    sh.lowFuelWarned = true;
    emitSfx(state, "clock");
    spawnPopup(state, sh.x, sh.y - 14, "LOW FUEL!", "brightYellow");
  }

  // Subtle velocity caps, micro-RCS drift damping & canyon wall soft bounce
  sh.vx *= Math.pow(0.996, dt * 60);
  sh.vx = clamp(sh.vx, -135, 135);
  sh.vy = clamp(sh.vy, -110, 145);

  sh.x += sh.vx * dt;
  sh.y += sh.vy * dt;

  if (sh.x < 11) {
    sh.x = 11;
    sh.vx = Math.abs(sh.vx) * 0.42;
  } else if (sh.x > ARENA_W - 11) {
    sh.x = ARENA_W - 11;
    sh.vx = -Math.abs(sh.vx) * 0.42;
  }
  if (sh.y < 11) {
    sh.y = 11;
    sh.vy = Math.max(sh.vy, 6);
  }

  // Smooth retractable landing struts deploy automatically as altitude drops
  var localAlt = getTerrainY(state, sh.x) - (sh.y + LANDER_FOOT_Y);
  var targetLeg = (localAlt < 88 || sh.vy > 22) ? 1.0 : 0.14;
  sh.legExt += (targetLeg - sh.legExt) * Math.min(1, dt * 6.5);

  // Terrain & Landing Pad collision check
  checkLanderCollision(state);
}

function checkLanderCollision(state) {
  var sh = state.ship;
  var cosA = Math.cos(sh.angle);
  var sinA = Math.sin(sh.angle);
  var footLy = 4.5 + 4.7 * sh.legExt;

  var contacts = [
    { lx: -7.2, ly: footLy, isFoot: true },
    { lx:  7.2, ly: footLy, isFoot: true },
    { lx:  0.0, ly: footLy, isFoot: true },
    { lx:  0.0, ly: -9.2,   isFoot: false },
    { lx: -7.0, ly:  4.0,   isFoot: false },
    { lx:  7.0, ly:  4.0,   isFoot: false }
  ];

  var hitTerrain = false;
  for (var i = 0; i < contacts.length; i++) {
    var c = contacts[i];
    var wx = sh.x + c.lx * cosA - c.ly * sinA;
    var wy = sh.y + c.lx * sinA + c.ly * cosA;
    if (wy >= getTerrainY(state, wx)) {
      hitTerrain = true;
      break;
    }
  }
  if (!hitTerrain) return;

  // Check if lander touched down on one of the 3 flat pads
  var padIdx = -1;
  var leftFootX = sh.x - 7.2 * cosA - footLy * sinA;
  var rightFootX = sh.x + 7.2 * cosA - footLy * sinA;
  var minFootX = Math.min(leftFootX, rightFootX);
  var maxFootX = Math.max(leftFootX, rightFootX);

  for (var p = 0; p < state.pads.length; p++) {
    var pad = state.pads[p];
    if (sh.x >= pad.x1 + 1 && sh.x <= pad.x2 - 1 && minFootX >= pad.x1 - 4.5 && maxFootX <= pad.x2 + 4.5) {
      padIdx = p;
      break;
    }
  }

  if (padIdx >= 0) {
    var landedPad = state.pads[padIdx];
    var angleOk = Math.abs(sh.angle) < SAFE_ANGLE;
    var vyOk = sh.vy < SAFE_VY;
    var vxOk = Math.abs(sh.vx) < SAFE_VX;

    if (angleOk && vyOk && vxOk) {
      completeTouchdown(state, padIdx, landedPad);
      return;
    }
    var reason = !angleOk ? "TILTED IMPACT!" : (!vyOk ? "DESCENT TOO FAST!" : "DRIFT TOO FAST!");
    crashShip(state, reason);
    return;
  }

  crashShip(state, "TERRAIN IMPACT!");
}

function completeTouchdown(state, padIdx, pad) {
  var sh = state.ship;
  sh.y = pad.y - LANDER_FOOT_Y;
  sh.vx = 0;
  sh.vy = 0;
  sh.angle = 0;
  sh.legExt = 1.0;
  sh.thrusting = false;
  sh.stabilizing = false;
  sh.rcsTurn = 0;
  sh.landedPadIdx = padIdx;

  var fuelBonus = Math.round(sh.fuel * 3);
  var basePts = 500 * pad.mult;
  var totalPts = basePts + fuelBonus;

  state.score += totalPts;
  state.landings++;
  state.streak++;
  state.phase = "landed";
  state.phaseTimer = 0;
  state.lastResultTitle = "TOUCHDOWN! +" + totalPts;
  state.lastResultSub = pad.mult + "X PAD (" + basePts + ")  •  FUEL BONUS +" + fuelBonus;

  state.hitstopTimer = 0.04;
  state.impactFlashTimer = 0.07;
  state.impactFlashColor = pad.colorKey;

  spawnShockwave(state, sh.x, pad.y, 58, pad.colorKey);
  spawnBurst(state, sh.x, pad.y - 2, pad.colorKey, 20, 0.95);
  spawnBurst(state, sh.x, pad.y - 2, "brightFg", 10, 0.65);
  spawnPopup(state, sh.x, sh.y - 16, "TOUCHDOWN! +" + totalPts, pad.colorKey);

  emitSfx(state, pad.mult >= 4 ? "levelup" : "victory");

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function crashShip(state, reason) {
  var sh = state.ship;
  state.lives--;
  state.streak = 0;
  state.hitstopTimer = 0.06;
  state.impactFlashTimer = 0.09;
  state.impactFlashColor = "brightRed";
  state.shakeMag = 5.2;
  state.shakeTime = 0.32;
  sh.thrusting = false;
  sh.stabilizing = false;
  sh.rcsTurn = 0;

  spawnShockwave(state, sh.x, sh.y, 52, "brightRed");
  spawnBurst(state, sh.x, sh.y, "brightRed", 22, 1.15);
  spawnBurst(state, sh.x, sh.y, "brightYellow", 16, 0.9);
  spawnBurst(state, sh.x, sh.y, "orange", 12, 0.7);
  spawnPopup(state, sh.x, sh.y - 12, "HARD IMPACT!", "brightRed");

  state.lastResultTitle = "HARD IMPACT!";
  state.lastResultSub = reason || "HULL BREACH";

  if (state.lives > 0) {
    state.phase = "crashed";
    state.phaseTimer = 0;
    emitSfx(state, "hurt");
  } else {
    state.phase = "gameover";
    state.phaseTimer = 0;
    emitSfx(state, "gameover");
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.gravity) p.vy += p.gravity * dt;
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s];
    sw.life -= dt;
    if (sw.life <= 0) {
      state.shockwaves.splice(s, 1);
      continue;
    }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) {
      state.popups.splice(j, 1);
      continue;
    }
    pop.y += pop.vy * dt;
  }
}

// =============================================================================
// RENDERING
// =============================================================================
function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "brightRed": return pal.brightRed;
    case "red": return pal.red;
    case "brightYellow": return pal.brightYellow;
    case "yellow": return pal.yellow;
    case "orange": return pal.orange || pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "green": return pal.green;
    case "brightCyan": return pal.brightCyan;
    case "cyan": return pal.cyan;
    case "brightMagenta": return pal.brightMagenta;
    case "magenta": return pal.magenta;
    case "fg": return pal.fg;
    case "muted": return pal.muted;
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

  // Arena clip region
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, ARENA_W, ARENA_H);
  ctx.clip();

  // Deep lunar sky backdrop
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(ox, oy, ARENA_W, ARENA_H);

  // Subtle impact flash wash
  if (state.impactFlashTimer > 0) {
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.globalAlpha = Math.min(0.22, state.impactFlashTimer * 2.5);
    ctx.fillRect(ox, oy, ARENA_W, ARENA_H);
    ctx.globalAlpha = 1;
  }

  // Starry parallax sky
  var sh = state.ship;
  var pxShift = (sh.x - ARENA_W * 0.5);
  var pyShift = (sh.y - ARENA_H * 0.4);
  for (var s = 0; s < state.stars.length; s++) {
    var st = state.stars[s];
    var sx = ((st.x - pxShift * st.depth) % ARENA_W + ARENA_W) % ARENA_W;
    var sy = ((st.y - pyShift * st.depth * 0.5) % (ARENA_H - 24) + (ARENA_H - 24)) % (ARENA_H - 24);
    var twinkle = 0.5 + 0.5 * Math.sin(state.time * 2.4 + st.phase);
    ctx.globalAlpha = pal.isLight ? (0.28 + 0.25 * twinkle) : (0.25 + 0.60 * twinkle);
    ctx.fillStyle = (s % 6 === 0) ? pal.accent : ((s % 9 === 0) ? pal.brightCyan : pal.fg);
    ctx.fillRect(Math.round(ox + sx), Math.round(oy + sy), st.size, st.size);
  }
  ctx.globalAlpha = 1;

  // Subtle Omarchy O-Maze Emblem Watermark in upper lunar sky
  var wmX = ox + ARENA_W * 0.5 - pxShift * 0.03;
  var wmY = oy + 76 - pyShift * 0.02;
  var cell = 5;
  var wmW = 11 * cell;
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = pal.isLight ? 0.12 : 0.09;
  for (var wr = 0; wr < OMARCHY_EMBLEM.length; wr++) {
    for (var wc = 0; wc < OMARCHY_EMBLEM[wr].length; wc++) {
      if (OMARCHY_EMBLEM[wr].charAt(wc) === "A") {
        ctx.fillRect(Math.round(wmX - wmW * 0.5 + wc * cell), Math.round(wmY - wmW * 0.5 + wr * cell), cell - 1, cell - 1);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Distant parallax lunar mountain ridge
  if (state.bgRidge && state.bgRidge.length > 1) {
    var ridgeShift = -pxShift * 0.06;
    ctx.beginPath();
    ctx.moveTo(ox - 20, oy + ARENA_H);
    for (var b = 0; b < state.bgRidge.length; b++) {
      ctx.lineTo(ox + state.bgRidge[b].x + ridgeShift, oy + state.bgRidge[b].y);
    }
    ctx.lineTo(ox + ARENA_W + 20, oy + ARENA_H);
    ctx.closePath();
    ctx.fillStyle = pal.isLight ? pal.lightBg : pal.darkBg;
    ctx.globalAlpha = pal.isLight ? 0.55 : 0.72;
    ctx.fill();
    ctx.strokeStyle = pal.muted;
    ctx.globalAlpha = pal.isLight ? 0.35 : 0.32;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Main jagged neon lunar canyon terrain
  if (state.terrain && state.terrain.length > 1) {
    ctx.beginPath();
    ctx.moveTo(ox + state.terrain[0].x, oy + ARENA_H + 2);
    for (var ti = 0; ti < state.terrain.length; ti++) {
      ctx.lineTo(ox + state.terrain[ti].x, oy + state.terrain[ti].y);
    }
    ctx.lineTo(ox + ARENA_W, oy + ARENA_H + 2);
    ctx.closePath();

    // Solid canyon body fill
    ctx.fillStyle = pal.isLight ? pal.selection : pal.bg;
    ctx.fill();

    // Subtle internal topographic contour lines for crisp retro depth
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = pal.muted;
    ctx.globalAlpha = pal.isLight ? 0.25 : 0.22;
    ctx.lineWidth = 1;
    for (var gy = 118; gy < ARENA_H; gy += 14) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + gy);
      ctx.lineTo(ox + ARENA_W, oy + gy);
      ctx.stroke();
    }
    ctx.restore();

    // Soft neon outer glow along jagged canyon ridge
    ctx.beginPath();
    ctx.moveTo(ox + state.terrain[0].x, oy + state.terrain[0].y);
    for (var tj = 1; tj < state.terrain.length; tj++) {
      ctx.lineTo(ox + state.terrain[tj].x, oy + state.terrain[tj].y);
    }
    ctx.strokeStyle = pal.isLight ? pal.magenta : pal.brightMagenta;
    ctx.globalAlpha = pal.isLight ? 0.25 : 0.30;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Crisp primary vector canyon silhouette line
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 3 Glowing Landing Pads (1x green, 2x cyan, 4x yellow)
  for (var pi = 0; pi < state.pads.length; pi++) {
    var pad = state.pads[pi];
    var pCol = palColor(pal, pad.colorKey);
    var pulse = 0.55 + 0.45 * Math.sin(state.time * (4.2 + pad.mult * 1.1) + pi);
    var isTarget = (!state.manualMode && state.aiTargetPad === pi && state.phase === "playing");
    var isLandedHere = (state.phase === "landed" && sh.landedPadIdx === pi);

    // Subtle vertical landing guide cone
    ctx.fillStyle = pCol;
    ctx.globalAlpha = isLandedHere ? 0.20 : ((isTarget ? 0.10 : 0.05) + 0.04 * pulse);
    ctx.fillRect(Math.round(ox + pad.x1 + 2), Math.round(oy + pad.y - 26), Math.round(pad.w - 4), 26);

    // Pad base deck
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(ox + pad.x1), Math.round(oy + pad.y), Math.round(pad.w), 5);

    // Glowing pad deck top strip
    ctx.fillStyle = pCol;
    ctx.fillRect(Math.round(ox + pad.x1), Math.round(oy + pad.y - 1), Math.round(pad.w), 2.5);

    // Hazard tick marks underneath pad
    ctx.globalAlpha = 0.65;
    for (var tx = pad.x1 + 4; tx < pad.x2 - 4; tx += 6) {
      ctx.fillRect(Math.round(ox + tx), Math.round(oy + pad.y + 3), 3, 1.5);
    }

    // Glowing corner beacon lights
    ctx.globalAlpha = 0.45 + 0.55 * pulse;
    ctx.fillStyle = pCol;
    ctx.fillRect(Math.round(ox + pad.x1 - 1), Math.round(oy + pad.y - 4), 2.5, 4);
    ctx.fillRect(Math.round(ox + pad.x2 - 1.5), Math.round(oy + pad.y - 4), 2.5, 4);

    // Beacon halo dots
    ctx.globalAlpha = 0.30 * pulse;
    ctx.beginPath();
    ctx.arc(ox + pad.x1, oy + pad.y - 3, 4.5, 0, Math.PI * 2);
    ctx.arc(ox + pad.x2, oy + pad.y - 3, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Multiplier label cleanly below pad
    ctx.globalAlpha = 1;
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pCol;
    ctx.fillText(pad.label, Math.round(ox + pad.cx), Math.round(oy + pad.y + 13));
  }
  ctx.textAlign = "left";

  // Subtle vertical alignment crosshair line beneath lander when descending over a pad
  if (state.phase === "playing") {
    var gY = getTerrainY(state, sh.x);
    var distG = gY - (sh.y + LANDER_FOOT_Y);
    if (distG > 4 && distG < 90) {
      var safeAll = Math.abs(sh.angle) < SAFE_ANGLE && sh.vy < SAFE_VY && Math.abs(sh.vx) < SAFE_VX;
      ctx.strokeStyle = safeAll ? pal.brightGreen : pal.brightYellow;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var dy = Math.round(sh.y + LANDER_FOOT_Y + 3); dy < gY - 2; dy += 6) {
        ctx.moveTo(Math.round(ox + sh.x), oy + dy);
        ctx.lineTo(Math.round(ox + sh.x), oy + Math.min(gY - 2, dy + 3));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Shockwaves & Particles
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.85;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pti = 0; pti < state.particles.length; pti++) {
    var pt = state.particles[pti];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    var ps = pt.size || 2;
    ctx.fillRect(Math.round(ox + pt.x - ps * 0.5), Math.round(oy + pt.y - ps * 0.5), ps, ps);
  }
  ctx.globalAlpha = 1;

  // Render the sleek retro vector Arch-Lander module
  if (state.phase === "playing" || state.phase === "landed") {
    drawArchLander(ctx, ox + sh.x, oy + sh.y, sh, state.time, pal);
  }

  // Floating Popups
  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.45);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(oy + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // In-Arena Flight Telemetry HUD (Fuel Bar + VY/VX Speed Readouts + Altitude)
  drawFlightTelemetry(ctx, ox, oy, state, pal);

  ctx.restore(); // end arena clip

  // Arena vector border
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = 0.40;
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, ARENA_W - 1, ARENA_H - 1);
  ctx.globalAlpha = 1;

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.fillStyle = pal.brightCyan;
  ctx.fillRect(0, 21, viewW, 1);

  // Omarchy pixel emblem in top-left
  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("ARCH-LANDER", 24, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("SECTOR " + state.stage + "  •  SHIPS " + state.lives + "  •  LANDED " + state.landings, viewW * 0.5, 14);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners (non-overlapping stacking rules)
  if (state.dropInBannerTimer > 0) {
    drawBanner(
      ctx, viewW, 56, 242, 38,
      "PLAYER 1 JOINED!",
      "A/D ROTATE • W/SPACE THRUST • SHIFT STABILIZE",
      pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6),
      "Built by @cgranier with Neon"
    );
  } else if (state.phase === "gameover") {
    drawBanner(
      ctx, viewW, 106, 214, 40,
      "MISSION TERMINATED",
      "SCORE " + state.score + "  •  RELAUNCHING...",
      pal.brightRed, pal, 1
    );
  } else if (state.phase === "landed") {
    drawBanner(
      ctx, viewW, 56, 216, 36,
      state.lastResultTitle || "TOUCHDOWN!",
      state.lastResultSub || "NEXT CANYON SECTOR...",
      pal.brightGreen, pal, Math.min(1, state.phaseTimer * 4.5)
    );
  } else if (state.phase === "crashed") {
    drawBanner(
      ctx, viewW, 56, 200, 36,
      state.lastResultTitle || "HARD IMPACT!",
      state.lastResultSub + "  •  SHIPS LEFT: " + state.lives,
      pal.brightRed, pal, Math.min(1, state.phaseTimer * 4.5)
    );
  } else if (state.stageBannerTimer > 0) {
    drawBanner(
      ctx, viewW, 56, 194, 34,
      "CANYON SECTOR " + state.stage,
      state.canyonName + "  •  1X / 2X / 4X PADS",
      pal.brightCyan, pal, Math.min(1, state.stageBannerTimer * 1.6)
    );
  }

  if (state.themeToastTimer > 0) {
    var hasTopBanner = (state.stageBannerTimer > 0 || state.phase === "landed" || state.phase === "crashed");
    var toastY = state.dropInBannerTimer > 0 ? 108 : (hasTopBanner ? 96 : 56);
    drawBanner(
      ctx, viewW, toastY, 168, 22,
      "THEME: " + state.themeName,
      "",
      pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6)
    );
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] ROTATE  [W/SPACE] THRUST  [SHIFT] STABILIZE  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

function drawArchLander(ctx, x, y, sh, time, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sh.angle);

  // Hover Stabilizer aura ring when active
  if (sh.stabilizing) {
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = 0.45 + 0.30 * Math.sin(time * 28);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Main Thruster Flame (multi-layered orange/yellow/white)
  if (sh.thrusting) {
    var flicker = 8 + Math.random() * 8;
    // Outer orange/yellow cone
    ctx.fillStyle = pal.orange || pal.brightYellow;
    ctx.beginPath();
    ctx.moveTo(-3.2, 5.2);
    ctx.lineTo(0, 6.2 + flicker);
    ctx.lineTo(3.2, 5.2);
    ctx.closePath();
    ctx.fill();

    // Inner bright core
    ctx.fillStyle = pal.brightYellow;
    ctx.beginPath();
    ctx.moveTo(-1.8, 5.2);
    ctx.lineTo(0, 5.2 + flicker * 0.65);
    ctx.lineTo(1.8, 5.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(-1, 5, 2, 2.5);
  }

  // Directional RCS jet flares on nose/shoulders
  if (sh.rcsTurn !== 0) {
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1.3;
    var side = sh.rcsTurn > 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(side * 3.8, -4.5);
    ctx.lineTo(side * (8.5 + Math.random() * 3.5), -5.0);
    ctx.stroke();
  }

  // Retractable Landing Legs + Footpads
  var ext = sh.legExt;
  if (ext > 0.05) {
    var footY = 4.5 + 4.7 * ext;
    var footX = 6.2 + 1.8 * ext;
    ctx.strokeStyle = pal.brightFg;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    // Left primary strut + cross brace
    ctx.moveTo(-4.8, 2.6);
    ctx.lineTo(-footX, footY);
    ctx.moveTo(-2.8, 4.2);
    ctx.lineTo(-footX * 0.82, footY * 0.78);
    // Right primary strut + cross brace
    ctx.moveTo(4.8, 2.6);
    ctx.lineTo(footX, footY);
    ctx.moveTo(2.8, 4.2);
    ctx.lineTo(footX * 0.82, footY * 0.78);
    ctx.stroke();

    // Horizontal shock-absorber footpads
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-footX - 2.1, footY);
    ctx.lineTo(-footX + 1.9, footY);
    ctx.moveTo(footX - 1.9, footY);
    ctx.lineTo(footX + 2.1, footY);
    ctx.stroke();
  }

  // Engine Bell Nozzle
  ctx.fillStyle = pal.muted;
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-2.2, 2.8);
  ctx.lineTo(-3.2, 5.4);
  ctx.lineTo(3.2, 5.4);
  ctx.lineTo(2.2, 2.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Triangular Arch-Inspired Hull (iconic sleek A-frame delta silhouette!)
  ctx.fillStyle = pal.isLight ? pal.darkerBg : pal.bg;
  ctx.strokeStyle = sh.stabilizing ? pal.brightGreen : pal.brightCyan;
  ctx.lineWidth = 1.7;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, -9.5);
  ctx.lineTo(7.4, 4.5);
  ctx.lineTo(3.4, 4.5);
  ctx.lineTo(0, -1.2);
  ctx.lineTo(-3.4, 4.5);
  ctx.lineTo(-7.4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing Cockpit Canopy Core
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(0, -6.2);
  ctx.lineTo(2.0, -2.5);
  ctx.lineTo(-2.0, -2.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawFlightTelemetry(ctx, ox, oy, state, pal) {
  var sh = state.ship;
  var fuelPct = Math.round((sh.fuel / sh.maxFuel) * 100);
  var vyVal = Math.round(sh.vy);
  var vxVal = Math.round(sh.vx);
  var altVal = Math.max(0, Math.round(getTerrainY(state, sh.x) - (sh.y + LANDER_FOOT_Y)));
  var degVal = Math.round(sh.angle * (180 / Math.PI));

  var vySafe = sh.vy < SAFE_VY;
  var vxSafe = Math.abs(sh.vx) < SAFE_VX;
  var angSafe = Math.abs(sh.angle) < SAFE_ANGLE;

  // Left HUD panel: Fuel Gauge
  var fx = ox + 7;
  var fy = oy + 6;
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.78;
  ctx.fillRect(fx, fy, 88, 22);
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(fx + 0.5, fy + 0.5, 87, 21);
  ctx.globalAlpha = 1;

  var fuelCol = fuelPct > 40 ? pal.brightCyan : (fuelPct > 20 ? pal.brightYellow : pal.brightRed);
  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = pal.fg;
  ctx.fillText("FUEL", fx + 4, fy + 8.5);
  ctx.textAlign = "right";
  ctx.fillStyle = fuelCol;
  ctx.fillText(fuelPct + "%", fx + 84, fy + 8.5);
  ctx.textAlign = "left";

  // Fuel bar track + fill
  ctx.fillStyle = pal.bg;
  ctx.fillRect(fx + 4, fy + 12, 80, 5);
  var barW = Math.round(80 * (sh.fuel / sh.maxFuel));
  if (barW > 0) {
    if (fuelPct <= 20) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(state.time * 14);
    ctx.fillStyle = fuelCol;
    ctx.fillRect(fx + 4, fy + 12, barW, 5);
    ctx.globalAlpha = 1;
  }

  // Right HUD panel: VY / VX / ALT / TILT telemetry
  var tx = ox + ARENA_W - 107;
  var ty = oy + 6;
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.78;
  ctx.fillRect(tx, ty, 100, 28);
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(tx + 0.5, ty + 0.5, 99, 27);
  ctx.globalAlpha = 1;

  ctx.font = "bold 6.5px monospace";
  // VY readout (green safe, red too fast)
  ctx.fillStyle = pal.fg;
  ctx.fillText("VY", tx + 4, ty + 10);
  ctx.fillStyle = vySafe ? pal.brightGreen : pal.brightRed;
  ctx.fillText((vyVal >= 0 ? "+" : "") + vyVal, tx + 18, ty + 10);

  // VX readout (green safe, red too fast)
  ctx.fillStyle = pal.fg;
  ctx.fillText("VX", tx + 52, ty + 10);
  ctx.fillStyle = vxSafe ? pal.brightGreen : pal.brightRed;
  ctx.fillText((vxVal >= 0 ? "+" : "") + vxVal, tx + 66, ty + 10);

  // ALT readout
  ctx.fillStyle = pal.fg;
  ctx.fillText("ALT", tx + 4, ty + 22);
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText(String(altVal), tx + 22, ty + 22);

  // Angle / Tilt readout
  ctx.fillStyle = pal.fg;
  ctx.fillText("ANG", tx + 52, ty + 22);
  ctx.fillStyle = angSafe ? pal.brightGreen : pal.brightRed;
  ctx.fillText((degVal >= 0 ? "+" : "") + degVal + "°", tx + 70, ty + 22);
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
