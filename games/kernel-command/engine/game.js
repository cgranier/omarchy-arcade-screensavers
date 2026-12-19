.pragma library

// =============================================================================
// KERNEL COMMAND — Neon Missile Command Defense of 6 Omarchy Desktop Nodes
// =============================================================================

var WORLD_HEIGHT = 292;
var ARENA_W = 460;
var ARENA_H = 256; // Playable space between top bar (22) and bottom bar (14)
var GROUND_Y = 234;
var RETICLE_SPEED = 220;
var INTERCEPTOR_SPEED = 300;
var CENTER_INTERCEPTOR_SPEED = 340;
var BLAST_MAX_R = 26;
var CHAIN_BLAST_MAX_R = 23;
var EMP_MAX_R = 92;
var EMP_COOLDOWN = 8.0;

var NODE_DEFS = [
  { name: "HYPR", x: 76,  colorKey: "brightCyan",    h: 16, w: 22 },
  { name: "NVIM", x: 126, colorKey: "brightGreen",   h: 19, w: 22 },
  { name: "BASH", x: 176, colorKey: "accent",        h: 15, w: 22 },
  { name: "ARCH", x: 284, colorKey: "brightMagenta", h: 19, w: 22 },
  { name: "WAYL", x: 334, colorKey: "brightYellow",  h: 16, w: 22 },
  { name: "PIPE", x: 384, colorKey: "orange",        h: 15, w: 22 }
];

var TURRET_DEFS = [
  { id: 0, label: "L", x: 32,  y: 224, maxAmmo: 10, speed: INTERCEPTOR_SPEED },
  { id: 1, label: "C", x: 230, y: 220, maxAmmo: 12, speed: CENTER_INTERCEPTOR_SPEED },
  { id: 2, label: "R", x: 428, y: 224, maxAmmo: 10, speed: INTERCEPTOR_SPEED }
];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function makeNodes() {
  var list = [];
  for (var i = 0; i < NODE_DEFS.length; i++) {
    var d = NODE_DEFS[i];
    list.push({
      id: i,
      name: d.name,
      x: d.x,
      y: GROUND_Y,
      w: d.w,
      h: d.h,
      colorKey: d.colorKey,
      alive: true,
      flashTimer: 0
    });
  }
  return list;
}

function makeTurrets() {
  var list = [];
  for (var i = 0; i < TURRET_DEFS.length; i++) {
    var d = TURRET_DEFS[i];
    list.push({
      id: d.id,
      label: d.label,
      x: d.x,
      y: d.y,
      ammo: d.maxAmmo,
      maxAmmo: d.maxAmmo,
      speed: d.speed,
      alive: true,
      recoil: 0,
      muzzleTimer: 0
    });
  }
  return list;
}

function makeStars() {
  var stars = [];
  for (var i = 0; i < 64; i++) {
    stars.push({
      x: (i * 83 + 17) % ARENA_W,
      y: (i * 47 + 9) % (GROUND_Y - 32),
      size: (i % 6 === 0) ? 2 : 1,
      phase: i * 0.63
    });
  }
  return stars;
}

function makeSkyline() {
  var bldgs = [];
  var bx = 4;
  var seed = 17;
  while (bx < ARENA_W - 8) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    var w = 10 + (seed % 14);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    var h = 10 + (seed % 26);
    bldgs.push({ x: bx, w: w, h: h });
    bx += w + 3 + (seed % 5);
  }
  return bldgs;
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
    waveClearTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    combo: 0,
    overclocked: false,
    newRecordEvent: null,
    sfxQueue: [],
    nextChainId: 1,
    chainCounts: {},
    reticle: {
      x: ARENA_W * 0.5,
      y: 112,
      fireCd: 0,
      empCd: 0,
      empFlash: 0
    },
    pointerActive: false,
    pointerX: ARENA_W * 0.5,
    pointerY: 112,
    nodes: makeNodes(),
    turrets: makeTurrets(),
    stars: makeStars(),
    skyline: makeSkyline(),
    meteors: [],
    comets: [],
    interceptors: [],
    blasts: [],
    particles: [],
    shockwaves: [],
    popups: [],
    waveSpawnRemaining: 0,
    spawnTimer: 0.4,
    cometTimer: 5.5,
    emergencyAmmoTimer: 0,
    aiAimX: ARENA_W * 0.5,
    aiAimY: 100,
    aiTargetId: -1,
    nextThreatId: 1,
    input: {
      left: false,
      right: false,
      up: false,
      down: false,
      primary: false,
      primaryQueued: false,
      empQueued: false
    }
  };

  startWaveState(state, startWave, false);
  return state;
}

function startWaveState(state, waveNum, awardRepair) {
  state.wave = Math.max(1, waveNum);
  state.waveBannerTimer = 1.5;
  state.waveClearTimer = 0;
  state.meteors = [];
  state.comets = [];
  state.interceptors = [];
  state.blasts = [];
  state.chainCounts = {};

  // Refill and repair all turrets on each wave
  for (var t = 0; t < state.turrets.length; t++) {
    state.turrets[t].alive = true;
    state.turrets[t].ammo = state.turrets[t].maxAmmo;
    state.turrets[t].recoil = 0;
    state.turrets[t].muzzleTimer = 0;
  }

  // Every 2 waves, restore 1 destroyed desktop node for comeback excitement
  if (awardRepair && state.wave % 2 === 1) {
    restoreOneNode(state);
  }

  state.waveSpawnRemaining = Math.min(28, 9 + state.wave * 3);
  state.spawnTimer = 0.45;
  state.cometTimer = Math.max(4.5, 7.5 - state.wave * 0.35);
}

function restoreOneNode(state) {
  for (var i = 0; i < state.nodes.length; i++) {
    if (!state.nodes[i].alive) {
      state.nodes[i].alive = true;
      state.nodes[i].flashTimer = 1.2;
      spawnShockwave(state, state.nodes[i].x, state.nodes[i].y - 10, 32, "brightGreen");
      spawnPopup(state, state.nodes[i].x, state.nodes[i].y - 22, state.nodes[i].name + " ONLINE!", "brightGreen");
      emitSfx(state, "levelup");
      return true;
    }
  }
  return false;
}

function countAliveNodes(state) {
  var c = 0;
  for (var i = 0; i < state.nodes.length; i++) {
    if (state.nodes[i].alive) c++;
  }
  return c;
}

function totalTurretAmmo(state) {
  var c = 0;
  for (var i = 0; i < state.turrets.length; i++) {
    if (state.turrets[i].alive) c += state.turrets[i].ammo;
  }
  return c;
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
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    var spd = 24 + Math.random() * 105;
    state.particles.push({
      x: x, y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: Math.random() < 0.4 ? 3 : 2,
      life: 0.28 + Math.random() * 0.36,
      maxLife: 0.64,
      colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({
    x: clamp(x, 38, ARENA_W - 38),
    y: clamp(y, 18, GROUND_Y - 12),
    vy: -20,
    text: text,
    colorKey: colorKey || "brightFg",
    life: 1.05,
    maxLife: 1.05
  });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({
    x: x, y: y, r: 4,
    maxR: maxR || 44,
    life: 0.30, maxLife: 0.30,
    colorKey: colorKey || "brightCyan"
  });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false;
  state.input.right = false;
  state.input.up = false;
  state.input.down = false;
  state.input.primary = false;
  state.input.primaryQueued = false;
  state.input.empQueued = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  state.pointerActive = false;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.waveBannerTimer = 0;
  state.hitstopTimer = 0.05;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "brightCyan";
  spawnShockwave(state, state.reticle.x, state.reticle.y, 48, "brightCyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  state.pointerActive = false;
  clearInputs(state);
  spawnPopup(state, state.reticle.x, state.reticle.y - 12, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.combo = 0;
  state.overclocked = false;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.nodes = makeNodes();
  state.turrets = makeTurrets();
  state.reticle.x = ARENA_W * 0.5;
  state.reticle.y = 112;
  state.reticle.fireCd = 0;
  state.reticle.empCd = 0;
  state.particles = [];
  state.shockwaves = [];
  state.popups = [];
  startWaveState(state, 1, false);
}

function nextStage(state) {
  if (countAliveNodes(state) === 0) state.nodes = makeNodes();
  state.phase = "playing";
  startWaveState(state, state.wave + 1, true);
}

function generateRandom(state) {
  nextStage(state);
}

function jumpToStage(state, idx) {
  state.nodes = makeNodes();
  state.phase = "playing";
  startWaveState(state, Math.max(1, (idx || 0) + 1), false);
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") {
    state.input.left = active;
    if (active) state.pointerActive = false;
  } else if (name === "right") {
    state.input.right = active;
    if (active) state.pointerActive = false;
  } else if (name === "up") {
    state.input.up = active;
    if (active) state.pointerActive = false;
  } else if (name === "down") {
    state.input.down = active;
    if (active) state.pointerActive = false;
  } else if (name === "primary") {
    if (active && !state.input.primary) state.input.primaryQueued = true;
    state.input.primary = active;
  } else if (name === "secondary" || name === "hold") {
    if (active) state.input.empQueued = true;
  }
}

function setPointer(state, normX, normY) {
  if (!state || !state.manualMode) return;
  var vw = state.lastViewW || ARENA_W;
  var ox = (vw - ARENA_W) * 0.5;
  if (typeof normX === "number" && isFinite(normX)) {
    state.pointerX = clamp(normX * vw - ox, 10, ARENA_W - 10);
    state.pointerActive = true;
  }
  if (typeof normY === "number" && isFinite(normY)) {
    state.pointerY = clamp(normY * WORLD_HEIGHT - 22, 12, GROUND_Y - 18);
    state.pointerActive = true;
  } else if (state.pointerActive) {
    state.pointerY = state.reticle.y;
  }
}

function pickGroundTarget(state) {
  var candidates = [];
  for (var i = 0; i < state.nodes.length; i++) {
    if (state.nodes[i].alive) {
      candidates.push({ x: state.nodes[i].x, y: GROUND_Y - 6, kind: "node", idx: i });
      // Weight surviving nodes higher so meteors threaten the desktop skyline
      candidates.push({ x: state.nodes[i].x, y: GROUND_Y - 6, kind: "node", idx: i });
    }
  }
  for (var t = 0; t < state.turrets.length; t++) {
    if (state.turrets[t].alive) {
      candidates.push({ x: state.turrets[t].x, y: state.turrets[t].y, kind: "turret", idx: t });
    }
  }
  if (candidates.length === 0) {
    return { x: 40 + Math.random() * (ARENA_W - 80), y: GROUND_Y, kind: "ground", idx: -1 };
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function spawnMeteor(state, isMirv, sx, sy, targetOverride) {
  var startX = (typeof sx === "number") ? sx : (22 + Math.random() * (ARENA_W - 44));
  var startY = (typeof sy === "number") ? sy : 2;
  var tgt = targetOverride || pickGroundTarget(state);
  var dx = tgt.x - startX;
  var dy = tgt.y - startY;
  var dist = Math.max(1, Math.hypot(dx, dy));
  var baseSpd = 27 + Math.min(34, (state.wave - 1) * 4.5) + Math.random() * 9;
  if (isMirv) baseSpd *= 0.92;
  state.meteors.push({
    id: state.nextThreatId++,
    kind: isMirv ? "mirv" : "meteor",
    sx: startX,
    sy: startY,
    x: startX,
    y: startY,
    tx: tgt.x,
    ty: tgt.y,
    vx: (dx / dist) * baseSpd,
    vy: (dy / dist) * baseSpd,
    speed: baseSpd,
    r: isMirv ? 5.5 : 4.0,
    splitY: isMirv ? (62 + Math.random() * 52) : 9999,
    targetKind: tgt.kind,
    targetIdx: tgt.idx
  });
}

function spawnComet(state) {
  var fromLeft = Math.random() < 0.5;
  var startX = fromLeft ? -10 : ARENA_W + 10;
  var startY = 26 + Math.random() * 44;
  var spd = 56 + Math.min(24, state.wave * 3);
  state.comets.push({
    id: state.nextThreatId++,
    x: startX,
    y: startY,
    vx: fromLeft ? spd : -spd,
    vy: (Math.random() - 0.5) * 8,
    r: 7.5,
    trail: []
  });
  emitSfx(state, "clock");
}

function findNearestArmedTurret(state, tx, ty) {
  var best = null;
  var bestScore = 1e9;
  for (var i = 0; i < state.turrets.length; i++) {
    var tr = state.turrets[i];
    if (!tr.alive || tr.ammo <= 0) continue;
    var d = Math.hypot(tx - tr.x, ty - tr.y);
    // Slight preference for center silo on close ties
    var score = d - (tr.id === 1 ? 10 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = tr;
    }
  }
  return best;
}

function fireInterceptor(state, tx, ty) {
  var aimX = clamp(tx, 10, ARENA_W - 10);
  var aimY = clamp(ty, 10, GROUND_Y - 16);
  var tr = findNearestArmedTurret(state, aimX, aimY);
  if (!tr) {
    emitSfx(state, "lock");
    return false;
  }
  tr.ammo--;
  tr.recoil = 0.14;
  tr.muzzleTimer = 0.12;
  var sx = tr.x;
  var sy = tr.y - 6;
  var dx = aimX - sx;
  var dy = aimY - sy;
  var dist = Math.max(1, Math.hypot(dx, dy));
  state.interceptors.push({
    sx: sx,
    sy: sy,
    x: sx,
    y: sy,
    tx: aimX,
    ty: aimY,
    vx: (dx / dist) * tr.speed,
    vy: (dy / dist) * tr.speed,
    speed: tr.speed,
    distLeft: dist,
    colorKey: tr.id === 1 ? "brightCyan" : "accent"
  });
  state.reticle.fireCd = 0.14;
  emitSfx(state, "jump");
  return true;
}

function spawnBlast(state, x, y, maxR, colorKey, chainId, chainDepth, isEmp) {
  var cid = chainId || (state.nextChainId++);
  if (!state.chainCounts[cid]) state.chainCounts[cid] = 0;
  state.blasts.push({
    x: x,
    y: y,
    r: isEmp ? 8 : 4,
    maxR: maxR || BLAST_MAX_R,
    age: 0,
    expandDur: isEmp ? 0.34 : 0.24,
    holdDur: isEmp ? 0.16 : 0.24,
    fadeDur: isEmp ? 0.26 : 0.24,
    colorKey: colorKey || "brightCyan",
    chainId: cid,
    chainDepth: chainDepth || 0,
    isEmp: !!isEmp
  });
}

function triggerEmpPulse(state) {
  if (state.reticle.empCd > 0) return false;
  state.reticle.empCd = EMP_COOLDOWN;
  state.reticle.empFlash = 0.45;
  var cx = state.reticle.x;
  var cy = state.reticle.y;
  spawnBlast(state, cx, cy, EMP_MAX_R, "brightCyan", state.nextChainId++, 0, true);
  spawnShockwave(state, cx, cy, EMP_MAX_R + 14, "brightCyan");
  spawnPopup(state, cx, cy - 12, "EMP DOME PULSE!", "brightCyan");
  state.impactFlashTimer = 0.07;
  state.impactFlashColor = "brightCyan";
  state.shakeMag = 3.2;
  state.shakeTime = 0.20;
  emitSfx(state, "dash");
  return true;
}

function awardInterceptKill(state, x, y, basePts, colorKey, blast, customLabel) {
  var cid = blast.chainId;
  state.chainCounts[cid] = (state.chainCounts[cid] || 0) + 1;
  var chainN = state.chainCounts[cid];

  state.combo++;
  if (state.combo >= 8 && !state.overclocked) {
    state.overclocked = true;
    spawnPopup(state, ARENA_W * 0.5, 42, "OVERCLOCKED! 2X", "brightGreen");
    emitSfx(state, "levelup");
  }

  var chainMult = chainN >= 4 ? 3 : (chainN >= 2 ? chainN : 1);
  var ocMult = state.overclocked ? 2 : 1;
  var pts = basePts * chainMult * ocMult;
  state.score += pts;

  // Chain-reaction secondary detonation dome!
  if (blast.chainDepth < 4) {
    spawnBlast(state, x, y, CHAIN_BLAST_MAX_R, chainN >= 2 ? "brightYellow" : "brightCyan", cid, blast.chainDepth + 1, false);
  }
  spawnBurst(state, x, y, colorKey, 10 + Math.min(10, chainN * 2));

  if (chainN >= 3) {
    spawnPopup(state, x, y - 8, "CHAIN x" + chainN + "! +" + pts, "brightYellow");
    state.shakeMag = Math.max(state.shakeMag, 2.5);
    state.shakeTime = Math.max(state.shakeTime, 0.14);
    emitSfx(state, chainN >= 4 ? "tetris" : "clear3", chainN);
  } else if (chainN === 2) {
    spawnPopup(state, x, y - 6, "CHAIN x2! +" + pts, "brightCyan");
    emitSfx(state, "clear2", chainN);
  } else if (customLabel) {
    spawnPopup(state, x, y - 6, customLabel + " +" + pts, colorKey);
    emitSfx(state, "bosshit");
  } else {
    emitSfx(state, "stomp", state.combo);
  }
}

function isThreatAlreadyCovered(state, m) {
  // Check if an active blast already overlaps or will soon overlap this meteor
  for (var b = 0; b < state.blasts.length; b++) {
    var bl = state.blasts[b];
    if (Math.hypot(m.x - bl.x, m.y - bl.y) < bl.maxR + 10) return true;
  }
  // Check if an in-flight interceptor is already converging near this meteor's future position
  for (var k = 0; k < state.interceptors.length; k++) {
    var ic = state.interceptors[k];
    var tFlight = ic.distLeft / ic.speed;
    var predX = m.x + m.vx * tFlight;
    var predY = m.y + m.vy * tFlight;
    if (Math.hypot(predX - ic.tx, predY - ic.ty) < BLAST_MAX_R * 0.92) return true;
  }
  return false;
}

function computeAi(state, dt) {
  var ret = state.reticle;
  var bestThreat = null;
  var bestPriority = -1e9;
  var lowDangerCount = 0;

  for (var i = 0; i < state.meteors.length; i++) {
    var m = state.meteors[i];
    if (m.y > 168) lowDangerCount++;
    var covered = isThreatAlreadyCovered(state, m);
    var priority = m.y * 1.35;
    if (m.targetKind === "node" && m.targetIdx >= 0 && state.nodes[m.targetIdx].alive) {
      priority += 65;
    }
    if (m.kind === "mirv") priority += 55;
    if (covered) priority -= 160;
    if (priority > bestPriority) {
      bestPriority = priority;
      bestThreat = { obj: m, isComet: false, covered: covered };
    }
  }

  for (var c = 0; c < state.comets.length; c++) {
    var cm = state.comets[c];
    if (cm.x < 30 || cm.x > ARENA_W - 30) continue;
    var cCovered = isThreatAlreadyCovered(state, cm);
    var cPri = 145 - (cCovered ? 160 : 0);
    if (cPri > bestPriority) {
      bestPriority = cPri;
      bestThreat = { obj: cm, isComet: true, covered: cCovered };
    }
  }

  if (bestThreat && !bestThreat.covered) {
    var tgt = bestThreat.obj;
    // Two-pass velocity lead calculation using nearest armed turret
    var aimX = tgt.x;
    var aimY = tgt.y;
    var tr = findNearestArmedTurret(state, aimX, aimY) || state.turrets[1];
    for (var pass = 0; pass < 2; pass++) {
      var d = Math.hypot(aimX - tr.x, aimY - (tr.y - 6));
      var leadT = d / tr.speed;
      aimX = clamp(tgt.x + tgt.vx * leadT, 18, ARENA_W - 18);
      aimY = clamp(tgt.y + tgt.vy * leadT, 16, GROUND_Y - 22);
    }
    state.aiAimX = aimX;
    state.aiAimY = aimY;
  } else {
    // Graceful patrol sweep across the sky when waiting
    state.aiAimX = ARENA_W * 0.5 + Math.sin(state.time * 1.1) * 110;
    state.aiAimY = 98 + Math.cos(state.time * 1.7) * 24;
  }

  var dx = state.aiAimX - ret.x;
  var dy = state.aiAimY - ret.y;
  var dist = Math.hypot(dx, dy);
  var aiSpd = 285;
  if (dist > 1) {
    var step = Math.min(dist, aiSpd * dt);
    ret.x = clamp(ret.x + (dx / dist) * step, 10, ARENA_W - 10);
    ret.y = clamp(ret.y + (dy / dist) * step, 12, GROUND_Y - 18);
  }

  // Emergency EMP save if multiple meteors are perilously close to nodes
  if (lowDangerCount >= 2 && ret.empCd <= 0 && bestThreat && bestThreat.obj.y > 164 && dist < 24) {
    triggerEmpPulse(state);
    return;
  }

  if (bestThreat && !bestThreat.covered && dist < 10 && ret.fireCd <= 0) {
    fireInterceptor(state, state.aiAimX, state.aiAimY);
  }
}

function handleMeteorGroundImpact(state, m) {
  spawnBurst(state, m.x, GROUND_Y - 4, "brightRed", 18);
  spawnShockwave(state, m.x, GROUND_Y - 4, 34, "brightRed");
  state.shakeMag = 4.2;
  state.shakeTime = 0.24;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "brightRed";
  state.combo = 0;
  state.overclocked = false;

  // Check if meteor hit an alive node
  var hitNode = null;
  for (var i = 0; i < state.nodes.length; i++) {
    var nd = state.nodes[i];
    if (nd.alive && Math.abs(m.x - nd.x) <= nd.w * 0.65) {
      hitNode = nd;
      break;
    }
  }
  if (hitNode) {
    hitNode.alive = false;
    spawnPopup(state, hitNode.x, GROUND_Y - 22, hitNode.name + " DOWN!", "brightRed");
    emitSfx(state, countAliveNodes(state) > 0 ? "hurt" : "gameover");
  } else {
    // Check if meteor hit an active turret
    var hitTurret = null;
    for (var t = 0; t < state.turrets.length; t++) {
      var tr = state.turrets[t];
      if (tr.alive && Math.abs(m.x - tr.x) <= 14) {
        hitTurret = tr;
        break;
      }
    }
    if (hitTurret) {
      hitTurret.alive = false;
      hitTurret.ammo = 0;
      spawnPopup(state, hitTurret.x, hitTurret.y - 16, "SILO OFFLINE!", "orange");
      emitSfx(state, "hurt");
    } else {
      emitSfx(state, "lock");
    }
  }

  if (countAliveNodes(state) <= 0) {
    state.phase = "gameover";
    state.phaseTimer = 0;
  }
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
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  // Turret recoil / muzzle & node flash timers
  for (var ti = 0; ti < state.turrets.length; ti++) {
    var tr = state.turrets[ti];
    if (tr.recoil > 0) tr.recoil = Math.max(0, tr.recoil - dt);
    if (tr.muzzleTimer > 0) tr.muzzleTimer = Math.max(0, tr.muzzleTimer - dt);
  }
  for (var ni = 0; ni < state.nodes.length; ni++) {
    if (state.nodes[ni].flashTimer > 0) state.nodes[ni].flashTimer = Math.max(0, state.nodes[ni].flashTimer - dt);
  }

  var ret = state.reticle;
  if (ret.fireCd > 0) ret.fireCd = Math.max(0, ret.fireCd - dt);
  if (ret.empCd > 0) ret.empCd = Math.max(0, ret.empCd - dt);
  if (ret.empFlash > 0) ret.empFlash = Math.max(0, ret.empFlash - dt);

  // Emergency reserve trickle if every turret is out of ammo (prevents stalemate)
  if (totalTurretAmmo(state) === 0) {
    state.emergencyAmmoTimer += dt;
    if (state.emergencyAmmoTimer >= 1.25) {
      state.emergencyAmmoTimer = 0;
      for (var et = 0; et < state.turrets.length; et++) {
        if (state.turrets[et].alive) {
          state.turrets[et].ammo = Math.min(state.turrets[et].maxAmmo, state.turrets[et].ammo + 1);
          break;
        }
      }
      // If all 3 turrets were knocked offline, bring center reserve online with 2 missiles
      if (totalTurretAmmo(state) === 0) {
        state.turrets[1].alive = true;
        state.turrets[1].ammo = 2;
      }
    }
  } else {
    state.emergencyAmmoTimer = 0;
  }

  // Reticle & weapon control (Manual or Smart Auto-AI)
  if (state.manualMode) {
    var mx = 0;
    var my = 0;
    if (state.input.left) mx -= 1;
    if (state.input.right) mx += 1;
    if (state.input.up) my -= 1;
    if (state.input.down) my += 1;

    if (mx !== 0 || my !== 0) {
      var len = Math.hypot(mx, my);
      ret.x = clamp(ret.x + (mx / len) * RETICLE_SPEED * dt, 10, ARENA_W - 10);
      ret.y = clamp(ret.y + (my / len) * RETICLE_SPEED * dt, 12, GROUND_Y - 18);
    } else if (state.pointerActive) {
      var follow = Math.min(1, 24 * dt);
      ret.x += (clamp(state.pointerX, 10, ARENA_W - 10) - ret.x) * follow;
      ret.y += (clamp(state.pointerY, 12, GROUND_Y - 18) - ret.y) * follow;
    }

    if (state.input.empQueued) {
      state.input.empQueued = false;
      triggerEmpPulse(state);
    }

    if ((state.input.primaryQueued || state.input.primary) && ret.fireCd <= 0) {
      state.input.primaryQueued = false;
      fireInterceptor(state, ret.x, ret.y);
    }
  } else {
    computeAi(state, dt);
  }

  // Wave clear pause before next wave
  if (state.waveClearTimer > 0) {
    state.waveClearTimer -= dt;
    if (state.waveClearTimer <= 0) {
      startWaveState(state, state.wave + 1, true);
    }
  } else {
    // Spawn staggered salvos of Bug Meteors & Fork-Bomb MIRVs (including tight clusters for chain blasts!)
    if (state.waveSpawnRemaining > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        var salvo = Math.min(state.waveSpawnRemaining, (Math.random() < 0.45 ? 2 : 3));
        var mirvChance = Math.min(0.42, 0.16 + (state.wave - 1) * 0.05);
        var useCluster = salvo >= 2 && Math.random() < 0.68;
        var clusterX = 48 + Math.random() * (ARENA_W - 96);
        var sharedTarget = useCluster ? pickGroundTarget(state) : null;
        for (var sv = 0; sv < salvo; sv++) {
          var isMirv = (sv === 0 && Math.random() < mirvChance);
          if (useCluster) {
            var sx = clamp(clusterX + (sv - (salvo - 1) * 0.5) * 18 + (Math.random() - 0.5) * 8, 22, ARENA_W - 22);
            var sy = 2 + sv * 5;
            spawnMeteor(state, isMirv, sx, sy, sv < 2 ? sharedTarget : null);
          } else {
            spawnMeteor(state, isMirv);
          }
          state.waveSpawnRemaining--;
        }
        state.spawnTimer = Math.max(0.85, 1.95 - state.wave * 0.12) + Math.random() * 0.50;
      }
    }

    // Periodic Golden Clock Comets
    state.cometTimer -= dt;
    if (state.cometTimer <= 0 && state.comets.length === 0) {
      spawnComet(state);
      state.cometTimer = Math.max(7.5, 12.0 - state.wave * 0.45);
    }
  }

  // Update in-flight interceptors
  for (var ii = state.interceptors.length - 1; ii >= 0; ii--) {
    var ic = state.interceptors[ii];
    var stepD = ic.speed * dt;
    if (stepD >= ic.distLeft) {
      spawnBlast(state, ic.tx, ic.ty, BLAST_MAX_R, ic.colorKey, state.nextChainId++, 0, false);
      spawnBurst(state, ic.tx, ic.ty, ic.colorKey, 8);
      emitSfx(state, "clear1");
      state.interceptors.splice(ii, 1);
    } else {
      ic.x += ic.vx * dt;
      ic.y += ic.vy * dt;
      ic.distLeft -= stepD;
    }
  }

  // Update expanding / lingering interceptor blasts
  for (var bi = state.blasts.length - 1; bi >= 0; bi--) {
    var bl = state.blasts[bi];
    bl.age += dt;
    var totalDur = bl.expandDur + bl.holdDur + bl.fadeDur;
    if (bl.age >= totalDur) {
      state.blasts.splice(bi, 1);
      continue;
    }
    if (bl.age < bl.expandDur) {
      var tExp = bl.age / bl.expandDur;
      // Smooth ease-out bloom
      bl.r = bl.maxR * (1 - (1 - tExp) * (1 - tExp));
    } else if (bl.age < bl.expandDur + bl.holdDur) {
      bl.r = bl.maxR;
    } else {
      var tFade = (bl.age - bl.expandDur - bl.holdDur) / bl.fadeDur;
      bl.r = bl.maxR * (1 - tFade * 0.65);
    }
  }

  // Update Bug Meteors & Fork-Bomb MIRVs + check blast interceptions
  for (var mi = state.meteors.length - 1; mi >= 0; mi--) {
    var m = state.meteors[mi];
    m.x += m.vx * dt;
    m.y += m.vy * dt;

    // Fork-Bomb MIRV split!
    if (m.kind === "mirv" && m.y >= m.splitY) {
      var splitCount = state.wave >= 3 ? 3 : 2;
      spawnBurst(state, m.x, m.y, "brightMagenta", 8);
      spawnPopup(state, m.x, m.y - 6, "FORK BOMB!", "brightMagenta");
      emitSfx(state, "rotate");
      for (var sp = 0; sp < splitCount; sp++) {
        spawnMeteor(state, false, m.x, m.y);
      }
      state.meteors.splice(mi, 1);
      continue;
    }

    // Check interception by any active blast dome
    var hitBlast = null;
    for (var bj = 0; bj < state.blasts.length; bj++) {
      var bl2 = state.blasts[bj];
      if (Math.hypot(m.x - bl2.x, m.y - bl2.y) <= bl2.r + m.r) {
        hitBlast = bl2;
        break;
      }
    }
    if (hitBlast) {
      var isMirvKill = m.kind === "mirv";
      awardInterceptKill(
        state,
        m.x,
        m.y,
        isMirvKill ? 250 : 100,
        isMirvKill ? "brightMagenta" : "brightRed",
        hitBlast,
        isMirvKill ? "FORK KILLED!" : ""
      );
      state.meteors.splice(mi, 1);
      continue;
    }

    // Ground impact check
    if (m.y >= GROUND_Y - 4) {
      handleMeteorGroundImpact(state, m);
      state.meteors.splice(mi, 1);
      if (state.phase === "gameover") break;
    }
  }

  // Update Golden Clock Comets + check blast interceptions
  for (var ci = state.comets.length - 1; ci >= 0; ci--) {
    var cm = state.comets[ci];
    cm.trail.push({ x: cm.x, y: cm.y });
    if (cm.trail.length > 12) cm.trail.shift();
    cm.x += cm.vx * dt;
    cm.y += cm.vy * dt;
    if (cm.x < -24 || cm.x > ARENA_W + 24) {
      state.comets.splice(ci, 1);
      continue;
    }
    var hitCometBlast = null;
    for (var bk = 0; bk < state.blasts.length; bk++) {
      var bl3 = state.blasts[bk];
      if (Math.hypot(cm.x - bl3.x, cm.y - bl3.y) <= bl3.r + cm.r) {
        hitCometBlast = bl3;
        break;
      }
    }
    if (hitCometBlast) {
      awardInterceptKill(state, cm.x, cm.y, 400, "brightYellow", hitCometBlast, "CLOCK COMET!");
      spawnShockwave(state, cm.x, cm.y, 52, "brightYellow");
      // Refill ammo & shave EMP cooldown & restore a node if needed
      for (var rt = 0; rt < state.turrets.length; rt++) {
        state.turrets[rt].alive = true;
        state.turrets[rt].ammo = Math.min(state.turrets[rt].maxAmmo, state.turrets[rt].ammo + 4);
      }
      state.reticle.empCd = Math.max(0, state.reticle.empCd - 3.5);
      restoreOneNode(state);
      state.comets.splice(ci, 1);
    }
  }

  // Wave Clear check
  if (state.phase === "playing" && state.waveClearTimer <= 0 &&
      state.waveSpawnRemaining <= 0 && state.meteors.length === 0) {
    var aliveN = countAliveNodes(state);
    var ammoLeft = totalTurretAmmo(state);
    var waveBonus = aliveN * 100 + ammoLeft * 10;
    state.score += waveBonus;
    state.waveClearTimer = 1.45;
    spawnShockwave(state, ARENA_W * 0.5, 118, 95, "brightGreen");
    spawnPopup(state, ARENA_W * 0.5, 108, "WAVE " + state.wave + " CLEAR! +" + waveBonus, "brightGreen");
    if (aliveN === 6) {
      spawnPopup(state, ARENA_W * 0.5, 124, "ALL 6 NODES INTACT!", "brightCyan");
    }
    emitSfx(state, "victory");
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
    p.vy += 85 * dt;
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s];
    sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(s, 1); continue; }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "orange": return pal.orange;
    case "red": return pal.red;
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
  state.lastViewW = viewW;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Sky backdrop gradient
  var bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, pal.darkerBg);
  bgGrad.addColorStop(0.68, pal.bg);
  bgGrad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - ARENA_W) * 0.5 + shakeX);
  var oy = Math.round(22 + shakeY);

  // Arena frame & clipped playfield
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, ARENA_W, ARENA_H);
  ctx.clip();

  // Twinkling stars
  for (var stIdx = 0; stIdx < state.stars.length; stIdx++) {
    var st = state.stars[stIdx];
    var tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(state.time * 2.4 + st.phase));
    ctx.globalAlpha = pal.isLight ? tw * 0.45 : tw;
    ctx.fillStyle = (stIdx % 6 === 0) ? pal.accent : pal.fg;
    ctx.fillRect(Math.round(ox + st.x), Math.round(oy + st.y), st.size, st.size);
  }
  ctx.globalAlpha = 1;

  // Subtle radar horizon grid arcs
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = pal.isLight ? 0.16 : 0.12;
  ctx.lineWidth = 1;
  for (var gr = 1; gr <= 3; gr++) {
    ctx.beginPath();
    ctx.arc(ox + ARENA_W * 0.5, oy + GROUND_Y, gr * 72, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Distant neon skyline silhouette behind the 6 desktop nodes
  ctx.fillStyle = pal.darkBg;
  ctx.globalAlpha = pal.isLight ? 0.55 : 0.72;
  for (var sb = 0; sb < state.skyline.length; sb++) {
    var b = state.skyline[sb];
    ctx.fillRect(ox + b.x, oy + GROUND_Y - b.h, b.w, b.h);
  }
  ctx.globalAlpha = 1;

  // Glowing skyline ridge line
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(ox, oy + GROUND_Y, ARENA_W, ARENA_H - GROUND_Y);
  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.globalAlpha = pal.isLight ? 0.75 : 0.65;
  ctx.fillRect(ox, oy + GROUND_Y, ARENA_W, 1.5);
  ctx.globalAlpha = 1;

  // 6 Glowing Omarchy Desktop Nodes
  for (var ni = 0; ni < state.nodes.length; ni++) {
    var nd = state.nodes[ni];
    var nx = Math.round(ox + nd.x);
    var ny = Math.round(oy + nd.y);
    var ncol = palColor(pal, nd.colorKey);
    if (nd.alive) {
      // Soft glow halo
      ctx.fillStyle = ncol;
      ctx.globalAlpha = pal.isLight ? 0.16 : 0.22;
      ctx.fillRect(nx - 13, ny - nd.h - 3, 26, nd.h + 3);
      ctx.globalAlpha = 1;

      // Stepped cyber-city towers
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(nx - 10, ny - nd.h + 3, 6, nd.h - 3);
      ctx.fillRect(nx - 3, ny - nd.h, 7, nd.h);
      ctx.fillRect(nx + 5, ny - nd.h + 5, 5, nd.h - 5);

      // Neon roof & outline trims
      ctx.fillStyle = nd.flashTimer > 0 ? pal.brightFg : ncol;
      ctx.fillRect(nx - 10, ny - nd.h + 3, 6, 1.5);
      ctx.fillRect(nx - 3, ny - nd.h, 7, 1.5);
      ctx.fillRect(nx + 5, ny - nd.h + 5, 5, 1.5);
      // Spire beacon
      ctx.fillRect(nx, ny - nd.h - 3, 1.5, 3);
      // Glowing windows
      var winPulse = 0.65 + 0.35 * Math.sin(state.time * 4 + ni * 1.3);
      ctx.globalAlpha = winPulse;
      ctx.fillStyle = ncol;
      ctx.fillRect(nx - 8, ny - nd.h + 6, 2, 2);
      ctx.fillRect(nx - 8, ny - nd.h + 10, 2, 2);
      ctx.fillRect(nx - 1, ny - nd.h + 3, 3, 2);
      ctx.fillRect(nx - 1, ny - nd.h + 7, 3, 2);
      ctx.fillRect(nx - 1, ny - nd.h + 11, 3, 2);
      ctx.fillRect(nx + 6.5, ny - nd.h + 8, 2, 2);
      ctx.globalAlpha = 1;

      // Crisp node label on ridge
      ctx.font = "bold 6.5px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = ncol;
      ctx.fillText(nd.name, nx, ny + 10);
    } else {
      // Smoking destroyed crater
      ctx.fillStyle = pal.muted;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(nx - 9, ny - 3, 18, 3);
      ctx.fillRect(nx - 5, ny - 5, 8, 2);
      ctx.font = "bold 6px monospace";
      ctx.textAlign = "center";
      ctx.fillText(nd.name, nx, ny + 10);
      ctx.globalAlpha = 1;
    }
  }
  ctx.textAlign = "left";

  // 3 Defense Turrets + Ammo Pips
  for (var ti = 0; ti < state.turrets.length; ti++) {
    var tr = state.turrets[ti];
    var tx = Math.round(ox + tr.x);
    var ty = Math.round(oy + tr.y);
    var tCol = tr.alive ? (tr.id === 1 ? pal.brightCyan : pal.accent) : pal.muted;

    // Armored mound
    ctx.fillStyle = pal.darkBg;
    ctx.strokeStyle = tCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tx - 15, oy + GROUND_Y);
    ctx.lineTo(tx - 9, ty - 2);
    ctx.lineTo(tx + 9, ty - 2);
    ctx.lineTo(tx + 15, oy + GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (tr.alive) {
      // Aiming turret barrel tracking reticle
      var ang = Math.atan2(state.reticle.y - (tr.y - 3), state.reticle.x - tr.x);
      var barrelLen = 8 - tr.recoil * 16;
      ctx.strokeStyle = pal.brightFg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 3);
      ctx.lineTo(tx + Math.cos(ang) * barrelLen, ty - 3 + Math.sin(ang) * barrelLen);
      ctx.stroke();

      // Core dome
      ctx.fillStyle = tCol;
      ctx.beginPath();
      ctx.arc(tx, ty - 2, 3.5, Math.PI, Math.PI * 2);
      ctx.fill();

      if (tr.muzzleTimer > 0) {
        ctx.fillStyle = pal.brightYellow;
        ctx.beginPath();
        ctx.arc(tx + Math.cos(ang) * (barrelLen + 2), ty - 3 + Math.sin(ang) * (barrelLen + 2), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ammo pips neatly arrayed below mound
    var cols = Math.ceil(tr.maxAmmo / 2);
    for (var ap = 0; ap < tr.maxAmmo; ap++) {
      var row = Math.floor(ap / cols);
      var col = ap % cols;
      var px = tx - (cols * 4 - 2) * 0.5 + col * 4;
      var py = oy + GROUND_Y + 4 + row * 4;
      ctx.fillStyle = (tr.alive && ap < tr.ammo) ? (tr.ammo <= 3 ? pal.brightYellow : tCol) : pal.muted;
      ctx.globalAlpha = (tr.alive && ap < tr.ammo) ? 0.95 : 0.25;
      ctx.fillRect(Math.round(px), Math.round(py), 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
  }

  // Incoming Bug Meteors & Fork-Bomb MIRVs
  for (var mi = 0; mi < state.meteors.length; mi++) {
    var m = state.meteors[mi];
    var isMirv = m.kind === "mirv";
    var mCol = isMirv ? pal.brightMagenta : pal.brightRed;

    // Crisp neon trail
    ctx.strokeStyle = mCol;
    ctx.globalAlpha = pal.isLight ? 0.78 : 0.62;
    ctx.lineWidth = isMirv ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(ox + m.sx, oy + m.sy);
    ctx.lineTo(ox + m.x, oy + m.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Glowing warhead
    ctx.fillStyle = mCol;
    ctx.beginPath();
    ctx.arc(ox + m.x, oy + m.y, isMirv ? 3.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (isMirv) {
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ox + m.x, oy + m.y, 5.5 + Math.sin(state.time * 16 + m.id) * 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = pal.isLight ? pal.darkerBg : "#ffffff";
    ctx.fillRect(Math.round(ox + m.x - 1), Math.round(oy + m.y - 1), 2, 2);
  }

  // Golden Clock Comets
  for (var ci = 0; ci < state.comets.length; ci++) {
    var cm = state.comets[ci];
    for (var cti = 0; cti < cm.trail.length; cti++) {
      var ct = cm.trail[cti];
      ctx.globalAlpha = (cti / cm.trail.length) * 0.65;
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.arc(ox + ct.x, oy + ct.y, 1.5 + (cti / cm.trail.length) * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.brightYellow;
    ctx.beginPath();
    ctx.arc(ox + cm.x, oy + cm.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.isLight ? pal.brightFg : "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Tiny clock hands inside comet!
    ctx.strokeStyle = pal.darkerBg;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ox + cm.x, oy + cm.y);
    ctx.lineTo(ox + cm.x, oy + cm.y - 3.2);
    ctx.moveTo(ox + cm.x, oy + cm.y);
    ctx.lineTo(ox + cm.x + 2.5, oy + cm.y + 1);
    ctx.stroke();
  }

  // In-flight Interceptors + target 'X' markers
  for (var ii = 0; ii < state.interceptors.length; ii++) {
    var ic = state.interceptors[ii];
    var icCol = palColor(pal, ic.colorKey);
    ctx.strokeStyle = icCol;
    ctx.globalAlpha = pal.isLight ? 0.85 : 0.72;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ox + ic.sx, oy + ic.sy);
    ctx.lineTo(ox + ic.x, oy + ic.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Bright missile nose
    ctx.fillStyle = pal.isLight ? pal.brightFg : "#ffffff";
    ctx.fillRect(Math.round(ox + ic.x - 1.5), Math.round(oy + ic.y - 1.5), 3, 3);

    // Target X marker
    ctx.strokeStyle = icCol;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(ox + ic.tx - 3, oy + ic.ty - 3);
    ctx.lineTo(ox + ic.tx + 3, oy + ic.ty + 3);
    ctx.moveTo(ox + ic.tx + 3, oy + ic.ty - 3);
    ctx.lineTo(ox + ic.tx - 3, oy + ic.ty + 3);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Expanding Glowing Interceptor Blast Domes (and EMP Pulse Dome!)
  for (var bi = 0; bi < state.blasts.length; bi++) {
    var bl = state.blasts[bi];
    var totalD = bl.expandDur + bl.holdDur + bl.fadeDur;
    var fadeAlpha = bl.age > (bl.expandDur + bl.holdDur)
      ? Math.max(0, 1 - (bl.age - bl.expandDur - bl.holdDur) / bl.fadeDur)
      : 1;
    var bCol = palColor(pal, bl.colorKey);

    // Outer glowing shockwave dome fill
    ctx.globalAlpha = fadeAlpha * (bl.isEmp ? 0.20 : (pal.isLight ? 0.28 : 0.32));
    ctx.fillStyle = bCol;
    ctx.beginPath();
    ctx.arc(ox + bl.x, oy + bl.y, bl.r, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright core
    if (!bl.isEmp) {
      ctx.globalAlpha = fadeAlpha * (pal.isLight ? 0.55 : 0.65);
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.arc(ox + bl.x, oy + bl.y, bl.r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp outer neon ring
    ctx.globalAlpha = fadeAlpha * 0.95;
    ctx.strokeStyle = bCol;
    ctx.lineWidth = bl.isEmp ? 2.5 : 1.8;
    ctx.beginPath();
    ctx.arc(ox + bl.x, oy + bl.y, bl.r, 0, Math.PI * 2);
    ctx.stroke();

    if (bl.isEmp) {
      ctx.globalAlpha = fadeAlpha * 0.6;
      ctx.strokeStyle = pal.brightFg;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ox + bl.x, oy + bl.y, bl.r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Shockwaves & Particles
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(oy + pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // Crosshair Reticle
  if (state.phase !== "gameover") {
    var rx = Math.round(ox + state.reticle.x);
    var ry = Math.round(oy + state.reticle.y);
    var retCol = state.overclocked ? pal.brightGreen : (state.manualMode ? pal.brightCyan : pal.accent);
    var pulseR = 7 + Math.sin(state.time * 8) * 1.1;

    // Subtle dark backing ring for crisp contrast on light themes
    if (pal.isLight) {
      ctx.strokeStyle = pal.darkerBg;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(rx, ry, pulseR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = retCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(rx, ry, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair ticks
    ctx.beginPath();
    ctx.moveTo(rx - 11, ry); ctx.lineTo(rx - 4, ry);
    ctx.moveTo(rx + 4, ry);  ctx.lineTo(rx + 11, ry);
    ctx.moveTo(rx, ry - 11); ctx.lineTo(rx, ry - 4);
    ctx.moveTo(rx, ry + 4);  ctx.lineTo(rx, ry + 11);
    ctx.stroke();

    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(rx - 1, ry - 1, 2, 2);

    // Subtle EMP ready arc around reticle
    if (state.reticle.empCd <= 0) {
      ctx.strokeStyle = pal.brightGreen;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rx, ry, pulseR + 3.2, -Math.PI * 0.75, -Math.PI * 0.25);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Impact screen tint flash
  if (state.impactFlashTimer > 0) {
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.globalAlpha = Math.min(0.18, state.impactFlashTimer * 2.4);
    ctx.fillRect(ox, oy, ARENA_W, ARENA_H);
    ctx.globalAlpha = 1;
  }

  ctx.restore(); // end arena clip

  // Arena vector border
  ctx.strokeStyle = state.overclocked ? pal.brightGreen : pal.muted;
  ctx.globalAlpha = state.overclocked ? 0.85 : 0.42;
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, ARENA_W - 1, ARENA_H - 1);
  ctx.globalAlpha = 1;

  // Floating Popups (with shadow for dark & light theme contrast)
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
  ctx.globalAlpha = 0.95;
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
  ctx.fillText("KERNEL COMMAND", 24, 14);

  var aliveNodes = countAliveNodes(state);
  var empTxt = state.reticle.empCd <= 0 ? "EMP READY" : ("EMP " + Math.ceil(state.reticle.empCd) + "s");
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = aliveNodes <= 2 ? pal.brightRed : pal.brightGreen;
  ctx.fillText("WAVE " + state.wave + "  •  NODES " + aliveNodes + "/6  •  " + empTxt, viewW * 0.5, 14);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners (non-overlapping with dynamic toastY)
  if (state.dropInBannerTimer > 0) {
    drawBanner(
      ctx, viewW, 56, 238, 38,
      "PLAYER 1 JOINED!",
      "WASD/MOUSE AIM • SPACE FIRE • SHIFT EMP",
      pal.brightCyan, pal,
      Math.min(1, state.dropInBannerTimer * 1.6),
      "Built by @cgranier with Neon"
    );
  } else if (state.phase === "gameover") {
    drawBanner(
      ctx, viewW, 106, 210, 40,
      "KERNEL PANIC",
      "SCORE " + state.score + "  •  REBOOTING...",
      pal.brightRed, pal, 1
    );
  } else if (state.waveBannerTimer > 0) {
    drawBanner(
      ctx, viewW, 56, 188, 24,
      "WAVE " + state.wave + " • KERNEL DEFENSE",
      "",
      pal.accent, pal,
      Math.min(1, state.waveBannerTimer * 1.6)
    );
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : (state.waveBannerTimer > 0 ? 88 : 56);
    drawBanner(
      ctx, viewW, toastY, 168, 22,
      "THEME: " + state.themeName,
      "",
      pal.accent, pal,
      Math.min(1, state.themeToastTimer * 1.6)
    );
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.82;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.globalAlpha = 1;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[WASD/MOUSE] AIM  [SPACE] FIRE  [SHIFT] EMP  [1-7] WAVE  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
  ctx.fillStyle = pal.isLight ? "rgba(0,0,0,0.018)" : "rgba(0,0,0,0.060)";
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
