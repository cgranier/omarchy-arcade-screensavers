.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND RACER 2.0 — Courses, Biomes, Tunnels & OutRun Branching Fork Zones
// Pure theme-adaptive palette keys only; deterministic via Mechanics.makeRng.
// =============================================================================

var STAGE_SEGMENTS = Mechanics.STAGE_SEGMENTS;
var FORK_START_LOCAL = STAGE_SEGMENTS - 74;
var FORK_END_LOCAL = STAGE_SEGMENTS - 10;
var FORK_SIGN_LOCAL = STAGE_SEGMENTS - 64;

var MILESTONES = ["OMARCHY", "HYPR", "60FPS", "WAYLAND"];

var STAGES = [
  {
    idx: 0,
    name: "NEON COAST",
    subtitle: "SUNSET PALM EXPRESSWAY",
    accentKey: "brightMagenta",
    sunKey: "brightYellow",
    curbKey: "brightRed",
    skyTintKey: "magenta",
    groundTintKey: "cyan",
    propStyle: "palm",
    skylineStyle: "coast",
    showStars: true,
    leftRouteLabel: "ALPINE PASS",
    rightRouteLabel: "EXPRESS PASS"
  },
  {
    idx: 1,
    name: "KERNEL PASS",
    subtitle: "ALPINE SWITCHBACKS",
    accentKey: "orange",
    sunKey: "brightRed",
    curbKey: "brightYellow",
    skyTintKey: "orange",
    groundTintKey: "yellow",
    propStyle: "pine",
    skylineStyle: "alpine",
    showStars: false,
    leftRouteLabel: "BAY HIGHWAY",
    rightRouteLabel: "EXPRESS BAY"
  },
  {
    idx: 2,
    name: "TOKYO BAY",
    subtitle: "MIDNIGHT SKYLINE TUNNELS",
    accentKey: "brightCyan",
    sunKey: "brightMagenta",
    curbKey: "brightCyan",
    skyTintKey: "blue",
    groundTintKey: "accent",
    propStyle: "lamp",
    skylineStyle: "city",
    showStars: true,
    leftRouteLabel: "CIRCUIT RUN",
    rightRouteLabel: "EXPRESS RUN"
  },
  {
    idx: 3,
    name: "OVERCLOCK RUN",
    subtitle: "HYPER-GRID CHICANES",
    accentKey: "brightGreen",
    sunKey: "brightCyan",
    curbKey: "brightGreen",
    skyTintKey: "green",
    groundTintKey: "green",
    propStyle: "pylon",
    skylineStyle: "grid",
    showStars: true,
    leftRouteLabel: "COAST LOOP",
    rightRouteLabel: "EXPRESS COAST"
  }
];

function getStage(idx) {
  var n = STAGES.length;
  var i = ((Math.floor(idx || 0) % n) + n) % n;
  return STAGES[i];
}

function isTunnelSegment(stageIdx, local) {
  if (stageIdx === 2) {
    return (local >= 190 && local <= 285) || (local >= 510 && local <= 615);
  }
  if (stageIdx === 3) {
    return local >= 320 && local <= 430;
  }
  return false;
}

function getForkInfo(segIdx) {
  var totalSegs = STAGE_SEGMENTS * STAGES.length;
  var wrapped = ((Math.floor(segIdx || 0) % totalSegs) + totalSegs) % totalSegs;
  var stageIdx = Math.floor(wrapped / STAGE_SEGMENTS);
  var local = wrapped % STAGE_SEGMENTS;

  if (local < FORK_START_LOCAL || local > FORK_END_LOCAL) {
    return { active: false, progress: 0, factor: 0, stageIdx: stageIdx };
  }

  var span = FORK_END_LOCAL - FORK_START_LOCAL;
  var progress = (local - FORK_START_LOCAL) / span;
  var factor;
  if (progress < 0.25) {
    factor = Mechanics.easeInOut(0, 1, progress / 0.25);
  } else if (progress <= 0.75) {
    factor = 1;
  } else {
    factor = Mechanics.easeInOut(1, 0, (progress - 0.75) / 0.25);
  }

  return {
    active: true,
    progress: progress,
    factor: Mechanics.clamp(factor, 0, 1),
    stageIdx: stageIdx
  };
}

function isForkZone(segIdx) {
  var totalSegs = STAGE_SEGMENTS * STAGES.length;
  var wrapped = ((Math.floor(segIdx || 0) % totalSegs) + totalSegs) % totalSegs;
  var local = wrapped % STAGE_SEGMENTS;
  return local >= FORK_START_LOCAL && local <= FORK_END_LOCAL;
}

function buildTrack(seed) {
  var rng = Mechanics.makeRng(seed || 202607);
  var totalSegs = STAGE_SEGMENTS * STAGES.length;
  var segments = [];

  for (var i = 0; i < totalSegs; i++) {
    var stIdx = Math.floor(i / STAGE_SEGMENTS);
    var localIdx = i % STAGE_SEGMENTS;
    var fork = getForkInfo(i);
    segments.push({
      index: i,
      localIndex: localIdx,
      stageIdx: stIdx,
      y1: 0,
      y2: 0,
      curve: 0,
      tunnel: isTunnelSegment(stIdx, localIdx),
      forkFactor: fork.factor,
      isFork: fork.active,
      sprites: []
    });
  }

  function applyRoadSection(startIdx, enter, hold, leave, curve, hillDelta) {
    var total = enter + hold + leave;
    if (total <= 0) return startIdx;
    var baseY = segments[startIdx % totalSegs].y1;
    var endY = baseY + hillDelta;
    for (var n = 0; n < total; n++) {
      var idx = (startIdx + n) % totalSegs;
      var seg = segments[idx];
      if (n < enter) {
        seg.curve = Mechanics.easeIn(0, curve, n / Math.max(1, enter));
      } else if (n < enter + hold) {
        seg.curve = curve;
      } else {
        seg.curve = Mechanics.easeOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      }
      var t0 = n / total;
      var t1 = (n + 1) / total;
      seg.y1 = Mechanics.easeInOut(baseY, endY, t0);
      seg.y2 = Mechanics.easeInOut(baseY, endY, t1);
    }
    var nextIdx = (startIdx + total) % totalSegs;
    segments[nextIdx].y1 = endY;
    return startIdx + total;
  }

  // Build smooth OutRun geometry per stage; every stage settles cleanly by FORK_START_LOCAL
  for (var st = 0; st < STAGES.length; st++) {
    var base = st * STAGE_SEGMENTS;
    var cur = base;
    var forkStartAbs = base + FORK_START_LOCAL;
    var stageEndAbs = (st + 1) * STAGE_SEGMENTS;
    var flip = (seed && rng.next() < 0.5) ? -1 : 1;

    if (st === 0) {
      // NEON COAST: sweeping fast coastal curves & rolling hills (friendly opener)
      cur = applyRoadSection(cur, 18, 42, 18, 0, 0);
      cur = applyRoadSection(cur, 20, 52, 20, 2.2 * flip, 950);
      cur = applyRoadSection(cur, 18, 44, 18, -2.0 * flip, -650);
      cur = applyRoadSection(cur, 22, 58, 22, 2.8 * flip, 1250);
      cur = applyRoadSection(cur, 20, 48, 20, -2.6 * flip, -1450);
      cur = applyRoadSection(cur, 20, 52, 20, 2.5 * flip, 1000);
      cur = applyRoadSection(cur, 18, 48, 18, -2.3 * flip, -750);
      cur = applyRoadSection(cur, 20, 52, 20, 2.6 * flip, 850);
      cur = applyRoadSection(cur, 18, 44, 18, -1.9 * flip, -500);
    } else if (st === 1) {
      // KERNEL PASS: alpine crests & flowing mountain S-bends
      cur = applyRoadSection(cur, 16, 38, 16, -2.5 * flip, 1400);
      cur = applyRoadSection(cur, 20, 54, 20, 3.3 * flip, -1100);
      cur = applyRoadSection(cur, 18, 48, 18, -3.2 * flip, 1700);
      cur = applyRoadSection(cur, 22, 52, 22, 2.9 * flip, -1850);
      cur = applyRoadSection(cur, 18, 44, 18, -2.8 * flip, 1200);
      cur = applyRoadSection(cur, 20, 52, 20, 3.1 * flip, -1300);
      cur = applyRoadSection(cur, 18, 48, 18, -2.9 * flip, 1150);
      cur = applyRoadSection(cur, 20, 52, 20, 3.0 * flip, -1050);
      cur = applyRoadSection(cur, 18, 42, 18, -2.4 * flip, 600);
    } else if (st === 2) {
      // TOKYO BAY: long elevated bay sweepers + 2 Neon Tunnel sections
      cur = applyRoadSection(cur, 18, 50, 18, 1.9 * flip, 850);
      cur = applyRoadSection(cur, 20, 58, 20, -3.0 * flip, -400);
      cur = applyRoadSection(cur, 18, 50, 18, 2.6 * flip, 750);
      cur = applyRoadSection(cur, 18, 46, 18, -2.8 * flip, -950);
      cur = applyRoadSection(cur, 20, 58, 20, 3.2 * flip, 700);
      cur = applyRoadSection(cur, 18, 48, 18, -2.7 * flip, -850);
      cur = applyRoadSection(cur, 18, 52, 18, 2.9 * flip, 750);
      cur = applyRoadSection(cur, 18, 48, 18, -2.6 * flip, -700);
      cur = applyRoadSection(cur, 16, 40, 16, 2.1 * flip, 450);
    } else {
      // OVERCLOCK RUN: roller-coaster crests, fast chicanes + 1 Hyper-Grid Tunnel
      cur = applyRoadSection(cur, 16, 42, 16, 2.7 * flip, 1350);
      cur = applyRoadSection(cur, 16, 42, 16, -3.4 * flip, -1550);
      cur = applyRoadSection(cur, 18, 48, 18, 3.6 * flip, 1650);
      cur = applyRoadSection(cur, 18, 48, 18, -3.1 * flip, -1450);
      cur = applyRoadSection(cur, 18, 50, 18, 2.9 * flip, 950);
      cur = applyRoadSection(cur, 16, 44, 16, -3.3 * flip, -1150);
      cur = applyRoadSection(cur, 18, 50, 18, 3.1 * flip, 950);
      cur = applyRoadSection(cur, 18, 46, 18, -3.0 * flip, -900);
      cur = applyRoadSection(cur, 16, 44, 16, 2.6 * flip, 450);
    }

    // Smoothly return any residual elevation to y = 0 before the Fork Zone begins
    if (cur < forkStartAbs) {
      var preY = segments[cur % totalSegs].y1;
      var preRem = forkStartAbs - cur;
      for (var p = 0; p < preRem; p++) {
        var ps = segments[(cur + p) % totalSegs];
        ps.curve = 0;
        ps.y1 = Mechanics.easeInOut(preY, 0, p / preRem);
        ps.y2 = Mechanics.easeInOut(preY, 0, (p + 1) / preRem);
      }
      cur = forkStartAbs;
    }

    // Straight, flat, high-visibility Fork Zone & checkpoint approach
    for (var f = cur; f < stageEndAbs; f++) {
      var fs = segments[f % totalSegs];
      fs.curve = 0;
      fs.y1 = 0;
      fs.y2 = 0;
    }
  }

  // Enforce exact elevation continuity across the full 2240-segment loop
  for (var k = 0; k < totalSegs; k++) {
    segments[k].y2 = segments[(k + 1) % totalSegs].y1;
  }

  // Populate roadside scenery sprites, gantries, checkpoints, fork signs, milestones & chevrons
  var signCounter = 0;
  for (var s = 0; s < totalSegs; s++) {
    var segObj = segments[s];
    var local = segObj.localIndex;
    var stage = STAGES[segObj.stageIdx];

    // Checkpoint Arch Gate at every stage start (local === 0)
    if (local === 0) {
      segObj.sprites.push({
        kind: "checkpoint",
        side: 0,
        label: stage.name,
        subtitle: stage.subtitle,
        stageIdx: segObj.stageIdx
      });
      continue;
    }

    // Overhead OutRun Fork Gantry near the start of each Fork Zone
    if (local === FORK_SIGN_LOCAL) {
      segObj.sprites.push({
        kind: "fork_sign",
        side: 0,
        stageIdx: segObj.stageIdx,
        leftLabel: "\u2190 SCENIC",
        rightLabel: "EXPRESS \u2192",
        leftRouteLabel: stage.leftRouteLabel,
        rightRouteLabel: stage.rightRouteLabel
      });
    }

    // Neon highway overhead arch gantry every 110 segments (outside tunnels & forks)
    if (!segObj.tunnel && !segObj.isFork && local % 110 === 55) {
      segObj.sprites.push({
        kind: "arch",
        side: 0,
        stageIdx: segObj.stageIdx
      });
    }

    // Milestone signs (OMARCHY, HYPR, 60FPS, WAYLAND) every 56 segments (outside tunnels & forks)
    if (!segObj.tunnel && !segObj.isFork && local > 10 && local < FORK_START_LOCAL && local % 56 === 24) {
      var signSide = (signCounter % 2 === 0) ? -1.42 : 1.42;
      segObj.sprites.push({
        kind: "sign",
        side: signSide,
        label: MILESTONES[signCounter % MILESTONES.length]
      });
      signCounter++;
    }

    // Biome props (palm, pine, lamp, pylon) every 7 segments (skipped inside tunnels)
    if (!segObj.tunnel && local % 7 === 0) {
      var propKind = stage.propStyle;
      var offset = 1.38 + (s % 3) * 0.16 + segObj.forkFactor * 0.42;
      segObj.sprites.push({ kind: propKind, side: -offset, tint: (s % 14 === 0) ? 0 : 1 });
      segObj.sprites.push({ kind: propKind, side: offset, tint: (s % 14 === 0) ? 1 : 0 });
    } else if (!segObj.tunnel && !segObj.isFork && local % 12 === 4 && Math.abs(segObj.curve) > 2.2) {
      // Chevron curve warning markers on outside of sharp turns
      var outSide = segObj.curve > 0 ? -1.26 : 1.26;
      segObj.sprites.push({ kind: "chevron", side: outSide, dir: segObj.curve > 0 ? 1 : -1 });
    }
  }

  return segments;
}
