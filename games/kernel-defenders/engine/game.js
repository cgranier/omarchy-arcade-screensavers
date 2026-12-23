.pragma library
.import "mechanics.js" as Mechanics
.import "bunkers.js" as Bunkers
.import "invaders.js" as Invaders
.import "player.js" as Player
.import "bosses.js" as Bosses

// =============================================================================
// KERNEL DEFENDERS 2.0 — Thin Dual-Host Coordinator, Attract AI & HUD
// =============================================================================

var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;
var PLAY_W = Mechanics.PLAY_W;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A",
  "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var seed = Number(opts.seed || 0) || 133791;
  // initialStage maps sector index (0..3 -> wave 1, 4, 7, 10) or direct wave if >= 4
  var initStage = Math.max(0, Number(opts.initialStage || 0));
  var startWave = initStage < 4 ? (initStage * 3 + 1) : (initStage + 1);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Mechanics.makeRng(seed),
    time: 0,
    wave: startWave,
    sectorIdx: Mechanics.getSectorIdx(startWave),
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    waveBannerTimer: 1.6,
    bossWarningTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing", // "playing" | "gameover"
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    lives: 3,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    grazeCd: 0,
    grazeCount: 0,
    overclocked: false,
    popupIdx: 0,
    lastUpgradeDropTime: 0,
    newRecordEvent: null,
    sfxQueue: [],
    _sfxLast: {},
    telemetry: Mechanics.createTelemetry(),
    ship: Player.createPlayerState(),
    formationDir: 1,
    formationOffsetX: 0,
    formationOffsetY: 0,
    diveTimer: 2.4,
    invaders: [],
    activeBeams: [],
    boss: null,
    bunkers: Bunkers.buildBunkers(2),
    bunkerIntegrity: 1.0,
    bullets: [],
    enemyBullets: [],
    powerups: [],
    particles: [],
    shockwaves: [],
    popups: [],
    telegraphs: [],
    stars: [],
    input: {
      left: false, right: false, fire: false, dash: false,
      leftLatch: false, rightLatch: false,
      pointerActive: false, pointerFire: false, pointerX: PLAY_W * 0.5, pointerY: Mechanics.SHIP_Y
    }
  };

  spawnWave(state, startWave, false);
  return state;
}

function spawnWave(state, waveNum, isTransition) {
  var w = Math.max(1, waveNum || 1);
  state.wave = w;
  state.sectorIdx = Mechanics.getSectorIdx(w);
  state.bullets = [];
  state.enemyBullets = [];
  state.activeBeams = [];
  state.telegraphs = [];
  state.boss = null;
  state.waveBannerTimer = 1.65;
  state.bossWarningTimer = (w % 3 === 0) ? 1.85 : 0;

  if (isTransition) {
    // Reward keeping bunkers intact and repair a fraction between waves
    var integrity = Bunkers.getBunkerIntegrity(state);
    if (integrity >= Mechanics.BALANCE.bunkerBonusThreshold) {
      var bBonus = Math.round(integrity * 300);
      state.score += bBonus;
      Mechanics.spawnPopup(state, PLAY_W * 0.5, Mechanics.BUNKER_Y - 12, "SHIELD INTEGRITY +" + bBonus, "brightCyan");
    }
    if ((w - 1) % 3 === 0 && w > 1) {
      // Entering a new sector after clearing a Boss: restore shields & clutch-replenish life
      Bunkers.repairBunkers(state, w <= 7 ? 0.60 : 0.45);
      if (state.lives < (w <= 4 ? 3 : 2)) {
        state.lives++;
        Mechanics.spawnPopup(state, state.ship.x, state.ship.y - 22, "+1 EXTRA LIFE!", "brightYellow");
      }
    } else {
      Bunkers.repairBunkers(state, Mechanics.BALANCE.bunkerWaveRegen);
    }
  }

  Invaders.spawnWaveFormation(state, w);
  if (w % 3 === 0) {
    Bosses.spawnBoss(state, w);
    Mechanics.emitSfx(state, "bosshit");
  }
  state.bunkerIntegrity = Bunkers.getBunkerIntegrity(state);
}

function loadSavedScores(state, obj) {
  if (!state || !obj || typeof obj !== "object") return;
  var best = Number(obj.bestScore || 0);
  if (isFinite(best) && best > state.bestScore) state.bestScore = best;
}

function setThemeName(state, name, announce) {
  if (!state) return;
  var clean = String(name || "").replace(/^\s+|\s+$/g, "").replace(/[-_]+/g, " ").toUpperCase();
  if (!clean) return;
  var changed = state.themeName !== "" && state.themeName !== clean;
  state.themeName = clean;
  if (announce && changed) {
    state.themeToastTimer = 1.8;
    Mechanics.triggerFlash(state, "accent", 0.045);
  }
}

function clearInputs(state) {
  Player.clearInputs(state);
}

function setInput(state, name, active) {
  Player.setInput(state, name, active);
}

function setPointer(state, normX, normY, active, pressed) {
  Player.setPointer(state, normX, normY, active, pressed);
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  Player.clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.waveBannerTimer = 0;
  state.ship.invuln = Math.max(state.ship.invuln, Mechanics.BALANCE.dropInInvulnSec);
  Mechanics.triggerHitstop(state, 0.055);
  Mechanics.triggerFlash(state, "cyan", 0.06);
  Mechanics.spawnShockwave(state, state.ship.x, state.ship.y, 54, "cyan");
  Mechanics.spawnBurst(state, state.ship.x, state.ship.y, "cyan", 16);
  Mechanics.emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  Player.clearInputs(state);
  Mechanics.spawnPopup(state, state.ship.x, state.ship.y - 16, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.rng = Mechanics.makeRng(state.seed || 133791);
  state.time = 0;
  state.score = 0;
  state.lives = 3;
  state.combo = 0;
  state.maxCombo = 0;
  state.comboTimer = 0;
  state.grazeCount = 0;
  state.overclocked = false;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.lastUpgradeDropTime = 0;
  state.telemetry = Mechanics.createTelemetry();
  state.powerups = [];
  state.particles = [];
  state.shockwaves = [];
  state.popups = [];
  state.telegraphs = [];
  Player.resetPlayer(state, false);
  state.bunkers = Bunkers.buildBunkers(2);
  state.bunkerIntegrity = 1.0;
  spawnWave(state, 1, false);
}

function nextStage(state) {
  spawnWave(state, state.wave + 1, false);
}

function generateRandom(state) {
  state.seed = ((state.seed || 133791) * 1664525 + 1013904223) >>> 0;
  state.rng = Mechanics.makeRng(state.seed);
  spawnWave(state, state.wave + 1, false);
}

function jumpToStage(state, idx) {
  var sIdx = Math.max(0, Number(idx || 0));
  var targetWave = sIdx < 4 ? (sIdx * 3 + 1) : (sIdx + 1);
  // Give fair sector starting weapon level when jumping straight to later sectors
  if (sIdx >= 1 && state.ship.weaponLv < 2) state.ship.weaponLv = 2;
  if (sIdx >= 2 && state.ship.weaponLv < 3) state.ship.weaponLv = 3;
  spawnWave(state, targetWave, false);
}

// =============================================================================
// SMART ATTRACT MODE AUTO-AI
// =============================================================================
function computeAttractAi(state) {
  var sh = state.ship;
  var move = 0;
  var wantFire = true;
  var wantDash = false;

  // 1. Check active/telegraphing boss beams & commander tractor beams!
  var dangers = Bosses.getBossDangerZones(state);
  if (state.activeBeams) {
    for (var bi = 0; bi < state.activeBeams.length; bi++) {
      var bm = state.activeBeams[bi];
      dangers.push({ x: bm.x, halfW: (bm.halfW || 18) + 8, urgent: !!bm.active });
    }
  }
  for (var di = 0; di < dangers.length; di++) {
    var dz = dangers[di];
    var ddx = sh.x - dz.x;
    if (Math.abs(ddx) < dz.halfW + 10) {
      var escapeDir = ddx >= 0 ? 1 : -1;
      if (sh.x < 44) escapeDir = 1;
      if (sh.x > PLAY_W - 44) escapeDir = -1;
      return {
        move: escapeDir,
        fire: true,
        dash: (dz.urgent && sh.dashCd <= 0 && Math.abs(ddx) < dz.halfW)
      };
    }
  }

  // 2. Dodge incoming enemy bullets + diving invaders!
  var dangerLeft = 0;
  var dangerRight = 0;
  var urgent = false;
  for (var i = 0; i < state.enemyBullets.length; i++) {
    var b = state.enemyBullets[i];
    if (b.y > 120 && b.y < sh.y + 12) {
      var tHit = (sh.y - b.y) / Math.max(40, b.vy || 100);
      var predX = b.x + b.vx * Math.max(0, Math.min(0.65, tHit));
      var dx = predX - sh.x;
      if (Math.abs(dx) < 28) {
        if (b.y > 218 && Math.abs(dx) < 15) urgent = true;
        if (dx >= 0) dangerRight += (28 - dx);
        else dangerLeft += (28 + dx);
      }
    }
  }
  var invTargets = Invaders.getInvaderTargets(state);
  for (var iv = 0; iv < invTargets.length; iv++) {
    var it = invTargets[iv];
    if (it.diving && it.y > 175 && it.y < sh.y + 14) {
      var idx = it.x - sh.x;
      if (Math.abs(idx) < 28) {
        urgent = true;
        if (idx >= 0) dangerRight += 40;
        else dangerLeft += 40;
      }
    }
  }

  if (dangerLeft > 0 || dangerRight > 0) {
    move = (dangerRight >= dangerLeft) ? -1 : 1;
    if (sh.x < 38) move = 1;
    if (sh.x > PLAY_W - 38) move = -1;
    if (urgent && sh.dashCd <= 0) wantDash = true;
    return { move: move, fire: wantFire, dash: wantDash };
  }

  // 3. Collect nearby falling powerups
  for (var p = 0; p < state.powerups.length; p++) {
    var pu = state.powerups[p];
    if (pu.y > 135 && pu.y < sh.y + 8) {
      var pdx = pu.x - sh.x;
      if (Math.abs(pdx) > 5) return { move: pdx > 0 ? 1 : -1, fire: true, dash: false };
    }
  }

  // 4. Aim at beaming commander > diving invader > boss part/core > lowest invader
  var targetX = PLAY_W * 0.5;
  var bestScore = -1e9;
  for (var k = 0; k < invTargets.length; k++) {
    var t = invTargets[k];
    var sc = t.y + (t.beaming ? 260 : 0) + (t.diving ? 170 : 0) - Math.abs(t.x - sh.x) * 0.25;
    if (sc > bestScore) { bestScore = sc; targetX = t.x; }
  }
  var bossTargets = Bosses.getBossTargets(state);
  if (bossTargets.length > 0 && bestScore < 210) {
    var bt = bossTargets[0];
    var btBest = -1e9;
    for (var bti = 0; bti < bossTargets.length; bti++) {
      var cand = bossTargets[bti];
      var bsc = (cand.isPart ? 40 : 10) - Math.abs(cand.x - sh.x) * 0.2;
      if (bsc > btBest) { btBest = bsc; bt = cand; }
    }
    targetX = bt.x;
  }

  if (Math.abs(targetX - sh.x) > 5) move = targetX > sh.x ? 1 : -1;
  return { move: move, fire: wantFire, dash: false };
}

// =============================================================================
// MAIN SIMULATION STEP
// =============================================================================
function stepEnemyBullets(state, dt) {
  var sh = state.ship;
  var hitR = Mechanics.PLAYER_HIT_R;
  var grazeR = Mechanics.GRAZE_R;

  for (var i = state.enemyBullets.length - 1; i >= 0; i--) {
    var eb = state.enemyBullets[i];
    if (!eb) continue;
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    if (eb.y > Mechanics.PLAY_BOTTOM + 4 || eb.y < Mechanics.PLAY_TOP - 8 || eb.x < -8 || eb.x > PLAY_W + 8) {
      state.enemyBullets.splice(i, 1);
      continue;
    }

    if (Bunkers.hitBunkerAt(state, eb.x, eb.y, eb.bunkerRadius || eb.r || 2.5, eb.damageBunker || 1)) {
      state.enemyBullets.splice(i, 1);
      continue;
    }

    var dx = eb.x - sh.x;
    var dy = eb.y - sh.y;
    var distSq = dx * dx + dy * dy;
    var hitDist = hitR + (eb.r || 2.5);
    if (sh.invuln <= 0 && distSq <= hitDist * hitDist) {
      state.enemyBullets.splice(i, 1);
      Mechanics.applyDamageToShip(state, eb.fromBoss ? "boss_bullet" : "invader_bullet");
      break;
    } else if (!eb.grazed && distSq <= grazeR * grazeR && state.phase === "playing") {
      eb.grazed = true;
      Mechanics.registerGraze(state, eb.x, eb.y);
    }
  }
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.waveBannerTimer > 0) state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.bossWarningTimer > 0) state.bossWarningTimer = Math.max(0, state.bossWarningTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  Bunkers.updateBackground(state, dt);
  Mechanics.updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.4) restartGame(state);
    return;
  }

  Mechanics.stepComboAndOverclock(state, dt);

  // Player controls (manual or Attract AI)
  var controls = null;
  if (!state.manualMode) {
    var ai = computeAttractAi(state);
    controls = { moveDir: ai.move, wantFire: ai.fire, wantDash: ai.dash };
  }
  Player.stepPlayer(state, dt, controls, {
    onRepair: function () {
      Bunkers.repairBunkers(state, 0.50);
      state.bunkerIntegrity = Bunkers.getBunkerIntegrity(state);
    }
  });

  // Update Invaders & Boss
  Invaders.updateInvaders(state, dt, Bunkers.hitBunkerAt);
  Bosses.updateBoss(state, dt, {
    onSpawnDrones: function (x, y, count) {
      Invaders.spawnReinforcementDrones(state, x, y, count);
    },
    hitBunker: function (x, y, radius, dmg) {
      Bunkers.hitBunkerAt(state, x, y, radius, dmg);
    }
  });

  // Player bullets vs Boss & Invaders
  Player.stepPlayerBullets(state, dt, {
    hitBoss: function (bl) {
      return Bosses.checkBossBulletHit(state, bl);
    },
    hitInvaders: function (bl) {
      var hitAny = false;
      for (var k = 0; k < state.invaders.length; k++) {
        var iv = state.invaders[k];
        if (!iv.alive) continue;
        if (bl.pierce && bl.hitIds && bl.hitIds[iv.id]) continue;
        var hw = (iv.w || 16) * 0.56 + (bl.pierce ? 2 : 1);
        var hh = (iv.h || 12) * 0.56 + 2;
        if (Math.abs(bl.x - iv.x) <= hw && Math.abs(bl.y - iv.y) <= hh) {
          if (bl.pierce && bl.hitIds) bl.hitIds[iv.id] = true;
          Invaders.damageInvader(state, iv, bl.dmg || 1, bl.x, bl.y);
          hitAny = true;
          if (!bl.pierce) break;
        }
      }
      return hitAny;
    }
  });

  // Enemy bullets vs Bunkers & Ship (with Graze!)
  stepEnemyBullets(state, dt);

  // Wave cleared?
  var anyAlive = !!(state.boss && state.boss.hp > 0);
  for (var a = 0; !anyAlive && a < state.invaders.length; a++) {
    if (state.invaders[a].alive) anyAlive = true;
  }
  if (!anyAlive && state.phase === "playing") {
    var clearBonus = 450 + state.wave * 150;
    state.score += clearBonus;
    if (state.telemetry) state.telemetry.wavesCleared++;
    Mechanics.spawnShockwave(state, PLAY_W * 0.5, 132, 92, "brightGreen");
    Mechanics.spawnPopup(state, PLAY_W * 0.5, 132, "WAVE " + state.wave + " CLEARED! +" + clearBonus, "brightGreen");
    Mechanics.emitSfx(state, "victory");
    spawnWave(state, state.wave + 1, true);
  }

  Mechanics.recordTelemetry(state);

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

// =============================================================================
// RENDERER & HUD (Zero hardcoded colors, zero ctx.ellipse/roundRect)
// =============================================================================
function renderEnemyBullets(ctx, ox, shakeY, state, pal) {
  for (var i = 0; i < state.enemyBullets.length; i++) {
    var eb = state.enemyBullets[i];
    var bx = Math.round(ox + eb.x);
    var by = Math.round(eb.y + shakeY);
    var col = Mechanics.palColor(pal, eb.color || "brightRed");
    if (eb.kind === "plasma" || eb.kind === "orb") {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, (eb.r || 2.8) + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(bx - 1, by - 1, 2, 2);
    } else {
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(bx - 2, by - 4, 4, 8);
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1.5, by - 3.5, 3, 7);
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(bx - 0.5, by - 2, 1, 3);
    }
  }
}

function drawBanner(ctx, viewW, by, bw, bh, title, sub, borderCol, pal, alpha, credit) {
  var bx = Math.round((viewW - bw) * 0.5);
  var h = credit ? Math.max(bh, 47) : bh;
  ctx.globalAlpha = alpha * 0.94;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, h);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, h - 2);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 9.5px monospace";
  ctx.fillStyle = borderCol;
  ctx.fillText(title, bx + bw * 0.5, sub ? (by + 16) : (by + h * 0.5 + 3.5));
  if (sub) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightFg;
    ctx.fillText(sub, bx + bw * 0.5, by + 29);
  }
  if (credit) {
    ctx.font = "6.5px monospace";
    ctx.fillStyle = pal.fg;
    ctx.globalAlpha = alpha * 0.82;
    ctx.fillText(credit, bx + bw * 0.5, by + 41);
    ctx.globalAlpha = alpha;
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  var grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, pal.darkerBg);
  grad.addColorStop(0.65, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(scale, scale);

  var shakeX = state.shakeTime > 0 ? Math.sin(state.time * 95) * state.shakeMag : 0;
  var shakeY = state.shakeTime > 0 ? Math.cos(state.time * 112) * state.shakeMag * 0.8 : 0;
  var ox = Math.round((viewW - PLAY_W) * 0.5 + shakeX);

  // 1. Sector space backdrop + tactical rails
  Bunkers.renderBackground(ctx, ox, viewW, shakeY, state, pal);

  // 2. Telegraphs (dive rings, tractor beam cones, boss laser sightlines)
  Mechanics.renderTelegraphs(ctx, ox, shakeY, state, pal);

  // 3. Destructible OMARCHY Bunkers
  Bunkers.renderBunkers(ctx, ox, shakeY, state, pal);

  // 4. Boss & Invaders
  Bosses.renderBoss(ctx, ox, shakeY, state, pal);
  Invaders.renderInvaders(ctx, ox, shakeY, state, pal);

  // 5. Powerups & Bullets
  Mechanics.renderPowerups(ctx, ox, shakeY, state, pal);
  Player.renderPlayerBullets(ctx, ox, shakeY, state, pal);
  renderEnemyBullets(ctx, ox, shakeY, state, pal);

  // 6. Player Ship + Wingman Drone
  Player.renderPlayerShip(ctx, ox, shakeY, state, pal);

  // 7. Shockwaves, Particles, Popups & Impact Flash
  Mechanics.renderEffects(ctx, ox, shakeY, state, pal);
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.24, state.impactFlashTimer * 3.8);
    ctx.fillStyle = Mechanics.palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, Mechanics.TOP_BAR_H, viewW, WORLD_HEIGHT - Mechanics.TOP_BAR_H);
    ctx.globalAlpha = 1;
  }

  // 8. Boss HUD (below top bar)
  Bosses.renderBossHud(ctx, viewW, state, pal);

  // 9. Top Bar HUD
  var sec = Bunkers.getSector(state.wave);
  var rank = Mechanics.getRankInfo(state.combo);
  var sh = state.ship;

  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, Mechanics.TOP_BAR_H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : Mechanics.palColor(pal, sec.accentKey);
  ctx.fillRect(0, Mechanics.TOP_BAR_H - 1, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 8.5px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("KERNEL DEFENDERS", 23, 14);

  // Center status pill: Power timer or Sector/Wave + Weapon LV + Lives
  ctx.textAlign = "center";
  ctx.font = "bold 7.5px monospace";
  if (sh.powerKind) {
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText(sh.powerKind.toUpperCase() + " " + sh.powerTimer.toFixed(1) + "s  •  LV" + sh.weaponLv + "  •  LIVES " + state.lives, viewW * 0.5, 14);
  } else {
    ctx.fillStyle = pal.brightGreen;
    ctx.fillText(sec.shortName + " W" + state.wave + "  •  LV" + sh.weaponLv + (sh.wingman ? "+WM" : "") + "  •  LIVES " + state.lives, viewW * 0.5, 14);
  }

  // Right: Rank + Score
  ctx.textAlign = "right";
  if (state.combo >= 4) {
    ctx.fillStyle = Mechanics.palColor(pal, rank.color);
    ctx.fillText(rank.grade + " x" + state.combo + "  SCORE " + state.score, viewW - 8, 14);
  } else {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  }
  ctx.textAlign = "left";

  // 10. Contextual Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 58, 238, 40, "PLAYER 1 JOINED!", "A/D MOVE • SPACE FIRE • SHIFT DASH • ESC EXIT", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 214, 42, "DEFENSE BREACHED", "SCORE " + state.score + "  •  WAVE " + state.wave + "  •  REBOOTING...", pal.brightRed, pal, 1);
  } else if (state.bossWarningTimer > 0 && state.boss) {
    drawBanner(ctx, viewW, 58, 224, 34, "WARNING: " + state.boss.name, sec.name + " — WAVE " + state.wave, pal.brightRed, pal, Math.min(1, state.bossWarningTimer * 1.5));
  } else if (state.waveBannerTimer > 0) {
    drawBanner(ctx, viewW, 58, 206, 32, sec.name + " — WAVE " + state.wave, sec.subtitle, Mechanics.palColor(pal, sec.accentKey), pal, Math.min(1, state.waveBannerTimer * 1.6));
  }

  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 112 : ((state.waveBannerTimer > 0 || state.bossWarningTimer > 0) ? 98 : 58);
    drawBanner(ctx, viewW, toastY, 170, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // 11. Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.80;
  ctx.fillRect(0, WORLD_HEIGHT - Mechanics.BOT_BAR_H, viewW, Mechanics.BOT_BAR_H);
  ctx.globalAlpha = 1;
  ctx.font = viewW < 460 ? "bold 6px monospace" : "bold 6.5px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] STRAFE  [SPACE] FIRE  [SHIFT] DASH  [1-4] SECTOR  [M] SOUND  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
  } else if (state.showAttractHint) {
    ctx.fillStyle = pal.fg;
    ctx.globalAlpha = 0.70 + 0.30 * Math.sin(state.time * 3.0);
    ctx.fillText("PRESS SPACE TO PLAY  •  MOVE MOUSE OR ESC TO EXIT", viewW * 0.5, WORLD_HEIGHT - 4);
    ctx.globalAlpha = 0.72;
    ctx.textAlign = "right";
    ctx.font = "6px monospace";
    ctx.fillStyle = pal.fg;
    ctx.fillText("@cgranier • Neon", viewW - 8, WORLD_HEIGHT - 4);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "left";

  // Subtle theme-adaptive CRT scanline texture (zero hardcoded rgba!)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.022 : 0.075;
  for (var sl = 0; sl < WORLD_HEIGHT; sl += 4) ctx.fillRect(0, sl, viewW, 1);
  ctx.globalAlpha = 1;
  ctx.restore();
}
