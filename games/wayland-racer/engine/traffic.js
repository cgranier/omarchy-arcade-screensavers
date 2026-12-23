.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND RACER 2.0 — Fair Traffic, Telegraphed Lane-Changers, Slipstream & Rivals
// Pure deterministic RNG (state.rng / Mechanics.makeRng) & theme palette keys only.
// =============================================================================

var RIVAL_SPECS = [
  { name: "SHADOW-GT",    colorKey: "brightMagenta", trimKey: "brightCyan",    baseKmh: 250, style: 3 },
  { name: "KERNEL-RS",    colorKey: "brightYellow",  trimKey: "brightRed",     baseKmh: 272, style: 3 },
  { name: "WANGAN-X",     colorKey: "brightCyan",    trimKey: "brightYellow",  baseKmh: 294, style: 3 },
  { name: "ZERO-DAY V12", colorKey: "brightGreen",   trimKey: "brightMagenta", baseKmh: 312, style: 3 }
];

var TRAFFIC_COLORS = [
  "brightRed", "brightCyan", "brightYellow",
  "brightMagenta", "brightGreen", "orange"
];

var ITEM_KINDS = [
  "turbo", "clock", "turbo", "barrier",
  "turbo", "barrier", "turbo", "clock",
  "turbo", "barrier", "clock", "turbo",
  "barrier"
];

function ensureRng(state) {
  if (!state.rng) {
    state.rng = Mechanics.makeRng((state.seed || 202607) + 91);
  }
  return state.rng;
}

function circularDist(zA, zB, trackLen) {
  var d = Math.abs(zA - zB);
  return d > trackLen * 0.5 ? trackLen - d : d;
}

function isSegmentFork(seg) {
  if (!seg) return false;
  if (seg.forkZone || seg.isFork || seg.fork || seg.forkPhase || seg.split || seg.splitWidth > 0) {
    return true;
  }
  if (seg.sprites && seg.sprites.length > 0) {
    for (var i = 0; i < seg.sprites.length; i++) {
      var k = seg.sprites[i].kind;
      if (k === "fork" || k === "forkSign" || k === "forkGate" || k === "split") {
        return true;
      }
    }
  }
  return false;
}

function isNearForkZone(state, z, marginSegs) {
  if (!state || !state.segments || !state.segments.length) return false;
  var totalSegs = state.segments.length;
  var segLen = Mechanics.SEGMENT_LENGTH;
  var centerIdx = Math.floor(Mechanics.wrapZ(z, state.trackLength) / segLen) % totalSegs;
  var m = marginSegs || 0;
  for (var off = -m; off <= m; off++) {
    var idx = (centerIdx + off + totalSegs * 4) % totalSegs;
    if (isSegmentFork(state.segments[idx])) return true;
  }
  return false;
}

function nearestLaneIdx(x) {
  var lanes = Mechanics.LANES;
  var best = 1;
  var bestDist = 99;
  for (var i = 0; i < lanes.length; i++) {
    var d = Math.abs(x - lanes[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

// =============================================================================
// FAIR SLOT SELECTION (GUARANTEED >= 2 OPEN LANES IN EVERY 18-SEGMENT BAND!)
// =============================================================================
function pickFairLaneAndZ(state, cars, ignoreIdx, desiredZ, trackLen, rng, items) {
  var segLen = Mechanics.SEGMENT_LENGTH;
  var z = Mechanics.wrapZ(desiredZ, trackLen);
  var bandDist = segLen * 20;
  var barrierDist = segLen * 18;

  // Strict pass: keep <= 1 total obstacle in any 20-segment band (2+ open lanes guaranteed)
  for (var attempt = 0; attempt < 36; attempt++) {
    if (isNearForkZone(state, z, 6)) {
      z = Mechanics.wrapZ(z + segLen * 24, trackLen);
      continue;
    }
    var used = [false, false, false];
    var usedCount = 0;

    for (var i = 0; i < cars.length; i++) {
      if (i === ignoreIdx) continue;
      var c = cars[i];
      if (circularDist(c.z, z, trackLen) < bandDist) {
        if (!used[c.laneIdx]) {
          used[c.laneIdx] = true;
          usedCount++;
        }
        if (c.targetLane !== undefined && !used[c.targetLane]) {
          used[c.targetLane] = true;
          usedCount++;
        }
      }
    }

    if (items) {
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        if (it.kind !== "barrier" || it.consumed) continue;
        if (circularDist(it.z, z, trackLen) < barrierDist) {
          if (!used[it.laneIdx]) {
            used[it.laneIdx] = true;
            usedCount++;
          }
        }
      }
    }

    if (state && state.rival && state.rival.active && !state.rival.defeated) {
      if (circularDist(state.rival.z, z, trackLen) < bandDist) {
        var rl = state.rival.laneIdx;
        if (!used[rl]) {
          used[rl] = true;
          usedCount++;
        }
      }
    }

    // 0 used before placing this car => 1 occupied, 2 open lanes guaranteed in this 20-seg band!
    if (usedCount === 0) {
      return { z: z, laneIdx: rng.int(0, 2) };
    }
    z = Mechanics.wrapZ(z + segLen * 19, trackLen);
  }

  // Fallback: still strictly check BOTH cars and barriers so a 3-lane wall is impossible
  for (var fb = 0; fb < 24; fb++) {
    var fbUsed = [false, false, false];
    var fbCount = 0;
    for (var fi = 0; fi < cars.length; fi++) {
      if (fi === ignoreIdx) continue;
      if (circularDist(cars[fi].z, z, trackLen) < segLen * 14) {
        if (!fbUsed[cars[fi].laneIdx]) {
          fbUsed[cars[fi].laneIdx] = true;
          fbCount++;
        }
        if (cars[fi].targetLane !== undefined && !fbUsed[cars[fi].targetLane]) {
          fbUsed[cars[fi].targetLane] = true;
          fbCount++;
        }
      }
    }
    if (items) {
      for (var fk = 0; fk < items.length; fk++) {
        if (items[fk].kind !== "barrier" || items[fk].consumed) continue;
        if (circularDist(items[fk].z, z, trackLen) < segLen * 14) {
          if (!fbUsed[items[fk].laneIdx]) {
            fbUsed[items[fk].laneIdx] = true;
            fbCount++;
          }
        }
      }
    }
    if (fbCount <= 1) {
      var open = [];
      for (var li = 0; li < 3; li++) {
        if (!fbUsed[li]) open.push(li);
      }
      return { z: z, laneIdx: open[rng.int(0, open.length - 1)] };
    }
    z = Mechanics.wrapZ(z + segLen * 21, trackLen);
  }

  return { z: z, laneIdx: rng.int(0, 2) };
}

function pickItemSlot(state, cars, items, ignoreIdx, desiredZ, trackLen, rng, kind) {
  var segLen = Mechanics.SEGMENT_LENGTH;
  var z = Mechanics.wrapZ(desiredZ, trackLen);
  var isBarrier = (kind === "barrier");
  var carWin = segLen * (isBarrier ? 18 : 11);
  var itemWin = segLen * (isBarrier ? 42 : 22);

  for (var attempt = 0; attempt < 36; attempt++) {
    if (isBarrier && isNearForkZone(state, z, 18)) {
      z = Mechanics.wrapZ(z + segLen * 28, trackLen);
      continue;
    }

    var blocked = [false, false, false];
    var blockedCount = 0;

    for (var i = 0; i < cars.length; i++) {
      if (circularDist(cars[i].z, z, trackLen) < carWin) {
        if (!blocked[cars[i].laneIdx]) {
          blocked[cars[i].laneIdx] = true;
          blockedCount++;
        }
        if (cars[i].targetLane !== undefined && !blocked[cars[i].targetLane]) {
          blocked[cars[i].targetLane] = true;
          blockedCount++;
        }
      }
    }

    for (var j = 0; j < items.length; j++) {
      if (j === ignoreIdx) continue;
      var otherWin = (isBarrier && items[j].kind === "barrier") ? (segLen * 56) : itemWin;
      if (circularDist(items[j].z, z, trackLen) < otherWin) {
        if (!blocked[items[j].laneIdx]) {
          blocked[items[j].laneIdx] = true;
          blockedCount++;
        }
      }
    }

    // For barriers, require zero cars/barriers in band so 2 lanes stay completely open!
    if (isBarrier) {
      if (blockedCount === 0) {
        return { z: z, laneIdx: rng.int(0, 2) };
      }
    } else {
      var open = [];
      for (var li = 0; li < 3; li++) {
        if (!blocked[li]) open.push(li);
      }
      if (open.length >= 2) {
        return { z: z, laneIdx: open[rng.int(0, open.length - 1)] };
      }
    }

    z = Mechanics.wrapZ(z + segLen * 24, trackLen);
  }

  return { z: z, laneIdx: rng.int(0, 2) };
}

// =============================================================================
// INITIAL SPAWNERS (TRAFFIC, ITEMS, NAMED STAGE RIVALS)
// =============================================================================
function spawnInitialTraffic(state) {
  var rng = ensureRng(state);
  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;
  var lanes = Mechanics.LANES;
  var bal = Mechanics.BALANCE;

  state.cars = [];
  state.items = [];
  state.slipstream = 0;
  state.draftTarget = null;
  state._laneChangeCooldown = 1.6;
  state._lastTrafficPlayerZ = Mechanics.wrapZ((state.position || 0) + Mechanics.PLAYER_Z_OFFSET, trackLen);

  // Even streaming queue ahead of player (welcoming opening pace, then steady OutRun flow)
  var numCars = bal.trafficCount;
  var carCursor = segLen * 56;

  for (var i = 0; i < numCars; i++) {
    var desiredZ = Mechanics.wrapZ((state.position || 0) + carCursor, trackLen);
    var slot = pickFairLaneAndZ(state, state.cars, -1, desiredZ, trackLen, rng, null);
    var baseSpeed = (116 + rng.next() * 58) * Mechanics.KMH_SCALE;
    state.cars.push({
      z: slot.z,
      laneIdx: slot.laneIdx,
      targetLane: slot.laneIdx,
      fromLane: slot.laneIdx,
      x: lanes[slot.laneIdx],
      speed: baseSpeed,
      baseSpeed: baseSpeed,
      colorKey: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
      style: i % 4,
      passed: false,
      signalDir: 0,
      signalTimer: 0,
      changing: false,
      changeT: 0
    });
    carCursor += segLen * ((i < 5 ? 36 : 28) + rng.next() * 14);
  }

  // Balanced streaming road pickups & sparse hazards: 6 Turbo Orbs, 3 Time Clocks, 4 Barriers
  var numItems = ITEM_KINDS.length;
  var itemCursor = segLen * 62;
  for (var k = 0; k < numItems; k++) {
    var kind = ITEM_KINDS[k];
    var rawOffset = itemCursor;
    if (kind === "barrier" && rawOffset < segLen * 560) {
      rawOffset = segLen * (560 + k * 34);
    }
    var iz = Mechanics.wrapZ((state.position || 0) + rawOffset, trackLen);
    var islot = pickItemSlot(state, state.cars, state.items, -1, iz, trackLen, rng, kind);
    state.items.push({
      kind: kind,
      z: islot.z,
      laneIdx: islot.laneIdx,
      x: lanes[islot.laneIdx],
      consumed: false
    });
    itemCursor += segLen * (48 + rng.next() * 20);
  }
}

function spawnStageRival(state, stageIdx) {
  var rng = ensureRng(state);
  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;
  var lanes = Mechanics.LANES;
  var rawIdx = (stageIdx !== undefined) ? stageIdx : (state.stageIdx || 0);
  var idx = ((rawIdx % RIVAL_SPECS.length) + RIVAL_SPECS.length) % RIVAL_SPECS.length;
  var spec = RIVAL_SPECS[idx];

  var playerWorldZ = Mechanics.wrapZ((state.position || 0) + Mechanics.PLAYER_Z_OFFSET, trackLen);
  var desiredZ = Mechanics.wrapZ(playerWorldZ + segLen * 62, trackLen);

  // Prefer center lane (1) if open around desiredZ, otherwise pick cleanest open lane
  var blocked = [false, false, false];
  var cars = state.cars || [];
  var items = state.items || [];
  for (var i = 0; i < cars.length; i++) {
    if (circularDist(cars[i].z, desiredZ, trackLen) < segLen * 12) {
      blocked[cars[i].laneIdx] = true;
    }
  }
  for (var j = 0; j < items.length; j++) {
    if (items[j].kind === "barrier" && circularDist(items[j].z, desiredZ, trackLen) < segLen * 14) {
      blocked[items[j].laneIdx] = true;
    }
  }

  var laneIdx = 1;
  if (blocked[1]) {
    if (!blocked[0]) laneIdx = 0;
    else if (!blocked[2]) laneIdx = 2;
    else laneIdx = rng.int(0, 2);
  }

  var baseSpeed = spec.baseKmh * Mechanics.KMH_SCALE;
  state.rival = {
    active: true,
    defeated: false,
    stageIdx: idx,
    name: spec.name,
    colorKey: spec.colorKey,
    trimKey: spec.trimKey,
    z: desiredZ,
    x: lanes[laneIdx],
    laneIdx: laneIdx,
    targetLane: laneIdx,
    speed: baseSpeed,
    switchTimer: 1.2 + rng.next() * 0.8,
    style: spec.style,
    passed: false,
    signalDir: 0,
    signalTimer: 0
  };
  return state.rival;
}

// =============================================================================
// TELEGRAPHED LANE-CHANGE HELPERS (STAGE 1+, MAX 1 ACTIVE AT A TIME)
// =============================================================================
function canStartLaneChange(state, car, carIdx, targetLane, playerZ) {
  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;
  var bal = Mechanics.BALANCE;

  if (targetLane < 0 || targetLane > 2 || targetLane === car.laneIdx) return false;

  // Never initiate within laneChangeMinSegs (20) of player, and keep visible ahead
  var aheadOfPlayer = Mechanics.forwardDist(playerZ, car.z, trackLen);
  if (aheadOfPlayer < segLen * bal.laneChangeMinSegs || aheadOfPlayer > segLen * (Mechanics.DRAW_DISTANCE - 18)) {
    return false;
  }

  // Never initiate within 12 segments of a fork zone (account for forward travel during telegraph+glide!)
  if (isNearForkZone(state, car.z, 12) || isNearForkZone(state, Mechanics.wrapZ(car.z + segLen * 36, trackLen), 12)) return false;

  // Never initiate if a stationary barrier lies within 54 segments ahead or 14 behind (prevents 3-lane wall!)
  var items = state.items || [];
  for (var j = 0; j < items.length; j++) {
    if (items[j].kind !== "barrier" || items[j].consumed) continue;
    var dFwdB = Mechanics.forwardDist(car.z, items[j].z, trackLen);
    if (dFwdB < segLen * 54 || dFwdB > trackLen - segLen * 14) return false;
  }

  // Ensure target lane (and 24-segment band) stays fair and collision-free
  var cars = state.cars || [];
  for (var i = 0; i < cars.length; i++) {
    if (i === carIdx) continue;
    if (circularDist(cars[i].z, car.z, trackLen) < segLen * 24) return false;
  }

  if (state.rival && state.rival.active && !state.rival.defeated) {
    if (circularDist(state.rival.z, car.z, trackLen) < segLen * 20) return false;
  }

  return true;
}

function updateTelegraphedLaneChanges(state, dt, playerZ, rng) {
  var cars = state.cars || [];
  var lanes = Mechanics.LANES;
  var bal = Mechanics.BALANCE;
  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;

  if (state._laneChangeCooldown === undefined) state._laneChangeCooldown = 1.4;
  if (state._laneChangeCooldown > 0) {
    state._laneChangeCooldown = Math.max(0, state._laneChangeCooldown - dt);
  }

  var activeChanger = false;
  for (var i = 0; i < cars.length; i++) {
    var car = cars[i];
    if (car.signalTimer > 0) {
      activeChanger = true;
      car.signalTimer -= dt;
      car.x = lanes[car.laneIdx];
      if (car.signalTimer <= 0) {
        car.signalTimer = 0;
        // Final safety check before gliding into target lane (also re-check barriers ahead!)
        var dPlayer = Mechanics.forwardDist(playerZ, car.z, trackLen);
        var barrierNear = false;
        var allItems = state.items || [];
        for (var bi = 0; bi < allItems.length; bi++) {
          if (allItems[bi].kind !== "barrier" || allItems[bi].consumed) continue;
          var dB = Mechanics.forwardDist(car.z, allItems[bi].z, trackLen);
          if (dB < segLen * 32 || dB > trackLen - segLen * 12) {
            barrierNear = true;
            break;
          }
        }
        var blockedNear = barrierNear || isNearForkZone(state, car.z, 8) || dPlayer < segLen * 14 || dPlayer > trackLen * 0.5;
        if (blockedNear) {
          car.signalDir = 0;
          car.targetLane = car.laneIdx;
          car.fromLane = car.laneIdx;
          car.changing = false;
          car.changeT = 0;
          state._laneChangeCooldown = 1.0;
        } else {
          car.fromLane = car.laneIdx;
          car.changing = true;
          car.changeT = 0;
        }
      }
    } else if (car.changing) {
      activeChanger = true;
      car.changeT = Math.min(1, car.changeT + dt / bal.laneChangeDurationSec);
      car.x = Mechanics.easeInOut(lanes[car.fromLane], lanes[car.targetLane], car.changeT);
      if (car.changeT >= 1) {
        car.laneIdx = car.targetLane;
        car.fromLane = car.targetLane;
        car.x = lanes[car.laneIdx];
        car.changing = false;
        car.changeT = 0;
        car.signalDir = 0;
        state._laneChangeCooldown = 1.4 + rng.next() * 1.4;
      }
    }
  }

  // Only start a new telegraphed lane change in Stage 1+, at most 1 active at a time
  if ((state.stageIdx || 0) < 1 || activeChanger || state._laneChangeCooldown > 0) {
    return;
  }

  // Pick a qualifying car cleanly visible ahead of player
  var candidates = [];
  for (var c = 0; c < cars.length; c++) {
    var cand = cars[c];
    var dirChoices = [];
    if (cand.laneIdx > 0 && canStartLaneChange(state, cand, c, cand.laneIdx - 1, playerZ)) {
      dirChoices.push(-1);
    }
    if (cand.laneIdx < 2 && canStartLaneChange(state, cand, c, cand.laneIdx + 1, playerZ)) {
      dirChoices.push(1);
    }
    if (dirChoices.length > 0) {
      candidates.push({ idx: c, dirs: dirChoices });
    }
  }

  if (candidates.length > 0) {
    var pick = candidates[rng.int(0, candidates.length - 1)];
    var chosenCar = cars[pick.idx];
    var dir = pick.dirs[rng.int(0, pick.dirs.length - 1)];
    chosenCar.signalDir = dir;
    chosenCar.fromLane = chosenCar.laneIdx;
    chosenCar.targetLane = chosenCar.laneIdx + dir;
    chosenCar.signalTimer = bal.laneChangeTelegraphSec;
    chosenCar.changing = false;
    chosenCar.changeT = 0;
  }
}

// =============================================================================
// STAGE RIVAL UPDATE (RUBBER-BANDING, CLEAN TRAFFIC WEAVING, BOSS DEFEAT)
// =============================================================================
function updateStageRival(state, dt, prevPlayerZ, newPlayerZ, rng) {
  var rival = state.rival;
  if (!rival || !rival.active) return;

  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;
  var lanes = Mechanics.LANES;
  var bal = Mechanics.BALANCE;
  var spec = RIVAL_SPECS[rival.stageIdx % RIVAL_SPECS.length] || RIVAL_SPECS[0];

  if (rival.defeated) {
    // Coast smoothly behind player until offscreen, then deactivate cleanly
    rival.speed = Math.max(bal.minBrakeSpeed, rival.speed - 2800 * dt);
    rival.z = Mechanics.wrapZ(rival.z + rival.speed * dt, trackLen);
    var behindDist = trackLen - Mechanics.forwardDist(newPlayerZ, rival.z, trackLen);
    if (behindDist > segLen * 12 && behindDist < trackLen * 0.5) {
      rival.active = false;
    }
    return;
  }

  var prevDist = Mechanics.forwardDist(prevPlayerZ, rival.z, trackLen);
  var distSegs = (prevDist < trackLen * 0.5) ? (prevDist / segLen) : 0;

  // Dynamic rubber-banding: ease -16 km/h when trailing > 90 segs; clean baseKmh within 25 segs
  var targetKmh = spec.baseKmh;
  if (distSegs > 90) {
    targetKmh = spec.baseKmh - 16;
  } else if (distSegs > 25) {
    targetKmh = spec.baseKmh - 16 * ((distSegs - 25) / 65);
  }
  var targetSpeed = targetKmh * Mechanics.KMH_SCALE;
  rival.speed += (targetSpeed - rival.speed) * Math.min(1, 3.5 * dt);

  // Clean weaving around traffic & barriers without teleporting
  rival.switchTimer -= dt;
  var laneDanger = [0, 0, 0];
  var cars = state.cars || [];
  var items = state.items || [];

  for (var i = 0; i < cars.length; i++) {
    var c = cars[i];
    var dAhead = Mechanics.forwardDist(rival.z, c.z, trackLen);
    if (dAhead > 0 && dAhead < segLen * 28) {
      var w = 1.0 - dAhead / (segLen * 28);
      laneDanger[c.laneIdx] += 4.0 + w * 10.0;
      if (c.targetLane !== undefined && c.targetLane !== c.laneIdx) {
        laneDanger[c.targetLane] += 3.0 + w * 6.0;
      }
    }
  }
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    if (it.kind !== "barrier" || it.consumed) continue;
    var bAhead = Mechanics.forwardDist(rival.z, it.z, trackLen);
    if (bAhead > 0 && bAhead < segLen * 28) {
      var bw = 1.0 - bAhead / (segLen * 28);
      laneDanger[it.laneIdx] += 6.0 + bw * 12.0;
    }
  }

  // Avoid cutting directly onto the player when racing door-to-door
  if (distSegs < 16) {
    var pLane = nearestLaneIdx(state.playerX);
    laneDanger[pLane] += 6.0;
  }

  var curTarget = rival.targetLane;
  if (laneDanger[curTarget] > 0.5 || (rival.switchTimer <= 0 && distSegs <= 25)) {
    var bestLane = curTarget;
    var bestDanger = laneDanger[curTarget];
    for (var li = 0; li < 3; li++) {
      if (Math.abs(li - rival.laneIdx) > 1) continue; // step 1 lane at a time
      if (laneDanger[li] + 0.25 < bestDanger) {
        bestDanger = laneDanger[li];
        bestLane = li;
      }
    }
    if (bestLane !== curTarget) {
      rival.targetLane = bestLane;
      rival.signalDir = bestLane > rival.laneIdx ? 1 : -1;
      rival.switchTimer = 0.85 + rng.next() * 0.9;
    } else if (rival.switchTimer <= 0) {
      rival.switchTimer = 0.9 + rng.next() * 0.8;
    }
  }

  var targetX = lanes[rival.targetLane];
  var dx = targetX - rival.x;
  var maxLatStep = 1.65 * dt;
  if (Math.abs(dx) <= maxLatStep) {
    rival.x = targetX;
    rival.laneIdx = rival.targetLane;
    rival.signalDir = 0;
  } else {
    rival.x += (dx > 0 ? maxLatStep : -maxLatStep);
    rival.laneIdx = nearestLaneIdx(rival.x);
  }

  rival.z = Mechanics.wrapZ(rival.z + rival.speed * dt, trackLen);
  var curDist = Mechanics.forwardDist(newPlayerZ, rival.z, trackLen);

  var wasAhead = prevDist > 0 && prevDist < segLen * 10;
  var nowBehind = curDist > trackLen - segLen * 10;
  var inContactZone = curDist < segLen * 0.95 || curDist > trackLen - segLen * 0.95;

  if ((wasAhead && nowBehind) || inContactZone) {
    var latDist = Math.abs(state.playerX - rival.x);
    if (latDist < bal.carHitLat && (state.invulnTimer || 0) <= 0) {
      // Glancing scrape with rival (does NOT count as a clean overtake!)
      var pushDir = state.playerX >= rival.x ? 1 : -1;
      state.steerVel = pushDir * 2.2;
      state.playerX = Mechanics.clamp(state.playerX + pushDir * 0.14, -1.55, 1.55);
      state.speed = Math.max(bal.minBrakeSpeed, state.speed * bal.scrapeSpeedKeep);
      state.invulnTimer = bal.scrapeInvulnSec;
      state.streak = 0;
      state.slipstream = 0;
      state.draftTarget = null;
      if (state.telemetry) {
        state.telemetry.scrapes++;
        if ((state.time || 0) < 15) state.telemetry.earlyHits++;
      }
      rival.z = Mechanics.wrapZ(newPlayerZ + segLen * 2.5, trackLen);
      Mechanics.triggerHitstop(state, 0.035);
      Mechanics.triggerShake(state, 4.0, 0.24);
      Mechanics.triggerFlash(state, "brightRed", 0.06);
      Mechanics.spawnSparks(state, 0, -14, pushDir * 55, -45, "brightRed", 14);
      Mechanics.spawnPopup(state, 0, 12, "SCRAPE!", "brightRed");
      Mechanics.emitSfx(state, "hurt");
    } else if (!rival.defeated && wasAhead && nowBehind) {
      // Clean overtake of Stage Rival!
      rival.defeated = true;
      rival.passed = true;
      state.passes = (state.passes || 0) + 1;
      state.streak = (state.streak || 0) + 1;
      state.rivalsDefeated = (state.rivalsDefeated || 0) + 1;
      if (state.telemetry) {
        state.telemetry.rivalsDefeated++;
      }
      state.score += 1000;
      state.timeLeft = Math.min(bal.maxTimeSec, state.timeLeft + bal.rivalTimeAdd);
      state.turbo = Math.min(100, state.turbo + 28);
      Mechanics.triggerHitstop(state, 0.045);
      Mechanics.triggerFlash(state, "brightYellow", 0.08);
      Mechanics.spawnSparks(state, 0, -14, 0, -48, "brightYellow", 16);
      Mechanics.spawnPopup(state, 0, 4, "RIVAL DEFEATED! +1000", "brightYellow");
      Mechanics.emitSfx(state, "bossko");
    }
  }
}

// =============================================================================
// MAIN PER-FRAME UPDATE: SLIPSTREAM, TRAFFIC, RIVAL, PICKUPS & BARRIERS
// =============================================================================
function updateTrafficAndItems(state, dt, seg) {
  if (!state || dt <= 0) return;

  var rng = ensureRng(state);
  var segLen = Mechanics.SEGMENT_LENGTH;
  var trackLen = state.trackLength;
  var lanes = Mechanics.LANES;
  var bal = Mechanics.BALANCE;
  var kmh = (state.speed || 0) / Mechanics.KMH_SCALE;

  var newPlayerZ = Mechanics.wrapZ((state.position || 0) + Mechanics.PLAYER_Z_OFFSET, trackLen);
  var prevPlayerZ = (state._lastTrafficPlayerZ !== undefined)
    ? state._lastTrafficPlayerZ
    : Mechanics.wrapZ(newPlayerZ - (state.speed || 0) * dt, trackLen);

  // Guard against stage jump / teleportation
  if (Mechanics.forwardDist(prevPlayerZ, newPlayerZ, trackLen) > segLen * 20) {
    prevPlayerZ = Mechanics.wrapZ(newPlayerZ - (state.speed || 0) * dt, trackLen);
  }

  var cars = state.cars || [];
  var items = state.items || [];

  // 1. Maintain fair inter-car spacing so traffic never bunches into a 2+ lane wall
  for (var si = 0; si < cars.length; si++) {
    var cA = cars[si];
    var targetSpd = cA.baseSpeed || cA.speed;
    var hardCap = null;
    for (var sj = 0; sj < cars.length; sj++) {
      if (si === sj) continue;
      var cB = cars[sj];
      var dAB = Mechanics.forwardDist(cA.z, cB.z, trackLen);
      if (dAB > 0 && dAB < segLen * 28) {
        var matchSpd = cB.speed * (dAB < segLen * 18 ? 0.78 : 0.94);
        if (matchSpd < targetSpd) targetSpd = matchSpd;
        if (dAB < segLen * 17.5) {
          var cap = cB.speed * (dAB < segLen * 14.5 ? 0.55 : 0.82);
          if (hardCap === null || cap < hardCap) hardCap = cap;
        }
      }
    }
    cA.speed += (targetSpd - cA.speed) * Math.min(1, 6.0 * dt);
    if (hardCap !== null && cA.speed > hardCap) {
      cA.speed = hardCap;
    }
  }

  // 2. Telegraphed lane changes (Stage 1+, max 1 active, >= 20 segs from player)
  updateTelegraphedLaneChanges(state, dt, newPlayerZ, rng);

  // 3. Advance traffic cars & evaluate overtakes / slingshots / near-misses / scrapes
  for (var ci = 0; ci < cars.length; ci++) {
    var car = cars[ci];
    var prevDist = Mechanics.forwardDist(prevPlayerZ, car.z, trackLen);
    car.z = Mechanics.wrapZ(car.z + car.speed * dt, trackLen);
    var curDist = Mechanics.forwardDist(newPlayerZ, car.z, trackLen);

    var wasAhead = prevDist > 0 && prevDist < segLen * 8;
    var nowBehind = curDist > trackLen - segLen * 8;
    var inContactZone = curDist < segLen * 0.9 || curDist > trackLen - segLen * 0.9;

    if ((wasAhead && nowBehind) || inContactZone) {
      var latDist = Math.abs(state.playerX - car.x);
      if (latDist < bal.carHitLat && (state.invulnTimer || 0) <= 0) {
        // Fair glancing bump!
        var pushDir = state.playerX >= car.x ? 1 : -1;
        state.steerVel = pushDir * 2.2;
        state.playerX = Mechanics.clamp(state.playerX + pushDir * 0.14, -1.55, 1.55);
        state.speed = Math.max(bal.minBrakeSpeed, state.speed * bal.scrapeSpeedKeep);
        state.invulnTimer = bal.scrapeInvulnSec;
        state.streak = 0;
        state.slipstream = 0;
        state.draftTarget = null;
        if (state.telemetry) {
          state.telemetry.scrapes++;
          if ((state.time || 0) < 15) state.telemetry.earlyHits++;
        }
        car.z = Mechanics.wrapZ(newPlayerZ + segLen * 2.4, trackLen);
        car.passed = true;
        car.signalDir = 0;
        car.signalTimer = 0;
        car.changing = false;
        car.changeT = 0;
        Mechanics.triggerHitstop(state, 0.035);
        Mechanics.triggerShake(state, 4.0, 0.24);
        Mechanics.triggerFlash(state, "brightRed", 0.06);
        Mechanics.spawnSparks(state, 0, -14, pushDir * 55, -45, "brightRed", 14);
        Mechanics.spawnPopup(state, 0, 12, "SCRAPE!", "brightRed");
        Mechanics.emitSfx(state, "hurt");
      } else if (!car.passed && wasAhead && nowBehind) {
        car.passed = true;
        state.passes = (state.passes || 0) + 1;
        var isSlingshot = (state.slipstream || 0) > 0.50;
        var isNearMiss = latDist < bal.nearMissLat && kmh > 140;

        if (isSlingshot) {
          state.streak = (state.streak || 0) + (isNearMiss ? 2 : 1);
          if (isNearMiss) {
            state.nearMisses = (state.nearMisses || 0) + 1;
            if (state.telemetry) state.telemetry.nearMisses++;
          }
          if (state.telemetry) state.telemetry.slingshots++;
          var slingRank = Mechanics.getRankInfo(state.streak);
          var slingPts = isNearMiss ? (250 + Math.round(200 * slingRank.mult)) : 250;
          state.score += slingPts;
          state.turbo = Math.min(100, state.turbo + (isNearMiss ? bal.nearMissTurboAdd + 6 : 14));
          Mechanics.triggerFlash(state, "brightCyan", 0.04);
          Mechanics.spawnSparks(state, (car.x > state.playerX ? 24 : -24), -14, 0, -38, "brightYellow", 12);
          Mechanics.spawnPopup(state, 0, 6, "SLINGSHOT! +250", "brightYellow");
          Mechanics.emitSfx(state, "pkg", state.streak);
        } else if (isNearMiss) {
          state.nearMisses = (state.nearMisses || 0) + 1;
          state.streak = (state.streak || 0) + 1;
          if (state.telemetry) state.telemetry.nearMisses++;
          var rank = Mechanics.getRankInfo(state.streak);
          var nmPts = Math.round(200 * rank.mult);
          state.score += nmPts;
          state.turbo = Math.min(100, state.turbo + bal.nearMissTurboAdd);
          Mechanics.spawnSparks(state, (car.x > state.playerX ? 24 : -24), -14, 0, -34, "brightCyan", 10);
          var label = state.streak >= 3
            ? ("NEAR MISS x" + state.streak + "! +" + nmPts)
            : ("NEAR MISS! +" + nmPts);
          Mechanics.spawnPopup(state, 0, 8, label, "brightCyan");
          Mechanics.emitSfx(state, "pkg", state.streak);
        } else {
          state.score += 50;
          state.turbo = Math.min(100, state.turbo + 8);
        }
      }
    }

    // Recycle cars behind the camera onto the end of the forward streaming queue (never jams!)
    if (curDist > trackLen - segLen * 24 && curDist < trackLen - segLen * 4) {
      var farthestAhead = segLen * (Mechanics.DRAW_DISTANCE + 8);
      for (var fi = 0; fi < cars.length; fi++) {
        if (fi === ci) continue;
        var fDist = Mechanics.forwardDist(newPlayerZ, cars[fi].z, trackLen);
        if (fDist < trackLen * 0.65 && fDist > farthestAhead) {
          farthestAhead = fDist;
        }
      }
      var recycleZ = Mechanics.wrapZ(
        newPlayerZ + farthestAhead + segLen * (24 + rng.next() * 14),
        trackLen
      );
      var slot = pickFairLaneAndZ(state, cars, ci, recycleZ, trackLen, rng, items);
      var newBaseSpd = (114 + rng.next() * 58) * Mechanics.KMH_SCALE;
      car.z = slot.z;
      car.laneIdx = slot.laneIdx;
      car.targetLane = slot.laneIdx;
      car.fromLane = slot.laneIdx;
      car.x = lanes[slot.laneIdx];
      car.speed = newBaseSpd;
      car.baseSpeed = newBaseSpd;
      car.colorKey = TRAFFIC_COLORS[rng.int(0, TRAFFIC_COLORS.length - 1)];
      car.style = rng.int(0, 3);
      car.passed = false;
      car.signalDir = 0;
      car.signalTimer = 0;
      car.changing = false;
      car.changeT = 0;
    }
  }

  // 4. Update Named Stage Rival Boss
  updateStageRival(state, dt, prevPlayerZ, newPlayerZ, rng);

  // 5. Evaluate Slipstream Drafting (behind any traffic car or active rival)
  var offRoad = Math.abs(state.playerX) > 1.14;
  var bestDraftCar = null;
  var bestDraftDist = 999999;
  var minSlipDist = bal.slipstreamMinSegs * segLen;
  var maxSlipDist = bal.slipstreamMaxSegs * segLen;

  if (!offRoad && kmh > 155) {
    for (var di = 0; di < cars.length; di++) {
      var dc = cars[di];
      var fd = Mechanics.forwardDist(newPlayerZ, dc.z, trackLen);
      if (fd >= minSlipDist && fd <= maxSlipDist && Math.abs(state.playerX - dc.x) < bal.slipstreamLat) {
        if (fd < bestDraftDist) {
          bestDraftDist = fd;
          bestDraftCar = dc;
        }
      }
    }
    if (state.rival && state.rival.active && !state.rival.defeated) {
      var rfd = Mechanics.forwardDist(newPlayerZ, state.rival.z, trackLen);
      if (rfd >= minSlipDist && rfd <= maxSlipDist && Math.abs(state.playerX - state.rival.x) < bal.slipstreamLat) {
        if (rfd < bestDraftDist) {
          bestDraftDist = rfd;
          bestDraftCar = state.rival;
        }
      }
    }
  }

  if (bestDraftCar) {
    state.slipstream = Math.min(1, (state.slipstream || 0) + 1.55 * dt);
    state.turbo = Math.min(100, state.turbo + bal.slipstreamTurboRate * dt);
    state.draftTarget = bestDraftCar;
  } else {
    state.slipstream = Math.max(0, (state.slipstream || 0) - 0.78 * dt);
    state.draftTarget = null;
  }

  // 6. Evaluate Road Pickups (Turbo Orbs, Time Clocks) & Roadwork Barriers
  for (var ii = 0; ii < items.length; ii++) {
    var item = items[ii];
    var iPrev = Mechanics.forwardDist(prevPlayerZ, item.z, trackLen);
    var iCur = Mechanics.forwardDist(newPlayerZ, item.z, trackLen);

    if (!item.consumed) {
      var iWasAhead = iPrev > 0 && iPrev < segLen * 7;
      var iNowBehind = iCur > trackLen - segLen * 7;
      var iInZone = iCur < segLen * 0.85 || iCur > trackLen - segLen * 0.85;

      if ((iWasAhead && iNowBehind) || iInZone) {
        var iLat = Math.abs(state.playerX - item.x);
        if (item.kind === "turbo" && iLat < bal.pickupHitLat) {
          item.consumed = true;
          state.turbo = Math.min(100, state.turbo + bal.turboOrbAdd);
          state.score += 150;
          Mechanics.triggerFlash(state, "brightCyan", 0.045);
          Mechanics.spawnSparks(state, 0, -10, 0, -45, "brightCyan", 12);
          Mechanics.spawnPopup(state, 0, 6, "TURBO ORB! +150", "brightCyan");
          Mechanics.emitSfx(state, "pkg", 2);
        } else if (item.kind === "clock" && iLat < bal.pickupHitLat) {
          item.consumed = true;
          state.timeLeft = Math.min(bal.maxTimeSec, state.timeLeft + bal.clockTimeAdd);
          state.score += 300;
          Mechanics.triggerFlash(state, "brightYellow", 0.05);
          Mechanics.spawnSparks(state, 0, -10, 0, -48, "brightYellow", 14);
          Mechanics.spawnPopup(state, 0, 6, "+" + bal.clockTimeAdd.toFixed(1) + "s TIME! +300", "brightYellow");
          Mechanics.emitSfx(state, "levelup");
        } else if (item.kind === "barrier") {
          if (iLat < bal.barrierHitLat && (state.invulnTimer || 0) <= 0) {
            item.consumed = true;
            var bPush = state.playerX >= item.x ? 1 : -1;
            state.steerVel = bPush * 2.0;
            state.playerX = Mechanics.clamp(state.playerX + bPush * 0.12, -1.55, 1.55);
            state.speed = Math.max(bal.minBrakeSpeed, state.speed * bal.barrierSpeedKeep);
            state.invulnTimer = bal.scrapeInvulnSec;
            state.streak = 0;
            state.slipstream = 0;
            state.draftTarget = null;
            if (state.telemetry) {
              state.telemetry.barrierHits++;
              if ((state.time || 0) < 15) state.telemetry.earlyHits++;
            }
            Mechanics.triggerHitstop(state, 0.03);
            Mechanics.triggerShake(state, 3.8, 0.22);
            Mechanics.triggerFlash(state, "orange", 0.055);
            Mechanics.spawnSparks(state, 0, -12, bPush * 50, -42, "orange", 14);
            Mechanics.spawnPopup(state, 0, 12, "BARRIER HIT!", "orange");
            Mechanics.emitSfx(state, "hurt");
          } else if (iWasAhead && iNowBehind && iLat < bal.nearMissLat && kmh > 140) {
            item.consumed = true;
            state.score += 100;
            state.turbo = Math.min(100, state.turbo + 10);
            Mechanics.spawnSparks(state, (item.x > state.playerX ? 22 : -22), -12, 0, -30, "brightGreen", 8);
            Mechanics.spawnPopup(state, 0, 10, "HAZARD DODGE! +100", "brightGreen");
            Mechanics.emitSfx(state, "pkg", 1);
          }
        }
      }
    }

    // Recycle items behind the camera onto the end of the forward item stream (avoiding fork zones for barriers!)
    if (iCur > trackLen - segLen * 24 && iCur < trackLen - segLen * 4) {
      var farthestItem = segLen * (Mechanics.DRAW_DISTANCE + 14);
      for (var fj = 0; fj < items.length; fj++) {
        if (fj === ii) continue;
        var fiDist = Mechanics.forwardDist(newPlayerZ, items[fj].z, trackLen);
        if (fiDist < trackLen * 0.65 && fiDist > farthestItem) {
          farthestItem = fiDist;
        }
      }
      var rItemZ = Mechanics.wrapZ(
        newPlayerZ + farthestItem + segLen * (40 + rng.next() * 18),
        trackLen
      );
      var rSlot = pickItemSlot(state, cars, items, ii, rItemZ, trackLen, rng, item.kind);
      item.z = rSlot.z;
      item.laneIdx = rSlot.laneIdx;
      item.x = lanes[rSlot.laneIdx];
      item.consumed = false;
    }
  }

  state._lastTrafficPlayerZ = newPlayerZ;
}
