.pragma library

// =============================================================================
// KERNEL FLIGHT 2.0 — Core Mechanics, 2.5D Projection, BALANCE Contract & VFX
// Pure theme-adaptive Canvas2D (zero hardcoded colors, no ctx.ellipse/roundRect).
// =============================================================================

var WORLD_HEIGHT = 292;
var TOP_BAR_H = 22;
var BOT_BAR_H = 14;
var FOV = 210;
var JET_Z = 1.0;
var MAX_Z = 13.0;
var MIN_Z = 0.35;
var MAX_SHIELD = 100;
var MAX_WEAPON_LV = 3;

var BALANCE = {
  // Cruise seconds before Sector Boss enters (sectors 0..3)
  sectorCruiseSec: [20, 22, 24, 26],
  // Enemy shot speed (z-units/sec) & simultaneous caps by sector (0..3)
  enemyShotSpeed: [5.1, 6.2, 7.2, 7.5],
  enemyShotMax: [6, 8, 10, 12],
  bossShotMax: [10, 12, 15, 16],
  // Fairness & readability guarantees
  pointBlankSealZ: 2.45,       // Enemies cannot fire when closer than z=2.45
  telegraphSec: 0.62,          // Boss beams & heavy shots telegraph >= 0.62s
  spawnInvulnSec: 1.05,        // Post-hit invulnerability
  dropInInvulnSec: 1.50,       // Drop-in invulnerability
  // Hitbox & threading tolerances (normalized 2.5D coords)
  ringHitRadius: 0.41,         // Generous O-Maze warp ring threading radius
  ringPerfectRadius: 0.17,     // Center bullseye bonus
  jetHitRadius: 0.155,         // Tight fair ship hitbox
  grazeRadius: 0.34,           // Near-miss graze radius
  deflectRadius: 0.36,         // Barrel-roll plasma deflection radius
  // Jet feel & barrel roll
  jetSpeedX: 1.52,
  jetSpeedY: 1.20,
  barrelDuration: 0.44,
  barrelInvuln: 0.48,
  barrelCooldown: 1.95,
  boostDuration: 0.68,
  lockAcquireSec: 0.30,
  maxLocks: 3,
  // Scoring, Overclock & Damage
  overclockStreak: 6,
  streakDecaySec: 5.5,
  grazeScore: 35,
  deflectScore: 150,
  shotDamage: 22,
  collisionDamage: 25,
  beamDamage: 26,
  ringShieldHeal: 1,
  bossShieldHeal: 20,
  // Boss HP tuning by sector (0..3)
  bossHp: [165, 225, 285, 350],
  bossSubHp: [32, 46, 52, 66],
  // VFX & SFX caps
  maxParticles: 160,
  maxPopups: 24,
  maxShockwaves: 14,
  sfxCooldown: 0.045
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function makeRng(seed) {
  var s = (Number(seed) >>> 0) || 424291;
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

function palColor(pal, key) {
  if (!pal) return "";
  switch (key) {
    case "accent": return pal.accent;
    case "bg": return pal.bg;
    case "darkBg": return pal.darkBg;
    case "darkerBg": return pal.darkerBg;
    case "lightBg": return pal.lightBg;
    case "fg": return pal.fg;
    case "brightFg": return pal.brightFg;
    case "muted": return pal.muted;
    case "orange": return pal.orange || pal.brightYellow;
    case "red": return pal.red || pal.brightRed;
    case "brightRed": return pal.brightRed;
    case "yellow": return pal.yellow || pal.brightYellow;
    case "brightYellow": return pal.brightYellow;
    case "green": return pal.green || pal.brightGreen;
    case "brightGreen": return pal.brightGreen;
    case "cyan": return pal.cyan;
    case "brightCyan": return pal.brightCyan;
    case "magenta": return pal.magenta || pal.brightMagenta;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
  }
}

// Single canonical 2.5D perspective projector used across all modules
function project3D(x, y, z, cx, horizonY, jet, shakeX) {
  var inv = FOV / Math.max(MIN_Z, z);
  var jx = jet ? jet.x : 0;
  var jy = jet ? jet.y : 0;
  return {
    sx: cx + (x - jx * 0.55) * inv + (shakeX || 0),
    sy: horizonY + (y - jy * 0.45 + 0.14) * inv,
    sc: inv / 120
  };
}

function worldToEffectOffset(x, y, z, jet) {
  var inv = FOV / Math.max(0.6, z);
  var jx = jet ? jet.x : 0;
  var jy = jet ? jet.y : 0;
  return {
    ex: clamp((x - jx * 0.55) * inv, -210, 210),
    ey: clamp((y - jy * 0.45 + 0.14) * inv, -110, 120)
  };
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (!state._sfxLast) state._sfxLast = {};
  var now = state.time || 0;
  var prev = state._sfxLast[name];
  if (prev !== undefined && (now - prev) < BALANCE.sfxCooldown && name !== "bossko" && name !== "gameover" && name !== "victory") {
    return;
  }
  state._sfxLast[name] = now;
  if (state.sfxQueue.length < 18) {
    state.sfxQueue.push({ name: name, extra: extra || 0 });
  }
}

function spawnBurst(state, ex, ey, colorKey, count) {
  if (!state || !state.particles) return;
  var n = Math.min(count || 10, 28);
  var rng = state.rng;
  for (var i = 0; i < n; i++) {
    if (state.particles.length >= BALANCE.maxParticles) state.particles.shift();
    var r1 = rng ? rng.next() : 0.5;
    var r2 = rng ? rng.next() : 0.5;
    var r3 = rng ? rng.next() : 0.5;
    var ang = (Math.PI * 2 * i) / n + (r1 - 0.5) * 0.55;
    var spd = 28 + r2 * 118;
    var life = 0.25 + r3 * 0.35;
    state.particles.push({
      x: ex, y: ey,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: r2 < 0.42 ? 3 : 2,
      life: life,
      maxLife: life,
      colorKey: colorKey || "brightCyan"
    });
  }
}

function spawnShockwave(state, ex, ey, maxR, colorKey) {
  if (!state || !state.shockwaves) return;
  if (state.shockwaves.length >= BALANCE.maxShockwaves) state.shockwaves.shift();
  state.shockwaves.push({
    x: ex, y: ey,
    r: 4,
    maxR: maxR || 46,
    life: 0.30,
    maxLife: 0.30,
    colorKey: colorKey || "brightCyan"
  });
}

function spawnPopup(state, ex, ey, text, colorKey) {
  if (!state || !state.popups) return;
  if (state.popups.length >= BALANCE.maxPopups) state.popups.shift();
  state.popups.push({
    x: clamp(ex, -165, 165),
    y: clamp(ey, -92, 95),
    vy: -22,
    text: String(text || ""),
    colorKey: colorKey || "brightFg",
    life: 1.0,
    maxLife: 1.0
  });
}

function triggerHitstop(state, sec) {
  if (!state) return;
  state.hitstopTimer = Math.max(state.hitstopTimer || 0, Math.min(0.09, sec || 0.04));
}

function triggerShake(state, mag, sec) {
  if (!state) return;
  state.shakeMag = Math.max(state.shakeMag || 0, mag || 3.5);
  state.shakeTime = Math.max(state.shakeTime || 0, sec || 0.20);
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
    p.vx *= (1 - Math.min(0.35, dt * 1.3));
    p.vy *= (1 - Math.min(0.35, dt * 1.3));
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s];
    sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(s, 1); continue; }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

function renderEffects(ctx, cx, horizonY, state, pal) {
  for (var s = 0; s < state.shockwaves.length; s++) {
    var sw = state.shockwaves[s];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.78;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + sw.x, horizonY + sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(cx + pt.x), Math.round(horizonY + pt.y), pt.size, pt.size);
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
  if (streak >= 18) return { grade: "S+", mult: 2.0, color: "brightYellow" };
  if (streak >= 13) return { grade: "S",  mult: 1.75, color: "brightYellow" };
  if (streak >= 9)  return { grade: "A",  mult: 1.5, color: "brightGreen" };
  if (streak >= 6)  return { grade: "B",  mult: 1.3, color: "brightCyan" };
  if (streak >= 3)  return { grade: "C",  mult: 1.15, color: "accent" };
  return { grade: "D", mult: 1.0, color: "fg" };
}

function bumpStreak(state, amount) {
  state.streak = (state.streak || 0) + (amount || 1);
  state.streakTimer = BALANCE.streakDecaySec;
  if (state.streak > (state.maxStreak || 0)) state.maxStreak = state.streak;
  if (state.streak >= BALANCE.overclockStreak && !state.overclocked) {
    state.overclocked = true;
    spawnPopup(state, 0, -42, "MACH OVERCLOCK!", "brightGreen");
    spawnShockwave(state, 0, 12, 54, "brightGreen");
    emitSfx(state, "levelup");
  }
}

function stepStreak(state, dt) {
  if (state.grazeCd > 0) state.grazeCd = Math.max(0, state.grazeCd - dt);
  if (state.streakTimer > 0) {
    state.streakTimer = Math.max(0, state.streakTimer - dt);
    if (state.streakTimer === 0) {
      state.streak = 0;
      state.overclocked = false;
    }
  }
}

function registerKillScore(state, basePts, x, y, z, label, colorKey) {
  bumpStreak(state, 1);
  var rank = getRankInfo(state.streak);
  var pts = Math.round(basePts * rank.mult);
  state.score += pts;
  state.dronesDown++;
  var pos = worldToEffectOffset(x, y, z, state.jet);
  spawnBurst(state, pos.ex, pos.ey, colorKey || "brightRed", 14);
  if (label) spawnPopup(state, pos.ex, pos.ey - 6, label + " +" + pts, colorKey || "brightGreen");
  emitSfx(state, "stomp", state.streak);
  return pts;
}

function registerRingClear(state, perfect, chainIdx, chainTotal) {
  state.ringsCleared++;
  bumpStreak(state, perfect ? 2 : 1);
  var rank = getRankInfo(state.streak);
  var base = perfect ? 420 : 280;
  var chainBonus = (chainTotal > 1 && chainIdx === chainTotal) ? 350 : 0;
  var pts = Math.round((base + chainBonus) * rank.mult);
  state.score += pts;
  state.shield = Math.min(MAX_SHIELD, state.shield + BALANCE.ringShieldHeal + (chainBonus > 0 ? 2 : 0));
  state.jet.boostTimer = Math.max(state.jet.boostTimer, 0.45);
  if (chainBonus > 0 && state.jet.missiles < 6) {
    state.jet.missiles = Math.min(6, state.jet.missiles + 1);
  }
  triggerFlash(state, "brightCyan", 0.05);
  spawnBurst(state, 0, 14, "brightCyan", 16);
  spawnShockwave(state, 0, 14, 48, "brightCyan");
  var msg = chainBonus > 0
    ? ("CHAIN x" + chainTotal + "! +" + pts)
    : (perfect ? ("PERFECT WARP! +" + pts) : ("O-MAZE WARP +" + pts));
  spawnPopup(state, 0, -20, msg, chainBonus > 0 ? "brightYellow" : "brightCyan");
  emitSfx(state, "levelup");
  return pts;
}

function registerGraze(state, x, y, z, deflected) {
  if (!deflected && (state.grazeCd || 0) > 0) return;
  if (!deflected) state.grazeCd = 0.16;
  state.grazeCount = (state.grazeCount || 0) + 1;
  var pts = deflected ? BALANCE.deflectScore : BALANCE.grazeScore;
  state.score += pts;
  state.streakTimer = Math.max(state.streakTimer || 0, 2.5);
  if (deflected) {
    bumpStreak(state, 1);
    if (state.telemetry) state.telemetry.deflects++;
    spawnPopup(state, 0, -28, "ROLL DEFLECT! +" + pts, "brightCyan");
    spawnShockwave(state, 0, 22, 38, "brightCyan");
    emitSfx(state, "coin");
  } else {
    var pos = worldToEffectOffset(x, y, z, state.jet);
    spawnBurst(state, pos.ex * 0.5, pos.ey * 0.5, "brightCyan", 5);
    emitSfx(state, "coin");
  }
}

function fireEnemyShot(state, x, y, z, vx, vy, opts) {
  opts = opts || {};
  var sec = (state.sectorIdx || 0) % 4;
  var loop = state.loopCount || 0;
  var isBoss = !!opts.fromBoss;
  var cap = (isBoss ? BALANCE.bossShotMax[sec] : BALANCE.enemyShotMax[sec]) + Math.min(4, loop * 2);
  if (state.enemyShots.length >= cap) return false;
  if (!opts.ignoreSeal && z < BALANCE.pointBlankSealZ) return false;

  var vz = opts.vz || (BALANCE.enemyShotSpeed[sec] + Math.min(1.6, loop * 0.6));
  state.enemyShots.push({
    x: x,
    y: y,
    z: z,
    vx: clamp(vx || 0, -0.85, 0.85),
    vy: clamp(vy || 0, -0.65, 0.65),
    vz: vz,
    r: opts.r || 0.12,
    color: opts.color || (isBoss ? "brightYellow" : "brightRed"),
    fromBoss: isBoss,
    grazed: false,
    alive: true
  });
  return true;
}

function applyJetDamage(state, dmg, cause) {
  var j = state.jet;
  if (!j || j.invuln > 0 || state.phase === "gameover") return false;
  state.shield = Math.max(0, state.shield - (dmg || BALANCE.shotDamage));
  j.invuln = BALANCE.spawnInvulnSec;
  state.streak = 0;
  state.streakTimer = 0;
  state.overclocked = false;
  triggerHitstop(state, 0.055);
  triggerShake(state, 4.8, 0.26);
  triggerFlash(state, "brightRed", 0.08);
  spawnBurst(state, 0, 24, "brightRed", 20);
  spawnShockwave(state, 0, 24, 44, "brightRed");
  spawnPopup(state, 0, -12, "HULL HIT -" + Math.round(dmg || BALANCE.shotDamage) + "%", "brightRed");
  // Clear immediate point-blank shots on hit for fair recovery
  for (var i = state.enemyShots.length - 1; i >= 0; i--) {
    if (state.enemyShots[i].z < 2.8) state.enemyShots.splice(i, 1);
  }
  if (state.telemetry) {
    state.telemetry.hitsTaken++;
    if (state.time < 15.0) state.telemetry.earlyHits++;
    if (cause) state.telemetry.hitCauses[cause] = (state.telemetry.hitCauses[cause] || 0) + 1;
  }
  emitSfx(state, state.shield > 0 ? "hurt" : "gameover");
  if (state.shield <= 0) {
    state.phase = "gameover";
    state.phaseTimer = 0;
  }
  return true;
}

function createTelemetry() {
  return {
    hitsTaken: 0,
    earlyHits: 0,
    hitCauses: {},
    deflects: 0,
    maxEnemyShots: 0,
    maxParticles: 0,
    bossStartTime: 0,
    bossClearTimes: [],
    sectorsCleared: 0,
    grazeTotal: 0
  };
}

function recordTelemetry(state) {
  if (!state || !state.telemetry) return;
  if (state.enemyShots.length > state.telemetry.maxEnemyShots) {
    state.telemetry.maxEnemyShots = state.enemyShots.length;
  }
  if (state.particles.length > state.telemetry.maxParticles) {
    state.telemetry.maxParticles = state.particles.length;
  }
  state.telemetry.grazeTotal = state.grazeCount || 0;
}
