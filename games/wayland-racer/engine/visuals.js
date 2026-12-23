.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND RACER 2.0 — 2.5D OutRun World, Biome Skylines, Tunnels & Sprites
// Pure theme-adaptive Canvas2D (zero hardcoded colors, no ellipse/roundRect,
// deterministic math only).
// =============================================================================

var FALLBACK_STARS = (function () {
  var list = [];
  for (var i = 0; i < 42; i++) {
    var h1 = (((i * 2654435761) >>> 0) % 1000) / 1000;
    var h2 = ((((i + 17) * 2246822519) >>> 0) % 1000) / 1000;
    var h3 = ((((i + 53) * 3266489917) >>> 0) % 1000) / 1000;
    list.push({
      x: h1,
      y: 0.06 + h2 * 0.84,
      size: h3 < 0.28 ? 2 : 1,
      phase: h3 * 6.28318
    });
  }
  return list;
})();

function hashInt(n) {
  var x = (n | 0) ^ 0x45d9f3b;
  x = Math.imul(x, 0x45d9f3b);
  x = (x ^ (x >>> 16)) >>> 0;
  return x;
}

function getBiome(stage, state) {
  if (stage) {
    if (stage.skylineStyle) return stage.skylineStyle;
    if (stage.biome) return stage.biome;
    if (stage.propStyle === "palm") return "coast";
    if (stage.propStyle === "pine") return "alpine";
    if (stage.propStyle === "lamp") return "city";
    if (stage.propStyle === "pylon") return "grid";
  }
  var idx = (state && state.stageIdx !== undefined) ? (((state.stageIdx % 4) + 4) % 4) : 0;
  if (idx === 1) return "alpine";
  if (idx === 2) return "city";
  if (idx === 3) return "grid";
  return "coast";
}

function drawQuad(ctx, x1, y1, w1, x2, y2, w2, color) {
  var yt = y2 - 0.15;
  var yb = y1 + 0.45;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - w1, yb);
  ctx.lineTo(x1 + w1, yb);
  ctx.lineTo(x2 + w2, yt);
  ctx.lineTo(x2 - w2, yt);
  ctx.closePath();
  ctx.fill();
}

function drawPolygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  var yt = y3 - 0.15;
  var yb = y1 + 0.45;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, yb);
  ctx.lineTo(x2, yb);
  ctx.lineTo(x3, yt);
  ctx.lineTo(x4, yt);
  ctx.closePath();
  ctx.fill();
}

function addQuadPath(ctx, x1, y1, w1, x2, y2, w2) {
  var yt = y2 - 0.15;
  var yb = y1 + 0.45;
  ctx.moveTo(x1 - w1, yb);
  ctx.lineTo(x1 + w1, yb);
  ctx.lineTo(x2 + w2, yt);
  ctx.lineTo(x2 - w2, yt);
  ctx.closePath();
}

function addPolyPath(ctx, x1, y1, x2, y2, x3, y3, x4, y4) {
  var yt = y3 - 0.15;
  var yb = y1 + 0.45;
  ctx.moveTo(x1, yb);
  ctx.lineTo(x2, yb);
  ctx.lineTo(x3, yt);
  ctx.lineTo(x4, yt);
  ctx.closePath();
}

function drawFreeQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

// =============================================================================
// 1. SKY, STARS, OMARCHY O-MAZE SUN & 4 DISTINCT BIOME SKYLINES
// =============================================================================
function drawSkyAndSun(ctx, viewW, cx, horizonY, shakeX, state, stage, pal, biome, stageAccent, sunColor, skyTint) {
  var topY = Mechanics.TOP_BAR_H;
  var skyOffset = state.skyOffset || 0;
  var now = state.time || 0;

  // Base sky gradient (theme-pure stops)
  var skyGrad = ctx.createLinearGradient(0, topY, 0, horizonY);
  skyGrad.addColorStop(0, pal.darkerBg);
  skyGrad.addColorStop(1, pal.bg);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, topY - 2, viewW, Math.max(2, horizonY - topY + 4));

  // Stage-tinted horizon glow band (uses pal.bg -> skyTint with globalAlpha)
  var glowH = 48;
  var glowGrad = ctx.createLinearGradient(0, horizonY - glowH, 0, horizonY + 2);
  glowGrad.addColorStop(0, pal.bg);
  glowGrad.addColorStop(1, skyTint);
  ctx.save();
  ctx.globalAlpha = pal.isLight ? 0.22 : 0.30;
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, horizonY - glowH, viewW, glowH + 2);

  // Subtle inner horizon bloom
  var bloomH = 18;
  var bloomGrad = ctx.createLinearGradient(0, horizonY - bloomH, 0, horizonY + 1);
  bloomGrad.addColorStop(0, pal.bg);
  bloomGrad.addColorStop(1, sunColor);
  ctx.globalAlpha = pal.isLight ? 0.14 : 0.18;
  ctx.fillStyle = bloomGrad;
  ctx.fillRect(0, horizonY - bloomH, viewW, bloomH + 1);
  ctx.restore();

  // Twinkling pixel stars
  if ((!pal.isLight && stage.showStars) || biome === "city" || state.stageIdx === 2) {
    var stars = (state.stars && state.stars.length > 0) ? state.stars : FALLBACK_STARS;
    var starSpan = Math.max(10, horizonY - topY - 8);
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      var sx = ((st.x * viewW - skyOffset * 0.18) % viewW + viewW) % viewW;
      var sy = topY + 3 + st.y * starSpan;
      var twinkle = 0.5 + 0.5 * Math.sin(now * 2.5 + (st.phase || s));
      ctx.globalAlpha = (pal.isLight ? 0.22 : 0.34) + 0.52 * twinkle;
      ctx.fillStyle = (s % 5 === 0) ? stageAccent : ((s % 9 === 0) ? pal.brightCyan : pal.fg);
      var rx = Math.round(sx);
      var ry = Math.round(sy);
      ctx.fillRect(rx, ry, st.size || 1, st.size || 1);
      if (s % 7 === 0 && twinkle > 0.78) {
        ctx.fillRect(rx - 1, ry, 3, 1);
        ctx.fillRect(rx, ry - 1, 1, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Giant glowing Omarchy O-Maze Sun on the horizon
  var sunSpan = viewW + 140;
  var sunShift = (((skyOffset * 0.25 + cx) % sunSpan) + sunSpan) % sunSpan - 70;
  var sunX = cx * 0.65 + sunShift * 0.35 + shakeX;
  var sunY = horizonY - 26;
  var sunR = 30;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, topY, viewW, Math.max(0, horizonY - topY));
  ctx.clip();

  // Soft outer & mid glow halos
  ctx.fillStyle = sunColor;
  ctx.globalAlpha = pal.isLight ? 0.18 : 0.16;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 47, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = pal.isLight ? 0.28 : 0.26;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 37, 0, Math.PI * 2);
  ctx.fill();

  // Main solar disc
  ctx.globalAlpha = pal.isLight ? 0.90 : 0.94;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Classic OutRun horizontal sunset slices (trimmed cleanly to circle chord width)
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.bg;
  var sliceOffsets = [7, 12, 17, 22, 26];
  var sliceHeights = [1.2, 1.5, 1.9, 2.3, 2.8];
  for (var sl = 0; sl < sliceOffsets.length; sl++) {
    var dy = sliceOffsets[sl];
    var chord = Math.sqrt(Math.max(0, sunR * sunR - dy * dy)) + 1.5;
    ctx.fillRect(Math.round(sunX - chord), Math.round(sunY + dy), Math.round(chord * 2), sliceHeights[sl]);
  }

  // Crisp Omarchy O-Maze core inside the sun
  var sunCoreCol = pal.isLight ? pal.brightFg : pal.darkerBg;
  var mx = Math.round(sunX);
  var my = Math.round(sunY - 3);
  ctx.strokeStyle = sunCoreCol;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(mx - 12, my - 12, 24, 24);
  ctx.strokeRect(mx - 6, my - 6, 12, 12);
  // Maze gate breaks (authentic O-Maze openings)
  ctx.fillStyle = sunColor;
  ctx.fillRect(mx - 2, my - 13, 4, 3);
  ctx.fillRect(mx - 2, my + 10, 4, 3);
  ctx.fillRect(mx - 7, my - 2, 3, 4);
  ctx.fillRect(mx + 4, my - 2, 3, 4);
  // Central pixel anchor
  ctx.fillStyle = sunCoreCol;
  ctx.fillRect(mx - 2, my - 2, 4, 4);
  ctx.restore();

  return sunX;
}

function drawCoastSkyline(ctx, viewW, horizonY, sunX, skyOffset, now, pal, stageAccent, sunColor) {
  var oceanH = 7;
  var landBaseY = horizonY - oceanH + 1;

  // Distant tropical islands with tiny palm silhouettes
  var farOff = skyOffset * 0.28;
  var islandStep = 140;
  var firstIsl = Math.floor(farOff / islandStep) - 1;
  var islCount = Math.ceil(viewW / islandStep) + 3;
  var farCol = pal.isLight ? pal.muted : pal.lightBg;

  ctx.save();
  ctx.globalAlpha = pal.isLight ? 0.42 : 0.56;
  ctx.fillStyle = farCol;
  for (var i = 0; i < islCount; i++) {
    var idx = firstIsl + i;
    var h = hashInt(idx * 31 + 7);
    if ((h & 3) === 0) continue;
    var ix = idx * islandStep - farOff + (h % 45);
    var iw = 28 + (h % 34);
    var ih = 7 + ((h >>> 4) % 9);

    ctx.beginPath();
    ctx.moveTo(ix - iw * 0.5, landBaseY);
    ctx.lineTo(ix - iw * 0.28, landBaseY - ih * 0.85);
    ctx.lineTo(ix, landBaseY - ih);
    ctx.lineTo(ix + iw * 0.30, landBaseY - ih * 0.78);
    ctx.lineTo(ix + iw * 0.5, landBaseY);
    ctx.closePath();
    ctx.fill();

    // Distant mini palm silhouette on island crest
    var px = Math.round(ix + ((h % 9) - 4));
    var py = Math.round(landBaseY - ih);
    ctx.fillRect(px, py - 6, 1.5, 6);
    ctx.fillRect(px - 3, py - 7, 7, 1.5);
    ctx.fillRect(px - 2, py - 8, 5, 1);
  }
  ctx.restore();

  // Rolling coastal headlands
  var nearOff = skyOffset * 0.62;
  var headCol = pal.isLight ? (pal.darkFg || pal.muted) : (pal.selection || pal.lightBg);
  ctx.save();
  ctx.fillStyle = headCol;
  ctx.globalAlpha = pal.isLight ? 0.52 : 0.82;
  ctx.beginPath();
  ctx.moveTo(0, landBaseY);
  var step = 10;
  for (var mx = 0; mx <= viewW + step; mx += step) {
    var smp = mx + nearOff;
    var wave = 4 + Math.max(0, Math.sin(smp * 0.014) * 14 + Math.cos(smp * 0.027) * 7 + Math.sin(smp * 0.006) * 5);
    ctx.lineTo(mx, Math.round(landBaseY - wave));
  }
  ctx.lineTo(viewW, landBaseY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Shimmering ocean horizon strip
  var waterY = Math.round(horizonY - oceanH);
  var waterGrad = ctx.createLinearGradient(0, waterY, 0, horizonY);
  waterGrad.addColorStop(0, pal.isLight ? pal.muted : pal.darkerBg);
  waterGrad.addColorStop(1, pal.cyan || pal.brightCyan);
  ctx.save();
  ctx.globalAlpha = pal.isLight ? 0.42 : 0.62;
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, waterY, viewW, oceanH);

  // Animated sun-reflection shimmer bars on ocean water
  ctx.fillStyle = sunColor;
  for (var r = 0; r < 4; r++) {
    var ry = waterY + 1 + r * 1.6;
    var shimmerW = Math.max(8, 46 - r * 8 + Math.sin(now * 5.2 + r * 2.1) * 5);
    var shimmerShift = Math.sin(now * 3.8 + r * 1.7) * 3;
    ctx.globalAlpha = (pal.isLight ? 0.55 : 0.72) - r * 0.12;
    ctx.fillRect(Math.round(sunX - shimmerW * 0.5 + shimmerShift), Math.round(ry), Math.round(shimmerW), 1);
  }
  // Distant ocean horizon glints
  ctx.fillStyle = stageAccent;
  ctx.globalAlpha = pal.isLight ? 0.30 : 0.42;
  for (var g = 0; g < 9; g++) {
    var gx = (((g * 67 - skyOffset * 0.40) % viewW) + viewW) % viewW;
    var gw = 8 + (g % 3) * 5;
    ctx.fillRect(Math.round(gx), waterY + 2 + (g % 3) * 2, gw, 1);
  }
  ctx.restore();
}

function drawAlpineSkyline(ctx, viewW, horizonY, skyOffset, pal, stageAccent) {
  var snowCol = pal.isLight ? pal.bg : pal.brightFg;
  var farBody = pal.isLight ? pal.muted : pal.lightBg;
  var nearBody = pal.isLight ? (pal.darkFg || pal.muted) : (pal.selection || pal.lightBg);

  // Layer 1: High jagged far alpine peaks + snow caps
  var farOff = skyOffset * 0.36;
  var farSpan = 52;
  var farStart = Math.floor(farOff / farSpan) - 1;
  var farCount = Math.ceil(viewW / farSpan) + 3;

  ctx.save();
  ctx.fillStyle = farBody;
  ctx.globalAlpha = pal.isLight ? 0.54 : 0.74;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  var farPeaks = [];
  for (var i = 0; i < farCount; i++) {
    var idx = farStart + i;
    var h = hashInt(idx * 73 + 11);
    var leftX = idx * farSpan - farOff;
    var peakX = leftX + farSpan * (0.34 + ((h & 31) / 31) * 0.32);
    var peakH = 22 + ((h >>> 5) % 24);
    var valleyH = 5 + ((h >>> 10) % 7);
    ctx.lineTo(leftX, Math.round(horizonY - valleyH));
    ctx.lineTo(peakX, Math.round(horizonY - peakH));
    farPeaks.push({ lx: leftX, px: peakX, rx: leftX + farSpan, h: peakH, vh: valleyH });
  }
  ctx.lineTo(viewW + farSpan, horizonY);
  ctx.closePath();
  ctx.fill();

  // Crisp snow-capped peak tips (pal.brightFg on dark themes, pal.bg on light themes)
  ctx.fillStyle = snowCol;
  ctx.globalAlpha = pal.isLight ? 0.85 : 0.90;
  for (var fp = 0; fp < farPeaks.length; fp++) {
    var pk = farPeaks[fp];
    if (pk.h < 25) continue;
    var capFrac = 0.34;
    var capY = Math.round(horizonY - pk.h * (1 - capFrac));
    var capLx = pk.px - (pk.px - pk.lx) * capFrac * 0.85;
    var capRx = pk.px + (pk.rx - pk.px) * capFrac * 0.85;
    ctx.beginPath();
    ctx.moveTo(pk.px, Math.round(horizonY - pk.h));
    ctx.lineTo(capRx, capY);
    ctx.lineTo(pk.px + (capRx - pk.px) * 0.32, capY - 2);
    ctx.lineTo(pk.px, capY + 1.5);
    ctx.lineTo(pk.px - (pk.px - capLx) * 0.35, capY - 1.5);
    ctx.lineTo(capLx, capY);
    ctx.closePath();
    ctx.fill();
  }

  // Layer 2: Closer sharp craggy ridge
  var nearOff = skyOffset * 0.84;
  var nearSpan = 38;
  var nearStart = Math.floor(nearOff / nearSpan) - 1;
  var nearCount = Math.ceil(viewW / nearSpan) + 3;

  ctx.fillStyle = nearBody;
  ctx.globalAlpha = pal.isLight ? 0.68 : 0.90;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  var nearPeaks = [];
  for (var j = 0; j < nearCount; j++) {
    var nIdx = nearStart + j;
    var nh = hashInt(nIdx * 109 + 29);
    var nlx = nIdx * nearSpan - nearOff;
    var npx = nlx + nearSpan * (0.28 + ((nh & 15) / 15) * 0.44);
    var nph = 12 + ((nh >>> 4) % 15);
    var nvh = 3 + ((nh >>> 9) % 5);
    ctx.lineTo(nlx, Math.round(horizonY - nvh));
    ctx.lineTo(npx, Math.round(horizonY - nph));
    nearPeaks.push({ lx: nlx, px: npx, rx: nlx + nearSpan, h: nph });
  }
  ctx.lineTo(viewW + nearSpan, horizonY);
  ctx.closePath();
  ctx.fill();

  // Sharp snow/rim highlights on nearer alpine tips
  ctx.fillStyle = snowCol;
  ctx.globalAlpha = pal.isLight ? 0.65 : 0.72;
  for (var np = 0; np < nearPeaks.length; np++) {
    var npk = nearPeaks[np];
    if (npk.h < 18) continue;
    var nCapY = Math.round(horizonY - npk.h * 0.72);
    ctx.beginPath();
    ctx.moveTo(npk.px, Math.round(horizonY - npk.h));
    ctx.lineTo(npk.px + (npk.rx - npk.px) * 0.24, nCapY);
    ctx.lineTo(npk.px - (npk.px - npk.lx) * 0.24, nCapY);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle alpine sunset ridge rim
  ctx.strokeStyle = stageAccent;
  ctx.globalAlpha = pal.isLight ? 0.30 : 0.35;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var r = 0; r < nearPeaks.length; r++) {
    var rpk = nearPeaks[r];
    if (r === 0) ctx.moveTo(rpk.lx, Math.round(horizonY - 4));
    ctx.lineTo(rpk.px, Math.round(horizonY - rpk.h));
    ctx.lineTo(rpk.rx, Math.round(horizonY - 4));
  }
  ctx.stroke();
  ctx.restore();
}

function drawCitySkyline(ctx, viewW, horizonY, skyOffset, now, pal, stageAccent) {
  var farBody = pal.isLight ? pal.muted : pal.lightBg;
  var nearBody = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;
  var winColors = [pal.brightCyan, pal.brightYellow, pal.brightMagenta, pal.brightFg];

  // Far megastructure silhouette layer
  var farOff = skyOffset * 0.32;
  var farSlot = 26;
  var farStart = Math.floor(farOff / farSlot) - 1;
  var farCount = Math.ceil(viewW / farSlot) + 3;

  ctx.save();
  ctx.fillStyle = farBody;
  ctx.globalAlpha = pal.isLight ? 0.45 : 0.58;
  for (var f = 0; f < farCount; f++) {
    var fIdx = farStart + f;
    var fh = hashInt(fIdx * 53 + 19);
    var fx = Math.round(fIdx * farSlot - farOff);
    var fw = 14 + (fh % 14);
    var fHeight = 16 + ((fh >>> 4) % 30);
    ctx.fillRect(fx, Math.round(horizonY - fHeight), fw, fHeight);
    if ((fh & 7) === 0) {
      ctx.fillRect(fx + Math.floor(fw * 0.45), Math.round(horizonY - fHeight - 7), 1.5, 7);
    }
  }

  // Foreground cyberpunk skyscraper city skyline
  var nearOff = skyOffset * 0.72;
  var slotW = 22;
  var startB = Math.floor(nearOff / slotW) - 1;
  var countB = Math.ceil(viewW / slotW) + 3;
  var rimCol = pal.brightCyan || stageAccent;

  for (var b = 0; b < countB; b++) {
    var bIdx = startB + b;
    var bh = hashInt(bIdx * 97 + 41);
    var bx = Math.round(bIdx * slotW - nearOff);
    var bw = 13 + (bh % 11);
    var bHeight = 14 + ((bh >>> 4) % 36);
    var topY = Math.round(horizonY - bHeight);

    // Main tower body
    ctx.globalAlpha = pal.isLight ? 0.86 : 0.96;
    ctx.fillStyle = nearBody;
    ctx.fillRect(bx, topY, bw, bHeight);

    // Optional stepped crown setback
    var crownTop = topY;
    if ((bh & 3) === 1 && bHeight > 22) {
      var cw = Math.max(6, bw - 6);
      var ch = 5 + ((bh >>> 8) % 5);
      crownTop = topY - ch;
      ctx.fillRect(bx + Math.floor((bw - cw) * 0.5), crownTop, cw, ch);
    }

    // Crisp neon skyscraper edge rim lighting
    ctx.globalAlpha = pal.isLight ? 0.55 : 0.65;
    ctx.fillStyle = (bIdx % 3 === 0) ? stageAccent : rimCol;
    ctx.fillRect(bx, topY, 1, bHeight);
    ctx.fillRect(bx, topY, bw, 1);

    // Deterministic glowing pixel window bands (crisp & fast!)
    var winCol = winColors[(bh >>> 12) & 3];
    var rows = Math.max(2, Math.floor((bHeight - 5) / 5));
    ctx.fillStyle = winCol;
    for (var wr = 0; wr < rows; wr++) {
      var rowBits = hashInt(bIdx * 31 + wr * 13 + 5);
      if ((rowBits & 3) === 0) continue;
      ctx.globalAlpha = ((rowBits >>> 2) & 1) ? 0.78 : 0.42;
      var padL = 2 + ((rowBits >>> 4) & 2);
      var padR = 2 + ((rowBits >>> 6) & 2);
      var bandW = bw - padL - padR;
      if (bandW > 2) ctx.fillRect(bx + padL, topY + 3 + wr * 5, bandW, 1.5);
    }

    // Tall rooftop spire + flashing red aircraft warning beacon!
    if (bHeight >= 30 || (bh & 7) === 3) {
      var spireX = bx + Math.floor(bw * 0.5);
      var spireH = 5 + ((bh >>> 14) % 7);
      var beaconY = crownTop - spireH;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = pal.isLight ? (pal.darkFg || pal.muted) : pal.muted;
      ctx.fillRect(spireX, beaconY, 1, spireH);

      var beaconPulse = Math.sin(now * 4.6 + bIdx * 1.9);
      if (beaconPulse > -0.15) {
        ctx.fillStyle = pal.brightRed;
        ctx.globalAlpha = 0.35 + 0.35 * Math.max(0, beaconPulse);
        ctx.beginPath();
        ctx.arc(spireX + 0.5, beaconY, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillRect(spireX - 0.5, beaconY - 0.5, 2, 2);
      }
    }
  }

  // Subtle bay reflection strip right along horizon base
  ctx.fillStyle = stageAccent;
  ctx.globalAlpha = pal.isLight ? 0.24 : 0.30;
  ctx.fillRect(0, Math.round(horizonY - 2), viewW, 2);
  ctx.restore();
}

function drawGridSkyline(ctx, viewW, horizonY, skyOffset, now, pal, stageAccent) {
  var mesaBody = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;
  var traceCol = stageAccent;
  var pulseCol = pal.brightCyan || pal.brightGreen;

  ctx.save();

  // Layer 1: Stepped neon circuit mesa towers
  var mesaOff = skyOffset * 0.46;
  var mesaSlot = 48;
  var mStart = Math.floor(mesaOff / mesaSlot) - 1;
  var mCount = Math.ceil(viewW / mesaSlot) + 3;

  for (var m = 0; m < mCount; m++) {
    var mIdx = mStart + m;
    var mh = hashInt(mIdx * 67 + 23);
    var mx = Math.round(mIdx * mesaSlot - mesaOff);
    var mw = 24 + (mh % 20);
    var mH = 14 + ((mh >>> 4) % 20);
    var topY = Math.round(horizonY - mH);

    // Lower terraced base
    ctx.globalAlpha = pal.isLight ? 0.72 : 0.92;
    ctx.fillStyle = mesaBody;
    ctx.fillRect(mx - 4, Math.round(horizonY - mH * 0.52), mw + 8, Math.round(mH * 0.52));
    // Upper mesa block
    ctx.fillRect(mx, topY, mw, mH);

    // Neon circuit outline & internal bus bars
    ctx.strokeStyle = traceCol;
    ctx.lineWidth = 1;
    ctx.globalAlpha = pal.isLight ? 0.72 : 0.85;
    ctx.strokeRect(mx, topY, mw, mH);

    ctx.fillStyle = (mIdx % 2 === 0) ? traceCol : pulseCol;
    ctx.globalAlpha = pal.isLight ? 0.52 : 0.65;
    ctx.fillRect(mx + 3, topY + 4, mw - 6, 1);
    if (mH > 20) {
      ctx.fillRect(mx + 5, topY + 9, mw - 10, 1);
      ctx.fillRect(mx + Math.floor(mw * 0.5), topY + 4, 1, mH - 6);
    }
  }

  // Layer 2: Tall vertical data spires rising from the glowing horizon rail
  var spireOff = skyOffset * 0.86;
  var spireSlot = 32;
  var sStart = Math.floor(spireOff / spireSlot) - 1;
  var sCount = Math.ceil(viewW / spireSlot) + 3;

  for (var s = 0; s < sCount; s++) {
    var sIdx = sStart + s;
    var sh = hashInt(sIdx * 131 + 7);
    if ((sh & 3) === 0) continue;
    var sx = Math.round(sIdx * spireSlot - spireOff + 10);
    var sw = 3 + (sh % 4);
    var sH = 18 + ((sh >>> 3) % 28);
    var sTop = Math.round(horizonY - sH);

    ctx.globalAlpha = pal.isLight ? 0.78 : 0.92;
    ctx.fillStyle = mesaBody;
    ctx.fillRect(sx, sTop, sw, sH);
    ctx.fillStyle = traceCol;
    ctx.globalAlpha = pal.isLight ? 0.70 : 0.82;
    ctx.fillRect(sx, sTop, 1, sH);
    ctx.fillRect(sx + sw - 1, sTop, 1, sH);
    // Needle tip
    ctx.fillRect(sx + Math.floor(sw * 0.5), sTop - 5, 1, 5);

    // Animated upward-scrolling data packet pulse
    var travel = ((now * 26 + sIdx * 17) % Math.max(8, sH - 2));
    var py = Math.round(horizonY - 2 - travel);
    ctx.fillStyle = pulseCol;
    ctx.globalAlpha = 0.95;
    ctx.fillRect(sx - 0.5, py, sw + 1, 2);
  }

  // Glowing horizon circuit rail
  ctx.fillStyle = pulseCol;
  ctx.globalAlpha = pal.isLight ? 0.70 : 0.88;
  ctx.fillRect(0, Math.round(horizonY - 3), viewW, 1);
  ctx.fillStyle = traceCol;
  ctx.globalAlpha = pal.isLight ? 0.80 : 0.95;
  ctx.fillRect(0, Math.round(horizonY - 1), viewW, 1.5);
  ctx.restore();
}

// =============================================================================
// 2. TUNNEL SHELL & NEON ARCHED RIB FRAMES (True 3D Vault Above Camera Eye)
// =============================================================================
var TUNNEL_HEIGHT = 1850; // World units above road (> CAMERA_HEIGHT=1000 so camera flies INSIDE!)

function drawTunnelSegment(ctx, pr, prevSeg, viewW, clipY, roadBottom, inTunnel, pal, stageAccent, state) {
  var topY = Mechanics.TOP_BAR_H;
  if (!pr.visible || clipY <= topY) return;

  var x1 = pr.drawX1, y1 = pr.drawY1, w1 = pr.drawW1;
  var x2 = pr.x2,     y2 = pr.y2,     w2 = pr.w2;
  var ceilY1 = pr.drawCeilY1;
  var ceilY2 = pr.ceilY2;

  var tw1 = w1 * 1.18;
  var tw2 = w2 * 1.18;
  var th1 = Math.max(4, y1 - ceilY1);
  var th2 = Math.max(2, y2 - ceilY2);

  // When inside the tunnel, seal outer concrete flanks cleanly to viewport edges so no sky leaks on sides!
  var leftOut1  = inTunnel ? Math.min(0, x1 - w1 * 1.56) : (x1 - w1 * 1.56);
  var leftOut2  = inTunnel ? Math.min(0, x2 - w2 * 1.56) : (x2 - w2 * 1.56);
  var rightOut1 = inTunnel ? Math.max(viewW, x1 + w1 * 1.56) : (x1 + w1 * 1.56);
  var rightOut2 = inTunnel ? Math.max(viewW, x2 + w2 * 1.56) : (x2 + w2 * 1.56);
  var roofY1 = inTunnel ? Math.min(topY, ceilY1 - th1 * 0.22) : (ceilY1 - th1 * 0.18);
  var roofY2 = inTunnel ? Math.min(topY, ceilY2 - th2 * 0.22) : (ceilY2 - th2 * 0.18);

  var band = Math.floor(pr.segIdx / Mechanics.RUMBLE_LENGTH) % 2;
  var wallDark = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;
  var wallAlt = pal.isLight ? pal.muted : pal.darkBg;
  var wallCol = (band === 0) ? wallDark : wallAlt;
  var ceilCol = (band === 0) ? wallDark : wallAlt;

  var maxClip = Math.min(clipY, roadBottom);
  var needClip = (y1 > maxClip) || (roofY1 < topY) || (ceilY1 < topY);
  if (needClip) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, topY, viewW, Math.max(0, maxClip - topY));
    ctx.clip();
  }

  // Left interior wall + sealed outer flank
  drawFreeQuad(ctx, x1 - tw1, y1, x2 - tw2, y2, x2 - tw2, ceilY2, x1 - tw1, ceilY1, wallCol);
  drawFreeQuad(ctx, leftOut1, y1, x1 - tw1, y1, x1 - tw1, roofY1, leftOut1, roofY1, wallDark);

  // Right interior wall + sealed outer flank
  drawFreeQuad(ctx, x1 + tw1, y1, x1 + tw1, ceilY1, x2 + tw2, ceilY2, x2 + tw2, y2, wallCol);
  drawFreeQuad(ctx, x1 + tw1, y1, rightOut1, y1, rightOut1, roofY1, x1 + tw1, roofY1, wallDark);

  // Interior tunnel ceiling quad (strictly ABOVE the hollow opening!)
  drawFreeQuad(ctx, x1 - tw1, ceilY1, x1 + tw1, ceilY1, x2 + tw2, ceilY2, x2 - tw2, ceilY2, ceilCol);
  if (inTunnel && ceilY1 > topY) {
    drawFreeQuad(ctx, leftOut1, topY, rightOut1, topY, rightOut1, ceilY1, leftOut1, ceilY1, wallDark);
  }

  // Horizontal neon safety rail stripes along both inner walls
  if (w1 >= 12) {
    var railY1 = y1 - th1 * 0.28;
    var railY2 = y2 - th2 * 0.28;
    var railH1 = Math.max(0.8, th1 * 0.036);
    var railH2 = Math.max(0.5, th2 * 0.036);
    var railCol = (band === 0) ? stageAccent : (pal.orange || pal.brightYellow);
    ctx.globalAlpha = 0.80;
    drawFreeQuad(ctx, x1 - tw1, railY1, x2 - tw2, railY2, x2 - tw2, railY2 - railH2, x1 - tw1, railY1 - railH1, railCol);
    drawFreeQuad(ctx, x1 + tw1, railY1, x1 + tw1, railY1 - railH1, x2 + tw2, railY2 - railH2, x2 + tw2, railY2, railCol);
  }

  // Overhead ceiling strip lights every 3 segments
  if (pr.segIdx % 3 === 0 && w1 >= 10) {
    var lw1 = tw1 * 0.20;
    var lw2 = tw2 * 0.20;
    ctx.globalAlpha = 0.88;
    drawFreeQuad(ctx,
      x1 - lw1, ceilY1 + th1 * 0.02,
      x1 + lw1, ceilY1 + th1 * 0.02,
      x2 + lw2, ceilY2 + th2 * 0.02,
      x2 - lw2, ceilY2 + th2 * 0.02,
      pal.brightCyan || stageAccent);
  }
  ctx.globalAlpha = 1;

  // Tunnel entrance portal facade (hollow frame around mouth — NEVER covers the road!)
  if (!prevSeg || !prevSeg.tunnel) {
    var sc = Math.min(2.2, w1 / 160);
    var ow1 = w1 * 1.56;
    drawFreeQuad(ctx, x1 - ow1, y1, x1 - tw1, y1, x1 - tw1, roofY1, x1 - ow1, roofY1, wallDark);
    drawFreeQuad(ctx, x1 + tw1, y1, x1 + ow1, y1, x1 + ow1, roofY1, x1 + tw1, roofY1, wallDark);
    drawFreeQuad(ctx, x1 - ow1, roofY1, x1 + ow1, roofY1, x1 + ow1, ceilY1, x1 - ow1, ceilY1, wallAlt);

    ctx.strokeStyle = pal.brightYellow || stageAccent;
    ctx.lineWidth = Math.max(1.2, 2.6 * sc);
    ctx.beginPath();
    ctx.moveTo(x1 - tw1, y1);
    ctx.lineTo(x1 - tw1, ceilY1 + th1 * 0.26);
    ctx.lineTo(x1 - tw1 * 0.72, ceilY1);
    ctx.lineTo(x1 + tw1 * 0.72, ceilY1);
    ctx.lineTo(x1 + tw1, ceilY1 + th1 * 0.26);
    ctx.lineTo(x1 + tw1, y1);
    ctx.stroke();
  }

  // Glowing chamfered neon tunnel rib arches every 6 segments!
  if (pr.segIdx % 6 === 0 && w1 >= 8) {
    var ribSc = Math.min(2.0, w1 / 160);
    var ribCol = ((Math.floor(pr.segIdx / 6) % 2) === 0) ? stageAccent : (pal.brightCyan || stageAccent);
    var pulse = 0.80 + 0.20 * Math.sin((state.time || 0) * 6 + pr.segIdx * 0.25);

    ctx.beginPath();
    ctx.moveTo(x1 - tw1, y1);
    ctx.lineTo(x1 - tw1, ceilY1 + th1 * 0.28);
    ctx.lineTo(x1 - tw1 * 0.72, ceilY1);
    ctx.lineTo(x1 + tw1 * 0.72, ceilY1);
    ctx.lineTo(x1 + tw1, ceilY1 + th1 * 0.28);
    ctx.lineTo(x1 + tw1, y1);

    ctx.strokeStyle = ribCol;
    ctx.globalAlpha = 0.92 * pulse;
    ctx.lineWidth = Math.max(1.1, 2.4 * ribSc);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (needClip) ctx.restore();
}

// =============================================================================
// 3. ROADSIDE SCENERY SPRITES & OVERHEAD GANTRIES
// =============================================================================
function drawRoadsideSprite(ctx, sp, x, y, roadW, sc, state, pal, stageAccent) {
  var now = state.time || 0;
  var darkStruct = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;

  if (sp.kind === "fork_sign") {
    // Overhead Split Route Gantry: "← SCENIC | EXPRESS →" with pulsing arrows!
    var fHalfSpan = roadW * 1.16;
    var fArchH = Math.max(8, 76 * sc);
    var fColW = Math.max(1.6, 6.5 * sc);
    var fBeamH = Math.max(3, 18 * sc);
    var fLeftX = x - fHalfSpan;
    var fRightX = x + fHalfSpan;
    var fTopY = y - fArchH;
    var arrowPulse = 0.55 + 0.45 * Math.sin(now * 9.0);
    var leftCol = pal.brightCyan || pal.brightGreen;
    var rightCol = pal.brightMagenta || pal.brightYellow;

    // Dual gantry pillars
    ctx.fillStyle = darkStruct;
    ctx.fillRect(fLeftX - fColW * 0.5, fTopY, fColW, fArchH);
    ctx.fillRect(fRightX - fColW * 0.5, fTopY, fColW, fArchH);

    // Glowing colored neon strips on pillars (cyan left, magenta right)
    ctx.fillStyle = leftCol;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(fLeftX - fColW * 0.2, fTopY, Math.max(1, fColW * 0.4), fArchH);
    ctx.fillStyle = rightCol;
    ctx.fillRect(fRightX - fColW * 0.2, fTopY, Math.max(1, fColW * 0.4), fArchH);

    // Overhead split gantry board
    ctx.globalAlpha = 0.96;
    var boardX = fLeftX - fColW * 0.5;
    var boardW = fHalfSpan * 2 + fColW;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(boardX, fTopY, boardW, fBeamH);

    // Dual-color top/bottom neon trim
    var trimH = Math.max(1, 1.8 * sc);
    ctx.fillStyle = leftCol;
    ctx.fillRect(boardX, fTopY, boardW * 0.5, trimH);
    ctx.fillRect(boardX, fTopY + fBeamH - trimH, boardW * 0.5, trimH);
    ctx.fillStyle = rightCol;
    ctx.fillRect(boardX + boardW * 0.5, fTopY, boardW * 0.5, trimH);
    ctx.fillRect(boardX + boardW * 0.5, fTopY + fBeamH - trimH, boardW * 0.5, trimH);

    // Center divider bar
    ctx.fillStyle = pal.brightYellow || pal.brightFg;
    ctx.fillRect(x - Math.max(0.8, 1.2 * sc), fTopY + trimH, Math.max(1.6, 2.4 * sc), fBeamH - trimH * 2);

    // Pulsing directional arrow beacons on gantry flanks
    if (fBeamH >= 4) {
      var arrS = Math.max(2.5, 5.5 * sc);
      var arrY = fTopY + fBeamH * 0.5;
      ctx.globalAlpha = arrowPulse;
      // Left arrow chevron
      var lx = boardX + arrS * 1.4;
      ctx.fillStyle = leftCol;
      ctx.beginPath();
      ctx.moveTo(lx - arrS, arrY);
      ctx.lineTo(lx + arrS * 0.4, arrY - arrS * 0.72);
      ctx.lineTo(lx + arrS * 0.4, arrY + arrS * 0.72);
      ctx.closePath();
      ctx.fill();
      // Right arrow chevron
      var rx = boardX + boardW - arrS * 1.4;
      ctx.fillStyle = rightCol;
      ctx.beginPath();
      ctx.moveTo(rx + arrS, arrY);
      ctx.lineTo(rx - arrS * 0.4, arrY - arrS * 0.72);
      ctx.lineTo(rx - arrS * 0.4, arrY + arrS * 0.72);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp gantry text: "← SCENIC | EXPRESS →"
    if (fBeamH >= 5.5) {
      var fontSize = Math.max(5, Math.round(7.8 * sc));
      ctx.globalAlpha = 1;
      ctx.font = "bold " + fontSize + "px monospace";
      ctx.textAlign = "center";
      var leftText = sp.leftLabel || "\u2190 SCENIC";
      var rightText = sp.rightLabel || "EXPRESS \u2192";
      ctx.fillStyle = leftCol;
      ctx.fillText(leftText, x - fHalfSpan * 0.48, fTopY + fBeamH * 0.70);
      ctx.fillStyle = rightCol;
      ctx.fillText(rightText, x + fHalfSpan * 0.48, fTopY + fBeamH * 0.70);
      ctx.textAlign = "left";
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "arch" || sp.kind === "checkpoint") {
    var isCP = sp.kind === "checkpoint";
    var halfSpan = roadW * 1.18;
    var archH = Math.max(6, (isCP ? 78 : 62) * sc);
    var colW = Math.max(1.5, (isCP ? 7 : 4.5) * sc);
    var beamH = Math.max(2, (isCP ? 15 : 6) * sc);
    var leftX = x - halfSpan;
    var rightX = x + halfSpan;
    var topY = y - archH;
    var pulse = 0.72 + 0.28 * Math.sin(now * (isCP ? 8 : 4));

    // Pillars
    ctx.fillStyle = darkStruct;
    ctx.fillRect(leftX - colW * 0.5, topY, colW, archH);
    ctx.fillRect(rightX - colW * 0.5, topY, colW, archH);

    // Glowing neon strips on pillars
    ctx.fillStyle = isCP ? pal.brightGreen : stageAccent;
    ctx.globalAlpha = pulse;
    ctx.fillRect(leftX - colW * 0.18, topY, Math.max(1, colW * 0.36), archH);
    ctx.fillRect(rightX - colW * 0.18, topY, Math.max(1, colW * 0.36), archH);

    // Overhead gantry beam
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(leftX - colW * 0.5, topY, halfSpan * 2 + colW, beamH);
    ctx.strokeStyle = isCP ? pal.brightYellow : stageAccent;
    ctx.lineWidth = Math.max(1, 1.8 * sc);
    ctx.strokeRect(leftX - colW * 0.5, topY, halfSpan * 2 + colW, beamH);

    // Top beacons on checkpoint gantry
    if (isCP) {
      var bSize = Math.max(1.5, 3.5 * sc);
      ctx.fillStyle = (Math.floor(now * 8) % 2 === 0) ? pal.brightGreen : pal.brightYellow;
      ctx.fillRect(leftX - bSize * 0.5, topY - bSize, bSize, bSize);
      ctx.fillRect(rightX - bSize * 0.5, topY - bSize, bSize, bSize);
    }

    if (isCP && beamH >= 5) {
      ctx.font = "bold " + Math.max(5, Math.round(8.2 * sc)) + "px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.brightYellow;
      ctx.fillText("CHECKPOINT", x, topY + beamH * 0.74);
      ctx.textAlign = "left";
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "palm") {
    // Curved synthwave neon palm silhouette (batched fronds for locked 60fps!)
    var h = 76 * sc;
    var trunkW = Math.max(1.6, 6.0 * sc);
    var bend = (sp.side < 0 ? 1 : -1) * 11 * sc;
    var steps = sc < 0.35 ? 3 : 4;

    ctx.strokeStyle = darkStruct;
    ctx.lineWidth = trunkW;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (var t = 1; t <= steps; t++) {
      var u = t / steps;
      ctx.lineTo(x + bend * (1.2 * u - 0.2 * u * u), y - h * (1.1 * u - 0.1 * u * u));
    }
    ctx.stroke();

    var palmNeon = (sp.tint === 0) ? pal.brightMagenta : pal.brightCyan;
    if (sc >= 0.22) {
      var rimOff = (sp.side < 0 ? 1 : -1) * trunkW * 0.3;
      ctx.strokeStyle = palmNeon;
      ctx.lineWidth = Math.max(1.0, 1.8 * sc);
      ctx.beginPath();
      ctx.moveTo(x + rimOff, y);
      for (var t2 = 1; t2 <= steps; t2++) {
        var u2 = t2 / steps;
        ctx.lineTo(x + rimOff + bend * (1.2 * u2 - 0.2 * u2 * u2), y - h * (1.1 * u2 - 0.1 * u2 * u2));
      }
      ctx.stroke();
    }

    // Batched drooping palm fronds (single fill call per palm!)
    var crownX = x + bend;
    var crownY = y - h;
    ctx.fillStyle = pal.isLight ? darkStruct : palmNeon;
    var frondAngles = [-2.75, -2.15, -1.45, -0.75, -0.05, 0.52, 1.02];
    ctx.beginPath();
    for (var f = 0; f < frondAngles.length; f++) {
      var a = frondAngles[f];
      var fl = (25 + (f % 2) * 7) * sc;
      ctx.moveTo(crownX, crownY);
      ctx.lineTo(crownX + Math.cos(a) * fl, crownY + Math.sin(a) * fl * 0.62 + 6 * sc);
      ctx.lineTo(crownX + Math.cos(a + 0.28) * fl * 0.68, crownY + Math.sin(a + 0.28) * fl * 0.48 + 4 * sc);
      ctx.closePath();
    }
    ctx.fill();
    return;
  }

  if (sp.kind === "pine") {
    // 3-tier pixel alpine pine (batched lower tiers for fast 60fps)
    var ph = 54 * sc;
    var pw = 25 * sc;
    ctx.fillStyle = darkStruct;
    ctx.fillRect(x - 2 * sc, y - ph * 0.28, 4 * sc, ph * 0.28);
    ctx.beginPath();
    for (var tier = 0; tier < 2; tier++) {
      var ty = y - ph * (0.24 + tier * 0.24);
      var tw = pw * (1.0 - tier * 0.24);
      ctx.moveTo(x, ty - ph * 0.32);
      ctx.lineTo(x + tw * 0.5, ty);
      ctx.lineTo(x - tw * 0.5, ty);
      ctx.closePath();
    }
    ctx.fillStyle = pal.isLight ? darkStruct : pal.darkerBg;
    ctx.fill();
    if (sc >= 0.22) {
      ctx.strokeStyle = pal.brightYellow;
      ctx.lineWidth = Math.max(0.7, 1.0 * sc);
      ctx.stroke();
    }
    var ty2 = y - ph * 0.72;
    var tw2 = pw * 0.52;
    ctx.beginPath();
    ctx.moveTo(x, ty2 - ph * 0.32);
    ctx.lineTo(x + tw2 * 0.5, ty2);
    ctx.lineTo(x - tw2 * 0.5, ty2);
    ctx.closePath();
    ctx.fillStyle = pal.isLight ? darkStruct : (pal.orange || pal.brightYellow);
    ctx.fill();
    return;
  }

  if (sp.kind === "lamp") {
    // Tokyo Bay glowing streetlamp
    var lh = 58 * sc;
    var armDir = sp.side < 0 ? 1 : -1;
    ctx.fillStyle = pal.isLight ? darkStruct : pal.muted;
    ctx.fillRect(x - 1.5 * sc, y - lh, Math.max(1.2, 3 * sc), lh);
    ctx.fillRect(x, y - lh, armDir * 15 * sc, Math.max(1.2, 2.6 * sc));
    var lampCol = (sp.tint === 0) ? pal.brightCyan : pal.brightMagenta;
    ctx.fillStyle = lampCol;
    ctx.fillRect(x + armDir * 11 * sc - 2 * sc, y - lh + 1.5 * sc, 5 * sc, 3 * sc);
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(x + armDir * 13 * sc, y - lh + 3 * sc, 7.5 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "pylon") {
    // Overclock glowing circuit pylon
    var pyh = 56 * sc;
    var pyw = 10.5 * sc;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - pyw * 0.5, y - pyh, pyw, pyh);
    ctx.strokeStyle = pal.brightGreen;
    ctx.lineWidth = Math.max(0.8, 1.4 * sc);
    ctx.strokeRect(x - pyw * 0.5, y - pyh, pyw, pyh);
    var pBlink = 0.65 + 0.35 * Math.sin(now * 7 + (sp.tint || 0) * 2.5);
    ctx.globalAlpha = pBlink;
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(x - pyw * 0.24, y - pyh + 4 * sc, pyw * 0.48, 5 * sc);
    ctx.fillRect(x - pyw * 0.24, y - pyh * 0.52, pyw * 0.48, 5 * sc);
    ctx.fillStyle = pal.brightGreen;
    ctx.fillRect(x - pyw * 0.14, y - pyh * 0.24, pyw * 0.28, 4 * sc);
    ctx.globalAlpha = 1;
    return;
  }

  if (sp.kind === "chevron") {
    // Curve warning sign
    var ch = 23 * sc;
    var cw = 13.5 * sc;
    ctx.fillStyle = darkStruct;
    ctx.fillRect(x - 1.5 * sc, y - ch * 0.4, 3 * sc, ch * 0.4);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - cw * 0.5, y - ch, cw, ch * 0.62);
    ctx.fillStyle = darkStruct;
    ctx.beginPath();
    if (sp.dir > 0) {
      ctx.moveTo(x - cw * 0.22, y - ch * 0.90);
      ctx.lineTo(x + cw * 0.30, y - ch * 0.69);
      ctx.lineTo(x - cw * 0.22, y - ch * 0.48);
    } else {
      ctx.moveTo(x + cw * 0.22, y - ch * 0.90);
      ctx.lineTo(x - cw * 0.30, y - ch * 0.69);
      ctx.lineTo(x + cw * 0.22, y - ch * 0.48);
    }
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (sp.kind === "sign") {
    // Milestone boards: OMARCHY, HYPR, 60FPS, WAYLAND
    var bw = 44 * sc;
    var bh = 16.5 * sc;
    var postH = 26 * sc;
    var bx = x - bw * 0.5;
    var by = y - postH - bh;
    ctx.fillStyle = pal.isLight ? darkStruct : pal.muted;
    ctx.fillRect(x - bw * 0.32, y - postH, Math.max(1, 2.5 * sc), postH);
    ctx.fillRect(x + bw * 0.32 - 2.5 * sc, y - postH, Math.max(1, 2.5 * sc), postH);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = stageAccent;
    ctx.lineWidth = Math.max(1, 1.5 * sc);
    ctx.strokeRect(bx, by, bw, bh);
    if (bh >= 6) {
      ctx.font = "bold " + Math.max(5, Math.round(7.5 * sc)) + "px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.brightFg;
      ctx.fillText(sp.label || "OMARCHY", x, by + bh * 0.72);
      ctx.textAlign = "left";
    }
  }
}

// =============================================================================
// 4. TRAFFIC VEHICLES (4 PIXEL-ART SILHOUETTES + BLINKERS + SLIPSTREAM GLOW)
// =============================================================================
function drawTrafficCar(ctx, x, y, sc, car, state, pal) {
  var style = ((car.style || 0) % 4 + 4) % 4;
  var col = Mechanics.palColor(pal, car.colorKey || "brightCyan");
  var outline = pal.isLight ? pal.brightFg : pal.darkerBg;
  var tireCol = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;
  var now = state.time || 0;

  var w = 44 * sc;
  var h = 24 * sc;
  if (style === 1) { w = 48 * sc; h = 21 * sc; }       // Sport: wide & low
  else if (style === 2) { w = 42 * sc; h = 32 * sc; }  // Van: tall boxy
  else if (style === 3) { w = 48 * sc; h = 26 * sc; }  // Cybertruck: wide angular

  // Ground shadow (theme-pure pal.darkerBg + globalAlpha 0.38)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.38;
  ctx.fillRect(x - w * 0.56, y - 3 * sc, w * 1.12, 4 * sc);
  ctx.globalAlpha = 1;

  // Slipstream draft glow off spoiler if player is actively drafting this car!
  if (state.draftTarget === car && (state.slipstream || 0) > 0.25) {
    var slipRatio = Mechanics.clamp((state.slipstream - 0.25) / 0.75, 0.2, 1.0);
    var wave = Math.sin(now * 20) * 2.0 * sc;
    ctx.save();
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = Math.max(1.0, 1.8 * sc);
    ctx.globalAlpha = 0.32 + 0.42 * slipRatio;
    var draftY = y - h * 0.66;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.46, draftY);
    ctx.lineTo(x - w * 0.62, draftY + 6 * sc + wave);
    ctx.lineTo(x - w * 0.52, draftY + 13 * sc);
    ctx.moveTo(x + w * 0.46, draftY);
    ctx.lineTo(x + w * 0.62, draftY + 6 * sc - wave);
    ctx.lineTo(x + w * 0.52, draftY + 13 * sc);
    ctx.stroke();

    // Soft cyan spoiler wake aura
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.16 + 0.18 * slipRatio;
    ctx.fillRect(x - w * 0.46, draftY - 2 * sc, w * 0.92, 4 * sc);
    ctx.restore();
  }

  // Rear tires
  ctx.fillStyle = tireCol;
  var tireW = (style === 1 || style === 3) ? w * 0.23 : w * 0.20;
  ctx.fillRect(x - w * 0.49, y - h * 0.34, tireW, h * 0.35);
  ctx.fillRect(x + w * 0.49 - tireW, y - h * 0.34, tireW, h * 0.35);

  if (style === 0) {
    // 0: COUPE — classic OutRun rear profile
    ctx.fillStyle = col;
    ctx.fillRect(x - w * 0.46, y - h * 0.62, w * 0.92, h * 0.44);
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.8, 1.2 * sc);
    ctx.strokeRect(x - w * 0.46, y - h * 0.62, w * 0.92, h * 0.44);

    // Cabin & tinted rear glass
    ctx.fillStyle = col;
    ctx.fillRect(x - w * 0.32, y - h * 0.98, w * 0.64, h * 0.38);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - w * 0.25, y - h * 0.90, w * 0.50, h * 0.24);
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(x - w * 0.20, y - h * 0.87, w * 0.16, h * 0.08);
    ctx.globalAlpha = 1;

    // Rear spoiler
    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(x - w * 0.42, y - h * 0.66, w * 0.84, Math.max(1, 2.0 * sc));

    // Taillights & plate
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - w * 0.40, y - h * 0.48, w * 0.18, h * 0.14);
    ctx.fillRect(x + w * 0.22, y - h * 0.48, w * 0.18, h * 0.14);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - w * 0.09, y - h * 0.40, w * 0.18, h * 0.12);
  } else if (style === 1) {
    // 1: SPORT — wide low supercar with tall twin-strut wing & louvered rear deck
    ctx.fillStyle = col;
    ctx.fillRect(x - w * 0.48, y - h * 0.58, w * 0.96, h * 0.40);
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.8, 1.2 * sc);
    ctx.strokeRect(x - w * 0.48, y - h * 0.58, w * 0.96, h * 0.40);

    // Low sloped fastback cabin
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.36, y - h * 0.58);
    ctx.lineTo(x - w * 0.25, y - h * 0.96);
    ctx.lineTo(x + w * 0.25, y - h * 0.96);
    ctx.lineTo(x + w * 0.36, y - h * 0.58);
    ctx.closePath();
    ctx.fill();
    // Tinted louvered rear glass
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - w * 0.22, y - h * 0.88, w * 0.44, h * 0.26);
    ctx.fillStyle = pal.muted;
    ctx.fillRect(x - w * 0.20, y - h * 0.80, w * 0.40, Math.max(0.6, 1.0 * sc));
    ctx.fillRect(x - w * 0.20, y - h * 0.72, w * 0.40, Math.max(0.6, 1.0 * sc));

    // Twin wing struts + wide spoiler blade
    ctx.fillStyle = tireCol;
    ctx.fillRect(x - w * 0.34, y - h * 0.76, w * 0.06, h * 0.18);
    ctx.fillRect(x + w * 0.28, y - h * 0.76, w * 0.06, h * 0.18);
    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(x - w * 0.47, y - h * 0.80, w * 0.94, Math.max(1.2, 2.3 * sc));

    // Recessed dark tail fascia + dual quad taillights
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - w * 0.42, y - h * 0.48, w * 0.84, h * 0.16);
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - w * 0.39, y - h * 0.46, w * 0.22, h * 0.12);
    ctx.fillRect(x + w * 0.17, y - h * 0.46, w * 0.22, h * 0.12);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - w * 0.08, y - h * 0.44, w * 0.16, h * 0.09);
  } else if (style === 2) {
    // 2: VAN — tall synthwave box van with roof rack & vertical tail lamps
    ctx.fillStyle = col;
    ctx.fillRect(x - w * 0.45, y - h * 0.96, w * 0.90, h * 0.78);
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.8, 1.2 * sc);
    ctx.strokeRect(x - w * 0.45, y - h * 0.96, w * 0.90, h * 0.78);

    // Rooftop rack bar
    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(x - w * 0.38, y - h * 1.02, w * 0.76, Math.max(1, 1.8 * sc));

    // Large high tinted rear glass
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - w * 0.36, y - h * 0.88, w * 0.72, h * 0.30);
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.20;
    ctx.fillRect(x - w * 0.32, y - h * 0.84, w * 0.20, h * 0.10);
    ctx.globalAlpha = 1;

    // Rear bumper strip
    ctx.fillStyle = tireCol;
    ctx.fillRect(x - w * 0.47, y - h * 0.28, w * 0.94, h * 0.12);

    // Vertical stacked taillights & plate
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - w * 0.41, y - h * 0.56, w * 0.12, h * 0.24);
    ctx.fillRect(x + w * 0.29, y - h * 0.56, w * 0.12, h * 0.24);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - w * 0.10, y - h * 0.42, w * 0.20, h * 0.11);
  } else {
    // 3: CYBERTRUCK — angular trapezoidal steel wedge + full-width LED tailbar
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.48, y - h * 0.20);
    ctx.lineTo(x - w * 0.45, y - h * 0.64);
    ctx.lineTo(x - w * 0.30, y - h * 0.98);
    ctx.lineTo(x + w * 0.30, y - h * 0.98);
    ctx.lineTo(x + w * 0.45, y - h * 0.64);
    ctx.lineTo(x + w * 0.48, y - h * 0.20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(0.8, 1.3 * sc);
    ctx.stroke();

    // Angular dark tonneau / rear window slot
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.36, y - h * 0.66);
    ctx.lineTo(x - w * 0.26, y - h * 0.92);
    ctx.lineTo(x + w * 0.26, y - h * 0.92);
    ctx.lineTo(x + w * 0.36, y - h * 0.66);
    ctx.closePath();
    ctx.fill();

    // Full-width laser-red LED tailbar
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - w * 0.43, y - h * 0.56, w * 0.86, Math.max(1.4, h * 0.11));

    // Heavy rear bumper + plate
    ctx.fillStyle = tireCol;
    ctx.fillRect(x - w * 0.48, y - h * 0.28, w * 0.96, h * 0.11);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - w * 0.09, y - h * 0.40, w * 0.18, h * 0.10);
  }

  // Flashing amber turn-signal blinkers when car.signalTimer > 0 or car.changing!
  if ((car.signalTimer && car.signalTimer > 0) || car.changing) {
    var blinkOn = Math.floor(now * 10) % 2 === 0;
    if (blinkOn) {
      var sigDir = 0;
      if (car.signalDir) {
        sigDir = car.signalDir;
      } else if (car.targetX !== undefined && Math.abs(car.targetX - car.x) > 0.02) {
        sigDir = car.targetX > car.x ? 1 : -1;
      } else if (car.targetLaneIdx !== undefined && car.laneIdx !== undefined && car.targetLaneIdx !== car.laneIdx) {
        sigDir = car.targetLaneIdx > car.laneIdx ? 1 : -1;
      }

      var amber = pal.orange || pal.brightYellow;
      var sigY = y - h * 0.46;
      var sigW = Math.max(2, w * 0.13);
      var sigH = Math.max(2, h * 0.14);

      if (sigDir <= 0) {
        var lx = x - w * 0.47;
        ctx.fillStyle = amber;
        ctx.globalAlpha = 0.40;
        ctx.beginPath();
        ctx.arc(lx + sigW * 0.5, sigY + sigH * 0.5, Math.max(3, 5.5 * sc), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillRect(lx, sigY, sigW, sigH);
      }
      if (sigDir >= 0) {
        var rx = x + w * 0.47 - sigW;
        ctx.fillStyle = amber;
        ctx.globalAlpha = 0.40;
        ctx.beginPath();
        ctx.arc(rx + sigW * 0.5, sigY + sigH * 0.5, Math.max(3, 5.5 * sc), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillRect(rx, sigY, sigW, sigH);
      }
    }
  }
}

// =============================================================================
// 5. NAMED STREET RIVAL BOSS (TWIN-WING RACER + BOUNCING "▼ RIVAL" TAG)
// =============================================================================
function drawRivalBoss(ctx, x, y, sc, rival, state, pal) {
  var now = state.time || 0;
  var w = 52 * sc;
  var h = 25 * sc;
  var bodyCol = Mechanics.palColor(pal, rival.colorKey || "brightMagenta");
  var glowCol = Mechanics.palColor(pal, rival.accentKey || rival.glowKey || "brightCyan");
  var outline = pal.isLight ? pal.brightFg : pal.darkerBg;
  var tireCol = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;

  // Ground contact shadow
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.42;
  ctx.fillRect(x - w * 0.58, y - 3 * sc, w * 1.16, 4.5 * sc);

  // Pulsing neon underglow beneath chassis
  ctx.fillStyle = glowCol;
  ctx.globalAlpha = 0.34 + 0.16 * Math.sin(now * 10);
  ctx.fillRect(x - w * 0.52, y - 2.6 * sc, w * 1.04, 3.2 * sc);
  ctx.globalAlpha = 1;

  // Wide rear racing slicks
  ctx.fillStyle = tireCol;
  ctx.fillRect(x - w * 0.50, y - h * 0.38, w * 0.24, h * 0.38);
  ctx.fillRect(x + w * 0.26, y - h * 0.38, w * 0.24, h * 0.38);

  // Sculpted widebody lower chassis
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.50, y - h * 0.22);
  ctx.lineTo(x - w * 0.46, y - h * 0.62);
  ctx.lineTo(x + w * 0.46, y - h * 0.62);
  ctx.lineTo(x + w * 0.50, y - h * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(0.8, 1.3 * sc);
  ctx.stroke();

  // Rear diffuser & quad glowing exhausts
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(x - w * 0.30, y - h * 0.30, w * 0.60, h * 0.14);
  var flameFlicker = 0.7 + 0.3 * Math.sin(now * 34);
  ctx.fillStyle = pal.brightCyan;
  ctx.globalAlpha = flameFlicker;
  ctx.fillRect(x - w * 0.22, y - h * 0.26, w * 0.08, h * 0.08);
  ctx.fillRect(x + w * 0.14, y - h * 0.26, w * 0.08, h * 0.08);
  ctx.globalAlpha = 1;

  // Swept aerodynamic canopy + twin racing stripes
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.34, y - h * 0.60);
  ctx.lineTo(x - w * 0.22, y - h * 0.96);
  ctx.lineTo(x + w * 0.22, y - h * 0.96);
  ctx.lineTo(x + w * 0.34, y - h * 0.60);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(x - w * 0.20, y - h * 0.88, w * 0.40, h * 0.24);
  // Twin bright racing stripes
  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(x - w * 0.07, y - h * 0.95, w * 0.04, h * 0.56);
  ctx.fillRect(x + w * 0.03, y - h * 0.95, w * 0.04, h * 0.56);

  // Sleek Twin-Wing Racing Spoiler (lower deck + high-mount split wing + endplates)
  ctx.fillStyle = tireCol;
  ctx.fillRect(x - w * 0.36, y - h * 0.90, w * 0.06, h * 0.30);
  ctx.fillRect(x + w * 0.30, y - h * 0.90, w * 0.06, h * 0.30);
  // Lower wing plane
  ctx.fillStyle = glowCol;
  ctx.fillRect(x - w * 0.46, y - h * 0.74, w * 0.92, Math.max(1.0, 1.8 * sc));
  // Upper high-mount wing plane
  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(x - w * 0.52, y - h * 0.92, w * 1.04, Math.max(1.3, 2.5 * sc));
  // Wing endplates
  ctx.fillStyle = bodyCol;
  ctx.fillRect(x - w * 0.54, y - h * 0.98, Math.max(1.5, 2.8 * sc), h * 0.28);
  ctx.fillRect(x + w * 0.54 - Math.max(1.5, 2.8 * sc), y - h * 0.98, Math.max(1.5, 2.8 * sc), h * 0.28);

  // Full-width glowing neon tailbar
  ctx.fillStyle = pal.brightRed;
  ctx.fillRect(x - w * 0.44, y - h * 0.50, w * 0.88, Math.max(1.5, h * 0.13));
  ctx.fillStyle = glowCol;
  ctx.fillRect(x - w * 0.44, y - h * 0.50, w * 0.12, Math.max(1.5, h * 0.13));
  ctx.fillRect(x + w * 0.32, y - h * 0.50, w * 0.12, Math.max(1.5, h * 0.13));

  // Crisp bouncing overhead "▼ RIVAL" marker tag!
  if (sc >= 0.10) {
    var tagSc = Mechanics.clamp(sc, 0.38, 1.15);
    var bounce = Math.sin(now * 7.5) * 3.0 * tagSc;
    var tagY = y - h * 1.18 - 11 * tagSc + bounce;
    var tagW = 44 * tagSc;
    var tagH = 11 * tagSc;
    var pulseBorder = (Math.floor(now * 8) % 2 === 0) ? pal.brightYellow : pal.brightRed;

    // Tag badge box
    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = 0.90;
    ctx.fillRect(Math.round(x - tagW * 0.5), Math.round(tagY - tagH * 0.5), Math.round(tagW), Math.round(tagH));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = pulseBorder;
    ctx.lineWidth = Math.max(1, 1.2 * tagSc);
    ctx.strokeRect(Math.round(x - tagW * 0.5), Math.round(tagY - tagH * 0.5), Math.round(tagW), Math.round(tagH));

    // Label text
    ctx.font = "bold " + Math.max(6, Math.round(7.5 * tagSc)) + "px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("\u25BC RIVAL", Math.round(x), Math.round(tagY + tagH * 0.28));
    ctx.textAlign = "left";
  }
}

// =============================================================================
// 6. ROAD PICKUPS (TURBO ORBS, +4.5s TIME CLOCKS) & NEON ROADWORK BARRIERS
// =============================================================================
function drawRoadItem(ctx, x, y, sc, item, state, pal) {
  var now = state.time || 0;

  if (item.kind === "turbo") {
    // Floating pulsing cyan Turbo Diamond Orb
    var bob = Math.sin(now * 7.0 + item.z * 0.01) * 3.5 * sc;
    var r = 11 * sc;
    var cy = y - 14 * sc + bob;

    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(x - r * 0.85, y - 2.6 * sc, r * 1.7, 3.0 * sc);

    ctx.globalAlpha = 0.24 + 0.16 * Math.sin(now * 10);
    ctx.beginPath();
    ctx.arc(x, cy, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.brightCyan;
    ctx.beginPath();
    ctx.moveTo(x, cy - r);
    ctx.lineTo(x + r * 0.82, cy);
    ctx.lineTo(x, cy + r);
    ctx.lineTo(x - r * 0.82, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.brightFg;
    ctx.beginPath();
    ctx.moveTo(x, cy - r * 0.48);
    ctx.lineTo(x + r * 0.36, cy);
    ctx.lineTo(x, cy + r * 0.48);
    ctx.lineTo(x - r * 0.36, cy);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (item.kind === "clock") {
    // Golden +4.5s Bonus Time Clock
    var cbob = Math.sin(now * 6.0 + item.z * 0.01) * 3.2 * sc;
    var cr = 10.5 * sc;
    var ccy = y - 14 * sc + cbob;

    ctx.fillStyle = pal.brightYellow;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(x - cr * 0.85, y - 2.6 * sc, cr * 1.7, 3.0 * sc);
    ctx.globalAlpha = 0.20 + 0.12 * Math.sin(now * 8);
    ctx.beginPath();
    ctx.arc(x, ccy, cr * 1.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    // Twin top alarm bells
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - cr * 0.72, ccy - cr * 1.18, cr * 0.40, cr * 0.28);
    ctx.fillRect(x + cr * 0.32, ccy - cr * 1.18, cr * 0.40, cr * 0.28);

    // Clock face
    ctx.fillStyle = pal.darkerBg;
    ctx.beginPath();
    ctx.arc(x, ccy, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = Math.max(1.2, 2.2 * sc);
    ctx.stroke();

    // Clock hands
    ctx.strokeStyle = pal.brightFg;
    ctx.lineWidth = Math.max(1, 1.6 * sc);
    ctx.beginPath();
    ctx.moveTo(x, ccy);
    ctx.lineTo(x, ccy - cr * 0.58);
    ctx.moveTo(x, ccy);
    ctx.lineTo(x + cr * 0.48, ccy + cr * 0.12);
    ctx.stroke();
    return;
  }

  // Striped Neon Roadwork Hazard Barrier with alternating flashing beacons
  var bw = 38 * sc;
  var bh = 16 * sc;
  var legCol = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;

  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.38;
  ctx.fillRect(x - bw * 0.54, y - 2.5 * sc, bw * 1.08, 3.5 * sc);
  ctx.globalAlpha = 1;

  // Support legs
  ctx.fillStyle = legCol;
  ctx.fillRect(x - bw * 0.42, y - bh * 0.55, bw * 0.12, bh * 0.55);
  ctx.fillRect(x + bw * 0.30, y - bh * 0.55, bw * 0.12, bh * 0.55);

  // Caution hazard board
  var bx = x - bw * 0.5;
  var by = y - bh;
  ctx.fillStyle = pal.orange || pal.brightYellow;
  ctx.fillRect(bx, by, bw, bh * 0.58);
  ctx.fillStyle = pal.darkerBg;
  var stripes = 4;
  for (var s = 0; s < stripes; s++) {
    ctx.fillRect(bx + (s + 0.15) * (bw / stripes), by, (bw / stripes) * 0.42, bh * 0.58);
  }
  ctx.strokeStyle = pal.brightRed;
  ctx.lineWidth = Math.max(0.8, 1.3 * sc);
  ctx.strokeRect(bx, by, bw, bh * 0.58);

  // Alternating flashing beacons on top corners
  var blink = Math.sin(now * 14 + item.z) > 0;
  var leftCol = blink ? pal.brightYellow : pal.brightRed;
  var rightCol = blink ? pal.brightRed : pal.brightYellow;
  ctx.fillStyle = leftCol;
  ctx.fillRect(x - bw * 0.42, by - 3.4 * sc, 4.2 * sc, 3.4 * sc);
  ctx.globalAlpha = 0.34;
  ctx.beginPath();
  ctx.arc(x - bw * 0.42 + 2.1 * sc, by - 1.7 * sc, 4.2 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = rightCol;
  ctx.fillRect(x + bw * 0.42 - 4.2 * sc, by - 3.4 * sc, 4.2 * sc, 3.4 * sc);
  ctx.globalAlpha = 0.34;
  ctx.beginPath();
  ctx.arc(x + bw * 0.42 - 2.1 * sc, by - 1.7 * sc, 4.2 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

// =============================================================================
// MAIN EXPORT: renderWorld(ctx, viewW, cx, horizonY, roadBottom, shakeX, state, stage, pal)
// =============================================================================
function renderWorld(ctx, viewW, cx, horizonY, roadBottom, shakeX, state, stage, pal) {
  if (!ctx || !state || !pal || !state.segments || state.segments.length === 0) return;

  var stg = stage || {
    accentKey: "brightMagenta",
    sunKey: "brightYellow",
    curbKey: "brightRed",
    skyTintKey: "magenta",
    groundTintKey: "cyan",
    skylineStyle: "coast",
    showStars: true
  };

  var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;
  var TOP_BAR_H = Mechanics.TOP_BAR_H;
  var SEGMENT_LENGTH = Mechanics.SEGMENT_LENGTH;
  var ROAD_WIDTH = Mechanics.ROAD_WIDTH;
  var CAMERA_HEIGHT = Mechanics.CAMERA_HEIGHT;
  var CAMERA_DEPTH = Mechanics.CAMERA_DEPTH;
  var DRAW_DISTANCE = Mechanics.DRAW_DISTANCE;
  var RUMBLE_LENGTH = Mechanics.RUMBLE_LENGTH;
  var STAGE_SEGMENTS = Mechanics.STAGE_SEGMENTS;

  var stageAccent = Mechanics.palColor(pal, stg.accentKey || "brightMagenta");
  var sunColor = Mechanics.palColor(pal, stg.sunKey || "brightYellow");
  var curbColor = Mechanics.palColor(pal, stg.curbKey || "brightRed");
  var groundTint = Mechanics.palColor(pal, stg.groundTintKey || "cyan");
  var skyTint = Mechanics.palColor(pal, stg.skyTintKey || "magenta");
  var biome = getBiome(stg, state);
  var now = state.time || 0;
  var skyOffset = state.skyOffset || 0;

  // 1. Sky, Stars, Omarchy O-Maze Sun & Biome-Specific Parallax Skyline
  var sunX = drawSkyAndSun(ctx, viewW, cx, horizonY, shakeX, state, stg, pal, biome, stageAccent, sunColor, skyTint);

  if (biome === "coast") {
    drawCoastSkyline(ctx, viewW, horizonY, sunX, skyOffset, now, pal, stageAccent, sunColor);
  } else if (biome === "alpine") {
    drawAlpineSkyline(ctx, viewW, horizonY, skyOffset, pal, stageAccent);
  } else if (biome === "city") {
    drawCitySkyline(ctx, viewW, horizonY, skyOffset, now, pal, stageAccent);
  } else {
    drawGridSkyline(ctx, viewW, horizonY, skyOffset, now, pal, stageAccent);
  }

  // Horizon neon rim line
  ctx.fillStyle = stageAccent;
  ctx.globalAlpha = pal.isLight ? 0.65 : 0.85;
  ctx.fillRect(0, Math.round(horizonY) - 1, viewW, 1.5);
  ctx.globalAlpha = 1;

  // Base ground fill below horizon
  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
  ctx.fillRect(0, Math.floor(horizonY), viewW, Math.max(0, roadBottom - Math.floor(horizonY) + 2));

  // 2. 2.5D OutRun Perspective Road Pass (Front-to-Back with Exact Hill-Crest Clipping)
  var segments = state.segments;
  var totalSegs = segments.length;
  var trackLen = state.trackLength || (totalSegs * SEGMENT_LENGTH);
  var camZ = Mechanics.wrapZ(state.position || 0, trackLen);
  var baseIdx = Math.floor(camZ / SEGMENT_LENGTH) % totalSegs;
  var basePercent = (camZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  var baseSeg = segments[baseIdx];
  var camY = CAMERA_HEIGHT + baseSeg.y1 + (baseSeg.y2 - baseSeg.y1) * basePercent;
  var camDepth = state.isTurbo ? (CAMERA_DEPTH - 0.05) : CAMERA_DEPTH;
  var projXScale = WORLD_HEIGHT * 0.65;
  var halfH = WORLD_HEIGHT * 0.5;

  var x = 0;
  var dx = -(baseSeg.curve * 3.0 * basePercent);
  var maxY = roadBottom;
  var projected = [];

  // Bucket dynamic entities (traffic cars, road items, street rival boss) by segment index
  var segEntities = {};
  if (state.cars) {
    for (var ci = 0; ci < state.cars.length; ci++) {
      var car = state.cars[ci];
      var cz = Mechanics.wrapZ(car.z, trackLen);
      var cIdx = Math.floor(cz / SEGMENT_LENGTH) % totalSegs;
      if (!segEntities[cIdx]) segEntities[cIdx] = [];
      segEntities[cIdx].push({ type: "car", obj: car, frac: (cz % SEGMENT_LENGTH) / SEGMENT_LENGTH });
    }
  }
  if (state.items) {
    for (var ii = 0; ii < state.items.length; ii++) {
      var it = state.items[ii];
      if (it.consumed) continue;
      var iz = Mechanics.wrapZ(it.z, trackLen);
      var iIdx = Math.floor(iz / SEGMENT_LENGTH) % totalSegs;
      if (!segEntities[iIdx]) segEntities[iIdx] = [];
      segEntities[iIdx].push({ type: "item", obj: it, frac: (iz % SEGMENT_LENGTH) / SEGMENT_LENGTH });
    }
  }
  if (state.rival && state.rival.active !== false && !state.rival.defeated && typeof state.rival.z === "number") {
    var rz = Mechanics.wrapZ(state.rival.z, trackLen);
    var rIdx = Math.floor(rz / SEGMENT_LENGTH) % totalSegs;
    if (!segEntities[rIdx]) segEntities[rIdx] = [];
    segEntities[rIdx].push({ type: "rival", obj: state.rival, frac: (rz % SEGMENT_LENGTH) / SEGMENT_LENGTH });
  }

  var roadDark = pal.isLight ? (pal.darkFg || pal.muted) : pal.lightBg;
  var roadLight = pal.isLight ? pal.muted : (pal.selection || pal.lightBg);
  var tunnelRoadDark = pal.isLight ? (pal.fg || pal.darkFg || pal.muted) : pal.darkerBg;
  var tunnelRoadLight = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkBg;
  var groundDark = pal.isLight ? pal.darkBg : pal.darkerBg;
  var groundLight = pal.isLight ? pal.bg : pal.darkBg;
  var curbWhite = pal.isLight ? pal.bg : pal.brightFg;
  var laneColor = pal.isLight ? pal.bg : pal.brightFg;
  var scenicCol = pal.brightCyan || pal.brightGreen;
  var expressCol = pal.brightMagenta || pal.brightYellow;

  var zNear = 18;
  var inTunnel = !!(baseSeg.tunnel);

  // Pre-fill ground base + single stage tint wash ONCE (instead of 180 full-width rects per frame!)
  ctx.fillStyle = inTunnel ? (pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg) : groundDark;
  ctx.fillRect(0, Math.floor(horizonY), viewW, roadBottom - Math.floor(horizonY) + 2);
  if (!inTunnel) {
    ctx.globalAlpha = pal.isLight ? 0.08 : 0.06;
    ctx.fillStyle = groundTint;
    ctx.fillRect(0, Math.floor(horizonY), viewW, roadBottom - Math.floor(horizonY) + 2);
    ctx.globalAlpha = 1;
  }

  // If camera is currently inside a tunnel, darken the sky backdrop gently so tunnel interior feels cohesive
  if (inTunnel) {
    ctx.fillStyle = pal.isLight ? (pal.darkFg || pal.muted) : pal.darkerBg;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, TOP_BAR_H, viewW, Math.max(0, horizonY - TOP_BAR_H));
    ctx.globalAlpha = 1;
  }

  for (var n = 0; n < DRAW_DISTANCE; n++) {
    var segIdx = (baseIdx + n) % totalSegs;
    var looped = segIdx < baseIdx;
    var seg = segments[segIdx];
    var nextSeg = segments[(segIdx + 1) % totalSegs];

    var z1 = (segIdx * SEGMENT_LENGTH) + (looped ? trackLen : 0) - camZ;
    var z2 = ((segIdx + 1) * SEGMENT_LENGTH) + (looped ? trackLen : 0) - camZ;

    var camX1 = (state.playerX || 0) * ROAD_WIDTH - x;
    var camX2 = (state.playerX || 0) * ROAD_WIDTH - (x + dx);
    var y1World = seg.y1;
    var y2World = seg.y2;
    var fork1 = seg.forkFactor || 0;
    var fork2 = (nextSeg && nextSeg.forkFactor) ? nextSeg.forkFactor : fork1;

    x += dx;
    dx += seg.curve * 3.0;

    if (z2 <= zNear) continue;

    // Smooth near-plane clipping on segment crossing zNear (eliminates bottom-edge popping!)
    if (z1 < zNear) {
      var clipT = (zNear - z1) / Math.max(1, z2 - z1);
      camX1 = camX1 + (camX2 - camX1) * clipT;
      y1World = y1World + (y2World - y1World) * clipT;
      fork1 = fork1 + (fork2 - fork1) * clipT;
      z1 = zNear;
    }

    var sc1 = camDepth / z1;
    var sc2 = camDepth / z2;

    var baseW1 = sc1 * ROAD_WIDTH * projXScale;
    var baseW2 = sc2 * ROAD_WIDTH * projXScale;
    var sw1 = baseW1 * (1 + fork1 * 0.36);
    var sw2 = baseW2 * (1 + fork2 * 0.36);

    var sx1 = cx - sc1 * camX1 * projXScale + shakeX;
    var sy1 = horizonY - sc1 * (y1World - camY) * halfH;

    var sx2 = cx - sc2 * camX2 * projXScale + shakeX;
    var sy2 = horizonY - sc2 * (y2World - camY) * halfH;

    var ceilY1 = horizonY - sc1 * (y1World + TUNNEL_HEIGHT - camY) * halfH;
    var ceilY2 = horizonY - sc2 * (y2World + TUNNEL_HEIGHT - camY) * halfH;

    var clipLimit = maxY;
    var segVisible = !(sy2 >= sy1 || sy2 >= maxY);

    // Exact hill-crest & roadBottom clipping for segment bottom edge
    var drawX1 = sx1, drawY1 = sy1, drawW1 = sw1, drawCeilY1 = ceilY1;
    if (segVisible && drawY1 > maxY) {
      var frac = (maxY - sy2) / Math.max(0.001, sy1 - sy2);
      drawX1 = sx2 + (sx1 - sx2) * frac;
      drawW1 = sw2 + (sw1 - sw2) * frac;
      drawCeilY1 = ceilY2 + (ceilY1 - ceilY2) * frac;
      drawY1 = maxY;
    }

    projected.push({
      segIdx: segIdx,
      seg: seg,
      x1: sx1, y1: sy1, w1: sw1, baseW1: baseW1, sc1: sc1,
      x2: sx2, y2: sy2, w2: sw2, baseW2: baseW2, sc2: sc2,
      drawX1: drawX1, drawY1: drawY1, drawW1: drawW1,
      ceilY1: ceilY1, ceilY2: ceilY2, drawCeilY1: drawCeilY1,
      visible: segVisible,
      clip: clipLimit,
      n: n
    });

    if (segVisible) {
      projected[projected.length - 1].drawBand = Math.floor(segIdx / RUMBLE_LENGTH) % 2;
      projected[projected.length - 1].fork1 = fork1;
      projected[projected.length - 1].fork2 = fork2;
      projected[projected.length - 1].doDraw = true;
      maxY = sy2;
    }
  }

  // Batched Smooth Road Pass (~8 fill calls total instead of ~500 individual paths!)
  // Pass 2a: Alternating light off-road terrain bands
  ctx.fillStyle = groundLight;
  ctx.beginPath();
  for (var i0 = 0; i0 < projected.length; i0++) {
    var p0 = projected[i0];
    if (!p0.doDraw || p0.drawBand !== 0 || p0.seg.tunnel) continue;
    var bh0 = (p0.drawY1 + 0.45) - (p0.y2 - 0.15);
    if (bh0 > 0) ctx.rect(0, p0.y2 - 0.15, viewW, bh0);
  }
  ctx.fill();

  // Pass 2b: Rumble Curbs (2 batched fills: curbColor + curbWhite)
  for (var cb = 0; cb < 2; cb++) {
    ctx.fillStyle = (cb === 0) ? curbColor : curbWhite;
    ctx.beginPath();
    for (var i1 = 0; i1 < projected.length; i1++) {
      var p1 = projected[i1];
      if (!p1.doDraw || p1.drawBand !== cb) continue;
      var r1 = p1.drawW1 * 0.16;
      var r2 = p1.w2 * 0.16;
      addPolyPath(ctx, p1.drawX1 - p1.drawW1 - r1, p1.drawY1, p1.drawX1 - p1.drawW1, p1.drawY1, p1.x2 - p1.w2, p1.y2, p1.x2 - p1.w2 - r2, p1.y2);
      addPolyPath(ctx, p1.drawX1 + p1.drawW1, p1.drawY1, p1.drawX1 + p1.drawW1 + r1, p1.drawY1, p1.x2 + p1.w2 + r2, p1.y2, p1.x2 + p1.w2, p1.y2);
    }
    ctx.fill();
  }

  // Pass 2c: Asphalt Road Surface (open light/dark + tunnel light/dark = at most 4 fills)
  var roadBuckets = [
    { tun: false, band: 0, col: roadLight },
    { tun: false, band: 1, col: roadDark },
    { tun: true,  band: 0, col: tunnelRoadLight },
    { tun: true,  band: 1, col: tunnelRoadDark }
  ];
  for (var rb = 0; rb < roadBuckets.length; rb++) {
    var bk = roadBuckets[rb];
    var anyInBucket = false;
    ctx.beginPath();
    for (var i2 = 0; i2 < projected.length; i2++) {
      var p2 = projected[i2];
      if (!p2.doDraw || (!!p2.seg.tunnel) !== bk.tun || p2.drawBand !== bk.band) continue;
      addQuadPath(ctx, p2.drawX1, p2.drawY1, p2.drawW1, p2.x2, p2.y2, p2.w2);
      anyInBucket = true;
    }
    if (anyInBucket) {
      ctx.fillStyle = bk.col;
      ctx.fill();
    }
  }

  // Pass 2d: Shoulder Neon Edge Strips (batched non-fork edges in 1 fill!)
  ctx.fillStyle = stageAccent;
  ctx.beginPath();
  for (var i3 = 0; i3 < projected.length; i3++) {
    var p3 = projected[i3];
    if (!p3.doDraw || p3.drawW1 < 14 || p3.fork1 > 0.15) continue;
    var e1 = Math.max(0.8, p3.drawW1 * 0.025);
    var e2 = Math.max(0.5, p3.w2 * 0.025);
    addPolyPath(ctx, p3.drawX1 - p3.drawW1, p3.drawY1, p3.drawX1 - p3.drawW1 + e1, p3.drawY1, p3.x2 - p3.w2 + e2, p3.y2, p3.x2 - p3.w2, p3.y2);
    addPolyPath(ctx, p3.drawX1 + p3.drawW1 - e1, p3.drawY1, p3.drawX1 + p3.drawW1, p3.drawY1, p3.x2 + p3.w2, p3.y2, p3.x2 + p3.w2 - e2, p3.y2);
  }
  ctx.fill();

  // Pass 2e: Dashed Highway Lane Dividers (batched in 1 fill!)
  ctx.fillStyle = laneColor;
  ctx.beginPath();
  for (var i4 = 0; i4 < projected.length; i4++) {
    var p4 = projected[i4];
    if (!p4.doDraw || p4.drawBand !== 0 || p4.drawW1 < 10) continue;
    var lw1 = Math.max(0.9, p4.drawW1 * 0.022);
    var lw2 = Math.max(0.5, p4.w2 * 0.022);
    var laneFrac = (p4.fork1 > 0.35) ? 0.54 : 0.333;
    var laneOff1 = p4.drawW1 * laneFrac;
    var laneOff2 = p4.w2 * laneFrac;
    addQuadPath(ctx, p4.drawX1 - laneOff1, p4.drawY1, lw1, p4.x2 - laneOff2, p4.y2, lw2);
    addQuadPath(ctx, p4.drawX1 + laneOff1, p4.drawY1, lw1, p4.x2 + laneOff2, p4.y2, lw2);
  }
  ctx.fill();

  // Pass 2f: Rare special road details (Fork medians/colored edges + Checkered checkpoint line)
  for (var i5 = 0; i5 < projected.length; i5++) {
    var p5 = projected[i5];
    if (!p5.doDraw) continue;
    if (p5.fork1 > 0.06 || p5.fork2 > 0.06) {
      if (p5.fork1 > 0.15 && p5.drawW1 >= 14) {
        var fe1 = Math.max(0.8, p5.drawW1 * 0.025);
        var fe2 = Math.max(0.5, p5.w2 * 0.025);
        drawPolygon(ctx, p5.drawX1 - p5.drawW1, p5.drawY1, p5.drawX1 - p5.drawW1 + fe1, p5.drawY1, p5.x2 - p5.w2 + fe2, p5.y2, p5.x2 - p5.w2, p5.y2, scenicCol);
        drawPolygon(ctx, p5.drawX1 + p5.drawW1 - fe1, p5.drawY1, p5.drawX1 + p5.drawW1, p5.drawY1, p5.x2 + p5.w2, p5.y2, p5.x2 + p5.w2 - fe2, p5.y2, expressCol);
      }
      var medW1 = Math.max(1.2, p5.drawW1 * (0.040 + p5.fork1 * 0.072));
      var medW2 = Math.max(0.8, p5.w2 * (0.040 + p5.fork2 * 0.072));
      drawQuad(ctx, p5.drawX1, p5.drawY1, medW1, p5.x2, p5.y2, medW2, pal.darkerBg);
      if (p5.drawBand === 0) {
        drawQuad(ctx, p5.drawX1, p5.drawY1, medW1 * 0.44, p5.x2, p5.y2, medW2 * 0.44, pal.brightYellow || stageAccent);
      }
      if (p5.drawW1 >= 16) {
        var mr1 = Math.max(0.8, medW1 * 0.24);
        var mr2 = Math.max(0.5, medW2 * 0.24);
        drawPolygon(ctx, p5.drawX1 - medW1, p5.drawY1, p5.drawX1 - medW1 + mr1, p5.drawY1, p5.x2 - medW2 + mr2, p5.y2, p5.x2 - medW2, p5.y2, scenicCol);
        drawPolygon(ctx, p5.drawX1 + medW1 - mr1, p5.drawY1, p5.drawX1 + medW1, p5.drawY1, p5.x2 + medW2, p5.y2, p5.x2 + medW2 - mr2, p5.y2, expressCol);
      }
    }
    if (p5.segIdx % STAGE_SEGMENTS === 0) {
      var tiles = 8;
      for (var t = 0; t < tiles; t++) {
        var fA = -1 + (t / tiles) * 2;
        var fB = -1 + ((t + 1) / tiles) * 2;
        var col = (t % 2 === 0) ? pal.brightFg : pal.darkerBg;
        drawPolygon(ctx,
          p5.drawX1 + p5.drawW1 * fA, p5.drawY1,
          p5.drawX1 + p5.drawW1 * fB, p5.drawY1,
          p5.x2 + p5.w2 * fB, p5.y2,
          p5.x2 + p5.w2 * fA, p5.y2,
          col);
      }
    }
  }

  // 3. Back-to-Front Painter Pass (Hill-Clipped): Tunnels, Scenery, Traffic, Rival & Pickups
  for (var p = projected.length - 1; p >= 0; p--) {
    var pr = projected[p];
    var segObj = pr.seg;
    var clipY = pr.clip;
    if (clipY <= TOP_BAR_H) continue;

    // Neon Tunnel Ceiling, Walls & Arched Rib Frames (true 3D vaulted arch!)
    if (segObj.tunnel) {
      var prevSeg = segments[(pr.segIdx - 1 + totalSegs) % totalSegs];
      drawTunnelSegment(ctx, pr, prevSeg, viewW, clipY, roadBottom, inTunnel, pal, stageAccent, state);
    }

    // Roadside Scenery Sprites & Overhead Gantries
    if (segObj.sprites && segObj.sprites.length > 0 && pr.n >= 1) {
      for (var si = 0; si < segObj.sprites.length; si++) {
        var sp = segObj.sprites[si];
        var spriteScale = pr.baseW1 / 160;
        if (spriteScale < 0.04 || spriteScale > 2.4) continue;
        // Side props use baseW1 (already fork-adjusted in courses.js); gantries span widened w1
        var spX = pr.x1 + (sp.side || 0) * pr.baseW1;
        var spY = pr.y1;
        var needsClip = (spY > clipY) && (clipY < roadBottom - 1);
        if (needsClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, TOP_BAR_H, viewW, Math.max(0, clipY - TOP_BAR_H));
          ctx.clip();
        }
        drawRoadsideSprite(ctx, sp, spX, spY, pr.w1, spriteScale, state, pal, stageAccent);
        if (needsClip) ctx.restore();
      }
    }

    // Dynamic Entities on this segment (sorted back-to-front by intra-segment frac!)
    var ents = segEntities[pr.segIdx];
    if (ents && ents.length > 0) {
      if (ents.length > 1) {
        ents.sort(function (a, b) { return b.frac - a.frac; });
      }
      for (var ei = 0; ei < ents.length; ei++) {
        var ent = ents[ei];
        var eFrac = ent.frac;
        var eBaseW = pr.baseW1 + (pr.baseW2 - pr.baseW1) * eFrac;
        var exPos = pr.x1 + (pr.x2 - pr.x1) * eFrac + (ent.obj.x || 0) * eBaseW;
        var eyPos = pr.y1 + (pr.y2 - pr.y1) * eFrac;
        var eScale = eBaseW / 155;
        if (eScale < 0.05 || eScale > 2.2) continue;
        if (eyPos - 44 * eScale > clipY) continue;

        var entNeedsClip = (eyPos > clipY) && (clipY < roadBottom - 1);
        if (entNeedsClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, TOP_BAR_H, viewW, Math.max(0, clipY - TOP_BAR_H));
          ctx.clip();
        }
        if (ent.type === "car") {
          drawTrafficCar(ctx, exPos, eyPos, eScale, ent.obj, state, pal);
        } else if (ent.type === "rival") {
          drawRivalBoss(ctx, exPos, eyPos, eScale, ent.obj, state, pal);
        } else {
          drawRoadItem(ctx, exPos, eyPos, eScale, ent.obj, state, pal);
        }
        if (entNeedsClip) ctx.restore();
      }
    }
  }

  // 4. Turbo Overdrive Peripheral Speed Lines (outer edges only so center road stays crystal clear!)
  if (state.isTurbo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_BAR_H, viewW, Math.max(0, roadBottom - TOP_BAR_H));
    ctx.clip();
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = pal.isLight ? 0.34 : 0.40;
    ctx.lineWidth = 1.25;
    var numLines = 16;
    for (var sl = 0; sl < numLines; sl++) {
      var ang = (sl / numLines) * Math.PI * 2 + now * 0.95;
      var pulseLen = (Math.sin(now * 16 + sl * 2.1) + 1) * 12;
      var innerR = 144 + (sl % 3) * 18 - pulseLen * 0.4;
      var outerR = 300 + pulseLen;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, horizonY + 14 + Math.sin(ang) * (innerR * 0.54));
      ctx.lineTo(cx + Math.cos(ang) * outerR, horizonY + 14 + Math.sin(ang) * (outerR * 0.56));
      ctx.stroke();
    }
    ctx.restore();
  }
}
