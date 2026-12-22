.pragma library

// =============================================================================
// KERNEL DEFENDERS — Core Mechanics, Unified BALANCE Contract, RNG & VFX
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ctx.ellipse/roundRect).
// =============================================================================

var WORLD_HEIGHT = 292;
var PLAY_W = 420;
var TOP_BAR_H = 22;
var BOT_BAR_H = 14;
var PLAY_TOP = TOP_BAR_H + 2;
var PLAY_BOTTOM = WORLD_HEIGHT - BOT_BAR_H - 2;

var SHIP_Y = 258;
var BUNKER_Y = 222;
var PLAYER_HIT_R = 6;
var GRAZE_R = 16;
var MAX_LIVES = 5;
var MAX_WEAPON_LV = 3;

var BALANCE = {
  // Bullet speed & density ceilings by sector (0..3)
  enemyBulletSpeedCap: [134, 156, 176, 194],
  enemyBulletMax: [9, 13, 16, 19],
  bossBulletMax: [14, 17, 20, 23],
  // Fairness & readability guarantees
  pointBlankSealDist: 48,      // Enemies/divers cannot fire within 48px of player
  diveTelegraphSec: 0.58,      // Dive-bomber lock-on warning before swoop
  beamTelegraphSec: 0.78,      // Tractor beam & boss laser warning before active
  spawnInvulnSec: 1.55,        // Respawn invulnerability window
  dropInInvulnSec: 1.35,       // Drop-in invulnerability window
  // Player feel & weapon cadence
  playerSpeed: 198,
  dashSpeed: 335,
  dashDuration: 0.22,
  dashInvuln: 0.30,
  dashCooldown: 1.08,
  // Scoring & Overclock loop
  overclockCombo: 8,
  comboDuration: 3.1,
  grazeScore: 25,
  grazeCooldown: 0.14,
  diveKillMult: 1.8,
  // Bunker repair cadence
  bunkerWaveRegen: 0.22,
  bunkerBonusThreshold: 0.55,
  // Powerup pacing
  powerDuration: 9.8,
  diveDropChance: 0.26,
  gridDropChance: 0.06,
  upgradeDropMinSec: 22.0,
  // Boss HP tuning by sector (0..3)
  bossHp: [46, 62, 110, 116],
  bossSubHp: [12, 17, 28, 28],
  // VFX & SFX caps
  maxParticles: 160,
  maxShockwaves: 16,
  maxPopups: 24,
  maxTelegraphs: 14,
  sfxCooldown: 0.045
};

var BUG_POPUPS = [
  "FIXED: segfault",
  "PATCHED: X11",
  "0 LEAKS!",
  "RACE RESOLVED",
  "CLEAN BUILD!",
  "NO OOM!",
  "IRQ HANDLED",
  "SYNC OK!"
];

var POWERUP_SPECS = [
  { kind: "upgrade", label: "+KERNEL LV UP!",   color: "brightYellow", short: "UP" },
  { kind: "spread",  label: "+hyprland SPREAD", color: "brightCyan",   short: "SP" },
  { kind: "laser",   label: "+ripgrep LASER",   color: "brightMagenta",short: "LS" },
  { kind: "rapid",   label: "+pacman RAPID",    color: "brightYellow", short: "RP" },
  { kind: "wingman", label: "+daemon WINGMAN",  color: "accent",       short: "WM" },
  { kind: "repair",  label: "+btop SHIELDS!",   color: "brightGreen",  short: "SH" }
];

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

// Deterministic Mulberry32 PRNG
function makeRng(seed) {
  var s = (Number(seed) >>> 0) || 133791;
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

function getSectorIdx(wave) {
  var w = Math.max(1, wave || 1);
  return Math.floor((w - 1) / 3) % 4;
}

function getLoopCount(wave) {
  var w = Math.max(1, wave || 1);
  return Math.floor((w - 1) / 12);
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
  var n = Math.min(count || 8, 28);
  var rng = state.rng;
  for (var i = 0; i < n; i++) {
    if (state.particles.length >= BALANCE.maxParticles) state.particles.shift();
    var r1 = rng ? rng.next() : 0.5;
    var r2 = rng ? rng.next() : 0.5;
    var r3 = rng ? rng.next() : 0.5;
    var ang = (Math.PI * 2 * i) / n + (r1 - 0.5) * 0.6;
    var spd = 28 + r2 * 104;
    var life = 0.24 + r3 * 0.34;
    state.particles.push({
      x: x, y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: r2 < 0.42 ? 3 : 2,
      life: life,
      maxLife: life,
      colorKey: colorKey || "accent"
    });
  }
}

function spawnGrazeSparks(state, x, y) {
  spawnBurst(state, x, y, "brightCyan", 4);
}

function spawnPopup(state, x, y, text, colorKey) {
  if (!state || !state.popups) return;
  if (state.popups.length >= BALANCE.maxPopups) state.popups.shift();
  state.popups.push({
    x: clamp(x, 42, PLAY_W - 42),
    y: clamp(y, PLAY_TOP + 12, PLAY_BOTTOM - 10),
    vy: -24,
    text: String(text || ""),
    colorKey: colorKey || "brightFg",
    life: 0.95,
    maxLife: 0.95
  });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  if (!state || !state.shockwaves) return;
  if (state.shockwaves.length >= BALANCE.maxShockwaves) state.shockwaves.shift();
  state.shockwaves.push({
    x: x, y: y,
    r: 4,
    maxR: maxR || 44,
    life: 0.28,
    maxLife: 0.28,
    colorKey: colorKey || "cyan"
  });
}

function triggerHitstop(state, sec) {
  if (!state) return;
  state.hitstopTimer = Math.max(state.hitstopTimer || 0, Math.min(0.10, sec || 0.04));
}

function triggerShake(state, mag, sec) {
  if (!state) return;
  state.shakeMag = Math.max(state.shakeMag || 0, mag || 3);
  state.shakeTime = Math.max(state.shakeTime || 0, sec || 0.18);
}

function triggerFlash(state, colorKey, sec) {
  if (!state) return;
  state.impactFlashColor = colorKey || "cyan";
  state.impactFlashTimer = Math.max(state.impactFlashTimer || 0, sec || 0.05);
}

function spawnTelegraph(state, kind, x, y, x2, y2, duration, colorKey, width) {
  if (!state || !state.telegraphs) return;
  if (state.telegraphs.length >= BALANCE.maxTelegraphs) state.telegraphs.shift();
  var dur = Math.max(0.35, duration || BALANCE.diveTelegraphSec);
  state.telegraphs.push({
    kind: kind || "line", // "line" | "cone" | "ring"
    x: x, y: y,
    x2: x2, y2: y2,
    width: width || 12,
    life: dur,
    maxLife: dur,
    colorKey: colorKey || "brightYellow"
  });
}

function updateTelegraphs(state, dt) {
  if (!state || !state.telegraphs) return;
  for (var i = state.telegraphs.length - 1; i >= 0; i--) {
    state.telegraphs[i].life -= dt;
    if (state.telegraphs[i].life <= 0) state.telegraphs.splice(i, 1);
  }
}

function renderTelegraphs(ctx, ox, shakeY, state, pal) {
  if (!state || !state.telegraphs) return;
  for (var i = 0; i < state.telegraphs.length; i++) {
    var tg = state.telegraphs[i];
    var frac = clamp(1 - tg.life / tg.maxLife, 0, 1);
    var pulse = 0.35 + 0.55 * Math.abs(Math.sin(state.time * 22 + i));
    var col = palColor(pal, tg.colorKey);
    ctx.save();
    if (tg.kind === "ring") {
      var r = 6 + (1 - frac) * (tg.width || 16);
      ctx.globalAlpha = pulse * 0.85;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox + tg.x, tg.y + shakeY, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tg.kind === "cone") {
      ctx.globalAlpha = 0.14 + 0.18 * pulse;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(ox + tg.x - 4, tg.y + shakeY);
      ctx.lineTo(ox + tg.x + 4, tg.y + shakeY);
      ctx.lineTo(ox + tg.x2 + tg.width * 0.5, tg.y2 + shakeY);
      ctx.lineTo(ox + tg.x2 - tg.width * 0.5, tg.y2 + shakeY);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.55 + 0.35 * frac;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.globalAlpha = 0.30 + 0.55 * frac * pulse;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, (tg.width || 2) * (0.4 + 0.6 * frac));
      ctx.beginPath();
      ctx.moveTo(ox + tg.x, tg.y + shakeY);
      ctx.lineTo(ox + tg.x2, tg.y2 + shakeY);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= (1 - Math.min(0.4, dt * 1.4));
    p.vy *= (1 - Math.min(0.4, dt * 1.4));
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
  updateTelegraphs(state, dt);
}

function renderEffects(ctx, ox, shakeY, state, pal) {
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + sw.x, sw.y + shakeY, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + pt.x), Math.round(pt.y + shakeY), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(pop.y + shakeY) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(pop.y + shakeY));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function getRankInfo(combo) {
  if (combo >= 24) return { grade: "S+", mult: 2.0, color: "brightYellow" };
  if (combo >= 16) return { grade: "S",  mult: 1.75, color: "brightYellow" };
  if (combo >= 12) return { grade: "A",  mult: 1.5, color: "brightGreen" };
  if (combo >= 8)  return { grade: "B",  mult: 1.35, color: "brightCyan" };
  if (combo >= 4)  return { grade: "C",  mult: 1.15, color: "accent" };
  return { grade: "D", mult: 1.0, color: "fg" };
}

function registerKillScore(state, basePts, x, y, isDive) {
  state.combo++;
  state.comboTimer = BALANCE.comboDuration;
  if (state.combo > (state.maxCombo || 0)) state.maxCombo = state.combo;
  if (state.combo >= BALANCE.overclockCombo && !state.overclocked) {
    state.overclocked = true;
    spawnPopup(state, state.ship.x, state.ship.y - 18, "OVERCLOCK SURGE!", "brightGreen");
    spawnShockwave(state, state.ship.x, state.ship.y, 44, "brightGreen");
    emitSfx(state, "levelup");
  }
  var rank = getRankInfo(state.combo);
  var diveMult = isDive ? BALANCE.diveKillMult : 1.0;
  var pts = Math.round(basePts * rank.mult * diveMult);
  state.score += pts;
  if (isDive || state.combo % 5 === 0) {
    var msg = isDive ? ("INTERCEPT +" + pts) : BUG_POPUPS[state.popupIdx % BUG_POPUPS.length];
    state.popupIdx++;
    spawnPopup(state, x, y, msg, isDive ? "brightYellow" : "brightGreen");
  }
  return pts;
}

function registerGraze(state, bx, by) {
  var sh = state.ship;
  if ((state.grazeCd || 0) > 0) return;
  state.grazeCd = BALANCE.grazeCooldown;
  state.grazeCount = (state.grazeCount || 0) + 1;
  var bonus = sh.dashTimer > 0 ? BALANCE.grazeScore * 2 : BALANCE.grazeScore;
  state.score += bonus;
  state.comboTimer = Math.max(state.comboTimer, 1.8);
  if (sh.dashTimer > 0) {
    state.combo++;
    if (state.combo >= BALANCE.overclockCombo && !state.overclocked) {
      state.overclocked = true;
      spawnPopup(state, sh.x, sh.y - 18, "DASH OVERCLOCK!", "brightCyan");
    }
  }
  spawnGrazeSparks(state, (bx + sh.x) * 0.5, (by + sh.y) * 0.5);
  emitSfx(state, "coin");
}

function stepComboAndOverclock(state, dt) {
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
  var maxCap = (isBoss ? BALANCE.bossBulletMax[sec] : BALANCE.enemyBulletMax[sec]) + Math.min(4, loop * 2);
  if (state.enemyBullets.length >= maxCap) return false;

  // Point-blank seal: prevent unfair insta-hit spawns right on top of the ship
  var sh = state.ship;
  if (!opts.ignoreSeal && sh) {
    var dx = x - sh.x;
    var dy = y - sh.y;
    if (dx * dx + dy * dy < BALANCE.pointBlankSealDist * BALANCE.pointBlankSealDist) {
      return false;
    }
  }

  var spdCap = BALANCE.enemyBulletSpeedCap[sec] + Math.min(28, loop * 12);
  var spd = Math.sqrt(vx * vx + vy * vy);
  if (spd > spdCap && spd > 0.001) {
    var s = spdCap / spd;
    vx *= s;
    vy *= s;
  }

  state.enemyBullets.push({
    x: x,
    y: y,
    vx: vx,
    vy: vy,
    r: opts.r || 2.5,
    kind: opts.kind || (isBoss ? "plasma" : "bolt"), // "bolt" | "plasma" | "orb"
    color: opts.color || (isBoss ? "brightYellow" : "brightRed"),
    grazed: false,
    fromBoss: isBoss,
    damageBunker: opts.damageBunker !== undefined ? opts.damageBunker : (isBoss ? 2 : 1),
    bunkerRadius: opts.bunkerRadius !== undefined ? opts.bunkerRadius : (isBoss ? 5.2 : 3.8)
  });
  return true;
}

function spawnPowerup(state, x, y, forceKind) {
  if (state.powerups.length >= 6) return;
  var kind = forceKind || "";
  if (!kind) {
    var rng = state.rng;
    var sh = state.ship;
    var timeSinceUp = (state.time || 0) - (state.lastUpgradeDropTime || 0);
    var sectorCap = (state.wave || 1) <= 3 ? 2 : MAX_WEAPON_LV;
    // Pace weapon level upgrades cleanly across sectors (LV2 in S1, LV3 in S2+)
    if (sh && sh.weaponLv < sectorCap && timeSinceUp >= BALANCE.upgradeDropMinSec && rng.next() < 0.44) {
      kind = "upgrade";
      state.lastUpgradeDropTime = state.time || 0;
    } else {
      var pool = ["spread", "laser", "rapid", "repair"];
      // Slightly weight repair if bunkers are heavily damaged
      if (state.bunkerIntegrity !== undefined && state.bunkerIntegrity < 0.48 && rng.next() < 0.32) {
        kind = "repair";
      } else if (sh && !sh.wingman && rng.next() < 0.08) {
        kind = "wingman";
      } else {
        kind = pool[rng.int(0, pool.length - 1)];
      }
    }
  } else if (kind === "upgrade") {
    state.lastUpgradeDropTime = state.time || 0;
  }

  var spec = POWERUP_SPECS[0];
  for (var i = 0; i < POWERUP_SPECS.length; i++) {
    if (POWERUP_SPECS[i].kind === kind) { spec = POWERUP_SPECS[i]; break; }
  }
  state.powerups.push({
    x: clamp(x, 26, PLAY_W - 26),
    y: clamp(y, PLAY_TOP + 10, BUNKER_Y - 12),
    vy: 66,
    kind: spec.kind,
    label: spec.label,
    color: spec.color,
    short: spec.short
  });
}

function tryDropPowerup(state, x, y, isDive, guaranteedKind) {
  if (guaranteedKind) {
    spawnPowerup(state, x, y, guaranteedKind);
    return;
  }
  var chance = isDive ? BALANCE.diveDropChance : BALANCE.gridDropChance;
  if (state.rng && state.rng.next() < chance) {
    spawnPowerup(state, x, y, "");
  }
}

function renderPowerups(ctx, ox, shakeY, state, pal) {
  for (var i = 0; i < state.powerups.length; i++) {
    var p = state.powerups[i];
    var px = Math.round(ox + p.x);
    var py = Math.round(p.y + shakeY);
    var col = palColor(pal, p.color);
    var pulse = 0.72 + 0.28 * Math.sin(state.time * 10 + i);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = col;
    ctx.fillRect(px - 7, py - 6, 14, 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(px - 5, py - 4, 10, 8);
    ctx.font = "bold 5.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = col;
    ctx.fillText(p.short || "+", px, py + 2);
  }
  ctx.textAlign = "left";
}

function applyDamageToShip(state, cause) {
  var sh = state.ship;
  if (!sh || sh.invuln > 0 || state.phase === "gameover") return false;

  // Wingman drone absorbs 1 lethal hit cleanly!
  if (sh.wingman) {
    sh.wingman = false;
    sh.invuln = 1.05;
    if (state.telemetry) {
      state.telemetry.wingmanBlocks = (state.telemetry.wingmanBlocks || 0) + 1;
    }
    triggerShake(state, 3.5, 0.20);
    triggerFlash(state, "accent", 0.05);
    spawnBurst(state, sh.x + (sh.wingmanSide || 1) * 16, sh.y + 2, "accent", 14);
    spawnShockwave(state, sh.x, sh.y, 38, "accent");
    spawnPopup(state, sh.x, sh.y - 16, "WINGMAN SHIELDED!", "accent");
    emitSfx(state, "hurt");
    return true;
  }

  state.lives--;
  sh.invuln = BALANCE.spawnInvulnSec;
  sh.powerKind = "";
  sh.powerTimer = 0;
  // Drop weapon 1 tier on death, but preserve a sector floor so S3/S4 never death-spiral
  var secFloor = Math.min(2, getSectorIdx(state.wave) >= 2 ? 2 : 1);
  sh.weaponLv = Math.max(secFloor, (sh.weaponLv || 1) - 1);
  state.combo = 0;
  state.overclocked = false;
  triggerHitstop(state, 0.06);
  triggerShake(state, 5.0, 0.28);
  triggerFlash(state, "brightRed", 0.08);
  spawnBurst(state, sh.x, sh.y, "brightRed", 22);
  spawnShockwave(state, sh.x, sh.y, 48, "brightRed");
  // Clear immediate point-blank bullets so respawn is 100% fair
  for (var i = state.enemyBullets.length - 1; i >= 0; i--) {
    var eb = state.enemyBullets[i];
    if (Math.abs(eb.x - sh.x) < 62 && eb.y > BUNKER_Y - 12) {
      state.enemyBullets.splice(i, 1);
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
    wingmanBlocks: 0,
    hitCauses: {},
    maxEnemyBullets: 0,
    maxParticles: 0,
    bossStartTime: 0,
    bossClearTimes: [],
    wavesCleared: 0,
    grazeTotal: 0
  };
}

function recordTelemetry(state) {
  if (!state || !state.telemetry) return;
  if (state.enemyBullets.length > state.telemetry.maxEnemyBullets) {
    state.telemetry.maxEnemyBullets = state.enemyBullets.length;
  }
  if (state.particles.length > state.telemetry.maxParticles) {
    state.telemetry.maxParticles = state.particles.length;
  }
  state.telemetry.grazeTotal = state.grazeCount || 0;
}
