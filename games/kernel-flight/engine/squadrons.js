.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL FLIGHT 2.0 — Squadrons, Chained O-Maze Warp Rings, Pickups & Enemy Fire
// Pure theme-adaptive Canvas2D (zero hardcoded colors, basic path/arc/rect primitives,
// strictly seeded via state.rng).
// =============================================================================

var MAX_ACTIVE_OBJECTS = 28;
var PICKUP_RADIUS = 0.35;
var UPGRADE_MIN_INTERVAL = 18.0;
var FIRST_UPGRADE_MIN_TIME = 12.0;

var ENEMY_SPECS = {
  scout: {
    name: "INTERCEPTOR",
    hp: 1,
    score: 180,
    color: "brightRed",
    accent: "orange",
    hitR: 0.22,
    bodyR: 0.16,
    canFire: false
  },
  clock: {
    name: "CHRONO STRIKER",
    hp: 2,
    score: 280,
    color: "brightYellow",
    accent: "brightRed",
    hitR: 0.23,
    bodyR: 0.17,
    canFire: true,
    chargeDuration: 0.55,
    engageZ: 6.1
  },
  wing: {
    name: "V-WING ESCORT",
    hp: 2,
    score: 240,
    color: "brightMagenta",
    accent: "brightCyan",
    hitR: 0.24,
    bodyR: 0.18,
    canFire: false
  },
  pylon: {
    name: "RELAY DRONE",
    hp: 2,
    score: 260,
    color: "accent",
    accent: "brightYellow",
    hitR: 0.22,
    bodyR: 0.16,
    canFire: true,
    chargeDuration: 0.60,
    engageZ: 6.6
  },
  ace: {
    name: "DAEMON ACE",
    hp: 3,
    score: 420,
    color: "brightCyan",
    accent: "brightYellow",
    hitR: 0.25,
    bodyR: 0.18,
    canFire: true,
    chargeDuration: 0.54,
    engageZ: 6.0
  }
};

// =============================================================================
// DETERMINISTIC RNG HELPERS (SEEDED VIA state.rng)
// =============================================================================

function _rngNext(state) {
  if (state && state.rng && typeof state.rng.next === "function") {
    return state.rng.next();
  }
  state._fallbackRng = ((state._fallbackRng || 1337) * 1664525 + 1013904223) >>> 0;
  return state._fallbackRng / 4294967296;
}

function _rngRange(state, lo, hi) {
  if (state && state.rng && typeof state.rng.range === "function") {
    return state.rng.range(lo, hi);
  }
  return lo + _rngNext(state) * (hi - lo);
}

function _rngInt(state, lo, hi) {
  if (state && state.rng && typeof state.rng.int === "function") {
    return state.rng.int(lo, hi);
  }
  return lo + Math.floor(_rngNext(state) * (hi - lo + 1));
}

function _dist2D(ax, ay, bx, by) {
  var dx = ax - bx;
  var dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function _aliveObjectCount(state) {
  var c = 0;
  for (var i = 0; i < state.objects.length; i++) {
    if (state.objects[i].alive) c++;
  }
  return c;
}

function _hasActiveUpgradePickup(state) {
  for (var i = 0; i < state.objects.length; i++) {
    var o = state.objects[i];
    if (o.alive && o.kind === "pickup" && o.pickupKind === "upgrade") return true;
  }
  return false;
}

// =============================================================================
// OBJECT FACTORIES
// =============================================================================

function _makeEnemy(state, kind, x, y, z, extra) {
  var spec = ENEMY_SPECS[kind] || ENEMY_SPECS.scout;
  var sec = state ? (state.sectorIdx || 0) : 0;
  var hpBonus = 0;
  if (sec >= 1 && (kind === "clock" || kind === "pylon" || kind === "wing")) hpBonus = 1;
  if (sec >= 2 && kind === "ace") hpBonus = 2;
  if (sec >= 2 && kind === "scout") hpBonus = 1;
  var totalHp = spec.hp + hpBonus;
  state._nextObjId = (state._nextObjId || 10) + 1;
  var obj = {
    id: state._nextObjId,
    kind: kind,
    x: Mechanics.clamp(x, -0.82, 0.82),
    y: Mechanics.clamp(y, -0.38, 0.34),
    z: z,
    hp: totalHp,
    maxHp: totalHp,
    hurtTimer: 0,
    phase: _rngRange(state, 0, Math.PI * 2),
    vx: 0,
    vy: 0,
    bank: 0,
    charging: false,
    chargeTimer: 0,
    fired: false,
    checked: false,
    grazed: false,
    alive: true
  };
  if (extra) {
    for (var k in extra) {
      if (extra.hasOwnProperty(k)) obj[k] = extra[k];
    }
  }
  return obj;
}

function _spawnRingChain(state, startZ) {
  state._nextChainId = (state._nextChainId || 0) + 1;
  var chainId = state._nextChainId;
  var z0 = startZ || 11.5;

  var x0 = _rngRange(state, -0.52, 0.52);
  var y0 = _rngRange(state, -0.24, 0.22);

  // Choose smooth lateral sweep direction that stays comfortably inside bounds
  var dirX = x0 > 0.18 ? -1 : (x0 < -0.18 ? 1 : (_rngNext(state) < 0.5 ? -1 : 1));
  var stepX = dirX * _rngRange(state, 0.16, 0.30);
  var stepY = _rngRange(state, -0.14, 0.14);

  // Guarantee Euclidean step <= 0.35 (strictly <= 0.36) for silky-smooth slalom flow
  var stepMag = Math.sqrt(stepX * stepX + stepY * stepY);
  if (stepMag > 0.34) {
    var scale = 0.34 / stepMag;
    stepX *= scale;
    stepY *= scale;
  }

  var pts = [];
  var cx = x0;
  var cy = y0;
  for (var i = 0; i < 3; i++) {
    pts.push({ x: cx, y: cy, z: z0 + i * 2.2 });
    var nx = Mechanics.clamp(cx + stepX, -0.64, 0.64);
    var ny = Mechanics.clamp(cy + stepY, -0.32, 0.28);
    // Slightly ease second curve step for an organic ribbon arc
    stepX *= 0.92;
    stepY *= 0.85;
    cx = nx;
    cy = ny;
  }

  for (var r = 0; r < 3; r++) {
    state.objects.push({
      kind: "ring",
      chainId: chainId,
      chainIdx: r + 1,
      chainTotal: 3,
      x: pts[r].x,
      y: pts[r].y,
      z: pts[r].z,
      phase: r * 0.9,
      checked: false,
      grazed: false,
      alive: true
    });
  }
  return pts;
}

function _spawnPickup(state, x, y, z, pickupKind) {
  var safeY = Mechanics.clamp(y, -0.34, 0.30);
  var obj = {
    kind: "pickup",
    pickupKind: pickupKind,
    x: Mechanics.clamp(x, -0.68, 0.68),
    y: safeY,
    baseY: safeY,
    z: Math.max(z, 3.2),
    spin: _rngRange(state, 0, Math.PI * 2),
    phase: _rngRange(state, 0, Math.PI * 2),
    checked: false,
    alive: true
  };
  state.objects.push(obj);
  return obj;
}

// =============================================================================
// ENCOUNTER & ESCORT SPAWNERS
// =============================================================================

function spawnEncounter(state) {
  if (!state || !state.objects) return;
  if (_aliveObjectCount(state) >= MAX_ACTIVE_OBJECTS - 4) return;

  state.encounterCount = (state.encounterCount || 0) + 1;
  var count = state.encounterCount;
  var sectorIdx = state.sectorIdx || 0;

  // Pick varied, fair encounter pattern (0..4) without immediate repeats
  var pattern;
  if (count === 1) {
    // Opening encounter teaches chained O-Maze Warp Ring flow cleanly
    pattern = 0;
  } else if (count === 2) {
    pattern = 1;
  } else if (count === 3 && sectorIdx === 0) {
    // Gentle 3rd encounter in Sector 1 before overhead arches / aces enter
    pattern = 2;
  } else {
    var pool = [0, 1, 2, 3, 4];
    var pick = pool[_rngInt(state, 0, pool.length - 1)];
    if (pick === state._lastEncounterPattern) {
      pick = (pick + 1 + _rngInt(state, 0, 2)) % 5;
    }
    pattern = pick;
  }
  state._lastEncounterPattern = pattern;

  if (pattern === 0) {
    // 1. Ring Chain Slalom: 3 chained O-Maze rings + 1 flank scout safely offset
    var pts = _spawnRingChain(state, 11.5);
    var flankSide = pts[1].x >= 0 ? -1 : 1;
    var flankX = Mechanics.clamp(flankSide * _rngRange(state, 0.45, 0.72), -0.78, 0.78);
    state.objects.push(_makeEnemy(state, "scout", flankX, _rngRange(state, -0.22, 0.16), 13.0));
  } else if (pattern === 1) {
    // 2. Scout V-Squadron: 3 scouts in crisp V-wave + 1 Chrono Striker trailing
    var leadX = _rngRange(state, -0.32, 0.32);
    var leadY = _rngRange(state, -0.18, 0.12);
    state.objects.push(_makeEnemy(state, "scout", leadX, leadY, 11.5));
    state.objects.push(_makeEnemy(state, "scout", leadX - 0.34, leadY + 0.08, 12.4));
    state.objects.push(_makeEnemy(state, "scout", leadX + 0.34, leadY + 0.08, 12.4));
    var clkX = Mechanics.clamp(-leadX * 0.7 + _rngRange(state, -0.18, 0.18), -0.62, 0.62);
    state.objects.push(_makeEnemy(state, "clock", clkX, _rngRange(state, -0.24, 0.08), 13.8));
  } else if (pattern === 2) {
    // 3. Flank Monolith Corridor: 1-2 outer towers ALWAYS leaving >= 0.75 navigable gap
    var twoTowers = _rngNext(state) < 0.62;
    var gapCenterX = 0;
    if (twoTowers) {
      var leftX = -_rngRange(state, 0.64, 0.82);
      var rightX = _rngRange(state, 0.64, 0.82);
      // Center-to-center >= 1.28 -> clear gap after tower widths (~0.32 total) >= 0.96 (> 0.75!)
      state.objects.push({ kind: "tower", x: leftX, y: 0.38, topY: -0.16, z: 11.8, checked: false, grazed: false, alive: true });
      state.objects.push({ kind: "tower", x: rightX, y: 0.38, topY: -0.16, z: 11.8, checked: false, grazed: false, alive: true });
      gapCenterX = (leftX + rightX) * 0.5;
    } else {
      var side = _rngNext(state) < 0.5 ? -1 : 1;
      var tx = side * _rngRange(state, 0.56, 0.78);
      state.objects.push({ kind: "tower", x: tx, y: 0.38, topY: -0.16, z: 11.8, checked: false, grazed: false, alive: true });
      gapCenterX = -side * 0.24;
    }

    if (_rngNext(state) < 0.50) {
      // Center reward warp ring cleanly framed in the open corridor
      state.objects.push({
        kind: "ring",
        chainId: 0,
        chainIdx: 1,
        chainTotal: 1,
        x: Mechanics.clamp(gapCenterX, -0.35, 0.35),
        y: _rngRange(state, -0.14, 0.14),
        z: 13.0,
        phase: 0,
        checked: false,
        grazed: false,
        alive: true
      });
    } else {
      // Banking V-Wing flank pair sweeping diagonally through corridor
      var sweepDir = _rngNext(state) < 0.5 ? 1 : -1;
      state.objects.push(_makeEnemy(state, "wing", -sweepDir * 0.56, -0.18, 12.8, {
        vx: sweepDir * 0.26,
        vy: 0.06
      }));
      state.objects.push(_makeEnemy(state, "wing", sweepDir * 0.56, 0.10, 13.6, {
        vx: -sweepDir * 0.26,
        vy: -0.05
      }));
    }
  } else if (pattern === 3) {
    // 4. Overhead Arch Gate: visual crossbar bottom & hitbox strictly aligned at clearY = -0.18
    var archX = _rngRange(state, -0.14, 0.14);
    state.objects.push({
      kind: "arch",
      x: archX,
      y: -0.18,
      clearY: -0.18,
      halfSpan: 0.72,
      halfW: 0.72,
      z: 11.8,
      checked: false,
      grazed: false,
      alive: true
    });
    // Place a Relay Pylon or Scout cleanly in the fly-under corridor below
    var subKind = _rngNext(state) < 0.58 ? "pylon" : "scout";
    var subX = Mechanics.clamp(archX + _rngRange(state, -0.32, 0.32), -0.58, 0.58);
    state.objects.push(_makeEnemy(state, subKind, subX, _rngRange(state, 0.06, 0.22), 13.1));
  } else {
    // 5. Sector 1+ Ace Intercept (ace + 2 wing escorts); Sector 0 deploys Relay Pylon + 2 V-Wings
    if (sectorIdx >= 1) {
      var aceX = _rngRange(state, -0.30, 0.30);
      var aceY = _rngRange(state, -0.18, 0.08);
      state.objects.push(_makeEnemy(state, "ace", aceX, aceY, 11.8));
      state.objects.push(_makeEnemy(state, "wing", aceX - 0.44, aceY + 0.10, 12.7, { vx: 0.18, vy: -0.04 }));
      state.objects.push(_makeEnemy(state, "wing", aceX + 0.44, aceY + 0.10, 12.7, { vx: -0.18, vy: -0.04 }));
    } else {
      var pyX = _rngRange(state, -0.24, 0.24);
      state.objects.push(_makeEnemy(state, "pylon", pyX, _rngRange(state, -0.10, 0.12), 11.8));
      state.objects.push(_makeEnemy(state, "wing", -0.58, -0.16, 12.7, { vx: 0.24, vy: 0.05 }));
      state.objects.push(_makeEnemy(state, "wing", 0.58, 0.08, 13.2, { vx: -0.24, vy: -0.05 }));
    }
  }
}

function spawnBossEscorts(state, x, y, z, count) {
  var spawned = [];
  if (!state || !state.objects) return spawned;
  if (_aliveObjectCount(state) >= MAX_ACTIVE_OBJECTS - 2) return spawned;

  // Cap active boss-deployed scouts so the arena stays readable
  var activeEscorts = 0;
  for (var i = 0; i < state.objects.length; i++) {
    if (state.objects[i].alive && state.objects[i].fromBoss) activeEscorts++;
  }
  var maxNew = Math.max(0, 4 - activeEscorts);
  var n = Math.min(maxNew, Math.max(1, Math.min(2, count || 1)));
  var baseZ = Math.max(z || 7.2, 5.2);
  var baseX = Mechanics.clamp(x || 0, -0.60, 0.60);
  var baseY = Mechanics.clamp(y || -0.06, -0.32, 0.26);

  for (var k = 0; k < n; k++) {
    var offset = n === 1 ? 0 : (k === 0 ? -0.34 : 0.34);
    var escort = _makeEnemy(state, "scout", baseX + offset, baseY + (k === 0 ? 0.04 : -0.04), baseZ + k * 0.45, {
      fromBoss: true
    });
    state.objects.push(escort);
    spawned.push(escort);
  }
  return spawned;
}

// =============================================================================
// ENEMY DAMAGE & PICKUP DROPS
// =============================================================================

function _pickUtilityPickup(state) {
  var shield = state.shield !== undefined ? state.shield : 100;
  var missiles = (state.jet && state.jet.missiles !== undefined) ? state.jet.missiles : 0;
  if (shield < 68 && _rngNext(state) < 0.65) return "shield";
  if (missiles < 3 && _rngNext(state) < 0.60) return "missile";
  return _rngNext(state) < 0.50 ? "shield" : "missile";
}

function _maybeDropPickup(state, obj) {
  var jet = state.jet || {};
  var weaponLv = jet.weaponLv || 1;
  var needUpgrade = weaponLv < Mechanics.MAX_WEAPON_LV && !_hasActiveUpgradePickup(state);
  var now = state.time || 0;
  var lastUp = state.lastUpgradeDropTime;
  var upgradeCooldownReady = (lastUp === undefined || lastUp === null)
    ? true
    : ((now - lastUp) >= UPGRADE_MIN_INTERVAL);

  if (obj.kind === "ace") {
    // Daemon Ace ALWAYS drops a pickup: upgrade if weaponLv < 3 (respecting 18s pacing once dropped), else shield/missile
    if (needUpgrade && upgradeCooldownReady) {
      state.lastUpgradeDropTime = now;
      _spawnPickup(state, obj.x, obj.y, obj.z, "upgrade");
    } else {
      _spawnPickup(state, obj.x, obj.y, obj.z, _pickUtilityPickup(state));
    }
    return;
  }

  if (obj.kind === "clock" || obj.kind === "wing" || obj.kind === "pylon") {
    // Pace upgrade drops so LV2 arrives around mid-Sector 1 / early Sector 2, LV3 around Sector 2-3
    var firstWindowReady = (lastUp === undefined || lastUp === null)
      ? (now >= FIRST_UPGRADE_MIN_TIME)
      : ((now - lastUp) >= UPGRADE_MIN_INTERVAL);
    if (needUpgrade && firstWindowReady) {
      var overdue = (lastUp === undefined || lastUp === null)
        ? (now >= FIRST_UPGRADE_MIN_TIME + 7.0)
        : ((now - lastUp) >= UPGRADE_MIN_INTERVAL + 7.0);
      if (overdue || _rngNext(state) < 0.45) {
        state.lastUpgradeDropTime = now;
        _spawnPickup(state, obj.x, obj.y, obj.z, "upgrade");
        return;
      }
    }

    // Small chance for shield or missile supply drop
    var dropChance = obj.kind === "clock" ? 0.24 : (obj.kind === "pylon" ? 0.18 : 0.14);
    if (_rngNext(state) < dropChance) {
      _spawnPickup(state, obj.x, obj.y, obj.z, _pickUtilityPickup(state));
    }
  }
}

function damageObject(state, obj, dmg) {
  if (!state || !obj || !obj.alive) return false;
  var spec = ENEMY_SPECS[obj.kind];
  if (!spec) return false;

  if (obj.hp === undefined) obj.hp = spec.hp;
  obj.hp -= (dmg || 1);
  obj.hurtTimer = 0.11;

  if (obj.hp <= 0) {
    obj.alive = false;
    Mechanics.registerKillScore(state, spec.score, obj.x, obj.y, obj.z, spec.name, spec.color);
    Mechanics.triggerHitstop(state, obj.kind === "ace" ? 0.045 : 0.025);
    if (obj.kind === "ace") {
      var pos = Mechanics.worldToEffectOffset(obj.x, obj.y, obj.z, state.jet);
      Mechanics.spawnShockwave(state, pos.ex, pos.ey, 42, "brightCyan");
    }
    _maybeDropPickup(state, obj);
    return true;
  }

  // Non-lethal hit feedback
  var hpos = Mechanics.worldToEffectOffset(obj.x, obj.y, obj.z, state.jet);
  Mechanics.spawnBurst(state, hpos.ex, hpos.ey, "brightFg", 5);
  Mechanics.emitSfx(state, "bosshit");
  return false;
}

function getTargetObjects(state) {
  var out = [];
  if (!state || !state.objects) return out;
  for (var i = 0; i < state.objects.length; i++) {
    var o = state.objects[i];
    if (o.alive && ENEMY_SPECS[o.kind] && o.z > Mechanics.JET_Z && o.z < Mechanics.MAX_Z + 2.5) {
      out.push(o);
    }
  }
  return out;
}

// =============================================================================
// SIMULATION: WORLD OBJECTS & ENEMY SHOTS
// =============================================================================

function _fireAimedOrb(state, obj, colorKey, leadFactor, speedScale, radius) {
  var sec = (state.sectorIdx || 0) % 4;
  var loop = state.loopCount || 0;
  var baseVz = Mechanics.BALANCE.enemyShotSpeed[sec] + Math.min(1.6, loop * 0.6);
  var vz = baseVz * (speedScale || 1.0);
  var tof = Math.max(0.45, (obj.z - Mechanics.JET_Z) / vz);
  var jet = state.jet;
  var vx = Mechanics.clamp(((jet.x - obj.x) / tof) * (leadFactor || 0.76), -0.62, 0.62);
  var vy = Mechanics.clamp(((jet.y - obj.y) / tof) * (leadFactor || 0.72), -0.46, 0.46);
  return Mechanics.fireEnemyShot(state, obj.x, obj.y, obj.z, vx, vy, {
    vz: vz,
    r: radius || 0.12,
    color: colorKey || "brightYellow",
    fromBoss: false
  });
}

function updateWorldObjects(state, dt, onPickup) {
  if (!state || !state.jet) return;
  var j = state.jet;
  var B = Mechanics.BALANCE;
  var baseDz = (state.speed || 1.0) * 4.0 * dt;

  // 1. Update 3D world objects
  for (var i = state.objects.length - 1; i >= 0; i--) {
    var o = state.objects[i];
    if (!o.alive) {
      state.objects.splice(i, 1);
      continue;
    }

    if (o.hurtTimer > 0) o.hurtTimer = Math.max(0, o.hurtTimer - dt);

    // Archetype kinematics & firing
    if (o.kind === "ring") {
      o.z -= baseDz;
      o.phase = (o.phase || 0) + dt * 3.0;
    } else if (o.kind === "pickup") {
      o.z -= baseDz * 0.76;
      o.spin = (o.spin || 0) + dt * 3.8;
      o.phase = (o.phase || 0) + dt * 4.0;
      if (o.baseY === undefined) o.baseY = o.y;
      o.y = Mechanics.clamp(o.baseY + Math.sin(o.phase) * 0.035, -0.38, 0.34);
    } else if (o.kind === "tower" || o.kind === "arch") {
      o.z -= baseDz;
    } else if (o.kind === "scout") {
      o.z -= baseDz * 1.04;
      o.x = Mechanics.clamp(o.x + Math.cos(state.time * 2.3 + (o.phase || 0)) * 0.28 * dt, -0.84, 0.84);
      o.y = Mechanics.clamp(o.y + Math.sin(state.time * 1.7 + (o.phase || 0)) * 0.10 * dt, -0.40, 0.36);
    } else if (o.kind === "clock") {
      var clockSpec = ENEMY_SPECS.clock;
      if (!o.fired && o.z <= clockSpec.engageZ && o.z >= B.pointBlankSealZ + 0.5) {
        // Slows briefly at mid-range, shows 0.55s charge ring telegraph, then fires 1 aimed orb
        o.z -= baseDz * 0.30;
        o.charging = true;
        o.chargeTimer = (o.chargeTimer || 0) + dt;
        if (o.chargeTimer >= clockSpec.chargeDuration) {
          var isEarlyS1 = ((state.sectorIdx || 0) === 0 && (state.time || 0) < 15.0);
          _fireAimedOrb(state, o, "brightYellow", isEarlyS1 ? 0.70 : 0.82, isEarlyS1 ? 0.92 : 1.0, 0.125);
          if ((state.sectorIdx || 0) >= 1) {
            // Sector 2+ Chrono Striker fires a second angled plasma flank orb
            var secF = (state.sectorIdx || 0) % 4;
            var vz2 = Mechanics.BALANCE.enemyShotSpeed[secF] * 0.96;
            var tof2 = Math.max(0.45, (o.z - Mechanics.JET_Z) / vz2);
            var vx2 = Mechanics.clamp(((j.x - o.x) / tof2) * 0.80 + (o.x >= 0 ? -0.22 : 0.22), -0.72, 0.72);
            var vy2 = Mechanics.clamp(((j.y - o.y) / tof2) * 0.74, -0.48, 0.48);
            Mechanics.fireEnemyShot(state, o.x, o.y, o.z, vx2, vy2, {
              vz: vz2, r: 0.12, color: "brightRed", fromBoss: false
            });
          }
          o.fired = true;
          o.charging = false;
          o.chargeTimer = 0;
        }
      } else {
        o.charging = false;
        o.z -= baseDz * 0.96;
      }
    } else if (o.kind === "wing") {
      o.z -= baseDz * 1.08;
      o.x = Mechanics.clamp(o.x + (o.vx || 0) * dt, -0.84, 0.84);
      o.y = Mechanics.clamp(o.y + (o.vy || 0) * dt, -0.38, 0.36);
      if (Math.abs(o.x) >= 0.83 && o.vx) o.vx = -o.vx * 0.75;
      o.bank = -(o.vx || 0) * 1.65;
    } else if (o.kind === "pylon") {
      var pylonSpec = ENEMY_SPECS.pylon;
      o.y = Mechanics.clamp(o.y + Math.sin(state.time * 2.4 + (o.phase || 0)) * 0.05 * dt, -0.32, 0.32);
      if (!o.fired && o.z <= pylonSpec.engageZ && o.z >= B.pointBlankSealZ + 0.6) {
        o.z -= baseDz * 0.44;
        o.charging = true;
        o.chargeTimer = (o.chargeTimer || 0) + dt;
        if (o.chargeTimer >= pylonSpec.chargeDuration) {
          // Fires slow center-drifting orb (and an aimed companion orb in Sector 3+)
          _fireAimedOrb(state, o, "accent", 0.42, 0.82, 0.13);
          if ((state.sectorIdx || 0) >= 2) {
            _fireAimedOrb(state, o, "brightCyan", 0.82, 1.0, 0.12);
          }
          o.fired = true;
          o.charging = false;
          o.chargeTimer = 0;
        }
      } else {
        o.charging = false;
        o.z -= baseDz * 0.88;
      }
    } else if (o.kind === "ace") {
      var aceSpec = ENEMY_SPECS.ace;
      var trackVx = Mechanics.clamp((j.x - o.x) * 1.35, -0.56, 0.56);
      var trackVy = Mechanics.clamp(((j.y - 0.04) - o.y) * 0.75, -0.26, 0.26);
      o.x = Mechanics.clamp(o.x + trackVx * dt, -0.82, 0.82);
      o.y = Mechanics.clamp(o.y + trackVy * dt, -0.38, 0.34);
      o.bank = -trackVx * 0.90;
      if (!o.fired && o.z <= aceSpec.engageZ && o.z >= B.pointBlankSealZ + 0.65) {
        o.z -= baseDz * 0.42;
        o.charging = true;
        o.chargeTimer = (o.chargeTimer || 0) + dt;
        if (o.chargeTimer >= aceSpec.chargeDuration) {
          _fireAimedOrb(state, o, "brightCyan", 0.86, 1.08, 0.125);
          // Daemon Ace fires a twin wing-tip burst in Sector 2+ (tri-burst in Sector 3+)
          var aSec = (state.sectorIdx || 0) % 4;
          var aVz = Mechanics.BALANCE.enemyShotSpeed[aSec] * 1.02;
          var aTof = Math.max(0.45, (o.z - Mechanics.JET_Z) / aVz);
          var aBaseVx = Mechanics.clamp(((j.x - o.x) / aTof) * 0.82, -0.68, 0.68);
          var aBaseVy = Mechanics.clamp(((j.y - o.y) / aTof) * 0.78, -0.48, 0.48);
          Mechanics.fireEnemyShot(state, o.x - 0.14, o.y, o.z, aBaseVx - 0.22, aBaseVy, {
            vz: aVz, r: 0.12, color: "brightYellow", fromBoss: false
          });
          if (aSec >= 2) {
            Mechanics.fireEnemyShot(state, o.x + 0.14, o.y, o.z, aBaseVx + 0.22, aBaseVy, {
              vz: aVz, r: 0.12, color: "brightYellow", fromBoss: false
            });
          }
          o.fired = true;
          o.charging = false;
          o.chargeTimer = 0;
        }
      } else {
        o.charging = false;
        o.z -= baseDz * 1.02;
      }
    } else {
      o.z -= baseDz;
    }

    // Jet plane interactions
    if (o.kind === "ring") {
      if (o.z <= 1.22 && o.z >= 0.72 && !o.checked) {
        var rDist = _dist2D(o.x, o.y, j.x, j.y);
        if (rDist < B.ringHitRadius) {
          o.checked = true;
          o.alive = false;
          Mechanics.registerRingClear(state, rDist < B.ringPerfectRadius, o.chainIdx || 1, o.chainTotal || 1);
        }
      }
    } else if (o.kind === "pickup") {
      if (o.z <= 1.26 && o.z >= 0.68 && !o.checked) {
        var pDist = _dist2D(o.x, o.y, j.x, j.y);
        if (pDist < PICKUP_RADIUS) {
          o.checked = true;
          o.alive = false;
          var pCol = o.pickupKind === "upgrade" ? "brightYellow" : (o.pickupKind === "shield" ? "brightGreen" : "brightMagenta");
          Mechanics.spawnBurst(state, 0, 14, pCol, 14);
          Mechanics.spawnShockwave(state, 0, 14, 38, pCol);
          if (typeof onPickup === "function") {
            onPickup(o.pickupKind, o);
          }
        }
      }
    } else if (o.kind === "tower") {
      if (o.z <= 1.22 && o.z >= 0.72) {
        var tdx = Math.abs(o.x - j.x);
        var topY = o.topY !== undefined ? o.topY : -0.16;
        var inTower = tdx < (B.jetHitRadius + 0.06) && j.y > topY;
        if (inTower && !o.checked) {
          o.checked = true;
          if (j.invuln <= 0) {
            Mechanics.applyJetDamage(state, B.collisionDamage, "tower");
          }
        } else if (!o.grazed && o.z <= 1.06 && tdx < (B.grazeRadius + 0.08) && j.y > topY - 0.10) {
          o.grazed = true;
          Mechanics.registerGraze(state, o.x, j.y, o.z, false);
        }
      }
    } else if (o.kind === "arch") {
      if (o.z <= 1.22 && o.z >= 0.72) {
        var clearY = o.clearY !== undefined ? o.clearY : -0.18;
        var halfW = o.halfW !== undefined ? o.halfW : 0.72;
        var inSpan = Math.abs(j.x - o.x) < halfW;
        if (inSpan && j.y <= clearY && !o.checked) {
          o.checked = true;
          if (j.invuln <= 0) {
            Mechanics.applyJetDamage(state, B.collisionDamage, "arch");
          }
        } else if (!o.grazed && o.z <= 1.06 && inSpan && j.y > clearY && j.y < clearY + 0.16) {
          o.grazed = true;
          Mechanics.registerGraze(state, j.x, o.y, o.z, false);
        }
      }
    } else if (ENEMY_SPECS[o.kind]) {
      if (o.z <= 1.22 && o.z >= 0.72) {
        var eDist = _dist2D(o.x, o.y, j.x, j.y);
        var spec = ENEMY_SPECS[o.kind];
        var hitThresh = B.jetHitRadius + spec.bodyR * 0.45;
        if (eDist < hitThresh && !o.checked) {
          o.checked = true;
          if (j.invuln <= 0) {
            o.alive = false;
            Mechanics.applyJetDamage(state, B.collisionDamage, o.kind);
          } else if (j.barrelTimer > 0 && !o.grazed) {
            o.grazed = true;
            Mechanics.registerGraze(state, o.x, o.y, o.z, false);
          }
        } else if (!o.grazed && o.z <= 1.06 && eDist < B.grazeRadius + 0.05) {
          o.grazed = true;
          Mechanics.registerGraze(state, o.x, o.y, o.z, false);
        }
      }
    }

    if (!o.alive || o.z < Mechanics.MIN_Z) {
      state.objects.splice(i, 1);
    }
  }

  // 2. Update 3D enemy plasma shots
  if (!state.enemyShots) return;
  for (var si = state.enemyShots.length - 1; si >= 0; si--) {
    if (si >= state.enemyShots.length) continue;
    var s = state.enemyShots[si];
    if (!s || !s.alive) {
      state.enemyShots.splice(si, 1);
      continue;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z -= s.vz * dt;

    if (s.z <= 1.24 && s.z >= 0.68) {
      var sDist = _dist2D(s.x, s.y, j.x, j.y);
      if (j.barrelTimer > 0 && sDist < B.deflectRadius) {
        // Barrel roll plasma deflection!
        Mechanics.registerGraze(state, s.x, s.y, s.z, true);
        s.alive = false;
        state.enemyShots.splice(si, 1);
        continue;
      } else if (j.invuln <= 0 && sDist < B.jetHitRadius + s.r * 0.5) {
        s.alive = false;
        state.enemyShots.splice(si, 1);
        Mechanics.applyJetDamage(state, B.shotDamage, s.fromBoss ? "boss_shot" : "enemy_shot");
        // applyJetDamage clears point-blank shots (< 2.8); clamp loop cursor safely
        if (si > state.enemyShots.length) si = state.enemyShots.length;
        continue;
      } else if (!s.grazed && sDist < B.grazeRadius) {
        s.grazed = true;
        Mechanics.registerGraze(state, s.x, s.y, s.z, false);
      }
    }

    if (s.z < Mechanics.MIN_Z || Math.abs(s.x) > 2.4 || Math.abs(s.y) > 1.8) {
      state.enemyShots.splice(si, 1);
    }
  }
}

// =============================================================================
// 2.5D VECTOR RENDERING (DARK & LIGHT THEME ADAPTIVE)
// =============================================================================

function _drawChainConnectors(ctx, rA, rB, cx, horizonY, shakeX, state, pal) {
  var steps = 3;
  var pStart = Mechanics.project3D(rA.x, rA.y, rA.z, cx, horizonY, state.jet, shakeX);
  var pEnd = Mechanics.project3D(rB.x, rB.y, rB.z, cx, horizonY, state.jet, shakeX);
  var dirAngle = Math.atan2(pEnd.sy - pStart.sy, pEnd.sx - pStart.sx);

  for (var k = 1; k <= steps; k++) {
    var t = k / (steps + 1);
    var mx = rA.x + (rB.x - rA.x) * t;
    var my = rA.y + (rB.y - rA.y) * t;
    var mz = rA.z + (rB.z - rA.z) * t;
    if (mz <= Mechanics.MIN_Z) continue;
    var mp = Mechanics.project3D(mx, my, mz, cx, horizonY, state.jet, shakeX);
    var pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(state.time * 7.5 - k * 1.35));
    var chevSz = Math.max(3.0, 9.0 * mp.sc);

    ctx.save();
    ctx.translate(mp.sx, mp.sy);
    ctx.rotate(dirAngle);

    if (pal.isLight) {
      ctx.globalAlpha = pulse * 0.45;
      ctx.strokeStyle = pal.darkerBg;
      ctx.lineWidth = Math.max(2.2, 3.0 * mp.sc);
      ctx.beginPath();
      ctx.moveTo(-chevSz * 0.65, -chevSz * 0.65);
      ctx.lineTo(chevSz * 0.55, 0);
      ctx.lineTo(-chevSz * 0.65, chevSz * 0.65);
      ctx.stroke();
    }

    ctx.globalAlpha = pulse * (pal.isLight ? 0.90 : 0.72);
    ctx.strokeStyle = (k % 2 === 0) ? pal.accent : pal.brightCyan;
    ctx.lineWidth = Math.max(1.1, 1.8 * mp.sc);
    ctx.beginPath();
    ctx.moveTo(-chevSz * 0.65, -chevSz * 0.65);
    ctx.lineTo(chevSz * 0.55, 0);
    ctx.lineTo(-chevSz * 0.65, chevSz * 0.65);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function _renderRing(ctx, o, p, depthFade, state, pal) {
  var rSz = 36 * p.sc;
  var rh = rSz * 0.78;
  var aligned = _dist2D(o.x, o.y, state.jet.x, state.jet.y) < Mechanics.BALANCE.ringHitRadius;
  var outerCol = aligned ? pal.brightGreen : pal.brightCyan;

  if (pal.isLight) {
    ctx.globalAlpha = depthFade * 0.48;
    ctx.strokeStyle = pal.darkerBg;
    ctx.lineWidth = Math.max(2.8, 4.6 * p.sc);
    ctx.strokeRect(p.sx - rSz, p.sy - rh, rSz * 2, rh * 2);
  }

  // Outer O-Maze frame
  ctx.globalAlpha = depthFade;
  ctx.strokeStyle = outerCol;
  ctx.lineWidth = Math.max(1.5, 3.0 * p.sc);
  ctx.strokeRect(p.sx - rSz, p.sy - rh, rSz * 2, rh * 2);

  // Inner nested O-Maze frame
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.0, 1.6 * p.sc);
  ctx.strokeRect(p.sx - rSz * 0.72, p.sy - rh * 0.72, rSz * 1.44, rh * 1.44);

  // Innermost bullseye pip brackets
  var inSz = rSz * 0.34;
  var inH = rh * 0.34;
  ctx.globalAlpha = depthFade * (aligned ? 0.95 : 0.55);
  ctx.strokeStyle = aligned ? pal.brightYellow : pal.brightCyan;
  ctx.lineWidth = Math.max(0.9, 1.2 * p.sc);
  ctx.strokeRect(p.sx - inSz, p.sy - inH, inSz * 2, inH * 2);

  // Chain progress pips along top bar (for 3-ring slalom ribbons)
  if (o.chainTotal > 1) {
    var pipSz = Math.max(1.5, 3.2 * p.sc);
    var spacing = pipSz * 2.4;
    var startX = p.sx - ((o.chainTotal - 1) * spacing) * 0.5;
    var pipY = p.sy - rh - pipSz * 2.2;
    ctx.globalAlpha = depthFade;
    for (var pi = 1; pi <= o.chainTotal; pi++) {
      ctx.fillStyle = pi === o.chainIdx ? pal.brightYellow : (pi < o.chainIdx ? pal.brightCyan : pal.muted);
      ctx.fillRect(startX + (pi - 1) * spacing - pipSz * 0.5, pipY, pipSz, pipSz);
    }
  }
}

function _renderChargeTelegraph(ctx, p, baseR, o, state, pal, colorKey) {
  if (!o.charging) return;
  var spec = ENEMY_SPECS[o.kind];
  var dur = (spec && spec.chargeDuration) ? spec.chargeDuration : 0.55;
  var frac = Mechanics.clamp((o.chargeTimer || 0) / dur, 0, 1);
  var ringR = baseR * (2.45 - frac * 1.38);
  var col = (Math.floor(state.time * 24) % 2 === 0) ? Mechanics.palColor(pal, colorKey) : pal.brightRed;

  if (pal.isLight) {
    ctx.globalAlpha = 0.45 + frac * 0.40;
    ctx.strokeStyle = pal.darkerBg;
    ctx.lineWidth = Math.max(2.4, 3.2 * p.sc);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.55 + frac * 0.45;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(1.2, 2.0 * p.sc);
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Four contracting cardinal sight ticks
  var tickOut = ringR + Math.max(2.5, 5.0 * p.sc);
  var tickIn = Math.max(baseR * 0.55, ringR - Math.max(2.0, 4.0 * p.sc));
  ctx.beginPath();
  ctx.moveTo(p.sx - tickOut, p.sy); ctx.lineTo(p.sx - tickIn, p.sy);
  ctx.moveTo(p.sx + tickIn, p.sy);  ctx.lineTo(p.sx + tickOut, p.sy);
  ctx.moveTo(p.sx, p.sy - tickOut); ctx.lineTo(p.sx, p.sy - tickIn);
  ctx.moveTo(p.sx, p.sy + tickIn);  ctx.lineTo(p.sx, p.sy + tickOut);
  ctx.stroke();

  // Bright charging core buildup
  ctx.fillStyle = pal.brightFg;
  ctx.globalAlpha = 0.35 + frac * 0.65;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, Math.max(1.5, baseR * (0.20 + frac * 0.32)), 0, Math.PI * 2);
  ctx.fill();
}

function _renderHpPips(ctx, p, sz, o, pal, depthFade) {
  if (!o.maxHp || o.maxHp <= 1 || o.hp >= o.maxHp) return;
  var bw = Math.max(12, sz * 1.8);
  var bh = Math.max(2, 3 * p.sc);
  var bx = p.sx - bw * 0.5;
  var by = p.sy - sz * 1.15 - bh - 2;
  ctx.globalAlpha = depthFade;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(bx, by, Math.max(1, bw * (o.hp / o.maxHp)), bh);
}

function _renderEnemy(ctx, o, p, depthFade, state, pal) {
  var spec = ENEMY_SPECS[o.kind];
  if (!spec) return;
  var hurt = o.hurtTimer > 0;
  var bodyCol = hurt ? pal.brightFg : Mechanics.palColor(pal, spec.color);
  var accentCol = hurt ? pal.brightFg : Mechanics.palColor(pal, spec.accent);
  var outlineCol = pal.isLight ? pal.darkerBg : pal.brightFg;
  var sz = 16 * p.sc;

  ctx.globalAlpha = depthFade;

  if (o.kind === "scout") {
    // Interceptor Drone: sharp swept delta dart with twin forward prongs
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - sz * 0.72);
    ctx.lineTo(p.sx + sz * 1.15, p.sy + sz * 0.35);
    ctx.lineTo(p.sx + sz * 0.45, p.sy + sz * 0.18);
    ctx.lineTo(p.sx, p.sy + sz * 0.62);
    ctx.lineTo(p.sx - sz * 0.45, p.sy + sz * 0.18);
    ctx.lineTo(p.sx - sz * 1.15, p.sy + sz * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(0.9, 1.3 * p.sc);
    ctx.stroke();

    // Dark cockpit + twin glowing sensor eyes
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(p.sx - sz * 0.42, p.sy - sz * 0.16, sz * 0.84, sz * 0.42);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(p.sx - sz * 0.30, p.sy - sz * 0.05, sz * 0.22, sz * 0.20);
    ctx.fillRect(p.sx + sz * 0.08, p.sy - sz * 0.05, sz * 0.22, sz * 0.20);
  } else if (o.kind === "clock") {
    // Chrono Striker: circular retro chronometer with stabilizer fins & 0.55s charge ring
    var cs = 15 * p.sc;
    // Side stabilizer blades
    ctx.fillStyle = accentCol;
    ctx.beginPath();
    ctx.moveTo(p.sx - cs * 1.48, p.sy);
    ctx.lineTo(p.sx - cs * 0.85, p.sy - cs * 0.45);
    ctx.lineTo(p.sx - cs * 0.85, p.sy + cs * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.sx + cs * 1.48, p.sy);
    ctx.lineTo(p.sx + cs * 0.85, p.sy - cs * 0.45);
    ctx.lineTo(p.sx + cs * 0.85, p.sy + cs * 0.45);
    ctx.closePath();
    ctx.fill();

    // Outer chrono bezel
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, cs, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(1.0, 1.4 * p.sc);
    ctx.stroke();

    // Dark clock dial
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, cs * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Animated chrono hands (spin faster while charging!)
    var handSpd = o.charging ? 18.0 : 6.5;
    ctx.strokeStyle = o.charging ? pal.brightYellow : pal.brightRed;
    ctx.lineWidth = Math.max(1.0, 1.6 * p.sc);
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(p.sx, p.sy - cs * 0.54);
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(p.sx + Math.cos(state.time * handSpd) * cs * 0.52, p.sy + Math.sin(state.time * handSpd) * cs * 0.52);
    ctx.stroke();

    _renderChargeTelegraph(ctx, p, cs, o, state, pal, "brightYellow");
  } else if (o.kind === "wing") {
    // V-Wing Escort: wide-span banking flank fighter
    var ws = 17 * p.sc;
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(o.bank || 0);

    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(0, -ws * 0.48);
    ctx.lineTo(ws * 1.45, -ws * 0.25);
    ctx.lineTo(ws * 1.10, ws * 0.52);
    ctx.lineTo(ws * 0.34, ws * 0.14);
    ctx.lineTo(0, ws * 0.44);
    ctx.lineTo(-ws * 0.34, ws * 0.14);
    ctx.lineTo(-ws * 1.10, ws * 0.52);
    ctx.lineTo(-ws * 1.45, -ws * 0.25);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(0.9, 1.3 * p.sc);
    ctx.stroke();

    // Glowing cyan wing leading-edge trim & dark cockpit pod
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = Math.max(1.0, 1.6 * p.sc);
    ctx.beginPath();
    ctx.moveTo(-ws * 1.25, -ws * 0.18);
    ctx.lineTo(0, -ws * 0.34);
    ctx.lineTo(ws * 1.25, -ws * 0.18);
    ctx.stroke();

    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(-ws * 0.26, -ws * 0.18, ws * 0.52, ws * 0.38);
    ctx.fillStyle = accentCol;
    ctx.fillRect(-ws * 0.12, -ws * 0.08, ws * 0.24, ws * 0.16);
    ctx.restore();
  } else if (o.kind === "pylon") {
    // Relay Drone: tall vertical floating spire with energy brackets & emitter core
    var ps = 16 * p.sc;
    // Upper & lower spire blades
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - ps * 1.42);
    ctx.lineTo(p.sx + ps * 0.52, p.sy - ps * 0.25);
    ctx.lineTo(p.sx, p.sy + ps * 1.42);
    ctx.lineTo(p.sx - ps * 0.52, p.sy - ps * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(1.0, 1.4 * p.sc);
    ctx.stroke();

    // Floating side energy brackets
    var bOff = ps * (0.76 + 0.08 * Math.sin(state.time * 6 + (o.phase || 0)));
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = Math.max(1.0, 1.5 * p.sc);
    ctx.beginPath();
    ctx.moveTo(p.sx - bOff, p.sy - ps * 0.55);
    ctx.lineTo(p.sx - bOff - ps * 0.22, p.sy);
    ctx.lineTo(p.sx - bOff, p.sy + ps * 0.55);
    ctx.moveTo(p.sx + bOff, p.sy - ps * 0.55);
    ctx.lineTo(p.sx + bOff + ps * 0.22, p.sy);
    ctx.lineTo(p.sx + bOff, p.sy + ps * 0.55);
    ctx.stroke();

    // Dark core + glowing emitter eye
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, ps * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.charging ? pal.brightRed : accentCol;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, ps * 0.18, 0, Math.PI * 2);
    ctx.fill();

    _renderChargeTelegraph(ctx, p, ps * 0.9, o, state, pal, "accent");
  } else if (o.kind === "ace") {
    // Daemon Ace: sleek twin-fin elite interceptor with crown chevrons
    var as = 19 * p.sc;
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(o.bank || 0);

    // Forward-swept elite wings
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(0, -as * 0.88);
    ctx.lineTo(as * 0.36, -as * 0.18);
    ctx.lineTo(as * 1.42, -as * 0.42);
    ctx.lineTo(as * 1.05, as * 0.45);
    ctx.lineTo(as * 0.38, as * 0.28);
    ctx.lineTo(0, as * 0.65);
    ctx.lineTo(-as * 0.38, as * 0.28);
    ctx.lineTo(-as * 1.05, as * 0.45);
    ctx.lineTo(-as * 1.42, -as * 0.42);
    ctx.lineTo(-as * 0.36, -as * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(1.1, 1.5 * p.sc);
    ctx.stroke();

    // Twin tall vertical elite fins with gold tips
    ctx.fillStyle = accentCol;
    ctx.fillRect(-as * 0.54, -as * 0.78, as * 0.18, as * 0.76);
    ctx.fillRect(as * 0.36, -as * 0.78, as * 0.18, as * 0.76);

    // Dark armored nose & crimson ace visor
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.moveTo(0, -as * 0.55);
    ctx.lineTo(as * 0.28, as * 0.20);
    ctx.lineTo(-as * 0.28, as * 0.20);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(-as * 0.16, -as * 0.18, as * 0.32, as * 0.16);
    ctx.restore();

    _renderChargeTelegraph(ctx, p, as * 0.92, o, state, pal, "brightCyan");
  }

  _renderHpPips(ctx, p, sz, o, pal, depthFade);
}

function _renderPickup(ctx, o, p, depthFade, state, pal) {
  var sz = Math.max(6.5, 16 * p.sc);
  var outerCol = o.pickupKind === "upgrade"
    ? pal.brightYellow
    : (o.pickupKind === "shield" ? pal.brightGreen : pal.brightMagenta);
  var innerCol = o.pickupKind === "upgrade"
    ? pal.brightCyan
    : (o.pickupKind === "shield" ? pal.brightCyan : pal.brightYellow);
  var spin = o.spin || (state.time * 3.5);
  var pulse = 1.0 + 0.12 * Math.sin(state.time * 9 + (o.phase || 0));

  // Soft outer energy halo
  ctx.globalAlpha = depthFade * (pal.isLight ? 0.38 : 0.28);
  ctx.strokeStyle = outerCol;
  ctx.lineWidth = Math.max(1.2, 2.0 * p.sc);
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, sz * 1.32 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating outer diamond frame with dark backing for crisp light-theme contrast
  ctx.save();
  ctx.translate(p.sx, p.sy);
  ctx.rotate(spin * 0.45);
  ctx.globalAlpha = depthFade * 0.88;
  ctx.fillStyle = pal.darkerBg;
  ctx.beginPath();
  ctx.moveTo(0, -sz);
  ctx.lineTo(sz, 0);
  ctx.lineTo(0, sz);
  ctx.lineTo(-sz, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = outerCol;
  ctx.lineWidth = Math.max(1.4, 2.2 * p.sc);
  ctx.stroke();

  // Counter-rotating inner diamond
  ctx.rotate(-spin * 0.90);
  var isz = sz * 0.64;
  ctx.strokeStyle = innerCol;
  ctx.lineWidth = Math.max(1.0, 1.4 * p.sc);
  ctx.beginPath();
  ctx.moveTo(0, -isz);
  ctx.lineTo(isz, 0);
  ctx.lineTo(0, isz);
  ctx.lineTo(-isz, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Crisp center emblem
  ctx.globalAlpha = depthFade;
  ctx.fillStyle = outerCol;
  if (o.pickupKind === "upgrade") {
    // Upward double chevron (Vulcan LV+)
    ctx.strokeStyle = outerCol;
    ctx.lineWidth = Math.max(1.2, 1.8 * p.sc);
    ctx.beginPath();
    ctx.moveTo(p.sx - sz * 0.34, p.sy + sz * 0.04);
    ctx.lineTo(p.sx, p.sy - sz * 0.34);
    ctx.lineTo(p.sx + sz * 0.34, p.sy + sz * 0.04);
    ctx.moveTo(p.sx - sz * 0.28, p.sy + sz * 0.32);
    ctx.lineTo(p.sx, p.sy - sz * 0.02);
    ctx.lineTo(p.sx + sz * 0.28, p.sy + sz * 0.32);
    ctx.stroke();
  } else if (o.pickupKind === "shield") {
    // Crisp repair cross (+)
    var bar = Math.max(2, sz * 0.24);
    var arm = sz * 0.72;
    ctx.fillRect(p.sx - arm * 0.5, p.sy - bar * 0.5, arm, bar);
    ctx.fillRect(p.sx - bar * 0.5, p.sy - arm * 0.5, bar, arm);
  } else {
    // Missile dart silhouette
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - sz * 0.42);
    ctx.lineTo(p.sx + sz * 0.24, p.sy + sz * 0.08);
    ctx.lineTo(p.sx + sz * 0.34, p.sy + sz * 0.36);
    ctx.lineTo(p.sx, p.sy + sz * 0.22);
    ctx.lineTo(p.sx - sz * 0.34, p.sy + sz * 0.36);
    ctx.lineTo(p.sx - sz * 0.24, p.sy + sz * 0.08);
    ctx.closePath();
    ctx.fill();
  }
}

function _renderObstacleFallback(ctx, o, p, cx, horizonY, shakeX, state, pal) {
  if (o.kind === "tower") {
    var tw = 22 * p.sc;
    var th = 88 * p.sc;
    var baseP = Mechanics.project3D(o.x, 0.70, o.z, cx, horizonY, state.jet, shakeX);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(p.sx - tw * 0.5, baseP.sy - th, tw, th);
    ctx.strokeStyle = pal.brightMagenta;
    ctx.lineWidth = Math.max(1.0, 1.8 * p.sc);
    ctx.strokeRect(p.sx - tw * 0.5, baseP.sy - th, tw, th);
  } else if (o.kind === "arch") {
    var halfW = o.halfW !== undefined ? o.halfW : 0.78;
    var pL = Mechanics.project3D(o.x - halfW, o.y, o.z, cx, horizonY, state.jet, shakeX);
    var pR = Mechanics.project3D(o.x + halfW, o.y, o.z, cx, horizonY, state.jet, shakeX);
    var pBaseL = Mechanics.project3D(o.x - halfW, 0.70, o.z, cx, horizonY, state.jet, shakeX);
    var pBaseR = Mechanics.project3D(o.x + halfW, 0.70, o.z, cx, horizonY, state.jet, shakeX);
    var beamH = Math.max(6, 18 * p.sc);
    var colW = Math.max(5, 14 * p.sc);

    // Side pillars + overhead hazard beam (open fly-under zone below)
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(pL.sx - colW * 0.5, pL.sy, colW, Math.max(4, pBaseL.sy - pL.sy));
    ctx.fillRect(pR.sx - colW * 0.5, pR.sy, colW, Math.max(4, pBaseR.sy - pR.sy));
    ctx.fillRect(pL.sx - colW * 0.5, pL.sy - beamH * 0.5, (pR.sx - pL.sx) + colW, beamH);

    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = Math.max(1.1, 1.8 * p.sc);
    ctx.strokeRect(pL.sx - colW * 0.5, pL.sy - beamH * 0.5, (pR.sx - pL.sx) + colW, beamH);
    ctx.strokeStyle = pal.brightMagenta;
    ctx.strokeRect(pL.sx - colW * 0.5, pL.sy, colW, Math.max(4, pBaseL.sy - pL.sy));
    ctx.strokeRect(pR.sx - colW * 0.5, pR.sy, colW, Math.max(4, pBaseR.sy - pR.sy));
  }
}

function renderWorldObjects(ctx, cx, horizonY, shakeX, state, pal, renderObstacleFn) {
  if (!state || !state.objects || state.objects.length === 0) return;

  // Build lookup of alive chained rings so we can render guide chevrons between consecutive rings
  var ringByChain = {};
  var aliveList = [];
  for (var i = 0; i < state.objects.length; i++) {
    var obj = state.objects[i];
    if (!obj.alive || obj.z <= Mechanics.MIN_Z) continue;
    aliveList.push(obj);
    if (obj.kind === "ring" && obj.chainId) {
      if (!ringByChain[obj.chainId]) ringByChain[obj.chainId] = {};
      ringByChain[obj.chainId][obj.chainIdx] = obj;
    }
  }

  // Sort back-to-front by z (painter's algorithm)
  aliveList.sort(function (a, b) { return b.z - a.z; });

  for (var oi = 0; oi < aliveList.length; oi++) {
    var o = aliveList[oi];
    var p = Mechanics.project3D(o.x, o.y, o.z, cx, horizonY, state.jet, shakeX);
    var depthFade = Mechanics.clamp(1.18 - o.z / 15.5, 0.24, 1.0);
    ctx.globalAlpha = depthFade;

    if (o.kind === "ring") {
      _renderRing(ctx, o, p, depthFade, state, pal);
      // Draw glowing guide chevrons from the closer predecessor ring toward this ring
      if (o.chainId && o.chainIdx > 1 && ringByChain[o.chainId]) {
        var prevRing = ringByChain[o.chainId][o.chainIdx - 1];
        if (prevRing && prevRing.alive && prevRing.z > Mechanics.MIN_Z) {
          _drawChainConnectors(ctx, prevRing, o, cx, horizonY, shakeX, state, pal);
        }
      }
    } else if (o.kind === "pickup") {
      _renderPickup(ctx, o, p, depthFade, state, pal);
    } else if (o.kind === "tower" || o.kind === "arch") {
      if (typeof renderObstacleFn === "function") {
        renderObstacleFn(ctx, o, p, cx, horizonY, shakeX, state, pal);
      } else {
        _renderObstacleFallback(ctx, o, p, cx, horizonY, shakeX, state, pal);
      }
    } else if (ENEMY_SPECS[o.kind]) {
      _renderEnemy(ctx, o, p, depthFade, state, pal);
    }
  }
  ctx.globalAlpha = 1;
}

function renderEnemyShots(ctx, cx, horizonY, shakeX, state, pal) {
  if (!state || !state.enemyShots || state.enemyShots.length === 0) return;

  var sorted = [];
  for (var i = 0; i < state.enemyShots.length; i++) {
    if (state.enemyShots[i].alive && state.enemyShots[i].z > Mechanics.MIN_Z) {
      sorted.push(state.enemyShots[i]);
    }
  }
  sorted.sort(function (a, b) { return b.z - a.z; });

  for (var si = 0; si < sorted.length; si++) {
    var s = sorted[si];
    var p = Mechanics.project3D(s.x, s.y, s.z, cx, horizonY, state.jet, shakeX);
    var tailP = Mechanics.project3D(
      s.x - s.vx * 0.075,
      s.y - s.vy * 0.075,
      s.z + s.vz * 0.075,
      cx, horizonY, state.jet, shakeX
    );
    var rad = Math.max(2.2, (s.r || 0.12) * 66 * p.sc);
    var shotCol = Mechanics.palColor(pal, s.color || "brightRed");
    var depthFade = Mechanics.clamp(1.2 - s.z / 13.0, 0.32, 1.0);

    // Trajectory streak tail
    ctx.globalAlpha = depthFade * (pal.isLight ? 0.60 : 0.45);
    ctx.strokeStyle = shotCol;
    ctx.lineWidth = Math.max(1.2, rad * 0.75);
    ctx.beginPath();
    ctx.moveTo(tailP.sx, tailP.sy);
    ctx.lineTo(p.sx, p.sy);
    ctx.stroke();

    // Expanding warning halo as shot approaches jet plane (z < 3.0)
    if (s.z < 3.0) {
      var warnT = Mechanics.clamp((3.0 - s.z) / 2.0, 0, 1);
      var haloR = rad * (1.45 + warnT * 1.25);
      var warnCol = (Math.floor(state.time * 22 + si) % 2 === 0) ? pal.brightRed : pal.brightYellow;

      if (pal.isLight) {
        ctx.globalAlpha = 0.40 + warnT * 0.42;
        ctx.strokeStyle = pal.darkerBg;
        ctx.lineWidth = Math.max(2.2, 3.0 * p.sc);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, haloR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.globalAlpha = 0.50 + warnT * 0.48;
      ctx.strokeStyle = warnCol;
      ctx.lineWidth = Math.max(1.2, 1.9 * p.sc);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, haloR, 0, Math.PI * 2);
      ctx.stroke();

      if (warnT > 0.25) {
        var tickIn = haloR * 0.86;
        var tickOut = haloR + Math.max(2.0, 4.2 * p.sc);
        ctx.beginPath();
        ctx.moveTo(p.sx - tickOut, p.sy); ctx.lineTo(p.sx - tickIn, p.sy);
        ctx.moveTo(p.sx + tickIn, p.sy);  ctx.lineTo(p.sx + tickOut, p.sy);
        ctx.moveTo(p.sx, p.sy - tickOut); ctx.lineTo(p.sx, p.sy - tickIn);
        ctx.moveTo(p.sx, p.sy + tickIn);  ctx.lineTo(p.sx, p.sy + tickOut);
        ctx.stroke();
      }
    }

    // Outer plasma glow
    ctx.globalAlpha = depthFade * (pal.isLight ? 0.42 : 0.34);
    ctx.fillStyle = shotCol;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rad * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark rim on light themes so glowing orbs stay unmistakable
    if (pal.isLight) {
      ctx.globalAlpha = depthFade * 0.72;
      ctx.strokeStyle = pal.darkerBg;
      ctx.lineWidth = Math.max(1.2, 1.6 * p.sc);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad * 1.06, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Main plasma orb body
    ctx.globalAlpha = depthFade;
    ctx.fillStyle = shotCol;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Hot white/bright core
    ctx.fillStyle = pal.brightFg;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, Math.max(1.0, rad * 0.46), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
