.pragma library

// =============================================================================
// SILICON RAID — Game Mechanics, Balance Contract, Scoring, Fairness & Juice
// =============================================================================

var WORLD_HEIGHT = 292;
var TOP_BAR_H = 22;
var BOT_BAR_H = 14;
var ARENA_W = 244;
var ARENA_H = 256; // 292 - 22 - 14

var PLAYER_HIT_R = 3.4;
var GRAZE_R = 14.0;
var MAX_WEAPON_LV = 4;
var MAX_SHIELDS = 4;
var MAX_BOMBS = 5;

var BALANCE = {
  bulletCaps: {
    curtain: [72, 82, 92, 102],
    aimed: [84, 95, 106, 118],
    snipe: [122, 134, 146, 160],
    hardMaxSpeed: {
      curtain: 135,
      aimed: 155,
      snipe: 205
    },
    loopSpeedStep: 0.12,
    loopSpeedCap: 1.30
  },
  entityCaps: {
    maxEBullets: [56, 76, 98, 120],
    loopMaxEBullets: 145,
    maxAirEnemies: [9, 11, 13, 15],
    loopMaxAirEnemies: 16,
    maxGroundUnits: [3, 4, 4, 5],
    loopMaxGroundUnits: 5,
    maxCarriers: [1, 1, 1, 1]
  },
  telegraphMin: {
    snipe: 0.45,
    dive: 0.45,
    laser: 0.62,
    rail: 0.65,
    bossBeam: 0.55,
    bossPhase: 0.85,
    hazard: 1.20
  },
  hpScale: {
    sectorStep: 0.28,
    loopStep: 0.48,
    bossLoopStep: 0.50
  },
  pickupPacing: {
    initialWeaponCd: 8.5,
    weaponCd: [8.5, 16.5, 28.0],
    weaponCdByLv: [8.5, 8.5, 16.5, 24.0, 22.0],
    pityThreshold: -5.0,
    recoveryMaxCd: 4.0,
    sectorFloorCd: 2.0,
    shieldCd: 22.0,
    bombCd: 55.0,
    grazePerBomb: 50
  },
  hitFairness: {
    hitInvuln: 2.3,
    dropInInvuln: 2.2,
    empInvuln: 1.6,
    bulletClearR: 72,
    comboKeepRatio: 0.5
  },
  overclock: {
    threshold: 100,
    duration: 6.0,
    bonusMult: 1.0,
    fireCdScale: 0.84
  },
  fxCaps: {
    particles: 180,
    shockwaves: 24,
    popups: 20,
    pickups: 56,
    telegraphs: 24,
    maxHitstop: 0.09,
    maxShakeMag: 5.5,
    maxFlashAlpha: 0.22
  },
  bossDurationWindow: {
    min: 20,
    targetMin: 22,
    targetMax: 40,
    max: 44
  }
};

var SFX_COOLDOWNS = {
  move: 0.06,
  dash: 0.15,
  pkg: 0.045,
  victory: 0,
  levelup: 0,
  tspin: 0,
  stomp: 0.04,
  clear2: 0.05,
  clear3: 0.05,
  clock: 0.22,
  bosshit: 0.095,
  bossko: 0,
  tetris: 0,
  hurt: 0,
  dropin: 0,
  gameover: 0
};

var RANK_TABLE = [
  { rank: "D",  minChain: 0,  mult: 1.0, colorKey: "fg",            nextAt: 4 },
  { rank: "C",  minChain: 4,  mult: 1.5, colorKey: "brightGreen",   nextAt: 10 },
  { rank: "B",  minChain: 10, mult: 2.0, colorKey: "brightCyan",    nextAt: 20 },
  { rank: "A",  minChain: 20, mult: 2.5, colorKey: "accent",        nextAt: 35 },
  { rank: "S",  minChain: 35, mult: 3.0, colorKey: "brightYellow",  nextAt: 55 },
  { rank: "S+", minChain: 55, mult: 4.0, colorKey: "brightMagenta", nextAt: 80 }
];

// =============================================================================
// CORE UTILITIES & VALIDATED SFX
// =============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function makeRng(seed) {
  var s = (seed >>> 0) || 133791;
  return function() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function palColor(pal, key) {
  if (!pal) return "";
  switch (key) {
    case "accent": return pal.accent;
    case "orange": return pal.orange;
    case "yellow": return pal.yellow;
    case "cyan": return pal.cyan;
    case "green": return pal.green;
    case "blue": return pal.blue;
    case "magenta": return pal.magenta;
    case "red": return pal.red;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    case "fg": return pal.fg;
    case "darkFg": return pal.darkFg;
    case "muted": return pal.muted;
    case "bg": return pal.bg;
    case "darkBg": return pal.darkBg;
    case "darkerBg": return pal.darkerBg;
    case "lightBg": return pal.lightBg;
    default: return pal.brightFg;
  }
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (!(name in SFX_COOLDOWNS)) return;
  var cd = SFX_COOLDOWNS[name];
  if (cd > 0) {
    if (!state.sfxCooldowns) state.sfxCooldowns = {};
    var now = state.time || 0;
    var last = state.sfxCooldowns[name];
    if (typeof last === "number" && now - last < cd) return;
    state.sfxCooldowns[name] = now;
  }
  if (state.sfxQueue.length < 18) {
    state.sfxQueue.push({ name: name, extra: extra || 0 });
  }
}

function nextRand(state) {
  return (state && typeof state.rng === "function") ? state.rng() : Math.random();
}

function nextFxRand(state) {
  return (state && typeof state.fxRng === "function") ? state.fxRng() : Math.random();
}

// =============================================================================
// JUICE & POOLED VISUAL EFFECTS
// =============================================================================
function spawnBurst(state, x, y, colorKey, count, speedScale) {
  if (!state || !state.particles) return;
  var sc = speedScale || 1.0;
  var n = Math.max(1, count || 1);
  for (var i = 0; i < n; i++) {
    if (state.particles.length >= BALANCE.fxCaps.particles) break;
    var ang = (Math.PI * 2 * i) / n + (nextFxRand(state) - 0.5) * 0.6;
    var spd = (24 + nextFxRand(state) * 88) * sc;
    var life = 0.22 + nextFxRand(state) * 0.30;
    state.particles.push({
      x: x,
      y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      drag: 0.96,
      life: life,
      maxLife: life,
      size: (i % 3 === 0) ? 2.4 : 1.5,
      shape: "square",
      colorKey: colorKey || "brightCyan"
    });
  }
}

function spawnGrazeSparks(state, x, y, px, py, colorKey) {
  if (!state || !state.particles) return;
  var dx = x - px;
  var dy = y - py;
  var baseAng = Math.atan2(dy, dx);
  for (var i = 0; i < 3; i++) {
    if (state.particles.length >= BALANCE.fxCaps.particles) break;
    var tang = baseAng + (i === 0 ? 1.15 : (i === 1 ? -1.15 : 0)) + (nextFxRand(state) - 0.5) * 0.5;
    var spd = 48 + nextFxRand(state) * 52;
    var life = 0.16 + nextFxRand(state) * 0.12;
    state.particles.push({
      x: x,
      y: y,
      vx: Math.cos(tang) * spd,
      vy: Math.sin(tang) * spd,
      drag: 0.92,
      life: life,
      maxLife: life,
      size: i === 2 ? 2.0 : 1.4,
      shape: "spark",
      colorKey: (i % 2 === 0) ? (colorKey || "brightCyan") : "brightYellow"
    });
  }
}

function spawnShockwave(state, x, y, maxR, colorKey, lineW) {
  if (!state || !state.shockwaves) return;
  if (state.shockwaves.length >= BALANCE.fxCaps.shockwaves) {
    state.shockwaves.shift();
  }
  state.shockwaves.push({
    x: x,
    y: y,
    r: 4,
    maxR: maxR || 44,
    life: 0.34,
    maxLife: 0.34,
    lineW: lineW || 2.0,
    colorKey: colorKey || "brightCyan"
  });
}

function spawnPopup(state, x, y, text, colorKey) {
  if (!state || !state.popups) return;
  if (state.popups.length >= BALANCE.fxCaps.popups) {
    state.popups.shift();
  }
  var px = clamp(x, 30, ARENA_W - 30);
  var py = clamp(y, 18, ARENA_H - 18);
  for (var i = state.popups.length - 1; i >= 0; i--) {
    var existing = state.popups[i];
    if (existing.life > existing.maxLife * 0.65 &&
        Math.abs(existing.x - px) < 28 &&
        Math.abs(existing.y - py) < 10) {
      py = clamp(existing.y - 10, 16, ARENA_H - 18);
    }
  }
  state.popups.push({
    x: px,
    y: py,
    vy: -22,
    text: text,
    colorKey: colorKey || "brightFg",
    life: 1.05,
    maxLife: 1.05
  });
}

function triggerHitstop(state, sec) {
  if (!state) return;
  var clamped = clamp(sec || 0, 0, BALANCE.fxCaps.maxHitstop);
  state.hitstopTimer = Math.max(state.hitstopTimer || 0, clamped);
}

function triggerShake(state, mag, dur) {
  if (!state) return;
  var cMag = clamp(mag || 0, 0, BALANCE.fxCaps.maxShakeMag);
  var cDur = clamp(dur || 0, 0, 0.75);
  if (cDur <= 0 || cMag <= 0) return;
  if ((state.shakeTime || 0) <= 0 || cMag >= (state.shakeMag || 0)) {
    state.shakeMag = cMag;
  }
  if (cDur > (state.shakeTime || 0)) {
    state.shakeTime = cDur;
    state.shakeMaxTime = cDur;
  } else if (!state.shakeMaxTime) {
    state.shakeMaxTime = state.shakeTime;
  }
}

function triggerFlash(state, colorKey, dur) {
  if (!state) return;
  var cDur = clamp(dur || 0, 0, 0.22);
  if (cDur >= (state.impactFlashTimer || 0)) {
    state.impactFlashTimer = cDur;
    state.impactFlashColor = colorKey || "brightCyan";
  }
}

function updateEffects(state, dt) {
  if (!state) return;
  if (state.particles) {
    var dragPow = Math.pow(0.95, dt * 60);
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      if (pt.drag) {
        pt.vx *= dragPow;
        pt.vy *= dragPow;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }
  if (state.shockwaves) {
    for (var si = state.shockwaves.length - 1; si >= 0; si--) {
      var sw = state.shockwaves[si];
      sw.life -= dt;
      if (sw.life <= 0) {
        state.shockwaves.splice(si, 1);
        continue;
      }
      var t = 1 - sw.life / Math.max(0.001, sw.maxLife);
      sw.r = 4 + (sw.maxR - 4) * (1 - (1 - t) * (1 - t));
    }
  }
  if (state.popups) {
    for (var pi = state.popups.length - 1; pi >= 0; pi--) {
      var pop = state.popups[pi];
      pop.life -= dt;
      if (pop.life <= 0) {
        state.popups.splice(pi, 1);
        continue;
      }
      pop.y += pop.vy * dt;
    }
  }
}

function renderEffects(ctx, ox, oy, state, pal) {
  if (!state) return;
  var i;
  if (state.shockwaves) {
    for (i = 0; i < state.shockwaves.length; i++) {
      var sw = state.shockwaves[i];
      ctx.strokeStyle = palColor(pal, sw.colorKey);
      ctx.globalAlpha = Math.max(0, sw.life / Math.max(0.001, sw.maxLife)) * 0.85;
      ctx.lineWidth = sw.lineW;
      ctx.beginPath();
      ctx.arc(ox + sw.x, oy + sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  if (state.particles) {
    for (i = 0; i < state.particles.length; i++) {
      var pt = state.particles[i];
      ctx.globalAlpha = Math.max(0, pt.life / Math.max(0.001, pt.maxLife));
      ctx.fillStyle = palColor(pal, pt.colorKey);
      if (pt.shape === "spark") {
        ctx.strokeStyle = palColor(pal, pt.colorKey);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox + pt.x, oy + pt.y);
        ctx.lineTo(ox + pt.x - pt.vx * 0.035, oy + pt.y - pt.vy * 0.035);
        ctx.stroke();
      } else {
        ctx.fillRect(
          Math.round(ox + pt.x - pt.size * 0.5),
          Math.round(oy + pt.y - pt.size * 0.5),
          pt.size,
          pt.size
        );
      }
    }
  }
  ctx.globalAlpha = 1;

  if (state.popups) {
    for (i = 0; i < state.popups.length; i++) {
      var pop = state.popups[i];
      ctx.globalAlpha = Math.min(1, (pop.life / Math.max(0.001, pop.maxLife)) * 1.4);
      ctx.font = "bold 7.5px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pal.darkerBg;
      ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(oy + pop.y) + 1);
      ctx.fillStyle = palColor(pal, pop.colorKey);
      ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(oy + pop.y));
    }
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;
  }
}

// =============================================================================
// UNIFIED TELEGRAPH HELPERS
// =============================================================================
function spawnTelegraph(state, opts) {
  if (!state || !opts) return null;
  if (!state.telegraphs) state.telegraphs = [];
  if (state.telegraphs.length >= BALANCE.fxCaps.telegraphs) {
    state.telegraphs.shift();
  }
  state.nextTelegraphId = (state.nextTelegraphId || 0) + 1;
  var dur = Math.max(0.05, opts.duration || opts.timer || 0.5);
  var t = {
    id: state.nextTelegraphId,
    kind: opts.kind || "line",
    x: opts.x || 0,
    y: opts.y || 0,
    x2: opts.x2 !== undefined ? opts.x2 : (opts.x || 0),
    y2: opts.y2 !== undefined ? opts.y2 : (opts.y || 0),
    r: opts.r || 12,
    w: opts.w || 24,
    h: opts.h || 24,
    timer: opts.timer || dur,
    maxTimer: dur,
    colorKey: opts.colorKey || "brightRed",
    warnColorKey: opts.warnColorKey || "brightYellow",
    ownerId: opts.ownerId || 0,
    tag: opts.tag || ""
  };
  state.telegraphs.push(t);
  return t;
}

function updateTelegraphs(state, dt) {
  var expired = [];
  if (!state || !state.telegraphs) return expired;
  for (var i = state.telegraphs.length - 1; i >= 0; i--) {
    var t = state.telegraphs[i];
    t.timer -= dt;
    if (t.timer <= 0) {
      expired.push(t);
      state.telegraphs.splice(i, 1);
    }
  }
  return expired;
}

function renderTelegraphs(ctx, ox, oy, state, pal) {
  if (!state || !state.telegraphs || state.telegraphs.length === 0) return;
  for (var i = 0; i < state.telegraphs.length; i++) {
    var t = state.telegraphs[i];
    var ratio = clamp(t.timer / Math.max(0.001, t.maxTimer), 0, 1);
    var urgent = ratio < 0.32;
    var pulse = 0.5 + 0.5 * Math.sin((state.time || 0) * (urgent ? 36 : 18));
    var col = palColor(pal, urgent ? t.warnColorKey : t.colorKey);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;

    if (t.kind === "line") {
      ctx.globalAlpha = urgent ? (0.55 + 0.40 * pulse) : (0.30 + 0.30 * pulse);
      ctx.lineWidth = urgent ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(ox + t.x, oy + t.y);
      ctx.lineTo(ox + t.x2, oy + t.y2);
      ctx.stroke();

      // Origin lock reticle
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(ox + t.x, oy + t.y, 2.5 + ratio * 4.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.kind === "ring") {
      ctx.globalAlpha = 0.40 + 0.45 * (1 - ratio);
      ctx.lineWidth = urgent ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.arc(ox + t.x, oy + t.y, t.r * (0.35 + 0.65 * ratio), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.30 + 0.30 * pulse;
      ctx.beginPath();
      ctx.arc(ox + t.x, oy + t.y, Math.max(2.5, t.r * 0.35), 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.kind === "box") {
      var bx = Math.round(ox + t.x);
      var by = Math.round(oy + t.y);
      ctx.globalAlpha = 0.10 + 0.12 * pulse;
      ctx.fillRect(bx, by, t.w, t.h);
      ctx.globalAlpha = 0.55 + 0.35 * pulse;
      ctx.lineWidth = urgent ? 1.8 : 1.2;
      ctx.strokeRect(bx + 0.5, by + 0.5, t.w - 1, t.h - 1);
    }
    ctx.restore();
  }
}

// =============================================================================
// SCORING, GRAZE, CHAIN RANK & OVERCLOCK SURGE
// =============================================================================
function getRankInfo(state) {
  var chain = state ? (state.chain || 0) : 0;
  var overclockActive = !!(state && (state.overclockTimer || 0) > 0);
  var idx = 0;
  for (var i = RANK_TABLE.length - 1; i >= 0; i--) {
    if (chain >= RANK_TABLE[i].minChain) {
      idx = i;
      break;
    }
  }
  var cur = RANK_TABLE[idx];
  var span = Math.max(1, cur.nextAt - cur.minChain);
  var prog = clamp((chain - cur.minChain) / span, 0, 1);
  var mult = cur.mult + (overclockActive ? BALANCE.overclock.bonusMult : 0);
  var ocTimer = state ? (state.overclockTimer || 0) : 0;
  var ocGauge = state ? (state.overclockGauge || 0) : 0;
  return {
    rank: cur.rank,
    rankIdx: idx,
    colorKey: overclockActive ? "brightCyan" : cur.colorKey,
    mult: mult,
    nextAt: cur.nextAt,
    progress: prog,
    overclockActive: overclockActive,
    overclockTimer: ocTimer,
    overclockPct: clamp(ocGauge / BALANCE.overclock.threshold, 0, 1)
  };
}

function addOverclockGauge(state, amount) {
  if (!state || amount <= 0) return;
  if ((state.overclockTimer || 0) > 0) return;
  state.overclockGauge = Math.min(BALANCE.overclock.threshold, (state.overclockGauge || 0) + amount);
  if (state.overclockGauge >= BALANCE.overclock.threshold) {
    state.overclockTimer = BALANCE.overclock.duration;
    state.overclockCount = (state.overclockCount || 0) + 1;
    if (state.pickups) {
      for (var i = 0; i < state.pickups.length; i++) {
        if (state.pickups[i].kind === "shard") {
          state.pickups[i].magnet = true;
        }
      }
    }
    triggerHitstop(state, 0.03);
    triggerFlash(state, "brightCyan", 0.08);
    if (state.player) {
      spawnShockwave(state, state.player.x, state.player.y, 38, "brightCyan", 2.2);
      spawnPopup(state, state.player.x, state.player.y - 16, "OVERCLOCK SURGE!", "brightCyan");
    }
    emitSfx(state, "tspin");
  }
}

function registerKillScore(state, enemy, fromBomb) {
  if (!state) return 0;
  var kind = enemy ? enemy.kind : "";
  var basePts = enemy && typeof enemy.pts === "number" ? enemy.pts : 100;
  var isHeavy = kind === "spider" || kind === "carrier" || kind === "frigate" ||
                kind === "turret" || kind === "rotary" || kind === "coil" ||
                kind === "busGate" || kind === "railCannon";

  var chainGain = fromBomb ? 0.5 : (isHeavy ? 2.0 : 1.0);
  var gaugeGain = fromBomb ? 1.5 : (isHeavy ? 7.0 : 3.0);

  state.kills = (state.kills || 0) + 1;
  state.chain = Math.min(80, (state.chain || 0) + chainGain);
  state.combo = Math.floor(state.chain);
  state.comboTimer = 3.5;
  if (state.combo > (state.maxCombo || 0)) state.maxCombo = state.combo;

  var mult = getRankInfo(state).mult;
  var pts = Math.round(basePts * mult);
  state.score = (state.score || 0) + pts;
  addOverclockGauge(state, gaugeGain);
  return pts;
}

function registerGraze(state, bullet) {
  if (!state || !bullet || !state.player) return 0;
  bullet.grazed = true;
  state.grazeCount = (state.grazeCount || 0) + 1;
  state.chain = Math.min(80, (state.chain || 0) + 0.40);
  state.combo = Math.floor(state.chain);
  state.comboTimer = Math.min(3.5, (state.comboTimer || 0) + 0.85);
  if (state.combo > (state.maxCombo || 0)) state.maxCombo = state.combo;

  var info = getRankInfo(state);
  var pts = Math.round(35 * info.mult);
  state.score = (state.score || 0) + pts;
  addOverclockGauge(state, 4.5);

  spawnGrazeSparks(
    state,
    bullet.x,
    bullet.y,
    state.player.x,
    state.player.y,
    info.overclockActive ? "brightYellow" : "brightCyan"
  );

  if (!state.grazeSfxCd || state.grazeSfxCd <= 0) {
    state.grazeSfxCd = 0.065;
    emitSfx(state, "pkg", Math.min(5, info.rankIdx));
  }

  if (state.grazeCount % BALANCE.pickupPacing.grazePerBomb === 0) {
    var gLabel = BALANCE.pickupPacing.grazePerBomb + " GRAZE!";
    if (state.player.bombs < MAX_BOMBS) {
      state.player.bombs++;
      spawnPopup(state, state.player.x, state.player.y - 16, gLabel + " +1 EMP", "brightYellow");
      emitSfx(state, "victory");
    } else {
      state.score += 300;
      spawnPopup(state, state.player.x, state.player.y - 16, gLabel + " +300", "brightYellow");
    }
  }
  return pts;
}

function stepComboAndOverclock(state, dt) {
  if (!state) return;
  if (state.grazeSfxCd > 0) state.grazeSfxCd = Math.max(0, state.grazeSfxCd - dt);
  if (typeof state.weaponDropCd === "number") {
    state.weaponDropCd = Math.max(-12, state.weaponDropCd - dt);
  }
  if (state.shieldDropCd > 0) state.shieldDropCd = Math.max(0, state.shieldDropCd - dt);
  if (state.bombDropCd > 0) state.bombDropCd = Math.max(0, state.bombDropCd - dt);

  if ((state.comboTimer || 0) > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.comboTimer = 0;
      state.chain = 0;
    }
  }
  if ((state.overclockTimer || 0) > 0) {
    state.overclockTimer = Math.max(0, state.overclockTimer - dt);
    state.overclockGauge = (state.overclockTimer / BALANCE.overclock.duration) * BALANCE.overclock.threshold;
  }
  state.combo = Math.floor(state.chain || 0);
}

// =============================================================================
// ENEMY BULLETS, GRAZE RING & HIT CHECK
// =============================================================================
function fireEnemyBullet(state, x, y, vx, vy, colorKey, r, speedClass) {
  if (!state || !state.eBullets) return null;
  var cls = (speedClass === "curtain" || speedClass === "snipe") ? speedClass : "aimed";
  var secIdx = clamp(state.sectorIdx || 0, 0, 3);
  var cap = (state.loopNum || 1) > 1
    ? BALANCE.entityCaps.loopMaxEBullets
    : BALANCE.entityCaps.maxEBullets[secIdx];
  if (state.eBullets.length >= cap) return null;

  var maxSpd = BALANCE.bulletCaps.hardMaxSpeed[cls] || BALANCE.bulletCaps.hardMaxSpeed.aimed;
  var spd = Math.hypot(vx, vy);
  if (spd > maxSpd && spd > 0.0001) {
    var scale = maxSpd / spd;
    vx *= scale;
    vy *= scale;
  }

  var bullet = {
    x: x,
    y: y,
    vx: vx,
    vy: vy,
    colorKey: colorKey || "brightRed",
    r: r || 2.8,
    speedClass: cls,
    grazed: false
  };
  state.eBullets.push(bullet);
  return bullet;
}

function fireAimedSpread(state, x, y, speed, count, spreadRad, colorKey, speedClass, r) {
  if (!state || !state.player) return;
  var cls = (speedClass === "curtain" || speedClass === "snipe") ? speedClass : "aimed";
  var dx = state.player.x - x;
  var dy = state.player.y - y;
  var baseAng = Math.atan2(dy, dx);
  var n = Math.max(1, count || 1);
  var half = (n - 1) * 0.5;
  var rad = spreadRad || 0;
  for (var i = 0; i < n; i++) {
    var ang = baseAng + (i - half) * rad;
    fireEnemyBullet(
      state,
      x,
      y,
      Math.cos(ang) * speed,
      Math.sin(ang) * speed,
      colorKey,
      r || 2.8,
      cls
    );
  }
}

function checkGrazeAndBulletHits(state, dt) {
  if (!state || !state.eBullets || !state.player) return;
  var p = state.player;
  var activePlay = state.phase === "playing" || state.phase === "bossWarn" || state.phase === "boss";

  for (var i = state.eBullets.length - 1; i >= 0; i--) {
    var eb = state.eBullets[i];
    if (!eb) continue;
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;

    if (eb.x < -12 || eb.x > ARENA_W + 12 || eb.y < -12 || eb.y > ARENA_H + 12) {
      state.eBullets.splice(i, 1);
      continue;
    }

    if (!activePlay) continue;

    var d = Math.hypot(eb.x - p.x, eb.y - p.y);
    if (d < eb.r * 0.85 + PLAYER_HIT_R) {
      state.eBullets.splice(i, 1);
      if (p.invuln <= 0) {
        applyHitPlayer(state);
        break;
      }
      continue;
    }

    if (!eb.grazed && p.invuln <= 0 && d <= GRAZE_R + eb.r) {
      registerGraze(state, eb);
    }
  }
}

// =============================================================================
// PICKUPS, LOOT PACING & HIT FAIRNESS
// =============================================================================
function spawnPickup(state, x, y, kind) {
  if (!state || !state.pickups) return null;
  if (state.pickups.length >= BALANCE.fxCaps.pickups) {
    if (kind === "shard") return null;
    var evicted = false;
    for (var i = 0; i < state.pickups.length; i++) {
      if (state.pickups[i].kind === "shard") {
        state.pickups.splice(i, 1);
        evicted = true;
        break;
      }
    }
    if (!evicted) state.pickups.shift();
  }
  var pk = {
    x: clamp(x, 14, ARENA_W - 14),
    y: clamp(y, 10, ARENA_H - 20),
    vx: (nextRand(state) - 0.5) * 18,
    vy: -24,
    kind: kind || "shard",
    magnet: false
  };
  state.pickups.push(pk);
  return pk;
}

function nextWeaponCooldown(weaponLv) {
  if (weaponLv <= 1) return BALANCE.pickupPacing.weaponCdByLv[2];
  if (weaponLv === 2) return BALANCE.pickupPacing.weaponCdByLv[3];
  return BALANCE.pickupPacing.weaponCdByLv[4];
}

function tryDropLoot(state, x, y, tier, hint) {
  if (!state || !state.player) return false;
  var p = state.player;
  var dropCd = typeof state.weaponDropCd === "number" ? state.weaponDropCd : 0;

  if (tier === "supply" && hint) {
    if (hint === "weapon") {
      if (p.weaponLv < MAX_WEAPON_LV) {
        state.weaponDropCd = nextWeaponCooldown(p.weaponLv);
        spawnPickup(state, x, y, "weapon");
        return true;
      }
    } else if (hint === "shield" && p.shields < MAX_SHIELDS) {
      state.shieldDropCd = BALANCE.pickupPacing.shieldCd;
      spawnPickup(state, x, y, "shield");
      return true;
    } else if (hint === "bomb" && p.bombs < MAX_BOMBS) {
      state.bombDropCd = BALANCE.pickupPacing.bombCd;
      spawnPickup(state, x, y, "bomb");
      return true;
    }
  }

  // Deterministic pity guarantee when weapon timer is overdue past threshold
  if (p.weaponLv < MAX_WEAPON_LV && dropCd <= BALANCE.pickupPacing.pityThreshold) {
    state.weaponDropCd = nextWeaponCooldown(p.weaponLv);
    spawnPickup(state, x, y, "weapon");
    return true;
  }

  // Eligible scheduled weapon drop
  var weaponEligible = tier === "carrier" || tier === "squad" || tier === "bossPart" ||
                       tier === "supply" || (tier === "heavy" && nextRand(state) < 0.30);
  if (weaponEligible && p.weaponLv < MAX_WEAPON_LV && dropCd <= 0) {
    state.weaponDropCd = nextWeaponCooldown(p.weaponLv);
    spawnPickup(state, x, y, "weapon");
    return true;
  }

  // Emergency shield / EMP drops (prioritize weapon recovery if under-leveled on bossPart)
  if (tier === "bossPart") {
    if (p.weaponLv < 3 && p.weaponLv < MAX_WEAPON_LV && dropCd <= 2.0) {
      state.weaponDropCd = nextWeaponCooldown(p.weaponLv);
      spawnPickup(state, x, y, "weapon");
      return true;
    }
    var bossShThresh = (state.sectorIdx || 0) >= 2 ? 1 : 2;
    if (p.shields <= bossShThresh && (state.shieldDropCd || 0) <= 0) {
      state.shieldDropCd = BALANCE.pickupPacing.shieldCd;
      spawnPickup(state, x, y, "shield");
      return true;
    }
    if (p.bombs === 0 && (state.bombDropCd || 0) <= 0) {
      state.bombDropCd = BALANCE.pickupPacing.bombCd;
      spawnPickup(state, x, y, "bomb");
      return true;
    }
    spawnPickup(state, x - 4, y, "shard");
    spawnPickup(state, x + 4, y + 3, "shard");
    return false;
  }

  if (tier === "carrier" || tier === "heavy" || tier === "supply") {
    var shChance = (state.sectorIdx || 0) >= 2 ? 0.28 : 0.55;
    if (p.shields <= 1 && (state.shieldDropCd || 0) <= 0 && nextRand(state) < shChance) {
      state.shieldDropCd = BALANCE.pickupPacing.shieldCd;
      spawnPickup(state, x, y, "shield");
      return true;
    }
    if (tier === "carrier" && p.bombs < 2 && (state.bombDropCd || 0) <= 0 && nextRand(state) < 0.35) {
      state.bombDropCd = BALANCE.pickupPacing.bombCd;
      spawnPickup(state, x, y, "bomb");
      return true;
    }
    spawnPickup(state, x - 5, y, "shard");
    spawnPickup(state, x + 5, y + 2, "shard");
    return false;
  }

  if (tier === "squad") {
    var sqShChance = (state.sectorIdx || 0) >= 2 ? 0.20 : 0.50;
    if (p.shields <= 1 && (state.shieldDropCd || 0) <= 0 && nextRand(state) < sqShChance) {
      state.shieldDropCd = BALANCE.pickupPacing.shieldCd;
      spawnPickup(state, x, y - 4, "shield");
      return true;
    }
    spawnPickup(state, x - 6, y, "shard");
    spawnPickup(state, x + 6, y, "shard");
    return false;
  }

  if (tier === "turret" || tier === "ground") {
    spawnPickup(state, x, y, "shard");
    spawnPickup(state, x + 5, y - 3, "shard");
    return false;
  }

  if (tier === "drone") {
    spawnPickup(state, x, y, "shard");
  }
  return false;
}

function updatePickups(state, dt) {
  if (!state || !state.pickups || !state.player) return;
  var p = state.player;
  var ocActive = (state.overclockTimer || 0) > 0;
  var damp = Math.pow(0.95, dt * 60);

  for (var i = state.pickups.length - 1; i >= 0; i--) {
    var pk = state.pickups[i];
    var dx = p.x - pk.x;
    var dy = p.y - pk.y;
    var dp = Math.hypot(dx, dy);

    if (pk.magnet || (pk.kind === "shard" && (ocActive || dp < 60)) || dp < 54) {
      pk.magnet = true;
      var pull = 215;
      var inv = 1 / Math.max(1, dp);
      pk.vx = dx * inv * pull;
      pk.vy = dy * inv * pull;
    } else {
      pk.vx *= damp;
      pk.vy = Math.min(42, pk.vy + 60 * dt);
    }

    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;

    if (dp < 12) {
      if (pk.kind === "shard") {
        var mult = getRankInfo(state).mult;
        state.score = (state.score || 0) + Math.round(50 * mult);
        addOverclockGauge(state, 1.5);
        emitSfx(state, "pkg", 1);
      } else if (pk.kind === "weapon") {
        if (p.weaponLv < MAX_WEAPON_LV) {
          p.weaponLv++;
          spawnPopup(
            state,
            p.x,
            p.y - 12,
            p.weaponLv === MAX_WEAPON_LV ? "OVERCLOCK MAX!" : ("WEAPON LV" + p.weaponLv + "!"),
            "brightCyan"
          );
        } else {
          state.score = (state.score || 0) + 500;
          spawnPopup(state, p.x, p.y - 12, "MAX POWER +500", "brightYellow");
        }
        emitSfx(state, "levelup");
      } else if (pk.kind === "bomb") {
        p.bombs = Math.min(MAX_BOMBS, p.bombs + 1);
        spawnPopup(state, p.x, p.y - 12, "+1 EMP BOMB", "brightYellow");
        emitSfx(state, "pkg", 3);
      } else if (pk.kind === "shield") {
        p.shields = Math.min(MAX_SHIELDS, p.shields + 1);
        spawnPopup(state, p.x, p.y - 12, "SHIELD +1", "brightGreen");
        emitSfx(state, "victory");
      }
      state.pickups.splice(i, 1);
      continue;
    }

    if (pk.y > ARENA_H + 18) {
      state.pickups.splice(i, 1);
    }
  }
}

function renderPickups(ctx, ox, oy, state, pal) {
  if (!state || !state.pickups) return;
  for (var i = 0; i < state.pickups.length; i++) {
    var pk = state.pickups[i];
    var x = ox + pk.x;
    var y = oy + pk.y;
    if (pk.kind === "shard") {
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath();
      ctx.moveTo(x, y - 3.5);
      ctx.lineTo(x + 2.8, y);
      ctx.lineTo(x, y + 3.5);
      ctx.lineTo(x - 2.8, y);
      ctx.closePath();
      ctx.fill();
      continue;
    }
    var col = pk.kind === "weapon" ? pal.brightCyan : (pk.kind === "bomb" ? pal.brightYellow : pal.brightGreen);
    var lbl = pk.kind === "weapon" ? "W" : (pk.kind === "bomb" ? "B" : "S");
    var r = 6.5 + Math.sin((state.time || 0) * 10) * 0.7;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2));
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(Math.round(x - r) + 0.5, Math.round(y - r) + 0.5, Math.round(r * 2) - 1, Math.round(r * 2) - 1);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = col;
    ctx.fillText(lbl, x, y + 2.8);
    ctx.textAlign = "left";
  }
}

function applyHitPlayer(state) {
  if (!state || !state.player) return false;
  var p = state.player;
  if (p.invuln > 0) return false;

  p.shields--;
  p.invuln = BALANCE.hitFairness.hitInvuln;
  p.hitFlash = 0.35;

  state.chain = Math.floor((state.chain || 0) * BALANCE.hitFairness.comboKeepRatio);
  state.combo = Math.floor(state.chain);
  state.overclockTimer = 0;
  state.overclockGauge = Math.floor((state.overclockGauge || 0) * 0.25);

  triggerHitstop(state, 0.055);
  triggerFlash(state, "brightRed", 0.12);
  triggerShake(state, 4.2, 0.30);
  spawnBurst(state, p.x, p.y, "brightRed", 18, 1.1);
  spawnShockwave(state, p.x, p.y, 44, "brightRed", 2.2);

  if (state.eBullets) {
    var clearR = BALANCE.hitFairness.bulletClearR;
    for (var i = state.eBullets.length - 1; i >= 0; i--) {
      var eb = state.eBullets[i];
      if (Math.hypot(eb.x - p.x, eb.y - p.y) < clearR) {
        if (state.particles && state.particles.length < BALANCE.fxCaps.particles) {
          state.particles.push({
            x: eb.x,
            y: eb.y,
            vx: (eb.x - p.x) * 1.4,
            vy: (eb.y - p.y) * 1.4,
            drag: 0.92,
            life: 0.20,
            maxLife: 0.20,
            size: 1.6,
            shape: "spark",
            colorKey: "brightRed"
          });
        }
        state.eBullets.splice(i, 1);
      }
    }
  }

  if (p.shields <= 0) {
    state.phase = "gameover";
    state.phaseTimer = 0;
    spawnBurst(state, p.x, p.y, "brightYellow", 28, 1.35);
    emitSfx(state, "gameover");
  } else {
    var minWeaponLv = Math.min(3, (state.sectorIdx || 0) + 1);
    if (p.weaponLv > minWeaponLv) {
      p.weaponLv--;
      if (typeof state.weaponDropCd === "number") {
        state.weaponDropCd = Math.min(state.weaponDropCd, BALANCE.pickupPacing.recoveryMaxCd);
      } else {
        state.weaponDropCd = BALANCE.pickupPacing.recoveryMaxCd;
      }
    }
    spawnPopup(state, p.x, p.y - 12, "SHIELD HIT!", "brightRed");
    emitSfx(state, "hurt");
  }
  return true;
}

// =============================================================================
// NODE AUTOMATED TELEMETRY & BALANCE INVARIANT VERIFICATION
// =============================================================================
function createTelemetryTracker() {
  return {
    elapsed: 0,
    maxBullets: 0,
    maxEnemies: 0,
    maxGround: 0,
    maxSpeedByClass: { curtain: 0, aimed: 0, snipe: 0 },
    minTelegraphSeen: 99,
    weaponReachTimes: {},
    bossStartTime: -1,
    currentBossSector: -1,
    bossDurations: [],
    invalidNumbers: 0,
    invulnHits: 0,
    prevShields: -1,
    prevInvuln: 0,
    fxOverflow: 0,
    maxBulletCapExceeded: 0,
    maxEnemyCapExceeded: 0,
    maxGroundCapExceeded: 0
  };
}

function recordTelemetrySample(tracker, state, dt) {
  if (!tracker || !state) return;
  tracker.elapsed += dt || 0;

  var nums = [
    state.score, state.chain, state.combo, state.overclockGauge,
    state.player ? state.player.x : 0, state.player ? state.player.y : 0
  ];
  for (var ni = 0; ni < nums.length; ni++) {
    if (typeof nums[ni] !== "number" || !isFinite(nums[ni])) {
      tracker.invalidNumbers++;
    }
  }

  var secIdx = clamp(state.sectorIdx || 0, 0, 3);
  var loop = state.loopNum || 1;
  var bCap = loop > 1 ? BALANCE.entityCaps.loopMaxEBullets : BALANCE.entityCaps.maxEBullets[secIdx];
  var eCap = loop > 1 ? BALANCE.entityCaps.loopMaxAirEnemies : BALANCE.entityCaps.maxAirEnemies[secIdx];
  var gCap = loop > 1 ? BALANCE.entityCaps.loopMaxGroundUnits : BALANCE.entityCaps.maxGroundUnits[secIdx];

  var bLen = state.eBullets ? state.eBullets.length : 0;
  var eLen = state.enemies ? state.enemies.length : 0;
  var gLen = state.groundEnemies ? state.groundEnemies.length : 0;

  if (bLen > tracker.maxBullets) tracker.maxBullets = bLen;
  if (eLen > tracker.maxEnemies) tracker.maxEnemies = eLen;
  if (gLen > tracker.maxGround) tracker.maxGround = gLen;
  if (bLen > bCap) tracker.maxBulletCapExceeded++;
  if (eLen > eCap) tracker.maxEnemyCapExceeded++;
  if (gLen > gCap) tracker.maxGroundCapExceeded++;

  if (state.eBullets) {
    for (var bi = 0; bi < state.eBullets.length; bi++) {
      var eb = state.eBullets[bi];
      var spd = Math.hypot(eb.vx, eb.vy);
      if (!isFinite(spd)) { tracker.invalidNumbers++; continue; }
      var cls = eb.speedClass || "aimed";
      if (spd > (tracker.maxSpeedByClass[cls] || 0)) {
        tracker.maxSpeedByClass[cls] = spd;
      }
    }
  }

  if (state.telegraphs) {
    for (var ti = 0; ti < state.telegraphs.length; ti++) {
      var tl = state.telegraphs[ti];
      if (tl.maxTimer > 0 && tl.maxTimer < tracker.minTelegraphSeen) {
        tracker.minTelegraphSeen = tl.maxTimer;
      }
    }
  }
  if (state.enemies) {
    for (var ei = 0; ei < state.enemies.length; ei++) {
      var en = state.enemies[ei];
      if ((en.kind === "leak" || en.kind === "sniper" || en.kind === "shielder" || en.kind === "carrier") &&
          !(en.kind === "leak" && en.statePhase === "dive") &&
          en.telegraph > 0 && en.telegraphMax > 0 && en.telegraphMax < tracker.minTelegraphSeen) {
        tracker.minTelegraphSeen = en.telegraphMax;
      }
    }
  }
  if (state.groundEnemies) {
    for (var gi = 0; gi < state.groundEnemies.length; gi++) {
      var ge = state.groundEnemies[gi];
      if ((ge.kind === "coil" || ge.kind === "railCannon") &&
          ge.telegraph > 0 && ge.telegraphMax > 0 && ge.telegraphMax < tracker.minTelegraphSeen) {
        tracker.minTelegraphSeen = ge.telegraphMax;
      }
    }
  }
  if (state.boss && state.boss.telegraphs) {
    for (var bti = 0; bti < state.boss.telegraphs.length; bti++) {
      var bt = state.boss.telegraphs[bti];
      var bDur = bt.maxDur || bt.dur;
      if (bDur > 0 && bDur < tracker.minTelegraphSeen) {
        tracker.minTelegraphSeen = bDur;
      }
    }
  }
  if (state.levelState && state.levelState.hazards) {
    for (var hi = 0; hi < state.levelState.hazards.length; hi++) {
      var hz = state.levelState.hazards[hi];
      if (hz.phase === "telegraph" && hz.maxTimer > 0 && hz.maxTimer < tracker.minTelegraphSeen) {
        tracker.minTelegraphSeen = hz.maxTimer;
      }
    }
  }

  if (state.player) {
    var lv = state.player.weaponLv || 1;
    if (!tracker.weaponReachTimes[lv]) {
      tracker.weaponReachTimes[lv] = tracker.elapsed;
    }
    if (tracker.prevShields >= 0 && tracker.prevInvuln > 0.05 && state.player.shields < tracker.prevShields) {
      tracker.invulnHits++;
    }
    tracker.prevShields = state.player.shields;
    tracker.prevInvuln = state.player.invuln;
  }

  if (state.phase === "boss" && state.boss) {
    if (tracker.bossStartTime < 0) {
      tracker.bossStartTime = tracker.elapsed;
      tracker.currentBossSector = secIdx;
    }
  } else if (tracker.bossStartTime >= 0 && state.phase === "sectorClear") {
    tracker.bossDurations.push({
      sectorIdx: tracker.currentBossSector,
      duration: tracker.elapsed - tracker.bossStartTime
    });
    tracker.bossStartTime = -1;
    tracker.currentBossSector = -1;
  } else if (state.phase === "gameover") {
    tracker.bossStartTime = -1;
  }

  if ((state.particles && state.particles.length > BALANCE.fxCaps.particles) ||
      (state.shockwaves && state.shockwaves.length > BALANCE.fxCaps.shockwaves) ||
      (state.popups && state.popups.length > BALANCE.fxCaps.popups) ||
      (state.pickups && state.pickups.length > BALANCE.fxCaps.pickups) ||
      (state.telegraphs && state.telegraphs.length > BALANCE.fxCaps.telegraphs)) {
    tracker.fxOverflow++;
  }
}

function validateBalanceInvariants(tracker) {
  var failures = [];
  if (!tracker) return { ok: false, failures: ["Missing tracker"] };

  if (tracker.invalidNumbers > 0) {
    failures.push("Detected " + tracker.invalidNumbers + " non-finite numeric values");
  }
  if (tracker.invulnHits > 0) {
    failures.push("Player took " + tracker.invulnHits + " hits during invulnerability");
  }
  if (tracker.fxOverflow > 0) {
    failures.push("FX pool caps exceeded " + tracker.fxOverflow + " times");
  }
  if (tracker.maxBulletCapExceeded > 0) {
    failures.push("Enemy bullet cap exceeded " + tracker.maxBulletCapExceeded + " times");
  }
  if (tracker.maxEnemyCapExceeded > 0) {
    failures.push("Air enemy cap exceeded " + tracker.maxEnemyCapExceeded + " times");
  }
  if (tracker.maxGroundCapExceeded > 0) {
    failures.push("Ground unit cap exceeded " + tracker.maxGroundCapExceeded + " times");
  }
  if (tracker.maxSpeedByClass.curtain > BALANCE.bulletCaps.hardMaxSpeed.curtain + 0.5) {
    failures.push("Curtain bullet speed exceeded cap: " + tracker.maxSpeedByClass.curtain.toFixed(1));
  }
  if (tracker.maxSpeedByClass.aimed > BALANCE.bulletCaps.hardMaxSpeed.aimed + 0.5) {
    failures.push("Aimed bullet speed exceeded cap: " + tracker.maxSpeedByClass.aimed.toFixed(1));
  }
  if (tracker.maxSpeedByClass.snipe > BALANCE.bulletCaps.hardMaxSpeed.snipe + 0.5) {
    failures.push("Snipe bullet speed exceeded cap: " + tracker.maxSpeedByClass.snipe.toFixed(1));
  }
  if (tracker.minTelegraphSeen < 99 && tracker.minTelegraphSeen < BALANCE.telegraphMin.snipe - 0.01) {
    failures.push("Telegraph duration below minimum: " + tracker.minTelegraphSeen.toFixed(2) + "s");
  }
  for (var i = 0; i < tracker.bossDurations.length; i++) {
    var bd = tracker.bossDurations[i];
    if (bd.duration < BALANCE.bossDurationWindow.min || bd.duration > BALANCE.bossDurationWindow.max) {
      failures.push("Sector " + (bd.sectorIdx + 1) + " boss duration " + bd.duration.toFixed(1) + "s outside [" +
        BALANCE.bossDurationWindow.min + "s, " + BALANCE.bossDurationWindow.max + "s]");
    }
  }
  return { ok: failures.length === 0, failures: failures };
}
