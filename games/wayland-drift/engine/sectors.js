.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND DRIFT 2.0 — Deep-Space Vector Sectors, Hazards & Safe-Ring Visuals
// Pure theme-adaptive Canvas2D (no hardcoded color literals, no ellipse/roundRect,
// deterministic RNG only).
// =============================================================================

var SECTORS = [
  {
    id: 0,
    name: "LEGACY DEBRIS BELT",
    shortName: "S1 BELT",
    subtitle: "CLEAN VECTOR SPACE",
    accentKey: "brightCyan",
    secondaryKey: "accent",
    bossName: "X11 MONOLITH",
    hasIonArcs: false,
    hasGravityPulse: false
  },
  {
    id: 1,
    name: "ION STORM NEBULA",
    shortName: "S2 ION",
    subtitle: "TELEGRAPHED ION ARCS",
    accentKey: "brightMagenta",
    secondaryKey: "brightCyan",
    bossName: "CRON SINGULARITY",
    hasIonArcs: true,
    hasGravityPulse: false
  },
  {
    id: 2,
    name: "GRAVITY WELL RIFT",
    shortName: "S3 GRAVITY",
    subtitle: "PULSING O-MAZE SINGULARITY",
    accentKey: "brightYellow",
    secondaryKey: "orange",
    bossName: "SWARM CARRIER",
    hasIonArcs: false,
    hasGravityPulse: true
  },
  {
    id: 3,
    name: "RING-0 VOID CORE",
    shortName: "S4 RING-0",
    subtitle: "HIGH-VOLTAGE VECTOR CORE",
    accentKey: "brightGreen",
    secondaryKey: "brightCyan",
    bossName: "OMARCHY CORE NEXUS",
    hasIonArcs: true,
    hasGravityPulse: false
  }
];

var ION_HALF_W = 7;
var ION_WARN_SEC = 0.85;
var ION_FIRE_S1_SEC = 0.65;
var ION_FIRE_S3_SEC = 0.60;
var ION_MIN_SHIP_DIST_S1 = 38;
var ION_MIN_SHIP_DIST_S3 = 42;
var ION_INITIAL_DELAY = 3.6;

var GRAV_PERIOD_SEC = 7.5;
var GRAV_ACTIVE_SEC = 2.4;
var GRAV_IDLE_SEC = GRAV_PERIOD_SEC - GRAV_ACTIVE_SEC; // 5.1s idle + 2.4s active = 7.5s
var GRAV_CHARGE_SEC = 0.75;
var GRAV_INITIAL_DELAY = 4.2;
var SAFE_RING_MAX_SEC = 1.6;

function getSector(wave) {
  return SECTORS[Mechanics.getSectorIdx(wave)];
}

function createSectorState(seed) {
  var rng = (seed && typeof seed.next === "function")
    ? seed
    : Mechanics.makeRng((typeof seed === "number" && seed > 0) ? seed : 404917);

  var arW = Mechanics.ARENA_W;
  var arH = Mechanics.ARENA_H;

  // Deterministic multi-depth starfield
  var stars = [];
  for (var i = 0; i < 68; i++) {
    var layer = (i % 5 === 0) ? 2 : ((i % 2 === 0) ? 1 : 0);
    stars.push({
      x: rng.range(4, arW - 4),
      y: rng.range(4, arH - 4),
      size: (i % 9 === 0) ? 2 : 1,
      phase: rng.range(0, Math.PI * 2),
      twinkle: rng.range(1.6, 3.6),
      layer: layer,
      accent: (i % 6 === 0),
      cross: (i % 17 === 0)
    });
  }

  // Deterministic vector nebula contour clusters for Sector 1 (ION STORM NEBULA)
  var nebulaClusters = [
    { cx: arW * 0.22, cy: arH * 0.30, baseR: 34, sides: 8, rot: rng.range(0, 6.28), rotSpd: 0.055 },
    { cx: arW * 0.79, cy: arH * 0.68, baseR: 38, sides: 9, rot: rng.range(0, 6.28), rotSpd: -0.045 },
    { cx: arW * 0.68, cy: arH * 0.24, baseR: 26, sides: 7, rot: rng.range(0, 6.28), rotSpd: 0.065 }
  ];
  for (var nc = 0; nc < nebulaClusters.length; nc++) {
    var cl = nebulaClusters[nc];
    var verts = [];
    for (var v = 0; v < cl.sides; v++) {
      verts.push(0.80 + rng.next() * 0.36);
    }
    cl.radii = verts;
  }

  return {
    stars: stars,
    nebulaClusters: nebulaClusters,
    backdropTime: 0,
    coreAngle: 0,
    coreAngleAlt: 0,
    lastSectorIdx: -1,
    ionArcs: [],
    ionTimer: ION_INITIAL_DELAY,
    ionAltIndex: 0,
    gravity: {
      phase: "idle", // "idle" | "active"
      timer: GRAV_INITIAL_DELAY,
      elapsed: 0,
      duration: GRAV_ACTIVE_SEC,
      chargeDuration: GRAV_CHARGE_SEC,
      direction: 1, // +1 = inward pull, -1 = outward drift
      strength: 0,
      chargeFrac: 0
    }
  };
}

function _ensureSectorState(state) {
  if (!state) return createSectorState(404917);
  if (state.sector && state.sector.stars) return state.sector;
  if (state.sectorState && state.sectorState.stars) return state.sectorState;
  state.sector = createSectorState(state.rng || 404917);
  return state.sector;
}

function resetSectorHazards(state) {
  if (!state) return;
  var sec = _ensureSectorState(state);
  sec.ionArcs = [];
  sec.ionTimer = ION_INITIAL_DELAY;
  sec.ionAltIndex = 0;
  sec.lastSectorIdx = Mechanics.getSectorIdx(state.wave);
  sec.gravity.phase = "idle";
  sec.gravity.timer = GRAV_INITIAL_DELAY;
  sec.gravity.elapsed = 0;
  sec.gravity.direction = 1;
  sec.gravity.strength = 0;
  sec.gravity.chargeFrac = 0;
}

function _pointToSegmentInfo(px, py, x1, y1, x2, y2) {
  var vx = x2 - x1;
  var vy = y2 - y1;
  var lenSq = vx * vx + vy * vy;
  var t = 0;
  if (lenSq > 0.0001) {
    t = Mechanics.clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  }
  var cx = x1 + t * vx;
  var cy = y1 + t * vy;
  var dx = px - cx;
  var dy = py - cy;
  return {
    dist: Math.sqrt(dx * dx + dy * dy),
    cx: cx,
    cy: cy
  };
}

function _edgePoint(edge, frac) {
  var m = 2;
  var w = Mechanics.ARENA_W - m * 2;
  var h = Mechanics.ARENA_H - m * 2;
  var f = Mechanics.clamp(frac, 0.08, 0.92);
  if (edge === 0) return { x: m + f * w, y: m };           // top
  if (edge === 1) return { x: m + w, y: m + f * h };       // right
  if (edge === 2) return { x: m + f * w, y: m + h };       // bottom
  return { x: m, y: m + f * h };                           // left
}

function _spawnIonArc(state, sec, secIdx) {
  var rng = state.rng || Mechanics.makeRng(Math.floor((state.time || 1) * 1000) + 911);
  var sh = state.ship;
  var minShipDist = (secIdx === 3) ? ION_MIN_SHIP_DIST_S3 : ION_MIN_SHIP_DIST_S1;
  var fireDuration = (secIdx === 3) ? ION_FIRE_S3_SEC : ION_FIRE_S1_SEC;

  var best = null;
  var alt = sec.ionAltIndex % 4;
  sec.ionAltIndex++;

  for (var attempt = 0; attempt < 18; attempt++) {
    var e1, e2, f1, f2;
    if (secIdx === 3) {
      // Sector 3: structured alternating chords (vertical-ish, horizontal-ish, diagonals)
      if (alt === 0) {
        e1 = 0; e2 = 2;
        f1 = rng.range(0.14, 0.86);
        f2 = Mechanics.clamp(f1 + rng.range(-0.24, 0.24), 0.12, 0.88);
      } else if (alt === 1) {
        e1 = 3; e2 = 1;
        f1 = rng.range(0.16, 0.84);
        f2 = Mechanics.clamp(f1 + rng.range(-0.26, 0.26), 0.14, 0.86);
      } else if (alt === 2) {
        e1 = 0; e2 = 1;
        f1 = rng.range(0.10, 0.55);
        f2 = rng.range(0.45, 0.90);
      } else {
        e1 = 3; e2 = 2;
        f1 = rng.range(0.10, 0.55);
        f2 = rng.range(0.45, 0.90);
      }
    } else {
      // Sector 1: sweeping cross-arena nebula chords
      var mode = rng.int(0, 3);
      if (mode === 0) {
        e1 = 0; e2 = 2;
        f1 = rng.range(0.12, 0.88);
        f2 = rng.range(0.12, 0.88);
      } else if (mode === 1) {
        e1 = 3; e2 = 1;
        f1 = rng.range(0.14, 0.86);
        f2 = rng.range(0.14, 0.86);
      } else if (mode === 2) {
        e1 = 0; e2 = 1;
        f1 = rng.range(0.12, 0.68);
        f2 = rng.range(0.32, 0.88);
      } else {
        e1 = 3; e2 = 2;
        f1 = rng.range(0.12, 0.68);
        f2 = rng.range(0.32, 0.88);
      }
    }

    var p1 = _edgePoint(e1, f1);
    var p2 = _edgePoint(e2, f2);
    var segLen = Math.sqrt((p2.x - p1.x) * (p2.x - p1.x) + (p2.y - p1.y) * (p2.y - p1.y));
    if (segLen < 150) continue;

    if (sh) {
      var info = _pointToSegmentInfo(sh.x, sh.y, p1.x, p1.y, p2.x, p2.y);
      if (info.dist < minShipDist) continue;
    }

    best = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    break;
  }

  // Deterministic guaranteed-safe fallback chord far from ship
  if (!best) {
    var arW = Mechanics.ARENA_W;
    var arH = Mechanics.ARENA_H;
    var shipY = sh ? sh.y : arH * 0.5;
    var safeY = (shipY < arH * 0.5) ? (arH - 34) : 34;
    best = { x1: 2, y1: safeY, x2: arW - 2, y2: safeY };
  }

  var warnDuration = (secIdx === 3) ? 0.72 : ION_WARN_SEC;
  sec.ionArcs.push({
    x1: best.x1,
    y1: best.y1,
    x2: best.x2,
    y2: best.y2,
    halfW: ION_HALF_W,
    state: "warn",
    timer: warnDuration,
    duration: warnDuration,
    fireDuration: fireDuration,
    colorKey: (secIdx === 3) ? "brightGreen" : "brightMagenta",
    seed: rng.int(1, 9999),
    grazed: false
  });
  Mechanics.emitSfx(state, "clock");
}

function updateSector(state, dt) {
  if (!state || dt <= 0) return;
  var sec = _ensureSectorState(state);
  var secIdx = Mechanics.getSectorIdx(state.wave);
  var loop = Mechanics.getLoopCount(state.wave);

  // Auto-clean stale hazards when transitioning between sectors
  if (sec.lastSectorIdx !== -1 && sec.lastSectorIdx !== secIdx) {
    resetSectorHazards(state);
  }
  sec.lastSectorIdx = secIdx;

  // Advance backdrop animations
  sec.backdropTime += dt;
  sec.coreAngle += dt * (secIdx === 3 ? 0.14 : (secIdx === 2 ? 0.11 : 0.08));
  sec.coreAngleAlt -= dt * (secIdx === 3 ? 0.24 : 0.14);

  for (var nc = 0; nc < sec.nebulaClusters.length; nc++) {
    sec.nebulaClusters[nc].rot += sec.nebulaClusters[nc].rotSpd * dt;
  }

  // Advance spawn-ring protection visual timer
  if ((state.safeRingTimer || 0) > 0) {
    state.safeRingTimer = Math.max(0, state.safeRingTimer - dt);
  }

  // Sectors 1 & 3: Telegraphed Ion Arc Beams
  if (secIdx === 1 || secIdx === 3) {
    var canSpawn = (state.phase !== "gameover")
      && ((state.time || 0) >= 2.0)
      && ((state.safeRingTimer || 0) <= 0.15)
      && (sec.ionArcs.length === 0);

    if (canSpawn) {
      sec.ionTimer -= dt;
      if (sec.ionTimer <= 0) {
        _spawnIonArc(state, sec, secIdx);
        var baseCd = (secIdx === 3) ? 3.35 : 4.45;
        sec.ionTimer = Math.max(2.6, baseCd - Math.min(0.9, loop * 0.35));
      }
    }

    var sh = state.ship;
    for (var i = sec.ionArcs.length - 1; i >= 0; i--) {
      var arc = sec.ionArcs[i];
      arc.timer -= dt;
      if (arc.state === "warn") {
        if (arc.timer <= 0) {
          arc.state = "fire";
          arc.timer = arc.fireDuration;
          arc.duration = arc.fireDuration;
          Mechanics.emitSfx(state, "dash");
        }
      } else if (arc.state === "fire") {
        if (arc.timer <= 0) {
          sec.ionArcs.splice(i, 1);
          continue;
        }
        // Damage & Graze check against player ship
        if (sh && state.phase !== "gameover") {
          var hitInfo = _pointToSegmentInfo(sh.x, sh.y, arc.x1, arc.y1, arc.x2, arc.y2);
          var hitThreshold = arc.halfW + Mechanics.SHIP_HIT_R * 0.55;
          if (hitInfo.dist < hitThreshold) {
            Mechanics.applyShipDamage(state, "ion_arc");
          } else if (!arc.grazed && sh.invuln <= 0 && hitInfo.dist < arc.halfW + Mechanics.GRAZE_R) {
            arc.grazed = true;
            Mechanics.registerGraze(state, hitInfo.cx, hitInfo.cy);
          }
        }
      }
    }
  } else if (sec.ionArcs.length > 0) {
    sec.ionArcs = [];
  }

  // Sector 2: Gravity Well Rift — Periodic gentle radial drift pulse
  var g = sec.gravity;
  if (secIdx === 2 && state.phase !== "gameover") {
    if (g.phase === "idle") {
      if ((state.time || 0) >= 1.5 && (state.safeRingTimer || 0) <= 0.15) {
        g.timer -= dt;
      }
      g.chargeFrac = (g.timer <= g.chargeDuration && g.timer > 0)
        ? Mechanics.clamp(1 - (g.timer / g.chargeDuration), 0, 1)
        : 0;
      g.strength = 0;

      if (g.timer <= 0) {
        g.phase = "active";
        g.elapsed = 0;
        g.chargeFrac = 1;
        Mechanics.emitSfx(state, "clock");
      }
    } else if (g.phase === "active") {
      g.elapsed += dt;
      var frac = Mechanics.clamp(g.elapsed / g.duration, 0, 1);
      // Smooth half-sine envelope so drift eases in & out gently
      var env = Math.sin(frac * Math.PI);
      g.strength = env;
      g.chargeFrac = 0;

      var cx = Mechanics.ARENA_W * 0.5;
      var cy = Mechanics.ARENA_H * 0.5;
      var dir = g.direction; // +1 toward center, -1 gentle outward wave

      // Slight readable pull/push on ship (easily countered by thrustAccel=225 or warp)
      var ship = state.ship;
      if (ship && ship.invuln <= 0) {
        var sdx = Mechanics.wrapDelta(ship.x, cx, Mechanics.ARENA_W);
        var sdy = Mechanics.wrapDelta(ship.y, cy, Mechanics.ARENA_H);
        var sd = Math.sqrt(sdx * sdx + sdy * sdy);
        if (sd > 8) {
          var sTaper = (sd < 28) ? (sd / 28) : 1.0;
          var sFalloff = 0.45 + 0.55 * (1 - Mechanics.clamp(sd / 240, 0, 1));
          var shipAccel = 34 * env * sTaper * sFalloff;
          ship.vx += (sdx / sd) * dir * shipAccel * dt;
          ship.vy += (sdy / sd) * dir * shipAccel * dt;
          var sSpd = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
          var maxSpd = Mechanics.BALANCE.maxShipSpeed;
          if (sSpd > maxSpd) {
            ship.vx = (ship.vx / sSpd) * maxSpd;
            ship.vy = (ship.vy / sSpd) * maxSpd;
          }
        }
      }

      // Gentle radial drift impulse on asteroids
      if (state.rocks && state.rocks.length > 0) {
        for (var r = 0; r < state.rocks.length; r++) {
          var rk = state.rocks[r];
          var rdx = Mechanics.wrapDelta(rk.x, cx, Mechanics.ARENA_W);
          var rdy = Mechanics.wrapDelta(rk.y, cy, Mechanics.ARENA_H);
          var rd = Math.sqrt(rdx * rdx + rdy * rdy);
          if (rd > 8) {
            var rTaper = (rd < 24) ? (rd / 24) : 1.0;
            var rFalloff = 0.50 + 0.50 * (1 - Mechanics.clamp(rd / 240, 0, 1));
            var rockAccel = 32 * env * rTaper * rFalloff;
            rk.vx += (rdx / rd) * dir * rockAccel * dt;
            rk.vy += (rdy / rd) * dir * rockAccel * dt;
            var rSpd = Math.sqrt(rk.vx * rk.vx + rk.vy * rk.vy);
            if (rSpd > 135) {
              rk.vx = (rk.vx / rSpd) * 135;
              rk.vy = (rk.vy / rSpd) * 135;
            }
          }
        }
      }

      if (g.elapsed >= g.duration) {
        g.phase = "idle";
        g.timer = Math.max(3.8, GRAV_IDLE_SEC - Math.min(0.8, loop * 0.3));
        g.elapsed = 0;
        g.strength = 0;
        g.direction = -g.direction; // Alternate inward pull & outward drift
      }
    }
  } else {
    g.phase = "idle";
    g.strength = 0;
    g.chargeFrac = 0;
  }
}

function getSectorHazardZones(state) {
  var zones = [];
  if (!state) return zones;
  var sec = state.sector || state.sectorState;
  if (!sec || !sec.ionArcs || sec.ionArcs.length === 0) return zones;
  for (var i = 0; i < sec.ionArcs.length; i++) {
    var arc = sec.ionArcs[i];
    zones.push({
      x1: arc.x1,
      y1: arc.y1,
      x2: arc.x2,
      y2: arc.y2,
      halfW: arc.halfW,
      urgent: (arc.state === "fire") || (arc.timer < 0.38)
    });
  }
  return zones;
}

// =============================================================================
// VECTOR DRAWING HELPERS (Strict Canvas2D: fillRect, strokeRect, arc, path)
// =============================================================================

function _drawDashedLine(ctx, x1, y1, x2, y2, dashLen, gapLen, phaseOffset) {
  var dx = x2 - x1;
  var dy = y2 - y1;
  var total = Math.sqrt(dx * dx + dy * dy);
  if (total < 0.5) return;
  var ux = dx / total;
  var uy = dy / total;
  var period = dashLen + gapLen;
  var start = ((phaseOffset % period) + period) % period;
  ctx.beginPath();
  for (var d = -start; d < total; d += period) {
    var a = Math.max(0, d);
    var b = Math.min(total, d + dashLen);
    if (b > a) {
      ctx.moveTo(x1 + ux * a, y1 + uy * a);
      ctx.lineTo(x1 + ux * b, y1 + uy * b);
    }
  }
  ctx.stroke();
}

function _drawDashedCircle(ctx, cx, cy, r, segments, dashFrac, angleOffset) {
  if (r <= 1 || segments <= 0) return;
  var step = (Math.PI * 2) / segments;
  var span = step * dashFrac;
  ctx.beginPath();
  for (var i = 0; i < segments; i++) {
    var a0 = angleOffset + i * step;
    var a1 = a0 + span;
    ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.arc(cx, cy, r, a0, a1);
  }
  ctx.stroke();
}

function _drawOMazeRing(ctx, halfSize, gapHalf) {
  var s = halfSize;
  var g = gapHalf;
  // Top edge (solid)
  ctx.beginPath();
  ctx.moveTo(-s, -s);
  ctx.lineTo(s, -s);
  // Right edge with maze gap
  ctx.moveTo(s, -s);
  ctx.lineTo(s, -g);
  ctx.moveTo(s, g);
  ctx.lineTo(s, s);
  // Bottom edge (solid)
  ctx.moveTo(s, s);
  ctx.lineTo(-s, s);
  // Left edge with maze gap
  ctx.moveTo(-s, s);
  ctx.lineTo(-s, g);
  ctx.moveTo(-s, -g);
  ctx.lineTo(-s, -s);
  ctx.stroke();
}

function _drawCornerBrackets(ctx, ox, oy, w, h, len) {
  ctx.beginPath();
  // Top-left
  ctx.moveTo(ox + 1, oy + len); ctx.lineTo(ox + 1, oy + 1); ctx.lineTo(ox + len, oy + 1);
  // Top-right
  ctx.moveTo(ox + w - len, oy + 1); ctx.lineTo(ox + w - 1, oy + 1); ctx.lineTo(ox + w - 1, oy + len);
  // Bottom-right
  ctx.moveTo(ox + w - 1, oy + h - len); ctx.lineTo(ox + w - 1, oy + h - 1); ctx.lineTo(ox + w - len, oy + h - 1);
  // Bottom-left
  ctx.moveTo(ox + len, oy + h - 1); ctx.lineTo(ox + 1, oy + h - 1); ctx.lineTo(ox + 1, oy + h - len);
  ctx.stroke();
}

function _drawEmitterReticle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.stroke();
}

// =============================================================================
// BACKDROP RENDERER (Stars, Sector Geometry, O-Maze Core, Border, Safe-Ring)
// =============================================================================

function renderSectorBackdrop(ctx, ox, oy, state, pal) {
  if (!ctx || !state || !pal) return;
  var sec = _ensureSectorState(state);
  var sector = getSector(state.wave);
  var secIdx = sector.id;
  var arW = Mechanics.ARENA_W;
  var arH = Mechanics.ARENA_H;
  var cx = ox + arW * 0.5;
  var cy = oy + arH * 0.5;
  var t = state.time || sec.backdropTime || 0;
  var isLight = !!pal.isLight;

  var accentCol = Mechanics.palColor(pal, sector.accentKey);
  var secondaryCol = Mechanics.palColor(pal, sector.secondaryKey);
  var alphaBoost = isLight ? 1.38 : 1.0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, arW, arH);
  ctx.clip();

  // 1. Crisp deterministic deep-space starfield
  for (var s = 0; s < sec.stars.length; s++) {
    var st = sec.stars[s];
    var tw = 0.5 + 0.5 * Math.sin(t * st.twinkle + st.phase);
    var starAlpha = isLight
      ? (0.26 + 0.30 * tw)
      : (0.22 + 0.58 * tw);
    ctx.globalAlpha = Mechanics.clamp(starAlpha, 0.15, 0.88);
    ctx.fillStyle = st.accent ? accentCol : (st.layer === 2 ? pal.brightFg : pal.fg);
    var sx = Math.round(ox + st.x);
    var sy = Math.round(oy + st.y);
    ctx.fillRect(sx, sy, st.size, st.size);
    if (st.cross && tw > 0.65) {
      ctx.globalAlpha = starAlpha * 0.45;
      ctx.fillRect(sx - 2, sy, 5, 1);
      ctx.fillRect(sx, sy - 2, 1, 5);
    }
  }
  ctx.globalAlpha = 1;

  // 2. Sector-specific deep-space vector architecture
  if (secIdx === 0) {
    // SECTOR 0: LEGACY DEBRIS BELT — Subtle coordinate ticks + clean rotating O-Maze core
    ctx.strokeStyle = pal.muted;
    ctx.lineWidth = 1;
    ctx.globalAlpha = Math.min(0.42, 0.22 * alphaBoost);
    ctx.beginPath();
    for (var tx = 40; tx < arW; tx += 40) {
      ctx.moveTo(ox + tx, oy + 1); ctx.lineTo(ox + tx, oy + 5);
      ctx.moveTo(ox + tx, oy + arH - 5); ctx.lineTo(ox + tx, oy + arH - 1);
    }
    for (var ty = 32; ty < arH; ty += 32) {
      ctx.moveTo(ox + 1, oy + ty); ctx.lineTo(ox + 5, oy + ty);
      ctx.moveTo(ox + arW - 5, oy + ty); ctx.lineTo(ox + arW - 1, oy + ty);
    }
    // Faint central axis ticks
    ctx.moveTo(cx - 88, cy); ctx.lineTo(cx - 64, cy);
    ctx.moveTo(cx + 64, cy); ctx.lineTo(cx + 88, cy);
    ctx.moveTo(cx, cy - 82); ctx.lineTo(cx, cy - 62);
    ctx.moveTo(cx, cy + 62); ctx.lineTo(cx, cy + 82);
    ctx.stroke();

    // Rotating Omarchy O-Maze Vector Core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sec.coreAngle);
    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = Math.min(0.28, 0.15 * alphaBoost);
    ctx.lineWidth = 1.8;
    _drawOMazeRing(ctx, 44, 7);
    ctx.lineWidth = 1.5;
    _drawOMazeRing(ctx, 26, 5);
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.restore();
  } else if (secIdx === 1) {
    // SECTOR 1: ION STORM NEBULA — Vector nebula contour rings + charged O-Maze core
    for (var nc = 0; nc < sec.nebulaClusters.length; nc++) {
      var cl = sec.nebulaClusters[nc];
      var breathe = 1 + 0.04 * Math.sin(t * 1.1 + nc * 2.1);
      ctx.save();
      ctx.translate(ox + cl.cx, oy + cl.cy);
      ctx.rotate(cl.rot);
      for (var ring = 0; ring < 3; ring++) {
        var scale = (0.52 + ring * 0.36) * breathe;
        ctx.strokeStyle = (ring === 1) ? secondaryCol : accentCol;
        ctx.globalAlpha = Math.min(0.32, (0.14 - ring * 0.025) * alphaBoost);
        ctx.lineWidth = (ring === 0) ? 1.3 : 1.0;
        ctx.beginPath();
        for (var vi = 0; vi < cl.sides; vi++) {
          var ang = (vi / cl.sides) * Math.PI * 2;
          var rad = cl.baseR * scale * cl.radii[vi];
          var px = Math.cos(ang) * rad;
          var py = Math.sin(ang) * rad;
          if (vi === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ion-charged central O-Maze core + outer containment ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = Math.min(0.26, 0.14 * alphaBoost);
    ctx.lineWidth = 1.2;
    _drawDashedCircle(ctx, 0, 0, 58, 16, 0.55, -t * 0.18);
    ctx.rotate(sec.coreAngle);
    ctx.lineWidth = 1.8;
    _drawOMazeRing(ctx, 42, 7);
    ctx.strokeStyle = secondaryCol;
    ctx.lineWidth = 1.4;
    _drawOMazeRing(ctx, 24, 5);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
  } else if (secIdx === 2) {
    // SECTOR 2: GRAVITY WELL RIFT — Pulsing concentric gravitational vector rings
    var g = sec.gravity;
    var gBoost = 1 + g.strength * 0.85 + g.chargeFrac * 0.45;
    var rings = [38, 70, 106, 146];

    ctx.strokeStyle = accentCol;
    for (var ri = 0; ri < rings.length; ri++) {
      var pulseOffset = Math.sin(t * 2.1 - ri * 0.85) * 2.5;
      var rr = rings[ri] + pulseOffset;
      ctx.globalAlpha = Math.min(0.36, (0.13 - ri * 0.018) * alphaBoost * gBoost);
      ctx.lineWidth = (ri === 0) ? 1.5 : 1.1;
      if (ri % 2 === 1) {
        _drawDashedCircle(ctx, cx, cy, rr, 20 + ri * 4, 0.52, t * (ri === 1 ? 0.12 : -0.09));
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle radial gravity field spokes
    ctx.strokeStyle = secondaryCol;
    ctx.globalAlpha = Math.min(0.24, 0.10 * alphaBoost * gBoost);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var sp = 0; sp < 8; sp++) {
      var sa = sp * (Math.PI * 0.25) + t * 0.04;
      ctx.moveTo(cx + Math.cos(sa) * 44, cy + Math.sin(sa) * 44);
      ctx.lineTo(cx + Math.cos(sa) * 144, cy + Math.sin(sa) * 144);
    }
    ctx.stroke();

    // Singularity O-Maze Core (counter-rotating inner core)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sec.coreAngle);
    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = Math.min(0.34, 0.18 * alphaBoost * gBoost);
    ctx.lineWidth = 1.8;
    _drawOMazeRing(ctx, 36, 6);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sec.coreAngleAlt);
    ctx.strokeStyle = secondaryCol;
    ctx.globalAlpha = Math.min(0.32, 0.17 * alphaBoost * gBoost);
    ctx.lineWidth = 1.4;
    _drawOMazeRing(ctx, 20, 4);
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  } else {
    // SECTOR 3: RING-0 VOID CORE — Subtle orbital grid + double counter-rotating O-Maze wireframes
    ctx.strokeStyle = secondaryCol;
    ctx.lineWidth = 1;
    ctx.globalAlpha = Math.min(0.22, 0.10 * alphaBoost);
    var orbits = [68, 128, 192];
    for (var oi = 0; oi < orbits.length; oi++) {
      ctx.beginPath();
      ctx.arc(cx, cy, orbits[oi], 0, Math.PI * 2);
      ctx.stroke();
    }
    // 12 radial orbital meridians
    ctx.beginPath();
    for (var mi = 0; mi < 12; mi++) {
      var ma = (mi / 12) * Math.PI * 2;
      ctx.moveTo(cx + Math.cos(ma) * 58, cy + Math.sin(ma) * 58);
      ctx.lineTo(cx + Math.cos(ma) * 235, cy + Math.sin(ma) * 235);
    }
    ctx.stroke();

    // Outer CW wireframe O-Maze ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sec.coreAngle);
    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = Math.min(0.34, 0.19 * alphaBoost);
    ctx.lineWidth = 1.8;
    _drawOMazeRing(ctx, 52, 9);
    _drawOMazeRing(ctx, 36, 6);
    ctx.restore();

    // Inner CCW wireframe O-Maze ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sec.coreAngleAlt);
    ctx.strokeStyle = secondaryCol;
    ctx.globalAlpha = Math.min(0.32, 0.18 * alphaBoost);
    ctx.lineWidth = 1.5;
    _drawOMazeRing(ctx, 44, 7);
    _drawOMazeRing(ctx, 22, 4);
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
  }

  // 3. Fair Spawn-Ring Protection Visual (state.safeRingTimer)
  if ((state.safeRingTimer || 0) > 0 && state.ship && state.phase !== "gameover") {
    var sh = state.ship;
    var srFrac = Mechanics.clamp(state.safeRingTimer / SAFE_RING_MAX_SEC, 0, 1);
    var srPulse = 0.5 + 0.5 * Math.sin(t * 14);
    var srRadius = Mechanics.BALANCE.safeSpawnRadius;
    var srAlpha = srFrac * ((isLight ? 0.42 : 0.32) + 0.16 * srPulse);

    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = Mechanics.clamp(srAlpha, 0, 0.72);
    _drawDashedCircle(ctx, ox + sh.x, oy + sh.y, srRadius, 28, 0.54, t * 0.45);

    // 4 crisp cardinal safe-ring ticks
    ctx.globalAlpha = Mechanics.clamp(srAlpha * 1.15, 0, 0.85);
    ctx.beginPath();
    for (var ct = 0; ct < 4; ct++) {
      var ca = ct * (Math.PI * 0.5) + t * 0.45;
      ctx.moveTo(ox + sh.x + Math.cos(ca) * (srRadius - 5), oy + sh.y + Math.sin(ca) * (srRadius - 5));
      ctx.lineTo(ox + sh.x + Math.cos(ca) * (srRadius + 4), oy + sh.y + Math.sin(ca) * (srRadius + 4));
    }
    ctx.stroke();
  }

  ctx.restore();
  ctx.globalAlpha = 1;

  // 4. Arena Vector Border + Sector Corner Accents
  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1;
  ctx.globalAlpha = isLight ? 0.50 : 0.35;
  ctx.strokeRect(ox + 0.5, oy + 0.5, arW - 1, arH - 1);

  ctx.strokeStyle = accentCol;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = isLight ? 0.78 : 0.65;
  _drawCornerBrackets(ctx, ox, oy, arW, arH, 10);
  ctx.globalAlpha = 1;
}

// =============================================================================
// HAZARDS RENDERER (Ion Warning Sightlines, Crackling Arcs, Gravity Wave Rings)
// =============================================================================

function renderSectorHazards(ctx, ox, oy, state, pal) {
  if (!ctx || !state || !pal) return;
  var sec = state.sector || state.sectorState;
  if (!sec) return;

  var sector = getSector(state.wave);
  var secIdx = sector.id;
  var arW = Mechanics.ARENA_W;
  var arH = Mechanics.ARENA_H;
  var t = state.time || sec.backdropTime || 0;
  var isLight = !!pal.isLight;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, arW, arH);
  ctx.clip();

  // 1. Sector 1 & 3 Telegraphed Ion Arc Beams
  if (sec.ionArcs && sec.ionArcs.length > 0) {
    for (var i = 0; i < sec.ionArcs.length; i++) {
      var arc = sec.ionArcs[i];
      var x1 = ox + arc.x1;
      var y1 = oy + arc.y1;
      var x2 = ox + arc.x2;
      var y2 = oy + arc.y2;
      var arcCol = Mechanics.palColor(pal, arc.colorKey);
      var warnCol = pal.brightYellow;

      if (arc.state === "warn") {
        var frac = Mechanics.clamp(1 - arc.timer / Math.max(0.01, arc.duration), 0, 1);
        var freq = 14 + frac * 22;
        var pulse = 0.5 + 0.5 * Math.sin(t * freq + i);

        // Faint lethal corridor band showing exact halfW footprint
        ctx.strokeStyle = arcCol;
        ctx.lineWidth = arc.halfW * 2;
        ctx.globalAlpha = (isLight ? 0.14 : 0.08) + (isLight ? 0.10 : 0.08) * frac * pulse;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Crisp scrolling dashed warning chord
        ctx.strokeStyle = (pulse > 0.6 && frac > 0.55) ? warnCol : arcCol;
        ctx.lineWidth = 1.4 + frac * 0.9;
        ctx.globalAlpha = Mechanics.clamp((isLight ? 0.62 : 0.48) + 0.45 * pulse, 0, 0.96);
        _drawDashedLine(ctx, x1, y1, x2, y2, 9, 6, t * 58);

        // Endpoint charging emitter reticles
        var er = 4.5 + (1 - frac) * 4.0;
        ctx.strokeStyle = warnCol;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.65 + 0.35 * pulse;
        _drawEmitterReticle(ctx, x1, y1, er);
        _drawEmitterReticle(ctx, x2, y2, er);
      } else if (arc.state === "fire") {
        var fireFrac = Mechanics.clamp(arc.timer / Math.max(0.01, arc.duration), 0, 1);
        var fade = Math.min(1, fireFrac * 4.5);
        var dx = x2 - x1;
        var dy = y2 - y1;
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1) continue;
        var nx = -dy / len;
        var ny = dx / len;
        var segs = Math.max(10, Math.min(26, Math.round(len / 18)));
        var tick = Math.floor(t * 36);

        // Outer high-voltage glow envelope
        ctx.strokeStyle = arcCol;
        ctx.lineWidth = arc.halfW * 1.9;
        ctx.globalAlpha = (isLight ? 0.24 : 0.20) * fade;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Primary crackling zig-zag electric arc (deterministic wave jitter)
        ctx.strokeStyle = arcCol;
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.92 * fade;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        for (var k = 1; k < segs; k++) {
          var u = k / segs;
          var j1 = Math.sin(k * 2.7 + tick * 1.9 + arc.seed) * 0.65
            + Math.cos(k * 5.3 - tick * 2.3 + arc.seed * 0.5) * 0.35;
          var amp = arc.halfW * 0.88 * j1;
          ctx.lineTo(x1 + dx * u + nx * amp, y1 + dy * u + ny * amp);
        }
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Razor-bright inner high-contrast plasma core
        ctx.strokeStyle = pal.brightFg;
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.95 * fade;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        for (var k2 = 1; k2 < segs; k2++) {
          var u2 = k2 / segs;
          var j2 = Math.cos(k2 * 3.1 - tick * 2.7 + arc.seed * 1.3) * 0.55;
          var amp2 = arc.halfW * 0.45 * j2;
          ctx.lineTo(x1 + dx * u2 + nx * amp2, y1 + dy * u2 + ny * amp2);
        }
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Endpoint discharge flares
        ctx.strokeStyle = pal.brightFg;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.85 * fade;
        ctx.beginPath();
        ctx.arc(x1, y1, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2, y2, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // 2. Sector 2 Gravity Well Rift — Charge Telegraph & Active Wave Rings
  var g = sec.gravity;
  if (secIdx === 2 && g) {
    var cx = ox + arW * 0.5;
    var cy = oy + arH * 0.5;
    var gCol = Mechanics.palColor(pal, sector.accentKey);
    var gSec = Mechanics.palColor(pal, sector.secondaryKey);

    if (g.phase === "idle" && g.chargeFrac > 0) {
      var cPulse = 0.5 + 0.5 * Math.sin(t * 20);
      var cRad = 134 - g.chargeFrac * 22;
      ctx.strokeStyle = gCol;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = (isLight ? 0.38 : 0.28) * g.chargeFrac * (0.65 + 0.35 * cPulse);
      _drawDashedCircle(ctx, cx, cy, cRad, 24, 0.55, t * 0.8);
    } else if (g.phase === "active" && g.strength > 0.01) {
      var env = g.strength;
      var prog = Mechanics.clamp(g.elapsed / Math.max(0.01, g.duration), 0, 1);

      // 3 staggered radial wave rings moving inward (+1) or outward (-1)
      for (var w = 0; w < 3; w++) {
        var wp = (prog * 1.85 + w * 0.333) % 1.0;
        var waveFrac = (g.direction > 0) ? (1 - wp) : wp;
        var wr = 24 + waveFrac * 162;
        var edgeFade = Math.sin(wp * Math.PI);
        ctx.strokeStyle = (w % 2 === 0) ? gCol : gSec;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = Mechanics.clamp((isLight ? 0.52 : 0.40) * env * edgeFade, 0, 0.72);
        ctx.beginPath();
        ctx.arc(cx, cy, wr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4 crisp cardinal directional chevrons so player instantly reads pull vs push
      ctx.strokeStyle = gCol;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = Mechanics.clamp((isLight ? 0.65 : 0.52) * env, 0, 0.8);
      var chevR = 62 + ((g.direction > 0) ? -1 : 1) * ((t * 24) % 14);
      for (var d = 0; d < 4; d++) {
        var ang = d * (Math.PI * 0.5);
        var tipDir = (g.direction > 0) ? -1 : 1; // points toward center if pull, away if push
        var bx = cx + Math.cos(ang) * chevR;
        var by = cy + Math.sin(ang) * chevR;
        var ux = Math.cos(ang) * tipDir;
        var uy = Math.sin(ang) * tipDir;
        var px = -uy;
        var py = ux;
        ctx.beginPath();
        ctx.moveTo(bx - ux * 5 + px * 5, by - uy * 5 + py * 5);
        ctx.lineTo(bx + ux * 4, by + uy * 4);
        ctx.lineTo(bx - ux * 5 - px * 5, by - uy * 5 - py * 5);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}
