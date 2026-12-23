.pragma library

// =============================================================================
// WAYLAND RACER 2.0 — Core Mechanics, Unified BALANCE Contract, RNG & VFX
// Pure theme-adaptive Canvas2D (zero hardcoded colors, no ctx.ellipse/roundRect).
// =============================================================================

var WORLD_HEIGHT = 292;
var TOP_BAR_H = 22;
var BOT_BAR_H = 14;
var SEGMENT_LENGTH = 200;
var ROAD_WIDTH = 920;
var CAMERA_HEIGHT = 1000;
var CAMERA_DEPTH = 0.84;
var DRAW_DISTANCE = 135;
var RUMBLE_LENGTH = 3;
var STAGE_SEGMENTS = 900;
var PLAYER_Z_OFFSET = 720;

var KMH_SCALE = 36;
var LANES = [-0.62, 0.0, 0.62];

var BALANCE = {
  // Speed profile (world units/sec = km/h * KMH_SCALE)
  cruiseSpeed: 196 * KMH_SCALE,
  topSpeed: 288 * KMH_SCALE,
  turboSpeed: 374 * KMH_SCALE,
  slipstreamBonus: 32 * KMH_SCALE,
  minBrakeSpeed: 80 * KMH_SCALE,
  offroadMax: 164 * KMH_SCALE,
  // Handling & physics feel
  steerSpeed: 2.96,
  steerTurnIn: 15.0,
  steerRelease: 22.0,
  centrifugalStrength: 0.145,
  counterSteerAssist: 0.84,
  // Clock & checkpoint pacing
  startTimeSec: 22.1,
  checkpointTimeAdd: 6.35,
  clockTimeAdd: 1.5,
  rivalTimeAdd: 1.7,
  maxTimeSec: 40.0,
  // Traffic & road items fairness
  trafficCount: 16,
  laneChangeTelegraphSec: 0.80,
  laneChangeMinSegs: 26,
  laneChangeDurationSec: 0.88,
  // Collision & forgiveness
  carHitLat: 0.20,
  barrierHitLat: 0.21,
  pickupHitLat: 0.40,
  nearMissLat: 0.76,
  scrapeInvulnSec: 1.15,
  scrapeSpeedKeep: 0.60,
  barrierSpeedKeep: 0.62,
  // Slipstream & Apex Drift
  slipstreamMinSegs: 3.5,
  slipstreamMaxSegs: 21.0,
  slipstreamLat: 0.32,
  slipstreamTurboRate: 18.0,
  driftTurboRate: 12.0,
  // Turbo economy
  turboDrainRate: 32.0,
  turboPassiveRate: 3.0,
  turboOrbAdd: 34,
  nearMissTurboAdd: 16,
  checkpointTurboAdd: 22,
  // VFX & SFX caps
  maxParticles: 120,
  maxPopups: 22,
  sfxCooldown: 0.045
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeOut(a, b, t) { return a + (b - a) * (1 - (1 - t) * (1 - t)); }
function easeInOut(a, b, t) { return a + (b - a) * (0.5 - Math.cos(t * Math.PI) * 0.5); }

function makeRng(seed) {
  var s = (Number(seed) >>> 0) || 202607;
  return {
    seed: s,
    next: function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range: function (lo, hi) {
      return lo + this.next() * (hi - lo);
    },
    int: function (lo, hi) {
      return lo + Math.floor(this.next() * (hi - lo + 1));
    }
  };
}

function wrapZ(z, trackLen) {
  var m = z % trackLen;
  return m < 0 ? m + trackLen : m;
}

function forwardDist(fromZ, toZ, trackLen) {
  var d = toZ - fromZ;
  if (d < 0) d += trackLen;
  return d;
}

function palColor(pal, key) {
  if (!pal) return "";
  switch (key) {
    case "accent": return pal.accent;
    case "bg": return pal.bg;
    case "darkBg": return pal.darkBg;
    case "darkerBg": return pal.darkerBg;
    case "lightBg": return pal.lightBg;
    case "selection": return pal.selection || pal.lightBg;
    case "fg": return pal.fg;
    case "darkFg": return pal.darkFg || pal.muted;
    case "brightFg": return pal.brightFg;
    case "muted": return pal.muted;
    case "orange": return pal.orange || pal.brightYellow;
    case "yellow": return pal.yellow || pal.brightYellow;
    case "cyan": return pal.cyan;
    case "green": return pal.green || pal.brightGreen;
    case "blue": return pal.blue || pal.accent;
    case "magenta": return pal.magenta || pal.brightMagenta;
    case "red": return pal.red || pal.brightRed;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
  }
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (!state._sfxLast) state._sfxLast = {};
  var now = state.time || 0;
  var prev = state._sfxLast[name];
  if (prev !== undefined && (now - prev) < BALANCE.sfxCooldown && name !== "gameover" && name !== "victory" && name !== "bossko") {
    return;
  }
  state._sfxLast[name] = now;
  if (state.sfxQueue.length < 18) {
    state.sfxQueue.push({ name: name, extra: extra || 0 });
  }
}

function spawnSparks(state, sx, sy, vxBase, vyBase, colorKey, count) {
  if (!state || !state.particles) return;
  var n = Math.min(count || 6, 20);
  var rng = state.rng;
  for (var i = 0; i < n; i++) {
    if (state.particles.length >= BALANCE.maxParticles) state.particles.shift();
    var r1 = rng ? rng.next() : 0.5;
    var r2 = rng ? rng.next() : 0.5;
    var r3 = rng ? rng.next() : 0.5;
    var life = 0.18 + r3 * 0.25;
    state.particles.push({
      x: sx + (r1 - 0.5) * 6,
      y: sy + (r2 - 0.5) * 4,
      vx: vxBase + (r1 - 0.5) * 95,
      vy: vyBase - r2 * 55,
      size: r3 < 0.4 ? 2.5 : 1.5,
      life: life,
      maxLife: life,
      colorKey: colorKey || "brightYellow"
    });
  }
}

function spawnPopup(state, sx, sy, text, colorKey) {
  if (!state || !state.popups) return;
  if (state.popups.length >= BALANCE.maxPopups) state.popups.shift();
  state.popups.push({
    x: clamp(sx || 0, -160, 160),
    y: clamp(sy || 0, -80, 90),
    vy: -24,
    text: String(text || ""),
    colorKey: colorKey || "brightFg",
    life: 1.05,
    maxLife: 1.05
  });
}

function triggerHitstop(state, sec) {
  if (!state) return;
  state.hitstopTimer = Math.max(state.hitstopTimer || 0, Math.min(0.08, sec || 0.035));
}

function triggerShake(state, mag, sec) {
  if (!state) return;
  state.shakeMag = Math.max(state.shakeMag || 0, mag || 3.5);
  state.shakeTime = Math.max(state.shakeTime || 0, sec || 0.22);
}

function triggerFlash(state, colorKey, sec) {
  if (!state) return;
  state.impactFlashColor = colorKey || "brightCyan";
  state.impactFlashTimer = Math.max(state.impactFlashTimer || 0, sec || 0.05);
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

function renderEffects(ctx, cx, horizonY, carScreenX, carScreenY, state, pal) {
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(carScreenX + pt.x), Math.round(carScreenY + pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(cx + pop.x) + 1, Math.round(horizonY + pop.y) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(cx + pop.x), Math.round(horizonY + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function getRankInfo(streak) {
  if (streak >= 14) return { grade: "S+", mult: 2.0, color: "brightYellow" };
  if (streak >= 10) return { grade: "S",  mult: 1.75, color: "brightYellow" };
  if (streak >= 7)  return { grade: "A",  mult: 1.5, color: "brightGreen" };
  if (streak >= 4)  return { grade: "B",  mult: 1.25, color: "brightCyan" };
  if (streak >= 2)  return { grade: "C",  mult: 1.1, color: "accent" };
  return { grade: "D", mult: 1.0, color: "fg" };
}

function createTelemetry() {
  return {
    scrapes: 0,
    barrierHits: 0,
    earlyHits: 0,
    nearMisses: 0,
    slingshots: 0,
    apexDrifts: 0,
    rivalsDefeated: 0,
    checkpointsCrossed: 0,
    expressForks: 0,
    scenicForks: 0,
    maxParticles: 0,
    minTimeLeft: BALANCE.startTimeSec
  };
}

function recordTelemetry(state) {
  if (!state || !state.telemetry) return;
  if (state.particles.length > state.telemetry.maxParticles) {
    state.telemetry.maxParticles = state.particles.length;
  }
  if (state.timeLeft < state.telemetry.minTimeLeft) {
    state.telemetry.minTimeLeft = state.timeLeft;
  }
}
