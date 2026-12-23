.pragma library
.import "mechanics.js" as Mechanics
.import "biomes.js" as Biomes
.import "squadrons.js" as Squadrons
.import "jet.js" as Jet
.import "bosses.js" as Bosses

// =============================================================================
// KERNEL FLIGHT 2.0 — Thin 2.5D Dual-Host Coordinator, Autopilot & Cockpit HUD
// =============================================================================

var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A",
  "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var seed = Number(opts.seed || 0) || 424291;
  var startSec = Math.max(0, Number(opts.initialStage || 0)) % Biomes.SECTORS.length;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Mechanics.makeRng(seed),
    time: 0,
    dist: 0,
    sectorIdx: startSec,
    loopCount: 0,
    sectorTimer: 0,
    bossPending: false,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    sectorBannerTimer: 1.65,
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
    ringsCleared: 0,
    dronesDown: 0,
    streak: 0,
    maxStreak: 0,
    streakTimer: 0,
    grazeCd: 0,
    grazeCount: 0,
    overclocked: false,
    shield: Mechanics.MAX_SHIELD,
    speed: 1.0,
    invertY: false,
    lastUpgradeDropTime: null,
    encounterCount: 0,
    _lastEncounterPattern: -1,
    _nextChainId: 1,
    _nextObjId: 10,
    _projSeq: 0,
    spawnTimer: 1.4,
    newRecordEvent: null,
    sfxQueue: [],
    _sfxLast: {},
    telemetry: Mechanics.createTelemetry(),
    biome: Biomes.createBiomeState(seed),
    jet: Jet.createJetState(),
    boss: null,
    objects: [],
    bolts: [],
    missiles: [],
    enemyShots: [],
    particles: [],
    shockwaves: [],
    popups: [],
    input: {
      left: false, right: false, up: false, down: false,
      fire: false, boost: false,
      pointerActive: false, pointerPressed: false, pointerX: 0.5, pointerY: 0.55
    }
  };

  if (startSec >= 1) state.jet.weaponLv = 2;
  if (startSec >= 2) state.jet.weaponLv = 3;
  seedInitialObjects(state);
  return state;
}

function seedInitialObjects(state) {
  // Cinematic opening O-Maze 3-ring ribbon + flank scout so frame 0 looks iconic!
  state.objects.push({
    id: 1, kind: "ring", chainId: 1, chainIdx: 1, chainTotal: 3,
    x: 0.0, y: 0.06, z: 4.8, checked: false, alive: true
  });
  state.objects.push({
    id: 2, kind: "ring", chainId: 1, chainIdx: 2, chainTotal: 3,
    x: 0.24, y: 0.02, z: 7.1, checked: false, alive: true
  });
  state.objects.push({
    id: 3, kind: "ring", chainId: 1, chainIdx: 3, chainTotal: 3,
    x: -0.04, y: -0.04, z: 9.4, checked: false, alive: true
  });
  state.objects.push({
    id: 4, kind: "scout", x: -0.42, y: -0.06, baseX: -0.42, baseY: -0.06,
    z: 9.0, hp: 1, maxHp: 1, hurtTimer: 0, phase: 0.6, checked: false, alive: true
  });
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

function clearInputs(state) { Jet.clearInputs(state); }
function setInput(state, name, active) { Jet.setInput(state, name, active); }
function setPointer(state, normX, normY, active, pressed) { Jet.setPointer(state, normX, normY, active, pressed); }

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  Jet.clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.sectorBannerTimer = 0;
  state.jet.invuln = Math.max(state.jet.invuln, Mechanics.BALANCE.dropInInvulnSec);
  Mechanics.triggerHitstop(state, 0.05);
  Mechanics.triggerFlash(state, "brightCyan", 0.06);
  Mechanics.spawnShockwave(state, 0, 20, 54, "brightCyan");
  Mechanics.spawnBurst(state, 0, 20, "brightCyan", 16);
  Mechanics.emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  Jet.clearInputs(state);
  Mechanics.spawnPopup(state, 0, -24, "AUTOPILOT ENGAGED", "accent");
}

function restartGame(state) {
  var seed = state.seed || 424291;
  state.rng = Mechanics.makeRng(seed);
  state.biome = Biomes.createBiomeState(seed);
  state.time = 0;
  state.dist = 0;
  state.sectorIdx = 0;
  state.loopCount = 0;
  state.sectorTimer = 0;
  state.bossPending = false;
  state.dropInBannerTimer = 0;
  state.sectorBannerTimer = 1.65;
  state.bossWarningTimer = 0;
  state.hitstopTimer = 0;
  state.impactFlashTimer = 0;
  state.shakeTime = 0;
  state.shakeMag = 0;
  state.score = 0;
  state.ringsCleared = 0;
  state.dronesDown = 0;
  state.streak = 0;
  state.maxStreak = 0;
  state.streakTimer = 0;
  state.grazeCd = 0;
  state.grazeCount = 0;
  state.overclocked = false;
  state.shield = Mechanics.MAX_SHIELD;
  state.speed = 1.0;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.lastUpgradeDropTime = null;
  state.encounterCount = 0;
  state._lastEncounterPattern = -1;
  state._nextChainId = 1;
  state._nextObjId = 10;
  state._projSeq = 0;
  state.spawnTimer = 1.4;
  state.sfxQueue = [];
  state._sfxLast = {};
  state.telemetry = Mechanics.createTelemetry();
  state.boss = null;
  state.objects = [];
  state.bolts = [];
  state.missiles = [];
  state.enemyShots = [];
  state.particles = [];
  state.shockwaves = [];
  state.popups = [];
  Jet.resetJet(state, false);
  seedInitialObjects(state);
}

function advanceToSector(state, nextIdx, bumpLoop) {
  if (bumpLoop) state.loopCount = (state.loopCount || 0) + 1;
  state.sectorIdx = ((nextIdx % Biomes.SECTORS.length) + Biomes.SECTORS.length) % Biomes.SECTORS.length;
  state.sectorTimer = 0;
  state.bossPending = false;
  state.boss = null;
  state.bossWarningTimer = 0;
  state.sectorBannerTimer = 1.7;
  state.enemyShots = [];
  state.spawnTimer = 1.0;
  Mechanics.emitSfx(state, "levelup");
}

function nextStage(state) {
  var next = (state.sectorIdx + 1) % Biomes.SECTORS.length;
  advanceToSector(state, next, next === 0);
}

function generateRandom(state) {
  state.seed = ((state.seed || 424291) * 1664525 + 1013904223) >>> 0;
  state.rng = Mechanics.makeRng(state.seed);
  nextStage(state);
}

function jumpToStage(state, idx) {
  var sIdx = ((Number(idx || 0) % Biomes.SECTORS.length) + Biomes.SECTORS.length) % Biomes.SECTORS.length;
  state.objects = [];
  state.bolts = [];
  state.missiles = [];
  state.enemyShots = [];
  if (sIdx >= 1 && state.jet.weaponLv < 2) state.jet.weaponLv = 2;
  if (sIdx >= 2 && state.jet.weaponLv < 3) state.jet.weaponLv = 3;
  advanceToSector(state, sIdx, false);
  seedInitialObjects(state);
}

function spawnDropPickup(state, x, y, z, kind) {
  var safeY = Mechanics.clamp(y, -0.34, 0.28);
  state.objects.push({
    id: 9000 + Math.floor(state.time * 100) + state.objects.length,
    kind: "pickup",
    pickupKind: kind || "shield",
    x: Mechanics.clamp(x, -0.68, 0.68),
    y: safeY,
    baseY: safeY,
    z: Math.max(z || 4.4, 3.6),
    spin: 0,
    phase: 0,
    checked: false,
    alive: true
  });
}

function handlePickup(state, pickupKind) {
  var j = state.jet;
  if (pickupKind === "upgrade") {
    if (j.weaponLv < Mechanics.MAX_WEAPON_LV) {
      j.weaponLv++;
      state.score += 350;
      Mechanics.spawnPopup(state, 0, -24, "VULCAN LV" + j.weaponLv + "!", "brightYellow");
    } else {
      state.score += 500;
      state.shield = Math.min(Mechanics.MAX_SHIELD, state.shield + 15);
      Mechanics.spawnPopup(state, 0, -24, "MAX VULCAN +500", "brightYellow");
    }
  } else if (pickupKind === "missile") {
    j.missiles = Math.min(6, (j.missiles || 0) + 3);
    state.score += 250;
    Mechanics.spawnPopup(state, 0, -24, "+3 HOMING MISSILES!", "brightCyan");
  } else {
    state.shield = Math.min(Mechanics.MAX_SHIELD, state.shield + 14);
    state.score += 250;
    Mechanics.spawnPopup(state, 0, -24, "HULL REPAIRED +14%", "brightGreen");
  }
  Mechanics.spawnShockwave(state, 0, 18, 42, "brightYellow");
  Mechanics.emitSfx(state, "levelup");
}

// =============================================================================
// SMART 2.5D AUTOPILOT (Attract Mode Showcase)
// =============================================================================
function computeAutopilot(state) {
  var j = state.jet;
  var targetX = Math.sin(state.time * 0.72) * 0.30;
  var targetY = 0.06 + Math.cos(state.time * 0.88) * 0.12;
  var wantFire = false;
  var wantBoost = false;

  // 1. Evade boss beam danger zones first!
  var beamZones = Bosses.getBossDangerZones(state);
  for (var bz = 0; bz < beamZones.length; bz++) {
    var dz = beamZones[bz];
    var distB = Math.hypot(j.x - dz.x, j.y - dz.y);
    if (distB < dz.r + 0.24) {
      var awayX = j.x >= dz.x ? 0.65 : -0.65;
      var awayY = j.y >= dz.y ? 0.28 : -0.28;
      if (Math.abs(dz.x) > 0.35) awayX = dz.x > 0 ? -0.45 : 0.45;
      return {
        ax: Mechanics.clamp((awayX - j.x) * 4.2, -1, 1),
        ay: Mechanics.clamp((awayY - j.y) * 4.2, -1, 1),
        fire: true,
        boost: !!(dz.urgent && j.barrelCd <= 0 && distB < dz.r + 0.08)
      };
    }
  }

  // 2. Dodge or Barrel-Roll deflect incoming enemy shots!
  var closeShot = null;
  for (var si = 0; si < state.enemyShots.length; si++) {
    var s = state.enemyShots[si];
    if (!s.alive || s.z < 0.7 || s.z > 4.6) continue;
    var tHit = Math.max(0, (s.z - Mechanics.JET_Z) / Math.max(1.5, s.vz));
    var px = s.x + s.vx * tHit;
    var py = s.y + s.vy * tHit;
    if (Math.hypot(px - j.x, py - j.y) < 0.32) {
      if (!closeShot || s.z < closeShot.z) closeShot = { x: px, y: py, z: s.z };
    }
  }
  if (closeShot) {
    if (closeShot.z < 2.1 && j.barrelCd <= 0) {
      wantBoost = true;
    }
    targetX = closeShot.x > 0 ? -0.56 : 0.56;
    targetY = closeShot.y > 0 ? -0.26 : 0.26;
    return {
      ax: Mechanics.clamp((targetX - j.x) * 4.5, -1, 1),
      ay: Mechanics.clamp((targetY - j.y) * 4.5, -1, 1),
      fire: true,
      boost: wantBoost
    };
  }

  // 3. Scan obstacles, pickups, rings, enemies
  var nearestObstacle = null;
  var nearestPickup = null;
  var nearestRing = null;
  var nearestEnemy = null;
  for (var i = 0; i < state.objects.length; i++) {
    var o = state.objects[i];
    if (!o.alive || o.z < 0.85) continue;
    if (o.kind === "tower" && o.z < 4.8 && Math.abs(o.x - j.x) < 0.34) {
      if (!nearestObstacle || o.z < nearestObstacle.z) nearestObstacle = o;
    } else if (o.kind === "arch" && o.z < 5.2 && j.y < (o.clearY || -0.10) + 0.08) {
      if (!nearestObstacle || o.z < nearestObstacle.z) nearestObstacle = o;
    } else if (o.kind === "pickup" && o.z < 7.5) {
      if (!nearestPickup || o.z < nearestPickup.z) nearestPickup = o;
    } else if (o.kind === "ring" && o.z < 8.5) {
      if (!nearestRing || o.z < nearestRing.z) nearestRing = o;
    } else if ((o.kind === "scout" || o.kind === "clock" || o.kind === "wing" || o.kind === "pylon" || o.kind === "ace") && o.z < 9.5) {
      if (!nearestEnemy || o.z < nearestEnemy.z) nearestEnemy = o;
    }
  }

  if (nearestObstacle) {
    if (nearestObstacle.kind === "arch") {
      targetX = j.x * 0.6;
      targetY = 0.22;
    } else {
      targetX = nearestObstacle.x > 0 ? -0.52 : 0.52;
      targetY = -0.18;
    }
  } else if (nearestPickup) {
    targetX = nearestPickup.x;
    targetY = nearestPickup.y;
  } else if (state.boss && state.boss.hp > 0) {
    var bTargets = Bosses.getBossTargets(state);
    var bt = bTargets.length > 0 ? bTargets[0] : state.boss;
    targetX = bt.x;
    targetY = bt.y;
    if (Math.hypot(bt.x - j.x, bt.y - j.y) < 0.34) wantFire = true;
  } else if (nearestRing) {
    targetX = nearestRing.x;
    targetY = nearestRing.y;
  } else if (nearestEnemy) {
    targetX = nearestEnemy.x;
    targetY = nearestEnemy.y;
  }

  if (nearestEnemy && Math.hypot(nearestEnemy.x - j.x, nearestEnemy.y - j.y) < 0.28) {
    wantFire = true;
  }

  return {
    ax: Mechanics.clamp((targetX - j.x) * 4.0, -1, 1),
    ay: Mechanics.clamp((targetY - j.y) * 4.0, -1, 1),
    fire: wantFire,
    boost: wantBoost
  };
}

// =============================================================================
// MAIN SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.sectorBannerTimer > 0) state.sectorBannerTimer = Math.max(0, state.sectorBannerTimer - dt);
  if (state.bossWarningTimer > 0) state.bossWarningTimer = Math.max(0, state.bossWarningTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  Biomes.updateBiome(state, dt);
  Mechanics.updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.4) restartGame(state);
    return;
  }

  Mechanics.stepStreak(state, dt);

  // Sector Cruise -> Sector Boss progression!
  var cruiseTarget = Mechanics.BALANCE.sectorCruiseSec[state.sectorIdx % 4];
  if (!state.boss) {
    state.sectorTimer += dt;
    if (state.sectorTimer >= cruiseTarget) {
      Bosses.spawnBoss(state, state.sectorIdx);
      state.bossWarningTimer = 1.9;
      Mechanics.emitSfx(state, "bosshit");
    }
  }

  // Forward velocity & cruise score
  var j = state.jet;
  var ramp = Math.min(0.28, state.ringsCleared * 0.012 + state.sectorIdx * 0.05);
  var baseSpd = state.boss ? 0.96 : (1.0 + ramp);
  var targetSpd = j.boostTimer > 0 ? 1.38 : (state.overclocked ? baseSpd + 0.16 : baseSpd);
  state.speed += (targetSpd - state.speed) * Math.min(1, 5 * dt);
  state.dist += state.speed * 4.0 * dt;
  state.score += Math.round(state.speed * 8 * dt);

  // Build combined lock-on targets list (enemies + boss subsystems/core)
  var targets = Squadrons.getTargetObjects(state);
  var bTargets = Bosses.getBossTargets(state);
  for (var bt = 0; bt < bTargets.length; bt++) targets.push(bTargets[bt]);

  // Step player jet (manual or autopilot)
  var controls = null;
  if (!state.manualMode) {
    var ap = computeAutopilot(state);
    controls = { ax: ap.ax, ay: ap.ay, wantFire: ap.fire, wantBoost: ap.boost };
  }
  Jet.stepJet(state, dt, controls, targets);

  // Spawn cruising encounters (paused during boss fight except boss escorts)
  if (!state.boss) {
    state.spawnTimer -= dt * state.speed;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = Math.max(1.08, 1.88 - state.sectorIdx * 0.24);
      Squadrons.spawnEncounter(state);
    }
  }

  // Update boss
  var bossCallbacks = {
    onSpawnEscorts: function (x, y, z, count) {
      Squadrons.spawnBossEscorts(state, x, y, z, count);
    },
    onDropPickup: function (x, y, z, kind) {
      spawnDropPickup(state, x, y, z, kind);
    }
  };
  Bosses.updateBoss(state, dt, bossCallbacks);

  // Step player bolts & homing missiles against Boss & Squadrons
  var bossKilledThisFrame = false;
  Jet.stepPlayerProjectiles(state, dt, targets, {
    hitBoss: function (proj) {
      var res = Bosses.checkBossProjectileHit(state, proj, bossCallbacks);
      if (res && res.killed) bossKilledThisFrame = true;
      return !!(res && res.hit);
    },
    hitObjects: function (proj) {
      for (var oi = 0; oi < state.objects.length; oi++) {
        var o = state.objects[oi];
        if (!o.alive) continue;
        if (o.kind !== "scout" && o.kind !== "clock" && o.kind !== "wing" && o.kind !== "pylon" && o.kind !== "ace") continue;
        var hitR = (proj.kind === "missile" || proj.isMissile) ? 0.32 : 0.25;
        if (Math.abs(o.z - proj.z) < 0.92 && Math.abs(o.x - proj.x) < hitR && Math.abs(o.y - proj.y) < hitR) {
          Squadrons.damageObject(state, o, proj.dmg || 1);
          return true;
        }
      }
      return false;
    }
  });

  if (bossKilledThisFrame) {
    if (state.telemetry) state.telemetry.sectorsCleared++;
    var nextSec = (state.sectorIdx + 1) % Biomes.SECTORS.length;
    advanceToSector(state, nextSec, nextSec === 0);
  }

  // Step world objects, warp rings, pickups & enemy shots
  Squadrons.updateWorldObjects(state, dt, function (pickupKind) {
    handlePickup(state, pickupKind);
  });

  Mechanics.recordTelemetry(state);

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

// =============================================================================
// RENDERER & COCKPIT HUD (Zero hardcoded colors, zero ctx.ellipse/roundRect)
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
  var cx = viewW * 0.5;
  var sector = Biomes.getSector(state.sectorIdx);
  var gridColor = Mechanics.palColor(pal, sector.gridCol);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? Math.sin(state.time * 95) * state.shakeMag : 0;
  var shakeY = state.shakeTime > 0 ? Math.cos(state.time * 112) * state.shakeMag * 0.75 : 0;
  var j = state.jet;
  var horizonY = 128 - j.y * 28 + shakeY;

  // 1. Sector Sky Backdrop & Perspective Ground/Canyon/Tunnel
  Biomes.renderBiomeBackdrop(ctx, viewW, cx, horizonY, shakeX, state, pal);
  Biomes.renderBiomeGround(ctx, viewW, cx, horizonY, shakeX, state, pal);

  // 2. 3D World Objects (Warp Ring Chains, Squadrons, Pickups, Towers/Arches)
  Squadrons.renderWorldObjects(ctx, cx, horizonY, shakeX, state, pal, Biomes.renderObstacle);

  // 3. Sector Cruiser Boss & Active Beams
  Bosses.renderBoss(ctx, cx, horizonY, shakeX, state, pal);

  // 4. Player Bolts/Missiles & Incoming Enemy Plasma Orbs
  Jet.renderProjectiles(ctx, cx, horizonY, shakeX, state, pal);
  Squadrons.renderEnemyShots(ctx, cx, horizonY, shakeX, state, pal);

  // 5. Targeting Reticle & Lock-On Diamonds
  Jet.renderReticle(ctx, cx, horizonY, shakeX, state, pal);

  // 6. Player Vector Fighter Jet & Afterburner FX
  Jet.renderJet(ctx, cx, horizonY, shakeX, state, pal);

  // 7. Shockwaves, Particles, Popups & Impact Flash
  Mechanics.renderEffects(ctx, cx, horizonY, state, pal);
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 3.8);
    ctx.fillStyle = Mechanics.palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, Mechanics.TOP_BAR_H, viewW, WORLD_HEIGHT - Mechanics.TOP_BAR_H);
    ctx.globalAlpha = 1;
  }

  // 8. Boss HUD (below top bar)
  Bosses.renderBossHud(ctx, viewW, state, pal);

  // 9. Cockpit Corner Telemetry (MACH, ALT, MSL / SHIELD BAR, RINGS, KILLS)
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText("MACH " + (state.speed * 1.2).toFixed(1) + "  LV" + j.weaponLv, 10, WORLD_HEIGHT - 22);
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("ALT  " + Math.round(1200 - j.y * 900) + "m  MSL " + (j.missiles || 0), 10, WORLD_HEIGHT - 32);

  // Right corner: shield bar + rings/kills
  var sbW = 68;
  var sbX = viewW - 10 - sbW;
  var sbY = WORLD_HEIGHT - 27;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(sbX - 1, sbY - 1, sbW + 2, 7);
  ctx.strokeStyle = state.shield > 35 ? pal.brightGreen : pal.brightRed;
  ctx.lineWidth = 1;
  ctx.strokeRect(sbX - 0.5, sbY - 0.5, sbW + 1, 6);
  ctx.fillStyle = state.shield > 35 ? pal.brightGreen : pal.brightRed;
  ctx.fillRect(sbX, sbY, Math.round(sbW * Mechanics.clamp(state.shield / Mechanics.MAX_SHIELD, 0, 1)), 5);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("RINGS " + state.ringsCleared + " • KILLS " + state.dronesDown, viewW - 10, WORLD_HEIGHT - 32);
  ctx.textAlign = "left";

  // 10. Top Bar HUD
  var rank = Mechanics.getRankInfo(state.streak);
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, Mechanics.TOP_BAR_H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : gridColor;
  ctx.fillRect(0, Mechanics.TOP_BAR_H - 1, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 8.5px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("KERNEL FLIGHT", 23, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 7.5px monospace";
  ctx.fillStyle = gridColor;
  ctx.fillText("S" + (state.sectorIdx + 1) + ": " + sector.name + (state.loopCount > 0 ? (" +" + state.loopCount) : ""), viewW * 0.5, 14);

  ctx.textAlign = "right";
  if (state.streak >= 3) {
    ctx.fillStyle = Mechanics.palColor(pal, rank.color);
    ctx.fillText(rank.grade + " x" + state.streak + "  SCORE " + state.score, viewW - 8, 14);
  } else {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  }
  ctx.textAlign = "left";

  // 11. Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 50, 240, 40, "PLAYER 1 JOINED!", "WASD FLY • SPACE FIRE • SHIFT BARREL ROLL/MSL", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 108, 212, 42, "EJECTING...", "SCORE " + state.score + "  •  SECTOR " + (state.sectorIdx + 1) + "  •  RELAUNCHING...", pal.brightRed, pal, 1);
  } else if (state.bossWarningTimer > 0 && state.boss) {
    drawBanner(ctx, viewW, 54, 224, 34, "WARNING: " + state.boss.name, "SECTOR " + (state.sectorIdx + 1) + " • " + sector.name, pal.brightRed, pal, Math.min(1, state.bossWarningTimer * 1.5));
  } else if (state.sectorBannerTimer > 0) {
    drawBanner(ctx, viewW, 54, 210, 32, "SECTOR " + (state.sectorIdx + 1) + " • " + sector.name, sector.subtitle, gridColor, pal, Math.min(1, state.sectorBannerTimer * 1.6));
  }

  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : ((state.sectorBannerTimer > 0 || state.bossWarningTimer > 0) ? 96 : 54);
    drawBanner(ctx, viewW, toastY, 170, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // 12. Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.80;
  ctx.fillRect(0, WORLD_HEIGHT - Mechanics.BOT_BAR_H, viewW, Mechanics.BOT_BAR_H);
  ctx.globalAlpha = 1;
  ctx.font = viewW < 460 ? "bold 6px monospace" : "bold 6.5px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[WASD] FLY  [SPACE] FIRE  [SHIFT] ROLL  [I] INVERT Y  [1-4] SECTOR  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  // Subtle theme-adaptive CRT scanline texture (zero hardcoded rgba!)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.022 : 0.072;
  for (var sl3 = 0; sl3 < WORLD_HEIGHT; sl3 += 4) ctx.fillRect(0, sl3, viewW, 1);
  ctx.globalAlpha = 1;
  ctx.restore();
}
