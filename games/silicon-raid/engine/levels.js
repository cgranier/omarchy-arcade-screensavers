.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// SILICON RAID — Level Design, 4 Motherboard Sectors, Wave Timelines & Hazards
// =============================================================================

var SECTOR_COUNT = 4;
var TILE_H = 512;

var SECTORS = [
  {
    idx: 0,
    id: "northbridge",
    name: "NORTHBRIDGE BUS",
    subtitle: "PCIE & CLOCK DISTRIBUTION",
    bossId: "kernel_panic",
    bossName: "KERNEL PANIC CORE",
    style: "bus",
    accentKey: "brightCyan",
    traceKey: "accent",
    warnKey: "brightYellow",
    hazardKey: "clock_surge",
    scrollSpeed: 52,
    sectorDist: 2200,
    baseWaveCd: 2.15,
    baseGroundCd: 3.95,
    maxAir: 9,
    maxGround: 3
  },
  {
    idx: 1,
    id: "ddr5",
    name: "DDR5 MEMORY BANKS",
    subtitle: "DUAL-CHANNEL DIMM CORRIDORS",
    bossId: "segfault_titan",
    bossName: "SEGFAULT TITAN",
    style: "ram",
    accentKey: "brightGreen",
    traceKey: "cyan",
    warnKey: "brightMagenta",
    hazardKey: "data_barrier",
    scrollSpeed: 60,
    sectorDist: 2600,
    baseWaveCd: 1.65,
    baseGroundCd: 3.00,
    maxAir: 11,
    maxGround: 4
  },
  {
    idx: 2,
    id: "vrm",
    name: "VRM THERMAL CORE",
    subtitle: "POWER DELIVERY & COOLING ARRAY",
    bossId: "thermal_dreadnought",
    bossName: "THERMAL DREADNOUGHT",
    style: "vrm",
    accentKey: "orange",
    traceKey: "brightRed",
    warnKey: "brightYellow",
    hazardKey: "thermal_vent",
    scrollSpeed: 65,
    sectorDist: 2900,
    baseWaveCd: 1.32,
    baseGroundCd: 2.45,
    maxAir: 13,
    maxGround: 4
  },
  {
    idx: 3,
    id: "kernel_die",
    name: "KERNEL DIE MATRIX",
    subtitle: "MONOLITHIC SILICON LITHOGRAPHY",
    bossId: "rootkit_overlord",
    bossName: "ROOTKIT OVERLORD",
    style: "die",
    accentKey: "brightMagenta",
    traceKey: "brightCyan",
    warnKey: "brightRed",
    hazardKey: "litho_sweep",
    scrollSpeed: 70,
    sectorDist: 3300,
    baseWaveCd: 1.28,
    baseGroundCd: 2.30,
    maxAir: 15,
    maxGround: 5
  }
];

function getSector(sectorIdx) {
  var idx = ((Math.floor(sectorIdx || 0) % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT;
  return SECTORS[idx];
}

// =============================================================================
// SECTOR-SPECIFIC PCB PROP & DATA-PULSE GENERATORS
// =============================================================================
function makeSectorBoard(sectorIdx, seed) {
  var sec = getSector(sectorIdx);
  var rng = Mechanics.makeRng((seed || 202612) + sec.idx * 977 + 31);
  var aw = Mechanics.ARENA_W;
  var features = [];
  var pulses = [];

  if (sec.style === "bus") {
    var busLabels = ["NB0", "PCIe", "DMA", "IRQ", "CLK", "USB4", "NVMe"];
    for (var i = 0; i < 20; i++) {
      var r = rng();
      var y = Math.floor((i / 20) * TILE_H + rng() * 14) % TILE_H;
      if (r < 0.28) {
        var pw = 58 + Math.floor(rng() * 18);
        var leftSide = rng() < 0.5;
        features.push({
          kind: "pcie_slot",
          x: leftSide ? 10 : (aw - pw - 10),
          y: y,
          w: pw,
          h: 14,
          phase: rng() * Math.PI * 2,
          pins: 12 + Math.floor(rng() * 5),
          led: rng() < 0.7
        });
      } else if (r < 0.48) {
        features.push({
          kind: "xtal",
          x: 16 + Math.floor(rng() * (aw - 54)),
          y: y,
          w: 22,
          h: 12,
          phase: rng() * Math.PI * 2,
          led: true
        });
      } else if (r < 0.76) {
        var cw = 26 + Math.floor(rng() * 16);
        var ch = 24 + Math.floor(rng() * 14);
        features.push({
          kind: "ic_qfp",
          x: 14 + Math.floor(rng() * (aw - cw - 28)),
          y: y,
          w: cw,
          h: ch,
          phase: rng() * Math.PI * 2,
          pins: 5 + Math.floor(rng() * 4),
          led: rng() < 0.75,
          label: busLabels[i % busLabels.length]
        });
      } else {
        var cd = 11 + Math.floor(rng() * 5);
        features.push({
          kind: "cap",
          x: 14 + Math.floor(rng() * (aw - cd - 28)),
          y: y,
          w: cd,
          h: cd,
          phase: rng() * Math.PI * 2
        });
      }
    }
    for (var p0 = 0; p0 < 18; p0++) {
      pulses.push({
        lane: Math.floor(rng() * 8),
        y: rng() * TILE_H,
        speed: 48 + rng() * 72,
        len: 10 + rng() * 14,
        dir: rng() < 0.75 ? 1 : -1
      });
    }
  } else if (sec.style === "ram") {
    var ramLabels = ["DDR5", "ECC", "RAS", "CAS", "PMIC", "SPD"];
    var slotsX = [16, 46, 94, 128, 174, 210];
    for (var j = 0; j < 20; j++) {
      var r2 = rng();
      var y2 = Math.floor((j / 20) * TILE_H + rng() * 14) % TILE_H;
      if (r2 < 0.50) {
        var sx = slotsX[j % slotsX.length] + Math.floor((rng() - 0.5) * 6);
        var dh = 62 + Math.floor(rng() * 24);
        features.push({
          kind: "dimm_bank",
          x: Mechanics.clamp(sx, 8, aw - 24),
          y: y2,
          w: 14,
          h: dh,
          phase: rng() * Math.PI * 2,
          led: rng() < 0.85
        });
      } else if (r2 < 0.74) {
        var sw = 12 + Math.floor(rng() * 6);
        var sh = 50 + Math.floor(rng() * 22);
        var bankSide = j % 3;
        var rx = bankSide === 0 ? 10 : (bankSide === 1 ? 82 : aw - sw - 10);
        features.push({
          kind: "spreader",
          x: rx,
          y: y2,
          w: sw,
          h: sh,
          phase: rng() * Math.PI * 2
        });
      } else {
        var iw = 20 + Math.floor(rng() * 8);
        var ih = 18 + Math.floor(rng() * 8);
        features.push({
          kind: "ic_spd",
          x: 16 + Math.floor(rng() * (aw - iw - 32)),
          y: y2,
          w: iw,
          h: ih,
          phase: rng() * Math.PI * 2,
          label: ramLabels[j % ramLabels.length],
          led: true
        });
      }
    }
    for (var p1 = 0; p1 < 20; p1++) {
      pulses.push({
        lane: Math.floor(rng() * 6),
        y: rng() * TILE_H,
        speed: 60 + rng() * 82,
        len: 12 + rng() * 16,
        dir: (p1 % 2 === 0) ? 1 : -1
      });
    }
  } else if (sec.style === "vrm") {
    var chokeLabels = ["R22", "1R0", "VRM", "PH1", "PH2"];
    for (var k = 0; k < 18; k++) {
      var r3 = rng();
      var y3 = Math.floor((k / 18) * TILE_H + rng() * 16) % TILE_H;
      if (r3 < 0.28) {
        var cw3 = 24 + Math.floor(rng() * 5);
        features.push({
          kind: "choke",
          x: 18 + Math.floor(rng() * (aw - cw3 - 36)),
          y: y3,
          w: cw3,
          h: cw3,
          phase: rng() * Math.PI * 2,
          label: chokeLabels[k % chokeLabels.length]
        });
      } else if (r3 < 0.50) {
        features.push({
          kind: "mosfet_bank",
          x: 20 + Math.floor(rng() * (aw - 86)),
          y: y3,
          w: 46,
          h: 16,
          phase: rng() * Math.PI * 2,
          count: 4 + (k % 2)
        });
      } else if (r3 < 0.76) {
        var fd = 34 + Math.floor(rng() * 8);
        features.push({
          kind: "vrm_fan",
          x: 18 + Math.floor(rng() * (aw - fd - 36)),
          y: y3,
          w: fd,
          h: fd,
          phase: rng() * Math.PI * 2
        });
      } else {
        var hw = 32 + Math.floor(rng() * 20);
        var hh = 26 + Math.floor(rng() * 16);
        features.push({
          kind: "heatsink",
          x: 14 + Math.floor(rng() * (aw - hw - 28)),
          y: y3,
          w: hw,
          h: hh,
          phase: rng() * Math.PI * 2
        });
      }
    }
    for (var p2 = 0; p2 < 16; p2++) {
      pulses.push({
        lane: Math.floor(rng() * 4),
        y: rng() * TILE_H,
        speed: 70 + rng() * 85,
        len: 14 + rng() * 18,
        dir: 1
      });
    }
  } else {
    var dieLabels = ["RING0", "L3$", "ALU", "MMU", "SIMD", "CORE"];
    for (var m = 0; m < 18; m++) {
      var r4 = rng();
      var y4 = Math.floor((m / 18) * TILE_H + rng() * 14) % TILE_H;
      if (r4 < 0.46) {
        var rw = 36 + Math.floor(rng() * 16);
        var rh = 34 + Math.floor(rng() * 14);
        features.push({
          kind: "reticle",
          x: 34 + Math.floor(rng() * (aw - rw - 68)),
          y: y4,
          w: rw,
          h: rh,
          phase: rng() * Math.PI * 2,
          label: dieLabels[m % dieLabels.length]
        });
      } else if (r4 < 0.72) {
        var leftRail = (m % 2 === 0);
        features.push({
          kind: "hv_conduit",
          x: leftRail ? 12 : (aw - 22),
          y: y4,
          w: 10,
          h: 48 + Math.floor(rng() * 18),
          phase: rng() * Math.PI * 2
        });
      } else {
        features.push({
          kind: "crossbar",
          x: 36 + Math.floor(rng() * (aw - 100)),
          y: y4,
          w: 28,
          h: 28,
          phase: rng() * Math.PI * 2
        });
      }
    }
    for (var p3 = 0; p3 < 22; p3++) {
      pulses.push({
        lane: Math.floor(rng() * 6),
        y: rng() * TILE_H,
        speed: 75 + rng() * 95,
        len: 10 + rng() * 16,
        dir: (p3 % 3 === 0) ? -1 : 1
      });
    }
  }

  return { features: features, pulses: pulses };
}

// =============================================================================
// LEVEL STATE LIFECYCLE
// =============================================================================
function createLevelState(sectorIdx, loopNum, seed) {
  var sec = getSector(sectorIdx);
  var lp = Math.max(1, Math.floor(loopNum || 1));
  var sd = (seed && seed > 0) ? Math.floor(seed) : 202612;
  var board = makeSectorBoard(sec.idx, sd);

  return {
    sectorIdx: sec.idx,
    loopNum: lp,
    seed: sd,
    rng: Mechanics.makeRng(sd + sec.idx * 313 + lp * 71),
    time: 0,
    scrollY: 0,
    sectorProgress: 0,
    sectorTime: 0,
    progressNorm: 0,
    currentBeatIdx: 0,
    beatFired: {},
    waveCd: sec.idx === 0 ? 2.60 : 0.70,
    groundCd: sec.idx === 0 ? 6.20 : 1.70,
    hazardCd: sec.idx === 0 ? 8.00 : 4.50,
    bossWarnTimer: 0,
    bossWarnSent: false,
    bossSpawnSent: false,
    waveCounter: 0,
    nextHazardId: 1,
    boardFeatures: board.features,
    busPulses: board.pulses,
    hazards: []
  };
}

function resetLevel(levelState, sectorIdx, loopNum, seed) {
  var fresh = createLevelState(sectorIdx, loopNum, seed);
  if (!levelState) return fresh;
  levelState.sectorIdx = fresh.sectorIdx;
  levelState.loopNum = fresh.loopNum;
  levelState.seed = fresh.seed;
  levelState.rng = fresh.rng;
  levelState.time = 0;
  levelState.scrollY = 0;
  levelState.sectorProgress = 0;
  levelState.sectorTime = 0;
  levelState.progressNorm = 0;
  levelState.currentBeatIdx = 0;
  levelState.beatFired = {};
  levelState.waveCd = fresh.waveCd;
  levelState.groundCd = fresh.groundCd;
  levelState.hazardCd = fresh.hazardCd;
  levelState.bossWarnTimer = 0;
  levelState.bossWarnSent = false;
  levelState.bossSpawnSent = false;
  levelState.waveCounter = 0;
  levelState.nextHazardId = 1;
  levelState.boardFeatures = fresh.boardFeatures;
  levelState.busPulses = fresh.busPulses;
  levelState.hazards = [];
  return levelState;
}

// =============================================================================
// HAZARD GENERATION & FAIRNESS INVARIANTS
// =============================================================================
function getHazards(levelState) {
  return levelState ? levelState.hazards : [];
}

function clearActiveHazards(levelState) {
  if (!levelState) return;
  levelState.hazards = [];
}

function lethalCoverageRatio(hazards, newWidth) {
  var total = newWidth || 0;
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i];
    if (h.lethal && h.phase !== "cooldown" && h.shape === "rect_v") {
      total += h.w;
    }
  }
  return total / Mechanics.ARENA_W;
}

function overlapsExistingLethalX(hazards, x, w) {
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i];
    if (!h.lethal || h.phase === "cooldown") continue;
    if (h.shape === "rect_v") {
      if (x < h.x + h.w + 18 && x + w + 18 > h.x) return true;
    }
  }
  return false;
}

function spawnHazard(levelState, kind, opts) {
  opts = opts || {};
  var aw = Mechanics.ARENA_W;
  var ah = Mechanics.ARENA_H;
  var hazards = levelState.hazards;
  var rng = levelState.rng;
  var px = (opts.playerX !== undefined) ? opts.playerX : aw * 0.5;

  if (kind === "clock_surge") {
    var lanes = [30, 62, 96, 124, 158, 190];
    var w = 24;
    if (lethalCoverageRatio(hazards, w) > 0.44) return null;
    var pick = opts.laneIdx !== undefined ? opts.laneIdx : Math.floor(rng() * lanes.length);
    var lx = lanes[((pick % lanes.length) + lanes.length) % lanes.length];
    if (opts.laneIdx === undefined && Math.abs((lx + w * 0.5) - px) < 20) {
      lx = lanes[(pick + 2) % lanes.length];
    }
    if (overlapsExistingLethalX(hazards, lx, w)) {
      lx = lanes[(pick + 3) % lanes.length];
      if (overlapsExistingLethalX(hazards, lx, w)) return null;
    }
    var hz1 = {
      id: levelState.nextHazardId++,
      kind: "clock_surge",
      shape: "rect_v",
      phase: "telegraph",
      timer: 1.35,
      maxTimer: 1.35,
      telegraphDur: 1.35,
      activeDur: 1.05,
      cooldownDur: 0.45,
      x: lx,
      y: 0,
      w: w,
      h: ah,
      r: 0,
      lethal: true,
      scrolls: false,
      pushVx: 0,
      pushVy: 0,
      gapX: 0,
      gapW: 0
    };
    hazards.push(hz1);
    return hz1;
  }

  if (kind === "data_barrier") {
    // Prevent overlapping horizontal barriers within 90px vertically
    for (var bi = 0; bi < hazards.length; bi++) {
      if (hazards[bi].kind === "data_barrier" && hazards[bi].y < 95) return null;
    }
    var gapW = 74;
    var gapOptions = [18, 85, 152];
    var gapX = opts.gapX !== undefined ? opts.gapX : gapOptions[Math.floor(rng() * gapOptions.length)];
    var hz2 = {
      id: levelState.nextHazardId++,
      kind: "data_barrier",
      shape: "barrier_h",
      phase: "telegraph",
      timer: 1.25,
      maxTimer: 1.25,
      telegraphDur: 1.25,
      activeDur: 1.20,
      cooldownDur: 0.45,
      x: 0,
      y: 34 + rng() * 26,
      w: aw,
      h: 14,
      r: 0,
      lethal: true,
      scrolls: true,
      pushVx: 0,
      pushVy: 0,
      gapX: Mechanics.clamp(gapX, 12, aw - gapW - 12),
      gapW: gapW
    };
    hazards.push(hz2);
    return hz2;
  }

  if (kind === "thermal_vent") {
    var vCorridors = [34, 100, 166];
    var vw = 44;
    if (lethalCoverageRatio(hazards, vw) > 0.44) return null;
    var vIdx = opts.laneIdx !== undefined ? opts.laneIdx : Math.floor(rng() * vCorridors.length);
    var vx = vCorridors[((vIdx % vCorridors.length) + vCorridors.length) % vCorridors.length];
    if (overlapsExistingLethalX(hazards, vx, vw)) {
      vx = vCorridors[(vIdx + 1) % vCorridors.length];
      if (overlapsExistingLethalX(hazards, vx, vw)) return null;
    }
    var hz3 = {
      id: levelState.nextHazardId++,
      kind: "thermal_vent",
      shape: "rect_v",
      phase: "telegraph",
      timer: 1.30,
      maxTimer: 1.30,
      telegraphDur: 1.30,
      activeDur: 1.45,
      cooldownDur: 0.45,
      x: vx,
      y: 0,
      w: vw,
      h: ah,
      r: 0,
      lethal: true,
      scrolls: false,
      pushVx: 0,
      pushVy: 0,
      gapX: 0,
      gapW: 0
    };
    hazards.push(hz3);
    return hz3;
  }

  if (kind === "fan_draft") {
    var fr = 44;
    var fx = opts.x !== undefined ? opts.x : (56 + rng() * (aw - 112));
    var hz4 = {
      id: levelState.nextHazardId++,
      kind: "fan_draft",
      shape: "circle",
      phase: "telegraph",
      timer: 0.80,
      maxTimer: 0.80,
      telegraphDur: 0.80,
      activeDur: 2.60,
      cooldownDur: 0.50,
      x: fx,
      y: 38,
      w: 0,
      h: 0,
      r: fr,
      lethal: false,
      scrolls: true,
      pushVx: (rng() < 0.5 ? -1 : 1) * 20,
      pushVy: 32,
      gapX: 0,
      gapW: 0
    };
    hazards.push(hz4);
    return hz4;
  }

  if (kind === "litho_sweep") {
    var lw = 42;
    if (lethalCoverageRatio(hazards, lw) > 0.44) return null;
    var lCorridors = [32, 101, 170];
    var lIdx = opts.laneIdx !== undefined ? opts.laneIdx : Math.floor(rng() * lCorridors.length);
    var lx2 = lCorridors[((lIdx % lCorridors.length) + lCorridors.length) % lCorridors.length];
    // Prefer not dropping right onto edge-trapped player if avoidable
    if (Math.abs((lx2 + lw * 0.5) - px) < 16 && opts.laneIdx === undefined) {
      lx2 = lCorridors[(lIdx + 1) % lCorridors.length];
    }
    if (overlapsExistingLethalX(hazards, lx2, lw)) return null;
    var hz5 = {
      id: levelState.nextHazardId++,
      kind: "litho_sweep",
      shape: "rect_v",
      phase: "telegraph",
      timer: 1.20,
      maxTimer: 1.20,
      telegraphDur: 1.20,
      activeDur: 1.15,
      cooldownDur: 0.45,
      x: lx2,
      y: 0,
      w: lw,
      h: ah,
      r: 0,
      lethal: true,
      scrolls: false,
      pushVx: 0,
      pushVy: 0,
      gapX: 0,
      gapW: 0
    };
    hazards.push(hz5);
    return hz5;
  }

  if (kind === "cap_discharge") {
    var cr = 36;
    var cx = opts.x !== undefined ? opts.x : (48 + rng() * (aw - 96));
    var cy = opts.y !== undefined ? opts.y : (54 + rng() * 68);
    var hz6 = {
      id: levelState.nextHazardId++,
      kind: "cap_discharge",
      shape: "circle",
      phase: "telegraph",
      timer: 1.25,
      maxTimer: 1.25,
      telegraphDur: 1.25,
      activeDur: 1.05,
      cooldownDur: 0.45,
      x: cx,
      y: cy,
      w: 0,
      h: 0,
      r: cr,
      lethal: true,
      scrolls: true,
      pushVx: 0,
      pushVy: 0,
      gapX: 0,
      gapW: 0
    };
    hazards.push(hz6);
    return hz6;
  }

  return null;
}

// =============================================================================
// WAVE TIMELINE & LEVEL SIMULATION STEP
// =============================================================================
function chooseSupplyHint(context) {
  if (!context) return "weapon";
  if ((context.playerShields || 3) <= 1 && (context.playerWeaponLv || 1) >= 2) return "shield";
  if ((context.playerWeaponLv || 1) < Mechanics.MAX_WEAPON_LV) return "weapon";
  if ((context.playerShields || 3) < 3) return "shield";
  if ((context.playerBombs || 0) < 1) return "bomb";
  return "shard";
}

function stepLevel(levelState, dt, phase, context) {
  context = context || {};
  var sec = getSector(levelState.sectorIdx);
  var lp = Math.max(1, levelState.loopNum || 1);
  var loopScrollMul = Math.min(1.30, 1 + (lp - 1) * 0.08);
  var ctxScrollMul = (context.scrollMul && context.scrollMul > 0) ? context.scrollMul : 1.0;

  var scrollSpd = sec.scrollSpeed * loopScrollMul * ctxScrollMul;
  if (phase === "gameover") scrollSpd = 16;
  else if (phase === "boss") scrollSpd *= 0.55;

  levelState.time += dt;
  var scrollDelta = scrollSpd * dt;
  levelState.scrollY = (levelState.scrollY + scrollDelta) % TILE_H;

  for (var bp = 0; bp < levelState.busPulses.length; bp++) {
    var pul = levelState.busPulses[bp];
    pul.y = ((pul.y + pul.dir * pul.speed * dt) % TILE_H + TILE_H) % TILE_H;
  }

  var airSpawns = [];
  var groundSpawns = [];
  var hazardEvents = [];
  var triggerBossWarn = false;
  var triggerBossSpawn = false;
  var beatChanged = false;

  // Update active & telegraphed hazards across playing/bossWarn
  for (var hi = levelState.hazards.length - 1; hi >= 0; hi--) {
    var hz = levelState.hazards[hi];
    if (hz.scrolls) {
      hz.y += scrollDelta;
      if (hz.y - hz.r > Mechanics.ARENA_H + 36) {
        levelState.hazards.splice(hi, 1);
        continue;
      }
    }
    hz.timer -= dt;
    if (hz.timer <= 0) {
      if (hz.phase === "telegraph") {
        hz.phase = "active";
        hz.timer = hz.activeDur;
        hz.maxTimer = hz.activeDur;
        hazardEvents.push({ type: "activate", kind: hz.kind, x: hz.x, y: hz.y });
      } else if (hz.phase === "active") {
        hz.phase = "cooldown";
        hz.timer = hz.cooldownDur;
        hz.maxTimer = hz.cooldownDur;
      } else {
        levelState.hazards.splice(hi, 1);
      }
    }
  }

  if (phase === "bossWarn") {
    levelState.bossWarnTimer += dt;
    if (!levelState.bossSpawnSent && levelState.bossWarnTimer >= 2.0) {
      levelState.bossSpawnSent = true;
      triggerBossSpawn = true;
    }
    return {
      scrollSpd: scrollSpd,
      scrollDelta: scrollDelta,
      progressNorm: levelState.progressNorm,
      beatIdx: levelState.currentBeatIdx,
      beatChanged: false,
      airSpawns: airSpawns,
      groundSpawns: groundSpawns,
      hazardEvents: hazardEvents,
      triggerBossWarn: false,
      triggerBossSpawn: triggerBossSpawn
    };
  }

  if (phase !== "playing") {
    return {
      scrollSpd: scrollSpd,
      scrollDelta: scrollDelta,
      progressNorm: levelState.progressNorm,
      beatIdx: levelState.currentBeatIdx,
      beatChanged: false,
      airSpawns: airSpawns,
      groundSpawns: groundSpawns,
      hazardEvents: hazardEvents,
      triggerBossWarn: false,
      triggerBossSpawn: false
    };
  }

  // Advance sector progress & beat index
  levelState.sectorTime += dt;
  levelState.sectorProgress += scrollDelta;
  var p = Mechanics.clamp(levelState.sectorProgress / sec.sectorDist, 0, 1);
  levelState.progressNorm = p;

  var newBeat = 0;
  if (p >= 0.90) newBeat = 4;
  else if (p >= 0.72) newBeat = 3;
  else if (p >= 0.44) newBeat = 2;
  else if (p >= 0.18) newBeat = 1;

  if (newBeat !== levelState.currentBeatIdx) {
    levelState.currentBeatIdx = newBeat;
    beatChanged = true;
  }

  var rng = levelState.rng;
  var aw = Mechanics.ARENA_W;
  var fired = levelState.beatFired;
  var activeAir = context.activeAirCount || 0;
  var activeGround = context.activeGroundCount || 0;
  var hasCarrier = !!context.hasCarrier;

  var maxAir = Math.min(20, sec.maxAir + (lp - 1) * 2);
  var maxGround = Math.min(5, sec.maxGround + (lp > 1 ? 1 : 0));
  var waveCadenceMul = Math.max(0.72, 1 - (lp - 1) * 0.09);
  var groundCadenceMul = Math.max(0.74, 1 - (lp - 1) * 0.08);
  var hazardCdMul = Math.max(0.70, 1 - (lp - 1) * 0.10);

  function fireOnce(key) {
    if (fired[key]) return false;
    fired[key] = true;
    return true;
  }

  function tryEmitHazard(kind, opts) {
    var h = spawnHazard(levelState, kind, opts);
    if (h) {
      hazardEvents.push({ type: "telegraph", kind: h.kind, x: h.x, y: h.y });
      if (context.state) Mechanics.emitSfx(context.state, "clock");
    }
    return h;
  }

  // ---------------------------------------------------------------------------
  // SCRIPTED SECTOR TIMELINE MILESTONES
  // ---------------------------------------------------------------------------
  if (sec.idx === 0) {
    if (p >= 0.02 && fireOnce("s0_b0_air")) {
      airSpawns.push({ pattern: "sine_stream", count: 5, side: 1, x: 64, targetY: 44, isScripted: true, supplyHint: null });
    }
    if (p >= 0.14 && fireOnce("s0_b0_gnd")) {
      groundSpawns.push({ kind: "rotary", x: 176, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.30 && fireOnce("s0_b1_spiders")) {
      airSpawns.push({ pattern: "flank_wall", count: 2, side: 0, x: 72, targetY: 48, isScripted: true, supplyHint: null });
    }
    if (p >= 0.34 && fireOnce("s0_b1_haz")) {
      tryEmitHazard("clock_surge", { laneIdx: 2, playerX: context.playerX });
    }
    if (p >= 0.40 && fireOnce("s0_b1_dive")) {
      airSpawns.push({ pattern: "dive_lane", count: 3, side: 0, x: aw * 0.5, targetY: 36, isScripted: true, supplyHint: null });
    }
    if (p >= 0.46 && fireOnce("s0_b2_crunch")) {
      if (!hasCarrier) {
        airSpawns.push({ pattern: "gunship_escort", count: 1, side: 1, x: 60, targetY: 44, isScripted: true, supplyHint: null });
      }
      groundSpawns.push({ kind: "rotary", x: 48, y: -16, paired: false, isScripted: true });
      groundSpawns.push({ kind: "rotary", x: 196, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.55 && fireOnce("s0_b2_haz")) {
      tryEmitHazard("clock_surge", { laneIdx: 4, playerX: context.playerX });
    }
    if (p >= 0.60 && fireOnce("s0_b2_pincer")) {
      airSpawns.push({ pattern: "cross_pincer", count: 6, side: 0, x: aw * 0.5, targetY: 42, isScripted: true, supplyHint: null });
    }
    if (p >= 0.74 && fireOnce("s0_b3_haz")) {
      tryEmitHazard("clock_surge", { laneIdx: 3, playerX: context.playerX });
    }
    if (p >= 0.82 && fireOnce("s0_b3_supply")) {
      airSpawns.push({ pattern: "supply_squad", count: 5, side: 1, x: aw * 0.5, targetY: 46, isScripted: true, supplyHint: chooseSupplyHint(context) });
    }
  } else if (sec.idx === 1) {
    if (p >= 0.02 && fireOnce("s1_b0_air")) {
      airSpawns.push({ pattern: "v_wedge", count: 5, side: 0, x: aw * 0.5, targetY: 40, isScripted: true, supplyHint: null });
    }
    if (p >= 0.11 && fireOnce("s1_b0_gnd")) {
      groundSpawns.push({ kind: "coil", x: 122, y: -16, paired: true, isScripted: true });
    }
    if (p >= 0.20 && fireOnce("s1_b1_mid")) {
      airSpawns.push({ pattern: "flank_wall", count: 2, side: 0, x: 84, targetY: 50, isScripted: true, supplyHint: null });
      groundSpawns.push({ kind: "busGate", x: 42, y: -16, paired: true, isScripted: true });
    }
    if (p >= 0.22 && fireOnce("s1_b1_haz1")) {
      tryEmitHazard("data_barrier", { gapX: 85, playerX: context.playerX });
    }
    if (p >= 0.33 && fireOnce("s1_b1_dive")) {
      airSpawns.push({ pattern: "dive_lane", count: 5, side: 0, x: aw * 0.5, targetY: 38, isScripted: true, supplyHint: null });
    }
    if (p >= 0.36 && fireOnce("s1_b1_haz2")) {
      tryEmitHazard("data_barrier", { gapX: 152, playerX: context.playerX });
    }
    if (p >= 0.46 && fireOnce("s1_b2_crunch")) {
      if (!hasCarrier) {
        airSpawns.push({ pattern: "gunship_escort", count: 2, side: -1, x: 122, targetY: 46, isScripted: true, supplyHint: null });
      }
      groundSpawns.push({ kind: "busGate", x: 202, y: -16, paired: true, isScripted: true });
    }
    if (p >= 0.49 && fireOnce("s1_b2_haz1")) {
      tryEmitHazard("data_barrier", { gapX: 18, playerX: context.playerX });
    }
    if (p >= 0.58 && fireOnce("s1_b2_snipe")) {
      airSpawns.push({ pattern: "sniper_nest", count: 2, side: 0, x: aw * 0.5, targetY: 44, isScripted: true, supplyHint: null });
    }
    if (p >= 0.62 && fireOnce("s1_b2_haz2")) {
      tryEmitHazard("data_barrier", { gapX: 85, playerX: context.playerX });
    }
    if (p >= 0.74 && fireOnce("s1_b3_haz")) {
      tryEmitHazard("data_barrier", { gapX: 152, playerX: context.playerX });
    }
    if (p >= 0.82 && fireOnce("s1_b3_supply")) {
      airSpawns.push({ pattern: "supply_squad", count: 5, side: -1, x: aw * 0.5, targetY: 46, isScripted: true, supplyHint: chooseSupplyHint(context) });
    }
  } else if (sec.idx === 2) {
    if (p >= 0.02 && fireOnce("s2_b0_air")) {
      airSpawns.push({ pattern: "sine_stream", count: 7, side: -1, x: aw - 64, targetY: 44, isScripted: true, supplyHint: null });
    }
    if (p >= 0.09 && fireOnce("s2_b0_gnd")) {
      groundSpawns.push({ kind: "rotary", x: 38, y: -16, paired: false, isScripted: true });
      groundSpawns.push({ kind: "rotary", x: 206, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.10 && fireOnce("s2_b0_fan")) {
      tryEmitHazard("fan_draft", { x: 74, playerX: context.playerX });
    }
    if (p >= 0.20 && fireOnce("s2_b1_wall")) {
      airSpawns.push({ pattern: "flank_wall", count: 3, side: 0, x: aw * 0.5, targetY: 48, isScripted: true, supplyHint: null });
    }
    if (p >= 0.23 && fireOnce("s2_b1_vent")) {
      tryEmitHazard("thermal_vent", { laneIdx: 1, playerX: context.playerX });
    }
    if (p >= 0.31 && fireOnce("s2_b1_coil")) {
      airSpawns.push({ pattern: "dive_lane", count: 5, side: 0, x: aw * 0.5, targetY: 36, isScripted: true, supplyHint: null });
      groundSpawns.push({ kind: "coil", x: 84, y: -16, paired: true, isScripted: true });
    }
    if (p >= 0.35 && fireOnce("s2_b1_fan")) {
      tryEmitHazard("fan_draft", { x: 170, playerX: context.playerX });
    }
    if (p >= 0.46 && fireOnce("s2_b2_crunch")) {
      if (!hasCarrier) {
        airSpawns.push({ pattern: "gunship_escort", count: 3, side: 1, x: 64, targetY: 44, isScripted: true, supplyHint: null });
      }
      groundSpawns.push({ kind: "railCannon", x: 186, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.48 && fireOnce("s2_b2_vent1")) {
      tryEmitHazard("thermal_vent", { laneIdx: 0, playerX: context.playerX });
    }
    if (p >= 0.58 && fireOnce("s2_b2_pincer")) {
      airSpawns.push({ pattern: "cross_pincer", count: 6, side: 0, x: aw * 0.5, targetY: 46, isScripted: true, supplyHint: null });
    }
    if (p >= 0.61 && fireOnce("s2_b2_vent2")) {
      tryEmitHazard("thermal_vent", { laneIdx: 2, playerX: context.playerX });
      tryEmitHazard("fan_draft", { x: 122, playerX: context.playerX });
    }
    if (p >= 0.82 && fireOnce("s2_b3_supply")) {
      airSpawns.push({ pattern: "supply_squad", count: 5, side: 1, x: aw * 0.5, targetY: 46, isScripted: true, supplyHint: chooseSupplyHint(context) });
    }
  } else {
    if (p >= 0.02 && fireOnce("s3_b0_air")) {
      airSpawns.push({ pattern: "cross_pincer", count: 6, side: 0, x: aw * 0.5, targetY: 42, isScripted: true, supplyHint: null });
    }
    if (p >= 0.10 && fireOnce("s3_b0_gnd")) {
      groundSpawns.push({ kind: "railCannon", x: 54, y: -16, paired: false, isScripted: true });
      groundSpawns.push({ kind: "rotary", x: 190, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.19 && fireOnce("s3_b1_mix")) {
      airSpawns.push({ pattern: "flank_wall", count: 3, side: 0, x: aw * 0.5, targetY: 48, isScripted: true, supplyHint: null });
      airSpawns.push({ pattern: "dive_lane", count: 4, side: 0, x: aw * 0.5, targetY: 36, isScripted: true, supplyHint: null });
    }
    if (p >= 0.22 && fireOnce("s3_b1_litho")) {
      tryEmitHazard("litho_sweep", { laneIdx: 1, playerX: context.playerX });
    }
    if (p >= 0.32 && fireOnce("s3_b1_carrier")) {
      if (!hasCarrier) {
        airSpawns.push({ pattern: "gunship_escort", count: 2, side: -1, x: aw - 64, targetY: 46, isScripted: true, supplyHint: null });
      }
      groundSpawns.push({ kind: "coil", x: 122, y: -16, paired: true, isScripted: true });
    }
    if (p >= 0.35 && fireOnce("s3_b1_cap")) {
      tryEmitHazard("cap_discharge", { x: 68, y: 74, playerX: context.playerX });
    }
    if (p >= 0.46 && fireOnce("s3_b2_crunch")) {
      if (!hasCarrier) {
        airSpawns.push({ pattern: "gunship_escort", count: 3, side: 1, x: 122, targetY: 44, isScripted: true, supplyHint: null });
      }
      groundSpawns.push({ kind: "railCannon", x: 46, y: -16, paired: false, isScripted: true });
      groundSpawns.push({ kind: "railCannon", x: 198, y: -16, paired: false, isScripted: true });
    }
    if (p >= 0.48 && fireOnce("s3_b2_litho")) {
      tryEmitHazard("litho_sweep", { laneIdx: 0, playerX: context.playerX });
    }
    if (p >= 0.60 && fireOnce("s3_b2_cap")) {
      airSpawns.push({ pattern: "sniper_nest", count: 2, side: 0, x: aw * 0.5, targetY: 42, isScripted: true, supplyHint: null });
      tryEmitHazard("cap_discharge", { x: 164, y: 66, playerX: context.playerX });
    }
    if (p >= 0.73 && fireOnce("s3_b3_litho")) {
      tryEmitHazard("litho_sweep", { laneIdx: 2, playerX: context.playerX });
    }
    if (p >= 0.82 && fireOnce("s3_b3_supply")) {
      airSpawns.push({ pattern: "supply_squad", count: 5, side: 1, x: aw * 0.5, targetY: 46, isScripted: true, supplyHint: chooseSupplyHint(context) });
    }
  }

  // ---------------------------------------------------------------------------
  // DYNAMIC FILLER WAVES & GROUND UNITS (Paused during Breather 0.81+ & Approach)
  // ---------------------------------------------------------------------------
  var allowDynamic = p < 0.81;
  if (allowDynamic) {
    levelState.waveCd -= dt;
    levelState.groundCd -= dt;
    levelState.hazardCd -= dt;

    if (levelState.waveCd <= 0 && activeAir < maxAir) {
      levelState.waveCounter++;
      var wRoll = rng();
      var pattern = "sine_stream";
      var cnt = sec.idx >= 2 ? 7 : 6;
      var side = rng() < 0.5 ? -1 : 1;
      var wx = side > 0 ? (38 + rng() * 54) : (aw - 38 - rng() * 54);

      if (sec.idx === 0 && p < 0.30) {
        pattern = rng() < 0.5 ? "v_wedge" : "sine_stream";
        cnt = pattern === "v_wedge" ? 4 : 5;
      } else if (p >= 0.44 && !hasCarrier && wRoll > 0.86) {
        pattern = "gunship_escort";
        cnt = 2;
      } else if (wRoll < 0.36) {
        pattern = rng() < 0.45 ? "v_wedge" : "sine_stream";
        cnt = pattern === "v_wedge" ? 5 : (sec.idx >= 2 ? 7 : 6);
      } else if (wRoll < 0.56 && (sec.idx >= 1 || p >= 0.42)) {
        pattern = "flank_wall";
        cnt = 2;
      } else if (wRoll < 0.82 || sec.idx === 0) {
        pattern = rng() < 0.45 ? "cross_pincer" : "dive_lane";
        cnt = pattern === "cross_pincer" ? 6 : (sec.idx >= 2 ? 4 : 3);
      } else {
        pattern = "sniper_nest";
        cnt = 2;
      }

      airSpawns.push({
        pattern: pattern,
        count: cnt,
        side: side,
        x: wx,
        targetY: 42 + rng() * 24,
        isScripted: false,
        supplyHint: null
      });
      levelState.waveCd = Math.max(0.75, sec.baseWaveCd * waveCadenceMul);
    }

    if (levelState.groundCd <= 0 && activeGround < maxGround && p >= (sec.idx === 0 ? 0.16 : 0.06)) {
      var gRoll = rng();
      var gKind = "rotary";
      var gPaired = false;
      if (sec.idx === 1) {
        gKind = gRoll < 0.42 ? "rotary" : (gRoll < 0.72 ? "coil" : "busGate");
        gPaired = gKind === "coil" || gKind === "busGate";
      } else if (sec.idx === 2) {
        gKind = gRoll < 0.40 ? "rotary" : (gRoll < 0.74 ? "coil" : "railCannon");
        gPaired = gKind === "coil";
      } else if (sec.idx === 3) {
        gKind = gRoll < 0.34 ? "rotary" : (gRoll < 0.66 ? "coil" : "railCannon");
        gPaired = gKind === "coil";
      }
      groundSpawns.push({
        kind: gKind,
        x: 26 + rng() * (aw - 52),
        y: -16,
        paired: gPaired,
        isScripted: false
      });
      levelState.groundCd = Math.max(1.45, sec.baseGroundCd * groundCadenceMul);
    }

    if (levelState.hazardCd <= 0 && p >= 0.22 && p < 0.78) {
      if (sec.idx === 0) tryEmitHazard("clock_surge", { playerX: context.playerX });
      else if (sec.idx === 1) tryEmitHazard("data_barrier", { playerX: context.playerX });
      else if (sec.idx === 2) tryEmitHazard(rng() < 0.62 ? "thermal_vent" : "fan_draft", { playerX: context.playerX });
      else tryEmitHazard(rng() < 0.52 ? "litho_sweep" : "cap_discharge", { playerX: context.playerX });
      var hBase = sec.idx >= 2 ? 5.2 : 5.8;
      levelState.hazardCd = (hBase + rng() * 2.0) * hazardCdMul;
    }
  }

  // Trigger Boss Warning at end of sector distance
  if (p >= 1.0 && !levelState.bossWarnSent) {
    levelState.bossWarnSent = true;
    levelState.bossWarnTimer = 0;
    clearActiveHazards(levelState);
    triggerBossWarn = true;
  }

  return {
    scrollSpd: scrollSpd,
    scrollDelta: scrollDelta,
    progressNorm: levelState.progressNorm,
    beatIdx: levelState.currentBeatIdx,
    beatChanged: beatChanged,
    airSpawns: airSpawns,
    groundSpawns: groundSpawns,
    hazardEvents: hazardEvents,
    triggerBossWarn: triggerBossWarn,
    triggerBossSpawn: false
  };
}

// =============================================================================
// HAZARD COLLISION & AUTO-AI QUERIES
// =============================================================================
function evaluateHazardAt(levelState, x, y, hitR) {
  var res = { hit: false, hazard: null, pushVx: 0, pushVy: 0 };
  if (!levelState || !levelState.hazards) return res;

  var r = hitR || Mechanics.PLAYER_HIT_R;
  for (var i = 0; i < levelState.hazards.length; i++) {
    var hz = levelState.hazards[i];
    if (hz.phase !== "active") continue;

    if (hz.kind === "fan_draft") {
      var fd = Math.hypot(x - hz.x, y - hz.y);
      if (fd < hz.r) {
        var falloff = 1 - fd / hz.r;
        res.pushVy += hz.pushVy * (0.45 + 0.55 * falloff);
        res.pushVx += hz.pushVx * (0.45 + 0.55 * falloff);
      }
      continue;
    }

    if (!hz.lethal) continue;

    if (hz.shape === "rect_v") {
      if (x + r > hz.x + 2 && x - r < hz.x + hz.w - 2 && y + r > hz.y && y - r < hz.y + hz.h) {
        res.hit = true;
        res.hazard = hz;
        return res;
      }
    } else if (hz.shape === "barrier_h") {
      if (y + r > hz.y + 1.5 && y - r < hz.y + hz.h - 1.5) {
        // Safe inside the 74px open corridor
        if (x - r < hz.gapX + 2 || x + r > hz.gapX + hz.gapW - 2) {
          res.hit = true;
          res.hazard = hz;
          return res;
        }
      }
    } else if (hz.shape === "circle") {
      if (Math.hypot(x - hz.x, y - hz.y) < (hz.r - 3) + r) {
        res.hit = true;
        res.hazard = hz;
        return res;
      }
    }
  }
  return res;
}

function sampleHazardDanger(levelState, x, y, lookaheadDt) {
  if (!levelState || !levelState.hazards || levelState.hazards.length === 0) return 0;
  var danger = 0;
  var la = lookaheadDt || 0.14;
  var sec = getSector(levelState.sectorIdx);

  for (var i = 0; i < levelState.hazards.length; i++) {
    var hz = levelState.hazards[i];
    if (!hz.lethal || hz.phase === "cooldown") continue;

    // Treat active and imminent (< 0.85s) telegraphs as dangerous for Auto-AI
    var urgency = 1.0;
    if (hz.phase === "telegraph") {
      if (hz.timer > 0.85) urgency = 0.25;
      else urgency = 0.85 * (1 - hz.timer / 0.85) + 0.25;
    }

    var hy = hz.scrolls ? (hz.y + sec.scrollSpeed * la) : hz.y;

    if (hz.shape === "rect_v") {
      var cx = hz.x + hz.w * 0.5;
      var dx = Math.abs(x - cx) - hz.w * 0.5;
      if (dx < 14) {
        var pen = (14 - Math.max(-hz.w * 0.5, dx)) / 14;
        danger += pen * pen * 680 * urgency;
      }
    } else if (hz.shape === "barrier_h") {
      var cy = hy + hz.h * 0.5;
      var dy = Math.abs(y - cy);
      if (dy < 28) {
        var inGap = (x > hz.gapX + 8 && x < hz.gapX + hz.gapW - 8);
        if (!inGap) {
          var gapCenter = hz.gapX + hz.gapW * 0.5;
          var distToGap = Math.abs(x - gapCenter);
          danger += (420 + distToGap * 4.5) * ((28 - dy) / 28) * urgency;
        }
      }
    } else if (hz.shape === "circle") {
      var cd = Math.hypot(x - hz.x, y - hy);
      if (cd < hz.r + 12) {
        var cpen = (hz.r + 12 - cd) / (hz.r + 12);
        danger += cpen * cpen * 640 * urgency;
      }
    }
  }
  return danger;
}

// =============================================================================
// RENDERING: MOTHERBOARD SUBSTRATE, TRACES, SET-PIECES & HAZARDS
// =============================================================================
function renderBackground(ctx, ox, oy, levelState, pal) {
  var sec = getSector(levelState.sectorIdx);
  var secAccent = Mechanics.palColor(pal, sec.accentKey);
  var traceCol = Mechanics.palColor(pal, sec.traceKey);
  var aw = Mechanics.ARENA_W;
  var ah = Mechanics.ARENA_H;
  var scroll = levelState.scrollY;

  ctx.save();

  // 1. PCB Solder-Mask Substrate
  ctx.fillStyle = pal.isLight ? pal.darkBg : pal.bg;
  ctx.fillRect(ox, oy, aw, ah);

  // 2. Sector-Specific Grid & Trace Topology
  if (sec.style === "bus") {
    drawBusGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol);
  } else if (sec.style === "ram") {
    drawRamGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol);
  } else if (sec.style === "vrm") {
    drawVrmGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol);
  } else {
    drawDieGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol);
  }

  // 3. Scrolling Motherboard Hardware Props (512px seamless wrap)
  for (var fi = 0; fi < levelState.boardFeatures.length; fi++) {
    var f = levelState.boardFeatures[fi];
    var fy = ((f.y + scroll) % TILE_H) - 80;
    if (fy > ah + 40 || fy + f.h < -40) continue;
    drawPcbFeature(ctx, ox + f.x, oy + fy, f, levelState, pal, secAccent);
  }

  ctx.restore();
}

function drawBusGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol) {
  var gridStep = 16;
  var gridOff = scroll % gridStep;
  ctx.strokeStyle = pal.isLight ? pal.muted : pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.22 : 0.32;
  ctx.lineWidth = 1;
  for (var gx = 0; gx <= aw; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(ox + gx + 0.5, oy); ctx.lineTo(ox + gx + 0.5, oy + ah); ctx.stroke();
  }
  for (var gy = -gridStep; gy <= ah + gridStep; gy += gridStep) {
    var sy = Math.round(oy + gy + gridOff) + 0.5;
    ctx.beginPath(); ctx.moveTo(ox, sy); ctx.lineTo(ox + aw, sy); ctx.stroke();
  }

  ctx.globalAlpha = pal.isLight ? 0.38 : 0.28;
  ctx.strokeStyle = traceCol;
  ctx.lineWidth = 1.4;
  var laneXs = [18, 42, 74, 108, 136, 170, 202, 226];
  for (var li = 0; li < laneXs.length; li++) {
    var lx = ox + laneXs[li];
    ctx.beginPath(); ctx.moveTo(lx, oy); ctx.lineTo(lx, oy + ah); ctx.stroke();
    for (var jy = -64; jy < ah + 64; jy += 64) {
      var by = oy + jy + (scroll % 64);
      var dir = (li % 2 === 0) ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(lx, by);
      ctx.lineTo(lx + dir * 10, by + 10);
      ctx.lineTo(lx + dir * 10, by + 28);
      ctx.stroke();
      ctx.fillStyle = pal.yellow;
      ctx.fillRect(Math.round(lx + dir * 10 - 1.5), Math.round(by + 28 - 1.5), 3, 3);
    }
  }

  ctx.globalAlpha = pal.isLight ? 0.60 : 0.78;
  ctx.fillStyle = secAccent;
  for (var pi = 0; pi < levelState.busPulses.length; pi++) {
    var pul = levelState.busPulses[pi];
    var px = ox + laneXs[pul.lane % laneXs.length];
    var py = (pul.y + scroll * 0.6) % TILE_H - 64;
    if (py > -20 && py < ah + 20) {
      ctx.fillRect(Math.round(px - 1), Math.round(oy + py), 2, pul.len);
    }
  }
  ctx.globalAlpha = 1;
}

function drawRamGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol) {
  var gridStep = 16;
  var gridOff = scroll % gridStep;
  ctx.strokeStyle = pal.isLight ? pal.muted : pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.22 : 0.30;
  ctx.lineWidth = 1;
  for (var gx = 0; gx <= aw; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(ox + gx + 0.5, oy); ctx.lineTo(ox + gx + 0.5, oy + ah); ctx.stroke();
  }
  for (var gy = -gridStep; gy <= ah + gridStep; gy += gridStep) {
    var sy = Math.round(oy + gy + gridOff) + 0.5;
    ctx.beginPath(); ctx.moveTo(ox, sy); ctx.lineTo(ox + aw, sy); ctx.stroke();
  }

  // Dual-channel corridor dividers
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ox + 81, oy); ctx.lineTo(ox + 81, oy + ah);
  ctx.moveTo(ox + 163, oy); ctx.lineTo(ox + 163, oy + ah);
  ctx.stroke();

  // Serpentine length-matched differential pairs
  var pairs = [32, 60, 104, 140, 184, 212];
  ctx.strokeStyle = traceCol;
  ctx.globalAlpha = pal.isLight ? 0.38 : 0.30;
  ctx.lineWidth = 1.1;
  for (var i = 0; i < pairs.length; i++) {
    for (var s = -1; s <= 1; s += 2) {
      var lx = ox + pairs[i] + s * 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, oy);
      for (var my = -64; my < ah + 64; my += 64) {
        var wy = oy + my + (scroll % 64);
        ctx.lineTo(lx, wy);
        ctx.lineTo(lx + 4, wy + 5);
        ctx.lineTo(lx - 4, wy + 11);
        ctx.lineTo(lx + 4, wy + 17);
        ctx.lineTo(lx, wy + 22);
      }
      ctx.lineTo(lx, oy + ah);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = pal.isLight ? 0.62 : 0.78;
  for (var pi = 0; pi < levelState.busPulses.length; pi++) {
    var pul = levelState.busPulses[pi];
    var px = ox + pairs[pul.lane % pairs.length];
    var py = (pul.y + scroll * 0.7) % TILE_H - 64;
    if (py > -20 && py < ah + 20) {
      ctx.fillStyle = (pi % 2 === 0) ? secAccent : traceCol;
      ctx.fillRect(Math.round(px - 2), Math.round(oy + py), 1.5, pul.len);
      ctx.fillRect(Math.round(px + 1), Math.round(oy + py + 3), 1.5, pul.len);
    }
  }
  ctx.globalAlpha = 1;
}

function drawVrmGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol) {
  var gridStep = 24;
  var gridOff = scroll % gridStep;
  ctx.strokeStyle = pal.isLight ? pal.muted : pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.24 : 0.34;
  ctx.lineWidth = 1;
  for (var gx = 0; gx <= aw; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(ox + gx + 0.5, oy); ctx.lineTo(ox + gx + 0.5, oy + ah); ctx.stroke();
  }
  for (var gy = -gridStep; gy <= ah + gridStep; gy += gridStep) {
    var sy = Math.round(oy + gy + gridOff) + 0.5;
    ctx.beginPath(); ctx.moveTo(ox, sy); ctx.lineTo(ox + aw, sy); ctx.stroke();
  }

  // Heavy high-current copper power rails
  var rails = [36, 92, 152, 208];
  for (var ri = 0; ri < rails.length; ri++) {
    ctx.fillStyle = traceCol;
    ctx.globalAlpha = pal.isLight ? 0.16 : 0.22;
    ctx.fillRect(ox + rails[ri] - 2, oy, 4, ah);
    ctx.strokeStyle = secAccent;
    ctx.globalAlpha = pal.isLight ? 0.34 : 0.28;
    ctx.lineWidth = 1.6;
    for (var jy = -64; jy < ah + 64; jy += 64) {
      var by = oy + jy + (scroll % 64);
      var dir = (ri % 2 === 0) ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(ox + rails[ri], by);
      ctx.lineTo(ox + rails[ri] + dir * 14, by + 14);
      ctx.lineTo(ox + rails[ri] + dir * 14, by + 32);
      ctx.stroke();
    }
  }

  // Edge thermal hazard tick marks
  ctx.fillStyle = secAccent;
  ctx.globalAlpha = 0.28;
  for (var ty = -16; ty < ah + 16; ty += 16) {
    var my = Math.round(oy + ty + (scroll % 16));
    ctx.fillRect(ox + 2, my, 4, 6);
    ctx.fillRect(ox + aw - 6, my, 4, 6);
  }

  ctx.globalAlpha = pal.isLight ? 0.62 : 0.78;
  ctx.fillStyle = pal.brightYellow;
  for (var pi = 0; pi < levelState.busPulses.length; pi++) {
    var pul = levelState.busPulses[pi];
    var px = ox + rails[pul.lane % rails.length];
    var py = (pul.y + scroll * 0.75) % TILE_H - 64;
    if (py > -20 && py < ah + 20) {
      ctx.fillRect(Math.round(px - 1.5), Math.round(oy + py), 3, pul.len);
    }
  }
  ctx.globalAlpha = 1;
}

function drawDieGridAndTraces(ctx, ox, oy, aw, ah, scroll, levelState, pal, secAccent, traceCol) {
  // 32px wafer reticle grid + faint 8px lithography sub-cells
  var subStep = 8;
  var subOff = scroll % subStep;
  ctx.strokeStyle = pal.isLight ? pal.muted : pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.14 : 0.20;
  ctx.lineWidth = 0.75;
  for (var sx = 0; sx <= aw; sx += subStep) {
    ctx.beginPath(); ctx.moveTo(ox + sx + 0.5, oy); ctx.lineTo(ox + sx + 0.5, oy + ah); ctx.stroke();
  }
  for (var sy = -subStep; sy <= ah + subStep; sy += subStep) {
    var y0 = Math.round(oy + sy + subOff) + 0.5;
    ctx.beginPath(); ctx.moveTo(ox, y0); ctx.lineTo(ox + aw, y0); ctx.stroke();
  }

  var majStep = 32;
  var majOff = scroll % majStep;
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = pal.isLight ? 0.26 : 0.28;
  ctx.lineWidth = 1;
  for (var mx = 0; mx <= aw; mx += majStep) {
    ctx.beginPath(); ctx.moveTo(ox + mx + 0.5, oy); ctx.lineTo(ox + mx + 0.5, oy + ah); ctx.stroke();
  }
  for (var my = -majStep; my <= ah + majStep; my += majStep) {
    var y1 = Math.round(oy + my + majOff) + 0.5;
    ctx.beginPath(); ctx.moveTo(ox, y1); ctx.lineTo(ox + aw, y1); ctx.stroke();
  }

  // Twin outer HV rails + 6 central lithography interconnects
  ctx.fillStyle = secAccent;
  ctx.globalAlpha = pal.isLight ? 0.14 : 0.20;
  ctx.fillRect(ox + 20, oy, 4, ah);
  ctx.fillRect(ox + aw - 24, oy, 4, ah);

  var busXs = [56, 86, 114, 130, 158, 188];
  ctx.globalAlpha = pal.isLight ? 0.36 : 0.28;
  ctx.lineWidth = 1.2;
  for (var bi = 0; bi < busXs.length; bi++) {
    ctx.strokeStyle = (bi % 2 === 0) ? traceCol : secAccent;
    ctx.beginPath(); ctx.moveTo(ox + busXs[bi], oy); ctx.lineTo(ox + busXs[bi], oy + ah); ctx.stroke();
  }

  ctx.globalAlpha = pal.isLight ? 0.65 : 0.80;
  for (var pi = 0; pi < levelState.busPulses.length; pi++) {
    var pul = levelState.busPulses[pi];
    var px = ox + busXs[pul.lane % busXs.length];
    var py = (pul.y + scroll * 0.8) % TILE_H - 64;
    if (py > -20 && py < ah + 20) {
      ctx.fillStyle = (pi % 2 === 0) ? secAccent : traceCol;
      ctx.fillRect(Math.round(px - 1), Math.round(oy + py), 2, pul.len);
    }
  }
  ctx.globalAlpha = 1;
}

// =============================================================================
// BESPOKE PCB SET-PIECE RENDERING (Strict Canvas2D Primitives)
// =============================================================================
function drawPcbFeature(ctx, x, y, f, levelState, pal, secAccent) {
  var bodyCol = pal.isLight ? pal.bg : pal.darkerBg;
  var rimCol = pal.isLight ? pal.darkFg : pal.muted;
  var t = levelState.time;

  if (f.kind === "pcie_slot") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = pal.isLight ? pal.muted : pal.lightBg;
    ctx.fillRect(Math.round(x + 4), Math.round(y + 5), f.w - 12, 4);
    ctx.fillStyle = pal.yellow;
    var step = Math.max(3, Math.floor((f.w - 14) / Math.max(4, f.pins)));
    for (var px = 5; px < f.w - 10; px += step) {
      ctx.fillRect(Math.round(x + px), Math.round(y + 2), 1.5, 2.5);
      ctx.fillRect(Math.round(x + px), Math.round(y + f.h - 4.5), 1.5, 2.5);
    }
    ctx.fillStyle = pal.accent;
    ctx.fillRect(Math.round(x + f.w - 6), Math.round(y + 2), 4, f.h - 4);
    return;
  }

  if (f.kind === "xtal") {
    // Chamfered rectangular crystal housing via polygon path
    var c = 3;
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(x + c, y); ctx.lineTo(x + f.w - c, y);
    ctx.lineTo(x + f.w, y + c); ctx.lineTo(x + f.w, y + f.h - c);
    ctx.lineTo(x + f.w - c, y + f.h); ctx.lineTo(x + c, y + f.h);
    ctx.lineTo(x, y + f.h - c); ctx.lineTo(x, y + c);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pal.fg;
    ctx.fillRect(Math.round(x - 2), Math.round(y + 3), 2, f.h - 6);
    ctx.fillRect(Math.round(x + f.w), Math.round(y + 3), 2, f.h - 6);
    if (Math.sin(t * 10 + f.phase) > 0) {
      ctx.fillStyle = secAccent;
      ctx.fillRect(Math.round(x + f.w * 0.5 - 1.5), Math.round(y + f.h * 0.5 - 1.5), 3, 3);
    }
    return;
  }

  if (f.kind === "ic_qfp" || f.kind === "ic_spd") {
    ctx.fillStyle = pal.yellow;
    ctx.globalAlpha = 0.55;
    var pins = f.pins || 4;
    for (var p = 0; p < pins; p++) {
      var py = y + 3 + (p / Math.max(1, pins - 1)) * (f.h - 6);
      ctx.fillRect(Math.round(x - 2.5), Math.round(py - 0.8), 2.5, 1.6);
      ctx.fillRect(Math.round(x + f.w), Math.round(py - 0.8), 2.5, 1.6);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    if (f.label) {
      ctx.font = "bold 5.5px monospace";
      ctx.fillStyle = rimCol;
      ctx.textAlign = "center";
      ctx.fillText(f.label, x + f.w * 0.5, y + f.h * 0.5 + 2);
      ctx.textAlign = "left";
    }
    if (f.led && Math.sin(t * 5 + f.phase) > 0.25) {
      ctx.fillStyle = secAccent;
      ctx.fillRect(Math.round(x + f.w - 4.5), Math.round(y + 2.5), 2.2, 2.2);
    }
    return;
  }

  if (f.kind === "cap") {
    var ccx = x + f.w * 0.5;
    var ccy = y + f.h * 0.5;
    var cr = f.w * 0.46;
    ctx.fillStyle = bodyCol;
    ctx.beginPath(); ctx.arc(ccx, ccy, cr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pal.yellow;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ccx - cr * 0.45, ccy); ctx.lineTo(ccx + cr * 0.45, ccy);
    ctx.moveTo(ccx, ccy - cr * 0.45); ctx.lineTo(ccx, ccy + cr * 0.45);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  if (f.kind === "dimm_bank") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = secAccent;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.yellow;
    ctx.fillRect(Math.round(x + f.w * 0.5 - 1), Math.round(y + 5), 2, f.h - 10);
    // Top/bottom latches + row-refresh pip
    ctx.fillStyle = pal.fg;
    ctx.fillRect(Math.round(x + 2), Math.round(y), f.w - 4, 2.5);
    ctx.fillRect(Math.round(x + 2), Math.round(y + f.h - 2.5), f.w - 4, 2.5);
    if (f.led) {
      var pipY = y + 8 + (((t * 28 + f.phase * 10) % Math.max(12, f.h - 18)));
      ctx.fillStyle = secAccent;
      ctx.fillRect(Math.round(x + 2), Math.round(pipY), 2.5, 4);
    }
    return;
  }

  if (f.kind === "spreader") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = secAccent;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(Math.round(x + 2), Math.round(y + 4), 2, f.h - 8);
    ctx.globalAlpha = 1;
    return;
  }

  if (f.kind === "choke") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = pal.orange;
    ctx.globalAlpha = 0.45;
    for (var cy = 5; cy < f.h - 4; cy += 4) {
      ctx.fillRect(Math.round(x + 3), Math.round(y + cy), f.w - 6, 1.5);
    }
    ctx.globalAlpha = 1;
    ctx.font = "bold 5.5px monospace";
    ctx.fillStyle = pal.fg;
    ctx.textAlign = "center";
    ctx.fillText(f.label || "R22", x + f.w * 0.5, y + f.h * 0.5 + 2);
    ctx.textAlign = "left";
    return;
  }

  if (f.kind === "mosfet_bank") {
    ctx.fillStyle = pal.orange;
    ctx.globalAlpha = 0.22 + 0.12 * Math.sin(t * 4 + f.phase);
    ctx.fillRect(Math.round(x - 2), Math.round(y - 2), f.w + 4, f.h + 4);
    ctx.globalAlpha = 1;
    var cnt = f.count || 4;
    var fw = Math.floor((f.w - (cnt - 1) * 2) / cnt);
    for (var mi = 0; mi < cnt; mi++) {
      var fx = x + mi * (fw + 2);
      ctx.fillStyle = bodyCol;
      ctx.fillRect(Math.round(fx), Math.round(y), fw, f.h);
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(fx) + 0.5, Math.round(y) + 0.5, fw - 1, f.h - 1);
      ctx.fillStyle = pal.brightRed;
      ctx.fillRect(Math.round(fx + 2), Math.round(y + 2), fw - 4, 2);
    }
    return;
  }

  if (f.kind === "vrm_fan") {
    var fcx = x + f.w * 0.5;
    var fcy = y + f.h * 0.5;
    var fr = f.w * 0.48;
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = pal.isLight ? pal.darkBg : pal.lightBg;
    ctx.beginPath(); ctx.arc(fcx, fcy, fr * 0.88, 0, Math.PI * 2); ctx.fill();
    var spin = t * 8.5 + f.phase;
    ctx.strokeStyle = secAccent;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 2.1;
    for (var b = 0; b < 6; b++) {
      var a = spin + (b * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(fcx, fcy);
      ctx.lineTo(fcx + Math.cos(a) * (fr * 0.80), fcy + Math.sin(a) * (fr * 0.80));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(fcx, fcy, fr * 0.55, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = rimCol;
    ctx.beginPath(); ctx.arc(fcx, fcy, 3.4, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (f.kind === "heatsink") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = pal.isLight ? pal.muted : pal.selection;
    for (var hx = 3; hx < f.w - 3; hx += 3.5) {
      ctx.fillRect(Math.round(x + hx), Math.round(y + 2), 1.5, f.h - 4);
    }
    return;
  }

  if (f.kind === "reticle") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = secAccent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    // Internal SRAM cache sub-blocks
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.25;
    for (var bx = 5; bx < f.w - 8; bx += 7) {
      for (var by = 5; by < f.h - 8; by += 7) {
        if (((bx + by) % 14) < 7) ctx.fillRect(Math.round(x + bx), Math.round(y + by), 4, 4);
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = "bold 5.5px monospace";
    ctx.fillStyle = pal.brightCyan;
    ctx.textAlign = "center";
    ctx.fillText(f.label || "RING0", x + f.w * 0.5, y + f.h * 0.5 + 2);
    ctx.textAlign = "left";
    return;
  }

  if (f.kind === "hv_conduit") {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(Math.round(x), Math.round(y), f.w, f.h);
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, f.w - 1, f.h - 1);
    ctx.fillStyle = pal.brightMagenta;
    for (var hy = 6; hy < f.h - 4; hy += 10) {
      ctx.fillRect(Math.round(x + 2), Math.round(y + hy), f.w - 4, 2);
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (f.kind === "crossbar") {
    var d = 5;
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(x + d, y); ctx.lineTo(x + f.w - d, y);
    ctx.lineTo(x + f.w, y + d); ctx.lineTo(x + f.w, y + f.h - d);
    ctx.lineTo(x + f.w - d, y + f.h); ctx.lineTo(x + d, y + f.h);
    ctx.lineTo(x, y + f.h - d); ctx.lineTo(x, y + d);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = secAccent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    var pulse = 0.45 + 0.45 * Math.sin(t * 6 + f.phase);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = pal.brightCyan;
    ctx.strokeRect(Math.round(x + 6), Math.round(y + 6), f.w - 12, f.h - 12);
    ctx.globalAlpha = 1;
  }
}

// =============================================================================
// ENVIRONMENTAL HAZARD RENDERING (Ground & Overlay Passes)
// =============================================================================
function renderHazards(ctx, ox, oy, levelState, pal, layer) {
  if (!levelState || !levelState.hazards || levelState.hazards.length === 0) return;
  var sec = getSector(levelState.sectorIdx);
  var secAccent = Mechanics.palColor(pal, sec.accentKey);
  var warnCol = Mechanics.palColor(pal, sec.warnKey);
  var t = levelState.time;
  var drawGround = (!layer || layer === "ground");
  var drawOverlay = (!layer || layer === "overlay");

  ctx.save();

  for (var i = 0; i < levelState.hazards.length; i++) {
    var hz = levelState.hazards[i];
    var frac = Mechanics.clamp(hz.timer / Math.max(0.01, hz.maxTimer), 0, 1);

    if (hz.phase === "telegraph" && drawGround) {
      var blink = 0.42 + 0.45 * Math.abs(Math.sin(t * 16));
      if (hz.shape === "rect_v") {
        ctx.fillStyle = warnCol;
        ctx.globalAlpha = 0.10 + 0.08 * (1 - frac);
        ctx.fillRect(ox + hz.x, oy + hz.y, hz.w, hz.h);

        ctx.strokeStyle = warnCol;
        ctx.globalAlpha = blink;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(Math.round(ox + hz.x) + 0.5, oy + 0.5, hz.w - 1, hz.h - 1);

        // Animated chevron warning ticks down the lane
        ctx.beginPath();
        var cx = ox + hz.x + hz.w * 0.5;
        for (var cy = 18; cy < hz.h - 12; cy += 36) {
          var offY = (cy + t * 55) % (hz.h - 16) + 8;
          ctx.moveTo(cx - 6, oy + offY - 4);
          ctx.lineTo(cx, oy + offY + 2);
          ctx.lineTo(cx + 6, oy + offY - 4);
        }
        ctx.stroke();

        // Top countdown progress gauge
        ctx.fillStyle = warnCol;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(ox + hz.x + 2, oy + 3, Math.round((hz.w - 4) * (1 - frac)), 3);
      } else if (hz.shape === "barrier_h") {
        // Left & right closed barrier segments with clear 74px safe gap
        ctx.strokeStyle = warnCol;
        ctx.globalAlpha = blink;
        ctx.lineWidth = 1.4;
        if (hz.gapX > 2) {
          ctx.strokeRect(ox + 1, Math.round(oy + hz.y) + 0.5, hz.gapX - 2, hz.h - 1);
        }
        var rightX = hz.gapX + hz.gapW;
        if (rightX < hz.w - 2) {
          ctx.strokeRect(ox + rightX + 1, Math.round(oy + hz.y) + 0.5, hz.w - rightX - 2, hz.h - 1);
        }
        // Bright green safe-corridor markers
        ctx.strokeStyle = pal.brightGreen;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox + hz.gapX, oy + hz.y - 3);
        ctx.lineTo(ox + hz.gapX, oy + hz.y + hz.h + 3);
        ctx.moveTo(ox + rightX, oy + hz.y - 3);
        ctx.lineTo(ox + rightX, oy + hz.y + hz.h + 3);
        ctx.stroke();
      } else if (hz.shape === "circle") {
        var rCol = hz.lethal ? warnCol : secAccent;
        ctx.strokeStyle = rCol;
        ctx.globalAlpha = blink;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(ox + hz.x, oy + hz.y, hz.r, 0, Math.PI * 2); ctx.stroke();
        // Collapsing timing ring
        ctx.globalAlpha = 0.70;
        ctx.beginPath(); ctx.arc(ox + hz.x, oy + hz.y, Math.max(4, hz.r * frac), 0, Math.PI * 2); ctx.stroke();
      }
      continue;
    }

    if (hz.phase === "active") {
      if (hz.kind === "fan_draft" && drawGround) {
        ctx.strokeStyle = secAccent;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1.5;
        for (var a = 0; a < 3; a++) {
          var ang = t * 5.2 + a * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.arc(ox + hz.x, oy + hz.y, hz.r * (0.45 + a * 0.22), ang, ang + 1.8);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.20;
        ctx.fillStyle = secAccent;
        ctx.beginPath(); ctx.arc(ox + hz.x, oy + hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
      } else if (hz.shape === "rect_v" && drawOverlay) {
        var beamCol = hz.kind === "thermal_vent" ? pal.orange : (hz.kind === "litho_sweep" ? pal.brightMagenta : pal.brightCyan);
        var coreCol = hz.kind === "thermal_vent" ? pal.brightYellow : pal.brightFg;
        ctx.fillStyle = beamCol;
        ctx.globalAlpha = 0.38 + 0.14 * Math.sin(t * 28);
        ctx.fillRect(ox + hz.x, oy + hz.y, hz.w, hz.h);
        var coreW = Math.max(6, Math.round(hz.w * 0.38));
        ctx.fillStyle = coreCol;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(Math.round(ox + hz.x + (hz.w - coreW) * 0.5), oy + hz.y, coreW, hz.h);
      } else if (hz.shape === "barrier_h" && drawOverlay) {
        var rightX2 = hz.gapX + hz.gapW;
        ctx.fillStyle = pal.brightMagenta;
        ctx.globalAlpha = 0.72;
        if (hz.gapX > 1) ctx.fillRect(ox, Math.round(oy + hz.y + 2), hz.gapX, hz.h - 4);
        if (rightX2 < hz.w - 1) ctx.fillRect(ox + rightX2, Math.round(oy + hz.y + 2), hz.w - rightX2, hz.h - 4);
        ctx.fillStyle = pal.brightFg;
        ctx.globalAlpha = 0.85;
        if (hz.gapX > 1) ctx.fillRect(ox, Math.round(oy + hz.y + 5), hz.gapX, 4);
        if (rightX2 < hz.w - 1) ctx.fillRect(ox + rightX2, Math.round(oy + hz.y + 5), hz.w - rightX2, 4);
        ctx.fillStyle = pal.brightGreen;
        ctx.globalAlpha = 0.90;
        ctx.fillRect(ox + hz.gapX - 2, Math.round(oy + hz.y - 1), 3, hz.h + 2);
        ctx.fillRect(ox + rightX2 - 1, Math.round(oy + hz.y - 1), 3, hz.h + 2);
      } else if (hz.shape === "circle" && hz.lethal && drawOverlay) {
        ctx.fillStyle = pal.brightMagenta;
        ctx.globalAlpha = 0.28;
        ctx.beginPath(); ctx.arc(ox + hz.x, oy + hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = pal.brightCyan;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 1.6;
        for (var sp = 0; sp < 6; sp++) {
          var sa = t * 9 + sp * (Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(ox + hz.x, oy + hz.y);
          ctx.lineTo(ox + hz.x + Math.cos(sa + 0.2) * (hz.r * 0.5), oy + hz.y + Math.sin(sa + 0.2) * (hz.r * 0.5));
          ctx.lineTo(ox + hz.x + Math.cos(sa) * hz.r, oy + hz.y + Math.sin(sa) * hz.r);
          ctx.stroke();
        }
      }
      continue;
    }

    if (hz.phase === "cooldown" && drawGround) {
      ctx.globalAlpha = frac * 0.25;
      ctx.fillStyle = secAccent;
      if (hz.shape === "rect_v") {
        ctx.fillRect(ox + hz.x, oy + hz.y, hz.w, hz.h);
      } else if (hz.shape === "circle") {
        ctx.beginPath(); ctx.arc(ox + hz.x, oy + hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  ctx.textAlign = "left";
  ctx.restore();
}
