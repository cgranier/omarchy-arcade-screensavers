.pragma library

.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND DRIFT 2.0 — 4 Multi-Part Zero-G Vector Bosses
// Pure theme-adaptive Canvas2D (palette-only colors, primitive path ops,
// deterministic RNG via state.rng).
// =============================================================================

var BOSS_SPECS = [
  {
    sectorIdx: 0,
    waveNum: 3,
    kind: "monolith",
    name: "X11 MONOLITH",
    subtitle: "HEX-VERTEX SENTINEL",
    r: 26,
    colorKey: "brightRed",
    accentKey: "brightYellow",
    parts: [
      { id: "part0", label: "VERTEX-A", baseAngle: 0, orbitR: 27, r: 8.5 },
      { id: "part1", label: "VERTEX-B", baseAngle: (Math.PI * 2) / 3, orbitR: 27, r: 8.5 },
      { id: "part2", label: "VERTEX-C", baseAngle: (Math.PI * 4) / 3, orbitR: 27, r: 8.5 }
    ]
  },
  {
    sectorIdx: 1,
    waveNum: 6,
    kind: "clockwork",
    name: "CRON SINGULARITY",
    subtitle: "CLOCKWORK DREADNOUGHT",
    r: 28,
    colorKey: "brightCyan",
    accentKey: "brightYellow",
    parts: [
      { id: "hourNode", label: "HOUR BEZEL", baseAngle: 0, orbitR: 28, r: 9.0 },
      { id: "minuteNode", label: "MINUTE BEZEL", baseAngle: Math.PI, orbitR: 28, r: 9.0 }
    ]
  },
  {
    sectorIdx: 2,
    waveNum: 9,
    kind: "carrier",
    name: "SWARM CARRIER",
    subtitle: "DIAMOND HANGAR FORTRESS",
    r: 28,
    colorKey: "brightMagenta",
    accentKey: "brightCyan",
    parts: [
      { id: "leftPod", label: "PORT HANGAR", localOx: -28, localOy: 3, r: 9.5 },
      { id: "rightPod", label: "STBD HANGAR", localOx: 28, localOy: 3, r: 9.5 }
    ]
  },
  {
    sectorIdx: 3,
    waveNum: 12,
    kind: "nexus",
    name: "OMARCHY CORE NEXUS",
    subtitle: "O-MAZE VECTOR SOVEREIGN",
    r: 30,
    colorKey: "accent",
    accentKey: "brightCyan",
    parts: [
      { id: "node0", label: "SHIELD-N", baseAngle: 0, orbitR: 35, r: 8.0 },
      { id: "node1", label: "SHIELD-E", baseAngle: Math.PI * 0.5, orbitR: 35, r: 8.0 },
      { id: "node2", label: "SHIELD-S", baseAngle: Math.PI, orbitR: 35, r: 8.0 },
      { id: "node3", label: "SHIELD-W", baseAngle: Math.PI * 1.5, orbitR: 35, r: 8.0 }
    ]
  }
];

function _clamp(v, lo, hi) {
  return Mechanics.clamp ? Mechanics.clamp(v, lo, hi) : (v < lo ? lo : (v > hi ? hi : v));
}

function _detRand(state, b) {
  if (state && state.rng && typeof state.rng.next === "function") {
    return state.rng.next();
  }
  var step = (b ? (b._detStep = (b._detStep || 0) + 1) : 1);
  var v = Math.sin(step * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function _alivePartCount(b) {
  var n = 0;
  for (var i = 0; i < b.parts.length; i++) {
    if (b.parts[i].hp > 0 && !b.parts[i].destroyed) n++;
  }
  return n;
}

function _syncParts(b, dt) {
  var safeDt = dt > 0.0001 ? dt : 0.016;
  for (var i = 0; i < b.parts.length; i++) {
    var pt = b.parts[i];
    var prevX = pt.x;
    var prevY = pt.y;
    var nx = b.x;
    var ny = b.y;

    if (b.kind === "carrier") {
      var ca = Math.cos(b.angle);
      var sa = Math.sin(b.angle);
      nx = b.x + pt.localOx * ca - pt.localOy * sa;
      ny = b.y + pt.localOx * sa + pt.localOy * ca;
    } else if (b.kind === "nexus") {
      var nang = b.nodeOrbitAngle + pt.baseAngle;
      nx = b.x + Math.cos(nang) * pt.orbitR;
      ny = b.y + Math.sin(nang) * pt.orbitR;
    } else {
      var ang = b.angle + pt.baseAngle;
      nx = b.x + Math.cos(ang) * pt.orbitR;
      ny = b.y + Math.sin(ang) * pt.orbitR;
    }

    pt.x = nx;
    pt.y = ny;
    if (prevX !== undefined && prevY !== undefined && dt > 0) {
      pt.vx = (nx - prevX) / safeDt;
      pt.vy = (ny - prevY) / safeDt;
    } else {
      pt.vx = 0;
      pt.vy = 0;
    }
  }
}

function _pointToSegDist(px, py, x1, y1, x2, y2) {
  var vx = x2 - x1;
  var vy = y2 - y1;
  var lenSq = vx * vx + vy * vy;
  if (lenSq < 0.0001) {
    var dx0 = px - x1;
    var dy0 = py - y1;
    return Math.sqrt(dx0 * dx0 + dy0 * dy0);
  }
  var t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  var cx = x1 + t * vx;
  var cy = y1 + t * vy;
  var dx = px - cx;
  var dy = py - cy;
  return Math.sqrt(dx * dx + dy * dy);
}

function _angleToShip(state, x, y) {
  if (!state || !state.ship) return Math.PI * 0.5;
  var dx = Mechanics.wrapDelta(x, state.ship.x, Mechanics.ARENA_W);
  var dy = Mechanics.wrapDelta(y, state.ship.y, Mechanics.ARENA_H);
  return Math.atan2(dy, dx);
}

function _pickSafeSpawn(state, spec) {
  var W = Mechanics.ARENA_W;
  var H = Mechanics.ARENA_H;
  var safeR = (Mechanics.BALANCE ? Mechanics.BALANCE.safeSpawnRadius : 108) + 10;
  var sh = state && state.ship ? state.ship : null;

  var cx = W * 0.5;
  var cy = 62;
  if (!sh || Mechanics.wrapDist(cx, cy, sh.x, sh.y) >= safeR) {
    return { x: cx, y: cy };
  }

  // Opposite quadrant safely inside arena bounds
  var qx = sh.x < W * 0.5 ? W * 0.78 : W * 0.22;
  var qy = sh.y < H * 0.5 ? H - 62 : 62;
  if (Mechanics.wrapDist(qx, qy, sh.x, sh.y) >= safeR) {
    return { x: qx, y: qy };
  }

  // Guaranteed antipodal X with safe vertical margin
  var fx = Mechanics.wrapX(sh.x + W * 0.5);
  fx = _clamp(fx, spec.r + 30, W - spec.r - 30);
  var fy = sh.y < H * 0.5 ? H - 60 : 62;
  return { x: fx, y: fy };
}

function _triggerPhase2(state, b) {
  if (!b || b.phase2Triggered) return;
  b.phase2Triggered = true;
  b.phase = 2;
  b.chargeGlow = 0.7;
  Mechanics.spawnPopup(state, b.x, b.y - b.r - 10, "PHASE 2: OVERDRIVE!", "brightYellow");
  Mechanics.spawnShockwave(state, b.x, b.y, 76, "brightYellow");
  Mechanics.spawnBurst(state, b.x, b.y, "brightYellow", 18);
  Mechanics.triggerShake(state, 4.2, 0.26);
  Mechanics.triggerFlash(state, "brightYellow", 0.05);
  Mechanics.emitSfx(state, "levelup");

  // Cue Phase 2 signature attacks promptly without aborting an active beam
  if (b.attackState === "idle" && b.attackTimer > 0.45) {
    b.attackTimer = 0.45;
  }
  if (b.kind === "nexus" && b.beams.length === 0) {
    b.attackStep = 1; // Next step triggers Cross-Beams
  }
}

function _hasHit(bl, targetId) {
  if (!bl || !bl.hitIds) return false;
  if (Array.isArray(bl.hitIds)) {
    return bl.hitIds.indexOf(targetId) !== -1;
  }
  return !!bl.hitIds[targetId];
}

function _markHit(bl, targetId) {
  if (!bl) return;
  if (!bl.hitIds) {
    if (bl.pierce) bl.hitIds = {};
    else return;
  }
  if (Array.isArray(bl.hitIds)) {
    if (bl.hitIds.indexOf(targetId) === -1) bl.hitIds.push(targetId);
  } else {
    bl.hitIds[targetId] = true;
  }
}

function _fireBossBolt(state, x, y, ang, spd, colorKey, r, life) {
  return Mechanics.fireEnemyBullet(
    state,
    x,
    y,
    Math.cos(ang) * spd,
    Math.sin(ang) * spd,
    {
      fromBoss: true,
      color: colorKey || "brightYellow",
      r: r || 2.8,
      life: life || 2.6
    }
  );
}

function spawnBoss(state, waveNum) {
  if (!state) return null;
  var w = Math.max(1, waveNum || state.wave || 3);
  var sec = Mechanics.getSectorIdx(w);
  var loop = Mechanics.getLoopCount(w);
  var spec = BOSS_SPECS[sec] || BOSS_SPECS[0];
  var bal = Mechanics.BALANCE;

  var loopHpMul = 1 + loop * 0.25;
  var baseCoreHp = (bal && bal.bossHp && bal.bossHp[sec]) ? bal.bossHp[sec] : (36 + sec * 16);
  var baseSubHp = (bal && bal.bossSubHp && bal.bossSubHp[sec]) ? bal.bossSubHp[sec] : (10 + sec * 4);
  var maxHp = Math.round(baseCoreHp * loopHpMul);
  var subMaxHp = Math.round(baseSubHp * loopHpMul);

  var pos = _pickSafeSpawn(state, spec);
  var parts = [];
  for (var i = 0; i < spec.parts.length; i++) {
    var sp = spec.parts[i];
    parts.push({
      id: sp.id,
      uid: "boss_" + sec + "_" + w + "_" + sp.id,
      label: sp.label,
      hp: subMaxHp,
      maxHp: subMaxHp,
      r: sp.r,
      baseAngle: sp.baseAngle || 0,
      orbitR: sp.orbitR || 0,
      localOx: sp.localOx || 0,
      localOy: sp.localOy || 0,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      hitFlash: 0,
      chargeTimer: 0,
      chargeMax: 0.5,
      destroyed: false
    });
  }

  var boss = {
    id: "boss_" + sec + "_" + w,
    sectorIdx: sec,
    loop: loop,
    waveNum: w,
    kind: spec.kind,
    name: spec.name,
    subtitle: spec.subtitle,
    colorKey: spec.colorKey,
    accentKey: spec.accentKey,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    r: spec.r,
    hp: maxHp,
    maxHp: maxHp,
    phase: 1,
    phase2Triggered: false,
    angle: 0,
    innerAngle: 0,
    nodeOrbitAngle: 0,
    orbitTime: 0,
    entryTimer: 0.9,
    entryMax: 0.9,
    hitFlash: 0,
    chargeGlow: 0,
    shieldActive: spec.kind === "carrier",
    attackState: "idle",
    attackTimer: 0.85,
    attackStep: 0,
    subTimer: 0,
    burstLeft: 0,
    spiralAngle: 0,
    spiralDir: 1,
    summonsUsed: 0,
    _detStep: 0,
    parts: parts,
    beams: []
  };

  _syncParts(boss, 0);
  state.boss = boss;

  if (state.telemetry) {
    state.telemetry.bossStartTime = state.time || 0;
  }

  Mechanics.spawnShockwave(state, boss.x, boss.y, 66, spec.colorKey);
  Mechanics.spawnTelegraph(state, "ring", boss.x, boss.y, boss.x, boss.y, 0.85, spec.accentKey, spec.r + 14);
  Mechanics.spawnPopup(state, boss.x, Math.max(24, boss.y - spec.r - 10), spec.name, spec.colorKey);
  Mechanics.emitSfx(state, "levelup");

  return boss;
}

function _updateBeams(state, b, dt) {
  var sh = state.ship;
  for (var i = b.beams.length - 1; i >= 0; i--) {
    var bm = b.beams[i];
    bm.x1 = b.x;
    bm.y1 = b.y;
    bm.timer -= dt;

    if (bm.state === "warn") {
      bm.x2 = bm.x1 + Math.cos(bm.angle) * bm.len;
      bm.y2 = bm.y1 + Math.sin(bm.angle) * bm.len;
      if (bm.timer <= 0) {
        bm.state = "active";
        bm.timer = bm.activeDur;
        bm.maxTimer = bm.activeDur;
        bm.grazed = false;
        Mechanics.triggerShake(state, 2.0, 0.14);
        Mechanics.emitSfx(state, "dash");
      }
      continue;
    }

    // Active sweeping beam
    bm.angle += bm.sweepRate * dt;
    bm.x2 = bm.x1 + Math.cos(bm.angle) * bm.len;
    bm.y2 = bm.y1 + Math.sin(bm.angle) * bm.len;

    if (bm.timer <= 0) {
      b.beams.splice(i, 1);
      continue;
    }

    if (sh && state.phase !== "gameover") {
      var dist = _pointToSegDist(sh.x, sh.y, bm.x1, bm.y1, bm.x2, bm.y2);
      var hitDist = bm.halfW + Mechanics.SHIP_HIT_R * 0.78;
      var grazeDist = bm.halfW + Mechanics.GRAZE_R;
      if (sh.invuln > 0) {
        if (dist < grazeDist) {
          Mechanics.registerGraze(state, sh.x, sh.y);
        }
      } else if (dist < hitDist) {
        Mechanics.applyShipDamage(state, "boss_beam");
      } else if (dist < grazeDist) {
        Mechanics.registerGraze(state, sh.x, sh.y);
      }
    }
  }
}

function _updateMonolithAttacks(state, b, dt, callbacks) {
  var loopSpd = Math.min(20, b.loop * 8);
  var spd = (b.phase === 2 ? 94 : 82) + loopSpd;

  if (b.attackState === "idle") {
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      var step = b.attackStep++;
      if (b.phase === 2 && (step % 3 === 2) && b.summonsUsed < 2) {
        b.attackState = "debris_charge";
        b.attackTimer = 0.52;
        b.chargeGlow = 0.52;
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.52, "brightRed", 22);
      } else if (b.phase === 2 && (step % 3 === 1)) {
        b.attackState = "pulse_ring";
        b.attackTimer = 0.46;
        b.burstLeft = 2;
        b.chargeGlow = 0.46;
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.46, "brightYellow", 20);
      } else if (step % 2 === 0 && _alivePartCount(b) > 0) {
        b.attackState = "turret_charge";
        b.attackTimer = 0.55;
        for (var i = 0; i < b.parts.length; i++) {
          var pt = b.parts[i];
          if (pt.hp > 0 && !pt.destroyed) {
            pt.chargeTimer = 0.55;
            pt.chargeMax = 0.55;
            Mechanics.spawnTelegraph(state, "ring", pt.x, pt.y, pt.x, pt.y, 0.55, "brightYellow", 15);
          }
        }
        Mechanics.emitSfx(state, "clock");
      } else {
        b.attackState = "core_fan";
        b.attackTimer = 0.45;
        b.chargeGlow = 0.45;
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.45, "brightRed", 18);
      }
    }
    return;
  }

  b.attackTimer -= dt;
  if (b.attackTimer > 0) return;

  if (b.attackState === "turret_charge") {
    var firedAny = false;
    var aimedCount = 0;
    for (var j = 0; j < b.parts.length; j++) {
      var tp = b.parts[j];
      if (tp.hp > 0 && !tp.destroyed) {
        var outAng = b.angle + tp.baseAngle;
        _fireBossBolt(state, tp.x, tp.y, outAng, spd, "brightYellow", 2.8, 2.4);
        if (b.phase === 2 || aimedCount === 0) {
          var aimAng = _angleToShip(state, tp.x, tp.y);
          _fireBossBolt(state, tp.x, tp.y, aimAng, spd * 0.94, "brightRed", 2.6, 2.4);
          aimedCount++;
        }
        Mechanics.spawnBurst(state, tp.x, tp.y, "brightYellow", 4);
        firedAny = true;
      }
    }
    if (!firedAny) {
      var fAim = _angleToShip(state, b.x, b.y);
      for (var k = -1; k <= 1; k++) {
        _fireBossBolt(state, b.x, b.y, fAim + k * 0.28, spd, "brightRed", 2.8, 2.4);
      }
    }
    Mechanics.emitSfx(state, "dash");
    b.attackState = "idle";
    b.attackTimer = b.phase === 2 ? 1.15 : 1.55;
  } else if (b.attackState === "core_fan") {
    var baseAim = _angleToShip(state, b.x, b.y);
    var fanSpreads = [-0.28, 0, 0.28];
    for (var f = 0; f < fanSpreads.length; f++) {
      _fireBossBolt(state, b.x, b.y, baseAim + fanSpreads[f], spd, "brightRed", 2.9, 2.5);
    }
    Mechanics.emitSfx(state, "dash");
    b.attackState = "idle";
    b.attackTimer = b.phase === 2 ? 1.20 : 1.55;
  } else if (b.attackState === "pulse_ring") {
    var offset = (b.burstLeft === 1) ? (Math.PI / 6) : 0;
    for (var r = 0; r < 6; r++) {
      var rang = b.angle + offset + (r * Math.PI) / 3;
      _fireBossBolt(state, b.x, b.y, rang, spd * 0.92, offset > 0 ? "brightYellow" : "brightRed", 2.8, 2.5);
    }
    Mechanics.spawnShockwave(state, b.x, b.y, 38, "brightYellow");
    Mechanics.emitSfx(state, "clock");
    b.burstLeft--;
    if (b.burstLeft > 0) {
      b.attackTimer = 0.42;
    } else {
      b.attackState = "idle";
      b.attackTimer = 1.25;
    }
  } else if (b.attackState === "debris_charge") {
    if (b.summonsUsed < 2) {
      b.summonsUsed++;
      if (callbacks && typeof callbacks.onSpawnDebris === "function") {
        callbacks.onSpawnDebris(b.x, b.y, 2);
      }
      Mechanics.spawnShockwave(state, b.x, b.y, 52, "brightRed");
      Mechanics.spawnPopup(state, b.x, b.y - b.r - 6, "DEBRIS EJECTED!", "brightYellow");
      Mechanics.emitSfx(state, "stomp", 2);
    }
    b.attackState = "idle";
    b.attackTimer = 1.30;
  }
}

function _updateClockworkAttacks(state, b, dt) {
  var loopSpd = Math.min(20, b.loop * 8);
  var spd = (b.phase === 2 ? 124 : 110) + loopSpd;

  if (b.attackState === "idle") {
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      var step = b.attackStep++;
      if (step % 2 === 0) {
        // Signature Sweeping Clock-Hand Laser: 0.74s dashed warning directly on aim -> 0.90s sweep
        var aim = _angleToShip(state, b.x, b.y);
        var dir = (step % 4 === 0) ? 1 : -1;
        var sweepTotal = 0.42;
        var activeDur = 0.90;
        var startAng = aim;
        b.beams.push({
          id: "clock_hand_" + step,
          x1: b.x,
          y1: b.y,
          x2: b.x + Math.cos(startAng) * 340,
          y2: b.y + Math.sin(startAng) * 340,
          angle: startAng,
          sweepRate: dir * (sweepTotal / activeDur),
          len: 340,
          halfW: 5.8,
          state: "warn",
          timer: 0.74,
          maxTimer: 0.74,
          activeDur: activeDur,
          colorKey: "brightCyan",
          grazed: false
        });
        b.chargeGlow = 0.74;
        Mechanics.emitSfx(state, "clock");
        b.attackState = "beam_wait";
        b.attackTimer = 0.74 + activeDur + (b.phase === 2 ? 0.30 : 0.48);
      } else {
        b.attackState = "burst_volley";
        b.burstLeft = 2;
        b.attackTimer = 0.38;
        for (var i = 0; i < b.parts.length; i++) {
          var pt = b.parts[i];
          if (pt.hp > 0 && !pt.destroyed) {
            pt.chargeTimer = 0.38;
            pt.chargeMax = 0.38;
          }
        }
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.38, "brightCyan", 18);
      }
    }
    return;
  }

  b.attackTimer -= dt;
  if (b.attackTimer > 0) return;

  if (b.attackState === "beam_wait") {
    b.attackState = "idle";
    b.attackTimer = b.phase === 2 ? 0.68 : 0.95;
  } else if (b.attackState === "burst_volley") {
    var coreAim = _angleToShip(state, b.x, b.y);
    var spread = b.phase === 2 ? [-0.28, 0, 0.28] : [-0.22, 0, 0.22];
    for (var s = 0; s < spread.length; s++) {
      _fireBossBolt(state, b.x, b.y, coreAim + spread[s], spd, "brightCyan", 2.8, 2.4);
    }
    if (b.burstLeft === 2) {
      for (var j = 0; j < b.parts.length; j++) {
        var bp = b.parts[j];
        if (bp.hp > 0 && !bp.destroyed) {
          var bAim = _angleToShip(state, bp.x, bp.y);
          _fireBossBolt(state, bp.x, bp.y, bAim, spd * 0.92, "brightYellow", 2.6, 2.3);
        }
      }
    }
    Mechanics.emitSfx(state, "clock");
    b.burstLeft--;
    if (b.burstLeft > 0) {
      b.attackTimer = b.phase === 2 ? 0.38 : 0.45;
    } else {
      b.attackState = "idle";
      b.attackTimer = b.phase === 2 ? 0.88 : 1.15;
    }
  }
}

function _updateCarrierAttacks(state, b, dt, callbacks) {
  var loopSpd = Math.min(20, b.loop * 8);
  var spd = (b.phase === 2 ? 134 : 118) + loopSpd;

  if (b.attackState === "idle") {
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      var step = b.attackStep++;
      if (step % 2 === 0) {
        // Launch 1-2 Hunter Darts (capped so total hunters < 3)
        var curHunters = (callbacks && typeof callbacks.getHunterCount === "function")
          ? callbacks.getHunterCount()
          : (state.hunters ? state.hunters.length : 0);
        var alivePods = [];
        for (var i = 0; i < b.parts.length; i++) {
          if (b.parts[i].hp > 0 && !b.parts[i].destroyed) alivePods.push(b.parts[i]);
        }
        var maxAdd = Math.max(0, 2 - curHunters); // Strictly keeps total hunters < 3
        var desired = (b.phase === 2 || alivePods.length >= 2) ? 2 : 1;
        var spawnCount = Math.min(desired, maxAdd);

        if (spawnCount > 0 && callbacks && typeof callbacks.onSpawnHunters === "function") {
          b.attackState = "hunter_launch";
          b.attackTimer = 0.44;
          b.pendingSpawnCount = spawnCount;
          var bay = alivePods.length > 0 ? alivePods[step % alivePods.length] : null;
          b.launchX = bay ? bay.x : b.x;
          b.launchY = bay ? bay.y : (b.y + b.r * 0.5);
          if (bay) {
            bay.chargeTimer = 0.44;
            bay.chargeMax = 0.44;
          }
          Mechanics.spawnTelegraph(state, "ring", b.launchX, b.launchY, b.launchX, b.launchY, 0.44, "brightMagenta", 18);
          Mechanics.emitSfx(state, "clock");
        } else {
          // Hunter cap full: fire aimed escort fan instead
          b.attackState = "escort_fan";
          b.attackTimer = 0.36;
          b.chargeGlow = 0.36;
          Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.36, "brightCyan", 18);
        }
      } else {
        b.attackState = "spiral_ring";
        b.burstLeft = b.phase === 2 ? 4 : 3;
        b.attackTimer = 0.36;
        b.spiralDir = -b.spiralDir;
        b.chargeGlow = 0.36;
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.36, "brightMagenta", 20);
      }
    }
    return;
  }

  b.attackTimer -= dt;
  if (b.attackTimer > 0) return;

  if (b.attackState === "hunter_launch") {
    var curNow = (callbacks && typeof callbacks.getHunterCount === "function")
      ? callbacks.getHunterCount()
      : (state.hunters ? state.hunters.length : 0);
    var safeCount = Math.min(b.pendingSpawnCount || 1, Math.max(0, 2 - curNow));
    if (safeCount > 0 && callbacks && typeof callbacks.onSpawnHunters === "function") {
      callbacks.onSpawnHunters(b.launchX || b.x, b.launchY || b.y, safeCount);
      Mechanics.spawnShockwave(state, b.launchX || b.x, b.launchY || b.y, 38, "brightMagenta");
      Mechanics.spawnBurst(state, b.launchX || b.x, b.launchY || b.y, "brightMagenta", 10);
      Mechanics.emitSfx(state, "dash");
    }
    b.attackState = "idle";
    b.attackTimer = b.phase === 2 ? 0.82 : 1.08;
  } else if (b.attackState === "escort_fan") {
    var aim = _angleToShip(state, b.x, b.y);
    var offs = [-0.30, -0.10, 0.10, 0.30];
    for (var k = 0; k < offs.length; k++) {
      _fireBossBolt(state, b.x, b.y, aim + offs[k], spd, "brightCyan", 2.8, 2.5);
    }
    Mechanics.emitSfx(state, "dash");
    b.attackState = "idle";
    b.attackTimer = b.phase === 2 ? 0.76 : 1.02;
  } else if (b.attackState === "spiral_ring") {
    var spokes = b.phase === 2 ? 7 : 6;
    for (var p = 0; p < spokes; p++) {
      var ang = b.spiralAngle + (p * Math.PI * 2) / spokes;
      _fireBossBolt(state, b.x, b.y, ang, spd * 0.94, (p % 2 === 0) ? "brightMagenta" : "brightCyan", 2.7, 2.5);
    }
    b.spiralAngle += b.spiralDir * 0.30;
    Mechanics.emitSfx(state, "clock");
    b.burstLeft--;
    if (b.burstLeft > 0) {
      b.attackTimer = b.phase === 2 ? 0.23 : 0.29;
    } else {
      b.attackState = "idle";
      b.attackTimer = b.phase === 2 ? 0.80 : 1.05;
    }
  }
}

function _updateNexusAttacks(state, b, dt) {
  var loopSpd = Math.min(22, b.loop * 8);
  var spd = (b.phase === 2 ? 138 : 122) + loopSpd;

  if (b.attackState === "idle") {
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      var step = b.attackStep++;
      if (b.phase >= 2 && (step % 2 === 1)) {
        // Phase 2 Overdrive: Telegraphed Perpendicular Cross-Beams (0.74s warn -> 0.88s active sweep)
        var shipAng = _angleToShip(state, b.x, b.y);
        var baseAng = shipAng + Math.PI * 0.20;
        var dir = (step % 4 === 1) ? 1 : -1;
        var activeDur = 0.88;
        var sweepRate = dir * (0.26 / activeDur);
        for (var q = 0; q < 4; q++) {
          var qAng = baseAng + q * (Math.PI * 0.5);
          b.beams.push({
            id: "nexus_cross_" + step + "_" + q,
            x1: b.x,
            y1: b.y,
            x2: b.x + Math.cos(qAng) * 350,
            y2: b.y + Math.sin(qAng) * 350,
            angle: qAng,
            sweepRate: sweepRate,
            len: 350,
            halfW: 5.5,
            state: "warn",
            timer: 0.74,
            maxTimer: 0.74,
            activeDur: activeDur,
            colorKey: (q % 2 === 0) ? "accent" : "brightCyan",
            grazed: false
          });
        }
        b.chargeGlow = 0.74;
        Mechanics.spawnShockwave(state, b.x, b.y, 48, "accent");
        Mechanics.emitSfx(state, "clock");
        b.attackState = "cross_wait";
        b.attackTimer = 0.74 + activeDur + 0.34;
      } else {
        // Alternating Petal Spiral Bursts + Node Aimed Snaps
        b.attackState = "petal_spiral";
        b.burstLeft = 3;
        b.spiralDir = -b.spiralDir;
        b.attackTimer = 0.36;
        b.chargeGlow = 0.36;
        for (var i = 0; i < b.parts.length; i++) {
          var np = b.parts[i];
          if (np.hp > 0 && !np.destroyed) {
            np.chargeTimer = 0.36;
            np.chargeMax = 0.36;
          }
        }
        Mechanics.spawnTelegraph(state, "ring", b.x, b.y, b.x, b.y, 0.36, "brightCyan", 22);
      }
    }
    return;
  }

  b.attackTimer -= dt;
  if (b.attackTimer > 0) return;

  if (b.attackState === "cross_wait") {
    b.attackState = "idle";
    b.attackTimer = 0.68;
  } else if (b.attackState === "petal_spiral") {
    var petals = 4;
    for (var p = 0; p < petals; p++) {
      var pAng = b.spiralAngle + (p * Math.PI * 2) / petals;
      _fireBossBolt(state, b.x, b.y, pAng - 0.10, spd * 0.94, "accent", 2.8, 2.5);
      _fireBossBolt(state, b.x, b.y, pAng + 0.10, spd * 0.94, "brightCyan", 2.8, 2.5);
    }
    // Live orbiting shield nodes emit aimed snaps on final pulse
    if (b.burstLeft === 1) {
      for (var n = 0; n < b.parts.length; n++) {
        var nd = b.parts[n];
        if (nd.hp > 0 && !nd.destroyed) {
          var nAim = _angleToShip(state, nd.x, nd.y);
          _fireBossBolt(state, nd.x, nd.y, nAim, spd * 0.90, "brightYellow", 2.6, 2.3);
        }
      }
    }
    b.spiralAngle += b.spiralDir * 0.28;
    Mechanics.emitSfx(state, "dash");
    b.burstLeft--;
    if (b.burstLeft > 0) {
      b.attackTimer = b.phase === 2 ? 0.26 : 0.32;
    } else {
      b.attackState = "idle";
      b.attackTimer = b.phase === 2 ? 0.72 : 0.98;
    }
  }
}

function updateBoss(state, dt, callbacks) {
  if (!state || !state.boss) return;
  callbacks = callbacks || {};
  var b = state.boss;
  var safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));

  if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - safeDt);
  if (b.chargeGlow > 0) b.chargeGlow = Math.max(0, b.chargeGlow - safeDt);
  for (var i = 0; i < b.parts.length; i++) {
    if (b.parts[i].hitFlash > 0) b.parts[i].hitFlash = Math.max(0, b.parts[i].hitFlash - safeDt);
    if (b.parts[i].chargeTimer > 0) b.parts[i].chargeTimer = Math.max(0, b.parts[i].chargeTimer - safeDt);
  }

  // Entry materialization (0.9s wireframe expansion; no spawn-camping hits!)
  if (b.entryTimer > 0) {
    b.entryTimer = Math.max(0, b.entryTimer - safeDt);
    b.angle += safeDt * 1.2;
    b.innerAngle -= safeDt * 1.8;
    b.nodeOrbitAngle += safeDt * 0.9;
    _syncParts(b, safeDt);
    return;
  }

  // Phase 2 transition check at <= 50% HP
  if (!b.phase2Triggered && b.hp <= b.maxHp * 0.5) {
    _triggerPhase2(state, b);
  }

  // Carrier shield status check
  if (b.kind === "carrier") {
    b.shieldActive = _alivePartCount(b) >= 2;
  }

  // Slow down drift gracefully while a beam is warming/active for clean dodging
  var hasBeams = b.beams.length > 0;
  var orbitScale = hasBeams ? 0.26 : (b.phase === 2 ? 1.22 : 1.0);
  b.orbitTime += safeDt * orbitScale;

  // Rotation per boss archetype
  if (b.kind === "monolith") {
    var mRot = b.phase === 2 ? 1.08 : 0.56;
    b.angle += safeDt * mRot;
    b.innerAngle -= safeDt * (mRot * 1.45);
  } else if (b.kind === "clockwork") {
    var cRot = b.phase === 2 ? 1.10 : 0.65;
    b.angle += safeDt * cRot;
    b.innerAngle -= safeDt * (cRot * 1.6);
  } else if (b.kind === "carrier") {
    b.angle = Math.sin(b.orbitTime * 1.15) * (b.phase === 2 ? 0.18 : 0.12);
    b.innerAngle += safeDt * (b.phase === 2 ? 1.6 : 0.9);
  } else {
    var nRot = b.phase === 2 ? 1.15 : 0.65;
    b.angle += safeDt * nRot;
    b.innerAngle -= safeDt * (nRot * 1.5);
    b.nodeOrbitAngle += safeDt * (b.phase === 2 ? 1.05 : 0.62);
  }

  // Gentle smooth Zero-G drift/orbit around upper-center arena (safe wall margins)
  var W = Mechanics.ARENA_W;
  var H = Mechanics.ARENA_H;
  var tx = W * 0.5;
  var ty = 76;
  if (b.kind === "monolith") {
    tx = W * 0.5 + Math.sin(b.orbitTime * 0.54) * 108;
    ty = 76 + Math.sin(b.orbitTime * 1.08) * 24;
  } else if (b.kind === "clockwork") {
    tx = W * 0.5 + Math.sin(b.orbitTime * 0.46) * 116;
    ty = 86 + Math.cos(b.orbitTime * 0.92) * 26;
  } else if (b.kind === "carrier") {
    tx = W * 0.5 + Math.sin(b.orbitTime * 0.50) * 124;
    ty = 72 + Math.sin(b.orbitTime * 1.00) * 20;
  } else {
    tx = W * 0.5 + Math.sin(b.orbitTime * 0.42) * 96;
    ty = 96 + Math.sin(b.orbitTime * 0.84) * 28;
  }

  var marginX = b.r + 34;
  var marginYTop = b.r + 22;
  var marginYBot = b.r + 42;
  tx = _clamp(tx, marginX, W - marginX);
  ty = _clamp(ty, marginYTop, H - marginYBot);

  var prevX = b.x;
  var prevY = b.y;
  var pull = hasBeams ? 1.2 : 2.1;
  var stepVx = (tx - b.x) * pull;
  var stepVy = (ty - b.y) * pull;
  var maxDrift = b.phase === 2 ? 84 : 64;
  var spd = Math.sqrt(stepVx * stepVx + stepVy * stepVy);
  if (spd > maxDrift && spd > 0.001) {
    stepVx = (stepVx / spd) * maxDrift;
    stepVy = (stepVy / spd) * maxDrift;
  }
  b.x = _clamp(b.x + stepVx * safeDt, marginX, W - marginX);
  b.y = _clamp(b.y + stepVy * safeDt, marginYTop, H - marginYBot);
  b.vx = (b.x - prevX) / safeDt;
  b.vy = (b.y - prevY) / safeDt;

  _syncParts(b, safeDt);

  // Update telegraphed / active beams & ship beam collisions
  _updateBeams(state, b, safeDt);

  // Boss-specific attack routines
  if (b.kind === "monolith") _updateMonolithAttacks(state, b, safeDt, callbacks);
  else if (b.kind === "clockwork") _updateClockworkAttacks(state, b, safeDt);
  else if (b.kind === "carrier") _updateCarrierAttacks(state, b, safeDt, callbacks);
  else _updateNexusAttacks(state, b, safeDt);

  // Ship-body collision (guarded against spawn entry)
  if (b.entryTimer <= 0.25 && state.ship && state.phase !== "gameover") {
    var sh = state.ship;
    if (Mechanics.wrapDist(b.x, b.y, sh.x, sh.y) < b.r + Mechanics.SHIP_HIT_R) {
      Mechanics.applyShipDamage(state, "boss_body");
    }
  }
}

function checkBossBulletHit(state, bl) {
  if (!state || !state.boss || !bl) return false;
  var b = state.boss;
  if (b.entryTimer > 0.25) return false;

  var br = bl.r || 3.0;
  var dmg = bl.dmg || 1;

  // 1. Check destructible parts first
  for (var i = 0; i < b.parts.length; i++) {
    var pt = b.parts[i];
    if (pt.hp <= 0 || pt.destroyed) continue;
    if (_hasHit(bl, pt.uid)) continue;

    if (Mechanics.wrapDist(bl.x, bl.y, pt.x, pt.y) < pt.r + br) {
      _markHit(bl, pt.uid);
      pt.hp -= dmg;
      pt.hitFlash = 0.12;
      state.score += 35;
      Mechanics.spawnBurst(state, bl.x, bl.y, b.accentKey, 5);
      Mechanics.emitSfx(state, "bosshit");

      if (pt.hp <= 0) {
        pt.hp = 0;
        pt.destroyed = true;
        state.score += 400;
        Mechanics.spawnBurst(state, pt.x, pt.y, "brightYellow", 16);
        Mechanics.spawnShockwave(state, pt.x, pt.y, 44, "brightYellow");
        Mechanics.triggerHitstop(state, 0.045);
        Mechanics.triggerShake(state, 3.2, 0.20);
        Mechanics.emitSfx(state, "stomp", 4);

        if (b.kind === "carrier" && b.shieldActive) {
          b.shieldActive = false;
          Mechanics.spawnPopup(state, pt.x, pt.y - 8, "HANGAR BREACHED!", "brightGreen");
        } else {
          Mechanics.spawnPopup(state, pt.x, pt.y - 8, pt.label + " +400", "brightYellow");
        }

        // Guaranteed powerup drop per destroyed part
        Mechanics.spawnPowerup(state, pt.x, pt.y);
      }
      return true;
    }
  }

  // 2. Check boss core
  if (!_hasHit(bl, b.id) && Mechanics.wrapDist(bl.x, bl.y, b.x, b.y) < b.r + br) {
    _markHit(bl, b.id);
    var effDmg = (b.kind === "carrier" && b.shieldActive) ? (dmg * 0.65) : dmg;
    b.hp -= effDmg;
    b.hitFlash = 0.11;
    state.score += 35;
    Mechanics.spawnBurst(state, bl.x, bl.y, b.shieldActive ? "brightCyan" : b.colorKey, 5);
    Mechanics.emitSfx(state, "bosshit");

    if (b.hp > 0 && !b.phase2Triggered && b.hp <= b.maxHp * 0.5) {
      _triggerPhase2(state, b);
    }

    if (b.hp <= 0) {
      b.hp = 0;
      var koBonus = 1500 + b.sectorIdx * 500;
      state.score += koBonus;

      Mechanics.triggerHitstop(state, 0.085);
      Mechanics.triggerShake(state, 5.8, 0.40);
      Mechanics.triggerFlash(state, "brightYellow", 0.08);
      Mechanics.spawnShockwave(state, b.x, b.y, 94, b.colorKey);
      Mechanics.spawnShockwave(state, b.x, b.y, 58, "brightYellow");
      Mechanics.spawnBurst(state, b.x, b.y, "brightYellow", 24);
      Mechanics.spawnBurst(state, b.x, b.y, b.colorKey, 20);
      Mechanics.spawnPopup(state, b.x, b.y - 10, b.name + " KO! +" + koBonus, "brightYellow");

      // Clear all boss bullets cleanly
      if (state.ufoBullets) {
        for (var k = state.ufoBullets.length - 1; k >= 0; k--) {
          if (state.ufoBullets[k].fromBoss) {
            state.ufoBullets.splice(k, 1);
          }
        }
      }

      // Record boss clear time in telemetry
      if (state.telemetry) {
        if (!state.telemetry.bossClearTimes) state.telemetry.bossClearTimes = [];
        var clearSec = Math.max(0, (state.time || 0) - (state.telemetry.bossStartTime || 0));
        state.telemetry.bossClearTimes.push(Math.round(clearSec * 100) / 100);
      }

      // Spawn upgrade or shield reward
      var rewardKind = (state.ship && (state.ship.weaponLv || 1) < Mechanics.MAX_WEAPON_LV) ? "upgrade" : "shield";
      Mechanics.spawnPowerup(state, b.x, b.y, rewardKind);

      Mechanics.emitSfx(state, "bossko");
      state.boss = null;
    }
    return true;
  }

  return false;
}

function getBossTargets(state) {
  var out = [];
  if (!state || !state.boss || state.boss.entryTimer > 0.25) return out;
  var b = state.boss;

  // Priority 1: alive destructible subsystems
  for (var i = 0; i < b.parts.length; i++) {
    var pt = b.parts[i];
    if (pt.hp > 0 && !pt.destroyed) {
      out.push({
        x: pt.x,
        y: pt.y,
        vx: pt.vx || 0,
        vy: pt.vy || 0,
        r: pt.r,
        hp: pt.hp,
        isPart: true,
        isBoss: true
      });
    }
  }

  // Priority 2: boss core
  out.push({
    x: b.x,
    y: b.y,
    vx: b.vx || 0,
    vy: b.vy || 0,
    r: b.r,
    hp: b.hp,
    isPart: false,
    isBoss: true
  });
  return out;
}

function getBossDangerZones(state) {
  var zones = [];
  if (!state || !state.boss || !state.boss.beams) return zones;
  var beams = state.boss.beams;
  for (var i = 0; i < beams.length; i++) {
    var bm = beams[i];
    zones.push({
      x1: bm.x1,
      y1: bm.y1,
      x2: bm.x2,
      y2: bm.y2,
      halfW: bm.halfW,
      urgent: bm.state === "active" || (bm.state === "warn" && bm.timer <= 0.35)
    });
  }
  return zones;
}

// =============================================================================
// RENDERING HELPERS (Pure Canvas2D primitives, palette-only colors)
// =============================================================================

function _strokeGlowPath(ctx, pal, col, width, baseAlpha) {
  var a = baseAlpha === undefined ? 1 : baseAlpha;
  if (pal.isLight) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = width + 1.6;
    ctx.globalAlpha = 0.20 * a;
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = width + 0.35;
    ctx.globalAlpha = 1.0 * a;
    ctx.stroke();
  } else {
    ctx.strokeStyle = col;
    ctx.lineWidth = width + 3.0;
    ctx.globalAlpha = 0.24 * a;
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.globalAlpha = 0.96 * a;
    ctx.stroke();
  }
}

function _tracePoly(ctx, cx, cy, r, sides, rot) {
  ctx.beginPath();
  for (var i = 0; i < sides; i++) {
    var ang = rot + (i * Math.PI * 2) / sides;
    var px = cx + Math.cos(ang) * r;
    var py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function _drawDashedSegment(ctx, x1, y1, x2, y2, dashLen, gapLen, phase) {
  var dx = x2 - x1;
  var dy = y2 - y1;
  var total = Math.sqrt(dx * dx + dy * dy);
  if (total < 0.5) return;
  var ux = dx / total;
  var uy = dy / total;
  var step = dashLen + gapLen;
  var offset = ((phase % step) + step) % step;
  ctx.beginPath();
  for (var d = -offset; d < total; d += step) {
    var s0 = d < 0 ? 0 : d;
    var s1 = d + dashLen;
    if (s1 > total) s1 = total;
    if (s1 > s0) {
      ctx.moveTo(x1 + ux * s0, y1 + uy * s0);
      ctx.lineTo(x1 + ux * s1, y1 + uy * s1);
    }
  }
  ctx.stroke();
}

function _drawDamageCracks(ctx, cx, cy, r, hpRatio, rot, col, alpha) {
  if (hpRatio > 0.72) return;
  var count = hpRatio <= 0.35 ? 4 : (hpRatio <= 0.52 ? 3 : 2);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.85 * alpha;
  for (var i = 0; i < count; i++) {
    var a = rot + i * 1.57 + 0.4;
    var r0 = r * 0.22;
    var r1 = r * 0.56;
    var r2 = r * 0.90;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + 0.16) * r1, cy + Math.sin(a + 0.16) * r1);
    ctx.lineTo(cx + Math.cos(a - 0.10) * r2, cy + Math.sin(a - 0.10) * r2);
    ctx.stroke();
  }
}

function _renderBeams(ctx, ox, oy, b, state, pal) {
  if (!b.beams || b.beams.length === 0) return;
  var t = state.time || 0;

  for (var i = 0; i < b.beams.length; i++) {
    var bm = b.beams[i];
    var x1 = ox + bm.x1;
    var y1 = oy + bm.y1;
    var x2 = ox + bm.x2;
    var y2 = oy + bm.y2;
    var col = Mechanics.palColor(pal, bm.colorKey);
    var warnCol = pal.isLight ? (pal.red || pal.brightRed) : pal.brightYellow;

    if (bm.state === "warn") {
      var frac = _clamp(1 - bm.timer / Math.max(0.01, bm.maxTimer), 0, 1);
      var pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 26 + i));
      var nx = -Math.sin(bm.angle) * bm.halfW;
      var ny = Math.cos(bm.angle) * bm.halfW;

      // Dashed central sightline
      ctx.strokeStyle = warnCol;
      ctx.lineWidth = 1.4 + frac * 1.0;
      ctx.globalAlpha = (0.40 + 0.50 * frac) * pulse;
      _drawDashedSegment(ctx, x1, y1, x2, y2, 8, 6, t * 70);

      // Subtle width boundary rails so player sees exact safe lane
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = 0.22 + 0.25 * frac;
      _drawDashedSegment(ctx, x1 + nx, y1 + ny, x2 + nx, y2 + ny, 5, 9, -t * 45);
      _drawDashedSegment(ctx, x1 - nx, y1 - ny, x2 - nx, y2 - ny, 5, 9, -t * 45);

      // Origin charge ring
      ctx.strokeStyle = warnCol;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.75 * pulse;
      ctx.beginPath();
      ctx.arc(x1, y1, 6 + (1 - frac) * 16, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Active vector laser beam
      var fade = bm.timer < 0.12 ? (bm.timer / 0.12) : 1.0;
      var flicker = 0.88 + 0.12 * Math.sin(t * 48 + i);
      var w = bm.halfW * 2 * (0.92 + 0.08 * Math.sin(t * 40));

      // Outer sheath
      ctx.strokeStyle = col;
      ctx.lineWidth = w + (pal.isLight ? 1.5 : 4.5);
      ctx.globalAlpha = (pal.isLight ? 0.34 : 0.28) * fade * flicker;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Main beam body
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(3, w * 0.72);
      ctx.globalAlpha = 0.90 * fade;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Hot inner filament
      ctx.strokeStyle = pal.isLight ? pal.bg : pal.brightFg;
      ctx.lineWidth = Math.max(1.5, w * 0.28);
      ctx.globalAlpha = 0.96 * fade;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Origin plasma flare
      ctx.fillStyle = pal.isLight ? col : pal.brightFg;
      ctx.globalAlpha = 0.85 * fade;
      ctx.beginPath();
      ctx.arc(x1, y1, bm.halfW + 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function _renderMonolith(ctx, bx, by, b, state, pal, alpha) {
  var mainCol = b.hitFlash > 0 ? (pal.isLight ? pal.brightRed : pal.brightFg) : Mechanics.palColor(pal, b.colorKey);
  var accCol = Mechanics.palColor(pal, b.accentKey);
  var hullFill = pal.isLight ? pal.lightBg : pal.darkerBg;

  // Armored outer hexagon backing + glow stroke
  _tracePoly(ctx, bx, by, b.r, 6, b.angle);
  ctx.fillStyle = hullFill;
  ctx.globalAlpha = (pal.isLight ? 0.78 : 0.65) * alpha;
  ctx.fill();
  _strokeGlowPath(ctx, pal, mainCol, 2.0, alpha);

  // Inner counter-rotating hexagon
  _tracePoly(ctx, bx, by, b.r * 0.62, 6, b.innerAngle);
  _strokeGlowPath(ctx, pal, b.phase === 2 ? accCol : mainCol, 1.4, alpha * 0.9);

  // Central X-vector core struts
  var cr = b.r * 0.36;
  ctx.beginPath();
  ctx.moveTo(bx + Math.cos(b.angle + 0.785) * cr, by + Math.sin(b.angle + 0.785) * cr);
  ctx.lineTo(bx - Math.cos(b.angle + 0.785) * cr, by - Math.sin(b.angle + 0.785) * cr);
  ctx.moveTo(bx + Math.cos(b.angle - 0.785) * cr, by + Math.sin(b.angle - 0.785) * cr);
  ctx.lineTo(bx - Math.cos(b.angle - 0.785) * cr, by - Math.sin(b.angle - 0.785) * cr);
  _strokeGlowPath(ctx, pal, accCol, 1.6, alpha);

  // Core reactor eye
  ctx.beginPath();
  ctx.arc(bx, by, 4.2 + Math.sin((state.time || 0) * 9) * 0.8, 0, Math.PI * 2);
  ctx.fillStyle = b.phase === 2 ? accCol : mainCol;
  ctx.globalAlpha = 0.9 * alpha;
  ctx.fill();

  _drawDamageCracks(ctx, bx, by, b.r, b.hp / Math.max(1, b.maxHp), b.angle, accCol, alpha);
}

function _renderClockwork(ctx, bx, by, b, state, pal, alpha) {
  var mainCol = b.hitFlash > 0 ? (pal.isLight ? pal.brightRed : pal.brightFg) : Mechanics.palColor(pal, b.colorKey);
  var accCol = Mechanics.palColor(pal, b.accentKey);
  var hullFill = pal.isLight ? pal.lightBg : pal.darkerBg;

  // Outer dial circle
  ctx.beginPath();
  ctx.arc(bx, by, b.r, 0, Math.PI * 2);
  ctx.fillStyle = hullFill;
  ctx.globalAlpha = (pal.isLight ? 0.78 : 0.65) * alpha;
  ctx.fill();
  _strokeGlowPath(ctx, pal, mainCol, 2.0, alpha);

  // 12 clock ticks around outer dial
  ctx.beginPath();
  for (var i = 0; i < 12; i++) {
    var a = b.angle + (i * Math.PI * 2) / 12;
    var rIn = (i % 3 === 0) ? (b.r - 6.5) : (b.r - 3.5);
    ctx.moveTo(bx + Math.cos(a) * rIn, by + Math.sin(a) * rIn);
    ctx.lineTo(bx + Math.cos(a) * (b.r - 1), by + Math.sin(a) * (b.r - 1));
  }
  _strokeGlowPath(ctx, pal, accCol, 1.3, alpha * 0.9);

  // Counter-rotating escapement octagon
  _tracePoly(ctx, bx, by, b.r * 0.60, 8, b.innerAngle);
  _strokeGlowPath(ctx, pal, b.phase === 2 ? pal.brightRed : mainCol, 1.4, alpha * 0.9);

  // Inner clock hands (hour + minute)
  var t = state.time || 0;
  var hourA = b.angle * 0.6 - Math.PI * 0.5;
  var minA = t * (b.phase === 2 ? 3.2 : 1.9);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + Math.cos(hourA) * (b.r * 0.44), by + Math.sin(hourA) * (b.r * 0.44));
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + Math.cos(minA) * (b.r * 0.72), by + Math.sin(minA) * (b.r * 0.72));
  _strokeGlowPath(ctx, pal, accCol, 1.8, alpha);

  ctx.beginPath();
  ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = accCol;
  ctx.globalAlpha = 0.95 * alpha;
  ctx.fill();

  _drawDamageCracks(ctx, bx, by, b.r, b.hp / Math.max(1, b.maxHp), b.innerAngle, pal.brightRed, alpha);
}

function _renderCarrier(ctx, bx, by, b, state, pal, alpha) {
  var mainCol = b.hitFlash > 0 ? (pal.isLight ? pal.brightRed : pal.brightFg) : Mechanics.palColor(pal, b.colorKey);
  var accCol = Mechanics.palColor(pal, b.accentKey);
  var hullFill = pal.isLight ? pal.lightBg : pal.darkerBg;

  // Faceted diamond fortress hull (rotated by gentle tilt b.angle)
  var ca = Math.cos(b.angle);
  var sa = Math.sin(b.angle);
  var pts = [
    [0, -b.r],
    [b.r * 0.96, -2],
    [b.r * 0.56, b.r * 0.84],
    [-b.r * 0.56, b.r * 0.84],
    [-b.r * 0.96, -2]
  ];
  ctx.beginPath();
  for (var i = 0; i < pts.length; i++) {
    var rx = bx + pts[i][0] * ca - pts[i][1] * sa;
    var ry = by + pts[i][0] * sa + pts[i][1] * ca;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
  ctx.fillStyle = hullFill;
  ctx.globalAlpha = (pal.isLight ? 0.80 : 0.66) * alpha;
  ctx.fill();
  _strokeGlowPath(ctx, pal, mainCol, 2.0, alpha);

  // Inner diamond command core
  _tracePoly(ctx, bx, by, b.r * 0.50, 4, b.angle);
  _strokeGlowPath(ctx, pal, accCol, 1.5, alpha);

  // Hangar chevron ribs
  ctx.beginPath();
  ctx.moveTo(bx - 10 * ca - 4 * sa, by - 10 * sa + 4 * ca);
  ctx.lineTo(bx - 6 * sa, by + 6 * ca);
  ctx.lineTo(bx + 10 * ca - 4 * sa, by + 10 * sa + 4 * ca);
  _strokeGlowPath(ctx, pal, b.phase === 2 ? pal.brightYellow : accCol, 1.4, alpha);

  // Core emitter
  ctx.beginPath();
  ctx.arc(bx, by, 4.5 + Math.sin((state.time || 0) * 10) * 0.9, 0, Math.PI * 2);
  ctx.fillStyle = b.shieldActive ? accCol : (b.phase === 2 ? pal.brightYellow : mainCol);
  ctx.globalAlpha = 0.9 * alpha;
  ctx.fill();

  // Visible Shield Hex when both hangar pods are alive (0.65x core armor!)
  if (b.shieldActive) {
    var shieldPulse = 0.62 + 0.30 * Math.sin((state.time || 0) * 8);
    _tracePoly(ctx, bx, by, b.r + 7.5, 6, b.innerAngle * 0.6);
    _strokeGlowPath(ctx, pal, pal.brightCyan, 1.6, alpha * shieldPulse);
  }

  _drawDamageCracks(ctx, bx, by, b.r, b.hp / Math.max(1, b.maxHp), b.angle, pal.brightYellow, alpha);
}

function _renderNexus(ctx, bx, by, b, state, pal, alpha) {
  var mainCol = b.hitFlash > 0 ? (pal.isLight ? pal.brightRed : pal.brightFg) : Mechanics.palColor(pal, b.colorKey);
  var accCol = Mechanics.palColor(pal, b.accentKey);
  var hullFill = pal.isLight ? pal.lightBg : pal.darkerBg;

  // Backing octagon for crisp legibility
  _tracePoly(ctx, bx, by, b.r * 0.96, 8, b.angle);
  ctx.fillStyle = hullFill;
  ctx.globalAlpha = (pal.isLight ? 0.78 : 0.64) * alpha;
  ctx.fill();

  // Ring 1 (Outer): 4 segmented Omarchy O-Maze arcs
  var ringR1 = b.r;
  for (var s1 = 0; s1 < 4; s1++) {
    var a0 = b.angle + s1 * (Math.PI * 0.5) + 0.16;
    var a1 = b.angle + (s1 + 1) * (Math.PI * 0.5) - 0.16;
    ctx.beginPath();
    ctx.arc(bx, by, ringR1, a0, a1);
    _strokeGlowPath(ctx, pal, mainCol, 2.2, alpha);
  }

  // Ring 2 (Middle): Counter-rotating 4 O-Maze segments
  var ringR2 = b.r * 0.68;
  for (var s2 = 0; s2 < 4; s2++) {
    var b0 = b.innerAngle + s2 * (Math.PI * 0.5) + 0.22;
    var b1 = b.innerAngle + (s2 + 1) * (Math.PI * 0.5) - 0.22;
    ctx.beginPath();
    ctx.arc(bx, by, ringR2, b0, b1);
    _strokeGlowPath(ctx, pal, accCol, 1.8, alpha);
  }

  // Ring 3 (Inner): Rotating O-Maze square-diamond + glowing sovereign core
  _tracePoly(ctx, bx, by, b.r * 0.40, 4, b.angle * 1.2 + Math.PI * 0.25);
  _strokeGlowPath(ctx, pal, b.phase === 2 ? pal.brightYellow : mainCol, 1.6, alpha);

  // Inner O-ring core
  ctx.beginPath();
  ctx.arc(bx, by, 5.2 + Math.sin((state.time || 0) * 11) * 1.0, 0, Math.PI * 2);
  _strokeGlowPath(ctx, pal, b.phase === 2 ? pal.brightYellow : accCol, 1.8, alpha);

  _drawDamageCracks(ctx, bx, by, b.r, b.hp / Math.max(1, b.maxHp), b.angle, pal.brightYellow, alpha);
}

function _renderParts(ctx, ox, oy, b, pal, alpha, scale) {
  var accCol = Mechanics.palColor(pal, b.accentKey);
  var mainCol = Mechanics.palColor(pal, b.colorKey);
  var hullFill = pal.isLight ? pal.lightBg : pal.darkerBg;

  for (var i = 0; i < b.parts.length; i++) {
    var pt = b.parts[i];
    // Position relative to boss center with entry scale applied
    var px = ox + b.x + (pt.x - b.x) * scale;
    var py = oy + b.y + (pt.y - b.y) * scale;

    if (pt.hp <= 0 || pt.destroyed) {
      // Destroyed socket stub
      ctx.strokeStyle = pal.muted;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.38 * alpha;
      _tracePoly(ctx, px, py, pt.r * 0.55, 4, b.angle);
      ctx.stroke();
      continue;
    }

    // Subtle energy tether for orbiting Nexus shield nodes
    if (b.kind === "nexus") {
      ctx.strokeStyle = accCol;
      ctx.lineWidth = 1.0;
      ctx.globalAlpha = 0.30 * alpha;
      ctx.beginPath();
      ctx.moveTo(ox + b.x, oy + b.y);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    var pCol = pt.hitFlash > 0
      ? (pal.isLight ? pal.brightRed : pal.brightFg)
      : (pt.chargeTimer > 0 ? pal.brightYellow : accCol);

    // Distinct silhouette per boss type
    if (b.kind === "monolith") {
      _tracePoly(ctx, px, py, pt.r * scale, 3, b.angle + pt.baseAngle);
    } else if (b.kind === "clockwork") {
      ctx.beginPath();
      ctx.arc(px, py, pt.r * 0.85 * scale, 0, Math.PI * 2);
    } else if (b.kind === "carrier") {
      _tracePoly(ctx, px, py, pt.r * scale, 6, b.angle);
    } else {
      _tracePoly(ctx, px, py, pt.r * scale, 4, b.nodeOrbitAngle + pt.baseAngle);
    }

    ctx.fillStyle = hullFill;
    ctx.globalAlpha = (pal.isLight ? 0.82 : 0.72) * alpha;
    ctx.fill();
    _strokeGlowPath(ctx, pal, pCol, 1.7, alpha);

    // Inner bright core pip
    ctx.fillStyle = pt.chargeTimer > 0 ? pal.brightYellow : mainCol;
    ctx.globalAlpha = 0.92 * alpha;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2, 2.8 * scale), 0, Math.PI * 2);
    ctx.fill();

    // Charge telegraph halo on firing turret/pod
    if (pt.chargeTimer > 0) {
      var cFrac = _clamp(pt.chargeTimer / Math.max(0.01, pt.chargeMax || 0.5), 0, 1);
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = (0.35 + 0.65 * (1 - cFrac)) * alpha;
      ctx.beginPath();
      ctx.arc(px, py, pt.r + 2 + cFrac * 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subsystem damage crack at <= 50% HP
    if (pt.hp <= pt.maxHp * 0.5) {
      ctx.strokeStyle = pal.brightRed;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.9 * alpha;
      ctx.beginPath();
      ctx.moveTo(px - pt.r * 0.5, py - pt.r * 0.35);
      ctx.lineTo(px + 1, py + 1);
      ctx.lineTo(px + pt.r * 0.45, py + pt.r * 0.4);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function renderBoss(ctx, ox, oy, state, pal) {
  if (!state || !state.boss || !pal) return;
  var b = state.boss;

  // 1. Render active/warning beams underneath hull
  _renderBeams(ctx, ox, oy, b, state, pal);

  // 2. Entry wireframe expansion scale & alpha
  var entryFrac = b.entryTimer > 0
    ? _clamp(1 - b.entryTimer / Math.max(0.01, b.entryMax || 0.9), 0, 1)
    : 1.0;
  var ease = 1 - (1 - entryFrac) * (1 - entryFrac);
  var scale = 0.28 + 0.72 * ease;
  var alpha = 0.35 + 0.65 * ease;

  var bx = ox + b.x;
  var by = oy + b.y;

  // Materialization outer ghost ring during entry
  if (b.entryTimer > 0) {
    var ghostR = b.r * (1.85 - 0.85 * ease);
    ctx.strokeStyle = Mechanics.palColor(pal, b.accentKey);
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = (1 - entryFrac) * 0.8;
    _tracePoly(ctx, bx, by, ghostR, 6, -b.angle);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Boss core charge aura when telegraphing major attack
  if (b.chargeGlow > 0) {
    var gPulse = 0.4 + 0.5 * Math.abs(Math.sin((state.time || 0) * 24));
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = gPulse * 0.75 * alpha;
    ctx.beginPath();
    ctx.arc(bx, by, (b.r + 5 + b.chargeGlow * 10) * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Boss core geometry
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(scale, scale);
  if (b.kind === "monolith") _renderMonolith(ctx, 0, 0, b, state, pal, alpha);
  else if (b.kind === "clockwork") _renderClockwork(ctx, 0, 0, b, state, pal, alpha);
  else if (b.kind === "carrier") _renderCarrier(ctx, 0, 0, b, state, pal, alpha);
  else _renderNexus(ctx, 0, 0, b, state, pal, alpha);
  ctx.restore();

  // 4. Destructible parts
  _renderParts(ctx, ox, oy, b, pal, alpha, scale);
  ctx.globalAlpha = 1;
}

function renderBossHud(ctx, viewW, state, pal) {
  if (!state || !state.boss || !pal) return;
  var b = state.boss;
  var w = viewW || Mechanics.ARENA_W || 480;

  var barW = Math.min(246, Math.max(160, w - 44));
  var barH = 22;
  var barX = Math.round((w - barW) * 0.5);
  var barY = (Mechanics.TOP_BAR_H || 22) + 4;

  ctx.save();

  // Panel backing (crisp on both dark and light themes)
  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.90 : 0.84;
  ctx.fillRect(barX, barY, barW, barH);
  ctx.globalAlpha = 1;

  var borderCol = b.phase === 2
    ? (pal.red || pal.brightRed)
    : Mechanics.palColor(pal, b.colorKey);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);

  // Top text row: Boss Name (left) + Phase/Shield status (right)
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "left";
  ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
  ctx.fillText(b.name, barX + 5, barY + 8.5);

  var statusText = b.shieldActive
    ? "SHIELD 65%"
    : (b.phase === 2 ? "OVERDRIVE" : "PHASE 1");
  var statusCol = b.shieldActive
    ? (pal.isLight ? pal.cyan : pal.brightCyan)
    : (b.phase === 2 ? (pal.isLight ? pal.red : pal.brightRed) : pal.muted);
  ctx.textAlign = "right";
  ctx.fillStyle = statusCol;
  ctx.fillText(statusText, barX + barW - 5, barY + 8.5);

  // Bottom row: Part pips (left) + Segmented HP bar with 50% Phase 2 tick (right)
  var pipSize = 5;
  var pipGap = 3;
  var partCount = b.parts.length;
  var pipsW = partCount > 0 ? (partCount * (pipSize + pipGap) + 4) : 0;
  var pipY = barY + 12.5;
  for (var i = 0; i < partCount; i++) {
    var pt = b.parts[i];
    var px = barX + 5 + i * (pipSize + pipGap);
    if (pt.hp > 0 && !pt.destroyed) {
      ctx.fillStyle = pal.isLight ? (pal.orange || pal.accent) : pal.brightYellow;
      ctx.fillRect(px, pipY, pipSize, pipSize);
    } else {
      ctx.strokeStyle = pal.muted;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, pipY + 0.5, pipSize - 1, pipSize - 1);
    }
  }

  var hpX = barX + 5 + pipsW;
  var hpY = barY + 12.5;
  var hpW = Math.max(40, barW - 10 - pipsW);
  var hpH = 5;
  var hpRatio = _clamp(b.hp / Math.max(1, b.maxHp), 0, 1);

  // Trough
  ctx.fillStyle = pal.isLight ? pal.lightBg : pal.darkBg;
  ctx.fillRect(hpX, hpY, hpW, hpH);

  // Segmented fill (10 segments)
  var fillW = Math.round(hpW * hpRatio);
  var hpCol = b.phase === 2
    ? (pal.isLight ? pal.red : pal.brightRed)
    : Mechanics.palColor(pal, b.colorKey);
  if (fillW > 0) {
    ctx.fillStyle = hpCol;
    ctx.fillRect(hpX, hpY, fillW, hpH);
  }

  // Segment divider notches
  var segs = 10;
  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
  for (var s = 1; s < segs; s++) {
    var sx = hpX + Math.round((hpW * s) / segs);
    if (s === 5) continue; // Reserved for prominent 50% Phase 2 tick
    ctx.fillRect(sx, hpY, 1, hpH);
  }

  // Prominent 50% Phase 2 tick mark
  var midX = hpX + Math.round(hpW * 0.5);
  ctx.fillStyle = pal.isLight ? pal.fg : pal.brightYellow;
  ctx.fillRect(midX, hpY - 1.5, 1.5, hpH + 3);

  ctx.textAlign = "left";
  ctx.restore();
}
