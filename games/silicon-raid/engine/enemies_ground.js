.pragma library

.import "mechanics.js" as Mechanics

// =============================================================================
// SILICON RAID — Land / PCB Surface Installations Module
// Bolted motherboard turrets, capacitor coils, destructible bus gates,
// laser-sighted rail cannons, and scorched PCB craters/wreckage.
// Never collides with the player ship body; only emitted projectiles and live
// plasma arc discharges (groundHazards) can damage the ship.
// =============================================================================

var GROUND_SEAL_DIST = 48;

var GROUND_SPECS = {
  rotary: {
    hpBase: 9,
    r: 9.5,
    pts: 280,
    slewRate: 3.4,
    telegraphDur: 0.45,
    fireCd: [1.80, 1.50, 1.30, 1.20],
    minFireY: 16,
    maxFireY: 155,
    abortY: 168
  },
  coil: {
    hpBase: 11,
    r: 10.0,
    pts: 340,
    linkBreakPts: 150,
    chargeSolo: 0.75,
    chargePair: 0.85,
    arcDur: 0.55,
    arcHalfW: 5.5,
    cooldown: 1.45,
    minStartY: 18,
    maxStartY: 168,
    abortY: 202
  },
  busGate: {
    nodeHpBase: 8,
    nodeR: 8.5,
    nodePts: 200,
    breachPts: 500,
    telegraphDur: 0.45,
    fireCd: 1.40,
    fallbackCd: 1.65,
    minFireY: 16,
    maxFireY: 174,
    abortY: 192
  },
  railCannon: {
    hpBase: 12,
    r: 10.5,
    pts: 420,
    telegraphDur: 0.70,
    lockDur: 0.25,
    trackRate: 1.1,
    slewRate: 2.2,
    burstInterval: 0.055,
    fireCd: 1.65,
    minStartY: 18,
    maxStartY: 164,
    abortY: 202
  },
  maxCraters: 24
};

function arenaW() {
  return Mechanics.ARENA_W || 244;
}

function arenaH() {
  return Mechanics.ARENA_H || 256;
}

function allocEntityId(state) {
  if (!state.nextEntityId || state.nextEntityId < 1) state.nextEntityId = 1;
  return state.nextEntityId++;
}

function diffScale(state) {
  var sec = state.sectorIdx || 0;
  var loop = Math.max(1, state.loopNum || 1);
  var hpScale = Mechanics.BALANCE && Mechanics.BALANCE.hpScale;
  var secStep = hpScale && typeof hpScale.sectorStep === "number" ? hpScale.sectorStep : 0.28;
  var loopStep = hpScale && typeof hpScale.loopStep === "number" ? hpScale.loopStep : 0.48;
  return 1 + sec * secStep + (loop - 1) * loopStep;
}

function maxGroundCap(state) {
  var sec = Mechanics.clamp(state.sectorIdx || 0, 0, 3);
  var loop = Math.max(1, state.loopNum || 1);
  var caps = Mechanics.BALANCE && Mechanics.BALANCE.entityCaps;
  if (caps) {
    if (loop >= 2 && typeof caps.loopMaxGroundUnits === "number") return caps.loopMaxGroundUnits;
    if (caps.maxGroundUnits && typeof caps.maxGroundUnits.length === "number") {
      return caps.maxGroundUnits[Math.min(sec, caps.maxGroundUnits.length - 1)];
    }
  }
  if (loop >= 2) return 5;
  return sec === 0 ? 3 : (sec >= 3 ? 5 : 4);
}

function normalizeKind(kind) {
  if (kind === "turret" || kind === "rotary") return "rotary";
  if (kind === "capacitor_coil" || kind === "coil") return "coil";
  if (kind === "bus_gate" || kind === "busGate") return "busGate";
  if (kind === "rail_cannon" || kind === "railCannon") return "railCannon";
  return "rotary";
}

function rngVal(state) {
  return state.rng ? state.rng() : Math.random();
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function slewAngle(cur, target, maxDelta) {
  var d = wrapAngle(target - cur);
  if (d > maxDelta) d = maxDelta;
  else if (d < -maxDelta) d = -maxDelta;
  return cur + d;
}

function awardGroundScore(state, kind, basePts, fromBomb) {
  if (typeof Mechanics.registerKillScore === "function") {
    return Mechanics.registerKillScore(state, { kind: kind, pts: basePts }, !!fromBomb);
  }
  state.score = (state.score || 0) + basePts;
  return basePts;
}

function awardBonusScore(state, basePts) {
  var mult = typeof Mechanics.getRankInfo === "function" ? Mechanics.getRankInfo(state).mult : 1.0;
  var pts = Math.round(basePts * mult);
  state.score = (state.score || 0) + pts;
  return pts;
}

function pushCrater(state, x, y, r, kind, angle, span) {
  if (!state.craters) state.craters = [];
  state.craters.push({
    x: x,
    y: y,
    r: r,
    kind: kind || "rotary",
    angle: angle || 0,
    span: span || 0,
    age: 0,
    smokeCd: 0.06
  });
  while (state.craters.length > GROUND_SPECS.maxCraters) {
    state.craters.shift();
  }
}

function pointToSegDist(px, py, x1, y1, x2, y2) {
  var vx = x2 - x1;
  var vy = y2 - y1;
  var wx = px - x1;
  var wy = py - y1;
  var lenSq = vx * vx + vy * vy;
  var t = lenSq > 0.0001 ? Mechanics.clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
  var cx = x1 + t * vx;
  var cy = y1 + t * vy;
  return Math.hypot(px - cx, py - cy);
}

// =============================================================================
// STATE RESET & SPAWNING
// =============================================================================
function resetGround(state) {
  state.groundEnemies = [];
  state.groundHazards = [];
  state.craters = [];
  state.groundSeq = 0;
  state.turretCd = 1.45;
  state.nextEntityId = state.nextEntityId || 1;
}

function chooseSectorGroundConfig(state) {
  var sec = state.sectorIdx || 0;
  var roll = rngVal(state);
  var prog = 0;
  if (state.levelState && state.levelState.sectorDist > 0) {
    prog = (state.sectorProgress || 0) / state.levelState.sectorDist;
  } else {
    prog = (state.sectorProgress || 0) / 2200;
  }

  if (sec === 0) {
    if (prog < 0.40) {
      return roll < 0.65 ? { kind: "rotary" } : { kind: "busGate" };
    }
    if (roll < 0.45) return { kind: "rotary" };
    if (roll < 0.75) return { kind: "coil", paired: false };
    return { kind: "busGate" };
  }
  if (sec === 1) {
    if (roll < 0.30) return { kind: "rotary" };
    if (roll < 0.55) return { kind: "coil", paired: true };
    if (roll < 0.75) return { kind: "railCannon" };
    return { kind: "busGate" };
  }
  if (sec === 2) {
    if (roll < 0.25) return { kind: "rotary" };
    if (roll < 0.50) return { kind: "coil", paired: rngVal(state) < 0.70 };
    if (roll < 0.75) return { kind: "railCannon" };
    return { kind: "busGate" };
  }
  if (roll < 0.25) return { kind: "rotary" };
  if (roll < 0.50) return { kind: "coil", paired: rngVal(state) < 0.75 };
  if (roll < 0.80) return { kind: "railCannon" };
  return { kind: "busGate" };
}

function createRotary(state, x, y, diff) {
  var hp = Math.round(GROUND_SPECS.rotary.hpBase * diff);
  var sec = state.sectorIdx || 0;
  return {
    id: allocEntityId(state),
    kind: "rotary",
    x: Mechanics.clamp(x, 20, arenaW() - 20),
    y: y,
    hp: hp,
    maxHp: hp,
    r: GROUND_SPECS.rotary.r,
    pts: GROUND_SPECS.rotary.pts,
    age: 0,
    aimAngle: Math.PI * 0.5,
    fireCd: (sec === 0 ? 1.15 : 0.75) + rngVal(state) * 0.45,
    telegraphTimer: 0,
    hitFlash: 0
  };
}

function createCoil(state, x, y, diff, paired, pairId, pairLeader) {
  var hp = Math.round(GROUND_SPECS.coil.hpBase * diff);
  return {
    id: allocEntityId(state),
    kind: "coil",
    x: Mechanics.clamp(x, 22, arenaW() - 22),
    y: y,
    hp: hp,
    maxHp: hp,
    r: GROUND_SPECS.coil.r,
    pts: GROUND_SPECS.coil.pts,
    age: 0,
    paired: !!paired,
    pairId: pairId || 0,
    pairLeader: !!pairLeader,
    chargeState: "idle", // "idle" | "charging" | "firing"
    telegraphTimer: 0,
    arcTimer: 0,
    fireCd: 0.80 + rngVal(state) * 0.35,
    pulseIdx: 0,
    hitFlash: 0
  };
}

function createBusGate(state, x, y, diff) {
  var sec = state.sectorIdx || 0;
  var threeNode = sec >= 2;
  var span = threeNode ? 36 : 28;
  var clampedX = Mechanics.clamp(x, span + 18, arenaW() - span - 18);
  var nodeHp = Math.round(GROUND_SPECS.busGate.nodeHpBase * diff);
  var offsets = threeNode ? [-span, 0, span] : [-span, span];
  var nodes = [];
  for (var i = 0; i < offsets.length; i++) {
    nodes.push({
      id: allocEntityId(state),
      dx: offsets[i],
      dy: 0,
      hp: nodeHp,
      maxHp: nodeHp,
      r: GROUND_SPECS.busGate.nodeR,
      hitFlash: 0,
      alive: true
    });
  }
  return {
    id: allocEntityId(state),
    kind: "busGate",
    x: clampedX,
    y: y,
    span: span,
    nodes: nodes,
    r: GROUND_SPECS.busGate.nodeR,
    pts: GROUND_SPECS.busGate.breachPts,
    age: 0,
    fireCd: 0.80 + rngVal(state) * 0.35,
    telegraphTimer: 0,
    hitFlash: 0
  };
}

function createRailCannon(state, x, y, diff) {
  var hp = Math.round(GROUND_SPECS.railCannon.hpBase * diff);
  return {
    id: allocEntityId(state),
    kind: "railCannon",
    x: Mechanics.clamp(x, 22, arenaW() - 22),
    y: y,
    hp: hp,
    maxHp: hp,
    r: GROUND_SPECS.railCannon.r,
    pts: GROUND_SPECS.railCannon.pts,
    age: 0,
    aimAngle: Math.PI * 0.5,
    chargeState: "idle", // "idle" | "telegraph" | "burst"
    telegraphTimer: 0,
    locked: false,
    burstRemaining: 0,
    burstCd: 0,
    fireCd: 0.80 + rngVal(state) * 0.30,
    hitFlash: 0
  };
}

function spawnGroundWave(state, opts) {
  if (!state.groundEnemies) state.groundEnemies = [];
  opts = opts || {};
  var cap = maxGroundCap(state);
  if (state.groundEnemies.length >= cap) return false;

  var cfg = opts.kind ? opts : chooseSectorGroundConfig(state);
  var kind = normalizeKind(cfg.kind);
  var diff = diffScale(state);
  var w = arenaW();
  var baseX = typeof opts.x === "number" ? opts.x : (24 + rngVal(state) * (w - 48));
  var baseY = typeof opts.y === "number" ? opts.y : -18;

  if (kind === "coil") {
    var wantPaired = typeof cfg.paired === "boolean" ? cfg.paired : ((state.sectorIdx || 0) >= 1 && rngVal(state) < 0.65);
    var roomForPair = state.groundEnemies.length + 2 <= cap;
    if (wantPaired && roomForPair) {
      var gap = 58 + rngVal(state) * 26;
      var cx = typeof opts.x === "number"
        ? Mechanics.clamp(opts.x, 24 + gap * 0.5, w - 24 - gap * 0.5)
        : (24 + gap * 0.5 + rngVal(state) * Math.max(10, w - 48 - gap));
      state.groundSeq = (state.groundSeq || 0) + 1;
      var pairId = state.groundSeq;
      state.groundEnemies.push(createCoil(state, cx - gap * 0.5, baseY, diff, true, pairId, true));
      state.groundEnemies.push(createCoil(state, cx + gap * 0.5, baseY, diff, true, pairId, false));
      return true;
    }
    state.groundEnemies.push(createCoil(state, baseX, baseY, diff, false, 0, false));
    return true;
  }

  if (kind === "busGate") {
    state.groundEnemies.push(createBusGate(state, baseX, baseY, diff));
    return true;
  }

  if (kind === "railCannon") {
    state.groundEnemies.push(createRailCannon(state, baseX, baseY, diff));
    return true;
  }

  state.groundEnemies.push(createRotary(state, baseX, baseY, diff));
  return true;
}

// =============================================================================
// DESTRUCTION, LOOT & DAMAGE HANDLING
// =============================================================================
function dropBusGateLoot(state, x, y) {
  for (var s = 0; s < 2; s++) {
    var pk = Mechanics.spawnPickup(state, x + (s === 0 ? -10 : 10), y + (s % 2) * 4, "shard");
    if (pk) pk.magnet = true;
  }
  if (typeof Mechanics.tryDropLoot === "function") {
    Mechanics.tryDropLoot(state, x, y, "heavy");
  }
}

function killGroundUnit(state, idx, fromBomb) {
  var g = state.groundEnemies[idx];
  state.groundEnemies.splice(idx, 1);

  var burstCol = g.kind === "coil" ? "brightCyan" : (g.kind === "railCannon" ? "brightRed" : "orange");
  var heavy = g.kind === "railCannon" || g.kind === "coil";
  Mechanics.spawnBurst(state, g.x, g.y, burstCol, heavy ? 16 : 12, heavy ? 1.15 : 0.95);
  Mechanics.spawnShockwave(state, g.x, g.y, heavy ? 28 : 20, burstCol, heavy ? 1.9 : 1.5);
  if (!fromBomb) Mechanics.emitSfx(state, heavy ? "clear2" : "stomp");

  pushCrater(state, g.x, g.y, g.r + 0.5, g.kind, g.aimAngle || 0, 0);

  var pts = awardGroundScore(state, g.kind, g.pts, fromBomb);

  // If a paired coil dies, sever partner's arc/link cleanly and award link-break bonus
  if (g.kind === "coil" && g.paired && g.pairId) {
    for (var i = 0; i < state.groundEnemies.length; i++) {
      var partner = state.groundEnemies[i];
      if (partner.kind === "coil" && partner.pairId === g.pairId) {
        partner.paired = false;
        partner.pairLeader = false;
        partner.pairId = 0;
        partner.chargeState = "idle";
        partner.telegraphTimer = 0;
        partner.arcTimer = 0;
        partner.fireCd = Math.min(partner.fireCd, 0.75);
        var linkPts = awardBonusScore(state, GROUND_SPECS.coil.linkBreakPts);
        Mechanics.spawnPopup(state, g.x, g.y - 8, "LINK SEVERED! +" + linkPts, "brightCyan");
        break;
      }
    }
  } else if (g.kind === "railCannon") {
    Mechanics.spawnPopup(state, g.x, g.y - 7, "RAIL DOWN! +" + pts, "brightRed");
  }

  if (typeof Mechanics.tryDropLoot === "function") {
    Mechanics.tryDropLoot(state, g.x, g.y, heavy ? "ground" : "turret");
  } else {
    Mechanics.spawnPickup(state, g.x, g.y, "shard");
  }
}

function killBusGateNode(state, gateIdx, nodeIdx, fromBomb) {
  var gate = state.groundEnemies[gateIdx];
  var node = gate.nodes[nodeIdx];
  node.alive = false;
  node.hp = 0;

  var nx = gate.x + node.dx;
  var ny = gate.y + node.dy;
  pushCrater(state, nx, ny, node.r + 0.5, "gateNode", 0, 0);
  Mechanics.spawnBurst(state, nx, ny, "orange", 10, 0.9);
  Mechanics.spawnShockwave(state, nx, ny, 18, "brightGreen", 1.5);
  awardGroundScore(state, "busGate", GROUND_SPECS.busGate.nodePts, fromBomb);
  Mechanics.spawnPickup(state, nx, ny, "shard");

  var aliveLeft = 0;
  for (var i = 0; i < gate.nodes.length; i++) {
    if (gate.nodes[i].alive) aliveLeft++;
  }

  if (aliveLeft === 0) {
    state.groundEnemies.splice(gateIdx, 1);
    pushCrater(state, gate.x, gate.y, 8, "gateBridge", 0, gate.span);
    Mechanics.spawnBurst(state, gate.x, gate.y, "brightYellow", 18, 1.2);
    Mechanics.spawnShockwave(state, gate.x, gate.y, 38, "brightGreen", 2.1);
    var breachPts = awardBonusScore(state, GROUND_SPECS.busGate.breachPts);
    Mechanics.spawnPopup(state, gate.x, gate.y - 8, "BUS BREACHED! +" + breachPts, "brightGreen");
    if (!fromBomb) Mechanics.emitSfx(state, "clear2");
    dropBusGateLoot(state, gate.x, gate.y);
    return true;
  }

  if (!fromBomb) Mechanics.emitSfx(state, "stomp");
  gate.telegraphTimer = 0;
  return false;
}

function damageGroundAt(state, x, y, hitR, dmg, hitSet) {
  if (!state.groundEnemies || state.groundEnemies.length === 0) {
    return { hit: false, killed: false, hitX: x, hitY: y };
  }

  for (var i = state.groundEnemies.length - 1; i >= 0; i--) {
    var g = state.groundEnemies[i];
    if (g.kind === "busGate") {
      for (var ni = 0; ni < g.nodes.length; ni++) {
        var nd = g.nodes[ni];
        if (!nd.alive) continue;
        if (hitSet && hitSet[nd.id]) continue;
        var nx = g.x + nd.dx;
        var ny = g.y + nd.dy;
        if (Math.hypot(x - nx, y - ny) <= hitR + nd.r) {
          if (hitSet) hitSet[nd.id] = true;
          nd.hp -= dmg;
          nd.hitFlash = 0.11;
          if (nd.hp <= 0) {
            killBusGateNode(state, i, ni, false);
            return { hit: true, killed: true, hitX: nx, hitY: ny };
          }
          return { hit: true, killed: false, hitX: nx, hitY: ny };
        }
      }
      continue;
    }

    if (hitSet && hitSet[g.id]) continue;
    if (Math.hypot(x - g.x, y - g.y) <= hitR + g.r) {
      if (hitSet) hitSet[g.id] = true;
      g.hp -= dmg;
      g.hitFlash = 0.11;
      if (g.hp <= 0) {
        var hx = g.x;
        var hy = g.y;
        killGroundUnit(state, i, false);
        return { hit: true, killed: true, hitX: hx, hitY: hy };
      }
      return { hit: true, killed: false, hitX: g.x, hitY: g.y };
    }
  }

  return { hit: false, killed: false, hitX: x, hitY: y };
}

function applyEmpToGround(state, dmg) {
  state.groundHazards = [];
  if (!state.groundEnemies) return;

  for (var i = state.groundEnemies.length - 1; i >= 0; i--) {
    var g = state.groundEnemies[i];
    if (g.kind === "busGate") {
      g.telegraphTimer = 0;
      for (var ni = g.nodes.length - 1; ni >= 0; ni--) {
        var nd = g.nodes[ni];
        if (!nd.alive) continue;
        nd.hp -= dmg;
        nd.hitFlash = 0.25;
        if (nd.hp <= 0) {
          var gateRemoved = killBusGateNode(state, i, ni, true);
          if (gateRemoved) break;
        }
      }
      continue;
    }

    g.hp -= dmg;
    g.hitFlash = 0.25;
    if (g.chargeState) g.chargeState = "idle";
    g.telegraphTimer = 0;
    g.arcTimer = 0;
    g.burstRemaining = 0;
    if (g.hp <= 0) {
      killGroundUnit(state, i, true);
    }
  }
}

// =============================================================================
// SIMULATION UPDATE
// =============================================================================
function findCoilPartner(state, coil) {
  if (!coil.paired || !coil.pairId) return null;
  for (var i = 0; i < state.groundEnemies.length; i++) {
    var o = state.groundEnemies[i];
    if (o !== coil && o.kind === "coil" && o.pairId === coil.pairId) return o;
  }
  return null;
}

function updateGround(state, dt, scrollSpd) {
  var h = arenaH();
  var sec = state.sectorIdx || 0;
  var p = state.player || { x: arenaW() * 0.5, y: h - 40 };

  // 1. Scroll & update scorched craters
  if (!state.craters) state.craters = [];
  for (var ci = state.craters.length - 1; ci >= 0; ci--) {
    var cr = state.craters[ci];
    cr.y += scrollSpd * dt;
    cr.age += dt;
    if (cr.age < 0.80 && state.particles && state.particles.length < 160) {
      cr.smokeCd -= dt;
      if (cr.smokeCd <= 0) {
        cr.smokeCd = 0.14;
        state.particles.push({
          x: cr.x + (rngVal(state) - 0.5) * cr.r,
          y: cr.y + (rngVal(state) - 0.5) * (cr.r * 0.6),
          vx: (rngVal(state) - 0.5) * 14,
          vy: -14 - rngVal(state) * 18,
          life: 0.25 + rngVal(state) * 0.20,
          maxLife: 0.45,
          size: 1.6,
          colorKey: rngVal(state) < 0.5 ? "orange" : "muted"
        });
      }
    }
    if (cr.y > h + 24) state.craters.splice(ci, 1);
  }

  state.groundHazards = [];
  if (!state.groundEnemies) return;

  // 2. Update ground installations
  for (var i = state.groundEnemies.length - 1; i >= 0; i--) {
    var g = state.groundEnemies[i];
    g.age += dt;
    g.y += scrollSpd * dt;
    if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt);

    if (g.y > h + 28) {
      state.groundEnemies.splice(i, 1);
      continue;
    }

    if (g.kind === "rotary") {
      var targetAng = Math.atan2(p.y - g.y, p.x - g.x);
      var distToP = Math.hypot(p.x - g.x, p.y - g.y);
      g.aimAngle = slewAngle(g.aimAngle, targetAng, GROUND_SPECS.rotary.slewRate * dt);
      if (g.telegraphTimer > 0) {
        if (g.y > GROUND_SPECS.rotary.abortY || distToP < GROUND_SEAL_DIST) {
          g.telegraphTimer = 0;
          g.fireCd = 0.75;
        } else {
          g.telegraphTimer -= dt;
          if (g.telegraphTimer <= 0) {
            var rSpd = 76 + sec * 10;
            if (sec === 0) {
              var vx = Math.cos(g.aimAngle) * rSpd;
              var vy = Math.sin(g.aimAngle) * rSpd;
              var tipX = g.x + Math.cos(g.aimAngle) * 9.5;
              var tipY = g.y + Math.sin(g.aimAngle) * 9.5;
              Mechanics.fireEnemyBullet(state, tipX, tipY, vx, vy, "orange", 2.7, "aimed");
            } else if (sec === 1) {
              Mechanics.fireAimedSpread(state, g.x, g.y, rSpd, 2, 0.16, "orange", "aimed", 2.6);
            } else {
              Mechanics.fireAimedSpread(state, g.x, g.y, rSpd, 3, 0.22, "orange", "aimed", 2.7);
            }
            g.fireCd = GROUND_SPECS.rotary.fireCd[Math.min(sec, 3)];
          }
        }
      } else {
        g.fireCd -= dt;
        if (g.fireCd <= 0 && g.y >= GROUND_SPECS.rotary.minFireY && g.y <= GROUND_SPECS.rotary.maxFireY && distToP >= GROUND_SEAL_DIST) {
          g.telegraphTimer = GROUND_SPECS.rotary.telegraphDur;
        }
      }
      continue;
    }

    if (g.kind === "coil") {
      var partner = findCoilPartner(state, g);
      if (g.paired && !partner) {
        g.paired = false;
        g.pairLeader = false;
        g.pairId = 0;
        g.chargeState = "idle";
        g.telegraphTimer = 0;
        g.arcTimer = 0;
        g.fireCd = Math.min(g.fireCd, 0.75);
      }

      if (g.paired && partner) {
        // Pair leader drives synchronized state & mirrors to partner
        if (!g.pairLeader) continue;

        if (g.chargeState === "charging") {
          if (g.y > GROUND_SPECS.coil.abortY) {
            g.chargeState = "idle";
            g.telegraphTimer = 0;
            g.fireCd = 1.0;
          } else {
            g.telegraphTimer -= dt;
            state.groundHazards.push({
              x1: g.x, y1: g.y, x2: partner.x, y2: partner.y,
              halfW: GROUND_SPECS.coil.arcHalfW,
              live: false,
              pairId: g.pairId
            });
            if (g.telegraphTimer <= 0) {
              g.chargeState = "firing";
              g.arcTimer = GROUND_SPECS.coil.arcDur;
              Mechanics.emitSfx(state, "dash");
              var fSpd = 82 + sec * 6;
              var cols = [g, partner];
              for (var ci2 = 0; ci2 < 2; ci2++) {
                var c = cols[ci2];
                Mechanics.fireEnemyBullet(state, c.x, c.y, -fSpd * 0.45, fSpd * 0.89, "brightCyan", 2.5, "curtain");
                Mechanics.fireEnemyBullet(state, c.x, c.y, fSpd * 0.45, fSpd * 0.89, "brightCyan", 2.5, "curtain");
              }
            }
          }
        } else if (g.chargeState === "firing") {
          if (g.y > GROUND_SPECS.coil.abortY) {
            g.chargeState = "idle";
            g.arcTimer = 0;
            g.fireCd = 1.0;
          } else {
            g.arcTimer -= dt;
            state.groundHazards.push({
              x1: g.x, y1: g.y, x2: partner.x, y2: partner.y,
              halfW: GROUND_SPECS.coil.arcHalfW,
              live: true,
              pairId: g.pairId
            });
            if (g.arcTimer <= 0) {
              g.chargeState = "idle";
              g.fireCd = GROUND_SPECS.coil.cooldown;
            }
          }
        } else {
          g.fireCd -= dt;
          if (g.fireCd <= 0 && g.y >= GROUND_SPECS.coil.minStartY && g.y <= GROUND_SPECS.coil.maxStartY) {
            g.chargeState = "charging";
            g.telegraphTimer = GROUND_SPECS.coil.chargePair;
          }
        }

        partner.chargeState = g.chargeState;
        partner.telegraphTimer = g.telegraphTimer;
        partner.arcTimer = g.arcTimer;
        partner.fireCd = g.fireCd;
      } else {
        // Solo coil radial pulse (point-blank sealed)
        var coilDist = Math.hypot(p.x - g.x, p.y - g.y);
        if (g.chargeState === "charging") {
          if (g.y > GROUND_SPECS.coil.abortY || coilDist < GROUND_SEAL_DIST) {
            g.chargeState = "idle";
            g.telegraphTimer = 0;
            g.fireCd = 0.75;
          } else {
            g.telegraphTimer -= dt;
            if (g.telegraphTimer <= 0) {
              g.chargeState = "idle";
              g.fireCd = sec >= 2 ? 1.15 : GROUND_SPECS.coil.cooldown;
              g.pulseIdx = (g.pulseIdx || 0) + 1;
              var spokes = sec === 0 ? 6 : (sec >= 3 ? 12 : (sec === 2 ? 10 : 8));
              var cSpd = 80 + sec * 8;
              var phaseOff = (g.pulseIdx % 2 === 0) ? (Math.PI / spokes) : 0;
              for (var sp = 0; sp < spokes; sp++) {
                var a = phaseOff + (Math.PI * 2 * sp) / spokes;
                Mechanics.fireEnemyBullet(state, g.x, g.y, Math.cos(a) * cSpd, Math.sin(a) * cSpd, "brightCyan", 2.8, "curtain");
              }
            }
          }
        } else {
          g.fireCd -= dt;
          if (g.fireCd <= 0 && g.y >= GROUND_SPECS.coil.minStartY && g.y <= GROUND_SPECS.coil.maxStartY && coilDist >= GROUND_SEAL_DIST) {
            g.chargeState = "charging";
            g.telegraphTimer = GROUND_SPECS.coil.chargeSolo;
          }
        }
      }
      continue;
    }

    if (g.kind === "busGate") {
      var aliveNodes = [];
      for (var ni = 0; ni < g.nodes.length; ni++) {
        var nd = g.nodes[ni];
        if (nd.hitFlash > 0) nd.hitFlash = Math.max(0, nd.hitFlash - dt);
        if (nd.alive) aliveNodes.push(nd);
      }
      if (aliveNodes.length === 0) {
        state.groundEnemies.splice(i, 1);
        continue;
      }

      var intact = aliveNodes.length === g.nodes.length;
      var gateDist = Math.hypot(p.x - g.x, p.y - g.y);
      if (g.telegraphTimer > 0) {
        if (g.y > GROUND_SPECS.busGate.abortY || gateDist < GROUND_SEAL_DIST) {
          g.telegraphTimer = 0;
          g.fireCd = 0.75;
        } else {
          g.telegraphTimer -= dt;
          if (g.telegraphTimer <= 0) {
            if (intact) {
              var fwCount = g.nodes.length >= 3 ? 4 : 3;
              var fwSpd = 74 + sec * 6;
              for (var fi = 0; fi < fwCount; fi++) {
                var fx = g.x - g.span + (2 * g.span * fi) / (fwCount - 1);
                Mechanics.fireEnemyBullet(state, fx, g.y + 5, 0, fwSpd, "brightGreen", 2.6, "curtain");
              }
              g.fireCd = GROUND_SPECS.busGate.fireCd;
            } else {
              var fbSpd = 88 + sec * 6;
              for (var si = 0; si < aliveNodes.length; si++) {
                Mechanics.fireAimedSpread(state, g.x + aliveNodes[si].dx, g.y + 5, fbSpd, 1, 0, "orange", "aimed", 2.5);
              }
              g.fireCd = GROUND_SPECS.busGate.fallbackCd;
            }
          }
        }
      } else {
        g.fireCd -= dt;
        if (g.fireCd <= 0 && g.y >= GROUND_SPECS.busGate.minFireY && g.y <= GROUND_SPECS.busGate.maxFireY) {
          g.telegraphTimer = intact ? GROUND_SPECS.busGate.telegraphDur : 0.15;
        }
      }
      continue;
    }

    if (g.kind === "railCannon") {
      var rTargetAng = Math.atan2(p.y - g.y, p.x - g.x);
      var railDist = Math.hypot(p.x - g.x, p.y - g.y);
      if (g.chargeState === "telegraph") {
        if (g.y > GROUND_SPECS.railCannon.abortY || railDist < GROUND_SEAL_DIST) {
          g.chargeState = "idle";
          g.telegraphTimer = 0;
          g.locked = false;
          g.fireCd = 1.0;
        } else {
          g.telegraphTimer -= dt;
          if (g.telegraphTimer > GROUND_SPECS.railCannon.lockDur) {
            g.aimAngle = slewAngle(g.aimAngle, rTargetAng, GROUND_SPECS.railCannon.trackRate * dt);
            g.locked = false;
          } else {
            g.locked = true;
          }
          if (g.telegraphTimer <= 0) {
            g.chargeState = "burst";
            g.burstRemaining = sec >= 3 ? 4 : (sec >= 2 ? 3 : 2);
            g.burstCd = 0;
          }
        }
      } else if (g.chargeState === "burst") {
        if (g.y > GROUND_SPECS.railCannon.abortY) {
          g.chargeState = "idle";
          g.burstRemaining = 0;
          g.locked = false;
          g.fireCd = 1.0;
        } else {
          g.burstCd -= dt;
          if (g.burstCd <= 0 && g.burstRemaining > 0) {
            var dartSpd = Math.min(205, 160 + sec * 10);
            var tipDist = 14;
            var bx = g.x + Math.cos(g.aimAngle) * tipDist;
            var by = g.y + Math.sin(g.aimAngle) * tipDist;
            Mechanics.fireEnemyBullet(
              state,
              bx,
              by,
              Math.cos(g.aimAngle) * dartSpd,
              Math.sin(g.aimAngle) * dartSpd,
              "brightRed",
              2.8,
              "snipe"
            );
            g.burstRemaining--;
            g.burstCd = GROUND_SPECS.railCannon.burstInterval;
            if (g.burstRemaining <= 0) {
              g.chargeState = "idle";
              g.locked = false;
              g.fireCd = sec >= 2 ? 1.38 : GROUND_SPECS.railCannon.fireCd;
            }
          }
        }
      } else {
        g.aimAngle = slewAngle(g.aimAngle, rTargetAng, GROUND_SPECS.railCannon.slewRate * dt);
        g.fireCd -= dt;
        if (g.fireCd <= 0 && g.y >= GROUND_SPECS.railCannon.minStartY && g.y <= GROUND_SPECS.railCannon.maxStartY) {
          g.chargeState = "telegraph";
          g.telegraphTimer = GROUND_SPECS.railCannon.telegraphDur;
          g.locked = false;
        }
      }
    }
  }
}

// =============================================================================
// TARGET QUERIES & LIVE ARC HAZARD CHECK
// =============================================================================
function getGroundTargets(state) {
  var out = [];
  if (!state.groundEnemies) return out;
  var maxY = arenaH() - 8;
  for (var i = 0; i < state.groundEnemies.length; i++) {
    var g = state.groundEnemies[i];
    if (g.y < -4 || g.y > maxY) continue;
    if (g.kind === "busGate") {
      for (var ni = 0; ni < g.nodes.length; ni++) {
        var nd = g.nodes[ni];
        if (!nd.alive) continue;
        out.push({ id: nd.id, x: g.x + nd.dx, y: g.y + nd.dy, r: nd.r, priority: 1 });
      }
    } else {
      out.push({
        id: g.id,
        x: g.x,
        y: g.y,
        r: g.r,
        priority: g.kind === "railCannon" ? 2 : 1
      });
    }
  }
  return out;
}

function checkPlayerHazardHit(state, px, py, hitR) {
  if (!state.groundHazards || state.groundHazards.length === 0) return false;
  for (var i = 0; i < state.groundHazards.length; i++) {
    var hz = state.groundHazards[i];
    if (!hz.live) continue;
    var d = pointToSegDist(px, py, hz.x1, hz.y1, hz.x2, hz.y2);
    if (d <= (hz.halfW || 5.5) + hitR) return true;
  }
  return false;
}

// =============================================================================
// RENDERER (STRICT CANVAS2D & THEME-ADAPTIVE pal.* / pal.isLight)
// =============================================================================
function drawCrater(ctx, ox, oy, cr, pal) {
  var x = ox + cr.x;
  var y = oy + cr.y;
  var pitCol = pal.isLight ? pal.muted : pal.darkerBg;
  var rimCol = pal.isLight ? pal.darkFg : pal.orange;
  var crackCol = pal.isLight ? pal.darkFg : pal.muted;

  if (cr.kind === "gateBridge") {
    var span = cr.span || 28;
    ctx.strokeStyle = crackCol;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - span + 6, y - 2);
    ctx.lineTo(x - span * 0.45, y + 1);
    ctx.lineTo(x - span * 0.25, y - 3);
    ctx.moveTo(x + span - 6, y + 2);
    ctx.lineTo(x + span * 0.42, y - 1);
    ctx.lineTo(x + span * 0.22, y + 3);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  ctx.fillStyle = pitCol;
  ctx.beginPath();
  ctx.arc(x, y, cr.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rimCol;
  ctx.globalAlpha = 0.50;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Radial PCB trace fractures
  ctx.strokeStyle = crackCol;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (var k = 0; k < 5; k++) {
    var a = (k * Math.PI * 2) / 5 + (cr.x % 1.7);
    ctx.moveTo(x + Math.cos(a) * (cr.r * 0.45), y + Math.sin(a) * (cr.r * 0.45));
    ctx.lineTo(x + Math.cos(a) * (cr.r * 1.25), y + Math.sin(a) * (cr.r * 1.25));
  }
  ctx.stroke();

  if (cr.kind === "railCannon") {
    var ang = cr.angle || 0;
    ctx.strokeStyle = pal.isLight ? pal.brightFg : pal.muted;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang + 0.35) * 9, y + Math.sin(ang + 0.35) * 9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRotary(ctx, x, y, g, pal) {
  var flash = g.hitFlash > 0;
  var chassis = pal.isLight ? pal.lightBg : pal.darkerBg;
  var outline = flash ? pal.brightFg : pal.orange;
  var rivetCol = pal.isLight ? pal.darkFg : pal.yellow;

  // 18x18 bolted mounting pad
  ctx.fillStyle = chassis;
  ctx.fillRect(Math.round(x - 9), Math.round(y - 9), 18, 18);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(Math.round(x - 9) + 0.5, Math.round(y - 9) + 0.5, 17, 17);

  // Corner solder rivets
  ctx.fillStyle = rivetCol;
  ctx.fillRect(Math.round(x - 7.5), Math.round(y - 7.5), 2, 2);
  ctx.fillRect(Math.round(x + 5.5), Math.round(y - 7.5), 2, 2);
  ctx.fillRect(Math.round(x - 7.5), Math.round(y + 5.5), 2, 2);
  ctx.fillRect(Math.round(x + 5.5), Math.round(y + 5.5), 2, 2);

  // Recessed turret ring + rotating armored dome
  ctx.fillStyle = pal.bg;
  ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = flash ? pal.brightFg : pal.brightRed;
  ctx.beginPath(); ctx.arc(x, y, 4.3, 0, Math.PI * 2); ctx.fill();

  // Dual parallel rotating barrels
  var cos = Math.cos(g.aimAngle);
  var sin = Math.sin(g.aimAngle);
  var px = -sin * 2.4;
  var py = cos * 2.4;
  var len = 9.8;
  ctx.strokeStyle = flash ? pal.brightFg : (pal.isLight ? pal.brightFg : pal.brightYellow);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + px, y + py);
  ctx.lineTo(x + px + cos * len, y + py + sin * len);
  ctx.moveTo(x - px, y - py);
  ctx.lineTo(x - px + cos * len, y - py + sin * len);
  ctx.stroke();

  // Muzzle telegraph glow before firing
  if (g.telegraphTimer > 0) {
    var prog = 1 - g.telegraphTimer / GROUND_SPECS.rotary.telegraphDur;
    var mr = 1.4 + prog * 1.4;
    ctx.fillStyle = pal.brightYellow;
    ctx.beginPath();
    ctx.arc(x + px + cos * len, y + py + sin * len, mr, 0, Math.PI * 2);
    ctx.arc(x - px + cos * len, y - py + sin * len, mr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCoil(ctx, x, y, g, state, pal, secAccent) {
  var flash = g.hitFlash > 0;
  var chassis = pal.isLight ? pal.lightBg : pal.darkerBg;
  var outline = flash ? pal.brightFg : (g.paired ? pal.brightCyan : secAccent);
  var charging = g.chargeState === "charging";
  var firing = g.chargeState === "firing";

  // 20x20 bolted copper pad
  ctx.fillStyle = chassis;
  ctx.fillRect(Math.round(x - 10), Math.round(y - 10), 20, 20);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(Math.round(x - 10) + 0.5, Math.round(y - 10) + 0.5, 19, 19);

  // Outer capacitor jacket & inner copper winding
  ctx.fillStyle = pal.bg;
  ctx.beginPath(); ctx.arc(x, y, 8.0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = flash ? pal.brightFg : pal.yellow;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = flash ? pal.brightFg : (firing ? pal.brightYellow : (charging ? pal.brightCyan : pal.accent));
  ctx.beginPath(); ctx.arc(x, y, 4.8, 0, Math.PI * 2); ctx.fill();

  // Polarity cross
  ctx.strokeStyle = pal.isLight ? pal.brightFg : pal.darkerBg;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 2.6, y); ctx.lineTo(x + 2.6, y);
  ctx.moveTo(x, y - 2.6); ctx.lineTo(x, y + 2.6);
  ctx.stroke();

  // Charge ring + flickering radial arcs
  if (charging) {
    var dur = g.paired ? GROUND_SPECS.coil.chargePair : GROUND_SPECS.coil.chargeSolo;
    var t = Mechanics.clamp(1 - g.telegraphTimer / dur, 0, 1);
    var ringR = 16 - t * 9;
    ctx.strokeStyle = t > 0.65 ? pal.brightYellow : pal.brightCyan;
    ctx.globalAlpha = 0.45 + t * 0.50;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, ringR, 0, Math.PI * 2); ctx.stroke();

    ctx.beginPath();
    for (var s = 0; s < 4; s++) {
      var sa = (state.time * 9 + s * Math.PI * 0.5) + g.x * 0.1;
      ctx.moveTo(x + Math.cos(sa) * 7, y + Math.sin(sa) * 7);
      ctx.lineTo(x + Math.cos(sa + 0.2) * (9 + t * 4), y + Math.sin(sa + 0.2) * (9 + t * 4));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawBusGate(ctx, ox, oy, g, state, pal) {
  var gx = ox + g.x;
  var gy = oy + g.y;
  var allAlive = true;
  for (var i = 0; i < g.nodes.length; i++) {
    if (!g.nodes[i].alive) { allAlive = false; break; }
  }

  // Horizontal security trace bridge or broken trace stubs
  if (allAlive) {
    var telegraph = g.telegraphTimer > 0;
    var bridgeCol = telegraph ? pal.brightYellow : pal.brightGreen;
    ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
    ctx.fillRect(Math.round(gx - g.span), Math.round(gy - 3), g.span * 2, 6);
    ctx.strokeStyle = bridgeCol;
    ctx.lineWidth = telegraph ? 1.8 : 1.2;
    ctx.strokeRect(Math.round(gx - g.span) + 0.5, Math.round(gy - 3) + 0.5, g.span * 2 - 1, 5);

    // Animated chevron data-lock ticks across span
    ctx.strokeStyle = telegraph ? pal.brightFg : pal.accent;
    ctx.lineWidth = 1.1;
    var scrollShift = (state.time * 24) % 10;
    ctx.beginPath();
    for (var cx = -g.span + 6 + scrollShift; cx < g.span - 6; cx += 10) {
      ctx.moveTo(gx + cx - 2, gy - 2);
      ctx.lineTo(gx + cx + 1, gy);
      ctx.lineTo(gx + cx - 2, gy + 2);
    }
    ctx.stroke();
  }

  // Pylon nodes
  var chassis = pal.isLight ? pal.lightBg : pal.darkerBg;
  for (var ni = 0; ni < g.nodes.length; ni++) {
    var nd = g.nodes[ni];
    var nx = gx + nd.dx;
    var ny = gy + nd.dy;
    if (!nd.alive) {
      ctx.fillStyle = pal.muted;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(Math.round(nx - 5), Math.round(ny - 5), 10, 10);
      ctx.globalAlpha = 1;
      continue;
    }
    var flash = nd.hitFlash > 0;
    ctx.fillStyle = chassis;
    ctx.fillRect(Math.round(nx - 7), Math.round(ny - 7), 14, 14);
    ctx.strokeStyle = flash ? pal.brightFg : pal.brightGreen;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(Math.round(nx - 7) + 0.5, Math.round(ny - 7) + 0.5, 13, 13);

    // Inner lock LED
    ctx.fillStyle = flash ? pal.brightFg : (allAlive ? pal.brightCyan : pal.orange);
    ctx.fillRect(Math.round(nx - 2.5), Math.round(ny - 2.5), 5, 5);

    // Node damage bar
    if (nd.hp < nd.maxHp) {
      var ratio = Mechanics.clamp(nd.hp / Math.max(1, nd.maxHp), 0, 1);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(Math.round(nx - 6), Math.round(ny - 11), 12, 2);
      ctx.fillStyle = pal.brightGreen;
      ctx.fillRect(Math.round(nx - 6), Math.round(ny - 11), Math.round(12 * ratio), 2);
    }
  }
}

function drawRailCannon(ctx, x, y, g, state, pal) {
  var flash = g.hitFlash > 0;
  var chassis = pal.isLight ? pal.lightBg : pal.darkerBg;
  var outline = flash ? pal.brightFg : pal.brightRed;

  // Laser-sight telegraph line (drawn underneath barrel)
  if (g.chargeState === "telegraph") {
    var beamLen = 290;
    var ex = x + Math.cos(g.aimAngle) * beamLen;
    var ey = y + Math.sin(g.aimAngle) * beamLen;
    if (g.locked) {
      var pulse = 0.55 + 0.45 * Math.sin(state.time * 42);
      ctx.strokeStyle = pal.brightRed;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = pal.brightFg;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Converging lock-on muzzle ring
      var lockT = Mechanics.clamp(1 - g.telegraphTimer / GROUND_SPECS.railCannon.lockDur, 0, 1);
      var tipX = x + Math.cos(g.aimAngle) * 14;
      var tipY = y + Math.sin(g.aimAngle) * 14;
      ctx.strokeStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 9 - lockT * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // Dashed tracking laser sight
      ctx.strokeStyle = pal.orange;
      ctx.globalAlpha = 0.70;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      var seg = 0;
      for (var d = 12; d < beamLen; d += 10) {
        if (seg % 2 === 0) {
          ctx.moveTo(x + Math.cos(g.aimAngle) * d, y + Math.sin(g.aimAngle) * d);
          ctx.lineTo(x + Math.cos(g.aimAngle) * Math.min(beamLen, d + 6), y + Math.sin(g.aimAngle) * Math.min(beamLen, d + 6));
        }
        seg++;
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // 20x24 finned heatsink base
  ctx.fillStyle = chassis;
  ctx.fillRect(Math.round(x - 10), Math.round(y - 12), 20, 24);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(Math.round(x - 10) + 0.5, Math.round(y - 12) + 0.5, 19, 23);

  // Cooling fin ribs
  ctx.fillStyle = pal.isLight ? pal.muted : pal.selection;
  for (var fx = -7; fx <= 5; fx += 4) {
    ctx.fillRect(Math.round(x + fx), Math.round(y - 9), 2, 18);
  }

  // Core mount
  ctx.fillStyle = flash ? pal.brightFg : pal.orange;
  ctx.beginPath(); ctx.arc(x, y, 5.2, 0, Math.PI * 2); ctx.fill();

  // Long twin-rail sniper barrel
  var cos = Math.cos(g.aimAngle);
  var sin = Math.sin(g.aimAngle);
  var px = -sin * 2.2;
  var py = cos * 2.2;
  var bLen = 15.5;
  ctx.strokeStyle = flash ? pal.brightFg : (g.locked ? pal.brightYellow : pal.brightFg);
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(x + px, y + py);
  ctx.lineTo(x + px + cos * bLen, y + py + sin * bLen);
  ctx.moveTo(x - px, y - py);
  ctx.lineTo(x - px + cos * bLen, y - py + sin * bLen);
  ctx.stroke();

  if (g.chargeState === "telegraph" || g.chargeState === "burst") {
    ctx.strokeStyle = pal.brightRed;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + cos * 3, y + sin * 3);
    ctx.lineTo(x + cos * (bLen - 1), y + sin * (bLen - 1));
    ctx.stroke();
  }
}

function drawCoilArcHazard(ctx, ox, oy, hz, state, pal) {
  var x1 = ox + hz.x1;
  var y1 = oy + hz.y1;
  var x2 = ox + hz.x2;
  var y2 = oy + hz.y2;

  if (!hz.live) {
    // Faint flickering non-lethal pilot tether during charge
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = 0.30 + 0.25 * Math.sin(state.time * 28);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var s = 0; s < 6; s++) {
      if (s % 2 === 0) {
        var t0 = s / 6;
        var t1 = (s + 1) / 6;
        ctx.moveTo(x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0);
        ctx.lineTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  // Live jagged 7-segment plasma arc bridge
  var segs = 7;
  var pts = [{ x: x1, y: y1 }];
  for (var i = 1; i < segs; i++) {
    var t = i / segs;
    var jitter = Math.sin(state.time * 55 + i * 2.7 + hz.pairId) * 4.5;
    pts.push({
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t + jitter
    });
  }
  pts.push({ x: x2, y: y2 });

  ctx.strokeStyle = pal.brightCyan;
  ctx.globalAlpha = 0.60;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (var p1 = 1; p1 < pts.length; p1++) ctx.lineTo(pts[p1].x, pts[p1].y);
  ctx.stroke();

  ctx.strokeStyle = pal.brightFg;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function renderGroundLayer(ctx, ox, oy, state, pal, secAccent) {
  var accent = secAccent || pal.accent;

  // 1. Scorched craters & wreckage on PCB
  if (state.craters) {
    for (var ci = 0; ci < state.craters.length; ci++) {
      drawCrater(ctx, ox, oy, state.craters[ci], pal);
    }
  }

  // 2. Ground installations (underneath air enemies & player)
  if (state.groundEnemies) {
    for (var i = 0; i < state.groundEnemies.length; i++) {
      var g = state.groundEnemies[i];
      if (g.kind === "busGate") {
        drawBusGate(ctx, ox, oy, g, state, pal);
      } else if (g.kind === "coil") {
        drawCoil(ctx, ox + g.x, oy + g.y, g, state, pal, accent);
      } else if (g.kind === "railCannon") {
        drawRailCannon(ctx, ox + g.x, oy + g.y, g, state, pal);
      } else {
        drawRotary(ctx, ox + g.x, oy + g.y, g, pal);
      }
    }
  }

  // 3. Linked coil arc telegraphs & live plasma bridges
  if (state.groundHazards) {
    for (var hi = 0; hi < state.groundHazards.length; hi++) {
      drawCoilArcHazard(ctx, ox, oy, state.groundHazards[hi], state, pal);
    }
  }
}
