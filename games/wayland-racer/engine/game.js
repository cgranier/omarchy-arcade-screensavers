.pragma library
.import "mechanics.js" as Mechanics
.import "courses.js" as Courses
.import "traffic.js" as Traffic
.import "vehicle.js" as Vehicle
.import "visuals.js" as Visuals

// =============================================================================
// WAYLAND RACER 2.0 — Thin 2.5D OutRun Coordinator, Auto-AI & Cockpit HUD
// =============================================================================

var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;
var SEGMENT_LENGTH = Mechanics.SEGMENT_LENGTH;
var STAGE_SEGMENTS = Mechanics.STAGE_SEGMENTS;
var PLAYER_Z_OFFSET = Mechanics.PLAYER_Z_OFFSET;
var KMH_SCALE = Mechanics.KMH_SCALE;
var LANES = Mechanics.LANES;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A",
  "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startStage = Math.max(0, Number(opts.initialStage || 0)) % Courses.STAGES.length;
  var seed = Number(opts.seed || opts.initialSeed || 0) || 202607;
  var segments = Courses.buildTrack(seed);
  var trackLength = segments.length * SEGMENT_LENGTH;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Mechanics.makeRng(seed),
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
    speed: Mechanics.BALANCE.cruiseSpeed * 0.72,
    wheelPhase: 0,
    skyOffset: 0,
    pitchSmooth: 0,
    turbo: 65,
    isTurbo: false,
    turboBurstTimer: 0,
    isBraking: false,
    isDrifting: false,
    driftCharge: 0,
    driftTime: 0,
    driftDir: 0,
    driftCooldown: 0,
    _driftSparkAcc: 0,
    _offroadSparkAcc: 0,
    slipstream: 0,
    draftTarget: null,
    lastForkChoice: "scenic",
    _forkExpressScore: 0,
    _forkScenicScore: 0,
    invulnTimer: 0.7,
    timeLeft: Mechanics.BALANCE.startTimeSec,
    phase: "playing", // "playing" | "gameover"
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    nearMisses: 0,
    passes: 0,
    streak: 0,
    maxStreak: 0,
    rivalsDefeated: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    stageBannerTimer: 1.55,
    checkpointBannerTimer: 0,
    checkpointRouteText: "",
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMag: 0,
    newRecordEvent: null,
    sfxQueue: [],
    _sfxLast: {},
    telemetry: Mechanics.createTelemetry(),
    cars: [],
    items: [],
    rival: null,
    particles: [],
    popups: [],
    stars: [],
    aiTargetLane: 1,
    aiLaneTimer: 0,
    aiTurboOn: false,
    input: {
      left: false, right: false, up: false, down: false, turbo: false,
      pointerActive: false, pointerPressed: false, pointerX: 0.5
    }
  };

  for (var i = 0; i < 64; i++) {
    state.stars.push({
      x: ((i * 89 + 19) % 100) / 100,
      y: ((i * 41 + 11) % 44) / 100,
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.65
    });
  }

  Traffic.spawnInitialTraffic(state);
  Traffic.spawnStageRival(state, startStage);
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
    Mechanics.triggerFlash(state, "accent", 0.045);
  }
}

function clearInputs(state) { Vehicle.clearInputs(state); }
function setInput(state, name, active) { Vehicle.setInput(state, name, active); }
function setPointer(state, normX, normY, active, pressed) { Vehicle.setPointer(state, normX, normY, active, pressed); }

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  Vehicle.clearInputs(state);
  state.dropInBannerTimer = 1.75;
  state.stageBannerTimer = 0;
  state.checkpointBannerTimer = 0;
  state.invulnTimer = 1.6;
  state.timeLeft = Math.max(state.timeLeft, Mechanics.BALANCE.startTimeSec);
  state.turbo = Math.max(state.turbo, 65);
  Mechanics.triggerHitstop(state, 0.045);
  Mechanics.triggerFlash(state, "brightCyan", 0.06);
  Mechanics.emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  Vehicle.clearInputs(state);
  Mechanics.spawnPopup(state, 0, -24, "AUTO-AI ENGAGED", "accent");
}

function restartGame(state) {
  state.rng = Mechanics.makeRng(state.seed || 202607);
  state.time = 0;
  state._smoothDt = 0;
  state.score = 0;
  state.nearMisses = 0;
  state.passes = 0;
  state.streak = 0;
  state.maxStreak = 0;
  state.rivalsDefeated = 0;
  state.distKm = 0;
  state.laps = 0;
  state.timeLeft = Mechanics.BALANCE.startTimeSec;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.playerX = 0;
  state.steerVel = 0;
  state.steerVisual = 0;
  state.speed = Mechanics.BALANCE.cruiseSpeed * 0.72;
  state.wheelPhase = 0;
  state.skyOffset = 0;
  state.pitchSmooth = 0;
  state.turbo = 65;
  state.isTurbo = false;
  state.turboBurstTimer = 0;
  state.isBraking = false;
  state.isDrifting = false;
  state.driftCharge = 0;
  state.driftTime = 0;
  state.driftDir = 0;
  state.driftCooldown = 0;
  state._driftSparkAcc = 0;
  state._offroadSparkAcc = 0;
  state.slipstream = 0;
  state.draftTarget = null;
  state.lastForkChoice = "scenic";
  state._forkExpressScore = 0;
  state._forkScenicScore = 0;
  state.invulnTimer = 0.7;
  state.stageIdx = 0;
  state.lastStageIdx = 0;
  state.position = SEGMENT_LENGTH * 6;
  state.stageBannerTimer = 1.55;
  state.checkpointBannerTimer = 0;
  state.checkpointRouteText = "";
  state.hitstopTimer = 0;
  state.impactFlashTimer = 0;
  state.shakeTime = 0;
  state.sfxQueue = [];
  state._sfxLast = {};
  state.telemetry = Mechanics.createTelemetry();
  state.particles = [];
  state.popups = [];
  Traffic.spawnInitialTraffic(state);
  Traffic.spawnStageRival(state, 0);
}

function jumpToStage(state, idx) {
  var st = ((Number(idx || 0) % Courses.STAGES.length) + Courses.STAGES.length) % Courses.STAGES.length;
  state.stageIdx = st;
  state.lastStageIdx = st;
  state.position = st * STAGE_SEGMENTS * SEGMENT_LENGTH + SEGMENT_LENGTH * 6;
  state.playerX = 0;
  state.steerVel = 0;
  state.slipstream = 0;
  state.draftTarget = null;
  state.timeLeft = Math.max(state.timeLeft, 42.0);
  state.stageBannerTimer = 1.55;
  state.checkpointBannerTimer = 0;
  state.phase = "playing";
  Traffic.spawnInitialTraffic(state);
  Traffic.spawnStageRival(state, st);
}

function nextStage(state) {
  jumpToStage(state, (state.stageIdx + 1) % Courses.STAGES.length);
  Mechanics.emitSfx(state, "levelup");
}

function generateRandom(state, seed) {
  state.seed = (seed && seed > 0) ? Number(seed) : (((state.seed || 202607) + 7919) % 999983 + 17);
  state.rng = Mechanics.makeRng(state.seed);
  state.segments = Courses.buildTrack(state.seed);
  state.trackLength = state.segments.length * SEGMENT_LENGTH;
  jumpToStage(state, (state.stageIdx + 1) % Courses.STAGES.length);
  Mechanics.emitSfx(state, "levelup");
}

// =============================================================================
// SMART OUTRUN AUTO-AI (Drafts, Dodges Signal Changers, Overtakes Rivals)
// =============================================================================
function computeAutoAI(state, seg, dt) {
  var totalSegs = state.segments.length;
  var baseIdx = Math.floor(state.position / SEGMENT_LENGTH) % totalSegs;
  var playerWorldZ = Mechanics.wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);

  var curveAhead = 0;
  for (var c = 0; c < 18; c++) {
    curveAhead += state.segments[(baseIdx + c) % totalSegs].curve;
  }
  curveAhead /= 18;

  var laneScores = [0, 0, 0];
  var nearestInMyLane = 99999;
  var forkInfo = Courses.getForkInfo(baseIdx);

  // Never cut across an occupied center lane when an obstacle is close
  var centerBusy = false;
  for (var ci = 0; ci < state.cars.length; ci++) {
    var cc = state.cars[ci];
    var cd = Mechanics.forwardDist(playerWorldZ, cc.z, state.trackLength);
    if (cd < SEGMENT_LENGTH * 26 && Math.abs(cc.x) < 0.36) centerBusy = true;
  }
  for (var bi = 0; bi < state.items.length; bi++) {
    var bit = state.items[bi];
    if (bit.kind !== "barrier" || bit.consumed) continue;
    var bd = Mechanics.forwardDist(playerWorldZ, bit.z, state.trackLength);
    if (bd < SEGMENT_LENGTH * 26 && Math.abs(bit.x) < 0.36) centerBusy = true;
  }

  for (var li = 0; li < 3; li++) {
    var lx = LANES[li];
    laneScores[li] -= Math.abs(lx - state.playerX) * 0.28;
    if (centerBusy && ((state.playerX < -0.18 && li === 2) || (state.playerX > 0.18 && li === 0))) {
      laneScores[li] -= 45.0;
    }
    if (forkInfo.active && li === 2) laneScores[li] += 2.6; // Go for Express route when safe!
    if (curveAhead > 1.1 && li === 2) laneScores[li] += 0.58;
    if (curveAhead < -1.1 && li === 0) laneScores[li] += 0.58;
    if (Math.abs(curveAhead) <= 1.1 && li === 1) laneScores[li] += 0.26;

    // Score traffic cars (including telegraphed destination lanes!)
    for (var i = 0; i < state.cars.length; i++) {
      var car = state.cars[i];
      var d = Mechanics.forwardDist(playerWorldZ, car.z, state.trackLength);
      if (d > SEGMENT_LENGTH * 52) continue;
      var checkX = car.x;
      if ((car.signalTimer > 0 || car.changing) && car.targetLane !== undefined) {
        checkX = LANES[car.targetLane];
      }
      var latDiff = Math.min(Math.abs(car.x - lx), Math.abs(checkX - lx));
      if (latDiff < 0.48) {
        var proximity = Math.max(0.15, 1.0 - d / (SEGMENT_LENGTH * 52));
        laneScores[li] -= (5.5 + proximity * proximity * 36.0);
        if (Math.min(Math.abs(car.x - state.playerX), Math.abs(checkX - state.playerX)) < 0.44 && d < nearestInMyLane) {
          nearestInMyLane = d;
        }
      }
    }

    // Score rival car (avoid rear-ending when overtaking!)
    if (state.rival && state.rival.active && !state.rival.defeated) {
      var rd = Mechanics.forwardDist(playerWorldZ, state.rival.z, state.trackLength);
      if (rd < SEGMENT_LENGTH * 32) {
        if (Math.abs(state.rival.x - lx) < 0.48) {
          var rProx = Math.max(0.15, 1.0 - rd / (SEGMENT_LENGTH * 32));
          laneScores[li] -= (5.0 + rProx * rProx * 30.0);
          if (Math.abs(state.rival.x - state.playerX) < 0.44 && rd < nearestInMyLane) nearestInMyLane = rd;
        }
      }
    }

    // Road items: avoid barriers, seek pickups
    for (var ii = 0; ii < state.items.length; ii++) {
      var it = state.items[ii];
      if (it.consumed) continue;
      var di = Mechanics.forwardDist(playerWorldZ, it.z, state.trackLength);
      if (di > SEGMENT_LENGTH * 54) continue;
      if (Math.abs(it.x - lx) < 0.48) {
        var iProx = Math.max(0.15, 1.0 - di / (SEGMENT_LENGTH * 54));
        if (it.kind === "barrier") {
          laneScores[li] -= (9.0 + iProx * iProx * 48.0);
          if (Math.abs(it.x - state.playerX) < 0.46 && di < nearestInMyLane) nearestInMyLane = di;
        } else {
          laneScores[li] += (1.4 + iProx * 2.6);
        }
      }
    }
  }

  state.aiLaneTimer -= dt;
  var bestLane = state.aiTargetLane;
  var bestScore = laneScores[bestLane] + 0.16;
  for (var lj = 0; lj < 3; lj++) {
    if (laneScores[lj] > bestScore) { bestScore = laneScores[lj]; bestLane = lj; }
  }
  if (bestLane !== state.aiTargetLane && (state.aiLaneTimer <= 0 || nearestInMyLane < SEGMENT_LENGTH * 24)) {
    state.aiTargetLane = bestLane;
    state.aiLaneTimer = 0.16;
  }

  var targetX = LANES[state.aiTargetLane];
  var speedRatio = state.speed / Mechanics.BALANCE.topSpeed;
  var centComp = (seg.curve * Mechanics.BALANCE.centrifugalStrength * speedRatio * speedRatio) / Mechanics.BALANCE.steerSpeed;
  var dx = targetX - state.playerX;
  var steer = Mechanics.clamp(dx * 3.4 + centComp, -1, 1);

  var clearAhead = nearestInMyLane > SEGMENT_LENGTH * 26;
  if (!state.aiTurboOn && state.turbo > 55 && Math.abs(curveAhead) < 1.4 && clearAhead) {
    state.aiTurboOn = true;
    state.turboBurstTimer = 0.35;
  } else if (state.aiTurboOn && (state.turbo < 14 || Math.abs(curveAhead) > 2.4 || !clearAhead)) {
    state.aiTurboOn = false;
  }

  return {
    steer: steer,
    gas: nearestInMyLane > SEGMENT_LENGTH * 8,
    brake: nearestInMyLane < SEGMENT_LENGTH * 5.5,
    turbo: state.aiTurboOn
  };
}

// =============================================================================
// SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var clampedDt = Math.max(0.001, Math.min(rawDt, 0.035));
  // Smooth frame-time micro-jitter from Wayland compositors without affecting constant-dt determinism
  if (!state._smoothDt || Math.abs(clampedDt - state._smoothDt) < 0.0005) {
    state._smoothDt = clampedDt;
  } else {
    state._smoothDt += (clampedDt - state._smoothDt) * 0.35;
  }
  var dt = state._smoothDt;
  state.time += dt;

  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.checkpointBannerTimer > 0) state.checkpointBannerTimer = Math.max(0, state.checkpointBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  if (state.turboBurstTimer > 0) state.turboBurstTimer = Math.max(0, state.turboBurstTimer - dt);

  Mechanics.updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    state.speed = Math.max(0, state.speed - 5200 * dt);
    state.position = Mechanics.wrapZ(state.position + state.speed * dt, state.trackLength);
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  var totalSegs = state.segments.length;
  var playerWorldZ = Mechanics.wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);
  var playerSegIdx = Math.floor(playerWorldZ / SEGMENT_LENGTH) % totalSegs;
  var seg = state.segments[playerSegIdx];

  // Accumulate fork route commitment across the core fork corridor (dodge-tolerant!)
  var forkInf = Courses.getForkInfo(playerSegIdx);
  if (forkInf.active && forkInf.progress >= 0.18 && forkInf.progress <= 0.85) {
    if (state.playerX > 0.04) state._forkExpressScore = (state._forkExpressScore || 0) + dt;
    else state._forkScenicScore = (state._forkScenicScore || 0) + dt;
    state.lastForkChoice = (state._forkExpressScore >= state._forkScenicScore) ? "express" : "scenic";
  }

  // Step Player Vehicle (manual or Auto-AI)
  var controls = null;
  if (!state.manualMode) {
    controls = computeAutoAI(state, seg, dt);
  }
  Vehicle.stepVehicle(state, dt, seg, controls);

  // Advance track position & check stage checkpoints
  var dPos = state.speed * dt;
  var prevStage = Math.floor(state.position / (STAGE_SEGMENTS * SEGMENT_LENGTH)) % Courses.STAGES.length;
  state.position = Mechanics.wrapZ(state.position + dPos, state.trackLength);
  var newStage = Math.floor(state.position / (STAGE_SEGMENTS * SEGMENT_LENGTH)) % Courses.STAGES.length;

  state.skyOffset += seg.curve * (dPos / SEGMENT_LENGTH) * 2.2;
  state.wheelPhase += (dPos / SEGMENT_LENGTH) * 1.45;
  state.distKm += (state.speed / KMH_SCALE) * (dt / 3600);

  var slope = (seg.y2 - seg.y1) / SEGMENT_LENGTH;
  state.pitchSmooth += (slope - state.pitchSmooth) * Math.min(1, 6 * dt);

  var kmh = state.speed / KMH_SCALE;
  state.score += Math.round((kmh * 0.38 + (state.isTurbo ? 95 : 0) + (state.slipstream > 0.25 ? 45 : 0)) * dt);

  // Stage transition / Checkpoint + Fork Bonus!
  if (newStage !== prevStage) {
    state.stageIdx = newStage;
    state.lastStageIdx = newStage;
    if (newStage === 0) state.laps++;
    var isExpress = state.lastForkChoice === "express";
    state._forkExpressScore = 0;
    state._forkScenicScore = 0;
    var timeAdd = Mechanics.BALANCE.checkpointTimeAdd + (isExpress ? 2.2 : 0);
    var bonusPts = isExpress ? 700 : 500;
    state.timeLeft = Math.min(Mechanics.BALANCE.maxTimeSec, state.timeLeft + timeAdd);
    state.turbo = Math.min(100, state.turbo + Mechanics.BALANCE.checkpointTurboAdd + (isExpress ? 12 : 0));
    state.score += bonusPts;
    state.checkpointBannerTimer = 2.1;
    state.stageBannerTimer = 0;
    state.checkpointRouteText = isExpress
      ? ("EXPRESS ROUTE! +" + timeAdd.toFixed(1) + "s +" + bonusPts)
      : ("SCENIC ROUTE • +" + timeAdd.toFixed(1) + "s +" + bonusPts);
    if (state.telemetry) {
      state.telemetry.checkpointsCrossed++;
      if (isExpress) state.telemetry.expressForks++;
      else state.telemetry.scenicForks++;
    }
    Mechanics.triggerFlash(state, isExpress ? "brightMagenta" : "brightGreen", 0.06);
    Mechanics.emitSfx(state, "levelup");
    Traffic.spawnStageRival(state, newStage);
  }

  // Countdown clock (never times out in Attract Mode!)
  if (state.manualMode) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.phase = "gameover";
      state.phaseTimer = 0;
      Mechanics.emitSfx(state, "gameover");
      return;
    }
  } else {
    state.timeLeft = Math.max(18.0, state.timeLeft - dt);
  }

  // Update Traffic, Stage Rival, Slipstream, Pickups & Barriers
  Traffic.updateTrafficAndItems(state, dt, seg);

  if (state.streak > (state.maxStreak || 0)) state.maxStreak = state.streak;
  Mechanics.recordTelemetry(state);

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

// =============================================================================
// RENDERER & COCKPIT HUD (Zero hardcoded colors, zero ctx.ellipse/roundRect)
// =============================================================================
function drawHudTelemetry(ctx, viewW, state, pal, stageAccent) {
  var kmh = Math.round(state.speed / KMH_SCALE);
  var y1 = WORLD_HEIGHT - 33;
  var y2 = WORLD_HEIGHT - 21;
  var rank = Mechanics.getRankInfo(state.streak);

  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.74;
  ctx.fillRect(6, y1 - 9, 108, 26);
  ctx.fillRect(viewW - 114, y1 - 9, 108, 26);
  ctx.globalAlpha = 1;

  // Left: Speedometer + Turbo Overdrive Bar + DRAFT/DRIFT tag
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : (kmh >= 280 ? pal.brightYellow : pal.brightFg);
  ctx.fillText((kmh < 100 ? " " : "") + kmh + " KM/H", 11, y1);
  if (state.isTurbo) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText("OVERDRIVE!", 60, y1);
  } else if (state.slipstream > 0.25) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText("DRAFTING!", 62, y1);
  } else if (state.isDrifting) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("APEX DRIFT", 60, y1);
  }

  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText("TURBO", 11, y2);
  var barX = 39;
  var barW = 68;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(barX, y2 - 6, barW, 6);
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : (state.turbo >= 12 ? stageAccent : pal.muted);
  ctx.fillRect(barX + 1, y2 - 5, Math.round((barW - 2) * (state.turbo / 100)), 4);
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(barX, y2 - 6, barW, 6);

  // Right: Countdown Clock + Distance / Near Misses / Rank
  ctx.textAlign = "right";
  var secLeft = Math.ceil(state.timeLeft);
  var urgent = secLeft <= 10 && Math.floor(state.time * 6) % 2 === 0;
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = secLeft <= 10 ? (urgent ? pal.brightRed : pal.brightYellow) : pal.brightGreen;
  ctx.fillText("TIME " + (secLeft < 10 ? "0" : "") + secLeft + "s", viewW - 11, y1);

  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = Mechanics.palColor(pal, rank.color);
  ctx.fillText(state.distKm.toFixed(1) + "KM • MISS " + state.nearMisses + (state.streak >= 2 ? (" • " + rank.grade) : ""), viewW - 11, y2);
  ctx.textAlign = "left";
}

function drawRivalHud(ctx, viewW, state, pal) {
  if (!state.rival || !state.rival.active) return;
  if (state.dropInBannerTimer > 0 || state.checkpointBannerTimer > 0 || state.stageBannerTimer > 0) return;

  var boxW = 148;
  var bx = Math.round((viewW - boxW) * 0.5);
  var by = 26;
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.84;
  ctx.fillRect(bx, by, boxW, 13);
  ctx.globalAlpha = 1;

  if (state.rival.defeated) {
    ctx.strokeStyle = pal.brightGreen;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, 12);
    ctx.font = "bold 6.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.brightGreen;
    ctx.fillText("RIVAL " + state.rival.name + " DEFEATED ✓", viewW * 0.5, by + 9);
    ctx.textAlign = "left";
    return;
  }

  var pZ = Mechanics.wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength);
  var distSegs = Mechanics.forwardDist(pZ, state.rival.z, state.trackLength) / SEGMENT_LENGTH;
  if (distSegs > 260) return;
  var meters = Math.max(5, Math.round(distSegs * 4));
  var rCol = Mechanics.palColor(pal, state.rival.colorKey || "brightMagenta");
  ctx.strokeStyle = rCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, 12);
  ctx.font = "bold 6.5px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = rCol;
  ctx.fillText("RIVAL: " + state.rival.name + "  •  " + meters + "m AHEAD", viewW * 0.5, by + 9);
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
  var cx = viewW * 0.5;
  var stage = Courses.getStage(state.stageIdx);
  var stageAccent = Mechanics.palColor(pal, stage.accentKey);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? Math.sin(state.time * 95) * state.shakeMag : 0;
  var shakeY = state.shakeTime > 0 ? Math.cos(state.time * 112) * state.shakeMag * 0.75 : 0;
  var horizonY = Mechanics.clamp(114 - state.pitchSmooth * 24 + shakeY, 92, 130);
  var roadBottom = WORLD_HEIGHT - Mechanics.BOT_BAR_H;

  // 1. OutRun World (Sky, 4 Skylines, O-Maze Sun, Road, Tunnels, Forks, Scenery, Traffic, Rival, Items)
  Visuals.renderWorld(ctx, viewW, cx, horizonY, roadBottom, shakeX, state, stage, pal);

  // 2. Player Pixel-Art Sports Car (Rear View + Slipstream & Turbo Jets)
  var pSegIdx = Math.floor(Mechanics.wrapZ(state.position + PLAYER_Z_OFFSET, state.trackLength) / SEGMENT_LENGTH) % state.segments.length;
  var fFac = state.segments[pSegIdx].forkFactor || 0;
  var offRoad = Math.abs(state.playerX) > (1.14 + fFac * 0.36);
  var offRoadBounce = offRoad ? (Math.sin(state.time * 48) * 1.8) : 0;
  var engineBounce = Math.sin(state.wheelPhase * 12) * (state.isTurbo ? 0.9 : 0.45);
  var carScreenX = cx + shakeX * 0.5;
  var carScreenY = roadBottom - 16 + offRoadBounce + engineBounce;
  Vehicle.renderPlayerCar(ctx, carScreenX, carScreenY, state, pal, stageAccent);

  // 3. Drift Sparks, Particles & Score Popups
  Mechanics.renderEffects(ctx, cx, horizonY, carScreenX, carScreenY, state, pal);

  // 4. Cockpit Corner Telemetry & Rival Chase Pill
  drawHudTelemetry(ctx, viewW, state, pal, stageAccent);
  drawRivalHud(ctx, viewW, state, pal);

  // Screen Impact Flash
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 3.8);
    ctx.fillStyle = Mechanics.palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, Mechanics.TOP_BAR_H, viewW, WORLD_HEIGHT - Mechanics.TOP_BAR_H);
    ctx.globalAlpha = 1;
  }

  // 5. Top HUD Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, Mechanics.TOP_BAR_H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.isTurbo ? pal.brightCyan : stageAccent;
  ctx.fillRect(0, Mechanics.TOP_BAR_H - 1, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 8.5px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("WAYLAND RACER", 23, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 7.5px monospace";
  ctx.fillStyle = stageAccent;
  ctx.fillText("STAGE " + (state.stageIdx + 1) + ": " + stage.name + (state.laps > 0 ? (" L" + (state.laps + 1)) : ""), viewW * 0.5, 14);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // 6. Banners & Theme Toast
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 246, 47, "PLAYER 1 JOINED!", "A/D STEER • W GAS • S BRAKE • SPACE TURBO", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 106, 212, 42, "TIME UP!", "SCORE " + state.score + "  •  RIVALS " + state.rivalsDefeated + "  •  RESTARTING...", pal.brightRed, pal, 1);
  } else if (state.checkpointBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 224, 36, "CHECKPOINT! " + stage.name, state.checkpointRouteText, pal.brightGreen, pal, Math.min(1, state.checkpointBannerTimer * 1.6));
  } else if (state.stageBannerTimer > 0) {
    drawBanner(ctx, viewW, 44, 212, 32, "STAGE " + (state.stageIdx + 1) + " • " + stage.name, stage.subtitle, stageAccent, pal, Math.min(1, state.stageBannerTimer * 1.6));
  }

  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 104 : ((state.checkpointBannerTimer > 0 || state.stageBannerTimer > 0) ? 90 : 50);
    drawBanner(ctx, viewW, toastY, 174, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // 7. Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.80;
  ctx.fillRect(0, WORLD_HEIGHT - Mechanics.BOT_BAR_H, viewW, Mechanics.BOT_BAR_H);
  ctx.globalAlpha = 1;
  ctx.font = viewW < 460 ? "bold 6px monospace" : "bold 6.5px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] STEER  [W/S] GAS/BRAKE  [SPACE/SHIFT] TURBO  [1-4] STAGE  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  // Theme-adaptive subtle CRT scanlines (zero hardcoded rgba!)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.022 : 0.065;
  for (var sl3 = 0; sl3 < WORLD_HEIGHT; sl3 += 6) ctx.fillRect(0, sl3, viewW, 1);
  ctx.globalAlpha = 1;
  ctx.restore();
}
