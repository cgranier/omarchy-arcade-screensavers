.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL FLIGHT 2.0 — 2.5D Vector Biomes, Horizon Landmarks & Obstacles
// Pure theme-adaptive Canvas2D (no hardcoded colors, no random calls).
// =============================================================================

var SECTORS = [
  {
    id: 0,
    name: "NEON DUSK",
    shortName: "S1 DUSK",
    subtitle: "SYNTHWAVE HORIZON",
    gridCol: "accent",
    sunCol: "brightYellow",
    accentCol: "brightMagenta",
    fogAlpha: 0.20,
    bossName: "SYNTHWAVE CRUISER"
  },
  {
    id: 1,
    name: "KERNEL CANYON",
    shortName: "S2 CANYON",
    subtitle: "VECTOR GORGE RUN",
    gridCol: "orange",
    sunCol: "brightRed",
    accentCol: "brightYellow",
    fogAlpha: 0.24,
    bossName: "CANYON CARRIER"
  },
  {
    id: 2,
    name: "ORBITAL VECTOR",
    shortName: "S3 ORBIT",
    subtitle: "LOW-ORBIT INTERCEPT",
    gridCol: "cyan",
    sunCol: "brightCyan",
    accentCol: "accent",
    fogAlpha: 0.16,
    bossName: "ORBITAL AEGIS"
  },
  {
    id: 3,
    name: "MATRIX SINGULARITY",
    shortName: "S4 MATRIX",
    subtitle: "RING-0 WIREFRAME TUNNEL",
    gridCol: "green",
    sunCol: "brightGreen",
    accentCol: "brightCyan",
    fogAlpha: 0.18,
    bossName: "SINGULARITY O-CORE"
  }
];

function getSector(idx) {
  var raw = (typeof idx === "object" && idx !== null) ? idx.sectorIdx : idx;
  var n = SECTORS.length;
  var i = ((Math.floor(Number(raw) || 0) % n) + n) % n;
  return SECTORS[i];
}

function createBiomeState(seed) {
  var rng = (seed && typeof seed.next === "function")
    ? seed
    : Mechanics.makeRng((typeof seed === "number" && seed > 0) ? seed : 204877);

  var stars = [];
  for (var i = 0; i < 84; i++) {
    var nearLayer = (i % 3 === 0) ? 1 : 0;
    stars.push({
      x: rng.next(),
      y: rng.range(0.03, 0.94),
      size: (i % 7 === 0) ? 2 : 1,
      phase: rng.range(0, Math.PI * 2),
      twinkle: rng.range(1.6, 3.8),
      layer: nearLayer,
      accent: (i % 5 === 0)
    });
  }

  var canyonRidges = [];
  for (var c = 0; c < 32; c++) {
    canyonRidges.push({
      leftH: 0.56 + rng.next() * 0.52,
      rightH: 0.56 + rng.next() * 0.52,
      leftShelf: 0.34 + rng.next() * 0.24,
      rightShelf: 0.34 + rng.next() * 0.24,
      indentL: rng.range(-0.08, 0.10),
      indentR: rng.range(-0.08, 0.10)
    });
  }

  var rainColumns = [];
  var colCount = 36;
  for (var r = 0; r < colCount; r++) {
    rainColumns.push({
      x: (r + 0.5) / colCount + rng.range(-0.008, 0.008),
      y: rng.next() * 1.35,
      speed: rng.range(0.32, 0.78),
      ticks: rng.int(5, 11),
      step: rng.range(0.055, 0.082),
      bright: (r % 4 === 0),
      phase: rng.range(0, Math.PI * 2)
    });
  }

  return {
    stars: stars,
    canyonRidges: canyonRidges,
    rainColumns: rainColumns,
    skyTime: 0,
    orbitalAngle: 0.35,
    vortexPhase: 0,
    canyonScroll: 0,
    horizonPulse: 0
  };
}

var _fallbackBiome = null;

function ensureBiome(state) {
  if (state && state.biome && state.biome.stars && state.biome.rainColumns) {
    return state.biome;
  }
  if (state && typeof state === "object") {
    state.biome = createBiomeState(state.rng || 204877);
    return state.biome;
  }
  if (!_fallbackBiome) _fallbackBiome = createBiomeState(204877);
  return _fallbackBiome;
}

function updateBiome(state, dt) {
  var b = ensureBiome(state);
  var step = Mechanics.clamp(Number(dt) || 0, 0, 0.1);
  if (step <= 0) return;

  var spd = (state && typeof state.speed === "number") ? Mechanics.clamp(state.speed, 0.4, 3.0) : 1.0;
  b.skyTime += step;
  b.orbitalAngle = (b.orbitalAngle + step * 0.38) % (Math.PI * 2);
  b.vortexPhase = (b.vortexPhase + step * (0.65 + spd * 0.42)) % 1.0;
  b.canyonScroll = (b.canyonScroll + step * spd * 1.45) % 10000;
  b.horizonPulse = (b.horizonPulse + step * 2.1) % (Math.PI * 2);

  var cols = b.rainColumns;
  var rainRate = 0.72 + spd * 0.34;
  for (var i = 0; i < cols.length; i++) {
    var col = cols[i];
    col.y += col.speed * rainRate * step;
    if (col.y > 1.42) col.y -= 1.42;
  }
}

// =============================================================================
// INTERNAL HELPERS — Pure Vector Landmarks (No hardcoded colors)
// =============================================================================

function drawOMazeGlyph(ctx, x, y, halfSize, color, lineW) {
  var s = halfSize;
  var gap = s * 0.34;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;

  // Outer broken square (gaps on left & right midpoints)
  ctx.beginPath();
  ctx.moveTo(x - s, y - gap);
  ctx.lineTo(x - s, y - s);
  ctx.lineTo(x + s, y - s);
  ctx.lineTo(x + s, y - gap);
  ctx.moveTo(x + s, y + gap);
  ctx.lineTo(x + s, y + s);
  ctx.lineTo(x - s, y + s);
  ctx.lineTo(x - s, y + gap);
  ctx.stroke();

  // Middle ring (gaps on top & bottom midpoints)
  var m = s * 0.62;
  var mg = m * 0.36;
  ctx.beginPath();
  ctx.moveTo(x - mg, y - m);
  ctx.lineTo(x - m, y - m);
  ctx.lineTo(x - m, y + m);
  ctx.lineTo(x - mg, y + m);
  ctx.moveTo(x + mg, y - m);
  ctx.lineTo(x + m, y - m);
  ctx.lineTo(x + m, y + m);
  ctx.lineTo(x + mg, y + m);
  ctx.stroke();

  // Inner core box
  var c = s * 0.28;
  ctx.strokeRect(x - c, y - c, c * 2, c * 2);
}

function drawStarfield(ctx, viewW, horizonY, jetX, time, stars, pal, mode) {
  var topY = Mechanics.TOP_BAR_H + 2;
  var spanY = Math.max(12, horizonY - topY - 4);
  var isLight = !!pal.isLight;

  for (var i = 0; i < stars.length; i++) {
    var st = stars[i];
    if (mode === "canyon" && st.y > 0.56) continue;
    if (mode === "dusk" && isLight && (i % 2 === 1)) continue;

    var parallax = st.layer ? 44 : 22;
    var sx = ((st.x * viewW - jetX * parallax) % viewW + viewW) % viewW;
    var sy = topY + st.y * spanY;
    var tw = 0.5 + 0.5 * Math.sin(time * st.twinkle + st.phase);

    var baseAlpha;
    if (mode === "orbital") {
      baseAlpha = isLight ? (0.24 + tw * 0.26) : (0.42 + tw * 0.54);
    } else if (mode === "canyon") {
      baseAlpha = isLight ? (0.14 + tw * 0.14) : (0.22 + tw * 0.38);
    } else {
      baseAlpha = isLight ? (0.16 + tw * 0.16) : (0.30 + tw * 0.52);
    }

    ctx.globalAlpha = baseAlpha;
    if (mode === "orbital" && st.accent) {
      ctx.fillStyle = Mechanics.palColor(pal, "brightCyan");
    } else if (st.accent) {
      ctx.fillStyle = pal.accent;
    } else {
      ctx.fillStyle = isLight ? pal.fg : pal.brightFg;
    }

    var rx = Math.round(sx);
    var ry = Math.round(sy);
    ctx.fillRect(rx, ry, st.size, st.size);

    // Subtle 4-point star glint on brightest Orbital Vector stars
    if (mode === "orbital" && st.size >= 2 && tw > 0.72) {
      ctx.globalAlpha = baseAlpha * 0.55;
      ctx.fillRect(rx - 2, ry, 6, 1);
      ctx.fillRect(rx, ry - 2, 1, 6);
    }
  }
  ctx.globalAlpha = 1;
}

function drawNeonDuskBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal) {
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var accCol = Mechanics.palColor(pal, sector.accentCol);
  var isLight = !!pal.isLight;

  // Horizon dusk glow wash
  var glowH = 38;
  var hzGrad = ctx.createLinearGradient(0, horizonY - glowH, 0, horizonY);
  hzGrad.addColorStop(0, pal.bg);
  hzGrad.addColorStop(1, accCol);
  ctx.globalAlpha = isLight ? 0.14 : 0.20;
  ctx.fillStyle = hzGrad;
  ctx.fillRect(0, horizonY - glowH, viewW, glowH);
  ctx.globalAlpha = 1;

  drawStarfield(ctx, viewW, horizonY, jetX, time, b.stars, pal, "dusk");

  // Classic Sliced Omarchy O-Maze Sun
  var sunX = cx - jetX * 34 + shakeX;
  var sunY = horizonY - 30;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, Mechanics.TOP_BAR_H, viewW, Math.max(1, horizonY - Mechanics.TOP_BAR_H + 1));
  ctx.clip();

  ctx.fillStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.16 : 0.16;
  ctx.beginPath(); ctx.arc(sunX, sunY, 48, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = isLight ? 0.24 : 0.26;
  ctx.beginPath(); ctx.arc(sunX, sunY, 39, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = isLight ? 0.88 : 0.92;
  ctx.beginPath(); ctx.arc(sunX, sunY, 31, 0, Math.PI * 2); ctx.fill();

  if (isLight) {
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(sunX, sunY, 31, 0, Math.PI * 2); ctx.stroke();
  }

  // Horizontal synthwave sun cut-out slices
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.bg;
  var sliceOffsets = [5, 11, 17, 23, 28];
  var sliceHeights = [1.5, 2.0, 2.4, 2.8, 3.2];
  for (var sl = 0; sl < sliceOffsets.length; sl++) {
    ctx.fillRect(sunX - 33, sunY + sliceOffsets[sl], 66, sliceHeights[sl]);
  }

  // Omarchy O-Maze emblem nested inside solar core
  ctx.globalAlpha = isLight ? 0.78 : 0.86;
  drawOMazeGlyph(ctx, sunX, sunY - 5, 13, isLight ? pal.fg : pal.darkerBg, 2.0);
  ctx.restore();
  ctx.globalAlpha = 1;

  // Far jagged synthwave mountain ridge
  var shiftFar = jetX * 38;
  ctx.fillStyle = isLight ? pal.darkerBg : pal.darkBg;
  ctx.globalAlpha = isLight ? 0.62 : 0.78;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  var stepFar = 26;
  for (var fx = -stepFar; fx <= viewW + stepFar * 2; fx += stepFar) {
    var wf = fx + shiftFar;
    var fh = 12 + Math.abs(Math.sin(wf * 0.017)) * 22 + Math.abs(Math.cos(wf * 0.041)) * 10;
    ctx.lineTo(fx, horizonY - fh);
  }
  ctx.lineTo(viewW + stepFar, horizonY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accCol;
  ctx.globalAlpha = isLight ? 0.45 : 0.48;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var fx2 = -stepFar; fx2 <= viewW + stepFar * 2; fx2 += stepFar) {
    var wf2 = fx2 + shiftFar;
    var fh2 = 12 + Math.abs(Math.sin(wf2 * 0.017)) * 22 + Math.abs(Math.cos(wf2 * 0.041)) * 10;
    if (fx2 === -stepFar) ctx.moveTo(fx2, horizonY - fh2);
    else ctx.lineTo(fx2, horizonY - fh2);
  }
  ctx.stroke();

  // Near sharp wireframe vector mountains with ridge facet ribs
  var shiftNear = jetX * 64;
  var stepNear = 22;
  ctx.fillStyle = isLight ? pal.lightBg : pal.darkerBg;
  ctx.globalAlpha = isLight ? 0.78 : 0.88;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (var nx = -stepNear; nx <= viewW + stepNear * 2; nx += stepNear) {
    var wn = nx + shiftNear;
    var nh = 6 + Math.abs(Math.sin(wn * 0.029 + 1.1)) * 16 + Math.abs(Math.cos(wn * 0.063)) * 8;
    ctx.lineTo(nx, horizonY - nh);
  }
  ctx.lineTo(viewW + stepNear, horizonY);
  ctx.closePath();
  ctx.fill();

  // Glowing crest & diagonal vector facet ribs
  ctx.strokeStyle = gridCol;
  ctx.globalAlpha = isLight ? 0.65 : 0.72;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (var nx2 = -stepNear; nx2 <= viewW + stepNear * 2; nx2 += stepNear) {
    var wn2 = nx2 + shiftNear;
    var nh2 = 6 + Math.abs(Math.sin(wn2 * 0.029 + 1.1)) * 16 + Math.abs(Math.cos(wn2 * 0.063)) * 8;
    if (nx2 === -stepNear) ctx.moveTo(nx2, horizonY - nh2);
    else ctx.lineTo(nx2, horizonY - nh2);
  }
  ctx.stroke();

  ctx.globalAlpha = isLight ? 0.30 : 0.34;
  ctx.lineWidth = 0.8;
  for (var nx3 = 0; nx3 <= viewW + stepNear; nx3 += stepNear * 2) {
    var wn3 = nx3 + shiftNear;
    var nh3 = 6 + Math.abs(Math.sin(wn3 * 0.029 + 1.1)) * 16 + Math.abs(Math.cos(wn3 * 0.063)) * 8;
    if (nh3 > 14) {
      ctx.beginPath();
      ctx.moveTo(nx3, horizonY - nh3);
      ctx.lineTo(nx3 + 9, horizonY);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawCanyonBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal) {
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var accCol = Mechanics.palColor(pal, sector.accentCol);
  var isLight = !!pal.isLight;

  drawStarfield(ctx, viewW, horizonY, jetX, time, b.stars, pal, "canyon");

  // Warm stepped canyon horizon haze bands
  var hazeBands = [
    { h: 52, col: gridCol, a: isLight ? 0.08 : 0.08 },
    { h: 32, col: sunCol,  a: isLight ? 0.11 : 0.13 },
    { h: 15, col: accCol,  a: isLight ? 0.14 : 0.17 }
  ];
  for (var hb = 0; hb < hazeBands.length; hb++) {
    ctx.fillStyle = hazeBands[hb].col;
    ctx.globalAlpha = hazeBands[hb].a;
    ctx.fillRect(0, horizonY - hazeBands[hb].h, viewW, hazeBands[hb].h);
  }

  // Warm low canyon sun sitting inside the gorge mouth
  var sunX = cx - jetX * 26 + shakeX;
  var sunY = horizonY - 22;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, Mechanics.TOP_BAR_H, viewW, Math.max(1, horizonY - Mechanics.TOP_BAR_H + 1));
  ctx.clip();

  ctx.fillStyle = gridCol;
  ctx.globalAlpha = isLight ? 0.16 : 0.18;
  ctx.beginPath(); ctx.arc(sunX, sunY, 48, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.28 : 0.30;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = isLight ? 0.85 : 0.90;
  ctx.beginPath(); ctx.arc(sunX, sunY, 24, 0, Math.PI * 2); ctx.fill();

  // Inner bright solar core + heat shimmer bars
  ctx.fillStyle = accCol;
  ctx.globalAlpha = isLight ? 0.55 : 0.65;
  ctx.beginPath(); ctx.arc(sunX, sunY - 2, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(sunX - 28, sunY + 4, 56, 1.5);
  ctx.fillRect(sunX - 28, sunY + 10, 56, 2);
  ctx.fillRect(sunX - 28, sunY + 16, 56, 2.5);
  ctx.restore();

  // Distant flat-topped mesa silhouettes along the gorge horizon
  var shift = jetX * 42;
  ctx.fillStyle = isLight ? pal.darkerBg : pal.darkBg;
  ctx.globalAlpha = isLight ? 0.76 : 0.85;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  var segW = 34;
  for (var mx = -segW; mx <= viewW + segW * 2; mx += segW) {
    var idx = Math.floor((mx + shift) / segW);
    var plateau = 10 + (Math.abs((idx * 19 + 7) % 11) / 11) * 20;
    var x0 = mx;
    var x1 = mx + 6;
    var x2 = mx + segW - 6;
    ctx.lineTo(x0, horizonY - plateau * 0.52);
    ctx.lineTo(x1, horizonY - plateau);
    ctx.lineTo(x2, horizonY - plateau);
    ctx.lineTo(mx + segW, horizonY - plateau * 0.52);
  }
  ctx.lineTo(viewW + segW, horizonY);
  ctx.closePath();
  ctx.fill();

  // Warm rim highlight on distant mesa plateaus
  ctx.strokeStyle = gridCol;
  ctx.globalAlpha = isLight ? 0.60 : 0.62;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var mx2 = -segW; mx2 <= viewW + segW * 2; mx2 += segW) {
    var idx2 = Math.floor((mx2 + shift) / segW);
    var pl2 = 10 + (Math.abs((idx2 * 19 + 7) % 11) / 11) * 20;
    ctx.moveTo(mx2 + 6, horizonY - pl2);
    ctx.lineTo(mx2 + segW - 6, horizonY - pl2);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawOrbitalBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal) {
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var accCol = Mechanics.palColor(pal, sector.accentCol);
  var isLight = !!pal.isLight;

  // Deep starfield (visible softly even on light themes)
  drawStarfield(ctx, viewW, horizonY, jetX, time, b.stars, pal, "orbital");

  // Large curved planet atmosphere arc along horizon
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, Mechanics.TOP_BAR_H, viewW, Math.max(1, horizonY - Mechanics.TOP_BAR_H + 1));
  ctx.clip();

  var planetR = Math.max(viewW * 1.18, 560);
  var planetCx = cx - jetX * 22 + shakeX;
  var planetCy = horizonY + planetR - 24;

  // Soft outer atmosphere bloom
  ctx.strokeStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.18 : 0.16;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR + 5, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  ctx.globalAlpha = isLight ? 0.30 : 0.28;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR + 2, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  // Planet body silhouette
  ctx.fillStyle = isLight ? pal.darkerBg : pal.darkBg;
  ctx.globalAlpha = isLight ? 0.85 : 0.94;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR, Math.PI * 1.15, Math.PI * 1.85);
  ctx.lineTo(viewW + 10, horizonY + 10);
  ctx.lineTo(-10, horizonY + 10);
  ctx.closePath();
  ctx.fill();

  // Subtle curved latitude & wireframe meridian lines on the planet limb
  ctx.strokeStyle = gridCol;
  ctx.globalAlpha = isLight ? 0.30 : 0.28;
  ctx.lineWidth = 0.9;
  for (var lr = 1; lr <= 2; lr++) {
    ctx.beginPath();
    ctx.arc(planetCx, planetCy, planetR - lr * 9, Math.PI * 1.24, Math.PI * 1.76);
    ctx.stroke();
  }
  for (var m = -5; m <= 5; m++) {
    var ang = -Math.PI * 0.5 + m * 0.068 - jetX * 0.03;
    ctx.beginPath();
    ctx.moveTo(planetCx + Math.cos(ang) * planetR, planetCy + Math.sin(ang) * planetR);
    ctx.lineTo(planetCx + Math.cos(ang) * (planetR - 26), planetCy + Math.sin(ang) * (planetR - 26));
    ctx.stroke();
  }

  // Crisp luminous atmosphere edge rim
  ctx.strokeStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.85 : 0.90;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.restore();

  // Rotating geometric Omarchy O-Maze Orbital Ring Station in upper sky
  var stX = cx + viewW * 0.16 - jetX * 26 + shakeX;
  var stY = Mechanics.TOP_BAR_H + Math.max(26, (horizonY - Mechanics.TOP_BAR_H) * 0.42);
  var outerR = 23;
  var innerR = 16;

  ctx.save();
  ctx.translate(stX, stY);
  ctx.rotate(b.orbitalAngle);

  // Outer faceted 12-sided wireframe ring
  ctx.strokeStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.82 : 0.84;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (var s1 = 0; s1 <= 12; s1++) {
    var a1 = (s1 / 12) * Math.PI * 2;
    var px1 = Math.cos(a1) * outerR;
    var py1 = Math.sin(a1) * outerR;
    if (s1 === 0) ctx.moveTo(px1, py1);
    else ctx.lineTo(px1, py1);
  }
  ctx.stroke();

  // Inner concentric structural ring
  ctx.strokeStyle = accCol;
  ctx.globalAlpha = isLight ? 0.65 : 0.62;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // 8 radial docking spokes + perimeter beacon nodes
  for (var sp = 0; sp < 8; sp++) {
    var sa = (sp / 8) * Math.PI * 2;
    var ca = Math.cos(sa);
    var sn = Math.sin(sa);
    ctx.strokeStyle = gridCol;
    ctx.globalAlpha = isLight ? 0.55 : 0.52;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ca * 9, sn * 9);
    ctx.lineTo(ca * outerR, sn * outerR);
    ctx.stroke();

    if (sp % 2 === 0) {
      ctx.fillStyle = (Math.floor(time * 3 + sp) % 2 === 0) ? sunCol : accCol;
      ctx.globalAlpha = 0.90;
      ctx.fillRect(Math.round(ca * outerR) - 1, Math.round(sn * outerR) - 1, 2.5, 2.5);
    }
  }

  // Counter-rotating Omarchy O-Maze core inside the station hub
  ctx.rotate(-b.orbitalAngle * 1.7);
  ctx.globalAlpha = isLight ? 0.88 : 0.92;
  drawOMazeGlyph(ctx, 0, 0, 8.5, isLight ? pal.fg : sunCol, 1.3);

  ctx.fillStyle = sunCol;
  ctx.globalAlpha = 0.70 + 0.30 * Math.sin(time * 4.0);
  ctx.beginPath();
  ctx.arc(0, 0, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawMatrixBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal) {
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var isLight = !!pal.isLight;
  var topY = Mechanics.TOP_BAR_H;
  var skyH = Math.max(12, horizonY - topY);

  // Subtle green singularity horizon fog
  var fogGrad = ctx.createLinearGradient(0, horizonY - 34, 0, horizonY);
  fogGrad.addColorStop(0, pal.bg);
  fogGrad.addColorStop(1, gridCol);
  ctx.globalAlpha = isLight ? 0.12 : 0.16;
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, horizonY - 34, viewW, 34);

  // Cascading vertical vector rain ticks across the sky
  var cols = b.rainColumns;
  for (var i = 0; i < cols.length; i++) {
    var col = cols[i];
    var rx = ((col.x * viewW - jetX * 24 + shakeX * 0.4) % viewW + viewW) % viewW;
    var headY = topY + col.y * skyH;

    for (var t = 0; t < col.ticks; t++) {
      var ty = headY - t * col.step * skyH;
      if (ty < topY || ty > horizonY - 3) continue;
      var fade = 1 - t / col.ticks;
      var isHead = (t === 0);
      var tickW = isHead ? 2 : 1.5;
      var tickH = (t % 3 === 0) ? 3.5 : 2.5;

      if (isHead) {
        ctx.fillStyle = isLight ? pal.fg : (col.bright ? pal.brightFg : sunCol);
        ctx.globalAlpha = isLight ? 0.65 : 0.88;
      } else {
        ctx.fillStyle = col.bright ? sunCol : gridCol;
        ctx.globalAlpha = fade * (isLight ? 0.42 : 0.52);
      }
      ctx.fillRect(Math.round(rx), Math.round(ty), tickW, tickH);

      // Tiny horizontal bit-bar accent on alternating rain ticks
      if (!isHead && (t + i) % 4 === 0 && fade > 0.35) {
        ctx.fillRect(Math.round(rx) - 1, Math.round(ty) + 1, 3.5, 1);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// =============================================================================
// EXPORTED BACKDROP RENDERER
// =============================================================================

function renderBiomeBackdrop(ctx, viewW, cx, horizonY, shakeX, state, pal) {
  var b = ensureBiome(state);
  var sector = getSector(state ? state.sectorIdx : 0);
  var jetX = (state && state.jet) ? state.jet.x : 0;
  var time = (state && typeof state.time === "number") ? state.time : b.skyTime;
  var isLight = !!pal.isLight;

  // Base sky gradient
  var skyGrad = ctx.createLinearGradient(0, Mechanics.TOP_BAR_H, 0, horizonY);
  if (sector.id === 2 || sector.id === 3) {
    skyGrad.addColorStop(0, pal.darkerBg);
    skyGrad.addColorStop(1, isLight ? pal.bg : pal.darkBg);
  } else {
    skyGrad.addColorStop(0, pal.darkerBg);
    skyGrad.addColorStop(1, pal.bg);
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, horizonY + 2);

  if (sector.id === 0) {
    drawNeonDuskBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal);
  } else if (sector.id === 1) {
    drawCanyonBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal);
  } else if (sector.id === 2) {
    drawOrbitalBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal);
  } else {
    drawMatrixBackdrop(ctx, viewW, cx, horizonY, shakeX, jetX, time, b, sector, pal);
  }
  ctx.globalAlpha = 1;
}

// =============================================================================
// BIOME-SPECIFIC GROUND & TUNNEL / CANYON WALL RENDERERS
// =============================================================================

function drawHorizonGlow(ctx, viewW, horizonY, color, isLight) {
  var hy = Math.round(horizonY);
  ctx.fillStyle = color;
  ctx.globalAlpha = isLight ? 0.16 : 0.22;
  ctx.fillRect(0, hy - 2, viewW, 5);
  ctx.globalAlpha = isLight ? 0.85 : 0.92;
  ctx.fillRect(0, hy, viewW, 1.5);
  ctx.globalAlpha = 1;
}

function drawCanyonWalls(ctx, viewW, horizonY, groundBot, vanishX, dist, b, sector, pal) {
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var isLight = !!pal.isLight;
  var groundH = Math.max(10, groundBot - horizonY);
  var ridges = b.canyonRidges;
  var ridgeCount = ridges.length;

  var baseSeg = Math.floor(dist);
  var frac = ((dist % 1) + 1) % 1;
  var slices = 10;

  for (var side = -1; side <= 1; side += 2) {
    var outerX = side < 0 ? -4 : (viewW + 4);
    var pts = [];

    for (var i = 0; i <= slices; i++) {
      var rawDepth = (i + (1 - frac)) / slices;
      var d = Mechanics.clamp(rawDepth, 0.02, 1.12);
      var d2 = d * d;
      var rIdx = (((baseSeg + slices - i) % ridgeCount) + ridgeCount) % ridgeCount;
      var seg = ridges[rIdx];
      var hMul = side < 0 ? seg.leftH : seg.rightH;
      var shelf = side < 0 ? seg.leftShelf : seg.rightShelf;
      var indent = side < 0 ? seg.indentL : seg.indentR;

      // Canyon floor widens in perspective from gorge mouth to viewport edges
      var corridorHalf = 22 + d2 * (viewW * 0.42) + indent * d2 * 28;
      var edgeX = vanishX + side * corridorHalf;
      var baseY = horizonY + groundH * Math.min(1.06, d2);
      var wallHeight = 10 + d2 * 84 * hMul;
      var topY = Math.max(Mechanics.TOP_BAR_H + 2, horizonY - wallHeight);
      var shelfY = topY + (baseY - topY) * shelf;
      var shelfX = edgeX + side * (6 + d2 * 26);

      pts.push({
        d: d,
        d2: d2,
        edgeX: edgeX,
        baseY: baseY,
        topY: topY,
        shelfX: shelfX,
        shelfY: shelfY
      });
    }

    // Solid stepped canyon cliff mass occluding far sides
    ctx.fillStyle = isLight ? pal.darkerBg : pal.darkerBg;
    ctx.globalAlpha = isLight ? 0.90 : 0.94;
    ctx.beginPath();
    ctx.moveTo(outerX, pts[0].topY);
    for (var p0 = 0; p0 < pts.length; p0++) {
      ctx.lineTo(pts[p0].edgeX, pts[p0].topY);
    }
    for (var p1 = pts.length - 1; p1 >= 0; p1--) {
      ctx.lineTo(pts[p1].edgeX, pts[p1].baseY);
    }
    ctx.lineTo(outerX, groundBot + 4);
    ctx.closePath();
    ctx.fill();

    // Inner stepped mesa terrace highlight band
    ctx.fillStyle = isLight ? pal.lightBg : pal.darkBg;
    ctx.globalAlpha = isLight ? 0.72 : 0.80;
    ctx.beginPath();
    ctx.moveTo(outerX, pts[0].shelfY);
    for (var s0 = 0; s0 < pts.length; s0++) {
      ctx.lineTo(pts[s0].shelfX, pts[s0].shelfY);
    }
    for (var s1 = pts.length - 1; s1 >= 0; s1--) {
      ctx.lineTo(pts[s1].edgeX, pts[s1].baseY);
    }
    ctx.lineTo(outerX, groundBot + 4);
    ctx.closePath();
    ctx.fill();

    // Converging horizontal geological strata lines along the cliff face
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    var strataRatios = [0.28, 0.56, 0.80];
    for (var sr = 0; sr < strataRatios.length; sr++) {
      ctx.globalAlpha = (isLight ? 0.36 : 0.38) + sr * 0.08;
      ctx.beginPath();
      for (var k = 0; k < pts.length; k++) {
        var sy = pts[k].topY + (pts[k].baseY - pts[k].topY) * strataRatios[sr];
        var sx = pts[k].edgeX + side * (sr * 4 * pts[k].d2);
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    // Vertical wireframe cliff ribs & stepped mesa ledges
    for (var v = 1; v < pts.length; v++) {
      var pt = pts[v];
      ctx.strokeStyle = gridCol;
      ctx.globalAlpha = (isLight ? 0.42 : 0.46) * (0.35 + pt.d * 0.65);
      ctx.lineWidth = Math.max(0.8, 1.3 * pt.d);
      ctx.beginPath();
      ctx.moveTo(pt.edgeX, pt.topY);
      ctx.lineTo(pt.edgeX, pt.baseY);
      // Ledge notch outward toward canyon wall top
      ctx.moveTo(pt.edgeX, pt.shelfY);
      ctx.lineTo(pt.shelfX, pt.shelfY);
      ctx.stroke();
    }

    // Crisp canyon rim top crest + floor corner edge
    ctx.strokeStyle = sunCol;
    ctx.globalAlpha = isLight ? 0.84 : 0.88;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var c0 = 0; c0 < pts.length; c0++) {
      if (c0 === 0) ctx.moveTo(pts[c0].edgeX, pts[c0].topY);
      else ctx.lineTo(pts[c0].edgeX, pts[c0].topY);
    }
    ctx.stroke();

    ctx.strokeStyle = isLight ? pal.fg : gridCol;
    ctx.globalAlpha = isLight ? 0.55 : 0.78;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (var c1 = 0; c1 < pts.length; c1++) {
      if (c1 === 0) ctx.moveTo(pts[c1].edgeX, pts[c1].baseY);
      else ctx.lineTo(pts[c1].edgeX, pts[c1].baseY);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawMatrixCeilingAndVortex(ctx, viewW, horizonY, groundBot, vanishX, zPhase, b, sector, pal) {
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var isLight = !!pal.isLight;
  var ceilTop = Mechanics.TOP_BAR_H;
  var ceilH = Math.max(10, horizonY - ceilTop);
  var groundH = Math.max(10, groundBot - horizonY);

  // Ceiling radiating perspective wireframe lines
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = 1;
  ctx.globalAlpha = isLight ? 0.34 : 0.38;
  for (var gx = -11; gx <= 11; gx++) {
    ctx.beginPath();
    ctx.moveTo(vanishX + gx * 7, horizonY);
    ctx.lineTo(vanishX + gx * 58, ceilTop);
    ctx.stroke();
  }

  // Scrolling exponential horizontal ceiling ribs + side tunnel stanchions
  var cLines = 10;
  for (var gz = 0; gz < cLines; gz++) {
    var depth = Math.max(0.06, (gz + (1 - zPhase)) / cLines);
    var d2 = depth * depth;
    var pyTop = horizonY - ceilH * d2;
    var pyBot = horizonY + groundH * d2;
    ctx.strokeStyle = gridCol;
    ctx.globalAlpha = (isLight ? 0.24 : 0.30) * (0.30 + depth * 0.70);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(pyTop) + 0.5);
    ctx.lineTo(viewW, Math.round(pyTop) + 0.5);
    ctx.stroke();

    // Vertical cyber-tunnel wall ribs locking ceiling to floor at left & right rails
    var railOff = 24 + d2 * (viewW * 0.36);
    ctx.strokeStyle = sunCol;
    ctx.globalAlpha = (isLight ? 0.22 : 0.28) * (0.25 + depth * 0.75);
    ctx.beginPath();
    ctx.moveTo(vanishX - railOff, pyTop);
    ctx.lineTo(vanishX - railOff, pyBot);
    ctx.moveTo(vanishX + railOff, pyTop);
    ctx.lineTo(vanishX + railOff, pyBot);
    ctx.stroke();
  }

  // Pulsing concentric Omarchy O-Maze Vortex around the vanishing point
  var rings = 6;
  var pulse = 0.85 + 0.15 * Math.sin(b.horizonPulse);
  for (var vr = 0; vr < rings; vr++) {
    var vd = ((vr + b.vortexPhase) % rings) / rings;
    var vd2 = vd * vd;
    var hw = (8 + vd2 * 84) * pulse;
    var hh = (5 + vd2 * 48) * pulse;
    var fade = Math.sin(vd * Math.PI);
    var notch = hw * 0.22;

    ctx.strokeStyle = (vr % 2 === 0) ? sunCol : gridCol;
    ctx.globalAlpha = fade * (isLight ? 0.62 : 0.72);
    ctx.lineWidth = Math.max(1, 1.8 * vd);

    if (vr % 2 === 0) {
      // O-Maze gate frame with horizontal doorway gaps
      ctx.beginPath();
      ctx.moveTo(vanishX - hw, horizonY - hh * 0.32);
      ctx.lineTo(vanishX - hw, horizonY - hh);
      ctx.lineTo(vanishX + hw, horizonY - hh);
      ctx.lineTo(vanishX + hw, horizonY - hh * 0.32);
      ctx.moveTo(vanishX + hw, horizonY + hh * 0.32);
      ctx.lineTo(vanishX + hw, horizonY + hh);
      ctx.lineTo(vanishX - hw, horizonY + hh);
      ctx.lineTo(vanishX - hw, horizonY + hh * 0.32);
      ctx.stroke();
    } else {
      // O-Maze gate frame with vertical doorway gaps
      ctx.beginPath();
      ctx.moveTo(vanishX - notch, horizonY - hh);
      ctx.lineTo(vanishX - hw, horizonY - hh);
      ctx.lineTo(vanishX - hw, horizonY + hh);
      ctx.lineTo(vanishX - notch, horizonY + hh);
      ctx.moveTo(vanishX + notch, horizonY - hh);
      ctx.lineTo(vanishX + hw, horizonY - hh);
      ctx.lineTo(vanishX + hw, horizonY + hh);
      ctx.lineTo(vanishX + notch, horizonY + hh);
      ctx.stroke();
    }
  }

  // Singularity core node
  ctx.fillStyle = sunCol;
  ctx.globalAlpha = isLight ? 0.72 : 0.85;
  ctx.beginPath();
  ctx.arc(vanishX, horizonY, 3 + Math.sin(b.horizonPulse) * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

// =============================================================================
// EXPORTED GROUND RENDERER
// =============================================================================

function renderBiomeGround(ctx, viewW, cx, horizonY, shakeX, state, pal) {
  var b = ensureBiome(state);
  var sector = getSector(state ? state.sectorIdx : 0);
  var jetX = (state && state.jet) ? state.jet.x : 0;
  var dist = (state && typeof state.dist === "number") ? state.dist : b.canyonScroll;
  var zPhase = ((dist % 1.0) + 1.0) % 1.0;
  var isLight = !!pal.isLight;

  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var accCol = Mechanics.palColor(pal, sector.accentCol);

  var groundBot = Mechanics.WORLD_HEIGHT - Mechanics.BOT_BAR_H;
  var groundH = Math.max(10, groundBot - horizonY);
  var vanishX = cx - jetX * 58 + shakeX;

  // Ground plane gradient
  var gndGrad = ctx.createLinearGradient(0, horizonY, 0, Mechanics.WORLD_HEIGHT);
  if (isLight) {
    gndGrad.addColorStop(0, pal.lightBg);
    gndGrad.addColorStop(1, pal.darkerBg);
  } else {
    gndGrad.addColorStop(0, pal.darkBg);
    gndGrad.addColorStop(1, pal.darkerBg);
  }
  ctx.fillStyle = gndGrad;
  ctx.fillRect(0, horizonY, viewW, Mechanics.WORLD_HEIGHT - horizonY);

  // Sector 0: Subtle synthwave center highway surface wash
  if (sector.id === 0) {
    ctx.fillStyle = gridCol;
    ctx.globalAlpha = isLight ? 0.08 : 0.07;
    ctx.beginPath();
    ctx.moveTo(vanishX - 9, horizonY);
    ctx.lineTo(vanishX + 9, horizonY);
    ctx.lineTo(vanishX + 66, groundBot);
    ctx.lineTo(vanishX - 66, groundBot);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Longitudinal radiating perspective lines
  var lineSpan = sector.id === 1 ? 6 : 11;
  for (var gx = -lineSpan; gx <= lineSpan; gx++) {
    var isShoulder = (sector.id === 0 && Math.abs(gx) === 1) ||
                     (sector.id === 1 && Math.abs(gx) === 2) ||
                     (sector.id === 2 && Math.abs(gx) === 2);
    ctx.strokeStyle = isShoulder ? (sector.id === 0 ? accCol : sunCol) : gridCol;
    ctx.lineWidth = isShoulder ? 1.35 : 1;
    ctx.globalAlpha = isShoulder
      ? (isLight ? 0.62 : 0.68)
      : (isLight ? 0.36 : 0.44);
    ctx.beginPath();
    ctx.moveTo(vanishX + gx * 7.5, horizonY);
    ctx.lineTo(vanishX + gx * 58, groundBot);
    ctx.stroke();
  }

  // Sector 1: Canyon floor center trench double rails
  if (sector.id === 1) {
    ctx.strokeStyle = sunCol;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = isLight ? 0.58 : 0.66;
    for (var tr = -1; tr <= 1; tr += 2) {
      ctx.beginPath();
      ctx.moveTo(vanishX + tr * 3.5, horizonY);
      ctx.lineTo(vanishX + tr * 24, groundBot);
      ctx.stroke();
    }
  }

  // Scrolling exponential perspective horizontal depth lines
  var hCount = 13;
  for (var gz = 0; gz < hCount; gz++) {
    var depth = Math.max(0.05, (gz + (1 - zPhase)) / hCount);
    var d2 = depth * depth;
    var py = horizonY + groundH * d2;
    var rPy = Math.round(py) + 0.5;

    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    ctx.globalAlpha = (isLight ? 0.30 : 0.36) * (0.28 + depth * 0.72);
    ctx.beginPath();
    ctx.moveTo(0, rPy);
    ctx.lineTo(viewW, rPy);
    ctx.stroke();

    // Biome-specific center highway / trench / orbital deck scrolling markers
    if (sector.id === 0 && (gz % 2 === 0)) {
      var dNext = Math.min(1.0, depth + 0.045);
      var py2 = horizonY + groundH * (dNext * dNext);
      ctx.strokeStyle = sunCol;
      ctx.globalAlpha = (isLight ? 0.55 : 0.62) * depth;
      ctx.lineWidth = Math.max(1, 2.0 * depth);
      ctx.beginPath();
      ctx.moveTo(vanishX, py);
      ctx.lineTo(vanishX, py2);
      ctx.stroke();
    } else if (sector.id === 1 && (gz % 2 === 0)) {
      // Trench center cross-ties
      var tw = 3.5 + d2 * 20.5;
      ctx.strokeStyle = accCol;
      ctx.globalAlpha = (isLight ? 0.45 : 0.55) * depth;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(vanishX - tw, rPy);
      ctx.lineTo(vanishX + tw, rPy);
      ctx.stroke();
    } else if (sector.id === 2 && (gz % 2 === 1)) {
      // Orbital deck lane guide chevrons
      var ow = 14 + d2 * 96;
      ctx.strokeStyle = sunCol;
      ctx.globalAlpha = (isLight ? 0.44 : 0.52) * depth;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(vanishX - ow, rPy);
      ctx.lineTo(vanishX - ow + 6 * depth, rPy);
      ctx.moveTo(vanishX + ow - 6 * depth, rPy);
      ctx.lineTo(vanishX + ow, rPy);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Horizon glow line (drawn before canyon foreground cliffs & matrix vortex)
  drawHorizonGlow(ctx, viewW, horizonY, sector.id === 1 ? sunCol : gridCol, isLight);

  if (sector.id === 1) {
    drawCanyonWalls(ctx, viewW, horizonY, groundBot, vanishX, dist, b, sector, pal);
  } else if (sector.id === 3) {
    drawMatrixCeilingAndVortex(ctx, viewW, horizonY, groundBot, vanishX, zPhase, b, sector, pal);
  }
  ctx.globalAlpha = 1;
}

// =============================================================================
// EXPORTED 3D ENVIRONMENTAL OBSTACLE RENDERER ("tower" & "arch")
// Supports canonical: renderObstacle(ctx, obj, cx, horizonY, shakeX, state, pal)
// Also tolerates pre-projected: renderObstacle(ctx, obj, p, cx, horizonY, shakeX, state, pal)
// =============================================================================

function renderObstacle(ctx, obj, arg3, arg4, arg5, arg6, arg7, arg8) {
  if (!obj || obj.alive === false) return;

  var p, cx, horizonY, shakeX, state, pal, customFade;
  if (typeof arg3 === "object" && arg3 !== null && typeof arg3.sx === "number") {
    p = arg3;
    if (typeof arg4 === "number" && typeof arg5 === "number") {
      cx = arg4;
      horizonY = arg5;
      shakeX = arg6 || 0;
      state = arg7;
      pal = arg8;
    } else if (typeof arg4 === "number") {
      customFade = arg4;
      state = arg5;
      pal = arg6;
      cx = null;
      horizonY = null;
      shakeX = 0;
    } else {
      state = arg4;
      pal = arg5;
      cx = null;
      horizonY = null;
      shakeX = 0;
    }
  } else {
    cx = arg3;
    horizonY = arg4;
    shakeX = arg5 || 0;
    state = arg6;
    pal = arg7;
    p = null;
  }

  if (!pal) return;
  var jet = (state && state.jet) ? state.jet : null;
  var time = (state && typeof state.time === "number") ? state.time : 0;
  var sector = getSector(state ? state.sectorIdx : 0);
  var isLight = !!pal.isLight;

  var proj = function (x, y, z) {
    if (typeof cx === "number" && typeof horizonY === "number") {
      return Mechanics.project3D(x, y, z, cx, horizonY, jet, shakeX);
    }
    var inv = p.sc * 120;
    return {
      sx: p.sx + (x - obj.x) * inv,
      sy: p.sy + (y - (obj.y || 0)) * inv,
      sc: p.sc
    };
  };

  var centerP = p || proj(obj.x, obj.y || 0, obj.z);
  var sc = centerP.sc;
  if (sc <= 0.01) return;

  var depthFade = (typeof customFade === "number")
    ? Mechanics.clamp(customFade, 0.1, 1.0)
    : Mechanics.clamp(1.18 - obj.z / 12.8, 0.26, 1.0);
  var gridCol = Mechanics.palColor(pal, sector.gridCol);
  var sunCol = Mechanics.palColor(pal, sector.sunCol);
  var warnCol = Mechanics.palColor(pal, "brightYellow");
  var dangerCol = Mechanics.palColor(pal, "brightRed");
  var towerCol = sector.id === 0
    ? Mechanics.palColor(pal, "brightMagenta")
    : gridCol;

  ctx.save();
  ctx.globalAlpha = depthFade;

  if (obj.kind === "tower") {
    // Tall neon wireframe monolith rising from ground plane (y = 0.70)
    var baseP = proj(obj.x, 0.70, obj.z);
    var topWorldY = (typeof obj.topY === "number") ? obj.topY : -0.16;
    var topP = proj(obj.x, topWorldY, obj.z);
    var tw = Math.max(4, (obj.width ? obj.width * 120 : 24) * sc);
    var th = Math.max(18 * sc, baseP.sy - topP.sy);
    var leftX = centerP.sx - tw * 0.5;
    var topY = baseP.sy - th;

    // Ground anchor pad
    ctx.fillStyle = towerCol;
    ctx.globalAlpha = depthFade * 0.34;
    ctx.fillRect(leftX - tw * 0.22, baseP.sy - 2 * sc, tw * 1.44, Math.max(2, 4 * sc));

    // Monolith body fill
    ctx.globalAlpha = depthFade * (isLight ? 0.90 : 0.94);
    ctx.fillStyle = isLight ? pal.bg : pal.darkerBg;
    ctx.fillRect(leftX, topY, tw, th);

    // Subtle 3D side bevel shading on inner half
    ctx.fillStyle = isLight ? pal.darkerBg : pal.darkBg;
    ctx.globalAlpha = depthFade * 0.55;
    ctx.fillRect(leftX + tw * 0.55, topY, tw * 0.45, th);

    // Glowing horizontal energy ribs pulsing up the shaft
    var ribCount = 6;
    var ribPulse = (time * 2.2) % 1.0;
    for (var r = 1; r <= ribCount; r++) {
      var frac = r / (ribCount + 1);
      var ry = baseP.sy - frac * th;
      var glow = 1 - Math.min(1, Math.abs(frac - ribPulse) * 3.2);
      ctx.fillStyle = glow > 0.45 ? sunCol : towerCol;
      ctx.globalAlpha = depthFade * (0.45 + glow * 0.50);
      ctx.fillRect(leftX + 1, ry, Math.max(1, tw - 2), Math.max(1, 2.2 * sc));
    }

    // Center vertical conduit spine
    ctx.strokeStyle = towerCol;
    ctx.globalAlpha = depthFade * 0.55;
    ctx.lineWidth = Math.max(0.8, 1.0 * sc);
    ctx.beginPath();
    ctx.moveTo(centerP.sx, topY + 2 * sc);
    ctx.lineTo(centerP.sx, baseP.sy);
    ctx.stroke();

    // Crisp outer neon wireframe border
    ctx.globalAlpha = depthFade;
    if (isLight) {
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = Math.max(1.4, 2.4 * sc);
      ctx.strokeRect(leftX, topY, tw, th);
    }
    ctx.strokeStyle = towerCol;
    ctx.lineWidth = Math.max(1.1, 1.8 * sc);
    ctx.strokeRect(leftX, topY, tw, th);

    // Top tapered antenna cap & pulsing warning beacon
    var capH = Math.max(3, 6 * sc);
    ctx.fillStyle = towerCol;
    ctx.beginPath();
    ctx.moveTo(leftX + tw * 0.15, topY);
    ctx.lineTo(centerP.sx, topY - capH);
    ctx.lineTo(leftX + tw * 0.85, topY);
    ctx.closePath();
    ctx.fill();

    var bPulse = 0.55 + 0.45 * Math.sin(time * 9.5 + obj.x * 5);
    var beaconY = topY - capH - Math.max(1.5, 2.5 * sc);
    var beaconR = Math.max(1.8, 3.6 * sc);
    ctx.fillStyle = dangerCol;
    ctx.globalAlpha = depthFade * (0.28 + bPulse * 0.30);
    ctx.beginPath();
    ctx.arc(centerP.sx, beaconY, beaconR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bPulse > 0.65 ? warnCol : dangerCol;
    ctx.globalAlpha = depthFade * 0.96;
    ctx.beginPath();
    ctx.arc(centerP.sx, beaconY, beaconR, 0, Math.PI * 2);
    ctx.fill();
  } else if (obj.kind === "arch") {
    // Overhead canyon/orbital gate beam: glowing dual pillars + bright warning crossbar to fly UNDER
    var clearWorldY = (typeof obj.clearY === "number")
      ? obj.clearY
      : ((typeof obj.y === "number") ? obj.y : -0.18);
    var halfSpan = (typeof obj.halfSpan === "number")
      ? obj.halfSpan
      : (typeof obj.halfW === "number" ? obj.halfW : (typeof obj.w === "number" ? obj.w * 0.5 : 0.72));
    var beamWorldH = (typeof obj.beamH === "number") ? obj.beamH : 0.22;

    var baseL = proj(obj.x - halfSpan, 0.70, obj.z);
    var baseR = proj(obj.x + halfSpan, 0.70, obj.z);
    var barBotP = proj(obj.x, clearWorldY, obj.z);
    var barTopP = proj(obj.x, clearWorldY - beamWorldH, obj.z);

    var pw = Math.max(3.5, 13 * sc);
    var barBotY = barBotP.sy;
    var barTopY = Math.min(barBotY - Math.max(5, 10 * sc), barTopP.sy);
    var barH = barBotY - barTopY;
    var spanLeft = baseL.sx - pw * 0.5;
    var spanRight = baseR.sx + pw * 0.5;
    var totalW = Math.max(pw * 2.5, spanRight - spanLeft);

    // Dual outer pillars rising from ground plane to top of arch
    var pillars = [baseL.sx - pw * 0.5, baseR.sx - pw * 0.5];
    for (var pi = 0; pi < 2; pi++) {
      var px = pillars[pi];
      var pillarH = Math.max(8, baseL.sy - barTopY);

      // Ground anchor pad
      ctx.fillStyle = gridCol;
      ctx.globalAlpha = depthFade * 0.32;
      ctx.fillRect(px - pw * 0.25, baseL.sy - 2 * sc, pw * 1.5, Math.max(2, 4 * sc));

      // Pillar body
      ctx.globalAlpha = depthFade * (isLight ? 0.88 : 0.94);
      ctx.fillStyle = isLight ? pal.bg : pal.darkerBg;
      ctx.fillRect(px, barTopY, pw, pillarH);

      // Structural horizontal rungs
      ctx.fillStyle = gridCol;
      ctx.globalAlpha = depthFade * 0.58;
      var rungs = 5;
      for (var rg = 1; rg <= rungs; rg++) {
        var rgy = barBotY + ((baseL.sy - barBotY) * rg) / (rungs + 1);
        ctx.fillRect(px + 1, rgy, Math.max(1, pw - 2), Math.max(1, 1.6 * sc));
      }

      // Pillar wireframe outline
      ctx.globalAlpha = depthFade;
      if (isLight) {
        ctx.strokeStyle = pal.fg;
        ctx.lineWidth = Math.max(1.3, 2.2 * sc);
        ctx.strokeRect(px, barTopY, pw, pillarH);
      }
      ctx.strokeStyle = gridCol;
      ctx.lineWidth = Math.max(1.0, 1.6 * sc);
      ctx.strokeRect(px, barTopY, pw, pillarH);
    }

    // Bright overhead warning crossbar
    ctx.globalAlpha = depthFade * (isLight ? 0.94 : 0.96);
    ctx.fillStyle = isLight ? pal.bg : pal.darkerBg;
    ctx.fillRect(spanLeft, barTopY, totalW, barH);

    // Diagonal warning hazard chevrons inside crossbar
    ctx.save();
    ctx.beginPath();
    ctx.rect(spanLeft + 1, barTopY + 1, Math.max(1, totalW - 2), Math.max(1, barH - 2));
    ctx.clip();

    var stripeGap = Math.max(6, 12 * sc);
    ctx.strokeStyle = warnCol;
    ctx.globalAlpha = depthFade * (isLight ? 0.78 : 0.84);
    ctx.lineWidth = Math.max(1.4, 3.0 * sc);
    ctx.beginPath();
    for (var sx = spanLeft - barH; sx < spanRight + barH; sx += stripeGap) {
      ctx.moveTo(sx, barBotY);
      ctx.lineTo(sx + barH * 0.85, barTopY);
    }
    ctx.stroke();
    ctx.restore();

    // Crossbar outer warning frame
    ctx.globalAlpha = depthFade;
    if (isLight) {
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = Math.max(1.6, 2.8 * sc);
      ctx.strokeRect(spanLeft, barTopY, totalW, barH);
    }
    ctx.strokeStyle = dangerCol;
    ctx.lineWidth = Math.max(1.2, 2.0 * sc);
    ctx.strokeRect(spanLeft, barTopY, totalW, barH);

    // Glowing safe-clearance underside guide strip + downward indicators
    var guideCol = Mechanics.palColor(pal, "brightCyan");
    ctx.fillStyle = guideCol;
    ctx.globalAlpha = depthFade * 0.90;
    ctx.fillRect(baseL.sx + pw * 0.5, barBotY, Math.max(2, baseR.sx - baseL.sx - pw), Math.max(1.2, 2.0 * sc));

    var midX = (baseL.sx + baseR.sx) * 0.5;
    var chevSz = Math.max(2.5, 5.5 * sc);
    ctx.strokeStyle = guideCol;
    ctx.lineWidth = Math.max(1.0, 1.5 * sc);
    ctx.beginPath();
    ctx.moveTo(midX - chevSz, barBotY + chevSz * 0.45);
    ctx.lineTo(midX, barBotY + chevSz * 1.15);
    ctx.lineTo(midX + chevSz, barBotY + chevSz * 0.45);
    ctx.stroke();

    // Twin pulsing corner warning beacons on top of outer pillars
    var archPulse = 0.5 + 0.5 * Math.sin(time * 8.0 + obj.z);
    var br = Math.max(1.6, 3.2 * sc);
    for (var bi = 0; bi < 2; bi++) {
      var bx = (bi === 0) ? baseL.sx : baseR.sx;
      var by = barTopY - br * 0.9;
      ctx.fillStyle = dangerCol;
      ctx.globalAlpha = depthFade * (0.24 + archPulse * 0.34);
      ctx.beginPath();
      ctx.arc(bx, by, br * 2.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = archPulse > 0.5 ? warnCol : dangerCol;
      ctx.globalAlpha = depthFade * 0.96;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
