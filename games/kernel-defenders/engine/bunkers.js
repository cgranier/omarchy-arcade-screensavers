.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL DEFENDERS — Tactical OMARCHY Bunkers & 4 Kernel Space Sectors
// Theme-adaptive Canvas2D: palette-driven colors, deterministic motion, crisp
// visibility across dark and light themes.
// =============================================================================

var SECTORS = [
  {
    idx: 0,
    name: "BOOTLOADER ORBIT",
    shortName: "BOOT",
    subtitle: "LOW-ORBIT INIT PERIMETER",
    accentKey: "accent",
    bossName: "COREDUMP MOTHERSHIP"
  },
  {
    idx: 1,
    name: "DAEMON NEBULA",
    shortName: "DAEMON",
    subtitle: "BACKGROUND SERVICE CLOUD",
    accentKey: "brightCyan",
    bossName: "KERNEL PANIC CARRIER"
  },
  {
    idx: 2,
    name: "PAGEFAULT RIFT",
    shortName: "RIFT",
    subtitle: "MEMORY ADDRESS ANOMALY",
    accentKey: "brightMagenta",
    bossName: "DEADLOCK DREADNOUGHT"
  },
  {
    idx: 3,
    name: "RING-0 SINGULARITY",
    shortName: "RING-0",
    subtitle: "PRIVILEGED KERNEL CORE",
    accentKey: "brightYellow",
    bossName: "ZERO-DAY LEVIATHAN"
  }
];

var OMARCHY_CORE_EMBLEM = [
  "AAAAAAAAAAA",
  "A.........A",
  "A.AAAAAAA.A",
  "A.A.....A.A",
  "A.A.AAA.A.A",
  "A...A.A...A",
  "A.AAA.AAA.A",
  "A.A.....A.A",
  "A.AAAAAAA.A",
  "A.........A",
  "AAAAAAAAAAA"
];

var BUNKER_WORD = "OMARCHY";
var BUNKER_PIX = 4;
var BUNKER_STRIDE = 46;
var BUNKER_FONT = {
  O: ["01110", "10001", "10001", "10001", "01110"],
  M: ["10001", "11011", "10101", "10001", "10001"],
  A: ["01110", "10001", "11111", "10001", "10001"],
  R: ["11110", "10001", "11110", "10100", "10010"],
  C: ["01111", "10000", "10000", "10000", "01111"],
  H: ["10001", "10001", "11111", "10001", "10001"],
  Y: ["10001", "01010", "00100", "00100", "00100"]
};

var BUNKER_TEMPLATE = (function () {
  var list = [];
  var letterW = 5 * BUNKER_PIX;
  var totalW = (BUNKER_WORD.length - 1) * BUNKER_STRIDE + letterW;
  var startX = Math.round((Mechanics.PLAY_W - totalW) * 0.5);
  var baseY = Mechanics.BUNKER_Y;
  var id = 0;
  for (var i = 0; i < BUNKER_WORD.length; i++) {
    var glyph = BUNKER_FONT[BUNKER_WORD.charAt(i)];
    var lx = startX + i * BUNKER_STRIDE;
    for (var r = 0; r < glyph.length; r++) {
      for (var c = 0; c < glyph[r].length; c++) {
        if (glyph[r].charAt(c) === "1") {
          list.push({
            id: id++,
            x: lx + c * BUNKER_PIX,
            y: baseY + r * BUNKER_PIX,
            w: BUNKER_PIX,
            h: BUNKER_PIX,
            letterIdx: i,
            row: r,
            col: c
          });
        }
      }
    }
  }
  return list;
})();

var BUNKER_TEMPLATE_COUNT = BUNKER_TEMPLATE.length;

// Deterministic constellation layout for Sector 1 (normalized 0..1 coordinates)
var DAEMON_NODES = [
  { nx: 0.08, ny: 0.20 }, { nx: 0.16, ny: 0.34 }, { nx: 0.10, ny: 0.54 }, { nx: 0.19, ny: 0.72 },
  { nx: 0.31, ny: 0.24 }, { nx: 0.42, ny: 0.38 }, { nx: 0.58, ny: 0.28 }, { nx: 0.69, ny: 0.42 },
  { nx: 0.82, ny: 0.22 }, { nx: 0.90, ny: 0.38 }, { nx: 0.84, ny: 0.60 }, { nx: 0.92, ny: 0.76 },
  { nx: 0.35, ny: 0.64 }, { nx: 0.65, ny: 0.66 }
];

var DAEMON_EDGES = [
  [0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 6], [6, 7],
  [7, 8], [8, 9], [9, 10], [10, 11], [5, 12], [7, 13], [12, 13]
];

var RIFT_HEX_LABELS = ["0x00F0", "0x04A8", "0x08C0", "0x0D14", "0x10FF", "0x14E2"];

function getSector(wave) {
  var w = (typeof wave === "object" && wave !== null) ? (wave.wave || 1) : (wave || 1);
  var idx = Mechanics.getSectorIdx(w);
  return SECTORS[idx] || SECTORS[0];
}

function makeBunkerBlock(tpl, hp, maxHp, hitFlash) {
  return {
    id: tpl.id,
    x: tpl.x,
    y: tpl.y,
    w: tpl.w,
    h: tpl.h,
    hp: hp,
    maxHp: maxHp,
    letterIdx: tpl.letterIdx,
    row: tpl.row,
    col: tpl.col,
    hitFlash: hitFlash || 0
  };
}

function buildBunkers(hpTier) {
  var hp = (hpTier !== undefined && hpTier !== null) ? Mechanics.clamp(Math.round(hpTier), 1, 3) : 2;
  var blocks = [];
  for (var i = 0; i < BUNKER_TEMPLATE_COUNT; i++) {
    blocks.push(makeBunkerBlock(BUNKER_TEMPLATE[i], hp, hp, 0));
  }
  return blocks;
}

function getBunkerIntegrity(state) {
  var list = Array.isArray(state) ? state : (state && state.bunkers ? state.bunkers : []);
  var maxPoints = BUNKER_TEMPLATE_COUNT * 2;
  if (maxPoints <= 0) return 0;
  var sum = 0;
  for (var i = 0; i < list.length; i++) {
    var hp = list[i].hp || 0;
    sum += hp > 2 ? 2 : (hp < 0 ? 0 : hp);
  }
  return Mechanics.clamp(sum / maxPoints, 0, 1);
}

function indexExistingBunkers(bunkers) {
  var byId = {};
  var byPos = {};
  for (var i = 0; i < bunkers.length; i++) {
    var bk = bunkers[i];
    if (bk.id !== undefined) byId[bk.id] = bk;
    byPos[bk.x + "," + bk.y] = bk;
  }
  return { byId: byId, byPos: byPos };
}

function repairBunkers(state, fraction) {
  if (!state) return 0;
  if (!state.bunkers) state.bunkers = [];
  var frac = (fraction !== undefined && fraction !== null) ? Mechanics.clamp(fraction, 0, 1) : Mechanics.BALANCE.bunkerWaveRegen;
  if (frac <= 0) {
    state.bunkerIntegrity = getBunkerIntegrity(state);
    return 0;
  }

  var lookup = indexExistingBunkers(state.bunkers);
  var candidates = [];

  for (var i = 0; i < BUNKER_TEMPLATE_COUNT; i++) {
    var tpl = BUNKER_TEMPLATE[i];
    var existing = lookup.byId[tpl.id] || lookup.byPos[tpl.x + "," + tpl.y];
    if (!existing) {
      candidates.push({ missing: true, tpl: tpl });
    } else if (existing.hp < 2) {
      candidates.push({ missing: false, block: existing, tpl: tpl });
    }
    // Existing blocks with hp >= 2 (including hp === 3 reinforced) are preserved untouched.
  }

  var restored = 0;
  if (candidates.length > 0) {
    var targetCount = frac >= 1 ? candidates.length : Math.min(candidates.length, Math.max(1, Math.ceil(candidates.length * frac)));

    if (targetCount < candidates.length) {
      // Deterministic partial shuffle via state.rng (or prime-step order if rng absent)
      var rng = state.rng;
      for (var s = candidates.length - 1; s > 0; s--) {
        var j = rng ? rng.int(0, s) : ((s * 37 + (state.wave || 1) * 13) % (s + 1));
        var tmp = candidates[s];
        candidates[s] = candidates[j];
        candidates[j] = tmp;
      }
    }

    for (var k = 0; k < targetCount; k++) {
      var item = candidates[k];
      if (item.missing) {
        state.bunkers.push(makeBunkerBlock(item.tpl, 2, 2, 0.24));
      } else {
        item.block.hp = 2;
        item.block.maxHp = Math.max(item.block.maxHp || 2, 2);
        item.block.hitFlash = 0.24;
      }
      restored++;
    }

    state.bunkers.sort(function (a, b) {
      return (a.id !== undefined ? a.id : 0) - (b.id !== undefined ? b.id : 0);
    });
  }

  state.bunkerIntegrity = getBunkerIntegrity(state);
  return restored;
}

function reinforceBunkers(state) {
  if (!state) return [];
  if (!state.bunkers) state.bunkers = [];
  var lookup = indexExistingBunkers(state.bunkers);
  var rebuilt = [];

  for (var i = 0; i < BUNKER_TEMPLATE_COUNT; i++) {
    var tpl = BUNKER_TEMPLATE[i];
    var existing = lookup.byId[tpl.id] || lookup.byPos[tpl.x + "," + tpl.y];
    if (existing) {
      existing.id = tpl.id;
      existing.hp = 3;
      existing.maxHp = 3;
      existing.letterIdx = tpl.letterIdx;
      existing.row = tpl.row;
      existing.col = tpl.col;
      existing.hitFlash = 0.28;
      rebuilt.push(existing);
    } else {
      rebuilt.push(makeBunkerBlock(tpl, 3, 3, 0.28));
    }
  }

  state.bunkers = rebuilt;
  state.bunkerIntegrity = getBunkerIntegrity(state);
  return state.bunkers;
}

function hitBunkerAt(state, x, y, radius, damage) {
  if (!state || !state.bunkers || state.bunkers.length === 0) return false;
  var r = (radius !== undefined && radius !== null) ? Math.max(0, radius) : 2.2;
  var dmg = (damage !== undefined && damage !== null) ? Math.max(1, damage) : 1;
  var r2 = r * r;

  var hitIndices = [];
  var closestIdx = -1;
  var closestDist2 = 1e9;

  for (var i = 0; i < state.bunkers.length; i++) {
    var bk = state.bunkers[i];
    var cx = Mechanics.clamp(x, bk.x, bk.x + bk.w);
    var cy = Mechanics.clamp(y, bk.y, bk.y + bk.h);
    var dx = x - cx;
    var dy = y - cy;
    var d2 = dx * dx + dy * dy;
    if (d2 <= r2) {
      hitIndices.push({ idx: i, d2: d2 });
      if (d2 < closestDist2) {
        closestDist2 = d2;
        closestIdx = i;
      }
    }
  }

  if (hitIndices.length === 0) return false;

  // Bolts carve crisp 2-pixel craters; plasma/dive/blast impacts carve up to 5 pixels
  var targets = [];
  if (r <= 3.2) {
    targets.push(closestIdx);
  } else {
    hitIndices.sort(function (a, b) { return a.d2 - b.d2; });
    var maxHits = r <= 4.4 ? Math.min(hitIndices.length, 2) : Math.min(hitIndices.length, 5);
    for (var h = 0; h < maxHits; h++) targets.push(hitIndices[h].idx);
    // Sort descending so splice removes cleanly without shifting earlier indices
    targets.sort(function (a, b) { return b - a; });
  }

  for (var t = 0; t < targets.length; t++) {
    var idx = targets[t];
    var block = state.bunkers[idx];
    var wasReinforced = block.hp >= 3;
    block.hp -= dmg;
    block.hitFlash = 0.18;
    var bx = block.x + block.w * 0.5;
    var by = block.y + block.h * 0.5;
    if (block.hp <= 0) {
      Mechanics.spawnBurst(state, bx, by, wasReinforced ? "brightCyan" : "accent", 4);
      state.bunkers.splice(idx, 1);
    } else {
      Mechanics.spawnBurst(state, bx, by, wasReinforced ? "brightCyan" : "muted", 2);
    }
  }

  state.bunkerIntegrity = getBunkerIntegrity(state);
  return true;
}

function ensureBgState(state) {
  if (!state.bgState) {
    state.bgState = {
      scrollY: 0,
      gridY: 0,
      pulsePhase: 0,
      riftPhase: 0,
      ringAngle: 0
    };
  }

  if (!state.stars || state.stars.length === 0) {
    state.stars = [];
    var count = 72;
    for (var i = 0; i < count; i++) {
      var layer = i % 3; // 0 = far, 1 = mid, 2 = near
      var nx = ((i * 73 + 17) % 1000) / 1000;
      var ny = Mechanics.PLAY_TOP + ((i * 47 + 11) % (Mechanics.PLAY_BOTTOM - Mechanics.PLAY_TOP));
      state.stars.push({
        nx: nx,
        x: Math.round(nx * Mechanics.PLAY_W),
        y: ny,
        speed: layer === 0 ? 11 : (layer === 1 ? 22 : 36),
        size: layer === 2 && (i % 6 === 0) ? 2 : 1,
        layer: layer,
        twinkle: (i * 1.37) % 6.283,
        tint: (i % 7 === 0) ? 1 : ((i % 4 === 0) ? 2 : 0)
      });
    }
  }
}

function updateBackground(state, dt) {
  if (!state) return;
  ensureBgState(state);

  var sec = getSector(state.wave);
  var bg = state.bgState;
  var warpMult = sec.idx === 3 ? 2.15 : (sec.idx === 2 ? 1.25 : (sec.idx === 1 ? 1.10 : 1.0));
  if (state.overclocked) warpMult *= 1.18;

  bg.scrollY = (bg.scrollY + dt * 18 * warpMult) % 64;
  bg.gridY = (bg.gridY + dt * 14 * warpMult) % 28;
  bg.pulsePhase += dt * 1.8;
  bg.riftPhase += dt * 1.4;
  bg.ringAngle += dt * (sec.idx === 3 ? 0.45 : 0.20);

  var minY = Mechanics.PLAY_TOP;
  var maxY = Mechanics.PLAY_BOTTOM;
  var spanY = maxY - minY;

  for (var i = 0; i < state.stars.length; i++) {
    var st = state.stars[i];
    var spd = (st.speed || 16) * warpMult;
    st.y += spd * dt;
    if (st.y > maxY) {
      st.y = minY + ((st.y - maxY) % spanY);
      if (st.nx !== undefined) {
        st.nx = (st.nx + 0.371) % 1;
        st.x = Math.round(st.nx * Mechanics.PLAY_W);
      } else {
        st.x = ((st.x || 0) + 137) % Mechanics.PLAY_W;
      }
    }
  }

  // Decay bunker hit/repair flash timers smoothly
  if (state.bunkers) {
    for (var b = 0; b < state.bunkers.length; b++) {
      if (state.bunkers[b].hitFlash > 0) {
        state.bunkers[b].hitFlash = Math.max(0, state.bunkers[b].hitFlash - dt);
      }
    }
  }
}

function drawPolygon(ctx, cx, cy, radius, sides, angleOffset) {
  ctx.beginPath();
  for (var i = 0; i < sides; i++) {
    var a = angleOffset + (Math.PI * 2 * i) / sides;
    var px = cx + Math.cos(a) * radius;
    var py = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function renderSector0Bootloader(ctx, ox, viewW, shakeY, state, pal, secCol) {
  var bg = state.bgState;
  var light = !!pal.isLight;
  var topY = Mechanics.PLAY_TOP;
  var botY = Mechanics.PLAY_BOTTOM;
  var cx = ox + Mechanics.PLAY_W * 0.5;

  // Subtle scrolling horizontal orbital gridlines
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  ctx.globalAlpha = light ? 0.08 : 0.07;
  for (var gy = topY + (bg.gridY % 28); gy < botY; gy += 28) {
    var ry = Math.round(gy + shakeY) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(viewW, ry);
    ctx.stroke();
  }

  // Subtle orbital meridian lines flanking the playfield
  ctx.globalAlpha = light ? 0.07 : 0.06;
  var meridians = [-140, -70, 0, 70, 140];
  for (var m = 0; m < meridians.length; m++) {
    var mx = Math.round(cx + meridians[m]) + 0.5;
    ctx.beginPath();
    ctx.moveTo(mx, topY);
    ctx.lineTo(mx, botY);
    ctx.stroke();
  }

  // Planetary orbital horizon arc + horizon scan bands near bottom
  ctx.globalAlpha = light ? 0.11 : 0.10;
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, botY + 235 + shakeY, 272, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  ctx.globalAlpha = light ? 0.06 : 0.05;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, botY + 245 + shakeY, 276, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Gentle horizon scan bands
  ctx.fillStyle = secCol;
  var bandY = botY - 38 + ((bg.scrollY * 0.5) % 16);
  ctx.globalAlpha = light ? 0.045 : 0.035;
  ctx.fillRect(0, Math.round(bandY + shakeY), viewW, 3);
  ctx.fillRect(0, Math.round(bandY - 14 + shakeY), viewW, 1.5);
  ctx.globalAlpha = 1;
}

function renderSector1Daemon(ctx, ox, viewW, shakeY, state, pal, secCol) {
  var bg = state.bgState;
  var light = !!pal.isLight;
  var topY = Mechanics.PLAY_TOP;
  var botY = Mechanics.PLAY_BOTTOM;
  var playH = botY - topY;

  // Soft nebula cloud halos (pure circles via ctx.arc, very subtle alpha)
  ctx.fillStyle = secCol;
  ctx.globalAlpha = light ? 0.045 : 0.04;
  ctx.beginPath();
  ctx.arc(ox + 85, topY + 68 + shakeY, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ox + Mechanics.PLAY_W - 78, topY + 112 + shakeY, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = light ? 0.035 : 0.03;
  ctx.beginPath();
  ctx.arc(ox + Mechanics.PLAY_W * 0.5, topY + 86 + shakeY, 72, 0, Math.PI * 2);
  ctx.fill();

  // Vertical bus traces along outer playfield wings & subtle inner lanes
  var busXs = [ox - 18, ox - 8, ox + 36, ox + Mechanics.PLAY_W - 36, ox + Mechanics.PLAY_W + 8, ox + Mechanics.PLAY_W + 18];
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  for (var bxIdx = 0; bxIdx < busXs.length; bxIdx++) {
    var bxp = Math.round(busXs[bxIdx]) + 0.5;
    if (bxp < 2 || bxp > viewW - 2) continue;
    ctx.globalAlpha = light ? 0.08 : 0.07;
    ctx.beginPath();
    ctx.moveTo(bxp, topY);
    ctx.lineTo(bxp, botY);
    ctx.stroke();

    // Flowing data packet ticks along the bus
    var tickY = topY + ((bg.scrollY * (1.8 + (bxIdx % 3) * 0.4) + bxIdx * 43) % playH);
    ctx.fillStyle = secCol;
    ctx.globalAlpha = light ? 0.24 : 0.28;
    ctx.fillRect(Math.round(bxp - 1), Math.round(tickY + shakeY), 2, 6);
  }

  // Parallax circuit constellations (connected nodes + glowing data pulses)
  var driftY = Math.sin(bg.pulsePhase * 0.55) * 4;
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  for (var e = 0; e < DAEMON_EDGES.length; e++) {
    var a = DAEMON_NODES[DAEMON_EDGES[e][0]];
    var b = DAEMON_NODES[DAEMON_EDGES[e][1]];
    var ax = a.nx * viewW;
    var ay = topY + a.ny * playH + driftY + shakeY;
    var bx = b.nx * viewW;
    var by = topY + b.ny * playH + driftY + shakeY;
    var midX = ax + (bx - ax) * 0.5;

    ctx.globalAlpha = light ? 0.11 : 0.10;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(midX, ay);
    ctx.lineTo(midX, by);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Glowing data pulse traveling along every second trace
    if (e % 2 === 0) {
      var prog = (bg.pulsePhase * 0.35 + e * 0.19) % 1;
      var px, py;
      if (prog < 0.33) {
        var t1 = prog / 0.33;
        px = ax + (midX - ax) * t1;
        py = ay;
      } else if (prog < 0.66) {
        var t2 = (prog - 0.33) / 0.33;
        px = midX;
        py = ay + (by - ay) * t2;
      } else {
        var t3 = (prog - 0.66) / 0.34;
        px = midX + (bx - midX) * t3;
        py = by;
      }
      ctx.fillStyle = pal.brightCyan;
      ctx.globalAlpha = light ? 0.35 : 0.45;
      ctx.fillRect(Math.round(px - 1), Math.round(py - 1), 2, 2);
    }
  }

  // Constellation nodes
  for (var n = 0; n < DAEMON_NODES.length; n++) {
    var nd = DAEMON_NODES[n];
    var nx = Math.round(nd.nx * viewW);
    var ny = Math.round(topY + nd.ny * playH + driftY + shakeY);
    var npulse = 0.14 + 0.10 * Math.sin(bg.pulsePhase * 1.4 + n);
    ctx.fillStyle = (n % 3 === 0) ? pal.accent : secCol;
    ctx.globalAlpha = light ? npulse * 1.15 : npulse;
    ctx.fillRect(nx - 1, ny - 1, 3, 3);
  }
  ctx.globalAlpha = 1;
}

function renderSector2Rift(ctx, ox, viewW, shakeY, state, pal, secCol) {
  var bg = state.bgState;
  var light = !!pal.isLight;
  var topY = Mechanics.PLAY_TOP;
  var botY = Mechanics.PLAY_BOTTOM;
  var playH = botY - topY;

  // Warped horizontal memory address bands
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  var bandCount = 6;
  for (var b = 0; b < bandCount; b++) {
    var baseY = topY + ((b * 42 + bg.scrollY * 0.7) % playH);
    ctx.globalAlpha = light ? 0.08 : 0.07;
    ctx.beginPath();
    for (var sx = 0; sx <= viewW; sx += 24) {
      var warp = Math.sin(sx * 0.022 + bg.riftPhase + b * 1.1) * 3.5;
      var py = baseY + warp + shakeY;
      if (sx === 0) ctx.moveTo(sx, py);
      else ctx.lineTo(sx, py);
    }
    ctx.stroke();

    // Subtle hex address markers in outer left wing if room exists
    if (ox > 34) {
      ctx.font = "5.5px monospace";
      ctx.fillStyle = pal.muted;
      ctx.globalAlpha = light ? 0.22 : 0.18;
      ctx.fillText(RIFT_HEX_LABELS[b % RIFT_HEX_LABELS.length], 4, Math.round(baseY + shakeY - 2));
    }
  }

  // Pulsing vertical rift dividers flanking the arena
  var riftXs = [ox - 12, ox + Mechanics.PLAY_W + 12];
  var riftAlpha = (light ? 0.14 : 0.15) + 0.08 * Math.sin(bg.riftPhase * 2.2);
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  ctx.globalAlpha = riftAlpha;
  for (var r = 0; r < riftXs.length; r++) {
    var rx = riftXs[r];
    if (rx < 4 || rx > viewW - 4) continue;
    ctx.beginPath();
    for (var ry = topY; ry <= botY; ry += 14) {
      var jag = Math.sin(ry * 0.13 + bg.riftPhase * 2 + r * 3.1) * 3;
      if (ry === topY) ctx.moveTo(rx + jag, ry + shakeY);
      else ctx.lineTo(rx + jag, ry + shakeY);
    }
    ctx.stroke();
  }

  // Floating hex block silhouettes in deep background parallax
  for (var h = 0; h < 6; h++) {
    var hx = ox + 36 + ((h * 68) % (Mechanics.PLAY_W - 72));
    var hy = topY + ((h * 53 + bg.scrollY * (0.45 + (h % 3) * 0.18)) % (playH - 36)) + 16;
    var hr = 8 + (h % 3) * 4;
    ctx.strokeStyle = (h % 2 === 0) ? secCol : pal.accent;
    ctx.lineWidth = 1;
    ctx.globalAlpha = light ? 0.09 : 0.08;
    drawPolygon(ctx, hx, hy + shakeY, hr, 6, bg.ringAngle * (h % 2 === 0 ? 0.6 : -0.6) + h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function renderSector3Singularity(ctx, ox, viewW, shakeY, state, pal, secCol) {
  var bg = state.bgState;
  var light = !!pal.isLight;
  var cx = Math.round(ox + Mechanics.PLAY_W * 0.5);
  var cy = Math.round(126 + shakeY);
  var pulse = 0.5 + 0.5 * Math.sin(bg.pulsePhase * 1.4);

  // Concentric orbital rings around the Ring-0 core
  var ringRadii = [44, 68, 96, 130];
  for (var r = 0; r < ringRadii.length; r++) {
    var rad = ringRadii[r];
    ctx.strokeStyle = (r % 2 === 0) ? secCol : pal.accent;
    ctx.lineWidth = r === 0 ? 1.2 : 1;
    ctx.globalAlpha = (light ? 0.09 : 0.08) + (r === 0 ? pulse * 0.04 : 0);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating orbital node markers on each ring
    var ang = bg.ringAngle * (r % 2 === 0 ? 1 : -0.75) + r * 1.4;
    var mx = Math.round(cx + Math.cos(ang) * rad);
    var my = Math.round(cy + Math.sin(ang) * rad);
    ctx.fillStyle = secCol;
    ctx.globalAlpha = light ? 0.22 : 0.24;
    ctx.fillRect(mx - 1, my - 1, 3, 3);
  }

  // Distant Omarchy O-Maze core emblem pulsing softly in deep space
  var epix = 5;
  var eSize = OMARCHY_CORE_EMBLEM.length * epix;
  var ex0 = Math.round(cx - eSize * 0.5);
  var ey0 = Math.round(cy - eSize * 0.5);
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = (light ? 0.075 : 0.07) + pulse * 0.045;
  for (var row = 0; row < OMARCHY_CORE_EMBLEM.length; row++) {
    var line = OMARCHY_CORE_EMBLEM[row];
    for (var col = 0; col < line.length; col++) {
      if (line.charAt(col) === "A") {
        ctx.fillRect(ex0 + col * epix, ey0 + row * epix, epix - 0.5, epix - 0.5);
      }
    }
  }

  // Subtle central core glow ring
  ctx.strokeStyle = secCol;
  ctx.lineWidth = 1;
  ctx.globalAlpha = (light ? 0.12 : 0.14) * (0.6 + 0.4 * pulse);
  ctx.beginPath();
  ctx.arc(cx, cy, 18 + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
}

function renderBackground(ctx, ox, viewW, shakeY, state, pal) {
  if (!state || !pal) return;
  ensureBgState(state);

  var sec = getSector(state.wave);
  var secCol = Mechanics.palColor(pal, sec.accentKey);
  var light = !!pal.isLight;

  // Base vertical space gradient
  var grad = ctx.createLinearGradient(0, 0, 0, Mechanics.WORLD_HEIGHT);
  grad.addColorStop(0, pal.darkerBg);
  grad.addColorStop(0.65, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, Mechanics.WORLD_HEIGHT);

  // Sector-specific atmospheric layer
  if (sec.idx === 0) {
    renderSector0Bootloader(ctx, ox, viewW, shakeY, state, pal, secCol);
  } else if (sec.idx === 1) {
    renderSector1Daemon(ctx, ox, viewW, shakeY, state, pal, secCol);
  } else if (sec.idx === 2) {
    renderSector2Rift(ctx, ox, viewW, shakeY, state, pal, secCol);
  } else {
    renderSector3Singularity(ctx, ox, viewW, shakeY, state, pal, secCol);
  }

  // Parallax starfield (stretched into crisp warp streaks in Sector 3)
  var isWarp = sec.idx === 3;
  var t = state.time || 0;
  for (var i = 0; i < state.stars.length; i++) {
    var st = state.stars[i];
    var sx = st.nx !== undefined ? Math.round(st.nx * viewW) : Math.round(ox + (st.x || 0));
    var sy = Math.round(st.y + shakeY);
    var layer = st.layer !== undefined ? st.layer : (i % 3);
    var twinkle = 0.65 + 0.35 * Math.sin(t * (2.2 + layer) + (st.twinkle || i));
    var baseAlpha = light ? (layer === 2 ? 0.36 : 0.22) : (layer === 2 ? 0.68 : (layer === 1 ? 0.48 : 0.30));
    ctx.globalAlpha = baseAlpha * twinkle;

    if (st.tint === 1) {
      ctx.fillStyle = secCol;
    } else if (st.tint === 2) {
      ctx.fillStyle = pal.muted;
    } else {
      ctx.fillStyle = pal.fg;
    }

    if (isWarp) {
      var streakH = (layer === 2 ? 9 : (layer === 1 ? 6 : 3)) + (state.overclocked ? 2 : 0);
      ctx.fillRect(sx, sy - streakH, st.size || 1, streakH);
    } else {
      var sz = st.size || 1;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  ctx.globalAlpha = 1;

  // Subtle playfield rails & tactical corner brackets
  var railTop = Mechanics.PLAY_TOP + 0.5;
  var railBot = Mechanics.PLAY_BOTTOM - 0.5;
  var railH = railBot - railTop;
  var leftX = Math.round(ox) + 0.5;
  var rightX = Math.round(ox + Mechanics.PLAY_W) - 0.5;

  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1;
  ctx.globalAlpha = light ? 0.24 : 0.22;
  ctx.beginPath();
  ctx.moveTo(leftX, railTop);
  ctx.lineTo(leftX, railBot);
  ctx.moveTo(rightX, railTop);
  ctx.lineTo(rightX, railBot);
  ctx.stroke();

  // Sector-accent corner ticks on the playfield frame
  ctx.strokeStyle = secCol;
  ctx.globalAlpha = light ? 0.45 : 0.48;
  var tick = 7;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(leftX, railTop + tick);
  ctx.lineTo(leftX, railTop);
  ctx.lineTo(leftX + tick, railTop);
  // Top-right
  ctx.moveTo(rightX - tick, railTop);
  ctx.lineTo(rightX, railTop);
  ctx.lineTo(rightX, railTop + tick);
  // Bottom-left
  ctx.moveTo(leftX, railBot - tick);
  ctx.lineTo(leftX, railBot);
  ctx.lineTo(leftX + tick, railBot);
  // Bottom-right
  ctx.moveTo(rightX - tick, railBot);
  ctx.lineTo(rightX, railBot);
  ctx.lineTo(rightX, railBot - tick);
  ctx.stroke();

  // Subtle tactical bunker-line side notches
  var bLineY = Math.round(Mechanics.BUNKER_Y + 10 + shakeY) + 0.5;
  ctx.globalAlpha = light ? 0.26 : 0.28;
  ctx.beginPath();
  ctx.moveTo(leftX, bLineY);
  ctx.lineTo(leftX + 4, bLineY);
  ctx.moveTo(rightX - 4, bLineY);
  ctx.lineTo(rightX, bLineY);
  ctx.stroke();

  ctx.globalAlpha = 1;
}

function renderBunkers(ctx, ox, shakeY, state, pal) {
  if (!state || !state.bunkers || !pal) return;
  var list = state.bunkers;
  var light = !!pal.isLight;
  var t = state.time || 0;
  var reinforcedCount = 0;

  for (var i = 0; i < list.length; i++) {
    var bk = list[i];
    var bx = Math.round(ox + bk.x);
    var by = Math.round(bk.y + shakeY);
    var bw = bk.w - 0.5;
    var bh = bk.h - 0.5;

    if (bk.hp >= 3) {
      reinforcedCount++;
      // Reinforced tier: bright cyan body + bright top sheen + subtle shimmer
      ctx.fillStyle = light ? pal.cyan : pal.brightCyan;
      ctx.fillRect(bx, by, bw, bh);
      // Bright top sheen edge
      ctx.fillStyle = pal.brightFg;
      ctx.globalAlpha = 0.65 + 0.25 * Math.sin(t * 7 + (bk.letterIdx || 0));
      ctx.fillRect(bx, by, bw, 1);
      ctx.globalAlpha = 1;
    } else if (bk.hp === 2) {
      // Standard full-integrity tier: crisp accent block with subtle top highlight
      ctx.fillStyle = pal.accent;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = pal.brightFg;
      ctx.globalAlpha = light ? 0.16 : 0.20;
      ctx.fillRect(bx, by, bw, 1);
      ctx.globalAlpha = 1;
    } else {
      // Damaged tier (hp === 1): muted body + deterministic crack/damage notch
      ctx.fillStyle = pal.muted;
      ctx.fillRect(bx, by, bw, bh);
      var notchCorner = (bk.id !== undefined ? bk.id : i) % 4;
      var nx = bx + (notchCorner === 1 || notchCorner === 3 ? 2 : 0.5);
      var ny = by + (notchCorner === 2 || notchCorner === 3 ? 2 : 0.5);
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(nx, ny, 1.5, 1.5);
    }

    // Brief hit / repair flash overlay
    if (bk.hitFlash > 0) {
      ctx.fillStyle = pal.brightFg;
      ctx.globalAlpha = Mechanics.clamp(bk.hitFlash / 0.18, 0, 1) * 0.85;
      ctx.fillRect(bx, by, bw, bh);
      ctx.globalAlpha = 1;
    }
  }

  // Subtle mini shield integrity bar beneath bunkers when damaged (or reinforced)
  var integrity = getBunkerIntegrity(state);
  state.bunkerIntegrity = integrity;

  if (integrity < 0.995 || reinforcedCount > 0) {
    var barW = 68;
    var barH = 2;
    var barX = Math.round(ox + Mechanics.PLAY_W * 0.5 - barW * 0.5);
    var barY = Math.round(Mechanics.BUNKER_Y + 23 + shakeY);

    var isReinforcedFull = reinforcedCount >= BUNKER_TEMPLATE_COUNT && integrity >= 0.995;
    var fillCol;
    if (isReinforcedFull) {
      fillCol = light ? pal.cyan : pal.brightCyan;
    } else if (integrity >= Mechanics.BALANCE.bunkerBonusThreshold) {
      fillCol = pal.accent;
    } else if (integrity >= 0.30) {
      fillCol = pal.brightYellow;
    } else {
      fillCol = pal.brightRed;
    }

    var pulse = integrity < 0.30 ? (0.55 + 0.40 * Math.abs(Math.sin(t * 10))) : 0.78;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = fillCol;
    ctx.fillRect(barX, barY, Math.round(barW * integrity), barH);

    // 60% wave-bonus threshold tick
    var threshX = barX + Math.round(barW * Mechanics.BALANCE.bunkerBonusThreshold);
    ctx.fillStyle = pal.brightFg;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(threshX, barY - 1, 1, barH + 2);

    // Tiny integrity label
    ctx.font = "bold 5.5px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = fillCol;
    ctx.globalAlpha = pulse;
    var label = isReinforcedFull ? "SHD MAX+" : ("SHD " + Math.round(integrity * 100) + "%");
    ctx.fillText(label, barX + barW + 4, barY + 2.5);
    ctx.globalAlpha = 1;
  }
}
