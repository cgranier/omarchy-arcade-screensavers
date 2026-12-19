.pragma library

// =============================================================================
// WAYLAND RACER — Classic 2.5D OutRun / Pole Position Pseudo-3D Pixel Road Racer
// =============================================================================

var WORLD_HEIGHT = 292;
var SEGMENT_LENGTH = 200;
var ROAD_WIDTH = 920;
var CAMERA_HEIGHT = 1000;
var CAMERA_DEPTH = 0.84;
var DRAW_DISTANCE = 130;
var RUMBLE_LENGTH = 3;
var STAGE_SEGMENTS = 600;
var PLAYER_Z_OFFSET = 720;

var KMH_SCALE = 36;
var CRUISE_SPEED = 220 * KMH_SCALE;
var TOP_SPEED = 290 * KMH_SCALE;
var TURBO_SPEED = 360 * KMH_SCALE;
var MIN_BRAKE_SPEED = 75 * KMH_SCALE;
var OFFROAD_MAX = 175 * KMH_SCALE;

var LANES = [-0.62, 0.0, 0.62];
var MILESTONES = ["OMARCHY", "HYPR", "60FPS", "WAYLAND"];

var STAGES = [
  {
    name: "NEON COAST",
    accentKey: "brightMagenta",
    sunKey: "brightYellow",
    curbKey: "brightRed",
    skyTintKey: "magenta",
    groundTintKey: "cyan",
    propStyle: "palm",
    showStars: true
  },
  {
    name: "KERNEL PASS",
    accentKey: "orange",
    sunKey: "brightRed",
    curbKey: "brightYellow",
    skyTintKey: "orange",
    groundTintKey: "yellow",
    propStyle: "pine",
    showStars: false
  },
  {
    name: "TOKYO BAY",
    accentKey: "brightCyan",
    sunKey: "brightMagenta",
    curbKey: "brightCyan",
    skyTintKey: "blue",
    groundTintKey: "accent",
    propStyle: "lamp",
    showStars: true
  },
  {
    name: "OVERCLOCK RUN",
    accentKey: "brightGreen",
    sunKey: "brightCyan",
    curbKey: "brightGreen",
    skyTintKey: "green",
    groundTintKey: "green",
    propStyle: "pylon",
    showStars: true
  }
];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

var RIVAL_COLORS = ["brightRed", "brightCyan", "brightYellow", "brightMagenta", "brightGreen", "orange"];

// =============================================================================
// DETERMINISTIC RNG & TRACK BUILDER
// =============================================================================
function makeRng(seed) {
  var s = (seed >>> 0) || 133742;
  return function() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeOut(a, b, t) { return a + (b - a) * (1 - (1 - t) * (1 - t)); }
function easeInOut(a, b, t) { return a + (b - a) * (0.5 - Math.cos(t * Math.PI) * 0.5); }

function buildTrack(seed) {
  var rng = makeRng(seed || 202607);
  var totalSegs = STAGE_SEGMENTS * STAGES.length;
  var segments = [];
  for (var i = 0; i < totalSegs; i++) {
    segments.push({
      index: i,
      stageIdx: Math.floor(i / STAGE_SEGMENTS),
      y1: 0,
      y2: 0,
      curve: 0,
      sprites: []
    });
  }

  function applyRoadSection(startIdx, enter, hold, leave, curve, hillDelta) {
    var total = enter + hold + leave;
    if (total <= 0) return startIdx;
    var baseY = segments[startIdx % totalSegs].y1;
    var endY = baseY + hillDelta;
    for (var n = 0; n < total; n++) {
      var idx = (startIdx + n) % totalSegs;
      var seg = segments[idx];
      if (n < enter) {
        seg.curve = easeIn(0, curve, n / Math.max(1, enter));
      } else if (n < enter + hold) {
        seg.curve = curve;
      } else {
        seg.curve = easeOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      }
      var t0 = n / total;
      var t1 = (n + 1) / total;
      seg.y1 = easeInOut(baseY, endY, t0);
      seg.y2 = easeInOut(baseY, endY, t1);
    }
    var nextIdx = (startIdx + total) % totalSegs;
    segments[nextIdx].y1 = endY;
    return startIdx + total;
  }

  // Carry elevation smoothly across stages and return cleanly to y=0 before loop wrap
  for (var st = 0; st < STAGES.length; st++) {
    var base = st * STAGE_SEGMENTS;
    var cur = base;
    var flip = (rng() < 0.5 && seed) ? -1 : 1;

    if (st === 0) {
      // NEON COAST: sweeping coastal highway, rolling crests, fast straightaways
      cur = applyRoadSection(cur, 20, 40, 20, 0, 0);
      cur = applyRoadSection(cur, 22, 50, 22, 2.2 * flip, 900);
      cur = applyRoadSection(cur, 18, 36, 18, -1.6 * flip, -650);
      cur = applyRoadSection(cur, 24, 58, 24, 3.1 * flip, 1250);
      cur = applyRoadSection(cur, 20, 38, 20, -2.8 * flip, -1500);
      cur = applyRoadSection(cur, 18, 42, 18, 1.8 * flip, 600);
      cur = applyRoadSection(cur, 16, 44, 16, 0, -600);
    } else if (st === 1) {
      // KERNEL PASS: dramatic alpine hills and tight mountain S-bends
      cur = applyRoadSection(cur, 18, 30, 18, -2.5 * flip, 1500);
      cur = applyRoadSection(cur, 22, 52, 22, 3.8 * flip, -1200);
      cur = applyRoadSection(cur, 20, 40, 20, -3.5 * flip, 1850);
      cur = applyRoadSection(cur, 24, 48, 24, 2.9 * flip, -1950);
      cur = applyRoadSection(cur, 18, 34, 18, -2.2 * flip, 1100);
      cur = applyRoadSection(cur, 20, 46, 20, 3.2 * flip, -1300);
      cur = applyRoadSection(cur, 14, 30, 14, 0, 0);
    } else if (st === 2) {
      // TOKYO BAY: long sweeping elevated bay curves & fast turbo straights
      cur = applyRoadSection(cur, 20, 56, 20, 0, 750);
      cur = applyRoadSection(cur, 26, 72, 26, -3.4 * flip, -500);
      cur = applyRoadSection(cur, 20, 48, 20, 2.7 * flip, 1050);
      cur = applyRoadSection(cur, 22, 62, 22, 3.6 * flip, -1300);
      cur = applyRoadSection(cur, 18, 42, 18, -2.4 * flip, 550);
      cur = applyRoadSection(cur, 18, 34, 18, 0, -550);
    } else {
      // OVERCLOCK RUN: high-speed roller-coaster crests & rapid chicanes
      cur = applyRoadSection(cur, 16, 36, 16, 2.8 * flip, 1400);
      cur = applyRoadSection(cur, 16, 34, 16, -3.6 * flip, -1650);
      cur = applyRoadSection(cur, 18, 42, 18, 3.9 * flip, 1750);
      cur = applyRoadSection(cur, 18, 40, 18, -3.2 * flip, -1500);
      cur = applyRoadSection(cur, 20, 46, 20, 2.4 * flip, 900);
      cur = applyRoadSection(cur, 16, 38, 16, -2.0 * flip, -900);
      cur = applyRoadSection(cur, 14, 42, 14, 0, 0);
    }

    // Smoothly return any remaining segments in stage to y = 0
    var stageEnd = (st + 1) * STAGE_SEGMENTS;
    if (cur < stageEnd) {
      var curY = segments[cur % totalSegs].y1;
      var rem = stageEnd - cur;
      for (var r = 0; r < rem; r++) {
        var rs = segments[(cur + r) % totalSegs];
        rs.curve = 0;
        rs.y1 = easeInOut(curY, 0, r / rem);
        rs.y2 = easeInOut(curY, 0, (r + 1) / rem);
      }
    }
  }

  // Ensure exact elevation continuity on every segment boundary
  for (var k = 0; k < totalSegs; k++) {
    var nextSeg = segments[(k + 1) % totalSegs];
    segments[k].y2 = nextSeg.y1;
  }

  // Populate roadside neon palms, pine/pylons, glowing arch gates, and milestone signs!
  var signCounter = 0;
  for (var s = 0; s < totalSegs; s++) {
    var segObj = segments[s];
    var local = s % STAGE_SEGMENTS;
    var stage = STAGES[segObj.stageIdx];

    // Giant CHECKPOINT Arch Gate at every stage boundary!
    if (local === 0) {
      segObj.sprites.push({ kind: "checkpoint", side: 0, label: stage.name, stageIdx: segObj.stageIdx });
      continue;
    }

    // Glowing highway overhead arch gates every 100 segments
    if (local % 100 === 50) {
      segObj.sprites.push({ kind: "arch", side: 0, stageIdx: segObj.stageIdx });
    }

    // Milestone signs (OMARCHY, HYPR, 60FPS, WAYLAND) every 48 segments alternating sides
    if (local > 12 && local < STAGE_SEGMENTS - 18 && local % 48 === 20) {
      var signSide = (signCounter % 2 === 0) ? -1.42 : 1.42;
      segObj.sprites.push({
        kind: "sign",
        side: signSide,
        label: MILESTONES[signCounter % MILESTONES.length]
      });
      signCounter++;
    }

    // Roadside scenic props (palms, mountain pines, bay streetlamps, overclock pylons)
    if (local % 7 === 0) {
      var propKind = stage.propStyle;
      var offset = 1.38 + (s % 3) * 0.16;
      segObj.sprites.push({ kind: propKind, side: -offset, tint: (s % 14 === 0) ? 0 : 1 });
      segObj.sprites.push({ kind: propKind, side: offset, tint: (s % 14 === 0) ? 1 : 0 });
    } else if (local % 17 === 4 && Math.abs(segObj.curve) > 2.2) {
      // Chevron warning post on outside of sharp turns!
      var outSide = segObj.curve > 0 ? -1.26 : 1.26;
      segObj.sprites.push({ kind: "chevron", side: outSide, dir: segObj.curve > 0 ? 1 : -1 });
    }
  }

  return segments;
}

// =============================================================================
// FAIR TRAFFIC MANAGER (GUARANTEED OPEN PASSING LANE!)
// =============================================================================
function wrapZ(z, trackLen) {
  var m = z % trackLen;
  return m < 0 ? m + trackLen : m;
}

function forwardDist(fromZ, toZ, trackLen) {
  var d = toZ - fromZ;
  if (d < 0) d += trackLen;
  return d;
}

function pickFairLaneAndZ(cars, ignoreIdx, desiredZ, trackLen, rng, items) {
  var z = wrapZ(desiredZ, trackLen);
  var windowDist = SEGMENT_LENGTH * 10;
  for (var attempt = 0; attempt < 12; attempt++) {
    var used = [false, false, false];
    var usedCount = 0;
    for (var i = 0; i < cars.length; i++) {
      if (i === ignoreIdx) continue;
      var c = cars[i];
      var diff = Math.abs(c.z - z);
      if (diff > trackLen * 0.5) diff = trackLen - diff;
      if (diff < windowDist) {
        if (!used[c.laneIdx]) {
          used[c.laneIdx] = true;
          usedCount++;
        }
      }
    }
    // Also respect roadwork barriers so a car + barrier never pinch two lanes together!
    if (items) {
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        if (it.kind !== "barrier") continue;
        var bd = Math.abs(it.z - z);
        if (bd > trackLen * 0.5) bd = trackLen - bd;
        if (bd < SEGMENT_LENGTH * 14) {
          if (!used[it.laneIdx]) {
            used[it.laneIdx] = true;
            usedCount++;
          }
        }
      }
    }
    // Keep at least 2 lanes clear in this band (max 1 obstacle/car) for fair high-speed flow!
    if (usedCount <= 1) {
      var open = [];
      for (var li = 0; li < 3; li++) {
        if (!used[li]) open.push(li);
      }
      var chosen = open[Math.floor(rng() * open.length)];
      return { z: z, laneIdx: chosen };
    }
    z = wrapZ(z + SEGMENT_LENGTH * 14, trackLen);
  }
  return { z: z, laneIdx: Math.floor(rng() * 3) };
}

function pickItemSlot(cars, items, ignoreIdx, desiredZ, trackLen, rng) {
  var z = wrapZ(desiredZ, trackLen);
  var carWin = SEGMENT_LENGTH * 11;
  var itemWin = SEGMENT_LENGTH * 18;
  for (var attempt = 0; attempt < 12; attempt++) {
    var blocked = [false, false, false];
    for (var i = 0; i < cars.length; i++) {
      var d = Math.abs(cars[i].z - z);
      if (d > trackLen * 0.5) d = trackLen - d;
      if (d < carWin) blocked[cars[i].laneIdx] = true;
    }
    for (var j = 0; j < items.length; j++) {
      if (j === ignoreIdx) continue;
      var dj = Math.abs(items[j].z - z);
      if (dj > trackLen * 0.5) dj = trackLen - dj;
      if (dj < itemWin) blocked[items[j].laneIdx] = true;
    }
    var open = [];
    for (var li = 0; li < 3; li++) if (!blocked[li]) open.push(li);
    if (open.length >= 2) {
      return { z: z, laneIdx: open[Math.floor(rng() * open.length)] };
    }
    z = wrapZ(z + SEGMENT_LENGTH * 18, trackLen);
  }
  return { z: z, laneIdx: Math.floor(rng() * 3) };
}

function spawnInitialTraffic(state) {
  state.cars = [];
  state.items = [];
  var rng = makeRng((state.seed || 777) + 91);
  var numCars = 24;
  var baseSpacing = Math.floor(state.trackLength / numCars);
  for (var i = 0; i < numCars; i++) {
    var desiredZ = wrapZ(state.position + SEGMENT_LENGTH * 26 + i * baseSpacing + rng() * SEGMENT_LENGTH * 7, state.trackLength);
    var slot = pickFairLaneAndZ(state.cars, -1, desiredZ, state.trackLength, rng, null);
    state.cars.push({
      z: slot.z,
      laneIdx: slot.laneIdx,
      x: LANES[slot.laneIdx],
      speed: (108 + rng() * 68) * KMH_SCALE,
      colorKey: RIVAL_COLORS[i % RIVAL_COLORS.length],
      style: i % 3,
      passed: false
    });
  }

  // Balanced road pickups & occasional hazards: 5 Turbo Orbs, 4 Time Clocks, 5 Roadwork Barriers!
  var kinds = [
    "turbo", "barrier", "clock", "turbo", "barrier",
    "turbo", "clock", "barrier", "turbo", "clock",
    "barrier", "turbo", "clock", "barrier"
  ];
  var numItems = kinds.length;
  var itemSpacing = Math.floor(state.trackLength / numItems);
  for (var k = 0; k < numItems; k++) {
    var iz = wrapZ(state.position + SEGMENT_LENGTH * 42 + k * itemSpacing + rng() * SEGMENT_LENGTH * 10, state.trackLength);
    var islot = pickItemSlot(state.cars, state.items, -1, iz, state.trackLength, rng);
    state.items.push({
      kind: kinds[k],
      z: islot.z,
      laneIdx: islot.laneIdx,
      x: LANES[islot.laneIdx],
      consumed: false
    });
  }
}

// =============================================================================
// GAME LIFECYCLE & PUBLIC EXPORTS
// =============================================================================
function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startStage = Math.max(0, (opts.initialStage || 0) % STAGES.length);
  var seed = opts.randomMode ? ((opts.initialSeed || Math.floor(Math.random() * 999999)) + 1) : 0;
  var segments = buildTrack(seed);
  var trackLength = segments.length * SEGMENT_LENGTH;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    time: 0,
    segments: segments,
    trackLength: trackLength,
    position: startStage * STAGE_SEGMENTS * SEGMENT_LENGTH + SEGMENT_LENGTH * 6,
    lastStageIdx: startStage,
    stageIdx: startStage,
    laps: 0,
    distKm: 0,
    playerX: 0,
    steerVel: 0,
    steerVisual: 0,
    speed: CRUISE_SPEED * 0.72,
    wheelPhase: 0,
    skyOffset: 0,
    pitchSmooth: 0,
    turbo: 65,
    isTurbo: false,
    turboBurstTimer: 0,
    isBraking: false,
    isDrifting: false,
    invulnTimer: 0.6,
    timeLeft: 45.0,
    phase: "playing",
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    nearMisses: 0,
    passes: 0,
    streak: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    stageBannerTimer: 1.5,
    checkpointBannerTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMag: 0,
    newRecordEvent: null,
    sfxQueue: [],
    cars: [],
    items: [],
    particles: [],
    popups: [],
    stars: [],
    aiTargetLane: 1,
    aiLaneTimer: 0,
    aiTurboOn: false,
    input: { left: false, right: false, up: false, down: false, turbo: false }
  };

  for (var i = 0; i < 64; i++) {
    state.stars.push({
      x: ((i * 89 + 19) % 100) / 100,
      y: ((i * 41 + 11) % 44) / 100,
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.65
    });
  }

  spawnInitialTraffic(state);
  return state;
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

function spawnSparks(state, sx, sy, vxBase, vyBase, colorKey, count) {
  for (var i = 0; i < count; i++) {
    if (state.particles.length > 96) break;
    state.particles.push({
      x: sx + (Math.random() - 0.5) * 6,
      y: sy + (Math.random() - 0.5) * 4,
      vx: vxBase + (Math.random() - 0.5) * 95,
      vy: vyBase - Math.random() * 55,
      size: Math.random() < 0.4 ? 2.5 : 1.5,
      life: 0.20 + Math.random() * 0.25,
      maxLife: 0.45,
      colorKey: colorKey
    });
  }
}

function spawnPopup(state, sx, sy, text, colorKey) {
  state.popups.push({
    x: sx,
    y: sy,
    vy: -24,
    text: text,
    colorKey: colorKey || "brightFg",
    life: 1.05,
    maxLife: 1.05
  });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false;
  state.input.right = false;
  state.input.up = false;
  state.input.down = false;
  state.input.turbo = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.75;
  state.stageBannerTimer = 0;
  state.checkpointBannerTimer = 0;
  state.invulnTimer = 1.6;
  state.timeLeft = Math.max(state.timeLeft, 45.0);
  state.turbo = Math.max(state.turbo, 65);
  state.hitstopTimer = 0.045;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "brightCyan";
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
  spawnPopup(state, 0, -24, "AUTO-AI ENGAGED", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.nearMisses = 0;
  state.passes = 0;
  state.streak = 0;
  state.distKm = 0;
  state.laps = 0;
  state.timeLeft = 45.0;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.playerX = 0;
  state.steerVel = 0;
  state.steerVisual = 0;
  state.speed = CRUISE_SPEED * 0.65;
  state.turbo = 65;
  state.isTurbo = false;
  state.turboBurstTimer = 0;
  state.invulnTimer = 1.0;
  state.position = state.stageIdx * STAGE_SEGMENTS * SEGMENT_LENGTH + SEGMENT_LENGTH * 6;
  state.lastStageIdx = state.stageIdx;
  state.stageBannerTimer = 1.5;
  state.checkpointBannerTimer = 0;
  state.particles = [];
  state.popups = [];
  spawnInitialTraffic(state);
}

function jumpToStage(state, idx) {
  var st = ((idx || 0) % STAGES.length + STAGES.length) % STAGES.length;
  state.stageIdx = st;
  state.lastStageIdx = st;
  state.position = st * STAGE_SEGMENTS * SEGMENT_LENGTH + SEGMENT_LENGTH * 6;
  state.playerX = 0;
  state.steerVel = 0;
  state.timeLeft = Math.max(state.timeLeft, 40.0);
  state.stageBannerTimer = 1.5;
  state.checkpointBannerTimer = 0;
  state.phase = "playing";
  spawnInitialTraffic(state);
}

function nextStage(state) {
  jumpToStage(state, (state.stageIdx + 1) % STAGES.length);
  emitSfx(state, "levelup");
}

function generateRandom(state, seed) {
  state.seed = (seed && seed > 0) ? seed : ((state.seed + 7919) % 999983 + 17);
  state.segments = buildTrack(state.seed);
  state.trackLength = state.segments.length * SEGMENT_LENGTH;
  jumpToStage(state, (state.stageIdx + 1) % STAGES.length);
  emitSfx(state, "levelup");
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") state.input.left = !!active;
  else if (name === "right") state.input.right = !!active;
  else if (name === "up" || name === "rotCW") state.input.up = !!active;
  else if (name === "down") state.input.down = !!active;
  else if (name === "primary" || name === "secondary" || name === "hold") {
    var prev = state.input.turbo;
    state.input.turbo = !!active;
    if (active && !prev && state.turbo >= 12) {
      state.turboBurstTimer = 0.35;
      emitSfx(state, "dash");
    }
  }
}

// =============================================================================
// SMART AUTO-AI (ATTRACT MODE)
// =============================================================================
function computeAutoAI(state, seg, dt) {
  var totalSegs = state.segments.length;
  var baseIdx = Math.floor(state.position / SEGMENT_LENGTH) % totalSegs;
  var playerWorldZ = wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);

  // Measure upcoming curvature for smooth apex hugging & straightaway Turbo
  var curveAhead = 0;
  for (var c = 0; c < 18; c++) {
    curveAhead += state.segments[(baseIdx + c) % totalSegs].curve;
  }
  curveAhead /= 18;

  // Score each of the 3 lanes based on upcoming rival cars
  var laneScores = [0, 0, 0];
  var nearestInMyLane = 99999;

  for (var li = 0; li < 3; li++) {
    var lx = LANES[li];
    // Gentle preference for staying near current lane (smooth weaving)
    laneScores[li] -= Math.abs(lx - state.playerX) * 0.28;
    // Smooth apex hugging on sweeping curves
    if (curveAhead > 1.1 && li === 2) laneScores[li] += 0.62;
    if (curveAhead < -1.1 && li === 0) laneScores[li] += 0.62;
    if (Math.abs(curveAhead) <= 1.1 && li === 1) laneScores[li] += 0.28;

    for (var i = 0; i < state.cars.length; i++) {
      var car = state.cars[i];
      var d = forwardDist(playerWorldZ, car.z, state.trackLength);
      if (d > SEGMENT_LENGTH * 42) continue;
      var latDiff = Math.abs(car.x - lx);
      if (latDiff < 0.45) {
        var proximity = Math.max(0.15, 1.0 - d / (SEGMENT_LENGTH * 42));
        laneScores[li] -= (4.5 + proximity * proximity * 26.0);
        if (Math.abs(car.x - state.playerX) < 0.42 && d < nearestInMyLane) {
          nearestInMyLane = d;
        }
      }
    }

    // Factor in road barriers (avoid!) & Turbo/Clock pickups (seek when safe!)
    for (var ii = 0; ii < state.items.length; ii++) {
      var it = state.items[ii];
      if (it.consumed) continue;
      var di = forwardDist(playerWorldZ, it.z, state.trackLength);
      if (di > SEGMENT_LENGTH * 46) continue;
      var iLat = Math.abs(it.x - lx);
      if (iLat < 0.44) {
        var iProx = Math.max(0.15, 1.0 - di / (SEGMENT_LENGTH * 46));
        if (it.kind === "barrier") {
          laneScores[li] -= (7.5 + iProx * iProx * 38.0);
          if (Math.abs(it.x - state.playerX) < 0.44 && di < nearestInMyLane) {
            nearestInMyLane = di;
          }
        } else {
          laneScores[li] += (1.1 + iProx * 2.2);
        }
      }
    }
  }

  state.aiLaneTimer -= dt;
  var bestLane = state.aiTargetLane;
  var bestScore = laneScores[bestLane] + 0.16; // mild hysteresis prevents rapid flicker
  for (var lj = 0; lj < 3; lj++) {
    if (laneScores[lj] > bestScore) {
      bestScore = laneScores[lj];
      bestLane = lj;
    }
  }
  if (bestLane !== state.aiTargetLane && (state.aiLaneTimer <= 0 || nearestInMyLane < SEGMENT_LENGTH * 14)) {
    state.aiTargetLane = bestLane;
    state.aiLaneTimer = 0.22;
  }

  var targetX = LANES[state.aiTargetLane];
  // Counter-steer road centrifugal force smoothly
  var speedRatio = state.speed / TOP_SPEED;
  var centComp = (seg.curve * 0.145 * speedRatio * speedRatio) / 2.65;
  var dx = targetX - state.playerX;
  var steer = Math.max(-1, Math.min(1, dx * 3.1 + centComp));

  // Hit Turbo on straightaways when clear ahead!
  var clearAhead = nearestInMyLane > SEGMENT_LENGTH * 22;
  if (!state.aiTurboOn && state.turbo > 60 && Math.abs(curveAhead) < 1.35 && clearAhead) {
    state.aiTurboOn = true;
    state.turboBurstTimer = 0.35;
  } else if (state.aiTurboOn && (state.turbo < 14 || Math.abs(curveAhead) > 2.4 || !clearAhead)) {
    state.aiTurboOn = false;
  }

  return {
    steer: steer,
    gas: nearestInMyLane > SEGMENT_LENGTH * 5,
    brake: nearestInMyLane < SEGMENT_LENGTH * 3.5,
    turbo: state.aiTurboOn
  };
}

// =============================================================================
// SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;

  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.checkpointBannerTimer > 0) state.checkpointBannerTimer = Math.max(0, state.checkpointBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  if (state.turboBurstTimer > 0) state.turboBurstTimer = Math.max(0, state.turboBurstTimer - dt);

  updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    state.speed = Math.max(0, state.speed - 5200 * dt);
    state.position = wrapZ(state.position + state.speed * dt, state.trackLength);
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  var totalSegs = state.segments.length;
  var playerWorldZ = wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);
  var playerSegIdx = Math.floor(playerWorldZ / SEGMENT_LENGTH) % totalSegs;
  var seg = state.segments[playerSegIdx];

  // Read manual inputs or compute Auto-AI
  var steerIn = 0;
  var wantGas = false;
  var wantBrake = false;
  var wantTurbo = false;

  if (state.manualMode) {
    if (state.input.left) steerIn -= 1;
    if (state.input.right) steerIn += 1;
    wantGas = state.input.up;
    wantBrake = state.input.down;
    wantTurbo = state.input.turbo || state.turboBurstTimer > 0;
  } else {
    var ai = computeAutoAI(state, seg, dt);
    steerIn = ai.steer;
    wantGas = ai.gas;
    wantBrake = ai.brake;
    wantTurbo = ai.turbo || state.turboBurstTimer > 0;
  }

  // Turbo Overdrive state & meter
  var canTurbo = state.turbo > 0 && (state.isTurbo || state.turbo >= 12 || state.turboBurstTimer > 0);
  state.isTurbo = wantTurbo && canTurbo && !wantBrake;
  if (state.isTurbo) {
    state.turbo = Math.max(0, state.turbo - 30 * dt);
  } else if (Math.abs(state.playerX) <= 1.05 && state.speed > CRUISE_SPEED * 0.65) {
    state.turbo = Math.min(100, state.turbo + 5.5 * dt);
  }

  state.isBraking = wantBrake && !state.isTurbo;

  // Longitudinal speed physics
  var offRoad = Math.abs(state.playerX) > 1.14;
  var targetSpeed = CRUISE_SPEED;
  var accelRate = 4400;

  if (state.isTurbo) {
    targetSpeed = TURBO_SPEED;
    accelRate = 9200;
  } else if (state.isBraking) {
    targetSpeed = MIN_BRAKE_SPEED;
    accelRate = 7800;
  } else if (wantGas) {
    targetSpeed = TOP_SPEED;
    accelRate = 4800;
  } else {
    // Smooth brisk default cruise!
    targetSpeed = CRUISE_SPEED;
    accelRate = 3200;
  }

  if (offRoad && !state.isTurbo && targetSpeed > OFFROAD_MAX) {
    targetSpeed = OFFROAD_MAX;
    accelRate = 6400;
  }

  if (state.speed < targetSpeed) {
    state.speed = Math.min(targetSpeed, state.speed + accelRate * dt);
  } else if (state.speed > targetSpeed) {
    state.speed = Math.max(targetSpeed, state.speed - accelRate * dt);
  }

  // Silky progressive OutRun steering: smooth turn-in, snappy self-centering on release!
  var speedRatio = state.speed / TOP_SPEED;
  var targetSteerVel = steerIn * 2.65 * (0.76 + 0.24 * Math.min(1.15, speedRatio));
  var steerResponse = (Math.abs(steerIn) > 0.05) ? 11.5 : 20.0;
  state.steerVel += (targetSteerVel - state.steerVel) * Math.min(1, steerResponse * dt);
  state.steerVisual += (steerIn - state.steerVisual) * Math.min(1, 13 * dt);

  // Balanced OutRun centrifugal pull (slight grip assist when counter-steering into a turn!)
  var counterSteer = (seg.curve * steerIn > 0) ? 0.88 : 1.0;
  var centrifugal = seg.curve * 0.145 * speedRatio * speedRatio * counterSteer;
  state.playerX += (state.steerVel - centrifugal) * dt;
  state.playerX = Math.max(-1.60, Math.min(1.60, state.playerX));

  // Drift sparks on tight curves or hard braking/offroad!
  var sharpCurve = Math.abs(seg.curve) >= 2.0 && speedRatio > 0.60;
  var hardTurn = Math.abs(steerIn) > 0.5 && Math.abs(seg.curve) >= 1.3 && speedRatio > 0.68;
  state.isDrifting = sharpCurve || hardTurn;
  if (state.isDrifting && Math.random() < 0.72) {
    var sparkSide = (seg.curve > 0 || steerIn < 0) ? -1 : 1;
    spawnSparks(state, sparkSide * 20, -4, sparkSide * 48, -32, Math.random() < 0.5 ? "brightYellow" : "orange", 2);
  }
  if (offRoad && speedRatio > 0.35 && Math.random() < 0.65) {
    spawnSparks(state, (Math.random() < 0.5 ? -20 : 20), -2, (Math.random() - 0.5) * 48, -24, "orange", 2);
  }

  // Advance track position & parallax sky/hills
  var dPos = state.speed * dt;
  var prevStage = Math.floor(state.position / (STAGE_SEGMENTS * SEGMENT_LENGTH)) % STAGES.length;
  state.position = wrapZ(state.position + dPos, state.trackLength);
  var newStage = Math.floor(state.position / (STAGE_SEGMENTS * SEGMENT_LENGTH)) % STAGES.length;

  state.skyOffset += seg.curve * (dPos / SEGMENT_LENGTH) * 2.2;
  state.wheelPhase += (dPos / SEGMENT_LENGTH) * 1.45;
  state.distKm += (state.speed / KMH_SCALE) * (dt / 3600);

  // Smooth horizon pitch from current hill slope
  var slope = (seg.y2 - seg.y1) / SEGMENT_LENGTH;
  state.pitchSmooth += (slope - state.pitchSmooth) * Math.min(1, 6 * dt);

  // Score ramps continuously with speed (extra bonus during Turbo!)
  var kmh = state.speed / KMH_SCALE;
  state.score += Math.round((kmh * 0.38 + (state.isTurbo ? 95 : 0)) * dt);

  // Stage transition / Checkpoint crossing!
  if (newStage !== prevStage) {
    state.stageIdx = newStage;
    state.lastStageIdx = newStage;
    if (newStage === 0) state.laps++;
    state.timeLeft = Math.min(60.0, state.timeLeft + 15.0);
    state.turbo = Math.min(100, state.turbo + 35);
    state.score += 500;
    state.checkpointBannerTimer = 2.0;
    state.stageBannerTimer = 0;
    state.impactFlashTimer = 0.06;
    state.impactFlashColor = "brightGreen";
    emitSfx(state, "levelup");
  }

  // Countdown clock (never times out in Attract Mode!)
  if (state.manualMode) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.phase = "gameover";
      state.phaseTimer = 0;
      emitSfx(state, "gameover");
      return;
    }
  } else {
    state.timeLeft = Math.max(18.0, state.timeLeft - dt);
  }

  // Advance rival traffic & evaluate overtakes / near-misses / scrapes
  var newPlayerZ = wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);
  var rng = makeRng(Math.floor(state.time * 1000) + state.score + 31);

  for (var ci = 0; ci < state.cars.length; ci++) {
    var car = state.cars[ci];
    var prevDist = forwardDist(playerWorldZ, car.z, state.trackLength);
    car.z = wrapZ(car.z + car.speed * dt, state.trackLength);
    var curDist = forwardDist(newPlayerZ, car.z, state.trackLength);

    // Did player just cross/pass this rival car?
    var wasAhead = prevDist > 0 && prevDist < SEGMENT_LENGTH * 8;
    var nowBehind = curDist > state.trackLength - SEGMENT_LENGTH * 8;
    var inContactZone = curDist < SEGMENT_LENGTH * 0.9 || curDist > state.trackLength - SEGMENT_LENGTH * 0.9;

    if ((wasAhead && nowBehind) || inContactZone) {
      var latDist = Math.abs(state.playerX - car.x);
      if (latDist < 0.25 && state.invulnTimer <= 0) {
        // Fair glancing bump!
        var pushDir = state.playerX >= car.x ? 1 : -1;
        state.steerVel = pushDir * 2.4;
        state.playerX = Math.max(-1.55, Math.min(1.55, state.playerX + pushDir * 0.14));
        state.speed = Math.max(MIN_BRAKE_SPEED, state.speed * 0.56);
        state.invulnTimer = 1.05;
        state.streak = 0;
        state.hitstopTimer = 0.035;
        state.impactFlashTimer = 0.06;
        state.impactFlashColor = "brightRed";
        state.shakeTime = 0.25;
        state.shakeMag = 4.2;
        car.z = wrapZ(newPlayerZ + SEGMENT_LENGTH * 2.2, state.trackLength);
        car.passed = true;
        spawnSparks(state, 0, -14, pushDir * 55, -45, "brightRed", 16);
        spawnPopup(state, 0, 12, "SCRAPE!", "brightRed");
        emitSfx(state, "hurt");
      } else if (!car.passed && wasAhead && nowBehind) {
        car.passed = true;
        state.passes++;
        if (latDist < 0.72 && kmh > 140) {
          // Generous NEAR MISS bonus + Turbo refill!
          state.nearMisses++;
          state.streak++;
          state.score += 200;
          state.turbo = Math.min(100, state.turbo + 20);
          spawnSparks(state, (car.x > state.playerX ? 24 : -24), -14, 0, -34, "brightCyan", 10);
          var label = state.streak >= 3 ? ("NEAR MISS x" + state.streak + "! +200") : "NEAR MISS! +200";
          spawnPopup(state, 0, 8, label, "brightCyan");
          emitSfx(state, "pkg", state.streak);
        } else {
          state.score += 50;
          state.turbo = Math.min(100, state.turbo + 8);
        }
      }
    }

    // Recycle cars that fell behind the camera back ahead with a guaranteed open lane!
    if (curDist > state.trackLength - SEGMENT_LENGTH * 20 && curDist < state.trackLength - SEGMENT_LENGTH * 4) {
      var recycleZ = wrapZ(newPlayerZ + SEGMENT_LENGTH * (DRAW_DISTANCE + 8 + rng() * 34), state.trackLength);
      var slot = pickFairLaneAndZ(state.cars, ci, recycleZ, state.trackLength, rng, state.items);
      car.z = slot.z;
      car.laneIdx = slot.laneIdx;
      car.x = LANES[slot.laneIdx];
      car.speed = (108 + rng() * 68) * KMH_SCALE;
      car.colorKey = RIVAL_COLORS[Math.floor(rng() * RIVAL_COLORS.length)];
      car.passed = false;
    }
  }

  // Evaluate Road Pickups (Turbo Orbs, Time Clocks) & Roadwork Barriers!
  for (var ii = 0; ii < state.items.length; ii++) {
    var item = state.items[ii];
    var iPrev = forwardDist(playerWorldZ, item.z, state.trackLength);
    var iCur = forwardDist(newPlayerZ, item.z, state.trackLength);

    if (!item.consumed) {
      var iWasAhead = iPrev > 0 && iPrev < SEGMENT_LENGTH * 7;
      var iNowBehind = iCur > state.trackLength - SEGMENT_LENGTH * 7;
      var iInZone = iCur < SEGMENT_LENGTH * 0.85 || iCur > state.trackLength - SEGMENT_LENGTH * 0.85;

      if ((iWasAhead && iNowBehind) || iInZone) {
        var iLat = Math.abs(state.playerX - item.x);
        if (item.kind === "turbo" && iLat < 0.36) {
          item.consumed = true;
          state.turbo = Math.min(100, state.turbo + 35);
          state.score += 150;
          state.impactFlashTimer = 0.045;
          state.impactFlashColor = "brightCyan";
          spawnSparks(state, 0, -10, 0, -45, "brightCyan", 12);
          spawnPopup(state, 0, 6, "TURBO ORB! +150", "brightCyan");
          emitSfx(state, "pkg", 2);
        } else if (item.kind === "clock" && iLat < 0.36) {
          item.consumed = true;
          state.timeLeft = Math.min(60.0, state.timeLeft + 4.0);
          state.score += 300;
          state.impactFlashTimer = 0.05;
          state.impactFlashColor = "brightYellow";
          spawnSparks(state, 0, -10, 0, -48, "brightYellow", 14);
          spawnPopup(state, 0, 6, "+4s TIME! +300", "brightYellow");
          emitSfx(state, "levelup");
        } else if (item.kind === "barrier") {
          if (iLat < 0.28 && state.invulnTimer <= 0) {
            item.consumed = true;
            var bPush = state.playerX >= item.x ? 1 : -1;
            state.steerVel = bPush * 2.1;
            state.speed = Math.max(MIN_BRAKE_SPEED, state.speed * 0.62);
            state.invulnTimer = 0.95;
            state.streak = 0;
            state.hitstopTimer = 0.03;
            state.impactFlashTimer = 0.055;
            state.impactFlashColor = "orange";
            state.shakeTime = 0.22;
            state.shakeMag = 3.8;
            spawnSparks(state, 0, -12, bPush * 50, -42, "orange", 16);
            spawnPopup(state, 0, 12, "BARRIER HIT!", "orange");
            emitSfx(state, "hurt");
          } else if (iWasAhead && iNowBehind && iLat < 0.72 && kmh > 140) {
            item.consumed = true;
            state.score += 100;
            state.turbo = Math.min(100, state.turbo + 10);
            spawnPopup(state, 0, 10, "HAZARD DODGE! +100", "brightGreen");
            emitSfx(state, "pkg", 1);
          }
        }
      }
    }

    // Recycle items behind the camera cleanly ahead in an open lane
    if (iCur > state.trackLength - SEGMENT_LENGTH * 20 && iCur < state.trackLength - SEGMENT_LENGTH * 4) {
      var rItemZ = wrapZ(newPlayerZ + SEGMENT_LENGTH * (DRAW_DISTANCE + 10 + rng() * 32), state.trackLength);
      var rSlot = pickItemSlot(state.cars, state.items, ii, rItemZ, state.trackLength, rng);
      item.z = rSlot.z;
      item.laneIdx = rSlot.laneIdx;
      item.x = LANES[rSlot.laneIdx];
      item.consumed = false;
    }
  }

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

// =============================================================================
// 2.5D OUTRUN PERSPECTIVE ROAD & PIXEL SPRITE RENDERER
// =============================================================================
function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "orange": return pal.orange;
    case "yellow": return pal.yellow;
    case "cyan": return pal.cyan;
    case "green": return pal.green;
    case "blue": return pal.blue;
    case "magenta": return pal.magenta;
    case "red": return pal.red;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
  }
}

function drawQuad(ctx, x1, y1, w1, x2, y2, w2, color) {
  var yt = Math.floor(y2);
  var yb = Math.ceil(y1) + 0.6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - w1, yb);
  ctx.lineTo(x1 + w1, yb);
  ctx.lineTo(x2 + w2, yt);
  ctx.lineTo(x2 - w2, yt);
  ctx.closePath();
  ctx.fill();
}

function drawPolygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  var yt = Math.floor(y3);
  var yb = Math.ceil(y1) + 0.6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, yb);
  ctx.lineTo(x2, yb);
  ctx.lineTo(x3, yt);
  ctx.lineTo(x4, yt);
  ctx.closePath();
  ctx.fill();
}

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;
  var cx = viewW * 0.5;
  var stage = STAGES[state.stageIdx % STAGES.length];
  var stageAccent = palColor(pal, stage.accentKey);
  var sunColor = palColor(pal, stage.sunKey);
  var curbColor = palColor(pal, stage.curbKey);
  var groundTint = palColor(pal, stage.groundTintKey);
  var skyTint = palColor(pal, stage.skyTintKey);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;

  var horizonY = Math.max(92, Math.min(130, 114 - state.pitchSmooth * 24 + shakeY));
  var roadBottom = WORLD_HEIGHT - 14;

  // 1. Sky Gradient + Horizon Sunset Glow
  var skyGrad = ctx.createLinearGradient(0, 22, 0, horizonY);
  skyGrad.addColorStop(0, pal.darkerBg);
  skyGrad.addColorStop(1, pal.bg);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 20, viewW, horizonY - 18);

  // Subtle stage-tinted sunset band right above horizon
  var glowGrad = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 2);
  glowGrad.addColorStop(0, "rgba(0,0,0,0)");
  glowGrad.addColorStop(1, skyTint);
  ctx.save();
  ctx.globalAlpha = pal.isLight ? 0.22 : 0.28;
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, horizonY - 46, viewW, 48);
  ctx.restore();

  // Twinkling Pixel Stars
  if ((!pal.isLight && stage.showStars) || state.stageIdx === 2) {
    for (var s = 0; s < state.stars.length; s++) {
      var st = state.stars[s];
      var sx = ((st.x * viewW - state.skyOffset * 0.18) % viewW + viewW) % viewW;
      var sy = 24 + st.y * (horizonY - 28);
      ctx.globalAlpha = (pal.isLight ? 0.25 : 0.40) + 0.45 * (0.5 + 0.5 * Math.sin(state.time * 2.4 + st.phase));
      ctx.fillStyle = (s % 5 === 0) ? stageAccent : pal.fg;
      ctx.fillRect(Math.round(sx), Math.round(sy), st.size, st.size);
    }
    ctx.globalAlpha = 1;
  }

  // 2. Glowing Omarchy O-Maze Sun on the Horizon!
  var sunShift = ((state.skyOffset * 0.25 + cx) % (viewW + 140) + (viewW + 140)) % (viewW + 140) - 70;
  var sunX = cx * 0.65 + sunShift * 0.35 + shakeX;
  var sunY = horizonY - 26;
  ctx.save();
  ctx.fillStyle = sunColor;
  ctx.globalAlpha = pal.isLight ? 0.26 : 0.22;
  ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.92;
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  // Classic OutRun horizontal sunset slices
  ctx.fillStyle = pal.bg;
  for (var sl = 6; sl < 28; sl += 5) {
    ctx.fillRect(Math.round(sunX - 32), Math.round(sunY + sl), 64, sl > 18 ? 2.5 : 1.5);
  }
  // Crisp Omarchy O-Maze core inside the sun!
  var sunCoreCol = pal.isLight ? pal.brightFg : pal.darkerBg;
  ctx.strokeStyle = sunCoreCol;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(Math.round(sunX - 13), Math.round(sunY - 13), 26, 26);
  ctx.strokeRect(Math.round(sunX - 7), Math.round(sunY - 7), 14, 14);
  ctx.fillStyle = sunCoreCol;
  ctx.fillRect(Math.round(sunX - 2), Math.round(sunY - 2), 4, 4);
  ctx.restore();

  // 3. Layered Parallax Pixel Mountains
  drawParallaxMountains(ctx, viewW, horizonY, state.skyOffset * 0.45, 24, 14, pal.isLight ? pal.muted : pal.lightBg, pal.isLight ? 0.45 : 0.62, 0.017);
  drawParallaxMountains(ctx, viewW, horizonY, state.skyOffset * 0.92, 16, 10, pal.isLight ? pal.darkFg : pal.selection, pal.isLight ? 0.55 : 0.85, 0.029);

  // Horizon neon rim line
  ctx.fillStyle = stageAccent;
  ctx.globalAlpha = pal.isLight ? 0.65 : 0.85;
  ctx.fillRect(0, Math.round(horizonY) - 1, viewW, 1.5);
  ctx.globalAlpha = 1;

  // Base ground fill below horizon
  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
  ctx.fillRect(0, Math.floor(horizonY), viewW, roadBottom - Math.floor(horizonY) + 2);

  // 4. OutRun 2.5D Segment Projection (Front-to-Back Road Pass + Hill Occlusion)
  var totalSegs = state.segments.length;
  var camZ = state.position;
  var baseIdx = Math.floor(camZ / SEGMENT_LENGTH) % totalSegs;
  var basePercent = (camZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  var baseSeg = state.segments[baseIdx];
  var camY = CAMERA_HEIGHT + baseSeg.y1 + (baseSeg.y2 - baseSeg.y1) * basePercent;
  var camDepth = state.isTurbo ? (CAMERA_DEPTH - 0.05) : CAMERA_DEPTH;
  var projXScale = WORLD_HEIGHT * 0.65;
  var halfH = WORLD_HEIGHT * 0.5;

  var x = 0;
  var dx = -(baseSeg.curve * 3.0 * basePercent);
  var maxY = roadBottom;
  var projected = [];

  // Map cars & road items by segment index for back-to-front painter pass
  var segCars = {};
  for (var ci = 0; ci < state.cars.length; ci++) {
    var car = state.cars[ci];
    var cIdx = Math.floor(car.z / SEGMENT_LENGTH) % totalSegs;
    if (!segCars[cIdx]) segCars[cIdx] = [];
    segCars[cIdx].push(car);
  }
  var segItems = {};
  for (var ii = 0; ii < state.items.length; ii++) {
    var it = state.items[ii];
    if (it.consumed) continue;
    var iIdx = Math.floor(it.z / SEGMENT_LENGTH) % totalSegs;
    if (!segItems[iIdx]) segItems[iIdx] = [];
    segItems[iIdx].push(it);
  }

  var roadDark = pal.isLight ? pal.darkFg : pal.lightBg;
  var roadLight = pal.isLight ? pal.muted : pal.selection;
  var groundDark = pal.isLight ? pal.darkBg : pal.darkerBg;
  var groundLight = pal.isLight ? pal.bg : pal.darkBg;
  var curbWhite = pal.isLight ? pal.bg : pal.brightFg;
  var laneColor = pal.isLight ? pal.bg : pal.brightFg;

  for (var n = 0; n < DRAW_DISTANCE; n++) {
    var segIdx = (baseIdx + n) % totalSegs;
    var looped = segIdx < baseIdx;
    var seg = state.segments[segIdx];

    var z1 = (segIdx * SEGMENT_LENGTH) + (looped ? state.trackLength : 0) - camZ;
    var z2 = ((segIdx + 1) * SEGMENT_LENGTH) + (looped ? state.trackLength : 0) - camZ;

    var camX1 = state.playerX * ROAD_WIDTH - x;
    var camX2 = state.playerX * ROAD_WIDTH - (x + dx);

    x += dx;
    dx += seg.curve * 3.0;

    if (z1 <= 12 || z2 <= 12) continue;

    var sc1 = camDepth / z1;
    var sc2 = camDepth / z2;

    var sx1 = cx - sc1 * camX1 * projXScale + shakeX;
    var sy1 = horizonY - sc1 * (seg.y1 - camY) * halfH;
    var sw1 = sc1 * ROAD_WIDTH * projXScale;

    var sx2 = cx - sc2 * camX2 * projXScale + shakeX;
    var sy2 = horizonY - sc2 * (seg.y2 - camY) * halfH;
    var sw2 = sc2 * ROAD_WIDTH * projXScale;

    // Store clip limit before drawing so sprites/cars clip cleanly over hill crests
    var clipLimit = maxY;
    projected.push({
      segIdx: segIdx,
      seg: seg,
      x1: sx1, y1: sy1, w1: sw1, sc1: sc1,
      x2: sx2, y2: sy2, w2: sw2, sc2: sc2,
      clip: clipLimit,
      n: n
    });

    if (sy2 >= sy1 || sy2 >= maxY) continue;

    // Exact hill-crest clipping for segment bottom edge
    var drawX1 = sx1, drawY1 = sy1, drawW1 = sw1;
    if (drawY1 > maxY) {
      var frac = (maxY - sy2) / Math.max(0.001, sy1 - sy2);
      drawX1 = sx2 + (sx1 - sx2) * frac;
      drawW1 = sw2 + (sw1 - sw2) * frac;
      drawY1 = maxY;
    }

    var band = Math.floor(segIdx / RUMBLE_LENGTH) % 2;
    var isAlt = band === 0;

    // Off-road alternating terrain band (stop strictly at sy1 so we never overwrite nearer road!)
    var bandTop = Math.floor(sy2);
    var bandBottom = (n === 0) ? Math.ceil(drawY1) : Math.floor(drawY1);
    var bandH = bandBottom - bandTop;
    if (bandH > 0) {
      ctx.fillStyle = isAlt ? groundLight : groundDark;
      ctx.fillRect(0, bandTop, viewW, bandH);
      // Subtle stage-colored OutRun ground stripe tint
      ctx.save();
      ctx.globalAlpha = isAlt ? (pal.isLight ? 0.14 : 0.12) : (pal.isLight ? 0.06 : 0.04);
      ctx.fillStyle = groundTint;
      ctx.fillRect(0, bandTop, viewW, bandH);
      ctx.restore();
    }

    // Outer neon/accent road shoulder glow line + alternating rumble curbs
    var r1 = drawW1 * 0.16;
    var r2 = sw2 * 0.16;
    var curbCol = isAlt ? curbColor : curbWhite;
    drawPolygon(ctx, drawX1 - drawW1 - r1, drawY1, drawX1 - drawW1, drawY1, sx2 - sw2, sy2, sx2 - sw2 - r2, sy2, curbCol);
    drawPolygon(ctx, drawX1 + drawW1, drawY1, drawX1 + drawW1 + r1, drawY1, sx2 + sw2 + r2, sy2, sx2 + sw2, sy2, curbCol);

    // Asphalt road surface (alternating stripes for high-speed optical flow!)
    drawQuad(ctx, drawX1, drawY1, drawW1, sx2, sy2, sw2, isAlt ? roadLight : roadDark);

    // Crisp neon edge strips along road shoulders
    var e1 = Math.max(0.8, drawW1 * 0.025);
    var e2 = Math.max(0.5, sw2 * 0.025);
    drawPolygon(ctx, drawX1 - drawW1, drawY1, drawX1 - drawW1 + e1, drawY1, sx2 - sw2 + e2, sy2, sx2 - sw2, sy2, stageAccent);
    drawPolygon(ctx, drawX1 + drawW1 - e1, drawY1, drawX1 + drawW1, drawY1, sx2 + sw2, sy2, sx2 + sw2 - e2, sy2, stageAccent);

    // Dashed 3-lane highway dividers (on alternating stripes)
    if (isAlt) {
      var lw1 = Math.max(0.9, drawW1 * 0.024);
      var lw2 = Math.max(0.5, sw2 * 0.024);
      var laneOff1 = drawW1 * 0.333;
      var laneOff2 = sw2 * 0.333;
      drawQuad(ctx, drawX1 - laneOff1, drawY1, lw1, sx2 - laneOff2, sy2, lw2, laneColor);
      drawQuad(ctx, drawX1 + laneOff1, drawY1, lw1, sx2 + laneOff2, sy2, lw2, laneColor);
    }

    // Checkered Start/Checkpoint road line right at local segment 0!
    if (segIdx % STAGE_SEGMENTS === 0) {
      var tiles = 8;
      for (var t = 0; t < tiles; t++) {
        var fA = -1 + (t / tiles) * 2;
        var fB = -1 + ((t + 1) / tiles) * 2;
        var col = (t % 2 === 0) ? pal.brightFg : pal.darkerBg;
        drawPolygon(ctx,
          drawX1 + drawW1 * fA, drawY1,
          drawX1 + drawW1 * fB, drawY1,
          sx2 + sw2 * fB, sy2,
          sx2 + sw2 * fA, sy2,
          col);
      }
    }

    maxY = sy2;
  }

  // 5. Back-to-Front Painter Pass: Roadside Props, Neon Arches & Rival Cars!
  for (var p = projected.length - 1; p >= 0; p--) {
    var pr = projected[p];
    var segObj = pr.seg;
    var clipY = pr.clip;
    if (clipY <= 22) continue;

    // Roadside sprites
    if (segObj.sprites.length > 0) {
      for (var si = 0; si < segObj.sprites.length; si++) {
        var sp = segObj.sprites[si];
        var spriteScale = pr.w1 / 160; // normalized ~1.0 near player car
        if (spriteScale < 0.04) continue;
        var spX = pr.x1 + sp.side * pr.w1;
        var spY = pr.y1;
        var needsClip = spY > clipY;
        if (needsClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 22, viewW, Math.max(0, clipY - 22));
          ctx.clip();
        }
        drawRoadsideSprite(ctx, sp, spX, spY, pr.w1, spriteScale, state, pal, stageAccent);
        if (needsClip) ctx.restore();
      }
    }

    // Rival Pixel Cars on this segment
    var carsHere = segCars[pr.segIdx];
    if (carsHere && carsHere.length > 0) {
      for (var rc = 0; rc < carsHere.length; rc++) {
        var rcar = carsHere[rc];
        var cFrac = (rcar.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
        var cxPos = pr.x1 + (pr.x2 - pr.x1) * cFrac + rcar.x * (pr.w1 + (pr.w2 - pr.w1) * cFrac);
        var cyPos = pr.y1 + (pr.y2 - pr.y1) * cFrac;
        var cw = pr.w1 + (pr.w2 - pr.w1) * cFrac;
        var cScale = cw / 155;
        if (cScale < 0.05 || cScale > 2.2) continue;
        if (cyPos - 34 * cScale > clipY) continue;

        var carNeedsClip = cyPos > clipY;
        if (carNeedsClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 22, viewW, Math.max(0, clipY - 22));
          ctx.clip();
        }
        drawRivalCar(ctx, cxPos, cyPos, cScale, rcar, pal);
        if (carNeedsClip) ctx.restore();
      }
    }

    // Road Pickups (Turbo Orbs, Time Clocks) & Roadwork Barriers on this segment
    var itemsHere = segItems[pr.segIdx];
    if (itemsHere && itemsHere.length > 0) {
      for (var ri = 0; ri < itemsHere.length; ri++) {
        var rit = itemsHere[ri];
        var iFrac = (rit.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
        var ixPos = pr.x1 + (pr.x2 - pr.x1) * iFrac + rit.x * (pr.w1 + (pr.w2 - pr.w1) * iFrac);
        var iyPos = pr.y1 + (pr.y2 - pr.y1) * iFrac;
        var iw = pr.w1 + (pr.w2 - pr.w1) * iFrac;
        var iScale = iw / 155;
        if (iScale < 0.05 || iScale > 2.2) continue;
        if (iyPos - 28 * iScale > clipY) continue;

        var itemNeedsClip = iyPos > clipY;
        if (itemNeedsClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 22, viewW, Math.max(0, clipY - 22));
          ctx.clip();
        }
        drawRoadItem(ctx, ixPos, iyPos, iScale, rit, state, pal);
        if (itemNeedsClip) ctx.restore();
      }
    }
  }

  // 6. Turbo Overdrive Speed Lines (outer periphery so road & car stay crystal clear!)
  if (state.isTurbo) {
    ctx.save();
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = pal.isLight ? 0.36 : 0.38;
    ctx.lineWidth = 1.2;
    for (var sl2 = 0; sl2 < 12; sl2++) {
      var ang = (sl2 / 12) * Math.PI * 2 + state.time * 0.9;
      var innerR = 148 + (sl2 % 3) * 18;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, horizonY + 14 + Math.sin(ang) * (innerR * 0.54));
      ctx.lineTo(cx + Math.cos(ang) * 290, horizonY + 14 + Math.sin(ang) * 165);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Player Retro Pixel-Art Sports Car (Rear View!)
  var offRoadBounce = (Math.abs(state.playerX) > 1.14) ? (Math.sin(state.time * 48) * 1.8) : 0;
  var engineBounce = Math.sin(state.wheelPhase * 12) * (state.isTurbo ? 0.9 : 0.45);
  var carScreenX = cx + shakeX * 0.5;
  var carScreenY = roadBottom - 16 + offRoadBounce + engineBounce;
  drawPlayerCar(ctx, carScreenX, carScreenY, state, pal, stageAccent);

  // 8. Drift Sparks, Particles (anchored to car tires!) & Score Popups
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(carScreenX + pt.x), Math.round(carScreenY + pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(cx + pop.x) + 1, Math.round(horizonY + pop.y) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(cx + pop.x), Math.round(horizonY + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // 9. Cockpit Corner Telemetry (SPEED + TURBO BAR left, TIME + DIST/PASS right)
  drawHudTelemetry(ctx, viewW, state, pal, stageAccent);

  // Screen Impact Flash
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 4);
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, 22, viewW, WORLD_HEIGHT - 22);
    ctx.globalAlpha = 1;
  }

  // 10. Top HUD Bar (1:1 Repo Layout!)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : stageAccent;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("WAYLAND RACER", 24, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = stageAccent;
  ctx.fillText("STAGE " + (state.stageIdx + 1) + ": " + stage.name, viewW * 0.5, 14);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // 11. Non-Overlapping Banners & Dynamic Theme Toast
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 244, 47, "PLAYER 1 JOINED!", "A/D STEER • W GAS • S BRAKE • SPACE TURBO", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 106, 206, 40, "TIME UP!", "SCORE " + state.score + "  •  RESTARTING...", pal.brightRed, pal, 1);
  } else if (state.checkpointBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 214, 36, "CHECKPOINT! +15s", "STAGE " + (state.stageIdx + 1) + " • " + stage.name, pal.brightGreen, pal, Math.min(1, state.checkpointBannerTimer * 1.6));
  } else if (state.stageBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 204, 26, "STAGE " + (state.stageIdx + 1) + " • " + stage.name, "", stageAccent, pal, Math.min(1, state.stageBannerTimer * 1.6));
  }

  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 104 : ((state.checkpointBannerTimer > 0 || state.stageBannerTimer > 0) ? 90 : 50);
    drawBanner(ctx, viewW, toastY, 174, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // 12. Bottom Hint Bar + Attract Credit
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.80;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.globalAlpha = 1;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] STEER  [W/S] GAS/BRAKE  [SPACE/SHIFT] TURBO  [1-4] STAGE  [R] RESET  [M] SOUND  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  // Subtle CRT scanlines
  ctx.fillStyle = pal.isLight ? "rgba(0,0,0,0.020)" : "rgba(0,0,0,0.065)";
  for (var sl3 = 0; sl3 < WORLD_HEIGHT; sl3 += 4) ctx.fillRect(0, sl3, viewW, 1);
  ctx.restore();
}

// =============================================================================
// SCENERY & SPRITE HELPERS
// =============================================================================
function drawParallaxMountains(ctx, viewW, horizonY, offset, amp1, amp2, color, alpha, freq) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  var step = 12;
  for (var mx = 0; mx <= viewW + step; mx += step) {
    var sample = mx + offset;
    var h = 5 + Math.abs(Math.sin(sample * freq)) * amp1 + Math.abs(Math.cos(sample * freq * 2.15)) * amp2;
    ctx.lineTo(mx, Math.round(horizonY - h));
  }
  ctx.lineTo(viewW, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRoadsideSprite(ctx, sp, x, y, roadW, sc, state, pal, stageAccent) {
  if (sp.kind === "arch" || sp.kind === "checkpoint") {
    var isCP = sp.kind === "checkpoint";
    var halfSpan = roadW * 1.18;
    var archH = Math.max(6, (isCP ? 78 : 62) * sc);
    var colW = Math.max(1.5, (isCP ? 7 : 4.5) * sc);
    var beamH = Math.max(2, (isCP ? 14 : 6) * sc);
    var leftX = x - halfSpan;
    var rightX = x + halfSpan;
    var topY = y - archH;
    var pulse = 0.72 + 0.28 * Math.sin(state.time * (isCP ? 8 : 4));

    // Pillars
    ctx.fillStyle = pal.isLight ? pal.darkFg : pal.darkerBg;
    ctx.fillRect(leftX - colW * 0.5, topY, colW, archH);
    ctx.fillRect(rightX - colW * 0.5, topY, colW, archH);

    // Glowing neon strips on pillars
    ctx.fillStyle = isCP ? pal.brightGreen : stageAccent;
    ctx.globalAlpha = pulse;
    ctx.fillRect(leftX - colW * 0.18, topY, Math.max(1, colW * 0.36), archH);
    ctx.fillRect(rightX - colW * 0.18, topY, Math.max(1, colW * 0.36), archH);

    // Overhead gantry beam
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(leftX - colW * 0.5, topY, halfSpan * 2 + colW, beamH);
    ctx.strokeStyle = isCP ? pal.brightYellow : stageAccent;
    ctx.lineWidth = Math.max(1, 1.8 * sc);
    ctx.strokeRect(leftX - colW * 0.5, topY, halfSpan * 2 + colW, beamH);

    if (isCP && beamH >= 5) {
      ctx.font = "bold " + Math.max(5, Math.round(8 * sc)) + "px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.brightYellow;
      ctx.fillText("CHECKPOINT", x, topY + beamH * 0.74);
      ctx.textAlign = "left";
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "palm") {
    // Iconic synthwave neon palm silhouette!
    var h = 76 * sc;
    var trunkW = Math.max(1.8, 6.2 * sc);
    var bend = (sp.side < 0 ? 1 : -1) * 10 * sc;
    ctx.strokeStyle = pal.isLight ? pal.darkFg : pal.darkerBg;
    ctx.lineWidth = trunkW;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + bend * 0.6, y - h * 0.55, x + bend, y - h);
    ctx.stroke();

    // Rim neon highlight along trunk
    ctx.strokeStyle = sp.tint === 0 ? pal.brightMagenta : pal.brightCyan;
    ctx.lineWidth = Math.max(1.0, 1.8 * sc);
    ctx.beginPath();
    ctx.moveTo(x + (sp.side < 0 ? 1 : -1) * trunkW * 0.3, y);
    ctx.quadraticCurveTo(x + bend * 0.6, y - h * 0.55, x + bend, y - h);
    ctx.stroke();

    // Palm fronds
    var crownX = x + bend;
    var crownY = y - h;
    var frondCol = sp.tint === 0 ? pal.brightMagenta : pal.brightCyan;
    ctx.fillStyle = pal.isLight ? pal.darkFg : frondCol;
    var frondAngles = [-2.7, -2.1, -1.4, -0.7, 0.0, 0.55, 1.0];
    for (var f = 0; f < frondAngles.length; f++) {
      var a = frondAngles[f];
      var fl = (25 + (f % 2) * 7) * sc;
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.lineTo(crownX + Math.cos(a) * fl, crownY + Math.sin(a) * fl * 0.62 + 6 * sc);
      ctx.lineTo(crownX + Math.cos(a + 0.28) * fl * 0.68, crownY + Math.sin(a + 0.28) * fl * 0.48 + 4 * sc);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (sp.kind === "pine") {
    var ph = 52 * sc;
    var pw = 24 * sc;
    ctx.fillStyle = pal.isLight ? pal.darkFg : pal.darkerBg;
    ctx.fillRect(x - 2 * sc, y - ph * 0.28, 4 * sc, ph * 0.28);
    // 3 stacked crisp pixel pine tiers
    for (var tier = 0; tier < 3; tier++) {
      var ty = y - ph * (0.24 + tier * 0.24);
      var tw = pw * (1.0 - tier * 0.24);
      ctx.fillStyle = pal.isLight ? pal.darkFg : (tier === 2 ? pal.orange : pal.darkerBg);
      ctx.beginPath();
      ctx.moveTo(x, ty - ph * 0.32);
      ctx.lineTo(x + tw * 0.5, ty);
      ctx.lineTo(x - tw * 0.5, ty);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = Math.max(0.7, 1.0 * sc);
      ctx.stroke();
    }
    return;
  }

  if (sp.kind === "lamp") {
    var lh = 56 * sc;
    var armDir = sp.side < 0 ? 1 : -1;
    ctx.fillStyle = pal.isLight ? pal.darkFg : pal.muted;
    ctx.fillRect(x - 1.5 * sc, y - lh, Math.max(1.2, 3 * sc), lh);
    ctx.fillRect(x, y - lh, armDir * 14 * sc, Math.max(1.2, 2.5 * sc));
    // Glowing Tokyo Bay lamp head
    ctx.fillStyle = sp.tint === 0 ? pal.brightCyan : pal.brightMagenta;
    ctx.fillRect(x + armDir * 10 * sc - 2 * sc, y - lh + 1.5 * sc, 5 * sc, 3 * sc);
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(x + armDir * 12 * sc, y - lh + 3 * sc, 7 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "pylon") {
    var pyh = 54 * sc;
    var pyw = 10 * sc;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - pyw * 0.5, y - pyh, pyw, pyh);
    ctx.strokeStyle = pal.brightGreen;
    ctx.lineWidth = Math.max(0.8, 1.4 * sc);
    ctx.strokeRect(x - pyw * 0.5, y - pyh, pyw, pyh);
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(x - pyw * 0.22, y - pyh + 4 * sc, pyw * 0.44, 5 * sc);
    ctx.fillRect(x - pyw * 0.22, y - pyh * 0.5, pyw * 0.44, 5 * sc);
    return;
  }

  if (sp.kind === "chevron") {
    var ch = 22 * sc;
    var cw = 13 * sc;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - 1.5 * sc, y - ch * 0.4, 3 * sc, ch * 0.4);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - cw * 0.5, y - ch, cw, ch * 0.62);
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    if (sp.dir > 0) {
      ctx.moveTo(x - cw * 0.2, y - ch * 0.9);
      ctx.lineTo(x + cw * 0.3, y - ch * 0.69);
      ctx.lineTo(x - cw * 0.2, y - ch * 0.48);
    } else {
      ctx.moveTo(x + cw * 0.2, y - ch * 0.9);
      ctx.lineTo(x - cw * 0.3, y - ch * 0.69);
      ctx.lineTo(x + cw * 0.2, y - ch * 0.48);
    }
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (sp.kind === "sign") {
    // Milestone signposts: OMARCHY, HYPR, 60FPS, WAYLAND!
    var bw = 42 * sc;
    var bh = 16 * sc;
    var postH = 26 * sc;
    var bx = x - bw * 0.5;
    var by = y - postH - bh;
    // Twin posts
    ctx.fillStyle = pal.isLight ? pal.darkFg : pal.muted;
    ctx.fillRect(x - bw * 0.32, y - postH, Math.max(1, 2.5 * sc), postH);
    ctx.fillRect(x + bw * 0.32 - 2.5 * sc, y - postH, Math.max(1, 2.5 * sc), postH);
    // Board
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = stageAccent;
    ctx.lineWidth = Math.max(1, 1.5 * sc);
    ctx.strokeRect(bx, by, bw, bh);
    if (bh >= 6) {
      ctx.font = "bold " + Math.max(5, Math.round(7.5 * sc)) + "px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.brightFg;
      ctx.fillText(sp.label, x, by + bh * 0.72);
      ctx.textAlign = "left";
    }
  }
}

// =============================================================================
// RIVAL PIXEL SPORTS CARS
// =============================================================================
function drawRivalCar(ctx, x, y, sc, car, pal) {
  var w = 44 * sc;
  var h = 24 * sc;
  var col = palColor(pal, car.colorKey);
  var outline = pal.isLight ? pal.brightFg : pal.darkerBg;

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x - w * 0.56, y - 3 * sc, w * 1.12, 4 * sc);

  // Rear tires
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(x - w * 0.48, y - h * 0.34, w * 0.20, h * 0.36);
  ctx.fillRect(x + w * 0.28, y - h * 0.34, w * 0.20, h * 0.36);

  // Lower body
  ctx.fillStyle = col;
  ctx.fillRect(x - w * 0.46, y - h * 0.62, w * 0.92, h * 0.44);
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(0.8, 1.2 * sc);
  ctx.strokeRect(x - w * 0.46, y - h * 0.62, w * 0.92, h * 0.44);

  // Upper cabin & tinted rear glass
  var cabW = car.style === 2 ? w * 0.74 : w * 0.62;
  ctx.fillStyle = col;
  ctx.fillRect(x - cabW * 0.5, y - h * 0.98, cabW, h * 0.38);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(x - cabW * 0.40, y - h * 0.90, cabW * 0.80, h * 0.24);

  // Rear spoiler
  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(x - w * 0.42, y - h * 0.66, w * 0.84, Math.max(1, 2 * sc));

  // Glowing taillights
  ctx.fillStyle = pal.brightRed;
  ctx.fillRect(x - w * 0.40, y - h * 0.48, w * 0.18, h * 0.14);
  ctx.fillRect(x + w * 0.22, y - h * 0.48, w * 0.18, h * 0.14);
  // License plate
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(x - w * 0.09, y - h * 0.40, w * 0.18, h * 0.12);
}

// =============================================================================
// ROAD PICKUPS (TURBO ORBS & TIME CLOCKS) & NEON ROADWORK BARRIERS
// =============================================================================
function drawRoadItem(ctx, x, y, sc, item, state, pal) {
  if (item.kind === "turbo") {
    // Floating pulsing cyan Turbo Diamond Orb
    var bob = Math.sin(state.time * 7.0 + item.z * 0.01) * 3.5 * sc;
    var r = 11 * sc;
    var cy = y - 14 * sc + bob;
    // Ground glow shadow
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(x - r * 0.85, y - 2.6 * sc, r * 1.7, 3.0 * sc);
    // Outer glow aura
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(state.time * 10);
    ctx.beginPath();
    ctx.arc(x, cy, r * 1.35, 0, Math.PI * 2);
    ctx.fill();
    // Crisp diamond core
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.brightCyan;
    ctx.beginPath();
    ctx.moveTo(x, cy - r);
    ctx.lineTo(x + r * 0.82, cy);
    ctx.lineTo(x, cy + r);
    ctx.lineTo(x - r * 0.82, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.brightFg;
    ctx.beginPath();
    ctx.moveTo(x, cy - r * 0.48);
    ctx.lineTo(x + r * 0.36, cy);
    ctx.lineTo(x, cy + r * 0.48);
    ctx.lineTo(x - r * 0.36, cy);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (item.kind === "clock") {
    // Glowing Golden Bonus Time Clock (+4s)
    var cbob = Math.sin(state.time * 6.0 + item.z * 0.01) * 3.2 * sc;
    var cr = 10.5 * sc;
    var ccy = y - 14 * sc + cbob;
    ctx.fillStyle = pal.brightYellow;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(x - cr * 0.85, y - 2.6 * sc, cr * 1.7, 3.0 * sc);
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.arc(x, ccy, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = Math.max(1.2, 2.2 * sc);
    ctx.stroke();
    // Clock hands
    ctx.strokeStyle = pal.brightFg;
    ctx.lineWidth = Math.max(1, 1.6 * sc);
    ctx.beginPath();
    ctx.moveTo(x, ccy);
    ctx.lineTo(x, ccy - cr * 0.58);
    ctx.moveTo(x, ccy);
    ctx.lineTo(x + cr * 0.46, ccy + cr * 0.12);
    ctx.stroke();
    return;
  }

  // Striped Neon Roadwork Hazard Barrier
  var bw = 38 * sc;
  var bh = 16 * sc;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x - bw * 0.54, y - 2.5 * sc, bw * 1.08, 3.5 * sc);
  // Twin support legs
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(x - bw * 0.42, y - bh * 0.55, bw * 0.12, bh * 0.55);
  ctx.fillRect(x + bw * 0.30, y - bh * 0.55, bw * 0.12, bh * 0.55);
  // Caution board with orange/red hazard stripes
  var bx = x - bw * 0.5;
  var by = y - bh;
  ctx.fillStyle = pal.orange;
  ctx.fillRect(bx, by, bw, bh * 0.58);
  ctx.fillStyle = pal.darkerBg;
  var stripes = 4;
  for (var s = 0; s < stripes; s++) {
    ctx.fillRect(bx + (s + 0.15) * (bw / stripes), by, (bw / stripes) * 0.42, bh * 0.58);
  }
  ctx.strokeStyle = pal.brightRed;
  ctx.lineWidth = Math.max(0.8, 1.3 * sc);
  ctx.strokeRect(bx, by, bw, bh * 0.58);
  // Flashing beacon lamps on top corners
  var blink = Math.sin(state.time * 14 + item.z) > 0;
  ctx.fillStyle = blink ? pal.brightYellow : pal.brightRed;
  ctx.fillRect(x - bw * 0.42, by - 3.2 * sc, 4 * sc, 3.2 * sc);
  ctx.fillStyle = blink ? pal.brightRed : pal.brightYellow;
  ctx.fillRect(x + bw * 0.42 - 4 * sc, by - 3.2 * sc, 4 * sc, 3.2 * sc);
}

// =============================================================================
// PLAYER RETRO PIXEL-ART SPORTS CAR (REAR VIEW, LEANING, TREADS, BRAKES, TURBO!)
// =============================================================================
function drawPlayerCar(ctx, cx, baseY, state, pal, stageAccent) {
  var lean = state.steerVisual; // -1..+1
  var bodyShift = lean * 4.5;
  var roofShift = lean * 8.0;
  var outline = pal.isLight ? pal.brightFg : pal.darkerBg;
  var bodyMain = pal.brightRed;
  var bodyShade = pal.red;

  ctx.save();
  if (state.invulnTimer > 0) {
    ctx.globalAlpha = 0.58 + 0.35 * Math.sin(state.time * 28);
  }

  // Ground contact shadow
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.fillRect(Math.round(cx - 32 + bodyShift * 0.4), Math.round(baseY - 3), 64, 6);

  // Peeking front tire on the outside of a turn!
  if (Math.abs(lean) > 0.22) {
    ctx.fillStyle = pal.darkerBg;
    if (lean < 0) ctx.fillRect(Math.round(cx - 31 + bodyShift * 0.6), Math.round(baseY - 12), 6, 8);
    else ctx.fillRect(Math.round(cx + 25 + bodyShift * 0.6), Math.round(baseY - 12), 6, 8);
  }

  // Wide Rear Tires with Animated Scrolling Treads!
  var treadOff = Math.floor(state.wheelPhase * 6) % 4;
  var tireLx = Math.round(cx - 28 + bodyShift * 0.35);
  var tireRx = Math.round(cx + 15 + bodyShift * 0.35);
  var tireY = Math.round(baseY - 13);

  ctx.fillStyle = "#111218";
  ctx.fillRect(tireLx, tireY, 13, 13);
  ctx.fillRect(tireRx, tireY, 13, 13);
  ctx.fillStyle = pal.muted;
  for (var tr = 0; tr < 3; tr++) {
    var ty = tireY + ((tr * 4 + treadOff) % 11);
    ctx.fillRect(tireLx + 2, ty, 9, 1.5);
    ctx.fillRect(tireRx + 2, ty, 9, 1.5);
  }

  // Lower Rear Diffuser & Twin Exhaust Pipes
  var bx = Math.round(cx + bodyShift);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 21, Math.round(baseY - 10), 42, 7);
  ctx.fillStyle = pal.muted;
  ctx.fillRect(bx - 13, Math.round(baseY - 7), 5, 3);
  ctx.fillRect(bx + 8, Math.round(baseY - 7), 5, 3);

  // Animated Exhaust Flames (Blue/Cyan Turbo Overdrive Jets or Subtle Cruise Pulses!)
  if (state.isTurbo) {
    var flameL = 10 + (Math.floor(state.time * 40) % 7);
    // Outer electric blue glow
    ctx.fillStyle = pal.blue;
    ctx.fillRect(bx - 14, Math.round(baseY - 5), 7, flameL);
    ctx.fillRect(bx + 7, Math.round(baseY - 5), 7, flameL);
    // Mid bright cyan core
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(bx - 13, Math.round(baseY - 5), 5, Math.round(flameL * 0.78));
    ctx.fillRect(bx + 8, Math.round(baseY - 5), 5, Math.round(flameL * 0.78));
    // Hot white center
    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(bx - 12, Math.round(baseY - 5), 3, Math.round(flameL * 0.45));
    ctx.fillRect(bx + 9, Math.round(baseY - 5), 3, Math.round(flameL * 0.45));
  } else if (state.speed > CRUISE_SPEED * 0.9 && !state.isBraking && Math.floor(state.time * 24) % 2 === 0) {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(bx - 12, Math.round(baseY - 4), 3, 3);
    ctx.fillRect(bx + 9, Math.round(baseY - 4), 3, 3);
  }

  // Main Wide-Body Sports Car Chassis (Testarossa / OutRun Wedge!)
  ctx.fillStyle = bodyMain;
  ctx.beginPath();
  ctx.moveTo(bx - 27, Math.round(baseY - 9));
  ctx.lineTo(bx + 27, Math.round(baseY - 9));
  ctx.lineTo(bx + 24, Math.round(baseY - 20));
  ctx.lineTo(bx - 24, Math.round(baseY - 20));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Rear deck darker trim band + side louvers
  ctx.fillStyle = bodyShade;
  ctx.fillRect(bx - 25, Math.round(baseY - 13), 50, 3);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 23, Math.round(baseY - 17), 46, 5);

  // Sloped Cabin & Tinted Rear Windshield (shifts slightly further with roofShift!)
  var rx = Math.round(cx + roofShift);
  ctx.fillStyle = bodyMain;
  ctx.beginPath();
  ctx.moveTo(bx - 19, Math.round(baseY - 20));
  ctx.lineTo(bx + 19, Math.round(baseY - 20));
  ctx.lineTo(rx + 13, Math.round(baseY - 29));
  ctx.lineTo(rx - 13, Math.round(baseY - 29));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Rear Glass with Cyan Synthwave Reflection
  ctx.fillStyle = pal.darkerBg;
  ctx.beginPath();
  ctx.moveTo(bx - 14, Math.round(baseY - 20));
  ctx.lineTo(bx + 14, Math.round(baseY - 20));
  ctx.lineTo(rx + 10, Math.round(baseY - 27));
  ctx.lineTo(rx - 10, Math.round(baseY - 27));
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.brightCyan;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(rx - 7, Math.round(baseY - 25), 5, 2);
  ctx.fillRect(rx - 4, Math.round(baseY - 23), 7, 1.5);
  ctx.globalAlpha = 1;

  // Wide Rear Wing Spoiler with Accent Edge
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 19, Math.round(baseY - 21), 2, 3);
  ctx.fillRect(bx + 17, Math.round(baseY - 21), 2, 3);
  ctx.fillStyle = bodyMain;
  ctx.fillRect(bx - 24, Math.round(baseY - 22), 48, 3);
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : stageAccent;
  ctx.fillRect(bx - 24, Math.round(baseY - 22), 48, 1);

  // Taillights & Glowing Red Brake Lights!
  var brakeCol = state.isBraking ? "#ff2a4b" : pal.brightRed;
  ctx.fillStyle = brakeCol;
  ctx.fillRect(bx - 22, Math.round(baseY - 16), 9, 3.5);
  ctx.fillRect(bx + 13, Math.round(baseY - 16), 9, 3.5);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(bx - 12, Math.round(baseY - 16), 3, 3.5);
  ctx.fillRect(bx + 9, Math.round(baseY - 16), 3, 3.5);

  if (state.isBraking) {
    // Intense red brake light bloom!
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = pal.brightRed;
    ctx.beginPath();
    ctx.arc(bx - 17, Math.round(baseY - 14.5), 9, 0, Math.PI * 2);
    ctx.arc(bx + 17, Math.round(baseY - 14.5), 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.brightFg;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx - 20, Math.round(baseY - 15.5), 5, 1.5);
    ctx.fillRect(bx + 15, Math.round(baseY - 15.5), 5, 1.5);
    ctx.restore();
  }

  // Omarchy Mini License Plate
  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(bx - 6, Math.round(baseY - 16), 12, 4);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(bx - 4, Math.round(baseY - 15), 8, 2);

  // Invulnerability ring shimmer
  if (state.invulnTimer > 0) {
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(bx, Math.round(baseY - 14), 32, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// =============================================================================
// COCKPIT TELEMETRY & BANNERS
// =============================================================================
function drawHudTelemetry(ctx, viewW, state, pal, stageAccent) {
  var kmh = Math.round(state.speed / KMH_SCALE);
  var y1 = WORLD_HEIGHT - 33;
  var y2 = WORLD_HEIGHT - 21;

  // Compact translucent backing pills for razor-sharp readability over road/curbs
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.84 : 0.72;
  ctx.fillRect(6, y1 - 9, 102, 26);
  ctx.fillRect(viewW - 108, y1 - 9, 102, 26);
  ctx.globalAlpha = 1;

  // Left: Speedometer + Turbo Overdrive Meter
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : (kmh >= 270 ? pal.brightYellow : pal.brightFg);
  ctx.fillText((kmh < 100 ? " " : "") + kmh + " KM/H", 11, y1);
  if (state.isTurbo) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText("OVERDRIVE!", 60, y1);
  }

  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText("TURBO", 11, y2);
  var barX = 39;
  var barW = 63;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(barX, y2 - 6, barW, 6);
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : (state.turbo >= 12 ? stageAccent : pal.muted);
  ctx.fillRect(barX + 1, y2 - 5, Math.round((barW - 2) * (state.turbo / 100)), 4);
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(barX, y2 - 6, barW, 6);

  // Right: Countdown Clock + Distance / Near Misses
  ctx.textAlign = "right";
  var secLeft = Math.ceil(state.timeLeft);
  var urgent = secLeft <= 10 && Math.floor(state.time * 6) % 2 === 0;
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = secLeft <= 10 ? (urgent ? pal.brightRed : pal.brightYellow) : pal.brightGreen;
  ctx.fillText("TIME " + (secLeft < 10 ? "0" : "") + secLeft + "s", viewW - 11, y1);

  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText(state.distKm.toFixed(1) + "KM • MISS " + state.nearMisses, viewW - 11, y2);
  ctx.textAlign = "left";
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
