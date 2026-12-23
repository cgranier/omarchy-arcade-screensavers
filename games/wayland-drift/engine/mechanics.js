.pragma library

// =============================================================================
// WAYLAND DRIFT 2.0 — Core Mechanics, Toroidal Math, BALANCE Contract & VFX
// Pure theme-adaptive Canvas2D (zero hardcoded colors, no ctx.ellipse/roundRect).
// =============================================================================

var WORLD_HEIGHT = 292;
var TOP_BAR_H = 22;
var BOT_BAR_H = 14;
var ARENA_W = 480;
var ARENA_H = 256; // Playable space between top bar (22) and bottom bar (14)

var SHIP_HIT_R = 6.5;
var GRAZE_R = 18.0;
var MAX_LIVES = 5;
var MAX_WEAPON_LV = 3;

var BALANCE = {
  // Bullet & enemy caps by sector (0..3)
  enemyBulletSpeedCap: [110, 132, 156, 178],
  enemyBulletMax: [6, 8, 11, 14],
  bossBulletMax: [8, 12, 16, 19],
  // Fairness & readability guarantees
  safeSpawnRadius: 108,        // Rocks/hazards never spawn inside 108px of ship
  pointBlankSealDist: 56,      // Enemies/UFOs never fire within 56px of ship
  telegraphSec: 0.65,          // Beams, ion arcs, mine detonations >= 0.65s
  respawnInvulnSec: 2.0,
  dropInInvulnSec: 2.0,
  // Newtonian ship feel & safe warp
  turnRate: 4.55,
  thrustAccel: 225,
  dragPerFrame: 0.990,
  maxShipSpeed: 192,
  warpDist: 82,
  warpCooldown: 1.98,
  warpInvuln: 0.53,
  // Scoring & Overclock loop
  overclockCombo: 8,
  comboDuration: 3.8,
  grazeScore: 30,
  grazeCooldown: 0.18,
  // Powerup pacing
  powerDuration: 11.0,
  upgradeDropMinSec: 14.0,
  // Boss HP tuning by sector (0..3)
  bossHp: [28, 60, 52, 70],
  bossSubHp: [8, 15, 14, 16],
  // VFX & SFX caps
  maxParticles: 160,
  maxShockwaves: 16,
  maxPopups: 24,
  maxTelegraphs: 14,
  sfxCooldown: 0.045
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function wrapX(x) {
  var m = x % ARENA_W;
  return m < 0 ? m + ARENA_W : m;
}

function wrapY(y) {
  var m = y % ARENA_H;
  return m < 0 ? m + ARENA_H : m;
}

function wrapDelta(a, b, max) {
  var d = b - a;
  if (d > max * 0.5) d -= max;
  if (d < -max * 0.5) d += max;
  return d;
}

function wrapDist(x1, y1, x2, y2) {
  var dx = wrapDelta(x1, x2, ARENA_W);
  var dy = wrapDelta(y1, y2, ARENA_H);
  return Math.sqrt(dx * dx + dy * dy);
}

function getSectorIdx(wave) {
  var w = Math.max(1, wave || 1);
  return Math.floor((w - 1) / 3) % 4;
}

function getLoopCount(wave) {
  var w = Math.max(1, wave || 1);
  return Math.floor((w - 1) / 12);
}

function makeRng(seed) {
  var s = (Number(seed) >>> 0) || 771337;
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

function spawnBurst(state, x, y, colorKey, count) {
  if (!state || !state.particles) return;
  var n = Math.min(count || 10, 26);
  var rng = state.rng;
  for (var i = 0; i < n; i++) {
    if (state.particles.length >= BALANCE.maxParticles) state.particles.shift();
    var r1 = rng ? rng.next() : 0.5;
    var r2 = rng ? rng.next() : 0.5;
    var r3 = rng ? rng.next() : 0.5;
    var ang = (Math.PI * 2 * i) / n + (r1 - 0.5) * 0.6;
    var spd = 26 + r2 * 110;
    var life = 0.24 + r3 * 0.34;
    state.particles.push({
      x: wrapX(x), y: wrapY(y),
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: r2 < 0.4 ? 2.5 : 1.8,
      life: life,
      maxLife: life,
      colorKey: colorKey || "brightCyan"
    });
  }
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  if (!state || !state.shockwaves) return;
  if (state.shockwaves.length >= BALANCE.maxShockwaves) state.shockwaves.shift();
  state.shockwaves.push({
    x: wrapX(x), y: wrapY(y),
    r: 4,
    maxR: maxR || 44,
    life: 0.28,
    maxLife: 0.28,
    colorKey: colorKey || "brightCyan"
  });
}

function spawnPopup(state, x, y, text, colorKey) {
  if (!state || !state.popups) return;
  if (state.popups.length >= BALANCE.maxPopups) state.popups.shift();
  state.popups.push({
    x: clamp(x, 42, ARENA_W - 42),
    y: clamp(y, 16, ARENA_H - 12),
    vy: -20,
    text: String(text || ""),
    colorKey: colorKey || "brightFg",
    life: 1.0,
    maxLife: 1.0
  });
}

function spawnTelegraph(state, kind, x, y, x2, y2, duration, colorKey, width) {
  if (!state || !state.telegraphs) return;
  if (state.telegraphs.length >= BALANCE.maxTelegraphs) state.telegraphs.shift();
  var dur = Math.max(0.35, duration || BALANCE.telegraphSec);
  state.telegraphs.push({
    kind: kind || "ring", // "ring" | "line"
    x: x, y: y, x2: x2, y2: y2,
    width: width || 12,
    life: dur,
    maxLife: dur,
    colorKey: colorKey || "brightYellow"
  });
}

function triggerHitstop(state, sec) {
  if (!state) return;
  state.hitstopTimer = Math.max(state.hitstopTimer || 0, Math.min(0.09, sec || 0.04));
}

function triggerShake(state, mag, sec) {
  if (!state) return;
  state.shakeMag = Math.max(state.shakeMag || 0, mag || 3.8);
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
    p.x = wrapX(p.x + p.vx * dt);
    p.y = wrapY(p.y + p.vy * dt);
    p.vx *= (1 - Math.min(0.35, dt * 1.4));
    p.vy *= (1 - Math.min(0.35, dt * 1.4));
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
  for (var t = state.telegraphs.length - 1; t >= 0; t--) {
    state.telegraphs[t].life -= dt;
    if (state.telegraphs[t].life <= 0) state.telegraphs.splice(t, 1);
  }
}

function renderTelegraphs(ctx, ox, oy, state, pal) {
  for (var i = 0; i < state.telegraphs.length; i++) {
    var tg = state.telegraphs[i];
    var frac = clamp(1 - tg.life / tg.maxLife, 0, 1);
    var pulse = 0.35 + 0.55 * Math.abs(Math.sin(state.time * 22 + i));
    var col = palColor(pal, tg.colorKey);
    if (tg.kind === "ring") {
      var r = 6 + (1 - frac) * (tg.width || 24);
      ctx.globalAlpha = pulse * 0.85;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox + tg.x, oy + tg.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = 0.28 + 0.55 * frac * pulse;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, (tg.width || 2) * (0.4 + 0.6 * frac));
      ctx.beginPath();
      ctx.moveTo(ox + tg.x, oy + tg.y);
      ctx.lineTo(ox + tg.x2, oy + tg.y2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function renderEffects(ctx, ox, oy, state, pal) {
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(oy + pt.y), pt.size || 2, pt.size || 2);
  }
  ctx.globalAlpha = 1;

  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(oy + pop.y) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(oy + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function getRankInfo(combo) {
  if (combo >= 24) return { grade: "S+", mult: 2.0, color: "brightYellow" };
  if (combo >= 16) return { grade: "S",  mult: 1.75, color: "brightYellow" };
  if (combo >= 12) return { grade: "A",  mult: 1.5, color: "brightGreen" };
  if (combo >= 8)  return { grade: "B",  mult: 1.3, color: "brightCyan" };
  if (combo >= 4)  return { grade: "C",  mult: 1.15, color: "accent" };
  return { grade: "D", mult: 1.0, color: "fg" };
}

function registerKillScore(state, basePts, x, y, label, colorKey) {
  state.combo++;
  state.comboTimer = BALANCE.comboDuration;
  if (state.combo > (state.maxCombo || 0)) state.maxCombo = state.combo;
  if (state.combo >= BALANCE.overclockCombo && !state.overclocked) {
    state.overclocked = true;
    spawnPopup(state, state.ship.x, state.ship.y - 16, "DRIFT OVERCLOCK!", "brightGreen");
    spawnShockwave(state, state.ship.x, state.ship.y, 46, "brightGreen");
    emitSfx(state, "levelup");
  }
  var rank = getRankInfo(state.combo);
  var pts = Math.round(basePts * rank.mult);
  state.score += pts;
  if (label) spawnPopup(state, x, y, label, colorKey || "brightGreen");
  return pts;
}

function registerGraze(state, x, y) {
  if ((state.grazeCd || 0) > 0) return;
  state.grazeCd = BALANCE.grazeCooldown;
  state.grazeCount = (state.grazeCount || 0) + 1;
  state.score += BALANCE.grazeScore;
  state.comboTimer = Math.max(state.comboTimer || 0, 2.0);
  spawnBurst(state, (x + state.ship.x) * 0.5, (y + state.ship.y) * 0.5, "brightCyan", 4);
  emitSfx(state, "coin");
}

function stepCombo(state, dt) {
  if (state.grazeCd > 0) state.grazeCd = Math.max(0, state.grazeCd - dt);
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.combo = 0;
      state.overclocked = false;
    }
  }
}

function fireEnemyBullet(state, x, y, vx, vy, opts) {
  opts = opts || {};
  var sec = getSectorIdx(state.wave);
  var loop = getLoopCount(state.wave);
  var isBoss = !!opts.fromBoss;
  var cap = (isBoss ? BALANCE.bossBulletMax[sec] : BALANCE.enemyBulletMax[sec]) + Math.min(4, loop * 2);
  if (state.ufoBullets.length >= cap) return false;

  if (!opts.ignoreSeal && state.ship) {
    if (wrapDist(x, y, state.ship.x, state.ship.y) < BALANCE.pointBlankSealDist) {
      return false;
    }
  }

  var spdCap = BALANCE.enemyBulletSpeedCap[sec] + Math.min(26, loop * 10);
  var spd = Math.sqrt(vx * vx + vy * vy);
  if (spd > spdCap && spd > 0.001) {
    var s = spdCap / spd;
    vx *= s; vy *= s;
  }

  state.ufoBullets.push({
    x: wrapX(x), y: wrapY(y),
    vx: vx, vy: vy,
    r: opts.r || 2.6,
    life: opts.life || 2.2,
    color: opts.color || (isBoss ? "brightYellow" : "brightRed"),
    fromBoss: isBoss,
    grazed: false
  });
  return true;
}

function spawnPowerup(state, x, y, forceKind) {
  if (state.powerups.length >= 5) return;
  var kind = forceKind || "";
  var sh = state.ship;
  var rng = state.rng;
  if (!kind) {
    var sinceUp = (state.lastUpgradeDropTime === null || state.lastUpgradeDropTime === undefined)
      ? 999 : ((state.time || 0) - state.lastUpgradeDropTime);
    if (sh && sh.weaponLv < MAX_WEAPON_LV && sinceUp >= BALANCE.upgradeDropMinSec && rng && rng.next() < 0.50) {
      kind = "upgrade";
      state.lastUpgradeDropTime = state.time || 0;
    } else {
      var pool = ["spread", "rail", "shield", "overdrive"];
      kind = pool[rng ? rng.int(0, pool.length - 1) : 0];
    }
  } else if (kind === "upgrade") {
    state.lastUpgradeDropTime = state.time || 0;
  }

  var meta = {
    upgrade:   { label: "CANNON LV UP!",  color: "brightYellow", short: "UP" },
    spread:    { label: "TRIPLE CANNON!", color: "brightCyan",   short: "SP" },
    rail:      { label: "RAIL LASER!",    color: "brightMagenta",short: "RL" },
    shield:    { label: "ENERGY SHIELD!", color: "brightGreen",  short: "SH" },
    overdrive: { label: "OVERCLOCK!",     color: "accent",       short: "OC" }
  }[kind] || { label: "TRIPLE CANNON!", color: "brightCyan", short: "SP" };

  state.powerups.push({
    x: wrapX(x), y: wrapY(y),
    kind: kind,
    label: meta.label,
    color: meta.color,
    short: meta.short,
    life: 12.0
  });
}

function applyShipDamage(state, cause) {
  var sh = state.ship;
  if (!sh || sh.invuln > 0 || state.phase === "gameover") return false;

  // Energy Shield absorbs 1 lethal hit cleanly!
  if (sh.shieldTimer > 0) {
    sh.shieldTimer = 0;
    sh.invuln = 1.15;
    triggerShake(state, 3.5, 0.20);
    triggerFlash(state, "brightGreen", 0.05);
    spawnShockwave(state, sh.x, sh.y, 46, "brightGreen");
    spawnPopup(state, sh.x, sh.y - 14, "SHIELD ABSORBED!", "brightGreen");
    emitSfx(state, "hurt");
    return true;
  }

  state.lives--;
  sh.invuln = BALANCE.respawnInvulnSec;
  sh.powerKind = "";
  sh.powerTimer = 0;
  var secFloor = getSectorIdx(state.wave) >= 2 ? 2 : 1;
  sh.weaponLv = Math.max(secFloor, (sh.weaponLv || 1) - 1);
  state.combo = 0;
  state.comboTimer = 0;
  state.overclocked = false;
  triggerHitstop(state, 0.06);
  triggerShake(state, 4.8, 0.28);
  triggerFlash(state, "brightRed", 0.08);
  spawnBurst(state, sh.x, sh.y, "brightRed", 22);
  spawnShockwave(state, sh.x, sh.y, 50, "brightRed");
  // Clear immediate point-blank bullets & push rocks back softly on respawn for fair recovery
  for (var i = state.ufoBullets.length - 1; i >= 0; i--) {
    if (wrapDist(state.ufoBullets[i].x, state.ufoBullets[i].y, sh.x, sh.y) < 76) {
      state.ufoBullets.splice(i, 1);
    }
  }
  if (state.telemetry) {
    state.telemetry.hitsTaken++;
    if (state.time < 15.0) state.telemetry.earlyHits++;
    if (cause) state.telemetry.hitCauses[cause] = (state.telemetry.hitCauses[cause] || 0) + 1;
  }
  emitSfx(state, state.lives > 0 ? "hurt" : "gameover");
  if (state.lives <= 0) {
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
    maxEnemyBullets: 0,
    maxParticles: 0,
    bossStartTime: 0,
    bossClearTimes: [],
    wavesCleared: 0,
    grazeTotal: 0,
    warpsUsed: 0
  };
}

function recordTelemetry(state) {
  if (!state || !state.telemetry) return;
  if (state.ufoBullets.length > state.telemetry.maxEnemyBullets) {
    state.telemetry.maxEnemyBullets = state.ufoBullets.length;
  }
  if (state.particles.length > state.telemetry.maxParticles) {
    state.telemetry.maxParticles = state.particles.length;
  }
  state.telemetry.grazeTotal = state.grazeCount || 0;
}
