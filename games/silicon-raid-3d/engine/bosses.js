.pragma library

.import "mechanics.js" as Mechanics

// =============================================================================
// SILICON RAID 3D — COLOSSAL SECTOR BOSSES
// Forked from ../../silicon-raid/engine/bosses.js: about twice the size, tougher,
// with a timed entrance. The 2D game keeps its own file.
// =============================================================================

var HP_SCALE = 1.45;      // larger targets are easier to hit
var ENTRY_TIME = 3.6;     // seconds of entrance; untouchable and silent meanwhile
var BODY_FRONT = 62;      // the hull shoves the player's craft out of this zone

var BOSS_SPECS = [
  {
    id: "northbridge",
    sectorIdx: 0,
    name: "KERNEL PANIC CORE",
    subtitle: "NORTHBRIDGE IC CARRIER",
    baseCoreHp: 400,
    coreOx: 0,
    coreOy: 14,
    coreR: 26,
    corePts: 2500,
    armorCurve: [1.35, 0.90, 0.60],
    p2Threshold: 0.65,
    p3Threshold: 0.35,
    breachLabel: "ARMOR CRACKED!",
    overclockLabel: "KERNEL PANIC!",
    subparts: [
      { id: "left_cannon", label: "L-BUS CANNON", ox: -56, oy: 26, r: 22, baseHp: 145, pts: 1000, dropHint: "weapon" },
      { id: "right_cannon", label: "R-BUS CANNON", ox: 56, oy: 26, r: 22, baseHp: 145, pts: 1000, dropHint: "shield" }
    ]
  },
  {
    id: "ddr5",
    sectorIdx: 1,
    name: "SEGFAULT TITAN",
    subtitle: "DDR5 MEMORY FORTRESS",
    baseCoreHp: 460,
    coreOx: 0,
    coreOy: 12,
    coreR: 26,
    corePts: 3000,
    armorCurve: [1.35, 0.78, 0.55],
    p2Threshold: 0.65,
    p3Threshold: 0.35,
    breachLabel: "ECC SHATTERED!",
    overclockLabel: "PAGE FAULT!",
    subparts: [
      { id: "left_pylon", label: "L-DIMM PYLON", ox: -60, oy: 24, r: 23, baseHp: 170, pts: 1100, dropHint: "bomb" },
      { id: "right_pylon", label: "R-DIMM PYLON", ox: 60, oy: 24, r: 23, baseHp: 170, pts: 1100, dropHint: "shield" }
    ]
  },
  {
    id: "vrm",
    sectorIdx: 2,
    name: "THERMAL DREADNOUGHT",
    subtitle: "VRM REACTOR",
    baseCoreHp: 600,
    coreOx: 0,
    coreOy: 16,
    coreR: 27,
    corePts: 3500,
    armorCurve: [1.40, 0.95, 0.60],
    p2Threshold: 0.65,
    p3Threshold: 0.35,
    breachLabel: "THERMAL SPIKE!",
    overclockLabel: "MELTDOWN!",
    subparts: [
      { id: "left_turbine", label: "L-VRM TURBINE", ox: -66, oy: 14, r: 29, baseHp: 215, pts: 1200, dropHint: "shield" },
      { id: "right_turbine", label: "R-VRM TURBINE", ox: 66, oy: 14, r: 29, baseHp: 215, pts: 1200, dropHint: "bomb" }
    ]
  },
  {
    id: "kernel_die",
    sectorIdx: 3,
    name: "ROOTKIT OVERLORD",
    subtitle: "KERNEL DIE MATRIX",
    baseCoreHp: 560,
    coreOx: 0,
    coreOy: 6,
    coreR: 28,
    corePts: 4500,
    armorCurve: [1.50, 1.05, 0.75, 0.50],
    p2Threshold: 0.65,
    p3Threshold: 0.35,
    breachLabel: "FIREWALL BREACHED!",
    overclockLabel: "ROOTKIT OVERCLOCK!",
    subparts: [
      { id: "left_warden", label: "L-GATE WARDEN", ox: -66, oy: 14, r: 22, baseHp: 160, pts: 1200, dropHint: "shield" },
      { id: "right_warden", label: "R-GATE WARDEN", ox: 66, oy: 14, r: 22, baseHp: 160, pts: 1200, dropHint: "weapon" },
      { id: "cipher_node", label: "RING-0 CIPHER", ox: 0, oy: 46, r: 17, baseHp: 180, pts: 1400, dropHint: "bomb" }
    ]
  }
];

function _arenaW() {
  return Mechanics.ARENA_W || 244;
}

function _arenaH() {
  return Mechanics.ARENA_H || 256;
}

function _clamp(v, lo, hi) {
  return Mechanics.clamp ? Mechanics.clamp(v, lo, hi) : (v < lo ? lo : (v > hi ? hi : v));
}

function _countAliveParts(boss) {
  var alive = 0;
  for (var i = 0; i < boss.parts.length; i++) {
    if (boss.parts[i].hp > 0) alive++;
  }
  return alive;
}

function _recomputeArmor(boss) {
  var alive = _countAliveParts(boss);
  boss.aliveParts = alive;
  var curve = boss.armorCurve || [1.35, 0.90, 0.60];
  var idx = _clamp(alive, 0, curve.length - 1);
  boss.armorMul = curve[idx];
  return alive;
}

function _getPart(boss, id) {
  for (var i = 0; i < boss.parts.length; i++) {
    if (boss.parts[i].id === id) return boss.parts[i];
  }
  return null;
}

function _bossSpeed(boss, speedClass) {
  var sec = _clamp(boss.sectorIdx, 0, 3);
  var caps = Mechanics.BALANCE && Mechanics.BALANCE.bulletCaps;
  var loopStep = caps ? caps.loopSpeedStep : 0.12;
  var loopCap = caps ? caps.loopSpeedCap : 1.30;
  var loopMul = Math.min(loopCap, 1 + Math.max(0, (boss.loopNum || 1) - 1) * loopStep);
  var cls = (speedClass === "curtain" || speedClass === "snipe") ? speedClass : "aimed";
  var arr = (caps && caps[cls]) ? caps[cls] : (cls === "curtain" ? [72, 82, 92, 102] : (cls === "snipe" ? [122, 134, 146, 160] : [84, 95, 106, 118]));
  var hardMax = (caps && caps.hardMaxSpeed && caps.hardMaxSpeed[cls]) ? caps.hardMaxSpeed[cls] : 155;
  return Math.min(hardMax, arr[sec] * loopMul);
}

function _updatePhaseTransitions(state, boss, announce) {
  var coreRatio = boss.coreHp / Math.max(1, boss.coreMaxHp);
  var alive = _recomputeArmor(boss);
  var nextPhase = boss.phase;
  var spec = BOSS_SPECS[boss.sectorIdx] || BOSS_SPECS[0];

  if (coreRatio <= spec.p3Threshold) {
    nextPhase = 3;
  } else if (alive === 0 || (boss.sectorIdx === 3 && coreRatio <= spec.p2Threshold)) {
    nextPhase = Math.max(boss.phase, 2);
  }

  if (nextPhase > boss.phase) {
    boss.phase = nextPhase;
    if (announce) {
      if (nextPhase === 2) {
        Mechanics.spawnShockwave(state, boss.x, boss.y, 62, "brightCyan", 2.4);
        Mechanics.spawnPopup(state, boss.x, boss.y - 16, spec.breachLabel, "brightCyan");
        Mechanics.emitSfx(state, "levelup");
      } else if (nextPhase === 3) {
        Mechanics.spawnShockwave(state, boss.x, boss.y, 76, "brightRed", 2.8);
        Mechanics.spawnPopup(state, boss.x, boss.y - 18, spec.overclockLabel, "brightRed");
        Mechanics.triggerShake(state, 3.2, 0.28);
        Mechanics.emitSfx(state, "tspin");
      }
    }
  }
}

function _pointToSegDist(px, py, x1, y1, x2, y2) {
  var vx = x2 - x1;
  var vy = y2 - y1;
  var lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  var t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  t = _clamp(t, 0, 1);
  var cx = x1 + vx * t;
  var cy = y1 + vy * t;
  return Math.hypot(px - cx, py - cy);
}

function _queueTelegraph(state, boss, cfg) {
  var base = Math.max(0.55, cfg.timer || 0.65);
  var warn = Mechanics.BALANCE.beamWarn || [1, 1, 1, 1];
  var dur = base * ((state.loopNum || 1) > 1 ? 1 : warn[state.sectorIdx || 0]);
  boss.warnExtra = dur - base;   // the pattern that queued it waits this much longer
  boss.telegraphs.push({
    kind: cfg.kind || "beam",
    partId: cfg.partId || "core",
    ox: cfg.ox || 0,
    oy: cfg.oy || 0,
    x1: cfg.x1 !== undefined ? cfg.x1 : (boss.x + (cfg.ox || 0)),
    y1: cfg.y1 !== undefined ? cfg.y1 : (boss.y + (cfg.oy || 0)),
    angle: cfg.angle !== undefined ? cfg.angle : Math.PI * 0.5,
    length: cfg.length || 280,
    width: cfg.width || 12,
    timer: dur,
    maxTimer: dur,
    activeDur: cfg.activeDur || 0.45,
    followBoss: cfg.followBoss !== false,
    colorKey: cfg.colorKey || "brightYellow",
    onFire: cfg.onFire || "beam",
    sideSign: cfg.sideSign || 1,
    spinOffset: cfg.spinOffset || 0
  });
  Mechanics.emitSfx(state, "clock");
}

function _syncBossCompatFields(boss) {
  // Keep optional convenience fields in sync if any diagnostic inspects them
  var p0 = boss.parts[0];
  var p1 = boss.parts[1];
  boss.leftHp = p0 ? p0.hp : 0;
  boss.leftMaxHp = p0 ? p0.maxHp : 0;
  boss.rightHp = p1 ? p1.hp : 0;
  boss.rightMaxHp = p1 ? p1.maxHp : 0;
}

// =============================================================================
// EXPORTED LIFECYCLE & COMBAT API
// =============================================================================
function spawnBoss(state, sectorIdx, loopNum) {
  var idx = ((sectorIdx % BOSS_SPECS.length) + BOSS_SPECS.length) % BOSS_SPECS.length;
  var spec = BOSS_SPECS[idx];
  var lp = Math.max(1, loopNum || (state ? state.loopNum : 1) || 1);
  var loopScale = ((Mechanics.BALANCE.bossHp || [])[idx] || HP_SCALE) * (1 + (lp - 1) * 0.50);
  var arenaW = _arenaW();

  var parts = [];
  for (var i = 0; i < spec.subparts.length; i++) {
    var sp = spec.subparts[i];
    var pHp = Math.round(sp.baseHp * loopScale);
    parts.push({
      id: sp.id,
      label: sp.label,
      ox: sp.ox,
      oy: sp.oy,
      r: sp.r,
      hp: pHp,
      maxHp: pHp,
      pts: sp.pts,
      dropHint: sp.dropHint,
      flash: 0,
      spin: i * 1.1,
      chargeGlow: 0
    });
  }

  var coreHp = Math.round(spec.baseCoreHp * loopScale);
  var boss = {
    type: spec.id,
    sectorIdx: idx,
    loopNum: lp,
    name: spec.name,
    subtitle: spec.subtitle,
    x: arenaW * 0.5,
    y: 50,
    baseY: 50,
    targetY: 50,
    entryTime: ENTRY_TIME,
    vx: idx === 0 ? 24 : (idx === 2 ? 20 : 22),
    phase: 1,
    age: 0,
    entering: true,
    coreOx: spec.coreOx,
    coreOy: spec.coreOy,
    coreR: spec.coreR,
    coreHp: coreHp,
    coreMaxHp: coreHp,
    corePts: spec.corePts,
    coreFlash: 0,
    hitFlash: 0,
    parts: parts,
    armorCurve: spec.armorCurve,
    armorMul: spec.armorCurve[parts.length],
    aliveParts: parts.length,
    fireCd: 0.75,
    patternIdx: 0,
    bankIdx: 1,
    bankTargetX: arenaW * 0.5,
    bankPause: 0.8,
    beamPause: 0,
    spiralAngle: 0,
    telegraphs: [],
    beams: []
  };
  _syncBossCompatFields(boss);

  if (state) {
    state.boss = boss;
    state.phase = "boss";
  }
  return boss;
}

function clearBossHazards(boss) {
  if (!boss) return;
  boss.beams = [];
  boss.telegraphs = [];
  boss.beamPause = 0;
}

function checkBossHit(boss, x, y, r) {
  if (!boss || boss.entering) return null;
  var hr = r || 0;
  for (var i = 0; i < boss.parts.length; i++) {
    var pt = boss.parts[i];
    if (pt.hp <= 0) continue;
    var px = boss.x + pt.ox;
    var py = boss.y + pt.oy;
    if (Math.hypot(x - px, y - py) <= pt.r + hr) {
      return { id: pt.id, isCore: false, x: px, y: py, r: pt.r };
    }
  }
  if (boss.coreHp > 0) {
    var cx = boss.x + boss.coreOx;
    var cy = boss.y + boss.coreOy;
    if (Math.hypot(x - cx, y - cy) <= boss.coreR + hr) {
      return { id: "core", isCore: true, x: cx, y: cy, r: boss.coreR };
    }
  }
  return null;
}

function _destroySubpart(state, boss, part, fromBomb) {
  var px = boss.x + part.ox;
  var py = boss.y + part.oy;
  var pts = Mechanics.registerKillScore(state, { kind: "carrier", pts: part.pts }, fromBomb);

  Mechanics.spawnBurst(state, px, py, "brightYellow", 22, 1.25);
  Mechanics.spawnShockwave(state, px, py, 38, "brightYellow", 2.2);
  Mechanics.spawnPopup(state, px, py - 8, part.label + " DOWN! +" + pts, "brightYellow");
  Mechanics.triggerShake(state, 2.5, 0.18);
  if (!fromBomb) Mechanics.emitSfx(state, "clear3");

  // Drop tactical loot via Mechanics pacing (tryDropLoot("bossPart") handles weapon/shield/bomb or shard fallback)
  Mechanics.tryDropLoot(state, px, py, "bossPart", part.dropHint);
  Mechanics.spawnPickup(state, px, py + 6, "shard");

  // Cancel telegraphs belonging to this destroyed subpart
  for (var ti = boss.telegraphs.length - 1; ti >= 0; ti--) {
    if (boss.telegraphs[ti].partId === part.id) {
      boss.telegraphs.splice(ti, 1);
    }
  }
}

function damageBoss(state, dmg, hitX, hitY, opts) {
  var b = state ? state.boss : null;
  if (!b || b.entering || dmg <= 0) return { hit: false, dmgDealt: 0, killedPartId: null, killedBoss: false };

  opts = opts || {};
  var hitAll = !!opts.hitAll;
  var hitSet = opts.hitSet || null;
  var totalDealt = 0;
  var killedPartId = null;

  if (hitAll) {
    // EMP Smart Bomb splash across all live subparts & core + clears boss hazards
    for (var i = 0; i < b.parts.length; i++) {
      var pt = b.parts[i];
      if (pt.hp <= 0) continue;
      var pdmg = dmg * 0.55;
      pt.hp = Math.max(0, pt.hp - pdmg);
      pt.flash = 0.22;
      totalDealt += pdmg;
      if (pt.hp <= 0) {
        killedPartId = pt.id;
        _destroySubpart(state, b, pt, true);
      }
    }
    var cdmg = dmg * 0.65;
    b.coreHp = Math.max(0, b.coreHp - cdmg);
    b.coreFlash = 0.22;
    b.hitFlash = 0.22;
    totalDealt += cdmg;
    clearBossHazards(b);
  } else {
    var target = checkBossHit(b, hitX, hitY, opts.hitRadius || 2);
    if (!target) {
      return { hit: false, dmgDealt: 0, killedPartId: null, killedBoss: false };
    }
    if (hitSet && hitSet[target.id]) {
      return { hit: false, dmgDealt: 0, killedPartId: null, killedBoss: false };
    }
    if (hitSet) hitSet[target.id] = true;

    if (!target.isCore) {
      var part = _getPart(b, target.id);
      if (part && part.hp > 0) {
        part.hp = Math.max(0, part.hp - dmg);
        part.flash = 0.14;
        totalDealt = dmg;
        if (part.hp <= 0) {
          killedPartId = part.id;
          _destroySubpart(state, b, part, false);
        } else {
          Mechanics.emitSfx(state, "bosshit");
        }
      }
    } else {
      var effDmg = dmg * b.armorMul;
      b.coreHp = Math.max(0, b.coreHp - effDmg);
      b.coreFlash = 0.12;
      b.hitFlash = 0.12;
      totalDealt = effDmg;
      Mechanics.emitSfx(state, "bosshit");
    }
  }

  _updatePhaseTransitions(state, b, true);
  _syncBossCompatFields(b);

  if (b.coreHp <= 0) {
    var bonus = Mechanics.registerKillScore(state, { kind: "carrier", pts: b.corePts }, hitAll);

    state.eBullets = [];
    clearBossHazards(b);

    Mechanics.triggerHitstop(state, 0.08);
    Mechanics.triggerFlash(state, "brightYellow", 0.16);
    Mechanics.triggerShake(state, 5.0, 0.52);
    Mechanics.spawnBurst(state, b.x, b.y, "brightYellow", 34, 1.45);
    Mechanics.spawnBurst(state, b.x - 24, b.y + 6, "brightCyan", 20, 1.2);
    Mechanics.spawnBurst(state, b.x + 24, b.y - 6, "brightRed", 20, 1.2);
    Mechanics.spawnShockwave(state, b.x, b.y, 96, "brightYellow", 3.0);
    Mechanics.spawnShockwave(state, b.x, b.y, 62, "brightCyan", 2.0);
    Mechanics.spawnPopup(state, b.x, b.y, "SECTOR CLEARED! +" + bonus, "brightYellow");

    if (state.player) {
      if (state.player.bombs < 2) {
        state.player.bombs = Math.min(Mechanics.MAX_BOMBS || 5, state.player.bombs + 1);
      }
      if (state.player.shields < 3) {
        state.player.shields = Math.min(Mechanics.MAX_SHIELDS || 4, state.player.shields + 1);
      }
    }

    state.boss = null;
    state.phase = "sectorClear";
    state.phaseTimer = 0;
    Mechanics.emitSfx(state, "bossko");
    return { hit: true, dmgDealt: totalDealt, killedPartId: killedPartId, killedBoss: true };
  }

  return { hit: true, dmgDealt: totalDealt, killedPartId: killedPartId, killedBoss: false };
}

function getBossTargets(boss) {
  if (!boss) return [];
  var targets = [];
  for (var i = 0; i < boss.parts.length; i++) {
    var pt = boss.parts[i];
    if (pt.hp <= 0) continue;
    targets.push({
      id: pt.id,
      x: boss.x + pt.ox,
      y: boss.y + pt.oy,
      r: pt.r,
      hp: pt.hp,
      maxHp: pt.maxHp,
      isCore: false,
      priority: 100
    });
  }
  if (boss.coreHp > 0) {
    targets.push({
      id: "core",
      x: boss.x + boss.coreOx,
      y: boss.y + boss.coreOy,
      r: boss.coreR,
      hp: boss.coreHp,
      maxHp: boss.coreMaxHp,
      isCore: true,
      priority: targets.length === 0 ? 100 : 30
    });
  }
  return targets;
}

function getBossHazards(boss) {
  if (!boss) return [];
  var out = [];
  for (var i = 0; i < boss.beams.length; i++) {
    var bm = boss.beams[i];
    out.push({
      x1: bm.x1,
      y1: bm.y1,
      x2: bm.x2,
      y2: bm.y2,
      halfW: bm.halfW,
      active: true,
      imminent: false
    });
  }
  for (var j = 0; j < boss.telegraphs.length; j++) {
    var tg = boss.telegraphs[j];
    if (tg.onFire === "turbineFan" || tg.timer > 0.45) continue;
    var x2 = tg.x1 + Math.cos(tg.angle) * tg.length;
    var y2 = tg.y1 + Math.sin(tg.angle) * tg.length;
    out.push({
      x1: tg.x1,
      y1: tg.y1,
      x2: x2,
      y2: y2,
      halfW: tg.width * 0.42,
      active: false,
      imminent: true
    });
  }
  return out;
}

// =============================================================================
// BOSS AI, MOVEMENT & PER-SECTOR PATTERN SCHEDULERS
// =============================================================================
function _updateBossMovement(boss, dt) {
  var arenaW = _arenaW();
  var pMul = boss.phase === 3 ? 1.45 : (boss.phase === 2 ? 1.22 : 1.0);

  if (boss.beamPause > 0) {
    boss.beamPause = Math.max(0, boss.beamPause - dt);
    return;
  }

  if (boss.type === "northbridge") {
    boss.x += boss.vx * pMul * dt;
    if (boss.x < 88) { boss.x = 88; boss.vx = Math.abs(boss.vx); }
    if (boss.x > arenaW - 88) { boss.x = arenaW - 88; boss.vx = -Math.abs(boss.vx); }
    boss.y = boss.baseY + Math.sin(boss.age * 1.9) * 6;
  } else if (boss.type === "ddr5") {
    // Address-step patrol across 3 memory bank columns
    var lanes = [90, arenaW * 0.5, arenaW - 90];
    var dx = boss.bankTargetX - boss.x;
    if (Math.abs(dx) > 2) {
      var stepSpd = 44 * pMul;
      boss.x += _clamp(dx, -stepSpd * dt, stepSpd * dt);
    } else {
      boss.x = boss.bankTargetX;
      boss.bankPause -= dt * pMul;
      if (boss.bankPause <= 0) {
        boss.bankIdx = (boss.bankIdx + 1) % lanes.length;
        if (boss.bankIdx === 1 && boss.age > 3) {
          boss.bankIdx = (boss.bankIdx + (Math.sin(boss.age * 3.1) > 0 ? 1 : 2)) % lanes.length;
        }
        boss.bankTargetX = lanes[boss.bankIdx];
        boss.bankPause = boss.phase === 3 ? 0.65 : 1.05;
      }
    }
    boss.y = boss.baseY + Math.sin(boss.age * 1.5) * 4;
  } else if (boss.type === "vrm") {
    boss.x += boss.vx * pMul * dt;
    if (boss.x < 96) { boss.x = 96; boss.vx = Math.abs(boss.vx); }
    if (boss.x > arenaW - 96) { boss.x = arenaW - 96; boss.vx = -Math.abs(boss.vx); }
    boss.y = boss.baseY + Math.sin(boss.age * 1.6) * 5;
  } else {
    // ROOTKIT OVERLORD: smooth Lissajous Matrix Phase-Glide (paced for Focus-Fire tracking)
    var ampX = 26;
    var freq = 0.50 * pMul;
    var targetX = arenaW * 0.5 + Math.sin(boss.age * freq) * ampX;
    var targetY = boss.baseY + Math.sin(boss.age * freq * 2.0) * 6;
    boss.x += (targetX - boss.x) * Math.min(1, 3.0 * dt);
    boss.y += (targetY - boss.y) * Math.min(1, 3.0 * dt);
  }
}

function _fireNorthbridgePattern(state, boss) {
  var cSpd = _bossSpeed(boss, "curtain");
  var aSpd = _bossSpeed(boss, "aimed");
  var left = _getPart(boss, "left_cannon");
  var right = _getPart(boss, "right_cannon");
  var pat = boss.patternIdx % 3;
  boss.patternIdx++;

  if (boss.phase === 1) {
    if (pat === 0) {
      if (left && left.hp > 0) Mechanics.fireAimedSpread(state, boss.x + left.ox, boss.y + left.oy + 8, aSpd, 2, 0.25, "brightYellow", "aimed", 2.8);
      if (right && right.hp > 0) Mechanics.fireAimedSpread(state, boss.x + right.ox, boss.y + right.oy + 8, aSpd, 2, 0.25, "brightYellow", "aimed", 2.8);
      boss.fireCd = 1.05;
    } else if (pat === 1) {
      var spokes = 8;
      for (var i = 0; i < spokes; i++) {
        var a = boss.age * 1.2 + (Math.PI * 2 * i) / spokes;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(a) * cSpd, Math.sin(a) * cSpd, "brightCyan", 2.9, "curtain");
      }
      boss.fireCd = 1.04;
    } else {
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: 0, oy: 40,
        angle: Math.PI * 0.5, width: 12, timer: 0.65, activeDur: 0.44,
        colorKey: "brightCyan", onFire: "beam"
      });
      boss.beamPause = 0.95;
      boss.fireCd = 1.15;
    }
  } else if (boss.phase === 2) {
    if (pat === 0) {
      var sp2 = 11;
      var dir2 = (boss.patternIdx % 2 === 0) ? 1 : -1;
      for (var j = 0; j < sp2; j++) {
        var a2 = boss.age * 1.5 * dir2 + (Math.PI * 2 * j) / sp2;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(a2) * cSpd, Math.sin(a2) * cSpd, "brightMagenta", 2.9, "curtain");
      }
      boss.fireCd = 0.78;
    } else if (pat === 1) {
      Mechanics.fireAimedSpread(state, boss.x - 14, boss.y + 38, aSpd + 6, 4, 0.16, "brightCyan", "aimed", 2.8);
      Mechanics.fireAimedSpread(state, boss.x + 14, boss.y + 38, aSpd + 6, 4, 0.16, "brightCyan", "aimed", 2.8);
      boss.fireCd = 0.85;
    } else {
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: -8, oy: 40,
        angle: Math.PI * 0.5 + 0.34, width: 10, timer: 0.65, activeDur: 0.42,
        colorKey: "brightYellow", onFire: "beam"
      });
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: 8, oy: 40,
        angle: Math.PI * 0.5 - 0.34, width: 10, timer: 0.65, activeDur: 0.42,
        colorKey: "brightYellow", onFire: "beam"
      });
      boss.fireCd = 1.15;
    }
  } else {
    // Phase 3: Kernel Panic Overclock
    if (pat === 0 || pat === 1) {
      var sp3 = 10;
      var spinDir = (pat === 0) ? 1 : -1;
      boss.spiralAngle += spinDir * 0.38;
      for (var k = 0; k < sp3; k++) {
        var a3 = boss.spiralAngle + (Math.PI * 2 * k) / sp3;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(a3) * (cSpd + 6), Math.sin(a3) * (cSpd + 6), pat === 0 ? "brightRed" : "brightYellow", 2.9, "curtain");
      }
      boss.fireCd = 0.62;
    } else {
      // Triple vertical Bus Rail sweep (wide 46px safe corridors between lanes)
      var lanes = [-58, 0, 58];
      for (var li = 0; li < lanes.length; li++) {
        _queueTelegraph(state, boss, {
          kind: "beam", partId: "core", ox: 0, oy: 40,
          x1: _clamp(boss.x + lanes[li], 20, _arenaW() - 20), y1: boss.y + 38,
          angle: Math.PI * 0.5, width: 10, timer: 0.70, activeDur: 0.45,
          followBoss: false, colorKey: "brightRed", onFire: "beam"
        });
      }
      boss.beamPause = 1.0;
      boss.fireCd = 1.25;
    }
  }
}

function _fireDdr5Pattern(state, boss) {
  var cSpd = _bossSpeed(boss, "curtain");
  var aSpd = _bossSpeed(boss, "aimed");
  var left = _getPart(boss, "left_pylon");
  var right = _getPart(boss, "right_pylon");
  var pat = boss.patternIdx % 3;
  boss.patternIdx++;

  if (boss.phase === 1) {
    if (pat === 0 || pat === 1) {
      // Row-Strobe Barrage from active pylons
      var sweepDir = pat === 0 ? 1 : -1;
      if (left && left.hp > 0) {
        for (var i = 0; i < 4; i++) {
          var aL = Math.PI * 0.5 + (i - 1.5) * 0.17 * sweepDir;
          var sL = cSpd + i * 5;
          Mechanics.fireEnemyBullet(state, boss.x + left.ox, boss.y + left.oy + 12, Math.cos(aL) * sL, Math.sin(aL) * sL, "brightGreen", 2.8, "curtain");
        }
      }
      if (right && right.hp > 0) {
        for (var j = 0; j < 4; j++) {
          var aR = Math.PI * 0.5 - (j - 1.5) * 0.17 * sweepDir;
          var sR = cSpd + j * 5;
          Mechanics.fireEnemyBullet(state, boss.x + right.ox, boss.y + right.oy + 12, Math.cos(aR) * sR, Math.sin(aR) * sR, "brightGreen", 2.8, "curtain");
        }
      }
      boss.fireCd = 1.00;
    } else {
      // Segfault Lock-On Pincer (telegraphed corridor framing player's initial X)
      var px = state.player ? state.player.x : _arenaW() * 0.5;
      var py = state.player ? state.player.y : _arenaH() - 36;
      if (left && left.hp > 0) {
        var lx = boss.x + left.ox;
        var ly = boss.y + left.oy + 10;
        var angL = Math.atan2(py - ly, (px - 26) - lx);
        _queueTelegraph(state, boss, {
          kind: "pincer", partId: left.id, ox: left.ox, oy: left.oy + 10,
          angle: angL, width: 7, timer: 0.65, activeDur: 0.25,
          followBoss: true, colorKey: "brightMagenta", onFire: "pincerBullets"
        });
      }
      if (right && right.hp > 0) {
        var rx = boss.x + right.ox;
        var ry = boss.y + right.oy + 10;
        var angR = Math.atan2(py - ry, (px + 26) - rx);
        _queueTelegraph(state, boss, {
          kind: "pincer", partId: right.id, ox: right.ox, oy: right.oy + 10,
          angle: angR, width: 7, timer: 0.65, activeDur: 0.25,
          followBoss: true, colorKey: "brightMagenta", onFire: "pincerBullets"
        });
      }
      boss.fireCd = 1.15;
    }
  } else if (boss.phase === 2) {
    if (pat === 0 || pat === 1) {
      // Interleaved Parity Wave (sinusoidal dual streams)
      var waveOff = Math.sin(boss.age * 2.8) * 0.34;
      for (var w = 0; w < 4; w++) {
        var wOff = (w - 1.5) * 0.25;
        var aw1 = Math.PI * 0.5 + waveOff + wOff;
        var aw2 = Math.PI * 0.5 - waveOff + wOff;
        Mechanics.fireEnemyBullet(state, boss.x - 10, boss.y + 38, Math.cos(aw1) * cSpd, Math.sin(aw1) * cSpd, "brightGreen", 2.8, "curtain");
        Mechanics.fireEnemyBullet(state, boss.x + 10, boss.y + 38, Math.cos(aw2) * (cSpd + 6), Math.sin(aw2) * (cSpd + 6), "brightMagenta", 2.8, "curtain");
      }
      boss.fireCd = 0.86;
    } else {
      Mechanics.fireAimedSpread(state, boss.x, boss.y + 38, aSpd + 8, 5, 0.19, "brightCyan", "aimed", 2.9);
      boss.fireCd = 0.85;
    }
  } else {
    // Phase 3: Page Fault Cascade
    if (pat === 0) {
      // Alternating Memory Column Beams on 2/3 lanes (leaving >60% safe)
      var arenaW = _arenaW();
      var parity = (Math.floor(boss.patternIdx / 3) % 2 === 0);
      var cols = parity ? [arenaW * 0.26, arenaW * 0.74] : [arenaW * 0.36, arenaW * 0.64];
      for (var ci = 0; ci < cols.length; ci++) {
        _queueTelegraph(state, boss, {
          kind: "beam", partId: "core", x1: cols[ci], y1: boss.y + 38,
          angle: Math.PI * 0.5, width: 16, timer: 0.75, activeDur: 0.48,
          followBoss: false, colorKey: "brightMagenta", onFire: "beam"
        });
      }
      // Also emit slow 10-spoke parity ring
      for (var r1 = 0; r1 < 10; r1++) {
        var ar1 = boss.age + (Math.PI * 2 * r1) / 10;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(ar1) * cSpd, Math.sin(ar1) * cSpd, "brightGreen", 2.8, "curtain");
      }
      boss.fireCd = 1.25;
    } else {
      var spP3 = 12;
      var sDir = (pat === 1) ? 1 : -1;
      boss.spiralAngle += sDir * 0.28;
      for (var r2 = 0; r2 < spP3; r2++) {
        var ar2 = boss.spiralAngle + (Math.PI * 2 * r2) / spP3;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(ar2) * (cSpd + 8), Math.sin(ar2) * (cSpd + 8), pat === 1 ? "brightMagenta" : "brightGreen", 2.9, "curtain");
      }
      boss.fireCd = 0.64;
    }
  }
}

function _fireVrmPattern(state, boss) {
  var cSpd = _bossSpeed(boss, "curtain");
  var aSpd = _bossSpeed(boss, "aimed");
  var left = _getPart(boss, "left_turbine");
  var right = _getPart(boss, "right_turbine");
  var pat = boss.patternIdx % 3;
  boss.patternIdx++;

  if (boss.phase === 1) {
    if (pat === 0 || pat === 1) {
      if (left && left.hp > 0) {
        _queueTelegraph(state, boss, {
          kind: "turbine", partId: left.id, ox: left.ox, oy: left.oy + 8,
          angle: Math.PI * 0.5 + 0.22, width: 10, timer: 0.55, activeDur: 0.2,
          followBoss: true, colorKey: "brightYellow", onFire: "turbineFan", sideSign: -1
        });
      }
      if (right && right.hp > 0) {
        _queueTelegraph(state, boss, {
          kind: "turbine", partId: right.id, ox: right.ox, oy: right.oy + 8,
          angle: Math.PI * 0.5 - 0.22, width: 10, timer: 0.55, activeDur: 0.2,
          followBoss: true, colorKey: "brightYellow", onFire: "turbineFan", sideSign: 1
        });
      }
      // Central aimed spark adds steady S3 pressure alongside turbine fans
      var sparkCount = (!left || left.hp <= 0 || !right || right.hp <= 0) ? 3 : 2;
      Mechanics.fireAimedSpread(state, boss.x, boss.y + 38, aSpd, sparkCount, 0.20, "orange", "aimed", 2.9);
      boss.fireCd = 1.06;
    } else {
      // Telegraphed Central VRM Arc Laser + slow side embers
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: 0, oy: 40,
        angle: Math.PI * 0.5, width: 18, timer: 0.75, activeDur: 0.50,
        followBoss: true, colorKey: "orange", onFire: "beam"
      });
      boss.beamPause = 1.15;
      for (var e = -1; e <= 1; e += 2) {
        Mechanics.fireEnemyBullet(state, boss.x + e * 18, boss.y + 38, e * 38, cSpd * 0.85, "brightYellow", 2.8, "curtain");
        Mechanics.fireEnemyBullet(state, boss.x + e * 18, boss.y + 38, e * 62, cSpd * 0.80, "orange", 2.8, "curtain");
      }
      boss.fireCd = 1.24;
    }
  } else if (boss.phase === 2) {
    if (pat === 0 || pat === 1) {
      // Inductor Ring Bursts: alternating 12-spoke and 14-spoke
      var spokes = pat === 0 ? 12 : 14;
      var offset = pat === 0 ? 0 : (Math.PI / spokes);
      for (var s = 0; s < spokes; s++) {
        var ang = offset + boss.age * 0.4 + (Math.PI * 2 * s) / spokes;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(ang) * (cSpd + 4), Math.sin(ang) * (cSpd + 4), pat === 0 ? "orange" : "brightYellow", 3.0, "curtain");
      }
      boss.fireCd = 0.62;
    } else {
      Mechanics.fireAimedSpread(state, boss.x - 14, boss.y + 38, aSpd + 6, 4, 0.16, "brightYellow", "aimed", 2.8);
      Mechanics.fireAimedSpread(state, boss.x + 14, boss.y + 38, aSpd + 6, 4, 0.16, "brightYellow", "aimed", 2.8);
      boss.fireCd = 0.74;
    }
  } else {
    // Phase 3: Thermal Meltdown
    if (pat === 0) {
      // Dual Diagonal Heat Beams (±26°, safe center + outer corners)
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: -12, oy: 40,
        angle: Math.PI * 0.5 + 0.45, width: 12, timer: 0.70, activeDur: 0.48,
        followBoss: true, colorKey: "brightRed", onFire: "beam"
      });
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", ox: 12, oy: 40,
        angle: Math.PI * 0.5 - 0.45, width: 12, timer: 0.70, activeDur: 0.48,
        followBoss: true, colorKey: "brightRed", onFire: "beam"
      });
      boss.fireCd = 1.05;
    } else {
      // Reactor Ember 4-arm smooth spiral
      boss.spiralAngle += 0.34;
      for (var arm = 0; arm < 4; arm++) {
        for (var r = 0; r < 2; r++) {
          var sa = boss.spiralAngle + (Math.PI * 2 * arm) / 4 + r * 0.15;
          var sSpd = cSpd + r * 10;
          Mechanics.fireEnemyBullet(state, boss.x, boss.y + 24, Math.cos(sa) * sSpd, Math.sin(sa) * sSpd, r === 0 ? "brightYellow" : "orange", 2.9, "curtain");
        }
      }
      boss.fireCd = 0.36;
    }
  }
}

function _fireRootkitPattern(state, boss) {
  var cSpd = _bossSpeed(boss, "curtain");
  var aSpd = _bossSpeed(boss, "aimed");
  var lw = _getPart(boss, "left_warden");
  var rw = _getPart(boss, "right_warden");
  var cn = _getPart(boss, "cipher_node");
  var pat = boss.patternIdx % 3;
  boss.patternIdx++;

  if (boss.phase === 1) {
    if (pat === 0) {
      // Cross-Bus Lattice from live Gate Wardens
      var wardens = [lw, rw];
      for (var wi = 0; wi < wardens.length; wi++) {
        var wd = wardens[wi];
        if (!wd || wd.hp <= 0) continue;
        var wx = boss.x + wd.ox;
        var wy = boss.y + wd.oy + 8;
        for (var d = -2; d <= 2; d++) {
          var angW = Math.PI * 0.5 + d * 0.21;
          Mechanics.fireEnemyBullet(state, wx, wy, Math.cos(angW) * cSpd, Math.sin(angW) * cSpd, "brightMagenta", 2.9, "curtain");
        }
      }
      boss.fireCd = 0.78;
    } else if (pat === 1 && cn && cn.hp > 0) {
      // Cipher Node telegraphed Kernel Lance aimed at player X at charge start
      var px = state.player ? state.player.x : _arenaW() * 0.5;
      var py = state.player ? state.player.y : _arenaH() - 32;
      var cx = boss.x + cn.ox;
      var cy = boss.y + cn.oy + 8;
      var lanceAng = Math.atan2(py - cy, px - cx);
      _queueTelegraph(state, boss, {
        kind: "beam", partId: cn.id, ox: cn.ox, oy: cn.oy + 8,
        angle: lanceAng, width: 14, timer: 0.70, activeDur: 0.45,
        followBoss: true, colorKey: "brightRed", onFire: "beam"
      });
      Mechanics.fireAimedSpread(state, boss.x - 16, boss.y + 38, aSpd, 2, 0.20, "brightCyan", "aimed", 2.8);
      Mechanics.fireAimedSpread(state, boss.x + 16, boss.y + 38, aSpd, 2, 0.20, "brightCyan", "aimed", 2.8);
      boss.fireCd = 0.98;
    } else {
      // Slow 10-way cyan Die Matrix pulse
      for (var k = 0; k < 10; k++) {
        var aC = boss.age * 1.1 + (Math.PI * 2 * k) / 10;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y, Math.cos(aC) * (cSpd * 0.92), Math.sin(aC) * (cSpd * 0.92), "brightCyan", 2.9, "curtain");
      }
      boss.fireCd = 0.76;
    }
  } else if (boss.phase === 2) {
    if (pat === 0 || pat === 1) {
      // Counter-Rotating Die Matrix: CW cyan + CCW magenta rings
      var sp = 12;
      boss.spiralAngle += 0.25;
      for (var m = 0; m < sp; m++) {
        var a1 = boss.spiralAngle + (Math.PI * 2 * m) / sp;
        var a2 = -boss.spiralAngle * 1.2 + (Math.PI * 2 * m) / sp;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y, Math.cos(a1) * (cSpd * 0.94), Math.sin(a1) * (cSpd * 0.94), "brightCyan", 2.8, "curtain");
        if (pat === 1) {
          Mechanics.fireEnemyBullet(state, boss.x, boss.y, Math.cos(a2) * (cSpd + 4), Math.sin(a2) * (cSpd + 4), "brightMagenta", 2.8, "curtain");
        }
      }
      boss.fireCd = 0.58;
    } else {
      // Telegraphed Dual Gate Beams flanking center (±52px) + aimed burst
      var bxL = _clamp(boss.x - 52, 22, _arenaW() - 22);
      var bxR = _clamp(boss.x + 52, 22, _arenaW() - 22);
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", x1: bxL, y1: boss.y + 38,
        angle: Math.PI * 0.5, width: 14, timer: 0.75, activeDur: 0.48,
        followBoss: false, colorKey: "brightCyan", onFire: "beam"
      });
      _queueTelegraph(state, boss, {
        kind: "beam", partId: "core", x1: bxR, y1: boss.y + 38,
        angle: Math.PI * 0.5, width: 14, timer: 0.75, activeDur: 0.48,
        followBoss: false, colorKey: "brightCyan", onFire: "beam"
      });
      Mechanics.fireAimedSpread(state, boss.x, boss.y + 38, aSpd + 4, 3, 0.22, "brightYellow", "aimed", 2.8);
      boss.fireCd = 1.05;
    }
  } else {
    // Phase 3: Rootkit Singularity
    if (pat === 0 || pat === 1) {
      boss.spiralAngle += 0.36;
      for (var arm = 0; arm < 4; arm++) {
        var sa = boss.spiralAngle + (Math.PI * 2 * arm) / 4;
        Mechanics.fireEnemyBullet(state, boss.x, boss.y, Math.cos(sa) * cSpd, Math.sin(sa) * cSpd, "brightMagenta", 2.9, "curtain");
      }
      if (pat === 1) {
        Mechanics.fireAimedSpread(state, boss.x, boss.y + 38, aSpd + 4, 5, 0.21, "brightYellow", "aimed", 2.8);
      }
      boss.fireCd = 0.34;
    } else {
      // Tri-Beam Matrix Sweep (3 narrow lanes at 44, 122, 200 -> wide 60px safe highways)
      var cols = [44, 122, 200];
      for (var ci = 0; ci < cols.length; ci++) {
        _queueTelegraph(state, boss, {
          kind: "beam", partId: "core", x1: cols[ci], y1: boss.y + 38,
          angle: Math.PI * 0.5, width: 10, timer: 0.75, activeDur: 0.50,
          followBoss: false, colorKey: "brightRed", onFire: "beam"
        });
      }
      boss.fireCd = 1.25;
    }
  }
}

function updateBoss(state, dt) {
  var boss = state ? state.boss : null;
  if (!boss) return;

  boss.age += dt;
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.coreFlash > 0) boss.coreFlash = Math.max(0, boss.coreFlash - dt);
  for (var pi = 0; pi < boss.parts.length; pi++) {
    var pt = boss.parts[pi];
    if (pt.flash > 0) pt.flash = Math.max(0, pt.flash - dt);
    if (pt.chargeGlow > 0) pt.chargeGlow = Math.max(0, pt.chargeGlow - dt);
    pt.spin += dt * (pt.chargeGlow > 0 ? 15.0 : 6.0);
  }

  _updatePhaseTransitions(state, boss, true);

  // Entry descent
  var pl = state.player;
  if (pl && pl.y < boss.y + BODY_FRONT) pl.y = Math.min(boss.y + BODY_FRONT, pl.y + 230 * dt);
  if (boss.age < boss.entryTime) return;
  boss.entering = false;

  _updateBossMovement(boss, dt);

  // Update telegraphs
  for (var ti = boss.telegraphs.length - 1; ti >= 0; ti--) {
    var tg = boss.telegraphs[ti];
    if (tg.followBoss) {
      tg.x1 = boss.x + tg.ox;
      tg.y1 = boss.y + tg.oy;
    }
    var srcPart = tg.partId !== "core" ? _getPart(boss, tg.partId) : null;
    if (srcPart) srcPart.chargeGlow = 0.15;

    tg.timer -= dt;
    if (tg.timer <= 0) {
      boss.telegraphs.splice(ti, 1);
      if (tg.onFire === "beam") {
        var x2 = tg.x1 + Math.cos(tg.angle) * tg.length;
        var y2 = tg.y1 + Math.sin(tg.angle) * tg.length;
        boss.beams.push({
          x1: tg.x1,
          y1: tg.y1,
          x2: x2,
          y2: y2,
          ox: tg.ox,
          oy: tg.oy,
          angle: tg.angle,
          length: tg.length,
          width: tg.width,
          halfW: tg.width * 0.375, // strictly <= 0.75 * visualWidth total hitbox
          timer: tg.activeDur,
          maxTimer: tg.activeDur,
          followBoss: tg.followBoss,
          colorKey: tg.colorKey
        });
        Mechanics.emitSfx(state, "clear2");
      } else if (tg.onFire === "pincerBullets") {
        var sSpd = _bossSpeed(boss, "snipe");
        for (var b = 0; b < 3; b++) {
          var spdB = sSpd - b * 12;
          Mechanics.fireEnemyBullet(state, tg.x1, tg.y1, Math.cos(tg.angle) * spdB, Math.sin(tg.angle) * spdB, "brightMagenta", 2.9, "snipe");
        }
        Mechanics.emitSfx(state, "dash");
      } else if (tg.onFire === "turbineFan") {
        var fSpd = _bossSpeed(boss, "curtain");
        for (var f = 0; f < 5; f++) {
          var fanA = Math.PI * 0.5 + tg.sideSign * (-0.30 + f * 0.21);
          Mechanics.fireEnemyBullet(state, tg.x1, tg.y1, Math.cos(fanA) * (fSpd + f * 3), Math.sin(fanA) * (fSpd + f * 3), "orange", 2.9, "curtain");
        }
        Mechanics.emitSfx(state, "move");
      }
    }
  }

  // Update active beams & check player collision
  var p = state.player;
  var pHitR = Mechanics.PLAYER_HIT_R || 3.4;
  for (var bi = boss.beams.length - 1; bi >= 0; bi--) {
    var bm = boss.beams[bi];
    if (bm.followBoss) {
      bm.x1 = boss.x + bm.ox;
      bm.y1 = boss.y + bm.oy;
      bm.x2 = bm.x1 + Math.cos(bm.angle) * bm.length;
      bm.y2 = bm.y1 + Math.sin(bm.angle) * bm.length;
    }
    bm.timer -= dt;
    if (p && state.phase !== "gameover" && _pointToSegDist(p.x, p.y, bm.x1, bm.y1, bm.x2, bm.y2) <= bm.halfW + pHitR) {
      Mechanics.applyHitPlayer(state);
    }
    if (bm.timer <= 0) {
      boss.beams.splice(bi, 1);
    }
  }

  // Fire next attack pattern
  boss.fireCd -= dt;
  if (boss.fireCd <= 0) {
    boss.warnExtra = 0;
    if (boss.type === "northbridge") _fireNorthbridgePattern(state, boss);
    else if (boss.type === "ddr5") _fireDdr5Pattern(state, boss);
    else if (boss.type === "vrm") _fireVrmPattern(state, boss);
    else _fireRootkitPattern(state, boss);
    boss.fireCd += boss.warnExtra;
    if (boss.beamPause > 0) boss.beamPause += boss.warnExtra;
  }

  _syncBossCompatFields(boss);
}

// The 3D game draws bosses itself (src/55-boss.js).
function drawBoss() {}
function drawBossHud() {}
