.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL DEFENDERS 2.0 — Multi-Part Sector Bosses
// 4 distinct bosses (Waves 3, 6, 9, 12 + loop scaling) with destructible
// subsystems, telegraphed attacks, thermal/lance beams, and Auto-AI hooks.
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ellipse/roundRect,
// deterministic RNG via state.rng).
// =============================================================================

var BOSS_SPECS = [
  {
    sector: 0,
    kind: "mothership",
    name: "COREDUMP MOTHERSHIP",
    shortName: "COREDUMP",
    w: 76,
    h: 28,
    y: 64,
    speed: 60,
    primaryColor: "brightRed",
    secondaryColor: "brightYellow",
    accentColor: "brightCyan",
    parts: [
      { id: "leftTurret",  label: "L-TURRET", dx: -30, dy: 6, w: 16, h: 12 },
      { id: "rightTurret", label: "R-TURRET", dx: 30,  dy: 6, w: 16, h: 12 }
    ]
  },
  {
    sector: 1,
    kind: "carrier",
    name: "KERNEL PANIC CARRIER",
    shortName: "PANIC CARRIER",
    w: 84,
    h: 30,
    y: 62,
    speed: 50,
    primaryColor: "brightYellow",
    secondaryColor: "brightRed",
    accentColor: "accent",
    parts: [
      { id: "leftBay",  label: "L-BAY", dx: -28, dy: 8, w: 20, h: 14 },
      { id: "rightBay", label: "R-BAY", dx: 28,  dy: 8, w: 20, h: 14 }
    ]
  },
  {
    sector: 2,
    kind: "dreadnought",
    name: "DEADLOCK DREADNOUGHT",
    shortName: "DREADNOUGHT",
    w: 80,
    h: 32,
    y: 62,
    speed: 54,
    primaryColor: "brightMagenta",
    secondaryColor: "brightCyan",
    accentColor: "brightRed",
    parts: [
      { id: "leftProng",  label: "L-PRONG", dx: -28, dy: 10, w: 16, h: 16 },
      { id: "rightProng", label: "R-PRONG", dx: 28,  dy: 10, w: 16, h: 16 }
    ]
  },
  {
    sector: 3,
    kind: "leviathan",
    name: "ZERO-DAY LEVIATHAN",
    shortName: "LEVIATHAN",
    w: 78,
    h: 34,
    y: 64,
    speed: 58,
    primaryColor: "accent",
    secondaryColor: "brightCyan",
    accentColor: "brightMagenta",
    parts: [
      { id: "leftNode",  label: "L-NODE", dx: -35, dy: 2, w: 14, h: 14, orbitPhase: 0 },
      { id: "rightNode", label: "R-NODE", dx: 35,  dy: 2, w: 14, h: 14, orbitPhase: Math.PI }
    ]
  }
];

var OMARCHY_CORE_GLYPH = [
  "11111111111",
  "10000000001",
  "10111111101",
  "10100000101",
  "10101110101",
  "10001010001",
  "10111011101",
  "10100000101",
  "10111111101",
  "10000000001",
  "11111111111"
];

function countAliveParts(b) {
  if (!b || !b.parts) return 0;
  var n = 0;
  for (var i = 0; i < b.parts.length; i++) {
    if (b.parts[i].alive) n++;
  }
  return n;
}

function countAliveInvaders(state) {
  if (!state || !state.invaders) return 0;
  var n = 0;
  for (var i = 0; i < state.invaders.length; i++) {
    if (state.invaders[i].alive) n++;
  }
  return n;
}

function isCarrierArmored(b) {
  return !!(b && b.kind === "carrier" && countAliveParts(b) >= 2);
}

// =============================================================================
// SPAWNING
// =============================================================================
function spawnBoss(state, waveNum) {
  if (!state) return null;
  var wNum = Math.max(1, waveNum || state.wave || 3);
  var sector = Mechanics.getSectorIdx(wNum);
  var loop = Mechanics.getLoopCount(wNum);
  var spec = BOSS_SPECS[sector] || BOSS_SPECS[0];

  var baseCoreHp = Mechanics.BALANCE.bossHp[sector] || 40;
  var baseSubHp = Mechanics.BALANCE.bossSubHp[sector] || 12;
  var coreHp = Math.round(baseCoreHp * (1 + loop * 0.25));
  var subHp = Math.round(baseSubHp * (1 + loop * 0.22));

  var parts = [];
  for (var i = 0; i < spec.parts.length; i++) {
    var sp = spec.parts[i];
    parts.push({
      id: sp.id,
      label: sp.label,
      dx: sp.dx,
      dy: sp.dy,
      baseDx: sp.dx,
      baseDy: sp.dy,
      orbitPhase: sp.orbitPhase || 0,
      w: sp.w,
      h: sp.h,
      hp: subHp,
      maxHp: subHp,
      alive: true,
      hurtTimer: 0
    });
  }

  var initDir = (state.rng && state.rng.next() < 0.5) ? -1 : 1;

  state.boss = {
    kind: spec.kind,
    name: spec.name,
    shortName: spec.shortName,
    sector: sector,
    loop: loop,
    waveNum: wNum,
    x: Mechanics.PLAY_W * 0.5,
    y: -26,
    targetY: spec.y,
    entering: true,
    w: spec.w,
    h: spec.h,
    dir: initDir,
    speed: spec.speed + Math.min(20, loop * 7),
    hp: coreHp,
    maxHp: coreHp,
    phase: 1,
    hurtTimer: 0,
    phaseFlashTimer: 0,
    attackTimer: 0.72,
    attackStep: 0,
    chargeTimer: 0,
    chargeDuration: 0,
    chargeKind: "",
    summonCount: 0,
    rotAngle: 0,
    orbitAngle: 0,
    beamHoldTimer: 0,
    sweepSign: initDir,
    primaryColor: spec.primaryColor,
    secondaryColor: spec.secondaryColor,
    accentColor: spec.accentColor,
    parts: parts,
    beams: []
  };

  if (state.telemetry) {
    state.telemetry.bossStartTime = state.time || 0;
  }

  Mechanics.spawnPopup(state, Mechanics.PLAY_W * 0.5, spec.y + 20, "BOSS: " + spec.name, spec.primaryColor);
  return state.boss;
}

// =============================================================================
// ATTACK SCHEDULING & EXECUTION
// =============================================================================
function beginBossAttack(state, b, callbacks) {
  var loop = b.loop || 0;
  var p2 = b.phase === 2;
  var step = b.attackStep;
  b.attackStep++;

  if (b.kind === "mothership") {
    var cd0 = Math.max(0.68, (p2 ? 0.90 : 1.12) - loop * 0.08);
    if (p2 && (step % 2 === 1) && b.summonCount < 2 && typeof callbacks.onSpawnDrones === "function") {
      b.chargeKind = "summon";
      b.chargeDuration = 0.46;
      b.chargeTimer = 0.46;
      b.attackTimer = cd0;
      Mechanics.spawnTelegraph(state, "ring", b.x, b.y + 12, b.x, b.y + 12, 0.46, "brightCyan", 22);
      Mechanics.emitSfx(state, "clock");
      return;
    }
    b.chargeKind = p2 ? "fan5" : "fan3";
    b.chargeDuration = 0.46;
    b.chargeTimer = 0.46;
    b.attackTimer = cd0;
    Mechanics.spawnTelegraph(state, "ring", b.x, b.y + 12, b.x, b.y + 12, 0.46, p2 ? "brightRed" : "brightYellow", 20);
    for (var mi = 0; mi < b.parts.length; mi++) {
      if (b.parts[mi].alive) {
        var mt = b.parts[mi];
        Mechanics.spawnTelegraph(state, "ring", b.x + mt.dx, b.y + mt.dy + 6, b.x + mt.dx, b.y + mt.dy + 6, 0.46, "brightYellow", 10);
      }
    }
    Mechanics.emitSfx(state, "clock");
    return;
  }

  if (b.kind === "carrier") {
    var cd1 = Math.max(0.68, (p2 ? 0.90 : 1.14) - loop * 0.08);
    var aliveBays = countAliveParts(b);
    var aliveInv = countAliveInvaders(state);
    if ((step % 2 === 0) && aliveBays > 0 && aliveInv < 6 && typeof callbacks.onSpawnDrones === "function") {
      b.chargeKind = "bay_launch";
      b.chargeDuration = 0.56;
      b.chargeTimer = 0.56;
      b.attackTimer = cd1;
      for (var ci = 0; ci < b.parts.length; ci++) {
        var bay = b.parts[ci];
        if (bay.alive) {
          Mechanics.spawnTelegraph(state, "cone", b.x + bay.dx, b.y + bay.dy + 6, b.x + bay.dx, b.y + bay.dy + 44, 0.56, "brightYellow", 22);
        }
      }
      Mechanics.emitSfx(state, "clock");
      return;
    }
    b.chargeKind = "curtain";
    b.chargeDuration = 0.48;
    b.chargeTimer = 0.48;
    b.attackTimer = cd1;
    Mechanics.spawnTelegraph(state, "ring", b.x, b.y + 12, b.x, b.y + 12, 0.48, "brightRed", 20);
    Mechanics.emitSfx(state, "clock");
    return;
  }

  if (b.kind === "dreadnought") {
    var cd2 = Math.max(0.62, (p2 ? 0.78 : 1.02) - loop * 0.07);
    if ((step % 2 === 0) && b.beams.length === 0) {
      var warnSec = Mechanics.BALANCE.beamTelegraphSec;
      var fireSec = 0.88;
      var beamX = Mechanics.clamp(b.x, 30, Mechanics.PLAY_W - 30);
      b.beamHoldTimer = warnSec + fireSec + 0.08;
      b.attackTimer = warnSec + fireSec + (p2 ? 0.48 : 0.68);
      b.beams.push({
        x: beamX,
        y: b.y + 14,
        offsetX: 0,
        offsetY: 14,
        halfW: 11,
        state: "warn",
        timer: warnSec,
        maxTimer: warnSec,
        fireDuration: fireSec,
        colorKey: "brightRed",
        followBoss: false,
        bunkerTick: 0
      });
      Mechanics.spawnTelegraph(state, "line", beamX, b.y + 14, beamX, Mechanics.PLAY_BOTTOM, warnSec, "brightRed", 4);
      Mechanics.spawnPopup(state, beamX, b.y + 24, "THERMAL LOCK!", "brightRed");
      Mechanics.emitSfx(state, "clock");
      return;
    }
    b.chargeKind = "pincer";
    b.chargeDuration = 0.44;
    b.chargeTimer = 0.44;
    b.attackTimer = cd2;
    var anyProng = false;
    for (var di = 0; di < b.parts.length; di++) {
      var pr = b.parts[di];
      if (pr.alive) {
        anyProng = true;
        Mechanics.spawnTelegraph(state, "ring", b.x + pr.dx, b.y + pr.dy + 8, b.x + pr.dx, b.y + pr.dy + 8, 0.44, p2 ? "brightMagenta" : "brightCyan", 12);
      }
    }
    if (!anyProng) {
      Mechanics.spawnTelegraph(state, "ring", b.x, b.y + 12, b.x, b.y + 12, 0.44, "brightMagenta", 18);
    }
    Mechanics.emitSfx(state, "clock");
    return;
  }

  // Sector 3: ZERO-DAY LEVIATHAN
  var cd3 = Math.max(0.62, (p2 ? 0.80 : 1.00) - loop * 0.07);
  var mode = step % 4;
  if (mode === 2 && b.beams.length === 0) {
    var lWarn = 0.80;
    var lFire = 0.78;
    var cx = Mechanics.clamp(b.x, 76, Mechanics.PLAY_W - 76);
    var lx = Mechanics.clamp(cx - 48, 28, Mechanics.PLAY_W - 120);
    var rx = Mechanics.clamp(cx + 48, 120, Mechanics.PLAY_W - 28);
    b.beamHoldTimer = lWarn + lFire + 0.08;
    b.attackTimer = lWarn + lFire + (p2 ? 0.56 : 0.76);
    var lanes = [lx, rx];
    for (var li = 0; li < lanes.length; li++) {
      b.beams.push({
        x: lanes[li],
        y: b.y + 12,
        offsetX: lanes[li] - b.x,
        offsetY: 12,
        halfW: 8,
        state: "warn",
        timer: lWarn,
        maxTimer: lWarn,
        fireDuration: lFire,
        colorKey: "brightMagenta",
        followBoss: false,
        bunkerTick: 0
      });
      Mechanics.spawnTelegraph(state, "line", lanes[li], b.y + 12, lanes[li], Mechanics.PLAY_BOTTOM, lWarn, "brightMagenta", 3);
    }
    Mechanics.spawnPopup(state, b.x, b.y + 24, "DUAL LANCE LOCK!", "brightMagenta");
    Mechanics.emitSfx(state, "clock");
    return;
  }

  if (mode === 0 || mode === 3) {
    b.chargeKind = "spiral";
    b.chargeDuration = 0.48;
    b.chargeTimer = 0.48;
    b.attackTimer = cd3;
    Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.48, "brightCyan", 24);
    Mechanics.emitSfx(state, "clock");
    return;
  }

  b.chargeKind = "overdrive";
  b.chargeDuration = 0.48;
  b.chargeTimer = 0.48;
  b.attackTimer = cd3;
  Mechanics.spawnTelegraph(state, "ring", b.x, b.y + 10, b.x, b.y + 10, 0.48, "accent", 22);
  Mechanics.emitSfx(state, "clock");
}

function executeBossAttack(state, b, callbacks) {
  var sh = state.ship;
  var p2 = b.phase === 2;
  var kind = b.chargeKind;

  if (kind === "fan3" || kind === "fan5") {
    if (kind === "fan3") {
      var vxs3 = [-46, 0, 46];
      var vys3 = [116, 126, 116];
      for (var i3 = 0; i3 < vxs3.length; i3++) {
        Mechanics.fireEnemyBullet(state, b.x, b.y + 12, vxs3[i3], vys3[i3], {
          fromBoss: true, kind: "plasma", color: "brightYellow", r: 2.8
        });
      }
    } else {
      var bias = b.sweepSign * 17;
      b.sweepSign *= -1;
      var vxs5 = [-78, -39, 0, 39, 78];
      var vys5 = [114, 124, 130, 124, 114];
      for (var i5 = 0; i5 < vxs5.length; i5++) {
        Mechanics.fireEnemyBullet(state, b.x, b.y + 12, vxs5[i5] + bias, vys5[i5], {
          fromBoss: true, kind: "plasma", color: (i5 % 2 === 0) ? "brightRed" : "brightYellow", r: 2.8
        });
      }
    }
    // Alive wing turrets fire aimed flank shots
    for (var ti = 0; ti < b.parts.length; ti++) {
      var tur = b.parts[ti];
      if (!tur.alive) continue;
      var tx = b.x + tur.dx;
      var ty = b.y + tur.dy + 6;
      var aimVx = sh ? Mechanics.clamp((sh.x - tx) * 0.50, -58, 58) : (tur.dx < 0 ? -20 : 20);
      Mechanics.fireEnemyBullet(state, tx, ty, aimVx, 120, {
        fromBoss: true, kind: "bolt", color: "brightRed", r: 2.5
      });
    }
    Mechanics.emitSfx(state, "drop");
    return;
  }

  if (kind === "summon") {
    b.summonCount++;
    if (typeof callbacks.onSpawnDrones === "function") {
      callbacks.onSpawnDrones(b.x, b.y + 16, 2);
    }
    Mechanics.spawnShockwave(state, b.x, b.y + 12, 34, "brightCyan");
    Mechanics.spawnPopup(state, b.x, b.y + 22, "ESCORT BUGS DEPLOYED!", "brightCyan");
    for (var si = 0; si < b.parts.length; si++) {
      var st = b.parts[si];
      if (!st.alive) continue;
      Mechanics.fireEnemyBullet(state, b.x + st.dx, b.y + st.dy + 6, st.dx < 0 ? -24 : 24, 108, {
        fromBoss: true, kind: "bolt", color: "brightCyan", r: 2.4
      });
    }
    Mechanics.emitSfx(state, "dash");
    return;
  }

  if (kind === "bay_launch") {
    var aliveInv = countAliveInvaders(state);
    var room = Math.max(0, 6 - aliveInv);
    var toSpawn = Math.min(2, room);
    var aliveBays = [];
    for (var bi = 0; bi < b.parts.length; bi++) {
      if (b.parts[bi].alive) aliveBays.push(b.parts[bi]);
    }
    if (toSpawn > 0 && aliveBays.length > 0 && typeof callbacks.onSpawnDrones === "function") {
      if (aliveBays.length >= 2 && toSpawn === 2) {
        callbacks.onSpawnDrones(b.x + aliveBays[0].dx, b.y + aliveBays[0].dy + 10, 1);
        callbacks.onSpawnDrones(b.x + aliveBays[1].dx, b.y + aliveBays[1].dy + 10, 1);
      } else {
        callbacks.onSpawnDrones(b.x + aliveBays[0].dx, b.y + aliveBays[0].dy + 10, toSpawn);
      }
      Mechanics.spawnBurst(state, b.x, b.y + 14, "brightYellow", 8);
      Mechanics.emitSfx(state, "dash");
    }
    for (var cbi = 0; cbi < aliveBays.length; cbi++) {
      var ab = aliveBays[cbi];
      Mechanics.fireEnemyBullet(state, b.x + ab.dx, b.y + ab.dy + 8, ab.dx < 0 ? -18 : 18, 118, {
        fromBoss: true, kind: "bolt", color: "accent", r: 2.4
      });
    }
    return;
  }

  if (kind === "curtain") {
    var count = p2 ? 6 : 5;
    var sweepOff = b.sweepSign * 14;
    b.sweepSign *= -1;
    for (var ci = 0; ci < count; ci++) {
      var t = count > 1 ? (ci / (count - 1)) * 2 - 1 : 0;
      var cvx = t * (p2 ? 84 : 70) + sweepOff;
      var cvy = (p2 ? 120 : 112) + (ci % 2) * 20;
      Mechanics.fireEnemyBullet(state, b.x + t * 24, b.y + 12, cvx, cvy, {
        fromBoss: true,
        kind: "plasma",
        color: (ci % 2 === 0) ? "brightYellow" : "brightRed",
        r: 2.6
      });
    }
    Mechanics.emitSfx(state, "drop");
    return;
  }

  if (kind === "pincer") {
    var firedAny = false;
    for (var pi = 0; pi < b.parts.length; pi++) {
      var pr = b.parts[pi];
      if (!pr.alive) continue;
      firedAny = true;
      var side = pr.dx < 0 ? -1 : 1;
      var px = b.x + pr.dx;
      var py = b.y + pr.dy + 8;
      if (p2) {
        // Converging cross-bolts
        Mechanics.fireEnemyBullet(state, px, py, -side * 56, 144, {
          fromBoss: true, kind: "bolt", color: "brightMagenta", r: 2.6
        });
        Mechanics.fireEnemyBullet(state, px, py, -side * 22, 152, {
          fromBoss: true, kind: "plasma", color: "brightCyan", r: 2.7
        });
        Mechanics.fireEnemyBullet(state, px, py, side * 20, 138, {
          fromBoss: true, kind: "bolt", color: "brightCyan", r: 2.5
        });
      } else {
        Mechanics.fireEnemyBullet(state, px, py, -side * 38, 136, {
          fromBoss: true, kind: "plasma", color: "brightCyan", r: 2.6
        });
        Mechanics.fireEnemyBullet(state, px, py, side * 14, 132, {
          fromBoss: true, kind: "bolt", color: "brightMagenta", r: 2.5
        });
      }
    }
    if (!firedAny) {
      var fallbackVx = [-42, 0, 42];
      for (var fi = 0; fi < fallbackVx.length; fi++) {
        Mechanics.fireEnemyBullet(state, b.x, b.y + 14, fallbackVx[fi], 136, {
          fromBoss: true, kind: "plasma", color: "brightMagenta", r: 2.6
        });
      }
    }
    Mechanics.emitSfx(state, "drop");
    return;
  }

  if (kind === "spiral") {
    var petals = p2 ? 7 : 5;
    var baseShift = Math.sin(b.rotAngle * 1.1) * 0.16;
    var spd = p2 ? 148 : 132;
    for (var sp = 0; sp < petals; sp++) {
      var frac = petals > 1 ? sp / (petals - 1) : 0.5;
      var ang = (0.18 + frac * 0.64) * Math.PI + baseShift;
      Mechanics.fireEnemyBullet(state, b.x + Math.cos(ang) * 14, b.y + Math.sin(ang) * 14, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        fromBoss: true, kind: "orb", color: (sp % 2 === 0) ? "brightCyan" : "accent", r: 2.8
      });
    }
    for (var ni = 0; ni < b.parts.length; ni++) {
      var nd = b.parts[ni];
      if (!nd.alive) continue;
      var aimNodeVx = sh ? Mechanics.clamp((sh.x - (b.x + nd.dx)) * 0.38, -48, 48) : (nd.dx < 0 ? -24 : 24);
      Mechanics.fireEnemyBullet(state, b.x + nd.dx, b.y + nd.dy + 6, aimNodeVx, 132, {
        fromBoss: true, kind: "orb", color: "brightMagenta", r: 2.6
      });
    }
    Mechanics.emitSfx(state, "drop");
    return;
  }

  if (kind === "overdrive") {
    // Rhythmic safe-lane curtain: rotates safe lane index (left / center / right)
    var totalSlots = p2 ? 7 : 5;
    var safeSlot = (b.attackStep % 3 === 0) ? 1 : ((b.attackStep % 3 === 1) ? Math.floor(totalSlots * 0.5) : totalSlots - 2);
    for (var oi = 0; oi < totalSlots; oi++) {
      if (oi === safeSlot) continue;
      var ot = (oi / (totalSlots - 1)) * 2 - 1;
      var ovx = ot * (p2 ? 98 : 78);
      var ovy = (p2 ? 148 : 132) + (oi % 2) * 14;
      Mechanics.fireEnemyBullet(state, b.x + ot * 26, b.y + 12, ovx, ovy, {
        fromBoss: true,
        kind: "plasma",
        color: (oi % 2 === 0) ? "accent" : "brightCyan",
        r: 2.7
      });
    }
    Mechanics.emitSfx(state, "drop");
  }
}

// =============================================================================
// UPDATE LOOP
// =============================================================================
function updateBossBeams(state, b, dt, callbacks) {
  if (!b.beams || b.beams.length === 0) return;
  var sh = state.ship;

  for (var i = b.beams.length - 1; i >= 0; i--) {
    var beam = b.beams[i];
    beam.timer -= dt;
    if (beam.followBoss) {
      beam.x = Mechanics.clamp(b.x + (beam.offsetX || 0), 22, Mechanics.PLAY_W - 22);
    }
    beam.y = b.y + (beam.offsetY || 14);

    if (beam.state === "warn") {
      if (beam.timer <= 0) {
        beam.state = "fire";
        beam.timer = beam.fireDuration || 0.95;
        beam.maxTimer = beam.timer;
        beam.bunkerTick = 0;
        Mechanics.triggerShake(state, 3.0, 0.22);
        Mechanics.emitSfx(state, "drop");
        Mechanics.spawnShockwave(state, beam.x, beam.y + 4, 24, beam.colorKey || "brightRed");
      }
      continue;
    }

    // Active firing beam
    if (beam.timer <= 0) {
      b.beams.splice(i, 1);
      continue;
    }

    if (sh) {
      var distX = Math.abs(sh.x - beam.x);
      if (distX < beam.halfW + 4) {
        Mechanics.applyDamageToShip(state, "boss_beam");
      } else if (distX < beam.halfW + 13) {
        var edgeX = beam.x + (sh.x > beam.x ? beam.halfW : -beam.halfW);
        Mechanics.registerGraze(state, edgeX, sh.y);
      }
    }

    beam.bunkerTick -= dt;
    if (beam.bunkerTick <= 0) {
      beam.bunkerTick = 0.22;
      if (typeof callbacks.hitBunker === "function") {
        callbacks.hitBunker(beam.x, Mechanics.BUNKER_Y + 8, beam.halfW, 1);
      }
      Mechanics.spawnBurst(state, beam.x, Mechanics.PLAY_BOTTOM - 5, beam.colorKey || "brightYellow", 2);
    }
  }
}

function updateBoss(state, dt, callbacks) {
  if (!state || !state.boss || state.boss.hp <= 0) return;
  callbacks = callbacks || {};
  var b = state.boss;

  if (b.hurtTimer > 0) b.hurtTimer = Math.max(0, b.hurtTimer - dt);
  if (b.phaseFlashTimer > 0) b.phaseFlashTimer = Math.max(0, b.phaseFlashTimer - dt);
  if (b.beamHoldTimer > 0) b.beamHoldTimer = Math.max(0, b.beamHoldTimer - dt);
  for (var pi = 0; pi < b.parts.length; pi++) {
    if (b.parts[pi].hurtTimer > 0) {
      b.parts[pi].hurtTimer = Math.max(0, b.parts[pi].hurtTimer - dt);
    }
  }

  b.rotAngle += dt * (b.phase === 2 ? 2.6 : 1.45);
  if (b.kind === "leviathan") {
    b.orbitAngle += dt * (b.phase === 2 ? 1.85 : 1.15);
    for (var oi = 0; oi < b.parts.length; oi++) {
      var nd = b.parts[oi];
      nd.dx = Math.cos(b.orbitAngle + nd.orbitPhase) * 35;
      nd.dy = Math.sin(b.orbitAngle + nd.orbitPhase) * 11 + 2;
    }
  }

  // Smooth fly-in entry
  if (b.entering) {
    b.y += (b.targetY - b.y) * Math.min(1, dt * 4.5) + 32 * dt;
    if (b.y >= b.targetY) {
      b.y = b.targetY;
      b.entering = false;
      Mechanics.spawnShockwave(state, b.x, b.y, 44, b.primaryColor);
      Mechanics.emitSfx(state, "clock");
    }
    return;
  }

  // Phase 2 transition at <= 50% HP
  if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
    b.phase = 2;
    b.phaseFlashTimer = 0.85;
    b.attackTimer = Math.min(b.attackTimer, 0.45);
    Mechanics.triggerHitstop(state, 0.05);
    Mechanics.triggerShake(state, 4.2, 0.28);
    Mechanics.triggerFlash(state, b.secondaryColor, 0.08);
    Mechanics.spawnShockwave(state, b.x, b.y, 64, b.secondaryColor);
    Mechanics.spawnBurst(state, b.x, b.y, b.primaryColor, 18);
    Mechanics.spawnPopup(state, b.x, b.y + 18, "PHASE 2: OVERDRIVE!", "brightYellow");
    Mechanics.emitSfx(state, "levelup");
  }

  // Horizontal patrol & Dreadnought P2 player tracking
  var margin = Math.round(b.w * 0.5) + 18;
  var moveMult = b.phase === 2 ? 1.32 : 1.0;
  if (b.beamHoldTimer > 0) {
    moveMult = 0.08;
  }
  var moveSpd = b.speed * moveMult;

  if (b.kind === "dreadnought" && b.phase === 2 && b.beamHoldTimer <= 0 && state.ship) {
    var trackDx = state.ship.x - b.x;
    if (Math.abs(trackDx) > 10) {
      b.dir = trackDx > 0 ? 1 : -1;
    }
    moveSpd = b.speed * 1.38;
  }

  b.x += b.dir * moveSpd * dt;
  if (b.x < margin) {
    b.x = margin;
    b.dir = 1;
  } else if (b.x > Mechanics.PLAY_W - margin) {
    b.x = Mechanics.PLAY_W - margin;
    b.dir = -1;
  }

  // Subtle vertical hover bob
  b.y = b.targetY + Math.sin((state.time || 0) * (b.phase === 2 ? 3.2 : 2.0)) * 2.4;

  // Update active & warning beams
  updateBossBeams(state, b, dt, callbacks);

  // Charge-telegraph -> execute attack cycle
  if (b.chargeTimer > 0) {
    b.chargeTimer -= dt;
    if (b.chargeTimer <= 0) {
      b.chargeTimer = 0;
      executeBossAttack(state, b, callbacks);
      b.chargeKind = "";
      b.chargeDuration = 0;
    }
  } else {
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      beginBossAttack(state, b, callbacks);
    }
  }
}

// =============================================================================
// HIT DETECTION & DAMAGE
// =============================================================================
function checkBossBulletHit(state, bl) {
  if (!state || !state.boss || state.boss.hp <= 0 || !bl) return false;
  var b = state.boss;
  if (b.entering && b.y < Mechanics.PLAY_TOP - 8) return false;

  var rawDmg = bl.dmg || 1;
  var br = bl.r || 3;

  // 1. Check destructible parts first
  for (var i = 0; i < b.parts.length; i++) {
    var p = b.parts[i];
    if (!p.alive) continue;
    var px = b.x + p.dx;
    var py = b.y + p.dy;
    if (Math.abs(bl.x - px) <= p.w * 0.5 + br && Math.abs(bl.y - py) <= p.h * 0.5 + br) {
      p.hp -= rawDmg;
      p.hurtTimer = 0.09;
      state.score += 35;
      Mechanics.spawnBurst(state, bl.x, bl.y, b.secondaryColor, 6);
      Mechanics.emitSfx(state, "bosshit");

      if (p.hp <= 0) {
        p.hp = 0;
        p.alive = false;
        state.score += 400;
        Mechanics.triggerHitstop(state, 0.05);
        Mechanics.triggerShake(state, 4.0, 0.24);
        Mechanics.triggerFlash(state, "brightYellow", 0.06);
        Mechanics.spawnShockwave(state, px, py, 46, "brightYellow");
        Mechanics.spawnBurst(state, px, py, b.primaryColor, 18);
        Mechanics.emitSfx(state, "clear3");
        if (b.kind === "carrier") {
          Mechanics.spawnPopup(state, px, py, "BAY BREACHED!", "brightYellow");
        } else {
          Mechanics.spawnPopup(state, px, py, p.label + " DOWN +400", "brightYellow");
        }
        // Guaranteed powerup drop on subsystem destruction
        Mechanics.spawnPowerup(state, px, py, "");
      }
      return true;
    }
  }

  // 2. Check main boss core
  if (Math.abs(bl.x - b.x) <= b.w * 0.5 + br && Math.abs(bl.y - b.y) <= b.h * 0.5 + br) {
    var armored = isCarrierArmored(b);
    var effDmg = armored ? rawDmg * 0.65 : rawDmg;
    b.hp -= effDmg;
    b.hurtTimer = 0.08;
    state.score += 35;
    Mechanics.spawnBurst(state, bl.x, bl.y, armored ? "accent" : b.secondaryColor, 5);
    Mechanics.emitSfx(state, "bosshit");

    if (b.hp <= 0) {
      var killPts = 1500 + (b.sector || 0) * 500;
      state.score += killPts;
      Mechanics.triggerHitstop(state, 0.09);
      Mechanics.triggerShake(state, 6.5, 0.42);
      Mechanics.triggerFlash(state, "brightYellow", 0.10);
      Mechanics.spawnShockwave(state, b.x, b.y, 78, "brightYellow");
      Mechanics.spawnShockwave(state, b.x, b.y, 52, b.primaryColor);
      Mechanics.spawnBurst(state, b.x, b.y, b.primaryColor, 26);
      Mechanics.spawnBurst(state, b.x - 18, b.y, b.secondaryColor, 14);
      Mechanics.spawnBurst(state, b.x + 18, b.y, b.accentColor, 14);
      Mechanics.spawnPopup(state, b.x, b.y, b.shortName + " KO +" + killPts, "brightYellow");
      Mechanics.emitSfx(state, "bossko");

      // Clear remaining boss projectiles on dramatic kill
      if (state.enemyBullets) {
        for (var ebi = state.enemyBullets.length - 1; ebi >= 0; ebi--) {
          if (state.enemyBullets[ebi].fromBoss) {
            state.enemyBullets.splice(ebi, 1);
          }
        }
      }

      if (state.telemetry) {
        if (!state.telemetry.bossClearTimes) state.telemetry.bossClearTimes = [];
        var clearSec = Math.max(0, (state.time || 0) - (state.telemetry.bossStartTime || 0));
        state.telemetry.bossClearTimes.push(Math.round(clearSec * 100) / 100);
      }

      // Guaranteed boss kill rewards: repair + upgrade
      Mechanics.spawnPowerup(state, b.x - 18, b.y + 4, "repair");
      Mechanics.spawnPowerup(state, b.x + 18, b.y + 4, "upgrade");
      state.boss = null;
    }
    return true;
  }

  return false;
}

// =============================================================================
// AUTO-AI QUERY HOOKS
// =============================================================================
function getBossTargets(state) {
  var targets = [];
  if (!state || !state.boss || state.boss.hp <= 0) return targets;
  var b = state.boss;
  for (var i = 0; i < b.parts.length; i++) {
    var p = b.parts[i];
    if (p.alive) {
      targets.push({
        x: b.x + p.dx,
        y: b.y + p.dy,
        hp: p.hp,
        isPart: true
      });
    }
  }
  targets.push({
    x: b.x,
    y: b.y,
    hp: b.hp,
    isPart: false
  });
  return targets;
}

function getBossDangerZones(state) {
  var zones = [];
  if (!state || !state.boss || !state.boss.beams || state.boss.beams.length === 0) return zones;
  var beams = state.boss.beams;
  for (var i = 0; i < beams.length; i++) {
    var bm = beams[i];
    zones.push({
      x: bm.x,
      halfW: bm.halfW + 4,
      urgent: (bm.state === "fire") || (bm.timer < 0.34)
    });
  }
  return zones;
}

// =============================================================================
// RENDERING HELPERS
// =============================================================================
function drawPartCracks(ctx, px, py, p, pal) {
  if (!p.alive || p.hp >= p.maxHp * 0.68) return;
  var dmgFrac = 1 - (p.hp / p.maxHp);
  ctx.strokeStyle = pal.isLight ? pal.fg : pal.darkerBg;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px - 3, py - 3);
  ctx.lineTo(px, py);
  ctx.lineTo(px + 3, py - 2);
  if (dmgFrac > 0.55) {
    ctx.moveTo(px, py);
    ctx.lineTo(px - 2, py + 4);
    ctx.moveTo(px + 1, py + 1);
    ctx.lineTo(px + 4, py + 4);
  }
  ctx.stroke();

  // Mini HP bar under damaged subsystem
  var mw = Math.max(10, p.w - 2);
  var mx = Math.round(px - mw * 0.5);
  var my = Math.round(py + p.h * 0.5 + 2);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(mx - 1, my - 1, mw + 2, 4);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(mx, my, Math.max(1, Math.round(mw * (p.hp / p.maxHp))), 2);
}

function renderBossBeams(ctx, ox, shakeY, state, b, pal) {
  if (!b.beams || b.beams.length === 0) return;
  var time = state.time || 0;

  for (var i = 0; i < b.beams.length; i++) {
    var bm = b.beams[i];
    var bx = Math.round(ox + bm.x);
    var topY = Math.round(bm.y + shakeY);
    var botY = Math.round(Mechanics.PLAY_BOTTOM + shakeY);
    var beamH = Math.max(0, botY - topY);
    var col = Mechanics.palColor(pal, bm.colorKey || "brightRed");
    var frac = Mechanics.clamp(1 - bm.timer / Math.max(0.01, bm.maxTimer), 0, 1);

    ctx.save();
    if (bm.state === "warn") {
      var pulse = 0.45 + 0.55 * Math.abs(Math.sin(time * 24 + i));
      // Soft warning corridor
      ctx.globalAlpha = 0.10 + 0.12 * pulse;
      ctx.fillStyle = col;
      ctx.fillRect(bx - bm.halfW, topY, bm.halfW * 2, beamH);

      // Converging danger rails
      var railOffset = Math.max(2, Math.round(bm.halfW * (1.15 - frac * 0.35)));
      ctx.globalAlpha = 0.45 + 0.45 * frac;
      ctx.fillStyle = col;
      ctx.fillRect(bx - railOffset, topY, 1, beamH);
      ctx.fillRect(bx + railOffset - 1, topY, 1, beamH);

      // Center sightline
      ctx.globalAlpha = 0.55 + 0.40 * pulse;
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(bx - 1, topY, 2, beamH);

      // Muzzle charge orb
      var orbR = 3 + frac * 6;
      ctx.globalAlpha = 0.75 + 0.25 * pulse;
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.arc(bx, topY, orbR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dramatic active Thermal / Lance beam
      var flicker = 0.85 + 0.15 * Math.sin(time * 48 + i * 3);
      var wOuter = bm.halfW + 3;
      var wInner = Math.max(3, Math.round(bm.halfW * 0.52));
      var wSpine = Math.max(2, Math.round(bm.halfW * 0.25));

      ctx.globalAlpha = 0.26 * flicker;
      ctx.fillStyle = col;
      ctx.fillRect(bx - wOuter, topY, wOuter * 2, beamH);

      ctx.globalAlpha = 0.86 * flicker;
      ctx.fillStyle = col;
      ctx.fillRect(bx - bm.halfW, topY, bm.halfW * 2, beamH);

      ctx.globalAlpha = 0.94;
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(bx - wInner, topY, wInner * 2, beamH);

      ctx.globalAlpha = 1.0;
      ctx.fillStyle = pal.isLight ? pal.darkerBg : pal.brightFg;
      ctx.fillRect(bx - wSpine, topY, wSpine * 2, beamH);

      // Scrolling energy bands along beam
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
      var bandStep = 18;
      var scrollOff = Math.floor((time * 240) % bandStep);
      for (var gy = topY + scrollOff; gy < botY - 4; gy += bandStep) {
        ctx.fillRect(bx - bm.halfW + 2, gy, (bm.halfW - 2) * 2, 2);
      }

      // Muzzle flare and ground impact splash
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, topY, bm.halfW + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.arc(bx, topY, Math.max(3, bm.halfW * 0.55), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(bx - bm.halfW - 3, botY - 3, (bm.halfW + 3) * 2, 3);
    }
    ctx.restore();
  }
}

function renderMothership(ctx, bx, by, b, pal, time) {
  var hullCol = b.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, b.primaryColor);
  var secCol = Mechanics.palColor(pal, b.secondaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var trimCol = pal.isLight ? pal.fg : pal.darkerBg;

  // Destructible wing turrets first (mounted under saucer shoulders)
  for (var i = 0; i < b.parts.length; i++) {
    var p = b.parts[i];
    var px = Math.round(bx + p.dx);
    var py = Math.round(by + p.dy);
    if (p.alive) {
      ctx.fillStyle = p.hurtTimer > 0 ? pal.brightFg : secCol;
      ctx.fillRect(px - 8, py - 5, 16, 9);
      ctx.fillStyle = hullCol;
      ctx.fillRect(px - 6, py - 3, 12, 5);
      // Twin plasma barrels
      ctx.fillStyle = trimCol;
      ctx.fillRect(px - 5, py + 4, 3, 4);
      ctx.fillRect(px + 2, py + 4, 3, 4);
      ctx.fillStyle = accCol;
      ctx.fillRect(px - 4, py + 5, 1, 3);
      ctx.fillRect(px + 3, py + 5, 1, 3);
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 7.5, py - 4.5, 15, 8);
      drawPartCracks(ctx, px, py, p, pal);
    } else {
      // Destroyed wing mount stump
      ctx.fillStyle = pal.muted;
      ctx.fillRect(px - 5, py - 3, 10, 4);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(px - 3, py - 1, 6, 3);
    }
  }

  // Main armored saucer hull
  ctx.fillStyle = hullCol;
  ctx.fillRect(bx - 22, by - 14, 44, 6);
  ctx.fillRect(bx - 34, by - 8, 68, 13);
  ctx.fillRect(bx - 18, by + 5, 36, 7);

  // Crisp contrast outline for dark & light themes
  ctx.strokeStyle = trimCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 33.5, by - 7.5, 67, 12);

  // Recessed command viewport + sweeping scanner pips
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 24, by - 5, 48, 6);
  var scanIdx = Math.floor(time * 8) % 5;
  for (var l = 0; l < 5; l++) {
    var lx = bx - 18 + l * 9;
    ctx.fillStyle = (l === scanIdx) ? accCol : secCol;
    ctx.fillRect(lx - 2, by - 3, 4, 2);
  }

  // Phase 2 exposed glowing reactor core
  if (b.phase === 2) {
    var rPulse = 0.65 + 0.35 * Math.sin(time * 16);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 10, by + 2, 20, 9);
    ctx.globalAlpha = rPulse;
    ctx.fillStyle = secCol;
    ctx.beginPath();
    ctx.arc(bx, by + 6, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hullCol;
    ctx.beginPath();
    ctx.arc(bx, by + 6, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // Phase 1 armored ventral hatch
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 8, by + 6, 16, 4);
    ctx.fillStyle = secCol;
    ctx.fillRect(bx - 5, by + 7, 10, 2);
  }

  // Charge glow telegraph
  if (b.chargeTimer > 0 && b.chargeDuration > 0) {
    var cf = 1 - b.chargeTimer / b.chargeDuration;
    ctx.globalAlpha = 0.45 + 0.55 * cf;
    ctx.fillStyle = (b.chargeKind === "summon") ? accCol : secCol;
    ctx.beginPath();
    ctx.arc(bx, by + 12, 3 + cf * 3.5, 0, Math.PI * 2);
    ctx.fill();
    for (var ci = 0; ci < b.parts.length; ci++) {
      if (b.parts[ci].alive) {
        ctx.beginPath();
        ctx.arc(bx + b.parts[ci].dx, by + b.parts[ci].dy + 7, 2 + cf * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function renderCarrier(ctx, bx, by, b, pal, time) {
  var hullCol = b.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, b.primaryColor);
  var secCol = Mechanics.palColor(pal, b.secondaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var trimCol = pal.isLight ? pal.fg : pal.darkerBg;
  var armored = isCarrierArmored(b);

  // Upper command deck & broad flight deck
  ctx.fillStyle = hullCol;
  ctx.fillRect(bx - 18, by - 15, 36, 5);
  ctx.fillRect(bx - 42, by - 10, 84, 14);
  ctx.fillRect(bx - 14, by + 4, 28, 10);

  // Hazard deck stripes
  ctx.fillStyle = pal.darkerBg;
  for (var hx = -36; hx <= 32; hx += 10) {
    ctx.fillRect(bx + hx, by - 8, 5, 3);
  }

  // Bridge windows
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 12, by - 13, 24, 3);
  ctx.fillStyle = accCol;
  ctx.fillRect(bx - 10, by - 12, 6, 1);
  ctx.fillRect(bx - 2, by - 12, 4, 1);
  ctx.fillRect(bx + 4, by - 12, 6, 1);

  ctx.strokeStyle = trimCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 41.5, by - 9.5, 83, 13);

  // Destructible Twin Launch Bays
  var opening = (b.chargeKind === "bay_launch" && b.chargeDuration > 0)
    ? Mechanics.clamp(1 - b.chargeTimer / b.chargeDuration, 0, 1)
    : 0;

  for (var i = 0; i < b.parts.length; i++) {
    var bay = b.parts[i];
    var px = Math.round(bx + bay.dx);
    var py = Math.round(by + bay.dy);
    if (bay.alive) {
      ctx.fillStyle = bay.hurtTimer > 0 ? pal.brightFg : secCol;
      ctx.fillRect(px - 10, py - 6, 20, 13);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(px - 7, py - 3, 14, 9);

      // Animated sliding bay doors
      var doorW = Math.max(1, Math.round(6 * (1 - opening)));
      ctx.fillStyle = hullCol;
      ctx.fillRect(px - 7, py - 3, doorW, 8);
      ctx.fillRect(px + 7 - doorW, py - 3, doorW, 8);

      // Glowing launch rail inside when opening
      if (opening > 0.1) {
        ctx.globalAlpha = 0.5 + 0.5 * opening;
        ctx.fillStyle = accCol;
        ctx.fillRect(px - 2, py - 2, 4, 8);
        ctx.globalAlpha = 1;
      }

      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 9.5, py - 5.5, 19, 12);
      drawPartCracks(ctx, px, py, bay, pal);
    } else {
      // Breached bay hulk
      ctx.fillStyle = pal.muted;
      ctx.fillRect(px - 8, py - 5, 16, 6);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(px - 5, py - 3, 10, 4);
    }
  }

  // Central core: visually armored while both bays alive, exposed once breached
  if (armored) {
    var sPulse = 0.55 + 0.35 * Math.sin(time * 7);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 10, by + 2, 20, 10);
    ctx.globalAlpha = sPulse;
    ctx.strokeStyle = accCol;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - 12.5, by + 0.5, 25, 13);
    ctx.fillStyle = accCol;
    ctx.fillRect(bx - 7, by + 5, 14, 4);
    ctx.globalAlpha = 1;
  } else {
    var ePulse = 0.65 + 0.35 * Math.sin(time * (b.phase === 2 ? 16 : 10));
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 9, by + 2, 18, 10);
    ctx.globalAlpha = ePulse;
    ctx.fillStyle = secCol;
    ctx.fillRect(bx - 6, by + 4, 12, 6);
    ctx.fillStyle = hullCol;
    ctx.fillRect(bx - 3, by + 5, 6, 4);
    ctx.globalAlpha = 1;
  }
}

function renderDreadnought(ctx, bx, by, b, pal, time) {
  var hullCol = b.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, b.primaryColor);
  var secCol = Mechanics.palColor(pal, b.secondaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var trimCol = pal.isLight ? pal.fg : pal.darkerBg;

  // Heavy dreadnought superstructure
  ctx.fillStyle = hullCol;
  ctx.fillRect(bx - 24, by - 15, 48, 7);
  ctx.fillRect(bx - 36, by - 8, 72, 12);
  ctx.fillRect(bx - 12, by + 4, 24, 11);

  // Cooling fins & overdrive conduits
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 20, by - 12, 40, 4);
  ctx.fillStyle = (b.phase === 2 && Math.floor(time * 12) % 2 === 0) ? accCol : secCol;
  for (var fx = -16; fx <= 16; fx += 8) {
    ctx.fillRect(bx + fx - 2, by - 11, 4, 2);
  }

  ctx.strokeStyle = trimCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 35.5, by - 7.5, 71, 11);

  // Destructible Twin Prong Emitters
  for (var i = 0; i < b.parts.length; i++) {
    var pr = b.parts[i];
    var px = Math.round(bx + pr.dx);
    var py = Math.round(by + pr.dy);
    if (pr.alive) {
      ctx.fillStyle = pr.hurtTimer > 0 ? pal.brightFg : hullCol;
      ctx.fillRect(px - 7, py - 8, 14, 13);
      // Forward pincer fork tips
      ctx.fillStyle = secCol;
      ctx.fillRect(px - 6, py + 5, 4, 5);
      ctx.fillRect(px + 2, py + 5, 4, 5);
      // Emitter coil
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(px - 4, py - 4, 8, 6);
      ctx.fillStyle = (b.phase === 2) ? accCol : secCol;
      ctx.fillRect(px - 2, py - 2, 4, 3);
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 6.5, py - 7.5, 13, 12);
      drawPartCracks(ctx, px, py, pr, pal);
    } else {
      ctx.fillStyle = pal.muted;
      ctx.fillRect(px - 5, py - 6, 10, 5);
    }
  }

  // Central Thermal Core Cannon lens
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 9, by + 3, 18, 11);
  var beamActive = b.beams && b.beams.length > 0;
  var lensPulse = beamActive ? (0.75 + 0.25 * Math.sin(time * 26)) : (0.55 + 0.35 * Math.sin(time * 8));
  ctx.globalAlpha = lensPulse;
  ctx.fillStyle = beamActive ? accCol : secCol;
  ctx.beginPath();
  ctx.arc(bx, by + 10, beamActive ? 5.5 : 4.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.brightYellow;
  ctx.beginPath();
  ctx.arc(bx, by + 10, beamActive ? 2.8 : 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function renderLeviathan(ctx, bx, by, b, pal, time) {
  var primCol = b.hurtTimer > 0 ? pal.brightFg : Mechanics.palColor(pal, b.primaryColor);
  var secCol = Mechanics.palColor(pal, b.secondaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var trimCol = pal.isLight ? pal.fg : pal.darkerBg;

  // Outer wing stabilizers
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 30, by - 7, 60, 14);
  ctx.strokeStyle = primCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 29.5, by - 6.5, 59, 13);

  // Energy tethers to orbiting shield nodes
  for (var ti = 0; ti < b.parts.length; ti++) {
    var tnd = b.parts[ti];
    if (!tnd.alive) continue;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = secCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + tnd.dx, by + tnd.dy);
    ctx.stroke();
    ctx.restore();
  }

  // Concentric singularity aura rings
  var auraR = 17 + Math.sin(time * 6) * 1.5;
  ctx.save();
  ctx.globalAlpha = b.phase === 2 ? 0.72 : 0.48;
  ctx.strokeStyle = b.phase === 2 ? accCol : secCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, auraR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Rotating Omarchy O-Maze Singularity Core
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(b.rotAngle * 0.45);
  var cell = 2;
  var half = Math.floor(OMARCHY_CORE_GLYPH.length * cell * 0.5);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(-half - 2, -half - 2, half * 2 + 4, half * 2 + 4);
  ctx.fillStyle = primCol;
  for (var r = 0; r < OMARCHY_CORE_GLYPH.length; r++) {
    var row = OMARCHY_CORE_GLYPH[r];
    for (var c = 0; c < row.length; c++) {
      if (row.charAt(c) === "1") {
        ctx.fillRect(-half + c * cell, -half + r * cell, cell, cell);
      }
    }
  }
  // Glowing singularity center pupil
  ctx.fillStyle = b.phase === 2 ? pal.brightYellow : secCol;
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();

  // Orbiting Shield Nodes (diamond-faceted emitter pods)
  for (var ni = 0; ni < b.parts.length; ni++) {
    var nd = b.parts[ni];
    if (!nd.alive) continue;
    var nx = Math.round(bx + nd.dx);
    var ny = Math.round(by + nd.dy);
    var nCol = nd.hurtTimer > 0 ? pal.brightFg : secCol;

    ctx.fillStyle = nCol;
    ctx.beginPath();
    ctx.moveTo(nx, ny - 7);
    ctx.lineTo(nx + 7, ny);
    ctx.lineTo(nx, ny + 7);
    ctx.lineTo(nx - 7, ny);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(nx - 3, ny - 3, 6, 6);
    ctx.fillStyle = b.phase === 2 ? accCol : primCol;
    ctx.fillRect(nx - 1, ny - 1, 2, 2);
    drawPartCracks(ctx, nx, ny, nd, pal);
  }

  // Charge pulse ring
  if (b.chargeTimer > 0 && b.chargeDuration > 0) {
    var cf = 1 - b.chargeTimer / b.chargeDuration;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * cf;
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bx, by, 10 + cf * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function renderBoss(ctx, ox, shakeY, state, pal) {
  if (!state || !state.boss || state.boss.hp <= 0) return;
  var b = state.boss;
  var time = state.time || 0;

  // Render beams first so boss muzzle overlaps beam origin cleanly
  renderBossBeams(ctx, ox, shakeY, state, b, pal);

  var bx = Math.round(ox + b.x);
  var by = Math.round(b.y + shakeY);

  // Phase 2 overdrive shimmer aura behind hull
  if (b.phase === 2) {
    ctx.save();
    ctx.globalAlpha = 0.16 + 0.12 * Math.abs(Math.sin(time * 12));
    ctx.fillStyle = Mechanics.palColor(pal, b.secondaryColor);
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(b.w, b.h) * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (b.kind === "mothership") {
    renderMothership(ctx, bx, by, b, pal, time);
  } else if (b.kind === "carrier") {
    renderCarrier(ctx, bx, by, b, pal, time);
  } else if (b.kind === "dreadnought") {
    renderDreadnought(ctx, bx, by, b, pal, time);
  } else {
    renderLeviathan(ctx, bx, by, b, pal, time);
  }
}

// =============================================================================
// TOP-CENTER BOSS HUD
// =============================================================================
function renderBossHud(ctx, viewW, state, pal) {
  if (!state || !state.boss || state.boss.hp <= 0) return;
  var b = state.boss;

  var bw = 168;
  var boxW = bw + 10;
  var boxH = 18;
  var boxX = Math.round(viewW * 0.5 - boxW * 0.5);
  var boxY = 25;
  var barX = boxX + 5;
  var barY = boxY + 11;
  var barH = 4;

  var primCol = Mechanics.palColor(pal, b.primaryColor);
  var secCol = Mechanics.palColor(pal, b.secondaryColor);
  var borderCol = b.phase === 2 ? pal.brightYellow : primCol;
  if (pal.isLight && borderCol === pal.brightYellow) {
    borderCol = pal.fg;
  }

  ctx.save();
  // Backing plate
  ctx.globalAlpha = pal.isLight ? 0.94 : 0.90;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

  // Subsystem status pips flanking the boss title
  for (var pi = 0; pi < b.parts.length; pi++) {
    var pt = b.parts[pi];
    var pipX = (pi === 0) ? (boxX + 5) : (boxX + boxW - 9);
    var pipY = boxY + 4;
    ctx.fillStyle = pt.alive ? secCol : pal.muted;
    ctx.globalAlpha = pt.alive ? 1 : 0.45;
    ctx.fillRect(pipX, pipY, 4, 4);
    if (pal.isLight && pt.alive) {
      ctx.strokeStyle = pal.fg;
      ctx.strokeRect(pipX + 0.5, pipY + 0.5, 3, 3);
    }
  }
  ctx.globalAlpha = 1;

  // Boss Title (+ status tag)
  var tag = "";
  if (b.phase === 2) tag = " [P2]";
  else if (isCarrierArmored(b)) tag = " [ARMORED]";
  var title = b.name + tag;

  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  var titleX = Math.round(viewW * 0.5);
  var titleY = boxY + 8;
  if (!pal.isLight) {
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(title, titleX + 1, titleY + 1);
  }
  ctx.fillStyle = pal.isLight ? pal.fg : (b.phase === 2 ? pal.brightYellow : primCol);
  ctx.fillText(title, titleX, titleY);
  ctx.textAlign = "left";

  // Segmented HP Bar
  ctx.fillStyle = pal.isLight ? pal.muted : pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.32 : 1;
  ctx.fillRect(barX, barY, bw, barH);
  ctx.globalAlpha = 1;

  var hpFrac = Mechanics.clamp(b.hp / Math.max(1, b.maxHp), 0, 1);
  var fillW = Math.round(bw * hpFrac);
  var fillCol = b.hurtTimer > 0
    ? pal.brightFg
    : (b.phase === 2 ? secCol : primCol);
  ctx.fillStyle = fillCol;
  ctx.fillRect(barX, barY, fillW, barH);

  // 10-segment divider ticks
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.72;
  for (var seg = 1; seg < 10; seg++) {
    if (seg === 5) continue; // Phase 2 marker goes at 50%
    var sx = barX + Math.round((bw * seg) / 10);
    ctx.fillRect(sx, barY, 1, barH);
  }
  ctx.globalAlpha = 1;

  // Phase 2 threshold marker tick at 50%
  var midX = barX + Math.round(bw * 0.5);
  ctx.fillStyle = pal.isLight ? pal.fg : pal.brightYellow;
  ctx.fillRect(midX - 1, barY - 1, 2, barH + 2);

  ctx.restore();
}
