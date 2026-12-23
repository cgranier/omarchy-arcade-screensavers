.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL FLIGHT 2.0 — Multi-Part 2.5D Sector Bosses & Telegraphed Beam Warfare
// Pure theme-adaptive Canvas2D (palette-driven colors, deterministic RNG,
// standard Canvas2D path/rect/arc primitives only).
// =============================================================================

var BOSS_SPECS = [
  {
    sectorIdx: 0,
    kind: "cruiser",
    name: "SYNTHWAVE CRUISER",
    subtitle: "DELTA DREADNOUGHT",
    targetZ: 4.6,
    coreRx: 0.25,
    coreRy: 0.16,
    primaryColor: "brightRed",
    accentColor: "brightYellow",
    glowColor: "brightMagenta",
    parts: [
      { id: "leftNacelle",  label: "PORT NACELLE",      dx: -0.34, dy: 0.04, rx: 0.16, ry: 0.12 },
      { id: "rightNacelle", label: "STARBOARD NACELLE", dx:  0.34, dy: 0.04, rx: 0.16, ry: 0.12 }
    ]
  },
  {
    sectorIdx: 1,
    kind: "carrier",
    name: "CANYON CARRIER",
    subtitle: "TWIN-HULL FORTRESS",
    targetZ: 4.8,
    coreRx: 0.26,
    coreRy: 0.18,
    primaryColor: "orange",
    accentColor: "brightYellow",
    glowColor: "brightRed",
    parts: [
      { id: "leftBay",  label: "PORT LAUNCH BAY",      dx: -0.36, dy: 0.06, rx: 0.17, ry: 0.14 },
      { id: "rightBay", label: "STARBOARD LAUNCH BAY", dx:  0.36, dy: 0.06, rx: 0.17, ry: 0.14 }
    ]
  },
  {
    sectorIdx: 2,
    kind: "aegis",
    name: "ORBITAL AEGIS",
    subtitle: "VECTOR CITADEL",
    targetZ: 4.9,
    coreRx: 0.25,
    coreRy: 0.22,
    primaryColor: "cyan",
    accentColor: "brightCyan",
    glowColor: "brightYellow",
    parts: [
      { id: "leftNode",  label: "PORT SHIELD NODE",      dx: -0.40, dy: 0.0, rx: 0.15, ry: 0.15 },
      { id: "rightNode", label: "STARBOARD SHIELD NODE", dx:  0.40, dy: 0.0, rx: 0.15, ry: 0.15 }
    ]
  },
  {
    sectorIdx: 3,
    kind: "singularity",
    name: "SINGULARITY O-CORE",
    subtitle: "OMARCHY O-MAZE LEVIATHAN",
    targetZ: 4.7,
    coreRx: 0.26,
    coreRy: 0.24,
    primaryColor: "brightGreen",
    accentColor: "brightMagenta",
    glowColor: "brightCyan",
    parts: [
      { id: "leftPylon",  label: "PORT PLASMA PYLON",      dx: -0.44, dy: -0.02, rx: 0.15, ry: 0.18 },
      { id: "rightPylon", label: "STARBOARD PLASMA PYLON", dx:  0.44, dy: -0.02, rx: 0.15, ry: 0.18 }
    ]
  }
];

function _alivePartCount(boss) {
  if (!boss || !boss.parts) return 0;
  var n = 0;
  for (var i = 0; i < boss.parts.length; i++) {
    if (boss.parts[i].alive) n++;
  }
  return n;
}

function _countAliveEnemies(state, callbacks) {
  if (callbacks && typeof callbacks.getEnemyCount === "function") {
    return callbacks.getEnemyCount();
  }
  var count = 0;
  var i, o;
  if (state && state.enemies && state.enemies.length) {
    for (i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i] && state.enemies[i].alive) count++;
    }
  }
  if (state && state.objects && state.objects.length) {
    for (i = 0; i < state.objects.length; i++) {
      o = state.objects[i];
      if (!o || !o.alive) continue;
      if (o.isEnemy || o.kind === "drone" || o.kind === "scout" || o.kind === "clock" ||
          o.kind === "interceptor" || o.kind === "turret" || o.kind === "bomber") {
        count++;
      }
    }
  }
  return count;
}

function _nextDetRand(state, salt) {
  if (state && state.rng && typeof state.rng.next === "function") {
    return state.rng.next();
  }
  var t = (state && state.time ? state.time : 0) + (salt || 0) * 1.37;
  var v = Math.sin(t * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function _aimVelocity(srcX, srcY, srcZ, dstX, dstY, vz) {
  var distZ = Math.max(1.2, srcZ - Mechanics.JET_Z);
  var flightT = distZ / Math.max(2.5, vz);
  return {
    vx: Mechanics.clamp((dstX - srcX) / flightT, -0.82, 0.82),
    vy: Mechanics.clamp((dstY - srcY) / flightT, -0.60, 0.60)
  };
}

function _shotSpeedFor(state, mult) {
  var sec = ((state.sectorIdx || 0) % 4 + 4) % 4;
  var loop = Math.max(0, state.loopCount || 0);
  var base = Mechanics.BALANCE.enemyShotSpeed[sec] + Math.min(1.6, loop * 0.6);
  return base * (mult || 1.0);
}

function spawnBoss(state, sectorIdx) {
  if (!state) return null;
  var rawIdx = (sectorIdx !== undefined && sectorIdx !== null) ? sectorIdx : (state.sectorIdx || 0);
  var idx = ((rawIdx % BOSS_SPECS.length) + BOSS_SPECS.length) % BOSS_SPECS.length;
  var spec = BOSS_SPECS[idx];
  var loop = Math.max(0, state.loopCount || 0);

  var hpScale = 1.0 + loop * 0.35;
  var subScale = 1.0 + loop * 0.30;
  var speedScale = 1.0 + Math.min(0.60, loop * 0.18);

  var maxHp = Math.round(Mechanics.BALANCE.bossHp[idx] * hpScale);
  var subHp = Math.round(Mechanics.BALANCE.bossSubHp[idx] * subScale);

  var parts = [];
  for (var i = 0; i < spec.parts.length; i++) {
    var ps = spec.parts[i];
    parts.push({
      id: ps.id,
      label: ps.label,
      dx: ps.dx,
      dy: ps.dy,
      baseDx: ps.dx,
      baseDy: ps.dy,
      rx: ps.rx,
      ry: ps.ry,
      hp: subHp,
      maxHp: subHp,
      alive: true,
      hurtTimer: 0
    });
  }

  var boss = {
    sectorIdx: idx,
    kind: spec.kind,
    name: spec.name,
    subtitle: spec.subtitle,
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    glowColor: spec.glowColor,
    x: 0,
    y: -0.14,
    z: 11.8,
    targetZ: spec.targetZ,
    coreRx: spec.coreRx,
    coreRy: spec.coreRy,
    hp: maxHp,
    maxHp: maxHp,
    phase: 1,
    entering: true,
    age: 0,
    patrolTime: 0,
    aegisMoveT: 0,
    speedScale: speedScale,
    hurtTimer: 0,
    phaseFlashTimer: 0,
    chargeTimer: 0,
    chargeMax: 0.55,
    pendingAttack: null,
    attackTimer: 0.95,
    attackStep: 0,
    beamCount: 0,
    orbitAngle: 0,
    spinAngle: 0,
    armorActive: spec.kind === "carrier",
    parts: parts,
    beams: [],
    _callbacks: null
  };

  state.boss = boss;
  if (state.telemetry) {
    state.telemetry.bossStartTime = state.time || 0;
  }

  Mechanics.spawnPopup(state, 0, -48, "WARNING: " + spec.name, spec.primaryColor);
  Mechanics.triggerFlash(state, spec.primaryColor, 0.05);
  Mechanics.emitSfx(state, "clock");
  return boss;
}

function _spawnBeam(boss, bx, by, radius, warnSec, fireSec, originDx, originDy) {
  boss.beamCount = (boss.beamCount || 0) + 1;
  boss.beams.push({
    id: "beam_" + boss.beamCount,
    x: bx,
    y: by,
    r: radius,
    originDx: originDx || 0,
    originDy: originDy || 0,
    state: "warn",
    timer: warnSec,
    maxTimer: warnSec,
    fireDuration: fireSec,
    grazed: false
  });
}

function _executeBossAttack(state, b, attackName, callbacks) {
  var jet = state.jet || { x: 0, y: 0.08 };
  var p2 = b.phase === 2;
  var vz = _shotSpeedFor(state, p2 ? 1.05 : 0.96);
  var i, p, ang, aim, sx, sy;

  if (attackName === "cruiser_fan3") {
    // Aimed horizontal fan from wing nacelles + core (tighter & faster in P2)
    aim = _aimVelocity(b.x, b.y + 0.04, b.z - 0.2, jet.x, jet.y, vz);
    var fanOffsets = [-0.30, 0, 0.30];
    var fanVx = [aim.vx - 0.28, aim.vx, aim.vx + 0.28];
    for (i = 0; i < 3; i++) {
      var ox = fanOffsets[i];
      if (i === 0 && b.parts[0] && b.parts[0].alive) ox = b.parts[0].dx;
      if (i === 2 && b.parts[1] && b.parts[1].alive) ox = b.parts[1].dx;
      Mechanics.fireEnemyShot(state, b.x + ox, b.y + 0.04, b.z - 0.25, fanVx[i], aim.vy, {
        fromBoss: true,
        vz: vz,
        r: 0.13,
        color: i === 1 ? "brightMagenta" : "brightYellow"
      });
    }
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "cruiser_aimed_salvo") {
    // Focused 3-orb hunter salvo tracking the player jet cleanly
    aim = _aimVelocity(b.x, b.y + 0.04, b.z - 0.25, jet.x, jet.y, vz * 1.08);
    var offsets = [
      { ox: 0, oy: 0, dvx: 0, dvy: 0 },
      { ox: -0.22, oy: -0.05, dvx: -0.18, dvy: -0.06 },
      { ox:  0.22, oy:  0.05, dvx:  0.18, dvy:  0.06 }
    ];
    for (i = 0; i < offsets.length; i++) {
      Mechanics.fireEnemyShot(state, b.x + offsets[i].ox, b.y + offsets[i].oy, b.z - 0.25,
        aim.vx + offsets[i].dvx, aim.vy + offsets[i].dvy, {
          fromBoss: true, vz: vz * 1.06, r: 0.125, color: "brightRed"
        });
    }
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "cruiser_diamond_center_gap") {
    // 4-orb diamond split leaving a generous center dodge corridor
    var cy = Mechanics.clamp(jet.y, -0.24, 0.24);
    var vyBase = _aimVelocity(b.x, b.y, b.z - 0.25, 0, cy, vz).vy;
    var cSlots = [
      { ox: -0.32, oy: -0.10, vx: -0.14, vy: vyBase - 0.12 },
      { ox: -0.32, oy:  0.10, vx: -0.14, vy: vyBase + 0.12 },
      { ox:  0.32, oy: -0.10, vx:  0.14, vy: vyBase - 0.12 },
      { ox:  0.32, oy:  0.10, vx:  0.14, vy: vyBase + 0.12 }
    ];
    for (i = 0; i < cSlots.length; i++) {
      Mechanics.fireEnemyShot(state, b.x + cSlots[i].ox, b.y + cSlots[i].oy, b.z - 0.25,
        cSlots[i].vx, cSlots[i].vy, {
          fromBoss: true, vz: vz, r: 0.12, color: "brightYellow"
        });
    }
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "cruiser_diamond_side_gap") {
    // 4-orb compact center diamond leaving wide left & right dodge corridors
    aim = _aimVelocity(b.x, b.y, b.z - 0.25, Mechanics.clamp(jet.x * 0.45, -0.25, 0.25), jet.y, vz);
    var sSlots = [
      { ox:  0.00, oy: -0.16, vx: aim.vx,        vy: aim.vy - 0.14 },
      { ox: -0.16, oy:  0.00, vx: aim.vx - 0.14, vy: aim.vy },
      { ox:  0.16, oy:  0.00, vx: aim.vx + 0.14, vy: aim.vy },
      { ox:  0.00, oy:  0.16, vx: aim.vx,        vy: aim.vy + 0.14 }
    ];
    for (i = 0; i < sSlots.length; i++) {
      Mechanics.fireEnemyShot(state, b.x + sSlots[i].ox, b.y + sSlots[i].oy, b.z - 0.25,
        sSlots[i].vx, sSlots[i].vy, {
          fromBoss: true, vz: vz, r: 0.12, color: "brightMagenta"
        });
    }
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "carrier_escorts") {
    var aliveEnemies = _countAliveEnemies(state, callbacks);
    var maxCanSpawn = Math.max(0, 4 - aliveEnemies);
    var spawnCount = Math.min(2, maxCanSpawn);
    if (spawnCount > 0 && callbacks && typeof callbacks.onSpawnEscorts === "function") {
      callbacks.onSpawnEscorts(b.x, b.y + 0.06, b.z - 0.35, spawnCount);
      // Covering plasma suppression volley while bays launch escorts
      aim = _aimVelocity(b.x, b.y + 0.04, b.z - 0.25, jet.x, jet.y, vz);
      Mechanics.fireEnemyShot(state, b.x - 0.26, b.y + 0.04, b.z - 0.25, aim.vx - 0.16, aim.vy, {
        fromBoss: true, vz: vz, r: 0.125, color: "orange"
      });
      Mechanics.fireEnemyShot(state, b.x + 0.26, b.y + 0.04, b.z - 0.25, aim.vx + 0.16, aim.vy, {
        fromBoss: true, vz: vz, r: 0.125, color: "orange"
      });
      var bpos = Mechanics.worldToEffectOffset(b.x, b.y, b.z, jet);
      Mechanics.spawnBurst(state, bpos.ex, bpos.ey + 6, "orange", 10);
      Mechanics.spawnPopup(state, bpos.ex, bpos.ey - 12, "LAUNCHING ESCORTS!", "orange");
      Mechanics.emitSfx(state, "spring");
    } else {
      _executeBossAttack(state, b, "carrier_curtain", callbacks);
    }
  } else if (attackName === "carrier_curtain") {
    // Sweeping horizontal plasma curtain with one guaranteed wide safe gap + aimed disruptor
    var lanes = [-0.74, -0.44, -0.15, 0.15, 0.44, 0.74];
    var gapMode = (Math.floor(b.attackStep / 2)) % 3;
    var skipA = gapMode === 0 ? 2 : (gapMode === 1 ? 0 : 4);
    var skipB = skipA + 1;
    var sweepDir = (b.attackStep % 4 < 2) ? 0.12 : -0.12;
    var targetY = Mechanics.clamp(jet.y, -0.26, 0.26);
    var vyC = _aimVelocity(b.x, b.y + 0.04, b.z - 0.25, 0, targetY, vz).vy;
    for (i = 0; i < lanes.length; i++) {
      if (i === skipA || i === skipB) continue;
      Mechanics.fireEnemyShot(state, lanes[i], b.y + 0.04, b.z - 0.25, sweepDir, vyC, {
        fromBoss: true,
        vz: vz * 0.96,
        r: 0.13,
        color: p2 ? "brightRed" : "orange"
      });
    }
    aim = _aimVelocity(b.x, b.y, b.z - 0.25, jet.x, jet.y, vz * 1.04);
    Mechanics.fireEnemyShot(state, b.x, b.y, b.z - 0.25, aim.vx, aim.vy, {
      fromBoss: true, vz: vz * 1.04, r: 0.125, color: "brightYellow"
    });
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "aegis_flank") {
    // Orbiting node flank shots (clean 2-3 orb spread with readable dodge lanes)
    var aVz = vz * (p2 ? 1.04 : 0.98);
    var fired = 0;
    for (i = 0; i < b.parts.length; i++) {
      p = b.parts[i];
      if (!p.alive) continue;
      sx = b.x + p.dx;
      sy = b.y + p.dy;
      aim = _aimVelocity(sx, sy, b.z - 0.22, jet.x, jet.y, aVz);
      Mechanics.fireEnemyShot(state, sx, sy, b.z - 0.22, aim.vx, aim.vy, {
        fromBoss: true, vz: aVz, r: 0.125, color: "brightCyan"
      });
      if (p2) {
        var offsetVx = (i === 0 ? -0.26 : 0.26);
        Mechanics.fireEnemyShot(state, sx, sy, b.z - 0.22, aim.vx + offsetVx, aim.vy * 0.85, {
          fromBoss: true, vz: aVz * 0.94, r: 0.12, color: "brightYellow"
        });
      }
      fired++;
    }
    if (fired === 0) {
      aim = _aimVelocity(b.x, b.y, b.z - 0.22, jet.x, jet.y, aVz);
      Mechanics.fireEnemyShot(state, b.x, b.y, b.z - 0.22, aim.vx, aim.vy, {
        fromBoss: true, vz: aVz * 1.02, r: 0.125, color: "brightYellow"
      });
      Mechanics.fireEnemyShot(state, b.x - 0.22, b.y, b.z - 0.22, aim.vx - 0.28, aim.vy, {
        fromBoss: true, vz: aVz * 0.96, r: 0.12, color: "brightCyan"
      });
      Mechanics.fireEnemyShot(state, b.x + 0.22, b.y, b.z - 0.22, aim.vx + 0.28, aim.vy, {
        fromBoss: true, vz: aVz * 0.96, r: 0.12, color: "brightCyan"
      });
    }
    Mechanics.emitSfx(state, "drop");
  } else if (attackName === "singularity_spiral") {
    // Expanding 5-orb spiral petal spread (~210 deg) leaving a generous ~150 deg safe gap + aimed core pulse
    var baseAng = b.spinAngle + b.attackStep * 0.72;
    var stepAng = (Math.PI * 2) / 8.5;
    var spreadVz = _shotSpeedFor(state, p2 ? 0.96 : 0.90);
    for (i = 0; i < 5; i++) {
      ang = baseAng + i * stepAng;
      sx = b.x + Math.cos(ang) * 0.28;
      sy = b.y + Math.sin(ang) * 0.16;
      Mechanics.fireEnemyShot(state, sx, sy, b.z - 0.25,
        Math.cos(ang) * 0.58, Math.sin(ang) * 0.34, {
          fromBoss: true,
          vz: spreadVz,
          r: 0.125,
          color: (i % 2 === 0) ? "brightGreen" : "brightMagenta"
        });
    }
    aim = _aimVelocity(b.x, b.y, b.z - 0.25, jet.x, jet.y, spreadVz * 1.0);
    Mechanics.fireEnemyShot(state, b.x, b.y, b.z - 0.25, aim.vx, aim.vy, {
      fromBoss: true, vz: spreadVz * 1.0, r: 0.125, color: "brightYellow"
    });
    Mechanics.emitSfx(state, "drop");
  }
}

function updateBoss(state, dt, callbacks) {
  if (!state || !state.boss || state.boss.hp <= 0) return;
  var b = state.boss;
  callbacks = callbacks || {};
  b._callbacks = callbacks;
  state._bossCallbacks = callbacks;

  b.age += dt;
  if (b.hurtTimer > 0) b.hurtTimer = Math.max(0, b.hurtTimer - dt);
  if (b.phaseFlashTimer > 0) b.phaseFlashTimer = Math.max(0, b.phaseFlashTimer - dt);

  var i, p;
  for (i = 0; i < b.parts.length; i++) {
    p = b.parts[i];
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  }

  b.armorActive = (b.kind === "carrier" && _alivePartCount(b) === 2);

  // Subsystem motion (orbiting shield nodes / levitating plasma pylons)
  if (b.kind === "aegis") {
    b.orbitAngle += dt * (b.phase === 2 ? 1.85 : 1.22) * b.speedScale;
    if (b.parts[0]) {
      b.parts[0].dx = Math.cos(b.orbitAngle) * 0.40;
      b.parts[0].dy = Math.sin(b.orbitAngle) * 0.22;
    }
    if (b.parts[1]) {
      b.parts[1].dx = Math.cos(b.orbitAngle + Math.PI) * 0.40;
      b.parts[1].dy = Math.sin(b.orbitAngle + Math.PI) * 0.22;
    }
  } else if (b.kind === "singularity") {
    b.spinAngle += dt * (b.phase === 2 ? 1.90 : 1.05) * b.speedScale;
    for (i = 0; i < b.parts.length; i++) {
      b.parts[i].dy = b.parts[i].baseDy + Math.sin(b.age * 2.4 + i * Math.PI) * 0.055;
    }
  }

  // Smooth fly-in from z = 11.8 -> targetZ
  if (b.entering) {
    var dz = b.targetZ - b.z;
    b.z += dz * Math.min(1, dt * 3.0) - dt * 1.65;
    b.y += (-0.07 - b.y) * Math.min(1, dt * 3.5);
    if (b.z <= b.targetZ + 0.04) {
      b.z = b.targetZ;
      b.entering = false;
      b.attackTimer = 0.72;
    }
    return;
  }

  // Phase 2 transition at <= 50% HP
  if (b.phase < 2 && b.hp <= b.maxHp * 0.5) {
    b.phase = 2;
    b.phaseFlashTimer = 0.90;
    b.attackTimer = Math.min(b.attackTimer, 0.55);
    var p2Pos = Mechanics.worldToEffectOffset(b.x, b.y, b.z, state.jet);
    Mechanics.spawnPopup(state, 0, -44, "PHASE 2: OVERDRIVE!", "brightYellow");
    Mechanics.spawnShockwave(state, p2Pos.ex, p2Pos.ey, 68, b.accentColor);
    Mechanics.triggerFlash(state, b.accentColor, 0.08);
    Mechanics.triggerShake(state, 4.2, 0.28);
    Mechanics.emitSfx(state, "levelup");
  }

  // Patrol trajectories (smoothly damped so Phase 2 shift never teleports)
  b.patrolTime += dt * b.speedScale;
  var t = b.patrolTime;
  var wantX = 0;
  var wantY = -0.06;

  if (b.kind === "cruiser") {
    if (b.phase === 1) {
      wantX = Math.sin(t * 0.95) * 0.52;
      wantY = -0.07 + Math.sin(t * 1.45) * 0.10;
    } else {
      // Figure-8 overdrive weave
      wantX = Math.sin(t * 1.18) * 0.52;
      wantY = -0.05 + Math.sin(t * 2.36) * 0.17;
    }
  } else if (b.kind === "carrier") {
    wantX = Math.sin(t * (b.phase === 2 ? 0.88 : 0.65)) * 0.46;
    wantY = -0.06 + Math.cos(t * 0.95) * 0.09;
  } else if (b.kind === "aegis") {
    var beamSlow = b.beams.length > 0 ? 0.32 : 1.0;
    b.aegisMoveT += dt * b.speedScale * beamSlow;
    wantX = Math.sin(b.aegisMoveT * 0.78) * 0.42;
    wantY = -0.07 + Math.sin(b.aegisMoveT * 1.15) * 0.11;
  } else {
    wantX = Math.sin(t * (b.phase === 2 ? 1.05 : 0.78)) * 0.44;
    wantY = -0.06 + Math.cos(t * (b.phase === 2 ? 1.55 : 1.10)) * 0.12;
  }

  var smooth = Math.min(1, dt * 4.8);
  b.x += (wantX - b.x) * smooth;
  b.y += (wantY - b.y) * smooth;

  // Update active & warning boss beams + jet damage / barrel-roll graze
  var jet = state.jet;
  for (i = b.beams.length - 1; i >= 0; i--) {
    var bm = b.beams[i];
    bm.timer -= dt;
    if (bm.state === "warn") {
      if (bm.timer <= 0) {
        bm.state = "fire";
        bm.timer = bm.fireDuration || 0.85;
        bm.maxTimer = bm.timer;
        bm.grazed = false;
        Mechanics.triggerShake(state, 3.0, 0.22);
        Mechanics.emitSfx(state, "dash");
      }
    } else if (bm.state === "fire") {
      if (jet && state.phase !== "gameover") {
        var bdx = jet.x - bm.x;
        var bdy = jet.y - bm.y;
        var dist = Math.sqrt(bdx * bdx + bdy * bdy);
        var isBarrel = (jet.barrelTimer || 0) > 0;
        var isInvuln = (jet.invuln || 0) > 0;
        if (dist < bm.r + 0.06) {
          if (isBarrel) {
            if (!bm.grazed) {
              bm.grazed = true;
              Mechanics.registerGraze(state, bm.x, bm.y, Mechanics.JET_Z + 0.35, false);
            }
          } else if (!isInvuln) {
            Mechanics.applyJetDamage(state, Mechanics.BALANCE.beamDamage, "boss_beam");
          }
        } else if (isBarrel && dist < bm.r + 0.26 && !bm.grazed) {
          bm.grazed = true;
          Mechanics.registerGraze(state, bm.x, bm.y, Mechanics.JET_Z + 0.35, false);
        }
      }
      if (bm.timer <= 0) {
        b.beams.splice(i, 1);
      }
    }
  }

  // Telegraphed attack cadence
  if (b.chargeTimer > 0) {
    b.chargeTimer -= dt;
    if (b.chargeTimer <= 0) {
      b.chargeTimer = 0;
      if (b.pendingAttack) {
        _executeBossAttack(state, b, b.pendingAttack, callbacks);
        b.pendingAttack = null;
      }
    }
    return;
  }

  b.attackTimer -= dt;
  if (b.attackTimer > 0) return;

  b.attackStep++;
  var jx = jet ? jet.x : 0;
  var jy = jet ? jet.y : 0.08;

  if (b.kind === "cruiser") {
    b.chargeMax = 0.48;
    b.chargeTimer = 0.48;
    if (b.phase === 1) {
      b.pendingAttack = (b.attackStep % 3 === 0) ? "cruiser_aimed_salvo" : "cruiser_fan3";
      b.attackTimer = 1.15 / b.speedScale;
    } else {
      var cStep = b.attackStep % 3;
      b.pendingAttack = cStep === 0 ? "cruiser_aimed_salvo" : (cStep === 1 ? "cruiser_diamond_center_gap" : "cruiser_diamond_side_gap");
      b.attackTimer = 0.92 / b.speedScale;
    }
  } else if (b.kind === "carrier") {
    var aliveEnemies = _countAliveEnemies(state, callbacks);
    var wantEscorts = (b.attackStep % 2 === 1) && aliveEnemies < 4 &&
      (typeof callbacks.onSpawnEscorts === "function") &&
      (_alivePartCount(b) > 0 || b.phase === 2);
    if (wantEscorts) {
      b.pendingAttack = "carrier_escorts";
      b.chargeMax = 0.46;
      b.chargeTimer = 0.46;
      b.attackTimer = 1.30 / b.speedScale;
    } else {
      b.pendingAttack = "carrier_curtain";
      b.chargeMax = 0.52;
      b.chargeTimer = 0.52;
      b.attackTimer = (b.phase === 2 ? 0.95 : 1.18) / b.speedScale;
    }
  } else if (b.kind === "aegis") {
    if (b.attackStep % 2 === 1) {
      // Lock onto a dodgeable 2.5D corridor and fire Vector Core Beam (0.66s warn -> 0.85s fire)
      var lockX = Mechanics.clamp(jx, -0.54, 0.54);
      var lockY = Mechanics.clamp(jy, -0.26, 0.24);
      _spawnBeam(b, lockX, lockY, 0.25, 0.66, 0.85, 0, 0);
      // Pair with 2 clean wide outer flank shots so player weaves out of beam corridor cleanly
      var bVz = _shotSpeedFor(state, 0.95);
      var bAim = _aimVelocity(b.x, b.y, b.z - 0.22, jx, jy, bVz);
      Mechanics.fireEnemyShot(state, b.x - 0.34, b.y, b.z - 0.22, bAim.vx - 0.26, bAim.vy, {
        fromBoss: true, vz: bVz, r: 0.12, color: "brightCyan"
      });
      Mechanics.fireEnemyShot(state, b.x + 0.34, b.y, b.z - 0.22, bAim.vx + 0.26, bAim.vy, {
        fromBoss: true, vz: bVz, r: 0.12, color: "brightCyan"
      });
      var ap = Mechanics.worldToEffectOffset(b.x, b.y, b.z, jet);
      Mechanics.spawnPopup(state, ap.ex, ap.ey - 16, "VECTOR BEAM LOCK!", "brightCyan");
      Mechanics.emitSfx(state, "clock");
      b.attackTimer = (b.phase === 2 ? 1.25 : 1.48) / b.speedScale;
    } else {
      b.pendingAttack = "aegis_flank";
      b.chargeMax = 0.46;
      b.chargeTimer = 0.46;
      b.attackTimer = (b.phase === 2 ? 0.88 : 1.05) / b.speedScale;
    }
  } else {
    // Singularity O-Core: alternating 5-orb spiral petals & telegraphed lance beams
    if (b.attackStep % 2 === 1) {
      b.pendingAttack = "singularity_spiral";
      b.chargeMax = 0.52;
      b.chargeTimer = 0.52;
      b.attackTimer = (b.phase === 2 ? 1.02 : 1.18) / b.speedScale;
    } else {
      var sp = Mechanics.worldToEffectOffset(b.x, b.y, b.z, jet);
      if (b.phase === 2) {
        // Dual telegraphed lance beams (0.66s warn -> 0.84s fire) with generous safe center or outer lane
        var safeCenter = (Math.floor(b.attackStep / 2) % 2 === 0);
        var ly = Mechanics.clamp(jy * 0.6, -0.18, 0.18);
        if (safeCenter) {
          _spawnBeam(b, -0.56, ly, 0.22, 0.66, 0.84, -0.40, 0);
          _spawnBeam(b,  0.56, ly, 0.22, 0.66, 0.84,  0.40, 0);
        } else {
          _spawnBeam(b, -0.22, ly - 0.08, 0.22, 0.66, 0.84, -0.24, 0);
          _spawnBeam(b,  0.22, ly + 0.08, 0.22, 0.66, 0.84,  0.24, 0);
        }
        Mechanics.spawnPopup(state, sp.ex, sp.ey - 16, "DUAL LANCE LOCK!", "brightMagenta");
      } else {
        var lx = Mechanics.clamp(jx, -0.52, 0.52);
        var ly1 = Mechanics.clamp(jy, -0.24, 0.22);
        _spawnBeam(b, lx, ly1, 0.24, 0.66, 0.84, 0, 0);
        Mechanics.spawnPopup(state, sp.ex, sp.ey - 16, "O-CORE LANCE!", "brightGreen");
      }
      // Accompany lance warning with aimed pressure pair
      var lVz = _shotSpeedFor(state, 1.0);
      var lAim = _aimVelocity(b.x, b.y, b.z - 0.25, jx, jy, lVz);
      Mechanics.fireEnemyShot(state, b.x - 0.28, b.y, b.z - 0.25, lAim.vx - 0.22, lAim.vy, {
        fromBoss: true, vz: lVz, r: 0.125, color: "brightGreen"
      });
      Mechanics.fireEnemyShot(state, b.x + 0.28, b.y, b.z - 0.25, lAim.vx + 0.22, lAim.vy, {
        fromBoss: true, vz: lVz, r: 0.125, color: "brightMagenta"
      });
      Mechanics.emitSfx(state, "clock");
      b.attackTimer = (b.phase === 2 ? 1.25 : 1.48) / b.speedScale;
    }
  }
}

function checkBossProjectileHit(state, proj, callbacks) {
  if (!state || !state.boss || !proj || state.boss.hp <= 0) {
    return { hit: false, killed: false };
  }
  var b = state.boss;
  if (b.entering && b.z > b.targetZ + 0.9) {
    return { hit: false, killed: false };
  }
  if (Math.abs(proj.z - b.z) >= 0.95) {
    return { hit: false, killed: false };
  }

  var cb = callbacks || b._callbacks || state._bossCallbacks || null;
  var pad = proj.r || 0.07;
  var dmg = proj.dmg || 1;
  var i, p, px, py, pos;

  // 1. Check destructible subsystems first
  for (i = 0; i < b.parts.length; i++) {
    p = b.parts[i];
    if (!p.alive) continue;
    px = b.x + p.dx;
    py = b.y + p.dy;
    if (Math.abs(proj.x - px) < (p.rx + pad) && Math.abs(proj.y - py) < (p.ry + pad)) {
      p.hp -= dmg;
      p.hurtTimer = 0.14;
      b.hurtTimer = Math.max(b.hurtTimer, 0.05);
      state.score = (state.score || 0) + 40;
      pos = Mechanics.worldToEffectOffset(px, py, b.z, state.jet);
      Mechanics.spawnBurst(state, pos.ex, pos.ey, b.accentColor, 10);

      if (p.hp <= 0.001) {
        p.hp = 0;
        p.alive = false;
        state.score += 450;
        Mechanics.bumpStreak(state, 2);
        b.armorActive = (b.kind === "carrier" && _alivePartCount(b) === 2);

        Mechanics.spawnBurst(state, pos.ex, pos.ey, "brightYellow", 22);
        Mechanics.spawnShockwave(state, pos.ex, pos.ey, 52, "brightYellow");
        Mechanics.triggerHitstop(state, 0.045);
        Mechanics.triggerShake(state, 3.8, 0.24);
        Mechanics.triggerFlash(state, "brightYellow", 0.05);
        Mechanics.emitSfx(state, "stomp", 4);

        var msg = (b.kind === "carrier")
          ? "BAY BREACHED! +450"
          : (p.label + " DOWN +450");
        Mechanics.spawnPopup(state, pos.ex, pos.ey - 10, msg, "brightYellow");

        if (cb && typeof cb.onDropPickup === "function") {
          var dropKind = (i === 0)
            ? "missile"
            : ((state.shield || 0) < 55 ? "shield" : ((state.jet && state.jet.weaponLv < Mechanics.MAX_WEAPON_LV) ? "upgrade" : "missile"));
          cb.onDropPickup(px, py, b.z, dropKind);
        }
        return { hit: true, killed: false, partDestroyed: true, partId: p.id };
      }

      Mechanics.emitSfx(state, "bosshit");
      return { hit: true, killed: false, partDestroyed: false, partId: p.id };
    }
  }

  // 2. Check central core hitbox
  if (Math.abs(proj.x - b.x) < (b.coreRx + pad) && Math.abs(proj.y - b.y) < (b.coreRy + pad)) {
    var armored = (b.kind === "carrier" && _alivePartCount(b) === 2);
    var effDmg = armored ? (dmg * 0.65) : dmg;
    b.hp -= effDmg;
    b.hurtTimer = 0.12;
    state.score = (state.score || 0) + 40;
    pos = Mechanics.worldToEffectOffset(b.x, b.y, b.z, state.jet);
    Mechanics.spawnBurst(state, pos.ex, pos.ey, armored ? "brightCyan" : b.primaryColor, armored ? 7 : 11);

    if (b.hp <= 0.001) {
      b.hp = 0;
      var koPts = 1500 + (b.sectorIdx || 0) * 500;
      state.score += koPts;
      state.shield = Math.min(Mechanics.MAX_SHIELD, (state.shield || 0) + Mechanics.BALANCE.bossShieldHeal);
      Mechanics.bumpStreak(state, 3);

      // Clear boss shots (and close threats) for clean celebratory victory
      if (state.enemyShots && state.enemyShots.length) {
        for (i = state.enemyShots.length - 1; i >= 0; i--) {
          if (state.enemyShots[i].fromBoss || state.enemyShots[i].z < 4.5) {
            state.enemyShots.splice(i, 1);
          }
        }
      }

      if (state.telemetry) {
        if (!state.telemetry.bossClearTimes) state.telemetry.bossClearTimes = [];
        var clearSec = Math.max(0, (state.time || 0) - (state.telemetry.bossStartTime || 0));
        state.telemetry.bossClearTimes.push(Math.round(clearSec * 100) / 100);
      }

      Mechanics.spawnBurst(state, pos.ex, pos.ey, b.primaryColor, 26);
      Mechanics.spawnBurst(state, pos.ex - 16, pos.ey + 6, "brightYellow", 16);
      Mechanics.spawnBurst(state, pos.ex + 16, pos.ey - 6, "brightCyan", 16);
      Mechanics.spawnShockwave(state, pos.ex, pos.ey, 80, "brightYellow");
      Mechanics.spawnShockwave(state, pos.ex, pos.ey, 50, "brightCyan");
      Mechanics.spawnPopup(state, pos.ex, pos.ey - 16, b.name + " KO! +" + koPts, "brightYellow");
      Mechanics.triggerHitstop(state, 0.085);
      Mechanics.triggerShake(state, 6.2, 0.42);
      Mechanics.triggerFlash(state, "brightYellow", 0.11);
      Mechanics.emitSfx(state, "bossko");

      state.boss = null;
      return { hit: true, killed: true };
    }

    Mechanics.emitSfx(state, "bosshit");
    return { hit: true, killed: false };
  }

  return { hit: false, killed: false };
}

function getBossTargets(state) {
  if (!state || !state.boss || state.boss.hp <= 0) return [];
  var b = state.boss;
  var out = [];
  for (var i = 0; i < b.parts.length; i++) {
    var p = b.parts[i];
    if (!p.alive) continue;
    out.push({
      id: "boss_" + p.id,
      x: b.x + p.dx,
      y: b.y + p.dy,
      z: b.z,
      hp: p.hp,
      isBoss: true,
      isPart: true
    });
  }
  out.push({
    id: "boss_core",
    x: b.x,
    y: b.y,
    z: b.z,
    hp: b.hp,
    isBoss: true,
    isPart: false
  });
  return out;
}

function getBossDangerZones(state) {
  if (!state || !state.boss || !state.boss.beams || !state.boss.beams.length) return [];
  var b = state.boss;
  var zones = [];
  for (var i = 0; i < b.beams.length; i++) {
    var bm = b.beams[i];
    zones.push({
      x: bm.x,
      y: bm.y,
      r: bm.r + 0.06,
      urgent: (bm.state === "fire") || (bm.timer < 0.36)
    });
  }
  return zones;
}

// =============================================================================
// 2.5D VECTOR-PIXEL BOSS RENDERING (Dark & Light Theme Adaptive)
// =============================================================================

function _drawCrackLines(ctx, x, y, r, col, phase) {
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.35);
  ctx.lineTo(x - r * 0.10, y + r * 0.05);
  ctx.lineTo(x + r * 0.45, y - r * 0.25);
  ctx.moveTo(x - r * 0.10, y + r * 0.05);
  ctx.lineTo(x + r * 0.20, y + r * 0.50);
  ctx.stroke();
  if (Math.floor(phase * 14) % 2 === 0) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2, 2);
  }
}

function _drawPoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function _drawHex(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (var i = 0; i < 6; i++) {
    var a = rot + (i * Math.PI) / 3;
    var px = cx + Math.cos(a) * r;
    var py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function _drawRotatedRect(ctx, cx, cy, halfW, halfH, ang) {
  var c = Math.cos(ang);
  var s = Math.sin(ang);
  var corners = [
    [-halfW, -halfH],
    [ halfW, -halfH],
    [ halfW,  halfH],
    [-halfW,  halfH]
  ];
  ctx.beginPath();
  for (var i = 0; i < 4; i++) {
    var rx = cx + corners[i][0] * c - corners[i][1] * s;
    var ry = cy + corners[i][0] * s + corners[i][1] * c;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
}

function _renderChargeAura(ctx, sx, sy, radius, chargeFrac, colA, colB) {
  ctx.save();
  ctx.strokeStyle = colA;
  ctx.globalAlpha = 0.35 + chargeFrac * 0.55;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(sx, sy, radius * (1.55 - chargeFrac * 0.85), 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = colB;
  ctx.globalAlpha = 0.45 + chargeFrac * 0.50;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(2, radius * (0.25 + chargeFrac * 0.45)), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _renderBossBeams(ctx, cx, horizonY, shakeX, state, b, pal) {
  if (!b.beams || !b.beams.length) return;
  var accentCol = Mechanics.palColor(pal, b.accentColor);
  var glowCol = Mechanics.palColor(pal, b.glowColor);
  var warnCol = pal.brightYellow;
  var fireOuterCol = b.kind === "singularity" ? pal.brightMagenta : pal.brightCyan;

  for (var i = 0; i < b.beams.length; i++) {
    var bm = b.beams[i];
    var pSrc = Mechanics.project3D(b.x + (bm.originDx || 0), b.y + (bm.originDy || 0), b.z - 0.15, cx, horizonY, state.jet, shakeX);
    var pDst = Mechanics.project3D(bm.x, bm.y, 1.15, cx, horizonY, state.jet, shakeX);
    var pEdge = Mechanics.project3D(bm.x + bm.r, bm.y, 1.15, cx, horizonY, state.jet, shakeX);
    var dstR = Math.max(12, Math.abs(pEdge.sx - pDst.sx));
    var srcR = Math.max(3, 7 * pSrc.sc);

    var dx = pDst.sx - pSrc.sx;
    var dy = pDst.sy - pSrc.sy;
    var len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    var nx = -dy / len;
    var ny = dx / len;

    if (bm.state === "warn") {
      var prog = 1 - Mechanics.clamp(bm.timer / Math.max(0.05, bm.maxTimer), 0, 1);
      var blink = (Math.floor((state.time || 0) * 20) % 2 === 0);

      // Translucent perspective warning cone
      ctx.globalAlpha = (pal.isLight ? 0.18 : 0.12) + prog * 0.18;
      ctx.fillStyle = blink ? warnCol : pal.brightRed;
      _drawPoly(ctx, [
        [pSrc.sx + nx * srcR * 0.5, pSrc.sy + ny * srcR * 0.5],
        [pDst.sx + nx * dstR,       pDst.sy + ny * dstR],
        [pDst.sx - nx * dstR,       pDst.sy - ny * dstR],
        [pSrc.sx - nx * srcR * 0.5, pSrc.sy - ny * srcR * 0.5]
      ]);
      ctx.fill();

      // Center sightline vector
      ctx.globalAlpha = 0.55 + prog * 0.40;
      ctx.strokeStyle = blink ? pal.brightRed : warnCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pSrc.sx, pSrc.sy);
      ctx.lineTo(pDst.sx, pDst.sy);
      ctx.stroke();

      // Danger ring at jet plane + contracting lock ring
      ctx.strokeStyle = pal.brightRed;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pDst.sx, pDst.sy, dstR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = warnCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pDst.sx, pDst.sy, Math.max(4, dstR * (1 - prog * 0.72)), 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair ticks
      ctx.beginPath();
      ctx.moveTo(pDst.sx - dstR - 4, pDst.sy); ctx.lineTo(pDst.sx - dstR + 4, pDst.sy);
      ctx.moveTo(pDst.sx + dstR - 4, pDst.sy); ctx.lineTo(pDst.sx + dstR + 4, pDst.sy);
      ctx.moveTo(pDst.sx, pDst.sy - dstR - 4); ctx.lineTo(pDst.sx, pDst.sy - dstR + 4);
      ctx.moveTo(pDst.sx, pDst.sy + dstR - 4); ctx.lineTo(pDst.sx, pDst.sy + dstR + 4);
      ctx.stroke();
    } else {
      // Active firing laser beam!
      var pulse = 0.88 + 0.16 * Math.sin((state.time || 0) * 52 + i);
      var fadeOut = Math.min(1, bm.timer / 0.14);
      var rOut = dstR * pulse;
      var rMid = dstR * 0.62 * pulse;
      var rCore = dstR * 0.28 * pulse;

      // Outer plasma sheath
      ctx.globalAlpha = (pal.isLight ? 0.52 : 0.42) * fadeOut;
      ctx.fillStyle = fireOuterCol;
      _drawPoly(ctx, [
        [pSrc.sx + nx * srcR * 1.4, pSrc.sy + ny * srcR * 1.4],
        [pDst.sx + nx * rOut,       pDst.sy + ny * rOut],
        [pDst.sx - nx * rOut,       pDst.sy - ny * rOut],
        [pSrc.sx - nx * srcR * 1.4, pSrc.sy - ny * srcR * 1.4]
      ]);
      ctx.fill();

      // Mid intense beam
      ctx.globalAlpha = 0.78 * fadeOut;
      ctx.fillStyle = accentCol;
      _drawPoly(ctx, [
        [pSrc.sx + nx * srcR * 0.8, pSrc.sy + ny * srcR * 0.8],
        [pDst.sx + nx * rMid,       pDst.sy + ny * rMid],
        [pDst.sx - nx * rMid,       pDst.sy - ny * rMid],
        [pSrc.sx - nx * srcR * 0.8, pSrc.sy - ny * srcR * 0.8]
      ]);
      ctx.fill();

      // White-hot inner vector core
      ctx.globalAlpha = 0.94 * fadeOut;
      ctx.fillStyle = pal.isLight ? glowCol : pal.brightFg;
      _drawPoly(ctx, [
        [pSrc.sx + nx * srcR * 0.35, pSrc.sy + ny * srcR * 0.35],
        [pDst.sx + nx * rCore,       pDst.sy + ny * rCore],
        [pDst.sx - nx * rCore,       pDst.sy - ny * rCore],
        [pSrc.sx - nx * srcR * 0.35, pSrc.sy - ny * srcR * 0.35]
      ]);
      ctx.fill();

      // Muzzle & near-plane energy rings
      ctx.globalAlpha = 0.85 * fadeOut;
      ctx.strokeStyle = pal.brightFg;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(pDst.sx, pDst.sy, rOut * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = pal.brightFg;
      ctx.beginPath();
      ctx.arc(pSrc.sx, pSrc.sy, srcR * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function renderBoss(ctx, cx, horizonY, shakeX, state, pal) {
  if (!state || !state.boss || state.boss.hp <= 0 || !pal) return;
  var b = state.boss;
  var bp = Mechanics.project3D(b.x, b.y, b.z, cx, horizonY, state.jet, shakeX);
  var s = Math.max(12, 34 * bp.sc);

  var primCol = Mechanics.palColor(pal, b.primaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var glowCol = Mechanics.palColor(pal, b.glowColor);
  var rimCol = pal.isLight ? pal.brightFg : accCol;
  var hullDark = pal.isLight ? pal.darkBg : pal.darkerBg;
  var hitFlash = b.hurtTimer > 0;
  var p2 = b.phase === 2;
  var t = state.time || 0;
  var chargeFrac = b.chargeTimer > 0
    ? (1 - Mechanics.clamp(b.chargeTimer / Math.max(0.05, b.chargeMax), 0, 1))
    : 0;

  ctx.save();

  // Phase 2 overdrive halo behind boss
  if (p2) {
    ctx.globalAlpha = 0.22 + 0.14 * Math.sin(t * 10);
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, s * (1.35 + 0.08 * Math.sin(t * 7)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  var i, p, pp, ps;

  if (b.kind === "cruiser") {
    // -----------------------------------------------------------------------
    // SECTOR 0: SYNTHWAVE CRUISER (Wide Sleek Delta Dreadnought)
    // -----------------------------------------------------------------------
    // Swept delta wings
    ctx.fillStyle = hitFlash ? pal.brightFg : hullDark;
    _drawPoly(ctx, [
      [bp.sx,            bp.sy - s * 0.62],
      [bp.sx + s * 1.55, bp.sy + s * 0.08],
      [bp.sx + s * 1.15, bp.sy + s * 0.42],
      [bp.sx + s * 0.45, bp.sy + s * 0.30],
      [bp.sx,            bp.sy + s * 0.50],
      [bp.sx - s * 0.45, bp.sy + s * 0.30],
      [bp.sx - s * 1.15, bp.sy + s * 0.42],
      [bp.sx - s * 1.55, bp.sy + s * 0.08]
    ]);
    ctx.fill();
    ctx.strokeStyle = hitFlash ? pal.brightFg : primCol;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Inner armored crimson dorsal chevron
    ctx.fillStyle = hitFlash ? pal.brightFg : primCol;
    _drawPoly(ctx, [
      [bp.sx,            bp.sy - s * 0.48],
      [bp.sx + s * 0.92, bp.sy + s * 0.14],
      [bp.sx + s * 0.38, bp.sy + s * 0.22],
      [bp.sx,            bp.sy + s * 0.04],
      [bp.sx - s * 0.38, bp.sy + s * 0.22],
      [bp.sx - s * 0.92, bp.sy + s * 0.14]
    ]);
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Central bridge visor / Phase 2 exposed reactor core
    if (p2) {
      var corePulse = 0.85 + 0.22 * Math.sin(t * 16);
      ctx.fillStyle = hullDark;
      ctx.fillRect(bp.sx - s * 0.28, bp.sy - s * 0.18, s * 0.56, s * 0.38);
      ctx.fillStyle = glowCol;
      ctx.beginPath();
      ctx.arc(bp.sx, bp.sy + s * 0.02, s * 0.20 * corePulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bp.sx, bp.sy + s * 0.02, s * 0.27, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = hullDark;
      ctx.fillRect(bp.sx - s * 0.30, bp.sy - s * 0.10, s * 0.60, s * 0.18);
      ctx.fillStyle = accCol;
      ctx.fillRect(bp.sx - s * 0.22, bp.sy - s * 0.05, s * 0.44, s * 0.08);
    }

    // Destructible Wing Nacelles
    for (i = 0; i < b.parts.length; i++) {
      p = b.parts[i];
      pp = Mechanics.project3D(b.x + p.dx, b.y + p.dy, b.z, cx, horizonY, state.jet, shakeX);
      ps = Math.max(7, 14 * pp.sc);
      if (p.alive) {
        ctx.fillStyle = p.hurtTimer > 0 ? pal.brightFg : hullDark;
        _drawPoly(ctx, [
          [pp.sx,            pp.sy - ps * 0.85],
          [pp.sx + ps * 0.75, pp.sy],
          [pp.sx + ps * 0.45, pp.sy + ps * 0.85],
          [pp.sx - ps * 0.45, pp.sy + ps * 0.85],
          [pp.sx - ps * 0.75, pp.sy]
        ]);
        ctx.fill();
        ctx.strokeStyle = p.hurtTimer > 0 ? pal.brightFg : accCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Glowing emitter tip
        ctx.fillStyle = chargeFrac > 0 ? pal.brightYellow : glowCol;
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy + ps * 0.15, ps * (0.28 + chargeFrac * 0.24), 0, Math.PI * 2);
        ctx.fill();
        if (chargeFrac > 0) _renderChargeAura(ctx, pp.sx, pp.sy + ps * 0.15, ps * 0.8, chargeFrac, accCol, glowCol);
        if (p.hp < p.maxHp * 0.55) _drawCrackLines(ctx, pp.sx, pp.sy, ps * 0.75, pal.brightYellow, t);
      } else {
        // Scorched pylon stub
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(pp.sx - ps * 0.28, pp.sy - ps * 0.22, ps * 0.56, ps * 0.44);
      }
    }
    if (chargeFrac > 0) _renderChargeAura(ctx, bp.sx, bp.sy + s * 0.05, s * 0.45, chargeFrac, accCol, glowCol);

  } else if (b.kind === "carrier") {
    // -----------------------------------------------------------------------
    // SECTOR 1: CANYON CARRIER (Armored Twin-Hull Flying Fortress)
    // -----------------------------------------------------------------------
    // Heavy twin-hull girder deck
    ctx.fillStyle = hitFlash ? pal.brightFg : hullDark;
    ctx.fillRect(bp.sx - s * 1.48, bp.sy - s * 0.24, s * 2.96, s * 0.58);
    ctx.strokeStyle = hitFlash ? pal.brightFg : primCol;
    ctx.lineWidth = 2.0;
    ctx.strokeRect(bp.sx - s * 1.48, bp.sy - s * 0.24, s * 2.96, s * 0.58);

    // Armored central command citadel
    ctx.fillStyle = hitFlash ? pal.brightFg : primCol;
    _drawPoly(ctx, [
      [bp.sx - s * 0.52, bp.sy - s * 0.56],
      [bp.sx + s * 0.52, bp.sy - s * 0.56],
      [bp.sx + s * 0.68, bp.sy + s * 0.38],
      [bp.sx - s * 0.68, bp.sy + s * 0.38]
    ]);
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Command bridge slit & reactor vents
    ctx.fillStyle = hullDark;
    ctx.fillRect(bp.sx - s * 0.42, bp.sy - s * 0.36, s * 0.84, s * 0.20);
    ctx.fillStyle = p2 ? pal.brightRed : accCol;
    ctx.fillRect(bp.sx - s * 0.34, bp.sy - s * 0.30, s * 0.68, s * 0.08);
    // Vent strips
    ctx.fillStyle = glowCol;
    ctx.fillRect(bp.sx - s * 0.26, bp.sy + s * 0.04, s * 0.16, s * 0.18);
    ctx.fillRect(bp.sx + s * 0.10, bp.sy + s * 0.04, s * 0.16, s * 0.18);

    // Armored shield outline around core while both bays are alive (0.65x dmg)
    if (b.armorActive) {
      ctx.save();
      ctx.strokeStyle = pal.brightCyan;
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 9);
      ctx.lineWidth = 1.8;
      _drawHex(ctx, bp.sx, bp.sy - s * 0.06, s * 0.78, Math.PI / 6);
      ctx.stroke();
      ctx.restore();
    }

    // Destructible Drone Launch Bays
    for (i = 0; i < b.parts.length; i++) {
      p = b.parts[i];
      pp = Mechanics.project3D(b.x + p.dx, b.y + p.dy, b.z, cx, horizonY, state.jet, shakeX);
      ps = Math.max(8, 16 * pp.sc);
      if (p.alive) {
        ctx.fillStyle = p.hurtTimer > 0 ? pal.brightFg : hullDark;
        ctx.fillRect(pp.sx - ps * 0.85, pp.sy - ps * 0.65, ps * 1.70, ps * 1.30);
        ctx.strokeStyle = p.hurtTimer > 0 ? pal.brightFg : accCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(pp.sx - ps * 0.85, pp.sy - ps * 0.65, ps * 1.70, ps * 1.30);

        // Recessed launch hangar + glowing launch rails
        ctx.fillStyle = pal.darkerBg;
        ctx.fillRect(pp.sx - ps * 0.55, pp.sy - ps * 0.35, ps * 1.10, ps * 0.72);
        ctx.fillStyle = (Math.floor(t * 8 + i) % 2 === 0) ? glowCol : accCol;
        ctx.fillRect(pp.sx - ps * 0.45, pp.sy + ps * 0.12, ps * 0.90, Math.max(1.5, ps * 0.16));
        if (p.hp < p.maxHp * 0.55) _drawCrackLines(ctx, pp.sx, pp.sy, ps * 0.8, pal.brightYellow, t);
      } else {
        // Breached smoking bay frame
        ctx.strokeStyle = pal.brightRed;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(pp.sx - ps * 0.65, pp.sy - ps * 0.45, ps * 1.30, ps * 0.90);
        ctx.beginPath();
        ctx.moveTo(pp.sx - ps * 0.55, pp.sy - ps * 0.35);
        ctx.lineTo(pp.sx + ps * 0.55, pp.sy + ps * 0.35);
        ctx.moveTo(pp.sx + ps * 0.55, pp.sy - ps * 0.35);
        ctx.lineTo(pp.sx - ps * 0.55, pp.sy + ps * 0.35);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    if (chargeFrac > 0) _renderChargeAura(ctx, bp.sx, bp.sy + s * 0.14, s * 0.55, chargeFrac, accCol, glowCol);

  } else if (b.kind === "aegis") {
    // -----------------------------------------------------------------------
    // SECTOR 2: ORBITAL AEGIS (Hexagonal Orbital Battle Station + Orbiting Nodes)
    // -----------------------------------------------------------------------
    var hexRot = t * (p2 ? 0.9 : 0.42);
    // Outer rotating geometric hexagon frame
    ctx.fillStyle = hitFlash ? pal.brightFg : hullDark;
    _drawHex(ctx, bp.sx, bp.sy, s * 0.96, hexRot);
    ctx.fill();
    ctx.strokeStyle = hitFlash ? pal.brightFg : accCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner counter-rotating armored hexagon
    ctx.fillStyle = hitFlash ? pal.brightFg : primCol;
    _drawHex(ctx, bp.sx, bp.sy, s * 0.62, -hexRot * 1.2 + Math.PI / 6);
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Central Vector Core Aperture Eye
    var beamHot = b.beams.length > 0;
    ctx.fillStyle = hullDark;
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = beamHot ? pal.brightYellow : (p2 ? pal.brightRed : pal.brightCyan);
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, s * (beamHot ? 0.24 : 0.18), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.brightFg;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, s * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting Shield Nodes + Energy Tethers
    for (i = 0; i < b.parts.length; i++) {
      p = b.parts[i];
      if (!p.alive) continue;
      pp = Mechanics.project3D(b.x + p.dx, b.y + p.dy, b.z, cx, horizonY, state.jet, shakeX);
      ps = Math.max(7, 13 * pp.sc);

      // Tether line to station core
      ctx.strokeStyle = accCol;
      ctx.globalAlpha = 0.40;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bp.sx, bp.sy);
      ctx.lineTo(pp.sx, pp.sy);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Diamond shield satellite
      ctx.fillStyle = p.hurtTimer > 0 ? pal.brightFg : hullDark;
      _drawPoly(ctx, [
        [pp.sx,      pp.sy - ps],
        [pp.sx + ps, pp.sy],
        [pp.sx,      pp.sy + ps],
        [pp.sx - ps, pp.sy]
      ]);
      ctx.fill();
      ctx.strokeStyle = p.hurtTimer > 0 ? pal.brightFg : glowCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = accCol;
      ctx.beginPath();
      ctx.arc(pp.sx, pp.sy, ps * 0.34, 0, Math.PI * 2);
      ctx.fill();
      if (chargeFrac > 0) _renderChargeAura(ctx, pp.sx, pp.sy, ps * 0.9, chargeFrac, accCol, glowCol);
      if (p.hp < p.maxHp * 0.55) _drawCrackLines(ctx, pp.sx, pp.sy, ps * 0.75, pal.brightYellow, t);
    }

  } else {
    // -----------------------------------------------------------------------
    // SECTOR 3: SINGULARITY O-CORE (Rotating Omarchy O-Maze Leviathan)
    // -----------------------------------------------------------------------
    var spin = b.spinAngle;

    // Outer rotating O-Maze Square Frame
    ctx.fillStyle = hitFlash ? pal.brightFg : hullDark;
    _drawRotatedRect(ctx, bp.sx, bp.sy, s * 0.92, s * 0.92, spin);
    ctx.fill();
    ctx.strokeStyle = hitFlash ? pal.brightFg : primCol;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Middle counter-rotating O-Maze Labyrinth Ring
    ctx.strokeStyle = p2 ? accCol : glowCol;
    ctx.lineWidth = 2.0;
    _drawRotatedRect(ctx, bp.sx, bp.sy, s * 0.66, s * 0.66, -spin * 0.85);
    ctx.stroke();

    // Inner O-Maze Wall Ring
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.6;
    _drawRotatedRect(ctx, bp.sx, bp.sy, s * 0.42, s * 0.42, spin * 1.4);
    ctx.stroke();

    // O-Maze channel spokes (signature labyrinth geometry)
    ctx.strokeStyle = primCol;
    ctx.lineWidth = 1.6;
    for (var spk = 0; spk < 4; spk++) {
      var sa = spin + spk * (Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(bp.sx + Math.cos(sa) * s * 0.42, bp.sy + Math.sin(sa) * s * 0.42);
      ctx.lineTo(bp.sx + Math.cos(sa) * s * 0.92, bp.sy + Math.sin(sa) * s * 0.92);
      ctx.stroke();
    }

    // Singularity Eye Heart
    var eyeR = s * (0.22 + 0.04 * Math.sin(t * 14));
    ctx.fillStyle = p2 ? accCol : glowCol;
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.isLight ? pal.darkerBg : pal.brightFg;
    ctx.beginPath();
    ctx.arc(bp.sx, bp.sy, eyeR * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Flanking Plasma Pylons
    for (i = 0; i < b.parts.length; i++) {
      p = b.parts[i];
      pp = Mechanics.project3D(b.x + p.dx, b.y + p.dy, b.z, cx, horizonY, state.jet, shakeX);
      ps = Math.max(7, 15 * pp.sc);
      if (p.alive) {
        // Plasma conduit arc to O-Core
        ctx.strokeStyle = p2 ? accCol : primCol;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(bp.sx, bp.sy);
        ctx.lineTo(pp.sx, pp.sy);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Vertical Plasma Pylon Spire
        ctx.fillStyle = p.hurtTimer > 0 ? pal.brightFg : hullDark;
        _drawPoly(ctx, [
          [pp.sx,             pp.sy - ps * 1.25],
          [pp.sx + ps * 0.52, pp.sy - ps * 0.35],
          [pp.sx + ps * 0.42, pp.sy + ps * 0.95],
          [pp.sx,             pp.sy + ps * 1.25],
          [pp.sx - ps * 0.42, pp.sy + ps * 0.95],
          [pp.sx - ps * 0.52, pp.sy - ps * 0.35]
        ]);
        ctx.fill();
        ctx.strokeStyle = p.hurtTimer > 0 ? pal.brightFg : accCol;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Segmented glowing pylon ribs
        ctx.fillStyle = glowCol;
        ctx.fillRect(pp.sx - ps * 0.22, pp.sy - ps * 0.50, ps * 0.44, Math.max(2, ps * 0.22));
        ctx.fillRect(pp.sx - ps * 0.22, pp.sy - ps * 0.06, ps * 0.44, Math.max(2, ps * 0.22));
        ctx.fillRect(pp.sx - ps * 0.22, pp.sy + ps * 0.38, ps * 0.44, Math.max(2, ps * 0.22));

        if (p.hp < p.maxHp * 0.55) _drawCrackLines(ctx, pp.sx, pp.sy, ps * 0.8, pal.brightYellow, t);
      } else {
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(pp.sx - ps * 0.25, pp.sy - ps * 0.40, ps * 0.50, ps * 0.80);
      }
    }
    if (chargeFrac > 0) _renderChargeAura(ctx, bp.sx, bp.sy, s * 0.72, chargeFrac, primCol, accCol);
  }

  ctx.restore();

  // Render dramatic perspective warning/firing beams on top of boss hull
  _renderBossBeams(ctx, cx, horizonY, shakeX, state, b, pal);
}

// =============================================================================
// TOP-CENTER BOSS HUD (Segmented HP Bar + 50% Phase 2 Tick + Subsystem Pips)
// =============================================================================

function renderBossHud(ctx, viewW, state, pal) {
  if (!state || !state.boss || state.boss.hp <= 0 || !pal) return;
  var b = state.boss;
  var bw = Math.min(232, Math.max(156, Math.round(viewW * 0.48)));
  var bh = 25;
  var bx = Math.round((viewW - bw) * 0.5);
  var by = Mechanics.TOP_BAR_H + 4;

  var primCol = Mechanics.palColor(pal, b.primaryColor);
  var accCol = Mechanics.palColor(pal, b.accentColor);
  var borderCol = b.phase === 2 ? pal.brightYellow : (pal.isLight ? pal.brightFg : primCol);

  ctx.save();

  // Plate backdrop
  ctx.globalAlpha = pal.isLight ? 0.92 : 0.84;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

  // Boss title & phase / armor badge
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "left";
  ctx.fillStyle = b.hurtTimer > 0 ? pal.brightFg : (pal.isLight ? pal.brightFg : accCol);
  var tag = b.phase === 2 ? " [P2]" : (b.armorActive ? " [ARMOR]" : "");
  ctx.fillText(b.name + tag, bx + 7, by + 9.5);

  // Subsystem pips on top-right of HUD plate
  var pipSize = 5;
  var pipGap = 4;
  var totalPips = b.parts ? b.parts.length : 0;
  for (var i = 0; i < totalPips; i++) {
    var part = b.parts[i];
    var px = bx + bw - 7 - (totalPips - i) * (pipSize + pipGap) + pipGap;
    var py = by + 4.5;
    if (part.alive) {
      ctx.fillStyle = part.hurtTimer > 0 ? pal.brightFg : pal.brightCyan;
      ctx.fillRect(px, py, pipSize, pipSize);
      ctx.strokeStyle = pal.isLight ? pal.brightFg : pal.brightYellow;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(px, py, pipSize, pipSize);
    } else {
      ctx.strokeStyle = pal.muted;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(px, py, pipSize, pipSize);
      ctx.strokeStyle = pal.brightRed;
      ctx.beginPath();
      ctx.moveTo(px + 1, py + 1); ctx.lineTo(px + pipSize - 1, py + pipSize - 1);
      ctx.moveTo(px + pipSize - 1, py + 1); ctx.lineTo(px + 1, py + pipSize - 1);
      ctx.stroke();
    }
  }

  // Segmented HP Bar
  var barX = bx + 7;
  var barY = by + 13.5;
  var barW = bw - 14;
  var barH = 7;
  var hpRatio = Mechanics.clamp(b.hp / Math.max(1, b.maxHp), 0, 1);

  // Trough
  ctx.fillStyle = pal.isLight ? pal.lightBg : pal.darkBg;
  ctx.fillRect(barX, barY, barW, barH);

  // Fill
  var lowHpBlink = hpRatio < 0.25 && (Math.floor((state.time || 0) * 14) % 2 === 0);
  ctx.fillStyle = b.hurtTimer > 0
    ? pal.brightFg
    : (lowHpBlink ? pal.brightYellow : (b.phase === 2 ? pal.brightRed : primCol));
  var fillW = Math.round(barW * hpRatio);
  if (fillW > 0) {
    ctx.fillRect(barX, barY, fillW, barH);
  }

  // Segment ticks (10 segments)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.65;
  for (var seg = 1; seg < 10; seg++) {
    var sx = Math.round(barX + (barW * seg) / 10);
    ctx.fillRect(sx, barY, 1, barH);
  }
  ctx.globalAlpha = 1;

  // Bar border
  ctx.strokeStyle = pal.isLight ? pal.brightFg : pal.muted;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(barX, barY, barW, barH);

  // 50% Phase 2 marker tick (prominent center divider)
  var midX = Math.round(barX + barW * 0.5);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(midX - 0.5, barY - 2, 1.5, barH + 4);

  ctx.restore();
}
