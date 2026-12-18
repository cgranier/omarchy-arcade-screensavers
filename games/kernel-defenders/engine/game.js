.pragma library

// =============================================================================
// KERNEL DEFENDERS — Omarchy Space Invaders / Galaga Arcade Screensaver
// =============================================================================

var WORLD_HEIGHT = 292;
var PLAY_W = 420; // Centered tactical playfield (scales cleanly to 3:2 & 16:9!)

var BUNKER_FONT = {
  O: ["01110","10001","10001","10001","01110"],
  M: ["10001","11011","10101","10001","10001"],
  A: ["01110","10001","11111","10001","10001"],
  R: ["11110","10001","11110","10100","10010"],
  C: ["01111","10000","10000","10000","01111"],
  H: ["10001","10001","11111","10001","10001"],
  Y: ["10001","01010","00100","00100","00100"]
};

var BUG_POPUPS = ["FIXED: segfault", "PATCHED: X11", "0 LEAKS!", "FIXED: race cond", "CLEAN BUILD!", "NO OOM!"];
var POWERUP_SPECS = [
  { kind: "spread", label: "+hyprland SPREAD", color: "brightCyan" },
  { kind: "laser",  label: "+ripgrep LASER",   color: "brightMagenta" },
  { kind: "rapid",  label: "+pacman RAPID",    color: "brightYellow" },
  { kind: "repair", label: "+btop SHIELDS!",   color: "brightGreen" }
];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function buildBunkers() {
  var word = "OMARCHY";
  var blocks = [];
  var totalW = word.length * 46 - 16;
  var startX = Math.round((PLAY_W - totalW) * 0.5);
  var baseY = 224;
  var pix = 4;
  for (var i = 0; i < word.length; i++) {
    var glyph = BUNKER_FONT[word.charAt(i)];
    var lx = startX + i * 46;
    for (var r = 0; r < glyph.length; r++) {
      for (var c = 0; c < glyph[r].length; c++) {
        if (glyph[r].charAt(c) === "1") {
          blocks.push({ x: lx + c * pix, y: baseY + r * pix, w: pix, h: pix, hp: 2 });
        }
      }
    }
  }
  return blocks;
}

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startWave = Math.max(1, (opts.initialStage || 0) + 1);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    wave: startWave,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    waveBannerTimer: 1.5,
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
    comboTimer: 0,
    overclocked: false,
    popupIdx: 0,
    newRecordEvent: null,
    sfxQueue: [],
    ship: {
      x: PLAY_W * 0.5,
      y: 258,
      w: 18,
      h: 11,
      vx: 0,
      lastDir: 1,
      fireCd: 0,
      invuln: 0.6,
      dashTimer: 0,
      dashCd: 0,
      powerKind: "",
      powerTimer: 0
    },
    formationDir: 1,
    formationOffsetX: 0,
    formationOffsetY: 0,
    diveTimer: 2.2,
    invaders: [],
    boss: null,
    bunkers: buildBunkers(),
    bullets: [],
    enemyBullets: [],
    powerups: [],
    particles: [],
    shockwaves: [],
    popups: [],
    stars: [],
    input: { left: false, right: false, fire: false, dash: false, leftLatch: false, rightLatch: false }
  };

  for (var s = 0; s < 64; s++) {
    state.stars.push({
      x: (s * 73 + 13) % PLAY_W,
      y: 24 + ((s * 41) % 250),
      speed: 14 + (s % 4) * 10,
      size: (s % 5 === 0) ? 2 : 1
    });
  }

  spawnWave(state, startWave);
  return state;
}

function spawnWave(state, waveNum) {
  state.wave = waveNum;
  state.invaders = [];
  state.boss = null;
  state.bullets = [];
  state.enemyBullets = [];
  state.formationDir = 1;
  state.formationOffsetX = 0;
  state.formationOffsetY = 0;
  state.diveTimer = Math.max(1.3, 3.8 - waveNum * 0.18);
  state.waveBannerTimer = 1.5;

  if (waveNum % 3 === 0) {
    // Boss wave: COREDUMP MOTHERSHIP!
    var maxHp = 22 + waveNum * 4;
    state.boss = {
      x: PLAY_W * 0.5,
      y: 66,
      w: 64,
      h: 26,
      dir: 1,
      speed: 62 + waveNum * 4,
      hp: maxHp,
      maxHp: maxHp,
      fireTimer: 0.7,
      hurtTimer: 0
    };
  }

  var rows = (waveNum % 3 === 0) ? 2 : 4;
  var cols = 9;
  var kinds = ["clock", "glitch", "bug", "slime"];
  var startX = Math.round((PLAY_W - (cols - 1) * 32) * 0.5);
  var startY = (waveNum % 3 === 0) ? 106 : 52;

  for (var r = 0; r < rows; r++) {
    for (var c = 0; c < cols; c++) {
      state.invaders.push({
        kind: kinds[r % kinds.length],
        homeX: startX + c * 32,
        homeY: startY + r * 22,
        x: startX + c * 32,
        y: startY + r * 22,
        w: 16,
        h: 12,
        alive: true,
        diving: false,
        diveT: 0,
        diveStartX: 0,
        diveStartY: 0,
        diveTargetX: 0,
        fireCd: 2.2 + Math.random() * 5.5,
        pts: (4 - r) * 50
      });
    }
  }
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
    state.impactFlashTimer = 0.045;
    state.impactFlashColor = "accent";
  }
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (state.sfxQueue.length < 16) state.sfxQueue.push({ name: name, extra: extra || 0 });
}

function spawnBurst(state, x, y, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    var spd = 30 + Math.random() * 105;
    state.particles.push({
      x: x, y: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      size: Math.random() < 0.45 ? 3 : 2, life: 0.30 + Math.random() * 0.35, maxLife: 0.65, colorKey: colorKey
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({ x: x, y: y, vy: -24, text: text, colorKey: colorKey || "brightFg", life: 1.0, maxLife: 1.0 });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({ x: x, y: y, r: 4, maxR: maxR || 44, life: 0.28, maxLife: 0.28, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false; state.input.right = false;
  state.input.fire = false; state.input.dash = false;
  state.input.leftLatch = false; state.input.rightLatch = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.waveBannerTimer = 0;
  state.ship.invuln = Math.max(state.ship.invuln, 1.2);
  state.hitstopTimer = 0.055;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  spawnShockwave(state, state.ship.x, state.ship.y, 52, "cyan");
  spawnBurst(state, state.ship.x, state.ship.y, "cyan", 16);
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, state.ship.x, state.ship.y - 14, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.lives = 3;
  state.combo = 0;
  state.overclocked = false;
  state.phase = "playing";
  state.ship.x = PLAY_W * 0.5;
  state.ship.powerKind = "";
  state.ship.powerTimer = 0;
  state.bunkers = buildBunkers();
  spawnWave(state, 1);
}

function nextStage(state) { spawnWave(state, state.wave + 1); }
function generateRandom(state) { spawnWave(state, state.wave + 1); }
function jumpToStage(state, idx) { spawnWave(state, Math.max(1, (idx || 0) + 1)); }

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "left") { state.input.left = active; if (active) state.input.leftLatch = true; }
  else if (name === "right") { state.input.right = active; if (active) state.input.rightLatch = true; }
  else if (name === "primary" || name === "up" || name === "rotCW") { state.input.fire = active; }
  else if (name === "secondary" || name === "hold") { if (active) state.input.dash = true; }
}

function fireShipWeapon(state) {
  var sh = state.ship;
  if (sh.fireCd > 0) return;
  var rapid = sh.powerKind === "rapid" || state.overclocked;
  sh.fireCd = rapid ? 0.11 : 0.18;

  if (sh.powerKind === "spread") {
    state.bullets.push({ x: sh.x, y: sh.y - 8, vx: 0, vy: -310, pierce: false, color: "brightCyan" });
    state.bullets.push({ x: sh.x - 4, y: sh.y - 6, vx: -58, vy: -295, pierce: false, color: "brightCyan" });
    state.bullets.push({ x: sh.x + 4, y: sh.y - 6, vx: 58, vy: -295, pierce: false, color: "brightCyan" });
  } else if (sh.powerKind === "laser") {
    state.bullets.push({ x: sh.x, y: sh.y - 10, vx: 0, vy: -390, pierce: true, color: "brightMagenta" });
    sh.fireCd = 0.20;
  } else {
    state.bullets.push({ x: sh.x, y: sh.y - 8, vx: 0, vy: -320, pierce: false, color: "accent" });
  }
  emitSfx(state, "jump");
}

function computeAi(state) {
  var sh = state.ship;
  var move = 0;
  var wantFire = true;
  var wantDash = false;

  // 1. Dodge incoming enemy bullets first!
  var dangerLeft = 0, dangerRight = 0, urgent = false;
  for (var i = 0; i < state.enemyBullets.length; i++) {
    var b = state.enemyBullets[i];
    if (b.y > 140 && b.y < sh.y + 10) {
      var dx = b.x - sh.x;
      if (Math.abs(dx) < 26) {
        if (b.y > 224 && Math.abs(dx) < 14) urgent = true;
        if (dx >= 0) dangerRight += (26 - dx);
        else dangerLeft += (26 + dx);
      }
    }
  }

  if (dangerLeft > 0 || dangerRight > 0) {
    move = (dangerRight >= dangerLeft) ? -1 : 1;
    if (sh.x < 34) move = 1;
    if (sh.x > PLAY_W - 34) move = -1;
    if (urgent && sh.dashCd <= 0) wantDash = true;
    return { move: move, fire: wantFire, dash: wantDash };
  }

  // 2. Grab falling powerup if close
  for (var p = 0; p < state.powerups.length; p++) {
    var pu = state.powerups[p];
    if (pu.y > 130) {
      var pdx = pu.x - sh.x;
      if (Math.abs(pdx) > 5) return { move: pdx > 0 ? 1 : -1, fire: true, dash: false };
    }
  }

  // 3. Track diving invader, else boss, else lowest invader
  var targetX = PLAY_W * 0.5;
  var bestScore = -1e9;
  for (var k = 0; k < state.invaders.length; k++) {
    var inv = state.invaders[k];
    if (!inv.alive) continue;
    var sc = inv.y + (inv.diving ? 180 : 0) - Math.abs(inv.x - sh.x) * 0.25;
    if (sc > bestScore) { bestScore = sc; targetX = inv.x; }
  }
  if (state.boss && state.boss.hp > 0 && bestScore < 190) {
    targetX = state.boss.x;
  }
  if (Math.abs(targetX - sh.x) > 6) move = targetX > sh.x ? 1 : -1;
  return { move: move, fire: wantFire, dash: false };
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.waveBannerTimer > 0) state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  for (var s = 0; s < state.stars.length; s++) {
    state.stars[s].y += state.stars[s].speed * dt;
    if (state.stars[s].y > WORLD_HEIGHT - 16) state.stars[s].y = 24;
  }
  updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) { state.combo = 0; state.overclocked = false; }
  }

  var sh = state.ship;
  if (sh.fireCd > 0) sh.fireCd = Math.max(0, sh.fireCd - dt);
  if (sh.invuln > 0) sh.invuln = Math.max(0, sh.invuln - dt);
  if (sh.dashTimer > 0) sh.dashTimer = Math.max(0, sh.dashTimer - dt);
  if (sh.dashCd > 0) sh.dashCd = Math.max(0, sh.dashCd - dt);
  if (sh.powerTimer > 0) {
    sh.powerTimer = Math.max(0, sh.powerTimer - dt);
    if (sh.powerTimer === 0) sh.powerKind = "";
  }

  var moveDir = 0, wantFire = false, wantDash = false;
  if (state.manualMode) {
    if (state.input.left || state.input.leftLatch) moveDir -= 1;
    if (state.input.right || state.input.rightLatch) moveDir += 1;
    state.input.leftLatch = false;
    state.input.rightLatch = false;
    wantFire = state.input.fire;
    wantDash = state.input.dash;
    state.input.dash = false;
  } else {
    var ai = computeAi(state);
    moveDir = ai.move;
    wantFire = ai.fire;
    wantDash = ai.dash;
  }

  if (moveDir !== 0) sh.lastDir = moveDir > 0 ? 1 : -1;
  if (wantDash && sh.dashCd <= 0) {
    sh.dashTimer = 0.22;
    sh.dashCd = 1.1;
    sh.invuln = Math.max(sh.invuln, 0.28);
    sh.vx = (moveDir !== 0 ? moveDir : (sh.lastDir || 1)) * 320;
    spawnBurst(state, sh.x, sh.y, "brightCyan", 8);
    emitSfx(state, "dash");
  }

  var speed = sh.dashTimer > 0 ? 310 : 185;
  if (sh.dashTimer <= 0) sh.vx += (moveDir * speed - sh.vx) * Math.min(1, 18 * dt);
  sh.x = Math.max(20, Math.min(PLAY_W - 20, sh.x + sh.vx * dt));
  if (wantFire) fireShipWeapon(state);

  // Formation march + Galaga dive-bombers!
  var aliveCount = 0;
  var minX = PLAY_W, maxX = 0;
  for (var i = 0; i < state.invaders.length; i++) {
    var inv = state.invaders[i];
    if (!inv.alive) continue;
    aliveCount++;
    if (!inv.diving) {
      inv.x = inv.homeX + state.formationOffsetX;
      inv.y = inv.homeY + state.formationOffsetY;
      if (inv.x < minX) minX = inv.x;
      if (inv.x > maxX) maxX = inv.x;
    }
  }

  var marchSpeed = (16 + state.wave * 3.2) * (1 + Math.max(0, 1 - aliveCount / 36) * 0.95);
  state.formationOffsetX += state.formationDir * marchSpeed * dt;
  if (maxX > PLAY_W - 24 && state.formationDir > 0) {
    state.formationDir = -1;
    state.formationOffsetY = Math.min(54, state.formationOffsetY + 5);
  } else if (minX < 24 && state.formationDir < 0) {
    state.formationDir = 1;
    state.formationOffsetY = Math.min(54, state.formationOffsetY + 5);
  }

  // Trigger periodic Galaga swoop dives!
  state.diveTimer -= dt;
  if (state.diveTimer <= 0 && aliveCount > 0) {
    state.diveTimer = Math.max(1.2, 3.6 - state.wave * 0.18);
    var candidates = [];
    for (var ci = 0; ci < state.invaders.length; ci++) {
      if (state.invaders[ci].alive && !state.invaders[ci].diving) candidates.push(state.invaders[ci]);
    }
    if (candidates.length > 0) {
      var pick = candidates[Math.floor(Math.random() * candidates.length)];
      pick.diving = true;
      pick.diveT = 0;
      pick.diveStartX = pick.x;
      pick.diveStartY = pick.y;
      pick.diveTargetX = sh.x;
    }
  }

  // Update invaders (diving arcs + enemy fire)
  for (var ii = 0; ii < state.invaders.length; ii++) {
    var iv = state.invaders[ii];
    if (!iv.alive) continue;
    if (iv.diving) {
      iv.diveT += dt * 0.65;
      var t = iv.diveT;
      iv.x = iv.diveStartX + (iv.diveTargetX - iv.diveStartX) * Math.min(1, t * 1.2) + Math.sin(t * Math.PI * 3) * 34;
      iv.y = iv.diveStartY + t * 230;
      if (Math.random() < dt * 1.4) {
        state.enemyBullets.push({ x: iv.x, y: iv.y + 6, vx: (sh.x - iv.x) * 0.35, vy: 145 });
      }
      if (iv.y > WORLD_HEIGHT + 12) {
        iv.diving = false;
        iv.x = iv.homeX + state.formationOffsetX;
        iv.y = 26;
      }
    } else {
      iv.fireCd -= dt;
      if (iv.fireCd <= 0) {
        iv.fireCd = Math.max(1.8, 6.2 - state.wave * 0.30) + Math.random() * 4.0;
        if (state.enemyBullets.length < 3 + state.wave) {
          state.enemyBullets.push({ x: iv.x, y: iv.y + 7, vx: 0, vy: 92 + state.wave * 6 });
        }
      }
    }

    // Invader colliding with ship
    if (sh.invuln <= 0 && Math.abs(iv.x - sh.x) < 14 && Math.abs(iv.y - sh.y) < 12) {
      iv.alive = false;
      damageShip(state);
    }
  }

  // Update Coredump Mothership Boss!
  if (state.boss && state.boss.hp > 0) {
    var b = state.boss;
    if (b.hurtTimer > 0) b.hurtTimer = Math.max(0, b.hurtTimer - dt);
    b.x += b.dir * b.speed * dt;
    if (b.x > PLAY_W - 44) b.dir = -1;
    if (b.x < 44) b.dir = 1;
    b.fireTimer -= dt;
    if (b.fireTimer <= 0) {
      b.fireTimer = 0.85;
      state.enemyBullets.push({ x: b.x - 18, y: b.y + 13, vx: -28, vy: 148 });
      state.enemyBullets.push({ x: b.x,      y: b.y + 14, vx: 0,   vy: 162 });
      state.enemyBullets.push({ x: b.x + 18, y: b.y + 13, vx: 28,  vy: 148 });
    }
  }

  // Update player bullets
  for (var bi = state.bullets.length - 1; bi >= 0; bi--) {
    var bl = state.bullets[bi];
    bl.x += bl.vx * dt;
    bl.y += bl.vy * dt;
    if (bl.y < 22 || bl.x < 0 || bl.x > PLAY_W) { state.bullets.splice(bi, 1); continue; }

    var consumed = false;
    // Hit boss
    if (state.boss && state.boss.hp > 0 && Math.abs(bl.x - state.boss.x) < state.boss.w * 0.5 && Math.abs(bl.y - state.boss.y) < state.boss.h * 0.5) {
      state.boss.hp--;
      state.boss.hurtTimer = 0.08;
      state.score += 40;
      spawnBurst(state, bl.x, bl.y, "brightRed", 5);
      emitSfx(state, "bosshit");
      if (state.boss.hp <= 0) {
        state.score += 1500;
        state.hitstopTimer = 0.08;
        state.impactFlashTimer = 0.09;
        state.impactFlashColor = "brightYellow";
        state.shakeMag = 5.5; state.shakeTime = 0.35;
        spawnShockwave(state, state.boss.x, state.boss.y, 92, "brightYellow");
        spawnBurst(state, state.boss.x, state.boss.y, "brightRed", 32);
        spawnPopup(state, state.boss.x, state.boss.y, "COREDUMP PATCHED! +1500", "brightYellow");
        emitSfx(state, "bossko");
        state.boss = null;
      }
      if (!bl.pierce) consumed = true;
    }

    // Hit invaders
    for (var k2 = 0; !consumed && k2 < state.invaders.length; k2++) {
      var iv2 = state.invaders[k2];
      if (!iv2.alive) continue;
      if (Math.abs(bl.x - iv2.x) < 10 && Math.abs(bl.y - iv2.y) < 8) {
        iv2.alive = false;
        state.combo++;
        state.comboTimer = 2.6;
        if (state.combo >= 6 && !state.overclocked) {
          state.overclocked = true;
          spawnPopup(state, sh.x, sh.y - 18, "OVERCLOCKED!", "brightGreen");
        }
        var pts = Math.round(iv2.pts * (state.overclocked ? 1.5 : 1.0));
        state.score += pts;
        spawnBurst(state, iv2.x, iv2.y, iv2.kind === "clock" ? "brightYellow" : "brightRed", 10);
        if (iv2.diving || state.combo % 4 === 0) {
          spawnPopup(state, iv2.x, iv2.y, BUG_POPUPS[state.popupIdx % BUG_POPUPS.length], "brightGreen");
          state.popupIdx++;
        }
        if (Math.random() < (iv2.diving ? 0.38 : 0.09)) {
          var spec = POWERUP_SPECS[Math.floor(Math.random() * POWERUP_SPECS.length)];
          state.powerups.push({ x: iv2.x, y: iv2.y, kind: spec.kind, label: spec.label, color: spec.color });
        }
        emitSfx(state, "stomp", state.combo);
        if (!bl.pierce) consumed = true;
      }
    }
    if (consumed) state.bullets.splice(bi, 1);
  }

  // Update enemy bullets (check OMARCHY bunkers & player ship!)
  for (var ebi = state.enemyBullets.length - 1; ebi >= 0; ebi--) {
    var eb = state.enemyBullets[ebi];
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    if (eb.y > WORLD_HEIGHT - 14) { state.enemyBullets.splice(ebi, 1); continue; }

    var hitBunker = false;
    for (var bki = state.bunkers.length - 1; bki >= 0; bki--) {
      var bk = state.bunkers[bki];
      if (eb.x >= bk.x - 1 && eb.x <= bk.x + bk.w + 1 && eb.y >= bk.y - 1 && eb.y <= bk.y + bk.h + 1) {
        bk.hp--;
        spawnBurst(state, eb.x, eb.y, "accent", 4);
        if (bk.hp <= 0) state.bunkers.splice(bki, 1);
        hitBunker = true;
        break;
      }
    }
    if (hitBunker) { state.enemyBullets.splice(ebi, 1); continue; }

    if (sh.invuln <= 0 && Math.abs(eb.x - sh.x) < 9 && Math.abs(eb.y - sh.y) < 7) {
      state.enemyBullets.splice(ebi, 1);
      damageShip(state);
    }
  }

  // Update powerups
  for (var pui = state.powerups.length - 1; pui >= 0; pui--) {
    var pu = state.powerups[pui];
    pu.y += 72 * dt;
    if (pu.y > WORLD_HEIGHT - 14) { state.powerups.splice(pui, 1); continue; }
    if (Math.abs(pu.x - sh.x) < 14 && Math.abs(pu.y - sh.y) < 12) {
      if (pu.kind === "repair") {
        state.bunkers = buildBunkers();
      } else {
        sh.powerKind = pu.kind;
        sh.powerTimer = 9.5;
      }
      state.score += 250;
      spawnShockwave(state, sh.x, sh.y, 40, pu.color);
      spawnPopup(state, sh.x, sh.y - 14, pu.label, pu.color);
      emitSfx(state, "levelup");
      state.powerups.splice(pui, 1);
    }
  }

  // Wave cleared!
  var anyAlive = (state.boss && state.boss.hp > 0);
  for (var a2 = 0; !anyAlive && a2 < state.invaders.length; a2++) {
    if (state.invaders[a2].alive) anyAlive = true;
  }
  if (!anyAlive) {
    state.score += 500 * state.wave;
    spawnShockwave(state, PLAY_W * 0.5, 130, 90, "brightGreen");
    spawnPopup(state, PLAY_W * 0.5, 130, "WAVE " + state.wave + " CLEARED!", "brightGreen");
    emitSfx(state, "victory");
    spawnWave(state, state.wave + 1);
  }

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function damageShip(state) {
  var sh = state.ship;
  state.lives--;
  sh.invuln = 1.6;
  sh.powerKind = "";
  state.combo = 0;
  state.overclocked = false;
  state.shakeMag = 4.5; state.shakeTime = 0.25;
  spawnBurst(state, sh.x, sh.y, "brightRed", 20);
  emitSfx(state, state.lives > 0 ? "hurt" : "gameover");
  if (state.lives <= 0) {
    state.phase = "gameover";
    state.phaseTimer = 0;
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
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

// =============================================================================
// RENDERER
// =============================================================================
function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    case "cyan": return pal.cyan;
    default: return pal.brightFg;
  }
}

function drawInvader(ctx, ox, iv, pal, time) {
  var x = Math.round(ox + iv.x);
  var y = Math.round(iv.y);
  var f = Math.floor(time * 5 + iv.homeX * 0.1) % 2;

  if (iv.kind === "clock") {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(x - 6, y - 4, 12, 8);
    ctx.fillRect(x - 4, y - 6, 8, 12);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - 6, y - 6, 3, 2);
    ctx.fillRect(x + 3, y - 6, 3, 2);
    ctx.fillStyle = pal.brightFg;
    ctx.fillRect(x, y - 2, 1, 3);
    ctx.fillRect(x, y, f ? 2 : -2, 1);
  } else if (iv.kind === "glitch") {
    ctx.fillStyle = pal.brightMagenta;
    ctx.fillRect(x - 5, y - 3, 10, 6);
    ctx.fillRect(x - 8, y - (f ? 4 : 1), 3, 4);
    ctx.fillRect(x + 5, y - (f ? 4 : 1), 3, 4);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - 3, y - 1, 2, 2);
    ctx.fillRect(x + 1, y - 1, 2, 2);
  } else if (iv.kind === "bug") {
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(x - 6, y - 3, 12, 6);
    ctx.fillRect(x - 4, y - 5, 8, 2);
    ctx.fillRect(x - 7, y + (f ? 1 : 3), 2, 2);
    ctx.fillRect(x + 5, y + (f ? 1 : 3), 2, 2);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - 3, y - 1, 2, 2);
    ctx.fillRect(x + 1, y - 1, 2, 2);
  } else {
    ctx.fillStyle = pal.brightGreen;
    ctx.fillRect(x - 6, y - 2, 12, 6);
    ctx.fillRect(x - 4, y - 4, 8, 2);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(x - 3, y - 1, 2, 2);
    ctx.fillRect(x + 1, y - 1, 2, 2);
  }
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

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - PLAY_W) * 0.5 + shakeX);

  // Scrolling starfield
  for (var s = 0; s < state.stars.length; s++) {
    var st = state.stars[s];
    ctx.globalAlpha = pal.isLight ? 0.35 : 0.65;
    ctx.fillStyle = (s % 5 === 0) ? pal.accent : pal.fg;
    ctx.fillRect(Math.round(ox + st.x), Math.round(st.y + shakeY), st.size, st.size);
  }
  ctx.globalAlpha = 1;

  // Playfield subtle rails
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = 0.28;
  ctx.strokeRect(ox + 0.5, 24.5, PLAY_W - 1, WORLD_HEIGHT - 40);
  ctx.globalAlpha = 1;

  // Destructible OMARCHY letter bunkers
  for (var bki = 0; bki < state.bunkers.length; bki++) {
    var bk = state.bunkers[bki];
    ctx.fillStyle = bk.hp >= 2 ? pal.accent : pal.muted;
    ctx.fillRect(Math.round(ox + bk.x), Math.round(bk.y + shakeY), bk.w - 0.5, bk.h - 0.5);
  }

  // Boss Mothership
  if (state.boss && state.boss.hp > 0) {
    var b = state.boss;
    var bx = Math.round(ox + b.x);
    var by = Math.round(b.y + shakeY);
    ctx.fillStyle = b.hurtTimer > 0 ? pal.brightFg : pal.brightRed;
    ctx.fillRect(bx - 30, by - 8, 60, 14);
    ctx.fillRect(bx - 20, by - 13, 40, 5);
    ctx.fillRect(bx - 12, by + 6, 24, 5);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 22, by - 4, 44, 6);
    ctx.fillStyle = pal.brightYellow;
    for (var l = -18; l <= 18; l += 9) ctx.fillRect(bx + l - 2, by - 2, 4, 2);

    // Charge-up telegraph glow before Mothership 3-way volley!
    if (b.fireTimer < 0.32) {
      var chargePulse = 0.45 + 0.55 * (1 - b.fireTimer / 0.32);
      ctx.globalAlpha = chargePulse;
      ctx.fillStyle = pal.brightYellow;
      ctx.beginPath(); ctx.arc(bx - 18, by + 11, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx,      by + 12, 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + 18, by + 11, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Boss HP bar (with crisp border for light & dark themes)
    var bw = 136;
    var barBoxX = Math.round(viewW * 0.5 - bw * 0.5) - 2;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(barBoxX, 27, bw + 4, 14);
    ctx.strokeStyle = pal.brightRed;
    ctx.lineWidth = 1;
    ctx.strokeRect(barBoxX + 0.5, 27.5, bw + 3, 13);
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(barBoxX + 2, 35, bw, 4);
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(barBoxX + 2, 35, Math.round(bw * (b.hp / b.maxHp)), 4);
    ctx.font = "bold 6px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.brightRed;
    ctx.fillText("BOSS: COREDUMP MOTHERSHIP", viewW * 0.5, 34);
    ctx.textAlign = "left";
  }

  // Invaders
  for (var i = 0; i < state.invaders.length; i++) {
    if (state.invaders[i].alive) drawInvader(ctx, ox, state.invaders[i], pal, state.time);
  }

  // Powerups
  for (var pu = 0; pu < state.powerups.length; pu++) {
    var p = state.powerups[pu];
    var px = Math.round(ox + p.x), py = Math.round(p.y + shakeY);
    ctx.fillStyle = palColor(pal, p.color);
    ctx.fillRect(px - 5, py - 5, 10, 10);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(px - 3, py - 3, 6, 6);
    ctx.fillStyle = palColor(pal, p.color);
    ctx.fillRect(px - 1, py - 2, 2, 4);
    ctx.fillRect(px - 2, py - 1, 4, 2);
  }

  // Bullets
  for (var bi = 0; bi < state.bullets.length; bi++) {
    var bl = state.bullets[bi];
    ctx.fillStyle = palColor(pal, bl.color);
    ctx.fillRect(Math.round(ox + bl.x - 1), Math.round(bl.y - 5 + shakeY), bl.pierce ? 3 : 2, bl.pierce ? 12 : 8);
  }
  for (var ebi = 0; ebi < state.enemyBullets.length; ebi++) {
    var eb = state.enemyBullets[ebi];
    ctx.fillStyle = pal.brightRed;
    ctx.fillRect(Math.round(ox + eb.x - 1.5), Math.round(eb.y - 3 + shakeY), 3, 7);
  }

  // Defender Ship (translucent shield shimmer when invuln instead of vanishing)
  var sh = state.ship;
  if (state.phase !== "gameover") {
    var sx = Math.round(ox + sh.x), sy = Math.round(sh.y + shakeY);
    if (sh.invuln > 0) {
      ctx.globalAlpha = 0.50 + 0.35 * Math.sin(state.time * 28);
      ctx.strokeStyle = pal.brightCyan;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = sh.dashTimer > 0 ? pal.brightCyan : pal.accent;
    ctx.fillRect(sx - 9, sy, 18, 5);
    ctx.fillRect(sx - 5, sy - 4, 10, 4);
    ctx.fillRect(sx - 2, sy - 7, 4, 3);
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(sx - 2, sy - 3, 4, 3);
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(sx - 6, sy + 5, 3, 2 + (Math.floor(state.time * 20) % 2));
    ctx.fillRect(sx + 3, sy + 5, 3, 2 + (Math.floor(state.time * 20 + 1) % 2));
    ctx.globalAlpha = 1;
  }

  // Shockwaves, Particles & Popups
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
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + pop.x) + 1, Math.round(pop.y + shakeY) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + pop.x), Math.round(pop.y + shakeY));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.26, state.impactFlashTimer * 4);
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, 22, viewW, WORLD_HEIGHT - 22);
    ctx.globalAlpha = 1;
  }

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("KERNEL DEFENDERS", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = sh.powerKind ? pal.brightCyan : pal.brightGreen;
  ctx.fillText(sh.powerKind ? (sh.powerKind.toUpperCase() + " " + sh.powerTimer.toFixed(1) + "s") : ("WAVE " + state.wave + "  •  LIVES " + state.lives), viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 224, 38, "PLAYER 1 JOINED!", "A/D MOVE • SPACE FIRE • SHIFT DASH • ESC EXIT", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "DEFENSE BREACHED", "SCORE " + state.score + "  •  WAVE " + state.wave + "  •  REBOOTING...", pal.brightRed, pal, 1);
  } else if (state.waveBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 186, 24, (state.wave % 3 === 0 ? "BOSS WAVE " : "INVASION WAVE ") + state.wave, "", state.wave % 3 === 0 ? pal.brightRed : pal.accent, pal, Math.min(1, state.waveBannerTimer * 1.6));
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : ((state.stageBannerTimer > 0 || state.waveBannerTimer > 0 || state.sectorBannerTimer > 0 || state.workspaceBannerTimer > 0) ? 88 : 56);
    drawBanner(ctx, viewW, toastY, 168, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.86 : 0.78;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.globalAlpha = 1;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[A/D] STRAFE  [SPACE] FIRE  [SHIFT] DASH  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  ctx.fillStyle = pal.isLight ? "rgba(0,0,0,0.020)" : "rgba(0,0,0,0.065)";
  for (var sl = 0; sl < WORLD_HEIGHT; sl += 4) ctx.fillRect(0, sl, viewW, 1);
  ctx.restore();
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
  ctx.font = "bold 10px monospace";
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
