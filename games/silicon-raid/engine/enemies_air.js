.pragma library

.import "mechanics.js" as Mechanics

// =============================================================================
// SILICON RAID — Flying Enemies (Visual Silhouettes, Formations & Tactical AI)
// =============================================================================

var AIR_ARCHETYPES = {
  drone: {
    kind: "drone",
    label: "Bit-Drone",
    baseHp: 3.0,
    r: 7.2,
    pts: 120,
    telegraphSec: 0.36,
    speedClass: "aimed",
    maxBulletSpeed: 155,
    minSector: 0
  },
  leak: {
    kind: "leak",
    label: "Memory-Leak Interceptor",
    baseHp: 5.0,
    r: 7.0,
    pts: 220,
    telegraphSec: 0.50,
    speedClass: "snipe",
    maxBulletSpeed: 172,
    minSector: 0
  },
  spider: {
    kind: "spider",
    label: "Thermal Spider",
    baseHp: 10.5,
    r: 10.5,
    pts: 380,
    telegraphSec: 0.48,
    speedClass: "curtain",
    maxBulletSpeed: 135,
    minSector: 0
  },
  shielder: {
    kind: "shielder",
    label: "Parity-Shield Escort",
    baseHp: 8.5,
    baseShieldHp: 6.5,
    r: 9.5,
    pts: 420,
    telegraphSec: 0.55,
    speedClass: "aimed",
    maxBulletSpeed: 155,
    minSector: 0
  },
  sniper: {
    kind: "sniper",
    label: "Clock-Jitter Sniper",
    baseHp: 9.0,
    r: 9.0,
    pts: 400,
    telegraphSec: 0.62,
    speedClass: "snipe",
    maxBulletSpeed: 205,
    minSector: 1
  },
  carrier: {
    kind: "carrier",
    label: "PCIe Bus Gunship",
    baseHp: 22.0,
    r: 13.5,
    pts: 800,
    telegraphSec: 0.45,
    speedClass: "curtain",
    maxBulletSpeed: 135,
    minSector: 0
  }
};

var NO_FIRE_TOP = 12;
var NO_FIRE_SIDE = 10;
var NO_FIRE_BOTTOM = Mechanics.ARENA_H - 84; // 172
var AIR_SEAL_DIST = 44;

function getDiff(state, opts) {
  if (opts && typeof opts.diff === "number" && isFinite(opts.diff)) return opts.diff;
  var sec = (opts && typeof opts.sectorIdx === "number") ? opts.sectorIdx : (state.sectorIdx || 0);
  var loop = (opts && typeof opts.loopNum === "number") ? opts.loopNum : (state.loopNum || 1);
  return 1 + sec * 0.28 + (loop - 1) * 0.48;
}

function getLoopSpeedMul(state) {
  var loop = state.loopNum || 1;
  return Math.min(1.30, 1 + (loop - 1) * 0.12);
}

function getMaxAirEnemies(state) {
  var loop = state.loopNum || 1;
  if (Mechanics.BALANCE && Mechanics.BALANCE.entityCaps) {
    if (loop > 1) return Mechanics.BALANCE.entityCaps.loopMaxAirEnemies;
    var bCaps = Mechanics.BALANCE.entityCaps.maxAirEnemies;
    return bCaps[Mechanics.clamp(state.sectorIdx || 0, 0, bCaps.length - 1)];
  }
  if (loop > 1) return 17;
  var caps = [11, 13, 15, 16];
  var sec = Mechanics.clamp(state.sectorIdx || 0, 0, caps.length - 1);
  return caps[sec];
}

function hasActiveCarrier(state) {
  var list = state.enemies || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].kind === "carrier") return true;
  }
  return false;
}

function canAirFire(e, player) {
  if (e.y < NO_FIRE_TOP || e.y > NO_FIRE_BOTTOM ||
      e.x < NO_FIRE_SIDE || e.x > Mechanics.ARENA_W - NO_FIRE_SIDE) {
    return false;
  }
  if (player && Math.hypot(player.x - e.x, player.y - e.y) < AIR_SEAL_DIST) {
    return false;
  }
  return true;
}

function nextEntityId(state) {
  state.nextEntityId = (state.nextEntityId || 1);
  var id = state.nextEntityId;
  state.nextEntityId++;
  return id;
}

function nextSquadId(state) {
  state.nextSquadId = (state.nextSquadId || 1);
  var id = state.nextSquadId;
  state.nextSquadId++;
  return id;
}

function resetAirEnemies(state) {
  if (!state) return;
  state.enemies = [];
  state.nextEntityId = state.nextEntityId || 1;
  state.nextSquadId = state.nextSquadId || 1;
}

function createAirUnit(state, kind, props) {
  var spec = AIR_ARCHETYPES[kind] || AIR_ARCHETYPES.drone;
  var diff = props.diff || getDiff(state, props);
  var hp = Math.max(1, Math.round(spec.baseHp * diff));
  var unit = {
    id: nextEntityId(state),
    domain: "air",
    kind: spec.kind,
    x: props.x,
    y: props.y,
    vx: props.vx || 0,
    vy: props.vy || 0,
    r: spec.r,
    hp: hp,
    maxHp: hp,
    pts: spec.pts,
    age: props.age || 0,
    bank: 0,
    aimAngle: Math.PI * 0.5,
    recoil: 0,
    fireCd: props.fireCd !== undefined ? props.fireCd : 1.0,
    telegraph: 0,
    telegraphMax: spec.telegraphSec,
    statePhase: props.statePhase || "enter",
    burstToggle: 0,
    burstShotsLeft: 0,
    burstGap: 0,
    diveAngle: Math.PI * 0.5,
    hoverTime: props.hoverTime || 0,
    targetY: props.targetY || 48,
    baseX: props.baseX !== undefined ? props.baseX : props.x,
    amp: props.amp || 0,
    freq: props.freq || 2.6,
    movePattern: props.movePattern || "standard",
    squadId: props.squadId || 0,
    isSupply: !!props.isSupply,
    supplyHint: props.supplyHint || "",
    shieldHp: spec.baseShieldHp ? Math.round(spec.baseShieldHp * diff) : 0,
    shieldMaxHp: spec.baseShieldHp ? Math.round(spec.baseShieldHp * diff) : 0,
    shieldActive: spec.kind === "shielder",
    shieldFlash: 0,
    shieldCycle: props.shieldCycle || 1.8,
    hitFlash: 0
  };
  return unit;
}

function normalizePattern(pattern) {
  switch (pattern) {
    case "sine_stream":
    case "drone_squad":
    case "squad":
      return "sine_stream";
    case "v_wedge":
    case "wedge":
      return "v_wedge";
    case "cross_pincer":
    case "drone_pincer":
    case "pincer":
      return "cross_pincer";
    case "dive_lane":
    case "leak_dive":
    case "leaks":
      return "dive_lane";
    case "flank_wall":
    case "spider_line":
    case "spiders":
      return "flank_wall";
    case "sniper_nest":
    case "snipers":
      return "sniper_nest";
    case "gunship_escort":
    case "carrier":
    case "gunship":
      return "gunship_escort";
    case "supply_squad":
    case "supply":
      return "supply_squad";
    default:
      return "sine_stream";
  }
}

// =============================================================================
// FORMATIONS & WAVE DISPATCH
// =============================================================================
function spawnFormation(state, pattern, opts) {
  opts = opts || {};
  if (!state.enemies) state.enemies = [];
  var rng = state.rng || Math.random;
  var sec = (typeof opts.sectorIdx === "number") ? opts.sectorIdx : (state.sectorIdx || 0);
  var diff = getDiff(state, opts);
  var norm = normalizePattern(pattern);
  var maxAir = getMaxAirEnemies(state);
  var room = Math.max(0, maxAir - state.enemies.length);
  if (room <= 0) return [];

  var spawned = [];
  function pushAir(unit) {
    if (state.enemies.length >= maxAir) return false;
    state.enemies.push(unit);
    spawned.push(unit);
    return true;
  }
  var side = (opts.side === -1 || opts.side === 1) ? opts.side : (rng() < 0.5 ? -1 : 1);
  var sqId = 0;

  if (norm === "sine_stream") {
    var count = Math.min(opts.count || (sec >= 2 ? 7 : 6), room);
    var baseX = opts.x !== undefined ? opts.x : (side < 0 ? (38 + rng() * 50) : (Mechanics.ARENA_W - 38 - rng() * 50));
    var amp = 26 + rng() * 22;
    sqId = nextSquadId(state);
    for (var i = 0; i < count; i++) {
      var u = createAirUnit(state, "drone", {
        diff: diff,
        x: Mechanics.clamp(baseX, 18, Mechanics.ARENA_W - 18),
        y: -12 - i * 16,
        baseX: baseX,
        amp: amp * side,
        freq: 2.6,
        vy: 62 + sec * 5,
        movePattern: "sine",
        age: -i * 0.21,
        fireCd: (sec === 0 ? 1.65 : 0.72) + (i % 3) * 0.55 + rng() * 0.35,
        squadId: sqId
      });
      pushAir(u);
    }
  } else if (norm === "v_wedge") {
    var wCount = Math.min(opts.count || 5, room);
    var cx = opts.x !== undefined ? opts.x : (56 + rng() * (Mechanics.ARENA_W - 112));
    var driftVx = side * (22 + sec * 3);
    sqId = nextSquadId(state);
    var half = (wCount - 1) * 0.5;
    for (var wi = 0; wi < wCount; wi++) {
      var off = wi - half;
      var wx = Mechanics.clamp(cx + off * 20, 16, Mechanics.ARENA_W - 16);
      var wy = -12 - Math.abs(off) * 14;
      var isApexSpider = (wi === Math.floor(half) && sec >= 1 && wCount >= 5);
      var wu = createAirUnit(state, isApexSpider ? "spider" : "drone", {
        diff: diff,
        x: wx,
        y: wy,
        vx: driftVx,
        vy: isApexSpider ? 64 : (68 + sec * 5),
        targetY: isApexSpider ? (52 + rng() * 20) : 48,
        hoverTime: isApexSpider ? 2.8 : 0,
        movePattern: isApexSpider ? "standard" : "wedge",
        fireCd: (sec === 0 ? 1.45 : 0.75) + Math.abs(off) * 0.35,
        squadId: isApexSpider ? 0 : sqId
      });
      pushAir(wu);
    }
  } else if (norm === "cross_pincer") {
    var perSide = opts.count ? Math.max(1, Math.floor(opts.count / 2)) : 3;
    perSide = Math.min(perSide, Math.max(1, Math.floor(room / 2)));
    sqId = nextSquadId(state);
    for (var s = 0; s < 2; s++) {
      var dir = s === 0 ? 1 : -1;
      var startX = s === 0 ? 22 : (Mechanics.ARENA_W - 22);
      for (var pi = 0; pi < perSide; pi++) {
        var pu = createAirUnit(state, "drone", {
          diff: diff,
          x: startX,
          y: -14 - pi * 18,
          vx: dir * (40 + sec * 4),
          vy: 58 + sec * 4,
          movePattern: "pincer",
          fireCd: 0.85 + pi * 0.38,
          squadId: sqId
        });
        pushAir(pu);
      }
    }
  } else if (norm === "dive_lane") {
    var lCount = Math.min(opts.count || (sec >= 2 ? 4 : 3), room);
    for (var li = 0; li < lCount; li++) {
      var lx = opts.x !== undefined
        ? Mechanics.clamp(opts.x + (li - (lCount - 1) * 0.5) * 32, 20, Mechanics.ARENA_W - 20)
        : (24 + rng() * (Mechanics.ARENA_W - 48));
      var lu = createAirUnit(state, "leak", {
        diff: diff,
        x: lx,
        y: -14 - li * 20,
        vx: 0,
        vy: 76 + sec * 4,
        statePhase: "cruise",
        fireCd: 0.35 + li * 0.15
      });
      pushAir(lu);
    }
  } else if (norm === "flank_wall") {
    var activeSpiders = 0;
    for (var aci = 0; aci < state.enemies.length; aci++) {
      if (state.enemies[aci].kind === "spider") activeSpiders++;
    }
    var maxSimSpiders = sec >= 2 ? 3 : 2;
    var spCount = Math.min(opts.count || (sec >= 2 ? 3 : 2), room, Math.max(0, maxSimSpiders - activeSpiders));
    var tyBase = opts.targetY || (46 + rng() * 24);
    for (var si = 0; si < spCount; si++) {
      var sx = (Mechanics.ARENA_W / (spCount + 1)) * (si + 1) + (rng() - 0.5) * 18;
      var spu = createAirUnit(state, "spider", {
        diff: diff,
        x: Mechanics.clamp(sx, 20, Mechanics.ARENA_W - 20),
        y: -16 - si * 10,
        targetY: tyBase + (si % 2) * 14,
        vx: (si % 2 === 0 ? 1 : -1) * (38 + sec * 3),
        vy: 68,
        hoverTime: 3.8 + rng() * 0.9,
        fireCd: 0.80 + si * 0.35
      });
      pushAir(spu);
    }
    // Escort with 1 shielder in front of the wall from Sector 2+
    var remAfterSp = Math.max(0, maxAir - state.enemies.length);
    var shCount = sec >= 1 ? Math.min(1, remAfterSp) : 0;
    for (var shi = 0; shi < shCount; shi++) {
      var shx = (Mechanics.ARENA_W / (shCount + 1)) * (shi + 1);
      var shu = createAirUnit(state, "shielder", {
        diff: diff,
        x: Mechanics.clamp(shx, 24, Mechanics.ARENA_W - 24),
        y: -6 - shi * 10,
        targetY: tyBase + 26,
        vx: (shi % 2 === 0 ? -1 : 1) * 34,
        vy: 64,
        hoverTime: 4.2,
        fireCd: 1.45 + shi * 0.45
      });
      pushAir(shu);
    }
  } else if (norm === "sniper_nest") {
    var snCount = Math.min(opts.count || 2, room);
    var snTargetY = opts.targetY || (30 + rng() * 20);
    for (var sni = 0; sni < snCount; sni++) {
      var snx = snCount === 1
        ? (opts.x !== undefined ? opts.x : Mechanics.ARENA_W * 0.5)
        : (sni === 0 ? (34 + rng() * 32) : (Mechanics.ARENA_W - 34 - rng() * 32));
      var snu = createAirUnit(state, "sniper", {
        diff: diff,
        x: snx,
        y: -16 - sni * 10,
        targetY: snTargetY + sni * 10,
        vx: (sni === 0 ? 1 : -1) * 24,
        vy: 60,
        hoverTime: 5.4,
        fireCd: 1.15 + sni * 0.65
      });
      pushAir(snu);
    }
    if (state.enemies.length < maxAir) {
      var guardKind = sec >= 1 ? "shielder" : "drone";
      var gu = createAirUnit(state, guardKind, {
        diff: diff,
        x: Mechanics.ARENA_W * 0.5,
        y: -10,
        targetY: snTargetY + 28,
        vx: side * 32,
        vy: 62,
        hoverTime: 4.6,
        fireCd: 1.4
      });
      pushAir(gu);
    }
  } else if (norm === "gunship_escort") {
    if (hasActiveCarrier(state)) {
      // Never allow >1 active carrier; fall back to flank_wall escort
      return spawnFormation(state, "flank_wall", opts);
    }
    var fromLeft = side < 0;
    var cxPos = opts.x !== undefined ? opts.x : (fromLeft ? 54 : (Mechanics.ARENA_W - 54));
    var carrier = createAirUnit(state, "carrier", {
      diff: diff,
      x: Mechanics.clamp(cxPos, 34, Mechanics.ARENA_W - 34),
      y: -22,
      targetY: opts.targetY || (42 + rng() * 18),
      vx: (fromLeft ? 1 : -1) * (30 + sec * 4),
      vy: 48,
      hoverTime: 6.5,
      fireCd: 1.05
    });
    pushAir(carrier);

    // Escorts (strictly within remaining maxAir room)
    var remAfterCarrier = Math.max(0, maxAir - state.enemies.length);
    if (sec >= 2 && remAfterCarrier >= 1) {
      var shEscort = createAirUnit(state, "shielder", {
        diff: diff,
        x: carrier.x,
        y: -6,
        targetY: carrier.targetY + 26,
        vx: -carrier.vx * 0.85,
        vy: 54,
        hoverTime: 5.5,
        fireCd: 1.5
      });
      pushAir(shEscort);
    } else if (remAfterCarrier >= 1) {
      sqId = nextSquadId(state);
      for (var ei = -1; ei <= 1; ei += 2) {
        if (state.enemies.length >= maxAir) break;
        var wing = createAirUnit(state, "drone", {
          diff: diff,
          x: Mechanics.clamp(carrier.x + ei * 28, 16, Mechanics.ARENA_W - 16),
          y: -14,
          vx: ei * 18,
          vy: 58 + sec * 4,
          movePattern: "wedge",
          fireCd: 1.0 + (ei > 0 ? 0.35 : 0),
          squadId: sqId
        });
        pushAir(wing);
      }
    }
  } else if (norm === "supply_squad") {
    var supCount = Math.min(opts.count || 4, room);
    var supX = opts.x !== undefined ? opts.x : (48 + rng() * (Mechanics.ARENA_W - 96));
    var hint = opts.supplyHint || "weapon";
    sqId = nextSquadId(state);
    for (var si2 = 0; si2 < supCount; si2++) {
      var su = createAirUnit(state, "drone", {
        diff: diff,
        x: Mechanics.clamp(supX, 20, Mechanics.ARENA_W - 20),
        y: -12 - si2 * 16,
        baseX: supX,
        amp: (24 + rng() * 14) * side,
        freq: 2.3,
        vy: 56 + sec * 4,
        movePattern: "sine",
        age: -si2 * 0.22,
        fireCd: 1.15 + si2 * 0.35,
        squadId: sqId,
        isSupply: true,
        supplyHint: hint
      });
      pushAir(su);
    }
  }

  return spawned;
}

function spawnAirWave(state, waveSpec) {
  if (!state) return [];
  if (typeof waveSpec === "string") {
    return spawnFormation(state, waveSpec, {});
  }
  if (waveSpec && typeof waveSpec === "object" && waveSpec.pattern) {
    return spawnFormation(state, waveSpec.pattern, waveSpec);
  }

  // Procedural fallback selection
  state.waveCounter = (state.waveCounter || 0) + 1;
  var rng = state.rng || Math.random;
  var sec = state.sectorIdx || 0;
  var roll = rng();

  if (state.waveCounter >= 4 && !hasActiveCarrier(state) && roll > 0.85) {
    return spawnFormation(state, "gunship_escort", {});
  }
  if (sec >= 1 && roll > 0.72) {
    return spawnFormation(state, "sniper_nest", {});
  }
  if (roll < 0.30) {
    return spawnFormation(state, "sine_stream", {});
  }
  if (roll < 0.48) {
    return spawnFormation(state, rng() < 0.5 ? "v_wedge" : "cross_pincer", {});
  }
  if (roll < 0.70) {
    return spawnFormation(state, "flank_wall", {});
  }
  return spawnFormation(state, "dive_lane", {});
}

// =============================================================================
// UPDATE AI, TELEGRAPHS & COLLISIONS
// =============================================================================
function updateAirEnemies(state, dt) {
  if (!state || !state.enemies) return;
  var p = state.player;
  var sec = state.sectorIdx || 0;
  var loop = state.loopNum || 1;
  var spdMul = getLoopSpeedMul(state);
  var arenaW = Mechanics.ARENA_W;
  var arenaH = Mechanics.ARENA_H;

  for (var i = state.enemies.length - 1; i >= 0; i--) {
    var e = state.enemies[i];
    if (e.domain && e.domain !== "air") continue;

    e.age += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.shieldFlash > 0) e.shieldFlash = Math.max(0, e.shieldFlash - dt);
    if (e.recoil > 0) e.recoil = Math.max(0, e.recoil - dt * 12);

    var prevX = e.x;

    // -------------------------------------------------------------------------
    // 1. BIT-DRONE
    // -------------------------------------------------------------------------
    if (e.kind === "drone") {
      e.y += e.vy * dt;
      if (e.movePattern === "sine") {
        e.x = Mechanics.clamp(e.baseX + Math.sin(Math.max(0, e.age) * e.freq) * e.amp, 12, arenaW - 12);
        e.vx = (e.x - prevX) / Math.max(0.001, dt);
      } else {
        e.x += e.vx * dt;
        if (e.x < 12) { e.x = 12; e.vx = Math.abs(e.vx); }
        if (e.x > arenaW - 12) { e.x = arenaW - 12; e.vx = -Math.abs(e.vx); }
      }

      if (e.telegraph > 0) {
        if (!canAirFire(e, p)) {
          e.telegraph = 0;
        } else {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            var dSpd = Math.min(155, (78 + sec * 11) * spdMul);
            Mechanics.fireAimedSpread(state, e.x, e.y + 6, dSpd, 1, 0, "brightRed", "aimed", 2.6);
            e.fireCd = sec === 0 ? 2.25 : (sec === 1 ? 1.60 : (sec === 2 ? 1.32 : 1.20));
          }
        }
      } else {
        e.fireCd -= dt;
        if (e.fireCd <= 0 && canAirFire(e, p)) {
          e.telegraph = e.telegraphMax;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 2. MEMORY-LEAK INTERCEPTOR (Cruise -> Lock -> Dive)
    // -------------------------------------------------------------------------
    else if (e.kind === "leak") {
      if (e.statePhase === "cruise") {
        e.y += e.vy * dt;
        var trackVx = Mechanics.clamp((p.x - e.x) * 1.35, -56, 56);
        e.vx = trackVx;
        e.x = Mechanics.clamp(e.x + trackVx * dt, 14, arenaW - 14);

        if (e.y >= 54 && e.y <= 122 && canAirFire(e, p)) {
          e.statePhase = "lock";
          e.telegraph = 0.50;
          e.telegraphMax = 0.50;
          var rawAng = Math.atan2(p.y - e.y, p.x - e.x);
          var offset = rawAng - Math.PI * 0.5;
          // Normalize offset to [-PI, PI]
          while (offset > Math.PI) offset -= Math.PI * 2;
          while (offset < -Math.PI) offset += Math.PI * 2;
          e.diveAngle = Math.PI * 0.5 + Mechanics.clamp(offset, -0.42, 0.42);
        }
      } else if (e.statePhase === "lock") {
        e.vx = 0;
        e.y += 20 * dt;
        if (e.y > NO_FIRE_BOTTOM) {
          // Abort dive lock near bottom edge
          e.statePhase = "dive";
          e.diveAngle = Math.PI * 0.5;
          e.fireCd = 99;
          e.telegraph = 0;
        } else {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            e.statePhase = "dive";
            var diveSpd = Math.min(205, 162 + sec * 10);
            e.vx = Math.cos(e.diveAngle) * diveSpd;
            e.vy = Math.sin(e.diveAngle) * diveSpd;
            e.telegraph = 0.35; // brief muzzle charge before twin bolts
            e.telegraphMax = 0.50;
            e.burstShotsLeft = 1;
          }
        }
      } else {
        // "dive"
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.burstShotsLeft > 0) {
          if (!canAirFire(e, p)) {
            e.burstShotsLeft = 0;
            e.telegraph = 0;
          } else {
            e.telegraph -= dt;
            if (e.telegraph <= 0) {
              var lSpd = Math.min(172, (124 + sec * 12) * spdMul);
              var angL = e.diveAngle - 0.08;
              var angR = e.diveAngle + 0.08;
              Mechanics.fireEnemyBullet(state, e.x - 3, e.y + 6, Math.cos(angL) * lSpd, Math.sin(angL) * lSpd, "brightMagenta", 2.5, "snipe");
              Mechanics.fireEnemyBullet(state, e.x + 3, e.y + 6, Math.cos(angR) * lSpd, Math.sin(angR) * lSpd, "brightMagenta", 2.5, "snipe");
              e.burstShotsLeft = 0;
            }
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 3. THERMAL SPIDER
    // -------------------------------------------------------------------------
    else if (e.kind === "spider") {
      if (e.y < e.targetY && e.statePhase === "enter") {
        e.y += e.vy * dt;
        if (e.y >= e.targetY) {
          e.y = e.targetY;
          e.statePhase = "hover";
        }
      } else if (e.hoverTime > 0) {
        e.statePhase = "hover";
        e.hoverTime -= dt;
        e.x = Mechanics.clamp(e.x + e.vx * dt, 18, arenaW - 18);
        if (e.x <= 18.5 || e.x >= arenaW - 18.5) e.vx = -e.vx;
        e.y = e.targetY + Math.sin(e.age * 2.4) * 6;
      } else {
        e.statePhase = "exit";
        e.y += (e.vy * 1.15) * dt;
      }

      if (e.telegraph > 0) {
        if (!canAirFire(e, p)) {
          e.telegraph = 0;
        } else {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            var sCount = (sec >= 3 || loop > 1) ? 5 : (sec === 2 ? 4 : 3);
            var sBase = sec === 0 ? 68 : (74 + sec * 9);
            var sSpd = Math.min(135, sBase * spdMul);
            Mechanics.fireAimedSpread(state, e.x, e.y + 8, sSpd, sCount, 0.25, "brightYellow", "curtain", 2.8);
            e.fireCd = sec === 0 ? 1.95 : (sec === 1 ? 1.50 : (sec === 2 ? 1.32 : 1.26));
          }
        }
      } else {
        e.fireCd -= dt;
        if (e.fireCd <= 0 && canAirFire(e, p)) {
          e.telegraph = e.telegraphMax;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 4. PARITY-SHIELD ESCORT
    // -------------------------------------------------------------------------
    else if (e.kind === "shielder") {
      if (e.y < e.targetY && e.statePhase === "enter") {
        e.y += e.vy * dt;
        if (e.y >= e.targetY) {
          e.y = e.targetY;
          e.statePhase = "patrol";
        }
      } else if (e.hoverTime > 0) {
        e.hoverTime -= dt;
        e.x = Mechanics.clamp(e.x + e.vx * dt, 22, arenaW - 22);
        if (e.x <= 22.5 || e.x >= arenaW - 22.5) e.vx = -e.vx;
      } else {
        e.y += (e.vy * 1.05) * dt;
      }

      if (e.statePhase === "openCharge") {
        if (!canAirFire(e, p)) {
          e.telegraph = 0;
          e.statePhase = "patrol";
          e.shieldActive = e.shieldHp > 0;
        } else {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            var shSpd = Math.min(155, (94 + sec * 10) * spdMul);
            Mechanics.fireAimedSpread(state, e.x, e.y + 6, shSpd, 1, 0, "brightCyan", "aimed", 2.7);
            e.statePhase = "openBurst";
            e.burstGap = 0.14;
            e.burstShotsLeft = 1;
          }
        }
      } else if (e.statePhase === "openBurst") {
        e.burstGap -= dt;
        if (e.burstGap <= 0) {
          if (e.burstShotsLeft > 0 && canAirFire(e, p)) {
            var shSpd2 = Math.min(155, (98 + sec * 10) * spdMul);
            Mechanics.fireAimedSpread(state, e.x, e.y + 6, shSpd2, 1, 0, "brightCyan", "aimed", 2.7);
            e.burstShotsLeft = 0;
            e.telegraph = 0.25; // exposed recovery
          } else {
            e.telegraph -= dt;
            if (e.telegraph <= 0) {
              e.statePhase = "patrol";
              e.shieldActive = e.shieldHp > 0;
              e.fireCd = sec >= 2 ? 1.75 : 2.0;
            }
          }
        }
      } else {
        e.shieldActive = e.shieldHp > 0;
        e.fireCd -= dt;
        if (e.fireCd <= 0 && canAirFire(e, p)) {
          e.statePhase = "openCharge";
          e.shieldActive = false;
          e.telegraph = 0.55;
          e.telegraphMax = 0.55;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 5. CLOCK-JITTER SNIPER (1.78s CD -> 0.40s Track -> 0.22s Lock -> 2 Darts)
    // -------------------------------------------------------------------------
    else if (e.kind === "sniper") {
      if (e.y < e.targetY && e.statePhase === "enter") {
        e.y += e.vy * dt;
        if (e.y >= e.targetY) {
          e.y = e.targetY;
          e.statePhase = "patrol";
        }
      } else if (e.hoverTime > 0) {
        e.hoverTime -= dt;
        e.x = Mechanics.clamp(e.x + e.vx * dt, 20, arenaW - 20);
        if (e.x <= 20.5 || e.x >= arenaW - 20.5) e.vx = -e.vx;
      } else {
        e.y += (e.vy * 1.1) * dt;
      }

      if (e.statePhase === "laserTrack") {
        if (!canAirFire(e, p)) {
          e.statePhase = "patrol";
          e.telegraph = 0;
        } else {
          e.aimAngle = Math.atan2(p.y - e.y, p.x - e.x);
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            e.statePhase = "laserLock";
            e.telegraph = 0.22;
            e.telegraphMax = 0.62;
          }
        }
      } else if (e.statePhase === "laserLock") {
        if (!canAirFire(e, p)) {
          e.statePhase = "patrol";
          e.telegraph = 0;
        } else {
          // Angle stays frozen so player can sidestep cleanly!
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            e.statePhase = "snipeBurst";
            e.burstShotsLeft = sec >= 2 ? 3 : 2;
            e.burstGap = 0;
          }
        }
      } else if (e.statePhase === "snipeBurst") {
        e.burstGap -= dt;
        if (e.burstGap <= 0) {
          if (e.burstShotsLeft > 0 && canAirFire(e, p)) {
            var snSpd = Math.min(205, (164 + sec * 10) * spdMul);
            var svx = Math.cos(e.aimAngle) * snSpd;
            var svy = Math.sin(e.aimAngle) * snSpd;
            Mechanics.fireEnemyBullet(state, e.x + Math.cos(e.aimAngle) * 9, e.y + Math.sin(e.aimAngle) * 9, svx, svy, "brightRed", 2.4, "snipe");
            e.recoil = 3.0;
            e.burstShotsLeft--;
            e.burstGap = 0.08;
          } else {
            e.statePhase = "patrol";
            e.fireCd = sec >= 2 ? 1.48 : 1.78;
          }
        }
      } else {
        e.aimAngle = Math.atan2(p.y - e.y, p.x - e.x);
        e.fireCd -= dt;
        if (e.fireCd <= 0 && canAirFire(e, p)) {
          e.statePhase = "laserTrack";
          e.telegraph = 0.40;
          e.telegraphMax = 0.62;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 6. HEAVY PCIE BUS GUNSHIP (Multi-Phase Mini-Threat)
    // -------------------------------------------------------------------------
    else if (e.kind === "carrier") {
      var phaseB = e.hp <= e.maxHp * 0.5;
      if (e.y < e.targetY && e.statePhase === "enter") {
        e.y += e.vy * dt;
        if (e.y >= e.targetY) {
          e.y = e.targetY;
          e.statePhase = "patrol";
        }
      } else if (e.hoverTime > 0) {
        e.statePhase = "patrol";
        e.hoverTime -= dt;
        var spdCap = phaseB ? 24 : (30 + sec * 4);
        var dir = e.vx >= 0 ? 1 : -1;
        e.x = Mechanics.clamp(e.x + dir * spdCap * dt, 26, arenaW - 26);
        if (e.x <= 26.5) e.vx = Math.abs(e.vx);
        if (e.x >= arenaW - 26.5) e.vx = -Math.abs(e.vx);
      } else {
        e.statePhase = "exit";
        e.y += (e.vy * 1.1) * dt;
      }

      if (e.telegraph > 0) {
        if (!canAirFire(e, p)) {
          e.telegraph = 0;
        } else {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            e.burstToggle = (e.burstToggle || 0) + 1;
            if (e.burstToggle % 2 === 1) {
              var spokes = phaseB ? (sec === 0 ? 10 : (sec >= 2 ? 14 : 12)) : (sec >= 2 ? 11 : 8);
              var ringSpd = Math.min(135, (72 + sec * 10) * spdMul);
              for (var cs = 0; cs < spokes; cs++) {
                var ca = e.age * 0.9 + (Math.PI * 2 * cs) / spokes;
                Mechanics.fireEnemyBullet(state, e.x, e.y + 4, Math.cos(ca) * ringSpd, Math.sin(ca) * ringSpd, "brightMagenta", 2.9, "curtain");
              }
            } else {
              var wCount2 = phaseB ? 3 : 2;
              var wSpd = Math.min(155, (84 + sec * 11) * spdMul);
              Mechanics.fireAimedSpread(state, e.x - 11, e.y + 8, wSpd, wCount2, 0.18, "brightCyan", "aimed", 2.7);
              Mechanics.fireAimedSpread(state, e.x + 11, e.y + 8, wSpd, wCount2, 0.18, "brightCyan", "aimed", 2.7);
            }
            e.fireCd = phaseB ? (sec === 0 ? 1.25 : (sec >= 2 ? 0.90 : 1.00)) : (sec === 0 ? 1.45 : (sec >= 2 ? 1.08 : 1.20));
          }
        }
      } else {
        e.fireCd -= dt;
        if (e.fireCd <= 0 && canAirFire(e, p)) {
          e.telegraph = e.telegraphMax;
        }
      }
    }

    // Banking smoothing
    var targetBank = Mechanics.clamp(e.vx / 90, -0.4, 0.4);
    e.bank += (targetBank - e.bank) * Math.min(1, 10 * dt);

    // Player body collision check
    var hitDist = e.r * 0.88 + Mechanics.PLAYER_HIT_R;
    if (Math.hypot(e.x - p.x, e.y - p.y) < hitDist) {
      Mechanics.applyHitPlayer(state);
      damageAirEnemy(state, i, 5, { x: p.x, y: p.y, pierce: true, fromBomb: false });
      continue;
    }

    if (e.y > arenaH + 28 || (e.age > 2.0 && e.y < -48)) {
      state.enemies.splice(i, 1);
    }
  }
}

// =============================================================================
// DAMAGE, SHIELD DEFLECTION, SQUAD-CLEAR & EMP
// =============================================================================
function damageAirEnemy(state, enemyIdx, dmg, hitInfo) {
  if (!state || !state.enemies) return { hit: false, killed: false, shielded: false };
  var en = state.enemies[enemyIdx];
  if (!en) return { hit: false, killed: false, shielded: false };
  hitInfo = hitInfo || {};

  var shieldedHit = false;
  if (en.kind === "shielder" && en.shieldActive && en.shieldHp > 0) {
    var frontal = (hitInfo.vy === undefined || hitInfo.vy <= 0) && (hitInfo.y === undefined || hitInfo.y >= en.y - 4);
    var bypass = !!hitInfo.fromBomb || !!hitInfo.pierce || hitInfo.kind === "rail" || hitInfo.kind === "missile";
    if (frontal && !bypass) {
      shieldedHit = true;
      en.shieldHp = Math.max(0, en.shieldHp - dmg);
      en.shieldFlash = 0.14;
      en.hp -= dmg * 0.35;
      en.hitFlash = 0.08;
      if (en.shieldHp <= 0) {
        en.shieldActive = false;
        Mechanics.spawnBurst(state, en.x, en.y + 4, "brightCyan", 12, 1.0);
        Mechanics.spawnPopup(state, en.x, en.y - 10, "SHIELD BROKEN!", "brightCyan");
        Mechanics.emitSfx(state, "clear2");
      } else {
        Mechanics.spawnBurst(state, hitInfo.x !== undefined ? hitInfo.x : en.x, hitInfo.y !== undefined ? hitInfo.y : en.y + 6, "brightCyan", 2, 0.4);
      }
    } else {
      en.hp -= dmg;
      en.hitFlash = 0.11;
    }
  } else {
    // Exposed shielder window takes 1.25x bonus damage
    var mul = (en.kind === "shielder" && !en.shieldActive && en.shieldHp > 0) ? 1.25 : 1.0;
    en.hp -= dmg * mul;
    en.hitFlash = 0.11;
  }

  if (en.hp > 0) {
    return { hit: true, killed: false, shielded: shieldedHit };
  }

  // Lethal Kill
  state.enemies.splice(enemyIdx, 1);

  var awarded = Mechanics.registerKillScore(state, { kind: en.kind, pts: en.pts }, !!hitInfo.fromBomb);
  var ptsText = (typeof awarded === "number" && isFinite(awarded)) ? awarded : en.pts;

  var burstCol = (en.kind === "spider" || en.kind === "carrier") ? "brightYellow"
               : (en.kind === "shielder" ? "brightCyan"
               : (en.kind === "leak" ? "brightMagenta" : "brightRed"));
  var isHeavy = (en.kind === "spider" || en.kind === "carrier" || en.kind === "shielder" || en.kind === "sniper");
  var burstCount = en.kind === "carrier" ? 24 : (isHeavy ? 15 : 10);
  var shockMaxR = en.kind === "carrier" ? 38 : (isHeavy ? 25 : 16);

  Mechanics.spawnBurst(state, en.x, en.y, burstCol, burstCount, en.kind === "carrier" ? 1.3 : (isHeavy ? 1.15 : 0.9));
  Mechanics.spawnShockwave(state, en.x, en.y, shockMaxR, burstCol, en.kind === "carrier" ? 2.2 : 1.5);

  if (!hitInfo.fromBomb) {
    Mechanics.emitSfx(state, en.kind === "carrier" ? "clear3" : (isHeavy ? "clear2" : "stomp"));
  }

  // Check if clearing last member of a squadron
  var squadCleared = false;
  if (en.squadId) {
    squadCleared = true;
    for (var k = 0; k < state.enemies.length; k++) {
      if (state.enemies[k].squadId === en.squadId) {
        squadCleared = false;
        break;
      }
    }
  }

  if (squadCleared) {
    if (en.isSupply) {
      var dropKind = en.supplyHint || "weapon";
      if (dropKind === "weapon" && state.player) {
        var allowWeapon = state.player.weaponLv < 3 ||
          (state.player.weaponLv < Mechanics.MAX_WEAPON_LV && (state.weaponDropCd || 0) <= 6.0);
        if (!allowWeapon) {
          dropKind = state.player.shields < Mechanics.MAX_SHIELDS ? "shield"
                   : (state.player.bombs < Mechanics.MAX_BOMBS ? "bomb" : "shard");
        }
      }
      Mechanics.spawnPickup(state, en.x, en.y, dropKind);
      Mechanics.spawnPickup(state, en.x - 6, en.y + 4, "shard");
      Mechanics.spawnPopup(state, en.x, en.y - 8, "SUPPLY CLEAR!", "brightCyan");
      Mechanics.emitSfx(state, "pkg", 2);
    } else {
      var sqBonus = Math.round(200 * Mechanics.getRankInfo(state).mult);
      state.score = (state.score || 0) + sqBonus;
      Mechanics.spawnPopup(state, en.x, en.y - 7, "SQUAD CLEAR! +" + sqBonus, "brightCyan");
      Mechanics.tryDropLoot(state, en.x, en.y, "squad");
    }
  } else if (en.kind === "carrier") {
    Mechanics.spawnPopup(state, en.x, en.y - 8, "GUNSHIP DOWN! +" + ptsText, "brightYellow");
    Mechanics.tryDropLoot(state, en.x, en.y, "carrier");
  } else {
    Mechanics.tryDropLoot(state, en.x, en.y, isHeavy ? "heavy" : "drone");
  }

  return { hit: true, killed: true, shielded: shieldedHit };
}

function applyEmpToAir(state, dmg) {
  if (!state || !state.enemies) return;
  for (var i = state.enemies.length - 1; i >= 0; i--) {
    var en = state.enemies[i];
    if (en.domain && en.domain !== "air") continue;
    damageAirEnemy(state, i, dmg, { x: en.x, y: en.y, pierce: true, fromBomb: true });
  }
}

function getAirTargets(state) {
  var out = [];
  if (!state || !state.enemies) return out;
  for (var i = 0; i < state.enemies.length; i++) {
    var e = state.enemies[i];
    if (e.domain && e.domain !== "air") continue;
    if (e.y < -10 || e.y > Mechanics.ARENA_H + 10) continue;
    var prio = e.kind === "carrier" ? 3.0
             : ((e.kind === "sniper" || e.kind === "shielder" || e.kind === "spider") ? 2.0
             : (e.kind === "leak" ? 1.5 : 1.0));
    out.push({ id: e.id, x: e.x, y: e.y, r: e.r, priority: prio });
  }
  return out;
}

// =============================================================================
// CANVAS2D RENDERER (Strict Basic Primitives, Theme-Adaptive via pal.*)
// =============================================================================
function renderAirEnemies(ctx, ox, oy, state, pal) {
  if (!state || !state.enemies) return;
  var list = state.enemies;

  // Pass 1: Underlay Telegraphs (Dive corridors, Sniper laser-locks, Charge rings)
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    if (e.domain && e.domain !== "air") continue;
    var x = ox + e.x;
    var y = oy + e.y;

    if (e.kind === "leak" && e.statePhase === "lock" && e.telegraph > 0) {
      var tFrac = 1 - Mechanics.clamp(e.telegraph / Math.max(0.01, e.telegraphMax), 0, 1);
      ctx.save();
      ctx.strokeStyle = pal.brightMagenta;
      ctx.lineWidth = 1.1 + tFrac * 0.5;
      ctx.globalAlpha = 0.25 + tFrac * 0.60;
      var cosA = Math.cos(e.diveAngle);
      var sinA = Math.sin(e.diveAngle);
      for (var seg = 10; seg < 150; seg += 12) {
        ctx.beginPath();
        ctx.moveTo(x + cosA * seg, y + sinA * seg);
        ctx.lineTo(x + cosA * (seg + 7), y + sinA * (seg + 7));
        ctx.stroke();
      }
      ctx.restore();
    } else if (e.kind === "sniper" && (e.statePhase === "laserTrack" || e.statePhase === "laserLock") && e.telegraph > 0) {
      var locked = e.statePhase === "laserLock";
      ctx.save();
      ctx.strokeStyle = locked
        ? (Math.sin(state.time * 45) > 0 ? pal.brightYellow : pal.brightRed)
        : pal.brightRed;
      ctx.lineWidth = locked ? 1.4 : 0.85;
      ctx.globalAlpha = locked ? 0.90 : 0.36;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(e.aimAngle) * 8, y + Math.sin(e.aimAngle) * 8);
      ctx.lineTo(x + Math.cos(e.aimAngle) * 230, y + Math.sin(e.aimAngle) * 230);
      ctx.stroke();
      ctx.restore();
    } else if (e.telegraph > 0 && (e.kind === "spider" || e.kind === "carrier" || e.kind === "drone" || e.statePhase === "openCharge")) {
      var chargeProg = 1 - Mechanics.clamp(e.telegraph / Math.max(0.01, e.telegraphMax), 0, 1);
      ctx.save();
      ctx.strokeStyle = e.kind === "carrier" ? pal.brightMagenta : pal.brightYellow;
      ctx.globalAlpha = 0.35 + chargeProg * 0.55;
      ctx.lineWidth = 1.2;
      var cr = Math.max(2.5, (1 - chargeProg) * (e.r + 5));
      ctx.beginPath();
      ctx.arc(x, y + 3, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass 2: Crisp Silhouettes, Shields, Animations & Hit-Flashes
  var flashCol = pal.isLight ? pal.brightYellow : pal.brightFg;
  for (var j = 0; j < list.length; j++) {
    var en = list[j];
    if (en.domain && en.domain !== "air") continue;
    drawAirEnemy(ctx, ox + en.x, oy + en.y, en, state, pal, flashCol);
  }
}

function drawAirEnemy(ctx, x, y, e, state, pal, flashCol) {
  var flash = e.hitFlash > 0;
  var outline = pal.darkerBg;

  // ---------------------------------------------------------------------------
  // 1. BIT-DRONE
  // ---------------------------------------------------------------------------
  if (e.kind === "drone") {
    var bankScale = 1 - Math.abs(e.bank || 0) * 0.24;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(bankScale, 1);

    // Rear thruster dots
    var tLen = 2.5 + Math.sin(state.time * 36 + e.id) * 1.1;
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(-3.5, -7 - tLen, 1.6, tLen);
    ctx.fillRect(2.0, -7 - tLen, 1.6, tLen);

    // Swept chevron hull
    ctx.fillStyle = flash ? flashCol : (e.isSupply ? pal.brightCyan : pal.brightRed);
    ctx.beginPath();
    ctx.moveTo(0, 7.2);
    ctx.lineTo(7.4, -1.8);
    ctx.lineTo(4.0, -6.5);
    ctx.lineTo(1.5, -4.5);
    ctx.lineTo(-1.5, -4.5);
    ctx.lineTo(-4.0, -6.5);
    ctx.lineTo(-7.4, -1.8);
    ctx.closePath();
    ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Core recess + glowing clock eye
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(-2.5, -3.5, 5, 5);
    ctx.fillStyle = e.telegraph > 0 ? pal.brightFg : pal.brightYellow;
    ctx.fillRect(-1.5, -2.0, 3, 2.5);
    if (e.isSupply) {
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(-1.5, 2.5, 3, 2);
    }
    ctx.restore();
    return;
  }

  // ---------------------------------------------------------------------------
  // 2. MEMORY-LEAK INTERCEPTOR
  // ---------------------------------------------------------------------------
  if (e.kind === "leak") {
    var flare = e.statePhase === "lock" ? 1.8 : 0;
    ctx.save();
    ctx.translate(x, y);
    if (e.statePhase === "dive" || e.statePhase === "lock") {
      ctx.rotate(e.diveAngle - Math.PI * 0.5);
    }

    // Dive streaks
    if (e.statePhase === "dive") {
      ctx.strokeStyle = pal.brightMagenta;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(-5.5, -6); ctx.lineTo(-5.5, -14);
      ctx.moveTo(5.5, -6); ctx.lineTo(5.5, -14);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = flash ? flashCol : pal.brightMagenta;
    ctx.beginPath();
    ctx.moveTo(0, 9.2);
    ctx.lineTo(6.8 + flare, -6.8);
    ctx.lineTo(2.4, -3.2);
    ctx.lineTo(0, -7.8);
    ctx.lineTo(-2.4, -3.2);
    ctx.lineTo(-6.8 - flare, -6.8);
    ctx.closePath();
    ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Central spine strip
    ctx.fillStyle = e.statePhase === "lock" ? pal.brightYellow : pal.brightFg;
    ctx.fillRect(-1, -3, 2, 7.5);
    ctx.restore();
    return;
  }

  // ---------------------------------------------------------------------------
  // 3. THERMAL SPIDER
  // ---------------------------------------------------------------------------
  if (e.kind === "spider") {
    var legAnim = Math.sin(e.age * 9.0) * 2.0;
    // 4 articulated crooked legs
    ctx.strokeStyle = flash ? flashCol : (pal.isLight ? outline : pal.brightRed);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    // Left upper & lower
    ctx.moveTo(x - 6, y - 3); ctx.lineTo(x - 11.5, y - 6 + legAnim * 0.6); ctx.lineTo(x - 13, y - 1 + legAnim);
    ctx.moveTo(x - 7, y + 1); ctx.lineTo(x - 12, y + 3 - legAnim * 0.6); ctx.lineTo(x - 11, y + 8 - legAnim);
    // Right upper & lower
    ctx.moveTo(x + 6, y - 3); ctx.lineTo(x + 11.5, y - 6 - legAnim * 0.6); ctx.lineTo(x + 13, y - 1 - legAnim);
    ctx.moveTo(x + 7, y + 1); ctx.lineTo(x + 12, y + 3 + legAnim * 0.6); ctx.lineTo(x + 11, y + 8 + legAnim);
    ctx.stroke();

    // Hexagonal heatsink carapace
    ctx.fillStyle = flash ? flashCol : pal.orange;
    ctx.beginPath();
    ctx.moveTo(x, y + 8.5);
    ctx.lineTo(x + 9.5, y + 1);
    ctx.lineTo(x + 6.5, y - 8.5);
    ctx.lineTo(x - 6.5, y - 8.5);
    ctx.lineTo(x - 9.5, y + 1);
    ctx.closePath();
    ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Dark visor + glowing thermal slit
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(x - 5), Math.round(y - 4.5), 10, 6);
    var slitH = e.telegraph > 0 ? 3.5 : 2.2;
    ctx.fillStyle = e.telegraph > 0 ? pal.brightFg : pal.brightYellow;
    ctx.fillRect(Math.round(x - 3.5), Math.round(y - 2.5), 7, slitH);
    return;
  }

  // ---------------------------------------------------------------------------
  // 4. PARITY-SHIELD ESCORT
  // ---------------------------------------------------------------------------
  if (e.kind === "shielder") {
    var openOffset = e.shieldActive ? 0 : 2.5;
    // U-bracket emitter arms
    ctx.fillStyle = flash ? flashCol : pal.cyan;
    ctx.fillRect(Math.round(x - 9 - openOffset), Math.round(y - 6), 4, 12);
    ctx.fillRect(Math.round(x + 5 + openOffset), Math.round(y - 6), 4, 12);
    // Core housing
    ctx.fillStyle = flash ? flashCol : pal.darkerBg;
    ctx.fillRect(Math.round(x - 6), Math.round(y - 7), 12, 13);
    ctx.strokeStyle = pal.isLight ? outline : pal.cyan;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(Math.round(x - 6) + 0.5, Math.round(y - 7) + 0.5, 11, 12);

    // Core crystal (pulses green/yellow when open)
    ctx.fillStyle = e.shieldActive ? pal.accent : pal.brightGreen;
    ctx.beginPath();
    ctx.arc(x, y, e.shieldActive ? 2.6 : 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Directional Front Parity Shield Arc
    if (e.shieldActive && e.shieldHp > 0) {
      ctx.save();
      ctx.strokeStyle = e.shieldFlash > 0 ? flashCol : pal.brightCyan;
      ctx.lineWidth = e.shieldFlash > 0 ? 2.8 : 2.0;
      ctx.globalAlpha = e.shieldFlash > 0 ? 1.0 : (0.70 + 0.25 * Math.sin(state.time * 12));
      ctx.beginPath();
      ctx.arc(x, y + 1, 11.5, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // ---------------------------------------------------------------------------
  // 5. CLOCK-JITTER SNIPER
  // ---------------------------------------------------------------------------
  if (e.kind === "sniper") {
    // Stabilizer wings
    ctx.fillStyle = flash ? flashCol : pal.blue;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 5);
    ctx.lineTo(x + 9, y - 5);
    ctx.lineTo(x + 6, y + 4);
    ctx.lineTo(x - 6, y + 4);
    ctx.closePath();
    ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Rotating twin-rail barrel along aimAngle
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(e.aimAngle);
    var rec = -(e.recoil || 0);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(rec - 3, -3.5, 11, 7);
    ctx.fillStyle = flash ? flashCol : pal.brightCyan;
    ctx.fillRect(rec + 2, -3.0, 9, 1.8);
    ctx.fillRect(rec + 2, 1.2, 9, 1.8);
    ctx.fillStyle = e.statePhase === "laserLock" ? pal.brightYellow : pal.brightRed;
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // ---------------------------------------------------------------------------
  // 6. HEAVY PCIE BUS GUNSHIP (CARRIER)
  // ---------------------------------------------------------------------------
  if (e.kind === "carrier") {
    var phaseB = e.hp <= e.maxHp * 0.5;
    // Gold edge-connector teeth along top rim
    ctx.fillStyle = pal.yellow;
    for (var tx = -11; tx <= 9; tx += 4) {
      ctx.fillRect(Math.round(x + tx), Math.round(y - 10.5), 2.5, 3);
    }

    // Armored chassis
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(x - 16), Math.round(y - 8), 32, 15);
    ctx.strokeStyle = flash ? flashCol : (phaseB ? pal.brightRed : pal.brightMagenta);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(x - 16) + 0.5, Math.round(y - 8) + 0.5, 31, 14);

    // Twin forward wing cannon pods
    ctx.fillStyle = flash ? flashCol : pal.orange;
    ctx.fillRect(Math.round(x - 14), Math.round(y + 5), 5, 6);
    ctx.fillRect(Math.round(x + 9), Math.round(y + 5), 5, 6);

    // Central spinning segmented reactor ring
    var spin = e.age * (phaseB ? 6.5 : 3.0);
    ctx.strokeStyle = flash ? flashCol : (phaseB ? pal.brightRed : pal.brightCyan);
    ctx.lineWidth = 1.8;
    for (var seg2 = 0; seg2 < 3; seg2++) {
      var a0 = spin + (seg2 * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(x, y - 0.5, 5.2, a0, a0 + 1.3);
      ctx.stroke();
    }
    ctx.fillStyle = phaseB ? pal.brightYellow : pal.brightCyan;
    ctx.beginPath();
    ctx.arc(x, y - 0.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Integrated Mini-HP Bar above gunship
    var hpRatio = Mechanics.clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(x - 14), Math.round(y - 14), 28, 2.5);
    ctx.fillStyle = phaseB ? pal.brightRed : pal.brightMagenta;
    ctx.fillRect(Math.round(x - 14), Math.round(y - 14), Math.round(28 * hpRatio), 2.5);
  }
}
