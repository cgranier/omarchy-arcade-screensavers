.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL DEFENDERS — Invaders, Choreographed Formations, Galaga Dives & Beams
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ellipse/roundRect,
// no Math.random — deterministic state.rng only).
// =============================================================================

var INVADER_SPECS = {
  slime: {
    kind: "slime",
    name: "Memory Leak",
    hp: 1,
    pts: 50,
    color: "brightGreen",
    w: 16,
    h: 12,
    diveSpeed: 108,
    fireRate: 0.95
  },
  bug: {
    kind: "bug",
    name: "Segfault Beetle",
    hp: 1,
    pts: 80,
    color: "brightRed",
    w: 16,
    h: 12,
    diveSpeed: 138,
    fireRate: 1.05
  },
  glitch: {
    kind: "glitch",
    name: "Race Condition",
    hp: 2,
    pts: 120,
    color: "brightMagenta",
    w: 16,
    h: 12,
    diveSpeed: 126,
    fireRate: 1.05
  },
  clock: {
    kind: "clock",
    name: "Cron Alarm",
    hp: 2,
    pts: 140,
    color: "brightYellow",
    w: 16,
    h: 12,
    diveSpeed: 106,
    fireRate: 1.25
  },
  shielded: {
    kind: "shielded",
    name: "Rootkit Sentinel",
    hp: 3,
    pts: 180,
    color: "brightCyan",
    w: 18,
    h: 13,
    diveSpeed: 102,
    fireRate: 1.0
  },
  commander: {
    kind: "commander",
    name: "Daemon Commander",
    hp: 3,
    pts: 260,
    color: "accent",
    w: 20,
    h: 14,
    diveSpeed: 112,
    fireRate: 1.1
  }
};

var FORMATION_LAYOUTS = [
  "classic_grid",
  "twin_wedges",
  "diamond_fortress",
  "pincer_wings"
];

function _rngNext(state) {
  if (state && state.rng) return state.rng.next();
  return 0.5;
}

function _rngRange(state, lo, hi) {
  if (state && state.rng) return state.rng.range(lo, hi);
  return (lo + hi) * 0.5;
}

function _rngInt(state, lo, hi) {
  if (state && state.rng) return state.rng.int(lo, hi);
  return lo;
}

function _smoothstep(t) {
  var u = Mechanics.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

function _createInvader(state, kind, homeX, homeY, idx, total, entrySide, entryDelay) {
  var spec = INVADER_SPECS[kind] || INVADER_SPECS.slime;
  var sec = Mechanics.getSectorIdx(state.wave || 1);
  var cx = Mechanics.PLAY_W * 0.5;
  var side = entrySide;
  if (!side) side = (homeX < cx) ? -1 : 1;

  var startX = side < 0 ? -18 : (Mechanics.PLAY_W + 18);
  var startY = Mechanics.PLAY_TOP + 6 + (idx % 5) * 9;
  var ctrlX = side < 0
    ? Mechanics.clamp(homeX - 58, 28, Mechanics.PLAY_W - 28)
    : Mechanics.clamp(homeX + 58, 28, Mechanics.PLAY_W - 28);
  var ctrlY = Mechanics.clamp(homeY + 46, Mechanics.PLAY_TOP + 34, Mechanics.BUNKER_Y - 36);

  state._invIdSeq = (state._invIdSeq || 0) + 1;
  var wNum = state.wave || 1;
  var isBossWave = (wNum % 3 === 0);
  var baseFireCd = Math.max(1.25, 3.8 - wNum * 0.15 - sec * 0.22);
  // Modest late-sector armor scaling on regular waves so LV3 doesn't insta-wipe S3/S4 formations
  var hpBonus = 0;
  if (!isBossWave && sec >= 2 && (spec.kind === "bug" || spec.kind === "glitch" || spec.kind === "clock")) hpBonus = 1;
  if (!isBossWave && sec >= 3 && (spec.kind === "shielded" || spec.kind === "commander" || spec.kind === "slime")) hpBonus = 1;
  var scaledHp = spec.hp + hpBonus;

  return {
    id: state._invIdSeq,
    kind: spec.kind,
    spec: spec,
    homeX: homeX,
    homeY: homeY,
    x: startX,
    y: startY,
    w: spec.w,
    h: spec.h,
    hp: scaledHp,
    maxHp: scaledHp,
    pts: spec.pts,
    color: spec.color,
    alive: true,
    hurtTimer: 0,
    bunkerHitCd: 0,
    // Curved fly-in entry (invaders are shootable as soon as they enter playfield)
    entryT: 0,
    entryDelay: Math.max(0, entryDelay || 0),
    entryDur: 0.85,
    entryStartX: startX,
    entryStartY: startY,
    entryCtrlX: ctrlX,
    entryCtrlY: ctrlY,
    // Galaga dive & escort state
    divePrepTimer: 0,
    pendingBeam: false,
    diving: false,
    returning: false,
    diveT: 0,
    diveStartX: homeX,
    diveStartY: homeY,
    diveTargetX: homeX,
    diveDir: side,
    diveShotsLeft: 0,
    diveShotCd: 0,
    diveEscortOf: -1,
    diveOffsetX: 0,
    diveOffsetY: 0,
    // Glitch lateral phase-shift state
    phaseShiftDone: false,
    phaseGhostX: homeX,
    phaseGhostY: homeY,
    phaseGhostTimer: 0,
    // Commander tractor beam state
    beamState: "", // "" | "approach" | "telegraph" | "active" | "return"
    beamTimer: 0,
    beamTargetX: homeX,
    beamTargetY: 156,
    beamPullTimer: 0,
    beaming: false,
    // Cron Alarm charge-glow state
    chargeTimer: 0,
    fireCd: (wNum === 1 ? 2.75 : 0.85) + baseFireCd * 0.48 + _rngRange(state, 0.5, 2.5)
  };
}

function _buildBossEscortSlots(waveNum) {
  // Compact 2-row royal escort wing (12-16 invaders) positioned at startY = 112
  // so it never overlaps the boss (y ~ 64).
  var sec = Mechanics.getSectorIdx(waveNum);
  var loop = Mechanics.getLoopCount(waveNum);
  var perRow = Math.min(8, 6 + Math.min(2, sec + loop)); // 6, 7, or 8 -> 12, 14, 16 total
  var spacingX = perRow <= 6 ? 42 : (perRow === 7 ? 38 : 34);
  var startX = Math.round((Mechanics.PLAY_W - (perRow - 1) * spacingX) * 0.5);
  var startY = 112;
  var slots = [];

  for (var r = 0; r < 2; r++) {
    for (var c = 0; c < perRow; c++) {
      var x = startX + c * spacingX;
      var y = startY + r * 20;
      var kind;
      if (r === 0) {
        if (c === 1 || c === perRow - 2) {
          kind = "shielded";
        } else if (c === 0 || c === perRow - 1) {
          kind = (sec >= 1 || loop > 0) ? "glitch" : "clock";
        } else {
          kind = "clock";
        }
      } else {
        if (c === 0 || c === perRow - 1) {
          kind = "bug";
        } else if ((sec >= 2 || loop > 0) && (c === 2 || c === perRow - 3)) {
          kind = "glitch";
        } else {
          kind = (c % 2 === 0) ? "bug" : "slime";
        }
      }
      slots.push({ kind: kind, x: x, y: y, side: c < perRow * 0.5 ? -1 : 1 });
    }
  }
  return slots;
}

function _buildClassicGridSlots(waveNum, sec, loop) {
  var slots = [];
  if (waveNum === 1) {
    // Approachable Wave 1: 1 Commander at top center, 1 row of Clock, Bug, Slime (24 total, no shielded)
    var cx = Math.round(Mechanics.PLAY_W * 0.5);
    slots.push({ kind: "commander", x: cx, y: 44, side: 1 });

    var rowSpecs = [
      { kind: "clock", count: 6, y: 64, dx: 38 },
      { kind: "bug",   count: 8, y: 84, dx: 34 },
      { kind: "slime", count: 9, y: 104, dx: 32 }
    ];
    for (var r = 0; r < rowSpecs.length; r++) {
      var rs = rowSpecs[r];
      var sx = Math.round((Mechanics.PLAY_W - (rs.count - 1) * rs.dx) * 0.5);
      for (var c = 0; c < rs.count; c++) {
        slots.push({
          kind: rs.kind,
          x: sx + c * rs.dx,
          y: rs.y,
          side: c < rs.count * 0.5 ? -1 : 1
        });
      }
    }
    return slots;
  }

  // Later classic_grid waves: 29-33 invaders (strictly within 22-34)
  var cols = Math.min(8, 7 + Math.min(1, sec + loop));
  var dx = cols >= 8 ? 35 : 38;
  var mid = Math.floor(cols * 0.5);

  // Crown commanders (2 commanders on higher waves)
  slots.push({ kind: "commander", x: Math.round(Mechanics.PLAY_W * 0.5 - 38), y: 44, side: -1 });
  slots.push({ kind: "commander", x: Math.round(Mechanics.PLAY_W * 0.5 + 38), y: 44, side: 1 });

  var rows = 4;
  for (var r2 = 0; r2 < rows; r2++) {
    var rowCount = (r2 === 0) ? Math.max(6, cols - 1) : cols;
    var rx = Math.round((Mechanics.PLAY_W - (rowCount - 1) * dx) * 0.5);
    for (var c2 = 0; c2 < rowCount; c2++) {
      var k;
      if (r2 === 0) {
        k = (c2 === 0 || c2 === rowCount - 1 || c2 === Math.floor(rowCount * 0.5)) ? "shielded" : "clock";
      } else if (r2 === 1) {
        k = (c2 % 2 === 0) ? "glitch" : "clock";
      } else if (r2 === 2) {
        k = (c2 === mid) ? "shielded" : "bug";
      } else {
        k = (c2 === 0 || c2 === rowCount - 1) ? "bug" : "slime";
      }
      slots.push({ kind: k, x: rx + c2 * dx, y: 64 + r2 * 20, side: c2 < rowCount * 0.5 ? -1 : 1 });
    }
  }
  return slots;
}

function _buildTwinWedgesSlots(waveNum, sec, loop) {
  // Two sleek V-shaped chevron wings on left & right (24-32 invaders)
  var slots = [];
  var cx = Math.round(Mechanics.PLAY_W * 0.5);
  var extraTier = (sec >= 1 || loop > 0) ? 1 : 0;

  // Twin commanders crowning each wedge
  slots.push({ kind: "commander", x: cx - 78, y: 48, side: -1 });
  slots.push({ kind: "commander", x: cx + 78, y: 48, side: 1 });

  // Center sentinel bridge on wave 2+
  slots.push({ kind: "shielded", x: cx - 18, y: 58, side: -1 });
  slots.push({ kind: "shielded", x: cx + 18, y: 58, side: 1 });

  for (var side = -1; side <= 1; side += 2) {
    var anchorX = cx + side * 78;
    // Upper chevron (3 units per wing)
    slots.push({ kind: "clock",  x: anchorX - side * 26, y: 68, side: side });
    slots.push({ kind: "glitch", x: anchorX,             y: 72, side: side });
    slots.push({ kind: "clock",  x: anchorX + side * 26, y: 68, side: side });

    // Mid chevron (4 units per wing)
    slots.push({ kind: "bug",    x: anchorX - side * 42, y: 90, side: side });
    slots.push({ kind: "glitch", x: anchorX - side * 14, y: 94, side: side });
    slots.push({ kind: "bug",    x: anchorX + side * 14, y: 94, side: side });
    slots.push({ kind: "bug",    x: anchorX + side * 42, y: 90, side: side });

    // Lower chevron (3-4 units per wing)
    slots.push({ kind: "slime",  x: anchorX - side * 28, y: 114, side: side });
    slots.push({ kind: "slime",  x: anchorX,             y: 118, side: side });
    slots.push({ kind: "slime",  x: anchorX + side * 28, y: 114, side: side });

    if (extraTier) {
      slots.push({ kind: "shielded", x: anchorX - side * 14, y: 134, side: side });
      slots.push({ kind: "bug",      x: anchorX + side * 14, y: 134, side: side });
    }
  }
  return slots;
}

function _buildDiamondFortressSlots(waveNum, sec, loop) {
  // Layered armored diamond core (25-33 invaders)
  var slots = [];
  var cx = Math.round(Mechanics.PLAY_W * 0.5);
  var rows = [
    { y: 44,  kinds: ["commander"] },
    { y: 62,  kinds: ["shielded", "clock", "shielded"] },
    { y: 80,  kinds: ["glitch", "clock", "commander", "clock", "glitch"] },
    { y: 98,  kinds: ["bug", "glitch", "shielded", "shielded", "glitch", "bug"] },
    { y: 116, kinds: ["slime", "bug", "bug", "bug", "slime"] },
    { y: 134, kinds: ["slime", "slime", "slime"] }
  ];

  // Add outer escort wingmen on higher sectors/loops (keeps total <= 33)
  if (sec >= 2 || loop > 0) {
    rows[2].kinds = ["bug", "glitch", "clock", "commander", "clock", "glitch", "bug"];
    rows[3].kinds = ["slime", "bug", "glitch", "shielded", "shielded", "glitch", "bug", "slime"];
    rows[4].kinds = ["slime", "bug", "glitch", "bug", "glitch", "bug", "slime"];
  }

  var dx = 34;
  for (var r = 0; r < rows.length; r++) {
    var arr = rows[r].kinds;
    var sx = Math.round(cx - (arr.length - 1) * dx * 0.5);
    for (var c = 0; c < arr.length; c++) {
      var x = sx + c * dx;
      // Criss-cross swoop entry for dramatic diamond assembly
      var side = (r % 2 === 0) ? (x < cx ? -1 : 1) : (x < cx ? 1 : -1);
      slots.push({ kind: arr[c], x: x, y: rows[r].y, side: side });
    }
  }
  return slots;
}

function _buildPincerWingsSlots(waveNum, sec, loop) {
  // High command bridge in center + forward-sweeping pincer claws on flanks (26-34 invaders)
  var slots = [];
  var cx = Math.round(Mechanics.PLAY_W * 0.5);

  // Command bridge (top center)
  slots.push({ kind: "commander", x: cx - 28, y: 46, side: -1 });
  slots.push({ kind: "commander", x: cx + 28, y: 46, side: 1 });
  slots.push({ kind: "shielded",  x: cx - 58, y: 64, side: -1 });
  slots.push({ kind: "clock",     x: cx - 20, y: 64, side: -1 });
  slots.push({ kind: "clock",     x: cx + 20, y: 64, side: 1 });
  slots.push({ kind: "shielded",  x: cx + 58, y: 64, side: 1 });

  // Center screen
  slots.push({ kind: "glitch", x: cx - 36, y: 84, side: -1 });
  slots.push({ kind: "slime",  x: cx,      y: 84, side: 1 });
  slots.push({ kind: "glitch", x: cx + 36, y: 84, side: 1 });
  slots.push({ kind: "slime",  x: cx - 18, y: 104, side: -1 });
  slots.push({ kind: "slime",  x: cx + 18, y: 104, side: 1 });

  // Sweeping pincer claws left & right
  for (var side = -1; side <= 1; side += 2) {
    slots.push({ kind: "clock",    x: cx + side * 96,  y: 66,  side: side });
    slots.push({ kind: "glitch",   x: cx + side * 126, y: 78,  side: side });
    slots.push({ kind: "bug",      x: cx + side * 94,  y: 88,  side: side });
    slots.push({ kind: "bug",      x: cx + side * 128, y: 98,  side: side });
    slots.push({ kind: "shielded", x: cx + side * 98,  y: 112, side: side });
    slots.push({ kind: "bug",      x: cx + side * 126, y: 120, side: side });
    slots.push({ kind: "slime",    x: cx + side * 82,  y: 132, side: side });
    slots.push({ kind: "slime",    x: cx + side * 112, y: 138, side: side });
    if (sec >= 2 || loop > 0) {
      slots.push({ kind: "glitch", x: cx + side * 66,  y: 104, side: side });
      slots.push({ kind: "bug",    x: cx + side * 144, y: 110, side: side });
    }
  }
  return slots;
}

function spawnWaveFormation(state, waveNum) {
  var w = Math.max(1, waveNum || 1);
  var sec = Mechanics.getSectorIdx(w);
  var loop = Mechanics.getLoopCount(w);
  var isBossWave = (w % 3 === 0);

  state.invaders = [];
  state.activeBeams = [];
  state.formationDir = 1;
  state.formationOffsetX = 0;
  state.formationOffsetY = 0;

  // Never dive immediately at wave start (Wave 1 gets clean 5.0s opening ramp)
  state.diveTimer = (w === 1)
    ? 5.0
    : Math.max(1.15, 2.15 - sec * 0.24 - Math.min(0.38, loop * 0.14));
  state.beamCd = (w === 1)
    ? 6.2
    : Math.max(3.2, 4.7 - sec * 0.38);

  var slots;
  var layoutName;
  if (isBossWave) {
    layoutName = "boss_escort";
    slots = _buildBossEscortSlots(w);
  } else {
    var nonBossIdx = (w - Math.floor(w / 3) - 1);
    layoutName = FORMATION_LAYOUTS[nonBossIdx % FORMATION_LAYOUTS.length];
    if (layoutName === "classic_grid") {
      slots = _buildClassicGridSlots(w, sec, loop);
    } else if (layoutName === "twin_wedges") {
      slots = _buildTwinWedgesSlots(w, sec, loop);
    } else if (layoutName === "diamond_fortress") {
      slots = _buildDiamondFortressSlots(w, sec, loop);
    } else {
      slots = _buildPincerWingsSlots(w, sec, loop);
    }
  }
  state.formationName = layoutName;

  for (var i = 0; i < slots.length; i++) {
    var sl = slots[i];
    var clampedX = Mechanics.clamp(sl.x, 46, Mechanics.PLAY_W - 46);
    var clampedY = Mechanics.clamp(sl.y, Mechanics.PLAY_TOP + 14, 152);
    // Short staggered choreography (0..0.28s) so invaders stream cleanly in
    var delay = (i % 8) * 0.035;
    state.invaders.push(_createInvader(state, sl.kind, clampedX, clampedY, i, slots.length, sl.side, delay));
  }
  return state.invaders;
}

function spawnReinforcementDrones(state, x, y, count) {
  if (!state || !state.invaders) return [];
  var n = Mechanics.clamp(Math.round(count || 2), 1, 4);

  // Cap total alive invaders so boss reinforcements never flood the screen
  var aliveCount = 0;
  for (var a = 0; a < state.invaders.length; a++) {
    if (state.invaders[a].alive) aliveCount++;
  }
  var room = Math.max(0, 36 - aliveCount);
  n = Math.min(n, room);
  if (n <= 0) return [];

  var spawned = [];
  var sec = Mechanics.getSectorIdx(state.wave || 1);
  for (var i = 0; i < n; i++) {
    var spread = (n === 1) ? 0 : ((i / (n - 1)) - 0.5) * 64;
    var homeX = Mechanics.clamp(x + spread - (state.formationOffsetX || 0), 46, Mechanics.PLAY_W - 46);
    var homeY = Mechanics.clamp(y + 42 - (state.formationOffsetY || 0), 106, 150);
    var kind = (sec >= 2 && i === 0) ? "glitch" : ((i % 2 === 0) ? "bug" : "slime");
    var drone = _createInvader(state, kind, homeX, homeY, i, n, spread < 0 ? -1 : 1, 0);

    // Override entry arc to launch cleanly out of the boss/source coordinates
    drone.entryStartX = Mechanics.clamp(x, 26, Mechanics.PLAY_W - 26);
    drone.entryStartY = Mechanics.clamp(y + 8, Mechanics.PLAY_TOP + 10, 150);
    drone.entryCtrlX = Mechanics.clamp(x + spread * 1.15, 24, Mechanics.PLAY_W - 24);
    drone.entryCtrlY = Mechanics.clamp(y + 24, Mechanics.PLAY_TOP + 20, 158);
    drone.entryDur = 0.48;
    drone.x = drone.entryStartX;
    drone.y = drone.entryStartY;
    drone.fireCd = _rngRange(state, 1.8, 3.2);

    state.invaders.push(drone);
    spawned.push(drone);
  }
  Mechanics.spawnBurst(state, x, y + 8, "brightRed", 6);
  return spawned;
}

function _findInvaderById(state, id) {
  if (id < 0 || !state.invaders) return null;
  for (var i = 0; i < state.invaders.length; i++) {
    if (state.invaders[i].id === id) return state.invaders[i];
  }
  return null;
}

function _hasAliveAllyBelow(state, inv) {
  for (var i = 0; i < state.invaders.length; i++) {
    var o = state.invaders[i];
    if (!o.alive || o === inv || o.diving || o.beamState || o.entryT < 1) continue;
    if (o.y > inv.y + 8 && Math.abs(o.x - inv.x) < 16) return true;
  }
  return false;
}

function _triggerBunkerCollision(state, inv, hitBunkerFn) {
  if (inv.bunkerHitCd > 0) return;
  if (inv.y + inv.h * 0.5 < Mechanics.BUNKER_Y - 6 || inv.y - inv.h * 0.5 > Mechanics.BUNKER_Y + 26) return;

  if (typeof hitBunkerFn === "function") {
    var hit = hitBunkerFn(state, inv.x, inv.y + 4, 10, 2);
    if (hit) {
      inv.bunkerHitCd = 0.22;
      Mechanics.spawnBurst(state, inv.x, inv.y + 4, "accent", 4);
    }
    return;
  }

  // Standalone fallback if caller omitted hitBunkerFn
  if (!state.bunkers || state.bunkers.length === 0) return;
  var hits = 0;
  for (var i = state.bunkers.length - 1; i >= 0 && hits < 2; i--) {
    var bk = state.bunkers[i];
    if (inv.x + 7 >= bk.x && inv.x - 7 <= bk.x + bk.w && inv.y + 6 >= bk.y && inv.y - 4 <= bk.y + bk.h) {
      bk.hp--;
      if (bk.hp <= 0) state.bunkers.splice(i, 1);
      hits++;
    }
  }
  if (hits > 0) {
    inv.bunkerHitCd = 0.24;
    Mechanics.spawnBurst(state, inv.x, inv.y + 4, "accent", 4);
  }
}

function _selectDiveCandidate(state, readyList) {
  if (readyList.length === 0) return null;
  var totalWeight = 0;
  var weights = [];
  for (var i = 0; i < readyList.length; i++) {
    var k = readyList[i].kind;
    var w = 1.0;
    if (k === "bug") w = 3.2;
    else if (k === "glitch") w = 2.6;
    else if (k === "shielded") w = 2.4;
    else if (k === "clock") w = 1.6;
    else if (k === "slime") w = 1.2;
    else if (k === "commander") w = 0.7;
    weights.push(w);
    totalWeight += w;
  }
  var pick = _rngNext(state) * totalWeight;
  var acc = 0;
  for (var j = 0; j < readyList.length; j++) {
    acc += weights[j];
    if (pick <= acc) return readyList[j];
  }
  return readyList[readyList.length - 1];
}

// hitBunkerFn(state, x, y, radius, dmg) -> boolean (optional; falls back to state.bunkers)
function updateInvaders(state, dt, hitBunkerFn) {
  if (!state || !state.invaders) return;
  state.activeBeams = [];

  var sh = state.ship;
  var w = state.wave || 1;
  var sec = Mechanics.getSectorIdx(w);
  var loop = Mechanics.getLoopCount(w);
  var isBossWave = (w % 3 === 0);

  // 1. Count alive invaders & active divers
  var aliveCount = 0;
  var totalCount = Math.max(1, state.invaders.length);
  var activeDivers = 0;
  var readyFormation = [];
  var readyCommanders = [];

  for (var i = 0; i < state.invaders.length; i++) {
    var iv = state.invaders[i];
    if (!iv.alive) continue;
    aliveCount++;
    if (iv.diving || iv.divePrepTimer > 0 || iv.beamState !== "") {
      activeDivers++;
    } else if (iv.entryT >= 1 && !iv.returning) {
      readyFormation.push(iv);
      if (iv.kind === "commander") readyCommanders.push(iv);
    }
  }
  if (aliveCount === 0) return;

  // 2. Formation horizontal march & gentle descent
  var aliveFrac = aliveCount / totalCount;
  var baseMarch = (isBossWave ? 16 : 18) + sec * 4.5 + Math.min(12, loop * 4);
  var speedBoost = 1 + (1 - aliveFrac) * (isBossWave ? 0.65 : 1.15);
  var marchSpeed = Math.min(68, baseMarch * speedBoost);
  state.formationOffsetX = (state.formationOffsetX || 0) + (state.formationDir || 1) * marchSpeed * dt;

  var minX = 9999;
  var maxX = -9999;
  var maxY = 0;
  var hasBound = false;
  for (var f = 0; f < state.invaders.length; f++) {
    var fv = state.invaders[f];
    if (!fv.alive || fv.entryT < 1 || fv.diving || fv.returning || fv.beamState !== "") continue;
    var fx = fv.homeX + state.formationOffsetX;
    var fy = fv.homeY + (state.formationOffsetY || 0);
    if (fx < minX) minX = fx;
    if (fx > maxX) maxX = fx;
    if (fy > maxY) maxY = fy;
    hasBound = true;
  }

  if (hasBound) {
    var hitRight = (state.formationDir > 0 && maxX >= Mechanics.PLAY_W - 22);
    var hitLeft = (state.formationDir < 0 && minX <= 22);
    if (hitRight || hitLeft) {
      state.formationDir = hitRight ? -1 : 1;
      if (maxY < Mechanics.BUNKER_Y - 22) {
        state.formationOffsetY = (state.formationOffsetY || 0) + (isBossWave ? 1.5 : 3.5);
      }
    }
  }

  // 3. Fair, capped dive & tractor beam scheduler
  var maxDivers = isBossWave ? (sec >= 2 ? 3 : 2) : (w === 1 ? 1 : (w <= 3 ? 2 : (sec === 1 ? 3 : 4)));

  // Commander Tractor Beam scheduling
  state.beamCd = (state.beamCd !== undefined ? state.beamCd : 4.8) - dt;
  if (state.beamCd <= 0 && activeDivers < maxDivers && readyCommanders.length > 0 && state.phase === "playing") {
    var cmd = readyCommanders[_rngInt(state, 0, readyCommanders.length - 1)];
    cmd.divePrepTimer = Mechanics.BALANCE.diveTelegraphSec;
    cmd.pendingBeam = true;
    Mechanics.spawnTelegraph(
      state, "ring", cmd.x, cmd.y, cmd.x, cmd.y,
      Mechanics.BALANCE.diveTelegraphSec, "accent", 18
    );
    Mechanics.emitSfx(state, "rotate");
    activeDivers++;
    state.beamCd = Math.max(5.2, 7.8 - sec * 0.55) + _rngRange(state, 0.2, 2.2);
    // Remove chosen commander from readyFormation so it doesn't also get picked for normal dive
    var cIdx = readyFormation.indexOf(cmd);
    if (cIdx >= 0) readyFormation.splice(cIdx, 1);
  }

  // Dive-bomber & Shielded Escort scheduling
  state.diveTimer = (state.diveTimer !== undefined ? state.diveTimer : 2.2) - dt;
  if (state.diveTimer <= 0 && activeDivers < maxDivers && readyFormation.length > 0 && state.phase === "playing") {
    var leader = _selectDiveCandidate(state, readyFormation);
    if (leader) {
      var targetBaseX = sh ? sh.x : Mechanics.PLAY_W * 0.5;
      leader.divePrepTimer = Mechanics.BALANCE.diveTelegraphSec;
      leader.pendingBeam = false;
      leader.diveEscortOf = -1;
      leader.diveTargetX = Mechanics.clamp(targetBaseX + _rngRange(state, -24, 24), 26, Mechanics.PLAY_W - 26);
      Mechanics.spawnTelegraph(
        state, "ring", leader.x, leader.y, leader.x, leader.y,
        Mechanics.BALANCE.diveTelegraphSec, leader.color, 16
      );
      Mechanics.emitSfx(state, "lock");
      activeDivers++;

      // Rootkit Sentinel ("shielded") leads escort dives with 1-2 wingmen when diver cap allows
      if (leader.kind === "shielded" && activeDivers < maxDivers) {
        var wingCandidates = [];
        for (var e = 0; e < readyFormation.length; e++) {
          var cand = readyFormation[e];
          if (cand === leader || cand.divePrepTimer > 0) continue;
          if (cand.kind === "bug" || cand.kind === "slime") {
            var d2 = (cand.x - leader.x) * (cand.x - leader.x) + (cand.y - leader.y) * (cand.y - leader.y);
            wingCandidates.push({ inv: cand, d2: d2 });
          }
        }
        wingCandidates.sort(function (a, b) { return a.d2 - b.d2; });
        var escortSlots = Math.min(2, maxDivers - activeDivers, wingCandidates.length);
        for (var es = 0; es < escortSlots; es++) {
          var wing = wingCandidates[es].inv;
          wing.divePrepTimer = Mechanics.BALANCE.diveTelegraphSec;
          wing.pendingBeam = false;
          wing.diveEscortOf = leader.id;
          wing.diveOffsetX = (es === 0 ? -20 : 20);
          wing.diveOffsetY = 12;
          wing.diveTargetX = Mechanics.clamp(leader.diveTargetX + wing.diveOffsetX, 26, Mechanics.PLAY_W - 26);
          Mechanics.spawnTelegraph(
            state, "ring", wing.x, wing.y, wing.x, wing.y,
            Mechanics.BALANCE.diveTelegraphSec, wing.color, 14
          );
          activeDivers++;
        }
      }
    }
    var minDiveGap = (w === 1) ? 2.25 : Math.max(0.75, 2.10 - w * 0.12 - sec * 0.18);
    state.diveTimer = minDiveGap + _rngRange(state, 0.15, 0.50);
  }

  // 4. Per-invader state machine update
  for (var k = 0; k < state.invaders.length; k++) {
    var inv = state.invaders[k];
    if (!inv.alive) continue;

    if (inv.hurtTimer > 0) inv.hurtTimer = Math.max(0, inv.hurtTimer - dt);
    if (inv.bunkerHitCd > 0) inv.bunkerHitCd = Math.max(0, inv.bunkerHitCd - dt);
    if (inv.phaseGhostTimer > 0) inv.phaseGhostTimer = Math.max(0, inv.phaseGhostTimer - dt);

    var slotX = inv.homeX + (state.formationOffsetX || 0);
    var slotY = inv.homeY + (state.formationOffsetY || 0);

    // 4a. Smooth curved fly-in entry
    if (inv.entryT < 1) {
      if (inv.entryDelay > 0) {
        inv.entryDelay -= dt;
        inv.x = inv.entryStartX;
        inv.y = inv.entryStartY;
        continue;
      }
      inv.entryT = Math.min(1, inv.entryT + dt / Math.max(0.2, inv.entryDur));
      var u = 1 - (1 - inv.entryT) * (1 - inv.entryT);
      var om = 1 - u;
      inv.x = om * om * inv.entryStartX + 2 * om * u * inv.entryCtrlX + u * u * slotX;
      inv.y = om * om * inv.entryStartY + 2 * om * u * inv.entryCtrlY + u * u * slotY;
      continue;
    }

    // 4b. Telegraphed Dive Prep
    if (inv.divePrepTimer > 0) {
      inv.x = slotX;
      inv.y = slotY;
      inv.divePrepTimer -= dt;
      if (inv.divePrepTimer <= 0) {
        inv.divePrepTimer = 0;
        inv.diveStartX = inv.x;
        inv.diveStartY = inv.y;
        if (inv.pendingBeam) {
          inv.pendingBeam = false;
          inv.beamState = "approach";
          inv.beamTimer = 0;
          inv.beamTargetX = Mechanics.clamp(
            (sh ? sh.x : Mechanics.PLAY_W * 0.5) + _rngRange(state, -20, 20),
            44,
            Mechanics.PLAY_W - 44
          );
          inv.beamTargetY = 156;
          Mechanics.emitSfx(state, "dash");
        } else {
          inv.diving = true;
          inv.diveT = 0;
          inv.diveDir = (inv.diveTargetX >= inv.x) ? 1 : -1;
          inv.diveShotsLeft = (inv.kind === "clock" || inv.kind === "commander" || sec >= 1) ? 2 : 1;
          inv.diveShotCd = _rngRange(state, 0.26, 0.48);
          inv.phaseShiftDone = false;
          Mechanics.emitSfx(state, "dash");
        }
      }
      continue;
    }

    // 4c. Commander Tractor Beam state machine
    if (inv.beamState !== "") {
      if (inv.beamState === "approach") {
        inv.beamTimer += dt / 0.80;
        var bt = _smoothstep(inv.beamTimer);
        var arcOffset = Math.sin(bt * Math.PI) * 26 * (inv.beamTargetX >= inv.diveStartX ? 1 : -1);
        inv.x = Mechanics.clamp(
          inv.diveStartX + (inv.beamTargetX - inv.diveStartX) * bt + arcOffset,
          28,
          Mechanics.PLAY_W - 28
        );
        inv.y = inv.diveStartY + (inv.beamTargetY - inv.diveStartY) * bt;
        if (inv.beamTimer >= 1) {
          inv.x = inv.beamTargetX;
          inv.y = inv.beamTargetY;
          inv.beamState = "telegraph";
          inv.beamTimer = Mechanics.BALANCE.beamTelegraphSec;
          inv.beaming = true;
          Mechanics.spawnTelegraph(
            state, "cone",
            inv.x, inv.y + 8,
            inv.x, Mechanics.PLAY_BOTTOM,
            Mechanics.BALANCE.beamTelegraphSec,
            "accent", 36
          );
          Mechanics.emitSfx(state, "spring");
        }
      } else if (inv.beamState === "telegraph") {
        inv.beaming = true;
        inv.x = inv.beamTargetX;
        inv.y = inv.beamTargetY + Math.sin((state.time || 0) * 14) * 1.2;
        state.activeBeams.push({
          x: inv.x,
          y: inv.y + 8,
          halfW: 18,
          active: false,
          telegraph: true
        });
        inv.beamTimer -= dt;
        if (inv.beamTimer <= 0) {
          inv.beamState = "active";
          inv.beamTimer = 1.30;
          inv.beamPullTimer = 0;
          Mechanics.spawnShockwave(state, inv.x, inv.y + 10, 28, "accent");
          Mechanics.emitSfx(state, "tspin");
        }
      } else if (inv.beamState === "active") {
        inv.beaming = true;
        inv.x = inv.beamTargetX;
        inv.y = inv.beamTargetY + Math.sin((state.time || 0) * 18) * 1.0;
        state.activeBeams.push({
          x: inv.x,
          y: inv.y + 8,
          halfW: 18,
          active: true,
          telegraph: false
        });

        // Tractor Beam pull & damage when player is caught inside |x - ship.x| < 18
        if (sh && state.phase === "playing" && sh.invuln <= 0 && sh.dashTimer <= 0) {
          var dxBeam = inv.x - sh.x;
          var absDx = Math.abs(dxBeam);
          if (absDx < 26) {
            var pullSign = dxBeam >= 0 ? 1 : -1;
            sh.x = Mechanics.clamp(sh.x + pullSign * Math.min(absDx, 64 * dt), 16, Mechanics.PLAY_W - 16);
          }
          if (absDx < 18) {
            inv.beamPullTimer += dt;
            if (_rngNext(state) < dt * 14) {
              Mechanics.spawnBurst(state, sh.x, sh.y - 6, "accent", 2);
            }
            if (inv.beamPullTimer >= 0.14) {
              inv.beamPullTimer = 0;
              Mechanics.applyDamageToShip(state, "tractor_beam");
            }
          } else {
            inv.beamPullTimer = 0;
          }
        }

        inv.beamTimer -= dt;
        if (inv.beamTimer <= 0) {
          inv.beaming = false;
          inv.beamState = "return";
          inv.beamTimer = 0;
          inv.diveStartX = inv.x;
          inv.diveStartY = inv.y;
        }
      } else if (inv.beamState === "return") {
        inv.beaming = false;
        inv.beamTimer += dt / 0.90;
        var rt = _smoothstep(inv.beamTimer);
        inv.x = inv.diveStartX + (slotX - inv.diveStartX) * rt;
        inv.y = inv.diveStartY + (slotY - inv.diveStartY) * rt;
        if (inv.beamTimer >= 1) {
          inv.beamState = "";
          inv.x = slotX;
          inv.y = slotY;
        }
      }
      _checkShipCollision(state, inv, sh);
      continue;
    }

    // 4d. Active Dive Swoop (S-curve, Glitch phase-shift, Escort formation)
    if (inv.diving) {
      inv.diveT += dt;
      var escortLeader = (inv.diveEscortOf >= 0) ? _findInvaderById(state, inv.diveEscortOf) : null;
      if (escortLeader && escortLeader.alive && escortLeader.diving) {
        var desiredX = Mechanics.clamp(escortLeader.x + inv.diveOffsetX, 20, Mechanics.PLAY_W - 20);
        var desiredY = escortLeader.y + inv.diveOffsetY;
        var followRate = Math.min(1, dt * 7.5);
        inv.x += (desiredX - inv.x) * followRate;
        inv.y += (desiredY - inv.y) * followRate;
      } else {
        inv.diveEscortOf = -1;
        var speedMult = (w === 1 ? 0.88 : 1.0) + sec * 0.09 + Math.min(0.22, loop * 0.08);
        var vyDive = inv.spec.diveSpeed * speedMult;
        inv.y += vyDive * dt;

        var progress = Mechanics.clamp((inv.y - inv.diveStartY) / Math.max(60, Mechanics.SHIP_Y - inv.diveStartY), 0, 1.3);
        var baseX = inv.diveStartX + (inv.diveTargetX - inv.diveStartX) * Math.min(1, progress);
        var freq = (inv.kind === "bug") ? 5.0 : 3.9;
        var amp = (inv.kind === "bug") ? 30 : (inv.kind === "shielded" ? 18 : 24);
        // Taper lateral weave smoothly near ship altitude so final dive lane is readable & fair
        var lowTaper = inv.y > 185 ? Mechanics.clamp(1 - (inv.y - 185) / 80, 0.18, 1) : 1;
        var weave = Math.sin(inv.diveT * freq) * amp * lowTaper * inv.diveDir;
        inv.x = Mechanics.clamp(baseX + weave, 22, Mechanics.PLAY_W - 22);

        // Glitch ("Race Condition") lateral phase-shift high enough to read & dodge cleanly
        if (inv.kind === "glitch" && !inv.phaseShiftDone && inv.y > 100 && inv.y < 155) {
          inv.phaseShiftDone = true;
          inv.phaseGhostX = inv.x;
          inv.phaseGhostY = inv.y;
          inv.phaseGhostTimer = 0.28;
          var shiftDir = (inv.x < Mechanics.PLAY_W * 0.5) ? 1 : -1;
          var shiftDist = _rngRange(state, 30, 42);
          inv.diveTargetX = Mechanics.clamp(inv.diveTargetX + shiftDir * shiftDist, 26, Mechanics.PLAY_W - 26);
          inv.diveStartX = Mechanics.clamp(inv.diveStartX + shiftDir * shiftDist, 26, Mechanics.PLAY_W - 26);
          inv.x = Mechanics.clamp(inv.x + shiftDir * shiftDist, 22, Mechanics.PLAY_W - 22);
          Mechanics.spawnBurst(state, inv.phaseGhostX, inv.phaseGhostY, "brightMagenta", 6);
          Mechanics.emitSfx(state, "dash");
        }
      }

      // Dive firing (1-2 aimed shots max, sealed near player by Mechanics.fireEnemyBullet)
      inv.diveShotCd -= dt;
      if (inv.diveShotsLeft > 0 && inv.diveShotCd <= 0 && inv.y > Mechanics.PLAY_TOP + 14 && inv.y < Mechanics.BUNKER_Y - 10 && sh) {
        var dxShot = sh.x - inv.x;
        var dyShot = Math.max(30, sh.y - inv.y);
        var distShot = Math.sqrt(dxShot * dxShot + dyShot * dyShot) || 1;
        var bulletSpd = (w === 1 ? 116 : 128) + sec * 14 + Math.min(22, loop * 8);
        var fired = Mechanics.fireEnemyBullet(
          state,
          inv.x,
          inv.y + 6,
          (dxShot / distShot) * bulletSpd * 0.78,
          Math.max(96, (dyShot / distShot) * bulletSpd),
          {
            kind: inv.kind === "clock" ? "orb" : "bolt",
            color: inv.color,
            damageBunker: 2,
            bunkerRadius: 4.5
          }
        );
        if (fired) {
          inv.diveShotsLeft--;
          inv.diveShotCd = _rngRange(state, 0.36, 0.58);
        } else {
          inv.diveShotCd = 0.20;
        }
      }

      _triggerBunkerCollision(state, inv, hitBunkerFn);
      _checkShipCollision(state, inv, sh);

      // Wrap smoothly back to the top instead of teleporting onto the player
      if (inv.alive && inv.y > Mechanics.PLAY_BOTTOM + 12) {
        inv.diving = false;
        inv.returning = true;
        inv.diveT = 0;
        inv.diveEscortOf = -1;
        inv.diveStartX = Mechanics.clamp(slotX, 24, Mechanics.PLAY_W - 24);
        inv.diveStartY = Mechanics.PLAY_TOP + 6;
        inv.x = inv.diveStartX;
        inv.y = inv.diveStartY;
      }
      continue;
    }

    // 4e. Smooth wrap return from top into formation slot
    if (inv.returning) {
      inv.diveT += dt / 0.75;
      var retU = _smoothstep(inv.diveT);
      inv.x = inv.diveStartX + (slotX - inv.diveStartX) * retU;
      inv.y = inv.diveStartY + (slotY - inv.diveStartY) * retU;
      if (inv.diveT >= 1) {
        inv.returning = false;
        inv.x = slotX;
        inv.y = slotY;
      }
      continue;
    }

    // 4f. Standard Formation March & Firing
    inv.x = slotX;
    inv.y = slotY;

    if (inv.chargeTimer > 0) {
      inv.chargeTimer -= dt;
      if (inv.chargeTimer <= 0) {
        inv.chargeTimer = 0;
        // Cron Alarm rhythmic 2-shot spread!
        var cSpd = (w === 1 ? 98 : 116) + sec * 14 + Math.min(22, loop * 8);
        var f1 = Mechanics.fireEnemyBullet(state, inv.x - 4, inv.y + 7, -24, cSpd, { kind: "orb", color: "brightYellow", damageBunker: w === 1 ? 1 : 2, bunkerRadius: w === 1 ? 3.8 : 4.5 });
        var f2 = Mechanics.fireEnemyBullet(state, inv.x + 4, inv.y + 7,  24, cSpd, { kind: "orb", color: "brightYellow", damageBunker: w === 1 ? 1 : 2, bunkerRadius: w === 1 ? 3.8 : 4.5 });
        if (f1 || f2) Mechanics.emitSfx(state, "clock");
      }
    } else if (state.phase === "playing") {
      inv.fireCd -= dt;
      if (inv.fireCd <= 0) {
        var nextCd = Math.max(1.22, (w === 1 ? 4.85 : 4.0) - w * 0.17 - sec * 0.20) / inv.spec.fireRate;
        inv.fireCd = nextCd + _rngRange(state, 0.40, 2.3);

        // Cron Alarms & Commanders can fire artillery over allies; others shoot from open lanes
        var canShoot = (inv.kind === "clock" || inv.kind === "commander" || !_hasAliveAllyBelow(state, inv));
        if (canShoot) {
          if (inv.kind === "clock") {
            inv.chargeTimer = 0.45;
            Mechanics.spawnTelegraph(state, "ring", inv.x, inv.y, inv.x, inv.y, 0.45, "brightYellow", 11);
          } else {
            var bSpd = (w === 1 ? 96 : 108) + sec * 17 + Math.min(22, loop * 8);
            var leadVx = 0;
            if (sh) {
              var aimGain = (inv.kind === "commander" || inv.kind === "glitch" || inv.kind === "shielded") ? 0.34 : (inv.kind === "bug" ? 0.22 : 0.08);
              var maxLead = (w === 1 ? 18 : 24) + sec * 9;
              leadVx = Mechanics.clamp((sh.x - inv.x) * aimGain, -maxLead, maxLead);
            }
            Mechanics.fireEnemyBullet(state, inv.x, inv.y + 7, leadVx, bSpd, {
              kind: inv.kind === "commander" ? "plasma" : "bolt",
              color: inv.color,
              damageBunker: (inv.kind === "commander" || inv.kind === "shielded" || sec >= 2) ? 2 : 1,
              bunkerRadius: (inv.kind === "commander" || inv.kind === "shielded") ? 4.8 : 3.8
            });
          }
        }
      }
    }

    _triggerBunkerCollision(state, inv, hitBunkerFn);
    _checkShipCollision(state, inv, sh);
  }
}

function _checkShipCollision(state, inv, sh) {
  if (!inv.alive || !sh || state.phase !== "playing") return;
  if (sh.invuln > 0 || sh.dashTimer > 0) return;
  if (Math.abs(inv.x - sh.x) < (inv.w * 0.5 + 5) && Math.abs(inv.y - sh.y) < (inv.h * 0.5 + 4)) {
    inv.alive = false;
    inv.beaming = false;
    inv.beamState = "";
    Mechanics.spawnBurst(state, inv.x, inv.y, inv.color, 10);
    Mechanics.applyDamageToShip(state, inv.diving ? "diver_ram" : "invader_ram");
  }
}

function damageInvader(state, inv, dmg, hitX, hitY) {
  if (!state || !inv || !inv.alive) return false;
  var amount = (dmg !== undefined && dmg > 0) ? dmg : 1;
  inv.hp -= amount;
  inv.hurtTimer = 0.08;

  var hx = (hitX !== undefined) ? hitX : inv.x;
  var hy = (hitY !== undefined) ? hitY : inv.y;

  if (inv.hp > 0) {
    Mechanics.spawnBurst(state, hx, hy, inv.color, 5);
    if (inv.kind === "shielded" || inv.kind === "commander") {
      Mechanics.emitSfx(state, "bosshit");
    } else {
      Mechanics.emitSfx(state, "lock");
    }
    return false;
  }

  // Invader destroyed!
  var wasBeaming = !!inv.beaming;
  var wasDiving = !!inv.diving;
  inv.alive = false;
  inv.beaming = false;
  inv.beamState = "";
  inv.diving = false;
  inv.divePrepTimer = 0;

  Mechanics.registerKillScore(state, inv.pts, inv.x, inv.y, wasDiving || wasBeaming);

  var guaranteedDrop = wasBeaming
    ? ((state.ship && state.ship.wingman) ? "upgrade" : "wingman")
    : "";
  Mechanics.tryDropPowerup(state, inv.x, inv.y, wasDiving, guaranteedDrop);

  var burstCount = (inv.kind === "commander" || inv.kind === "shielded") ? 16 : 10;
  Mechanics.spawnBurst(state, inv.x, inv.y, inv.color, burstCount);

  if (wasBeaming) {
    Mechanics.spawnShockwave(state, inv.x, inv.y, 44, "accent");
    Mechanics.spawnPopup(state, inv.x, inv.y - 10, "BEAM BROKEN!", "brightYellow");
    Mechanics.triggerShake(state, 3.0, 0.16);
    Mechanics.emitSfx(state, "levelup");
  } else if (inv.kind === "commander" || inv.kind === "shielded") {
    Mechanics.spawnShockwave(state, inv.x, inv.y, 26, inv.color);
    Mechanics.emitSfx(state, "stomp", state.combo || 0);
  } else {
    Mechanics.emitSfx(state, "stomp", state.combo || 0);
  }
  return true;
}

function getInvaderTargets(state) {
  var onScreen = [];
  var allAlive = [];
  if (!state || !state.invaders) return onScreen;

  for (var i = 0; i < state.invaders.length; i++) {
    var iv = state.invaders[i];
    if (!iv.alive) continue;
    var entry = {
      x: iv.x,
      y: iv.y,
      diving: !!iv.diving,
      beaming: !!iv.beaming,
      kind: iv.kind,
      hp: iv.hp
    };
    allAlive.push(entry);
    if (iv.x >= 4 && iv.x <= Mechanics.PLAY_W - 4 && iv.y >= Mechanics.PLAY_TOP - 4) {
      onScreen.push(entry);
    }
  }
  return onScreen.length > 0 ? onScreen : allAlive;
}

// =============================================================================
// RENDERER (Pure Theme-Adaptive Canvas2D — No ellipse/roundRect/hex/rgba)
// =============================================================================

function _renderTractorBeam(ctx, ox, shakeY, inv, state, pal) {
  var bx = Math.round(ox + inv.x);
  var topY = Math.round(inv.y + 7 + shakeY);
  var botY = Math.round(Mechanics.PLAY_BOTTOM + shakeY);
  var t = state.time || 0;

  ctx.save();
  if (inv.beamState === "telegraph") {
    // Charging emitter orb beneath Commander
    var pulse = 0.55 + 0.45 * Math.sin(t * 28);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(bx, topY + 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.isLight ? pal.darkerBg : pal.brightFg;
    ctx.beginPath();
    ctx.arc(bx, topY + 2, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Active Tractor Beam Cone
  var pulseA = 0.5 + 0.5 * Math.sin(t * 22);
  var halfTop = 5;
  var halfBot = 18;

  // Outer energy cone
  ctx.globalAlpha = (pal.isLight ? 0.24 : 0.18) + 0.08 * pulseA;
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(bx - halfTop, topY);
  ctx.lineTo(bx + halfTop, topY);
  ctx.lineTo(bx + halfBot, botY);
  ctx.lineTo(bx - halfBot, botY);
  ctx.closePath();
  ctx.fill();

  // Inner core beam
  ctx.globalAlpha = (pal.isLight ? 0.20 : 0.16) + 0.08 * (1 - pulseA);
  ctx.fillStyle = pal.brightCyan;
  ctx.beginPath();
  ctx.moveTo(bx - 2, topY);
  ctx.lineTo(bx + 2, topY);
  ctx.lineTo(bx + 10, botY);
  ctx.lineTo(bx - 10, botY);
  ctx.closePath();
  ctx.fill();

  // Scrolling tractor waves inside the cone
  var beamH = Math.max(12, botY - topY);
  ctx.fillStyle = pal.brightCyan;
  for (var r = 0; r < 6; r++) {
    var frac = ((r / 6) + (t * 1.15)) % 1;
    var wy = Math.round(topY + frac * beamH);
    var hw = Math.round(halfTop + (halfBot - halfTop) * frac) - 2;
    ctx.globalAlpha = (pal.isLight ? 0.58 : 0.48) * (1 - Math.abs(frac - 0.5) * 0.7);
    ctx.fillRect(bx - hw, wy, hw * 2, 2);
  }

  // Crisp cone edge rails
  ctx.globalAlpha = pal.isLight ? 0.85 : 0.72;
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bx - halfTop, topY);
  ctx.lineTo(bx - halfBot, botY);
  ctx.moveTo(bx + halfTop, topY);
  ctx.lineTo(bx + halfBot, botY);
  ctx.stroke();

  // Emitter flash node
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = pal.brightCyan;
  ctx.beginPath();
  ctx.arc(bx, topY + 1, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawSprite(ctx, x, y, inv, pal, time, f) {
  var hurt = inv.hurtTimer > 0;
  var baseCol = hurt ? (pal.isLight ? pal.fg : pal.brightFg) : Mechanics.palColor(pal, inv.color);
  var eyeCol = pal.isLight ? pal.brightFg : pal.darkerBg;
  var glintCol = pal.isLight ? pal.darkerBg : pal.brightFg;

  // Subtle light-theme silhouette backing for yellow/bright sprites so they stay razor sharp
  if (pal.isLight && !hurt && (inv.kind === "clock" || inv.kind === "slime")) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = pal.fg;
    ctx.fillRect(x - 7, y - 5, 14, 11);
    ctx.globalAlpha = 1;
  }

  if (inv.kind === "slime") {
    // Memory Leak: squishy animated blob + dripping leak pixels
    var sq = f ? 1 : 0;
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - 4, y - 5 + sq, 8, 2);
    ctx.fillRect(x - 6, y - 3 + sq, 12, 5 - sq);
    ctx.fillRect(x - 7, y + 1, 14, 3);
    // Animated leak drips at base
    ctx.fillRect(x - 6, y + 4, 2, f ? 2 : 1);
    ctx.fillRect(x - 1, y + 4, 2, f ? 1 : 2);
    ctx.fillRect(x + 4, y + 4, 2, f ? 2 : 1);
    // Specular glint
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = glintCol;
    ctx.fillRect(x - 4, y - 3 + sq, 2, 1);
    ctx.globalAlpha = 1;
    // Eyes
    ctx.fillStyle = eyeCol;
    ctx.fillRect(x - 3, y - 1 + sq, 2, 2);
    ctx.fillRect(x + 1, y - 1 + sq, 2, 2);
  } else if (inv.kind === "bug") {
    // Segfault Beetle: fast carapace, mandibles & flapping scuttling legs
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - 4, y - 5, 8, 2);
    ctx.fillRect(x - 6, y - 3, 12, 6);
    ctx.fillRect(x - 4, y + 3, 8, 2);
    // Mandibles
    ctx.fillRect(x - 4, y + 5, 2, 2);
    ctx.fillRect(x + 2, y + 5, 2, 2);
    // Animated legs/wing-tips
    ctx.fillRect(x - 8, y - (f ? 3 : 1), 2, 3);
    ctx.fillRect(x + 6, y - (f ? 3 : 1), 2, 3);
    ctx.fillRect(x - 8, y + (f ? 2 : 0), 2, 2);
    ctx.fillRect(x + 6, y + (f ? 2 : 0), 2, 2);
    // Carapace seam & eyes
    ctx.fillStyle = eyeCol;
    ctx.fillRect(x, y - 3, 1, 6);
    ctx.fillRect(x - 4, y - 1, 2, 2);
    ctx.fillRect(x + 2, y - 1, 2, 2);
    if (inv.diving && !hurt) {
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(x - 3, y - 1, 1, 1);
      ctx.fillRect(x + 3, y - 1, 1, 1);
    }
  } else if (inv.kind === "glitch") {
    // Race Condition: split horizontal scanline silhouette + cyan phase echo
    var jx = (inv.diving || inv.hurtTimer > 0) ? (f ? 1 : -1) : 0;
    if (!hurt) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pal.brightCyan;
      ctx.fillRect(x - 6 - jx, y - 3, 10, 2);
      ctx.fillRect(x - 4 + jx, y + 1, 10, 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - 5 + jx, y - 4, 10, 3);
    ctx.fillRect(x - 6 - jx, y - 1, 12, 3);
    ctx.fillRect(x - 4 + jx, y + 2, 8, 3);
    // Twin phase-fins
    ctx.fillRect(x - 8, y - (f ? 4 : 1), 2, 4);
    ctx.fillRect(x + 6, y - (f ? 1 : 4), 2, 4);
    // Eyes + core
    ctx.fillStyle = eyeCol;
    ctx.fillRect(x - 3 + jx, y - 1, 2, 2);
    ctx.fillRect(x + 1 + jx, y - 1, 2, 2);
    if (inv.hp === 1 && !hurt) {
      // Exposed crack pixel at HP 1
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(x - 1, y + 2, 2, 1);
    }
  } else if (inv.kind === "clock") {
    // Cron Alarm: twin ringing bells + ticking face
    var bellOff = (inv.chargeTimer > 0) ? (Math.floor(time * 26) % 2) : f;
    ctx.fillStyle = hurt ? baseCol : pal.brightRed;
    ctx.fillRect(x - 7, y - 6 - bellOff, 3, 2);
    ctx.fillRect(x + 4, y - 6 - (1 - bellOff), 3, 2);
    // Clock housing
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - 4, y - 5, 8, 10);
    ctx.fillRect(x - 6, y - 3, 12, 6);
    // Little feet
    ctx.fillRect(x - 5, y + 5, 2, 1);
    ctx.fillRect(x + 3, y + 5, 2, 1);
    // Dial face
    ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
    ctx.fillRect(x - 3, y - 3, 6, 6);
    // Ticking hands
    ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
    ctx.fillRect(x, y - 2, 1, 3);
    ctx.fillRect(x, y, f ? 2 : -2, 1);
    // Damage crack on dial when HP == 1
    if (inv.hp === 1 && !hurt) {
      ctx.fillStyle = pal.brightRed;
      ctx.fillRect(x - 2, y - 2, 1, 1);
      ctx.fillRect(x - 1, y - 1, 1, 1);
    }
  } else if (inv.kind === "shielded") {
    // Rootkit Sentinel: heavy fortress chassis + front armor bar cracking at HP 2 & HP 1
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - 6, y - 6, 12, 3);
    ctx.fillRect(x - 8, y - 3, 16, 6);
    ctx.fillRect(x - 9, y - 1, 2, 4);
    ctx.fillRect(x + 7, y - 1, 2, 4);
    // Armored visor slit
    ctx.fillStyle = eyeCol;
    ctx.fillRect(x - 5, y - 2, 10, 3);
    ctx.fillStyle = hurt ? glintCol : (inv.hp === 1 ? pal.brightRed : pal.accent);
    ctx.fillRect(x - 3 + (f ? 1 : 0), y - 1, 5, 1);

    // Heavy front armor bar (y + 4, height 3) — visually cracks at HP 2 and HP 1!
    var barY = y + 4;
    if (inv.hp >= 3) {
      // Intact solid shield bar
      ctx.fillStyle = hurt ? glintCol : pal.brightCyan;
      ctx.fillRect(x - 8, barY, 16, 3);
      ctx.fillStyle = glintCol;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(x - 7, barY, 14, 1);
      ctx.globalAlpha = 1;
    } else if (inv.hp === 2) {
      // Cracked armor: jagged split gap in center
      ctx.fillStyle = hurt ? glintCol : pal.brightCyan;
      ctx.fillRect(x - 8, barY, 6, 3);
      ctx.fillRect(x + 2, barY, 6, 3);
      ctx.fillStyle = eyeCol;
      ctx.fillRect(x - 2, barY, 4, 3);
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(x - 1, barY + (f ? 0 : 1), 2, 1);
    } else {
      // Fractured armor (HP 1): tiny end shards + exposed warning core
      ctx.fillStyle = hurt ? glintCol : pal.muted;
      ctx.fillRect(x - 8, barY, 3, 2);
      ctx.fillRect(x + 5, barY, 3, 2);
      ctx.fillStyle = f ? pal.brightRed : pal.brightYellow;
      ctx.fillRect(x - 3, barY, 6, 2);
    }
  } else {
    // Daemon Commander ("commander"): Galaga Boss-Galaga crown + wings + reactor core
    ctx.fillStyle = baseCol;
    // Daemon horns / crown
    ctx.fillRect(x - 8, y - 7, 3, 3);
    ctx.fillRect(x + 5, y - 7, 3, 3);
    ctx.fillRect(x - 5, y - 5, 10, 3);
    // Main armored fuselage & swept wings
    ctx.fillRect(x - 9, y - 2, 18, 5);
    ctx.fillRect(x - 10, y + 1, 3, 4);
    ctx.fillRect(x + 7, y + 1, 3, 4);
    // Tractor emitter prongs
    ctx.fillRect(x - 4, y + 3, 2, 3);
    ctx.fillRect(x + 2, y + 3, 2, 3);

    // Visor & reactor core
    ctx.fillStyle = eyeCol;
    ctx.fillRect(x - 5, y - 2, 10, 4);
    var coreCol = inv.hp >= 3 ? pal.brightCyan : (inv.hp === 2 ? pal.brightYellow : (f ? pal.brightRed : pal.brightYellow));
    ctx.fillStyle = hurt ? glintCol : coreCol;
    ctx.fillRect(x - 2, y - 1, 4, 2);

    // Cracked armor notches on Commander at HP 2 and HP 1
    if (inv.hp <= 2 && !hurt) {
      ctx.fillStyle = eyeCol;
      ctx.fillRect(x - 7, y, 2, 2);
      if (inv.hp === 1) {
        ctx.fillRect(x + 5, y - 1, 2, 2);
        ctx.fillStyle = pal.brightRed;
        ctx.fillRect(x - 1, y - 5, 2, 1);
      }
    }

    // Subtle 3-pip crown armor indicator above Commander
    for (var p = 0; p < inv.maxHp; p++) {
      ctx.fillStyle = (p < inv.hp) ? coreCol : pal.muted;
      ctx.globalAlpha = (p < inv.hp) ? 0.9 : 0.35;
      ctx.fillRect(x - 4 + p * 3, y - 8, 2, 1);
    }
    ctx.globalAlpha = 1;
  }
}

function renderInvaders(ctx, ox, shakeY, state, pal) {
  if (!state || !state.invaders) return;
  var t = state.time || 0;

  // Pass 1: Active & Telegraphing Commander Tractor Beams (rendered behind sprites)
  for (var b = 0; b < state.invaders.length; b++) {
    var bv = state.invaders[b];
    if (!bv.alive) continue;
    if (bv.beamState === "active" || bv.beamState === "telegraph") {
      _renderTractorBeam(ctx, ox, shakeY, bv, state, pal);
    }
  }

  // Pass 2: Glitch phase-shift afterimage ghosts
  for (var g = 0; g < state.invaders.length; g++) {
    var gv = state.invaders[g];
    if (!gv.alive || gv.kind !== "glitch" || gv.phaseGhostTimer <= 0) continue;
    var gAlpha = (gv.phaseGhostTimer / 0.28) * 0.48;
    var gx = Math.round(ox + gv.phaseGhostX);
    var gy = Math.round(gv.phaseGhostY + shakeY);
    var cx = Math.round(ox + gv.x);
    var cy = Math.round(gv.y + shakeY);
    ctx.save();
    ctx.globalAlpha = gAlpha;
    ctx.fillStyle = pal.brightMagenta;
    ctx.fillRect(gx - 6, gy - 3, 12, 6);
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.restore();
  }

  // Pass 3: Invader sprites, dive-prep glow auras & clock charge halos
  for (var i = 0; i < state.invaders.length; i++) {
    var inv = state.invaders[i];
    if (!inv.alive) continue;
    if (inv.entryT < 1 && inv.entryDelay > 0) continue;

    var trembleX = inv.divePrepTimer > 0 ? (Math.floor(t * 42 + i) % 2 === 0 ? -1 : 1) : 0;
    var x = Math.round(ox + inv.x) + trembleX;
    var y = Math.round(inv.y + shakeY);
    var f = Math.floor(t * 5.5 + inv.homeX * 0.08 + i * 0.3) % 2;

    // Dive-prep targeting glow aura
    if (inv.divePrepTimer > 0) {
      var prepCol = inv.pendingBeam ? pal.accent : pal.brightYellow;
      var pulse = 0.45 + 0.50 * Math.abs(Math.sin(t * 26 + i));
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = prepCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, inv.w * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      // 4 crisp corner lock ticks
      ctx.fillStyle = prepCol;
      ctx.fillRect(x - 9, y - 7, 3, 1);
      ctx.fillRect(x + 6, y - 7, 3, 1);
      ctx.fillRect(x - 9, y + 6, 3, 1);
      ctx.fillRect(x + 6, y + 6, 3, 1);
      ctx.restore();
    }

    // Cron Alarm charge glow before 2-shot spread
    if (inv.kind === "clock" && inv.chargeTimer > 0) {
      var cPulse = 0.45 + 0.55 * (1 - inv.chargeTimer / 0.45);
      ctx.save();
      ctx.globalAlpha = cPulse * 0.8;
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
      ctx.fillRect(x - 4, y + 6, 2, 2);
      ctx.fillRect(x + 2, y + 6, 2, 2);
      ctx.restore();
    }

    _drawSprite(ctx, x, y, inv, pal, t, f);
  }
  ctx.globalAlpha = 1;
}
