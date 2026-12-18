.pragma library

// =============================================================================
// KERNEL FLIGHT — 2.5D Retro Vector/Pixel Flight Simulator (After Burner / OutRun)
// =============================================================================

var WORLD_HEIGHT = 292;

var SECTORS = [
  { name: "NEON DUSK",        gridCol: "accent",   sunCol: "brightYellow", fogAlpha: 0.20 },
  { name: "KERNEL CANYON",    gridCol: "orange",   sunCol: "brightRed",    fogAlpha: 0.24 },
  { name: "ORBITAL VECTOR",   gridCol: "cyan",     sunCol: "brightCyan",   fogAlpha: 0.16 },
  { name: "MATRIX WIREFRAME", gridCol: "green",    sunCol: "brightGreen",  fogAlpha: 0.18 }
];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startSec = Math.max(0, (opts.initialStage || 0) % SECTORS.length);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    dist: 0,
    sectorIdx: startSec,
    sectorTimer: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    sectorBannerTimer: 1.5,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    ringsCleared: 0,
    dronesDown: 0,
    streak: 0,
    overclocked: false,
    shield: 100,
    speed: 1.0,        // Mach multiplier
    newRecordEvent: null,
    sfxQueue: [],
    jet: {
      x: 0,            // normalized -1.0 .. 1.0
      y: 0.12,         // normalized -0.55 .. 0.55
      vx: 0,
      vy: 0,
      roll: 0,
      barrelTimer: 0,
      barrelCd: 0,
      boostTimer: 0,
      boostCd: 0,
      fireCd: 0,
      invuln: 0.8
    },
    invertY: false,
    boss: null,
    objects: [],       // 3D world objects: { kind: "ring"|"drone"|"tower"|"clock", x, y, z, alive, hit }
    bolts: [],         // 3D plasma bolts: { x, y, z }
    particles: [],     // 2D screen-space bursts
    popups: [],
    stars: [],
    spawnTimer: 0.4,
    ringCounter: 0,
    input: { left: false, right: false, up: false, down: false, fire: false, boost: false }
  };

  for (var i = 0; i < 64; i++) {
    state.stars.push({
      x: ((i * 83 + 17) % 100) / 100,
      y: ((i * 37 + 7) % 44) / 100,
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.7
    });
  }

  // Seed initial approaching O-Maze rings & drones so frame 0 looks cinematic!
  state.objects.push({ kind: "ring",  x: 0.0,   y: 0.05, z: 3.4, alive: true });
  state.objects.push({ kind: "drone", x: -0.35, y: -0.1, z: 5.2, alive: true, phase: 0.5 });
  state.objects.push({ kind: "ring",  x: 0.30,  y: 0.12, z: 6.8, alive: true });
  state.objects.push({ kind: "tower", x: -0.70, y: 0.35, z: 8.2, alive: true });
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

function spawnBurst(state, sx, sy, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    var spd = 30 + Math.random() * 120;
    state.particles.push({
      x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      size: Math.random() < 0.45 ? 3 : 2, life: 0.32 + Math.random() * 0.34, maxLife: 0.66, colorKey: colorKey
    });
  }
}

function spawnPopup(state, sx, sy, text, colorKey) {
  state.popups.push({ x: sx, y: sy, vy: -22, text: text, colorKey: colorKey || "brightFg", life: 1.05, maxLife: 1.05 });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false; state.input.right = false;
  state.input.up = false; state.input.down = false;
  state.input.fire = false; state.input.boost = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.sectorBannerTimer = 0;
  state.jet.invuln = 1.5;
  state.hitstopTimer = 0.05;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, 0, -24, "AUTOPILOT ENGAGED", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.ringsCleared = 0;
  state.dronesDown = 0;
  state.streak = 0;
  state.overclocked = false;
  state.shield = 100;
  state.phase = "playing";
  state.boss = null;
  state.objects = [];
  state.bolts = [];
  state.jet.x = 0; state.jet.y = 0.12; state.jet.roll = 0; state.jet.invuln = 1.0;
}

function nextStage(state) {
  state.sectorIdx = (state.sectorIdx + 1) % SECTORS.length;
  state.sectorTimer = 0;
  state.sectorBannerTimer = 1.5;
  emitSfx(state, "levelup");
}
function generateRandom(state) { nextStage(state); }
function jumpToStage(state, idx) {
  state.sectorIdx = ((idx || 0) % SECTORS.length + SECTORS.length) % SECTORS.length;
  state.sectorTimer = 0;
  state.sectorBannerTimer = 1.5;
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") state.input.left = active;
  else if (name === "right") state.input.right = active;
  else if (name === "up" || name === "rotCW") state.input.up = active;
  else if (name === "down") state.input.down = active;
  else if (name === "primary") state.input.fire = active;
  else if (name === "secondary" || name === "hold") { if (active) state.input.boost = true; }
  else if (name === "invertY" && active) {
    state.invertY = !state.invertY;
    spawnPopup(state, 0, -34, state.invertY ? "PITCH: INVERTED" : "PITCH: NORMAL", "brightCyan");
  }
}

function spawnIncomingObject(state) {
  state.ringCounter++;
  var z = 11.5;
  if (state.ringCounter % 3 === 1) {
    // O-Maze Warp Ring!
    state.objects.push({
      kind: "ring",
      x: (Math.random() - 0.5) * 1.15,
      y: (Math.random() - 0.5) * 0.65,
      z: z,
      alive: true
    });
  } else if (state.ringCounter % 3 === 2) {
    // Bug Drone or Clock Missile
    var isClock = Math.random() < 0.35;
    state.objects.push({
      kind: isClock ? "clock" : "drone",
      x: (Math.random() - 0.5) * 1.25,
      y: (Math.random() - 0.5) * 0.60,
      z: z,
      alive: true,
      phase: Math.random() * Math.PI * 2
    });
  } else {
    // Pair of flank monolith towers + center drone
    var side = Math.random() < 0.5 ? -1 : 1;
    state.objects.push({ kind: "tower", x: side * (0.45 + Math.random() * 0.45), y: 0.38, z: z, alive: true });
    state.objects.push({ kind: "drone", x: -side * 0.25, y: -0.08, z: z + 0.8, alive: true, phase: 0 });
  }
}

function computeAutopilot(state) {
  var j = state.jet;
  var targetX = Math.sin(state.time * 0.7) * 0.32;
  var targetY = 0.08 + Math.cos(state.time * 0.9) * 0.14;
  var wantFire = false;
  var wantBoost = false;

  // Priority 1: Dodge nearby monolith tower
  var nearestRing = null, nearestThreat = null, nearestDrone = null;
  for (var i = 0; i < state.objects.length; i++) {
    var o = state.objects[i];
    if (!o.alive || o.z < 0.8) continue;
    if (o.kind === "tower" && o.z < 4.5 && Math.abs(o.x - j.x) < 0.35) {
      if (!nearestThreat || o.z < nearestThreat.z) nearestThreat = o;
    } else if (o.kind === "ring" && o.z < 7.5) {
      if (!nearestRing || o.z < nearestRing.z) nearestRing = o;
    } else if ((o.kind === "drone" || o.kind === "clock") && o.z < 8.5) {
      if (!nearestDrone || o.z < nearestDrone.z) nearestDrone = o;
    }
  }

  if (nearestThreat) {
    targetX = nearestThreat.x > 0 ? -0.55 : 0.55;
    targetY = -0.25;
  } else if (state.boss && state.boss.hp > 0) {
    targetX = state.boss.x;
    targetY = state.boss.y;
    if (Math.abs(state.boss.x - j.x) < 0.28 && Math.abs(state.boss.y - j.y) < 0.28) wantFire = true;
  } else if (nearestRing) {
    targetX = nearestRing.x;
    targetY = nearestRing.y;
    if (nearestRing.z < 2.6 && Math.abs(nearestRing.x - j.x) < 0.18 && j.boostCd <= 0 && Math.random() < 0.05) {
      wantBoost = true;
    }
  } else if (nearestDrone) {
    targetX = nearestDrone.x;
    targetY = nearestDrone.y;
  }

  if (nearestDrone && Math.abs(nearestDrone.x - j.x) < 0.22 && Math.abs(nearestDrone.y - j.y) < 0.22) {
    wantFire = true;
  }

  var dx = targetX - j.x;
  var dy = targetY - j.y;
  return {
    ax: Math.max(-1, Math.min(1, dx * 3.8)),
    ay: Math.max(-1, Math.min(1, dy * 3.8)),
    fire: wantFire,
    boost: wantBoost
  };
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.sectorBannerTimer > 0) state.sectorBannerTimer = Math.max(0, state.sectorBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  // Cycle visual sectors every 18s and deploy a Sector Cruiser Boss!
  state.sectorTimer += dt;
  if (state.sectorTimer >= 18.0) {
    state.sectorTimer = 0;
    state.sectorIdx = (state.sectorIdx + 1) % SECTORS.length;
    state.sectorBannerTimer = 1.6;
    if (!state.boss) {
      state.boss = { x: 0, y: -0.10, z: 4.4, hp: 10, maxHp: 10, hurtTimer: 0, phase: 0 };
      spawnPopup(state, 0, -44, "CRUISER DETECTED!", "brightRed");
    }
    emitSfx(state, "levelup");
  }
  if (state.boss && state.boss.hp > 0) {
    state.boss.phase += dt * 1.4;
    state.boss.x = Math.sin(state.boss.phase) * 0.58;
    state.boss.y = -0.12 + Math.cos(state.boss.phase * 1.6) * 0.18;
    if (state.boss.hurtTimer > 0) state.boss.hurtTimer = Math.max(0, state.boss.hurtTimer - dt);
  }

  var j = state.jet;
  if (j.fireCd > 0) j.fireCd = Math.max(0, j.fireCd - dt);
  if (j.invuln > 0) j.invuln = Math.max(0, j.invuln - dt);
  if (j.barrelTimer > 0) j.barrelTimer = Math.max(0, j.barrelTimer - dt);
  if (j.barrelCd > 0) j.barrelCd = Math.max(0, j.barrelCd - dt);
  if (j.boostTimer > 0) j.boostTimer = Math.max(0, j.boostTimer - dt);
  if (j.boostCd > 0) j.boostCd = Math.max(0, j.boostCd - dt);

  var ax = 0, ay = 0, wantFire = false, wantBoost = false;
  if (state.manualMode) {
    if (state.input.left) ax -= 1;
    if (state.input.right) ax += 1;
    var pitchSign = state.invertY ? -1 : 1;
    if (state.input.up) ay -= pitchSign;
    if (state.input.down) ay += pitchSign;
    wantFire = state.input.fire;
    wantBoost = state.input.boost;
    state.input.boost = false;
  } else {
    var ap = computeAutopilot(state);
    ax = ap.ax; ay = ap.ay; wantFire = ap.fire; wantBoost = ap.boost;
  }

  if (wantBoost && j.boostCd <= 0) {
    j.boostTimer = 0.75;
    j.barrelTimer = 0.50;
    j.boostCd = 1.6;
    j.invuln = Math.max(j.invuln, 0.55);
    emitSfx(state, "dash");
    spawnPopup(state, 0, -26, "AFTERBURNER ROLL!", "brightCyan");
  }

  j.vx += (ax * 1.45 - j.vx) * Math.min(1, 9 * dt);
  j.vy += (ay * 1.15 - j.vy) * Math.min(1, 9 * dt);
  j.x = Math.max(-0.92, Math.min(0.92, j.x + j.vx * dt));
  j.y = Math.max(-0.52, Math.min(0.50, j.y + j.vy * dt));
  var targetRoll = -j.vx * 0.42;
  j.roll += (targetRoll - j.roll) * Math.min(1, 10 * dt);

  // Forward velocity (smooth comfortable cruise that ramps with rings & boost!)
  var ramp = Math.min(0.45, state.ringsCleared * 0.03);
  var targetSpd = (j.boostTimer > 0 ? 1.95 : (state.overclocked ? 1.45 : (0.98 + ramp)));
  state.speed += (targetSpd - state.speed) * Math.min(1, 5 * dt);
  state.dist += state.speed * 4.0 * dt;
  state.score += Math.round(state.speed * 10 * dt);

  // Twin Vulcan Cannon
  if (wantFire && j.fireCd <= 0) {
    j.fireCd = state.overclocked ? 0.11 : 0.15;
    state.bolts.push({ x: j.x - 0.08, y: j.y + 0.03, z: 1.1 });
    state.bolts.push({ x: j.x + 0.08, y: j.y + 0.03, z: 1.1 });
    emitSfx(state, "jump");
  }

  // Spawn incoming world objects
  state.spawnTimer -= dt * state.speed;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = 1.22;
    spawnIncomingObject(state);
  }

  // Advance plasma bolts & test hits against drones/clocks
  for (var bi = state.bolts.length - 1; bi >= 0; bi--) {
    var bl = state.bolts[bi];
    bl.z += 16.5 * dt;
    if (bl.z > 12.0) { state.bolts.splice(bi, 1); continue; }
    // Hit Sector Cruiser Boss!
    if (state.boss && state.boss.hp > 0 && Math.abs(state.boss.z - bl.z) < 0.9 && Math.abs(state.boss.x - bl.x) < 0.30 && Math.abs(state.boss.y - bl.y) < 0.24) {
      state.boss.hp--;
      state.boss.hurtTimer = 0.09;
      state.score += 100;
      state.bolts.splice(bi, 1);
      spawnBurst(state, state.boss.x * 160 / state.boss.z, state.boss.y * 120 / state.boss.z, "brightYellow", 8);
      emitSfx(state, "bosshit");
      if (state.boss.hp <= 0) {
        state.score += 1500;
        state.shield = Math.min(100, state.shield + 30);
        state.dronesDown++;
        state.hitstopTimer = 0.07;
        state.impactFlashTimer = 0.09;
        state.impactFlashColor = "brightYellow";
        state.shakeMag = 5.0; state.shakeTime = 0.30;
        spawnBurst(state, state.boss.x * 160 / state.boss.z, state.boss.y * 120 / state.boss.z, "brightRed", 28);
        spawnPopup(state, 0, -28, "CRUISER DOWN! +1500", "brightYellow");
        emitSfx(state, "bossko");
        state.boss = null;
      }
      continue;
    }
    for (var oi = 0; oi < state.objects.length; oi++) {
      var o = state.objects[oi];
      if (!o.alive || (o.kind !== "drone" && o.kind !== "clock")) continue;
      if (Math.abs(o.z - bl.z) < 0.85 && Math.abs(o.x - bl.x) < 0.24 && Math.abs(o.y - bl.y) < 0.24) {
        o.alive = false;
        state.dronesDown++;
        state.streak++;
        var pts = o.kind === "clock" ? 300 : 200;
        state.score += pts;
        state.bolts.splice(bi, 1);
        state.hitstopTimer = 0.03;
        spawnBurst(state, o.x * 160 / o.z, o.y * 120 / o.z, o.kind === "clock" ? "brightYellow" : "brightRed", 14);
        spawnPopup(state, o.x * 140 / o.z, o.y * 100 / o.z, o.kind === "clock" ? "TIME BONUS +300" : "DRONE PATCHED +200", "brightGreen");
        emitSfx(state, "stomp", state.streak);
        break;
      }
    }
  }

  // Advance 3D objects toward jet (camera at z = 0, jet at z = 1.0)
  for (var i = state.objects.length - 1; i >= 0; i--) {
    var obj = state.objects[i];
    if (!obj.alive) { state.objects.splice(i, 1); continue; }
    obj.z -= state.speed * 4.0 * dt;
    if (obj.kind === "drone") {
      obj.x += Math.sin(state.time * 2.1 + (obj.phase || 0)) * 0.22 * dt;
    }

    // Check pass through jet plane (z around 1.0)
    if (obj.z <= 1.22 && obj.z >= 0.70 && !obj.checked) {
      obj.checked = true;
      if (obj.kind === "ring") {
        var dist2 = Math.hypot(obj.x - j.x, obj.y - j.y);
        if (dist2 < 0.42) {
          state.ringsCleared++;
          state.streak++;
          state.score += 300;
          state.shield = Math.min(100, state.shield + 12);
          j.boostTimer = Math.max(j.boostTimer, 0.45);
          if (state.streak >= 4 && !state.overclocked) {
            state.overclocked = true;
            spawnPopup(state, 0, -40, "MACH OVERCLOCK!", "brightGreen");
          }
          state.impactFlashTimer = 0.05;
          state.impactFlashColor = "brightCyan";
          spawnBurst(state, 0, 10, "brightCyan", 16);
          spawnPopup(state, 0, -18, "O-MAZE WARP! +300", "brightCyan");
          emitSfx(state, "levelup");
          obj.alive = false;
        }
      } else if (j.invuln <= 0) {
        var hitX = Math.abs(obj.x - j.x);
        var hitY = obj.kind === "tower" ? (j.y > -0.18 ? 0 : 1) : Math.abs(obj.y - j.y);
        if (hitX < 0.17 && hitY < 0.17) {
          obj.alive = false;
          state.shield = Math.max(0, state.shield - 25);
          state.streak = 0;
          state.overclocked = false;
          j.invuln = 1.1;
          state.shakeMag = 4.5; state.shakeTime = 0.25;
          spawnBurst(state, 0, 24, "brightRed", 18);
          spawnPopup(state, 0, -10, "HULL HIT!", "brightRed");
          emitSfx(state, state.shield > 0 ? "hurt" : "gameover");
          if (state.shield <= 0) {
            state.phase = "gameover";
            state.phaseTimer = 0;
          }
        }
      }
    }

    if (obj.z < 0.35) state.objects.splice(i, 1);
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
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

// =============================================================================
// 2.5D PERSPECTIVE VECTOR/PIXEL RENDERER
// =============================================================================
function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "orange": return pal.orange;
    case "cyan": return pal.cyan;
    case "green": return pal.green;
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
  var cx = viewW * 0.5;
  var sector = SECTORS[state.sectorIdx % SECTORS.length];
  var gridColor = palColor(pal, sector.gridCol);
  var sunColor = palColor(pal, sector.sunCol);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var j = state.jet;
  var horizonY = 128 - j.y * 28 + shakeY;

  // Sky gradient
  var skyGrad = ctx.createLinearGradient(0, 22, 0, horizonY);
  skyGrad.addColorStop(0, pal.darkerBg);
  skyGrad.addColorStop(1, pal.bg);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, horizonY + 2);

  // Ground plane gradient
  var gndGrad = ctx.createLinearGradient(0, horizonY, 0, WORLD_HEIGHT);
  gndGrad.addColorStop(0, pal.darkBg);
  gndGrad.addColorStop(1, pal.darkerBg);
  ctx.fillStyle = gndGrad;
  ctx.fillRect(0, horizonY, viewW, WORLD_HEIGHT - horizonY);

  // Stars in upper sky
  if (!pal.isLight || state.sectorIdx === 2) {
    for (var s = 0; s < state.stars.length; s++) {
      var st = state.stars[s];
      var sx = ((st.x * viewW - j.x * 36) % viewW + viewW) % viewW;
      var sy = 24 + st.y * (horizonY - 26);
      ctx.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(state.time * 2.5 + st.phase));
      ctx.fillStyle = (s % 6 === 0) ? pal.accent : pal.fg;
      ctx.fillRect(Math.round(sx), Math.round(sy), st.size, st.size);
    }
    ctx.globalAlpha = 1;
  }

  // Giant glowing Omarchy O-Maze Sun/Moon on the horizon!
  var sunX = cx - j.x * 34 + shakeX;
  var sunY = horizonY - 28;
  ctx.save();
  ctx.fillStyle = sunColor;
  ctx.globalAlpha = pal.isLight ? 0.35 : 0.25;
  ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(sunX, sunY, 32, 0, Math.PI * 2); ctx.fill();
  // Retro synthwave horizontal sun slices + Omarchy O-Maze core inside sun!
  ctx.fillStyle = pal.bg;
  for (var sl = 6; sl < 30; sl += 6) ctx.fillRect(sunX - 34, sunY + sl, 68, 2);
  ctx.strokeStyle = pal.darkerBg;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(sunX - 15, sunY - 15, 30, 30);
  ctx.strokeRect(sunX - 8, sunY - 8, 16, 16);
  ctx.restore();

  // Mountain ridge silhouettes along horizon
  ctx.fillStyle = pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.55 : 0.65;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (var mx = 0; mx <= viewW + 24; mx += 24) {
    var mh = 10 + Math.abs(Math.sin((mx + j.x * 55) * 0.022)) * 22 + Math.abs(Math.cos((mx + j.x * 55) * 0.048)) * 10;
    ctx.lineTo(mx, horizonY - mh);
  }
  ctx.lineTo(viewW, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Perspective Synthwave Ground Grid!
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  var vanishX = cx - j.x * 58 + shakeX;
  // Longitudinal radiating lines
  ctx.globalAlpha = pal.isLight ? 0.42 : 0.48;
  for (var gx = -10; gx <= 10; gx++) {
    var bottomX = vanishX + gx * 56;
    ctx.beginPath();
    ctx.moveTo(vanishX + gx * 8, horizonY);
    ctx.lineTo(bottomX, WORLD_HEIGHT - 14);
    ctx.stroke();
  }
  // Scrolling horizontal depth lines (exponential perspective spacing!)
  var zPhase = state.dist % 1.0;
  for (var gz = 0; gz < 12; gz++) {
    var depth = Math.max(0.06, (gz + (1 - zPhase)) / 12);
    var py = horizonY + (WORLD_HEIGHT - 14 - horizonY) * (depth * depth);
    ctx.globalAlpha = (pal.isLight ? 0.28 : 0.35) * (0.3 + depth * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(py) + 0.5);
    ctx.lineTo(viewW, Math.round(py) + 0.5);
    ctx.stroke();
  }
  // Horizon glow line
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = gridColor;
  ctx.fillRect(0, Math.round(horizonY), viewW, 1.5);
  ctx.globalAlpha = 1;

  // Helper to project 3D (x, y, z) -> 2D screen coords
  var fov = 210;
  function proj(x, y, z) {
    var inv = fov / Math.max(0.35, z);
    return {
      sx: cx + (x - j.x * 0.55) * inv + shakeX,
      sy: horizonY + (y - j.y * 0.45 + 0.14) * inv,
      sc: inv / 120
    };
  }

  // Sort 3D objects back-to-front (painter's algorithm!)
  var sorted = state.objects.slice().sort(function(a, b) { return b.z - a.z; });
  for (var oi = 0; oi < sorted.length; oi++) {
    var o = sorted[oi];
    if (!o.alive) continue;
    var p = proj(o.x, o.y, o.z);
    var depthFade = Math.max(0.25, Math.min(1.0, 1.15 - o.z / 12.5));
    ctx.globalAlpha = depthFade;

    if (o.kind === "ring") {
      // Glowing Omarchy O-Maze Warp Gate!
      var rSz = 36 * p.sc;
      ctx.strokeStyle = pal.brightCyan;
      ctx.lineWidth = Math.max(1.5, 3 * p.sc);
      ctx.strokeRect(p.sx - rSz, p.sy - rSz * 0.78, rSz * 2, rSz * 1.56);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = Math.max(1, 1.5 * p.sc);
      ctx.strokeRect(p.sx - rSz * 0.72, p.sy - rSz * 0.54, rSz * 1.44, rSz * 1.08);
    } else if (o.kind === "tower") {
      // Wireframe Monolith Tower rising from ground plane
      var tw = 22 * p.sc;
      var th = 88 * p.sc;
      var baseP = proj(o.x, 0.70, o.z);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(p.sx - tw * 0.5, baseP.sy - th, tw, th);
      ctx.strokeStyle = pal.brightMagenta;
      ctx.lineWidth = Math.max(1, 1.8 * p.sc);
      ctx.strokeRect(p.sx - tw * 0.5, baseP.sy - th, tw, th);
    } else if (o.kind === "drone") {
      var ds = 16 * p.sc;
      ctx.fillStyle = pal.brightRed;
      ctx.fillRect(p.sx - ds, p.sy - ds * 0.5, ds * 2, ds);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(p.sx - ds * 0.55, p.sy - ds * 0.2, ds * 0.35, ds * 0.35);
      ctx.fillRect(p.sx + ds * 0.2,  p.sy - ds * 0.2, ds * 0.35, ds * 0.35);
      // Lock-on diamond if aligned!
      if (Math.abs(o.x - j.x) < 0.24 && Math.abs(o.y - j.y) < 0.24) {
        ctx.strokeStyle = pal.brightGreen;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(p.sx - ds * 1.35, p.sy - ds * 0.9, ds * 2.7, ds * 1.8);
      }
    } else if (o.kind === "clock") {
      var cs = 15 * p.sc;
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, cs, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.darkerBg;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, cs * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.brightRed;
      ctx.lineWidth = Math.max(1, 1.5 * p.sc);
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy); ctx.lineTo(p.sx, p.sy - cs * 0.5);
      ctx.moveTo(p.sx, p.sy); ctx.lineTo(p.sx + Math.cos(state.time * 8) * cs * 0.5, p.sy + Math.sin(state.time * 8) * cs * 0.5);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Projected 3D Plasma Bolts
  for (var bi = 0; bi < state.bolts.length; bi++) {
    var bl = state.bolts[bi];
    var p1 = proj(bl.x, bl.y, bl.z);
    var p2 = proj(bl.x, bl.y, bl.z + 0.75);
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = Math.max(1.5, 3 * p1.sc);
    ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
  }

  // Afterburner speed lines at screen edges when boosting/overclocked!
  if (j.boostTimer > 0 || state.overclocked) {
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 1;
    for (var sl2 = 0; sl2 < 12; sl2++) {
      var ang = (sl2 / 12) * Math.PI * 2 + state.time * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 95, horizonY + Math.sin(ang) * 55);
      ctx.lineTo(cx + Math.cos(ang) * 230, horizonY + Math.sin(ang) * 140);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Targeting HUD Reticle projected ahead of jet
  var ret = proj(j.x, j.y, 4.5);
  ctx.strokeStyle = pal.brightGreen;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1;
  ctx.strokeRect(ret.sx - 9, ret.sy - 6, 18, 12);
  ctx.fillStyle = pal.brightGreen;
  ctx.fillRect(ret.sx - 1, ret.sy - 1, 2, 2);
  ctx.globalAlpha = 1;

  // Sector Cruiser Boss (3D projected ahead of jet)
  if (state.boss && state.boss.hp > 0) {
    var bs = state.boss;
    var bp = proj(bs.x, bs.y, bs.z);
    var bsz = 30 * bp.sc;
    ctx.fillStyle = bs.hurtTimer > 0 ? pal.brightFg : pal.brightRed;
    ctx.beginPath();
    ctx.moveTo(bp.sx, bp.sy - bsz * 0.55);
    ctx.lineTo(bp.sx + bsz * 1.4, bp.sy);
    ctx.lineTo(bp.sx + bsz * 0.7, bp.sy + bsz * 0.5);
    ctx.lineTo(bp.sx - bsz * 0.7, bp.sy + bsz * 0.5);
    ctx.lineTo(bp.sx - bsz * 1.4, bp.sy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bp.sx - bsz * 0.5, bp.sy - bsz * 0.12, bsz, bsz * 0.28);
    // Cruiser HP bar above hull
    var hbw = 44;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bp.sx - hbw * 0.5 - 1, bp.sy - bsz * 0.85 - 5, hbw + 2, 5);
    ctx.strokeStyle = pal.brightRed;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bp.sx - hbw * 0.5 - 1, bp.sy - bsz * 0.85 - 5, hbw + 2, 5);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(bp.sx - hbw * 0.5, bp.sy - bsz * 0.85 - 4, Math.round(hbw * (bs.hp / bs.maxHp)), 3);
  }

  // Sleek Vector-Pixel Fighter Jet (translucent shield shimmer when invuln + dark light-theme outline!)
  if (state.phase !== "gameover") {
    var jp = proj(j.x, j.y, 1.35);
    var jx = jp.sx;
    var jy = Math.min(WORLD_HEIGHT - 34, Math.max(58, jp.sy + 26));
    var totalRoll = j.roll + (j.barrelTimer > 0 ? (j.barrelTimer / 0.50) * Math.PI * 2 : 0);

    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(totalRoll);
    if (j.invuln > 0) {
      ctx.globalAlpha = 0.52 + 0.35 * Math.sin(state.time * 28);
      ctx.strokeStyle = pal.brightCyan;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    }

    // Swept wings
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(26, 8);
    ctx.lineTo(14, 10);
    ctx.lineTo(0, 5);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-26, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.isLight ? pal.brightFg : pal.brightCyan;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fuselage & canopy
    ctx.fillStyle = pal.brightFg;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(-2.5, -8, 5, 6);

    // Twin vertical tail fins
    ctx.fillStyle = pal.brightMagenta;
    ctx.fillRect(-8, -2, 2.5, 9);
    ctx.fillRect(5.5, -2, 2.5, 9);

    // Animated twin afterburner flames!
    var flameH = (j.boostTimer > 0 ? 15 : 8) + (Math.floor(state.time * 30) % 4);
    ctx.fillStyle = j.boostTimer > 0 ? pal.brightCyan : pal.brightYellow;
    ctx.fillRect(-6, 7, 3.5, flameH);
    ctx.fillRect(2.5, 7, 3.5, flameH);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Particles & Popups (centered on screen)
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(cx + pt.x), Math.round(horizonY + pt.y), pt.size, pt.size);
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

  // Minimalist Cockpit Corner Telemetry (ALT / MACH / SHIELD)
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText("MACH " + (state.speed * 1.2).toFixed(1), 10, WORLD_HEIGHT - 22);
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("ALT  " + Math.round(1200 - j.y * 900) + "m", 10, WORLD_HEIGHT - 32);
  ctx.textAlign = "right";
  ctx.fillStyle = state.shield > 35 ? pal.brightGreen : pal.brightRed;
  ctx.fillText("SHIELD " + Math.round(state.shield) + "%", viewW - 10, WORLD_HEIGHT - 22);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("RINGS " + state.ringsCleared + " • KILLS " + state.dronesDown, viewW - 10, WORLD_HEIGHT - 32);
  ctx.textAlign = "left";

  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 4);
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, 22, viewW, WORLD_HEIGHT - 22);
    ctx.globalAlpha = 1;
  }

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : gridColor;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("KERNEL FLIGHT", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = gridColor;
  ctx.fillText("SECTOR " + (state.sectorIdx + 1) + ": " + sector.name, viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 48, 232, 38, "PLAYER 1 JOINED!", "WASD BANK/PITCH • SPACE FIRE • SHIFT ROLL", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 108, 200, 40, "EJECTING...", "SCORE " + state.score + "  •  RELAUNCHING...", pal.brightRed, pal, 1);
  } else if (state.sectorBannerTimer > 0) {
    drawBanner(ctx, viewW, 48, 196, 24, "SECTOR " + (state.sectorIdx + 1) + " • " + sector.name, "", gridColor, pal, Math.min(1, state.sectorBannerTimer * 1.6));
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
    ctx.fillText("[WASD/ARROWS] FLY  [SPACE] CANNON  [SHIFT] ROLL  [I] INVERT Y  [1-4] SECTOR  [M] SOUND  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
  for (var sl3 = 0; sl3 < WORLD_HEIGHT; sl3 += 4) ctx.fillRect(0, sl3, viewW, 1);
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
