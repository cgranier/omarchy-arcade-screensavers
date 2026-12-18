.pragma library

.import "sprites.js" as Sprites
.import "level.js" as Level

var GRAVITY = 820;
var RUN_SPEED = 132;
var DASH_SPEED = 216;
var JUMP_VEL = -305;
var DOUBLE_JUMP_VEL = -278;
var SWIM_KICK_VEL = -195;
var SPRING_VEL = -418;
var STOMP_VEL = -268;

var BUG_POPUPS = [
  "FIXED: segfault",
  "FIXED: nvidia-dkms",
  "PATCHED: wayland",
  "NO MORE X11!",
  "FIXED: race cond",
  "PATCHED: glibc",
  "FIXED: nil ptr",
  "FIXED: OOM",
  "FIXED: systemd"
];

var SLIME_POPUPS = [
  "MEM FREED!",
  "0 LEAKS!",
  "FREE(PTR)!",
  "HEAP CLEAN!"
];

var PKG_POPUPS = [
  "+hyprland",
  "+neovim",
  "+omarchy",
  "+ghostty",
  "+quickshell",
  "+foot",
  "+btop",
  "+lazygit",
  "+fzf",
  "+starship",
  "+ripgrep"
];

function createGame(manualMode, initialStage, randomMode, initialSeed) {
  var isRnd = !!randomMode || (typeof initialStage === "number" && initialStage < 0);
  var startStage = isRnd ? -1 : ((typeof initialStage === "number" && initialStage >= 0) ? (initialStage % Level.STAGE_COUNT) : 0);
  var state = {
    manualMode: !!manualMode,
    showAttractHint: !manualMode,
    randomMode: isRnd,
    stageIndex: startStage,
    randomSeed: initialSeed || (Math.floor(Math.random() * 89999) + 10000),
    runIndex: 0,
    time: 0,
    runTime: 0,
    introTimer: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightFg",
    feverStreak: 0,
    feverTimer: 0,
    overclocked: false,
    bugPopupIdx: 0,
    slimePopupIdx: 0,
    pkgPopupIdx: 0,
    bestTimes: {},
    newRecordFlag: false,
    newRecordEvent: null,
    sfxQueue: [],
    phase: "running",
    phaseTimer: 0,
    nextStageIndex: 0,
    fadeAlpha: 0,
    shakeTime: 0,
    shakeMag: 0,
    bugsSquashed: 0,
    pkgsCollected: 0,
    totalPkgs: 0,
    comboCount: 0,
    litLetters: {},
    cameraX: 0,
    viewW: 520,
    viewH: 292,
    input: {
      left: false,
      right: false,
      leftLatch: false,
      rightLatch: false,
      jumpHeld: false,
      jumpBuffer: 0,
      jumpCut: false,
      dashPressed: false
    },
    level: null,
    hero: null,
    chaser: null,
    particles: [],
    shockwaves: [],
    popups: [],
    afterimages: [],
    stars: [],
    clouds: [],
    bubbles: []
  };

  initBackdrop(state);
  loadStage(state, startStage, 0, state.randomSeed);
  return state;
}

function loadSavedScores(state, scoresObj) {
  if (!state || !scoresObj || typeof scoresObj !== "object") return;
  for (var k in scoresObj) {
    var v = Number(scoresObj[k]);
    if (isFinite(v) && v > 0) state.bestTimes[k] = v;
  }
}

function setThemeName(state, name, announce) {
  if (!state) return;
  var clean = String(name || "").replace(/^\s+|\s+$/g, "").replace(/[-_]+/g, " ").toUpperCase();
  if (!clean) return;
  var changed = state.themeName !== "" && state.themeName !== clean;
  state.themeName = clean;
  if (announce && changed) {
    state.themeToastTimer = 1.85;
    state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.045);
    state.impactFlashColor = "accent";
    if (state.hero) {
      spawnShockwave(state, state.hero.x + state.hero.w * 0.5, state.hero.y + state.hero.h * 0.5, 42, "accent");
    }
  }
}

function initBackdrop(state) {
  state.stars = [];
  for (var i = 0; i < 72; i++) {
    state.stars.push({
      x: (i * 97 + 23) % 920,
      y: 26 + ((i * 53 + 11) % 165),
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.7
    });
  }
  state.clouds = [];
  for (var c = 0; c < 10; c++) {
    state.clouds.push({
      x: c * 135 + 15,
      y: 36 + (c % 3) * 24,
      w: 44 + (c % 4) * 14,
      speed: 5 + (c % 3) * 3
    });
  }
  state.bubbles = [];
  for (var b = 0; b < 32; b++) {
    state.bubbles.push({
      x: (b * 61 + 17) % 640,
      y: 30 + ((b * 43) % 220),
      r: (b % 3 === 0) ? 3 : 2,
      speed: 14 + (b % 4) * 6,
      phase: b * 0.8
    });
  }
}

function loadStage(state, stageIndex, runIndex, seedOverride) {
  var isRnd = stageIndex < 0;
  state.stageIndex = isRnd ? -1 : (((stageIndex % Level.STAGE_COUNT) + Level.STAGE_COUNT) % Level.STAGE_COUNT);
  state.runIndex = runIndex;
  var seed = seedOverride || (Math.floor(Math.random() * 89999) + 10000);
  if (isRnd) state.randomSeed = seed;

  state.level = Level.buildStage(state.stageIndex, runIndex, seed);
  state.runTime = 0;
  state.introTimer = 2.0;
  state.hitstopTimer = 0;
  state.impactFlashTimer = 0;
  state.feverStreak = 0;
  state.feverTimer = 0;
  state.overclocked = false;
  state.newRecordFlag = false;
  state.phase = "running";
  state.phaseTimer = 0;
  state.bugsSquashed = 0;
  state.pkgsCollected = 0;
  state.comboCount = 0;
  state.totalPkgs = state.level.gems.length;
  state.litLetters = {};
  state.particles = [];
  state.shockwaves = [];
  state.popups = [];
  state.afterimages = [];
  state.cameraX = 0;

  state.hero = {
    x: state.level.spawnX,
    y: state.level.spawnY,
    w: 22,
    h: 24,
    vx: state.manualMode ? 0 : RUN_SPEED,
    vy: 0,
    scaleX: 1.0,
    scaleY: 1.0,
    facing: 1,
    onGround: false,
    coyoteTime: 0,
    airJumpsLeft: 1,
    jumpCooldown: 0,
    invulnTimer: 0.65,
    dashTimer: 0,
    dashCooldown: 0,
    animTimer: 0,
    stuckTimer: 0,
    lastX: state.level.spawnX,
    waypointIdx: 0
  };

  state.chaser = {
    x: -78,
    y: 168,
    radius: 44,
    speed: state.level.chaserSpeed + (runIndex % 3) * 3,
    angle: 0
  };

  spawnBurst(state, state.hero.x + 11, state.hero.y + 12, "accent", 14);
}

function jumpToStage(state, stageIndex) {
  state.randomMode = false;
  state.fadeAlpha = 0;
  loadStage(state, stageIndex, state.runIndex);
}

function generateRandomStage(state, optionalSeed) {
  state.fadeAlpha = 0;
  var seed = optionalSeed || (Math.floor(Math.random() * 89999) + 10000);
  loadStage(state, -1, state.runIndex, seed);
}

function restartStage(state) {
  state.fadeAlpha = 0;
  loadStage(state, state.stageIndex, state.runIndex, state.randomSeed);
}

// Seamless Arcade Cabinet Drop-In! Takes over right where the AI left off.
function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (state.sfxQueue.length < 16) state.sfxQueue.push({ name: name, extra: extra || 0 });
}

function triggerDropIn(state) {
  if (!state) return;
  if (state.manualMode) return;
  state.manualMode = true;
  state.input.left = false;
  state.input.right = false;
  state.input.leftLatch = false;
  state.input.rightLatch = false;
  state.input.jumpHeld = false;
  state.input.jumpBuffer = 0;
  state.input.dashPressed = false;
  state.dropInBannerTimer = 1.65;
  state.introTimer = 0;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
  state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.06);
  state.impactFlashColor = "cyan";
  if (state.hero) {
    state.hero.invulnTimer = Math.max(state.hero.invulnTimer, 1.0);
    state.hero.scaleX = 0.78;
    state.hero.scaleY = 1.28;
    spawnBurst(state, state.hero.x + 11, state.hero.y + 12, "cyan", 18);
    spawnShockwave(state, state.hero.x + 11, state.hero.y + 12, 48, "cyan");
    spawnPopup(state, state.hero.x + 11, state.hero.y - 12, "PLAYER 1!", "cyan");
  }
  emitSfx(state, "dropin");
  triggerShake(state, 3.5, 0.18);
}

function toggleManualMode(state) {
  if (!state.manualMode) {
    triggerDropIn(state);
    return;
  }
  state.manualMode = false;
  state.input.left = false;
  state.input.right = false;
  state.input.leftLatch = false;
  state.input.rightLatch = false;
  state.input.jumpHeld = false;
  state.input.jumpBuffer = 0;
  state.input.dashPressed = false;
  spawnPopup(state, state.hero.x + 11, state.hero.y - 10, "AUTO-AI MODE", "accent");
}

function setInput(state, name, active) {
  if (!state) return;
  if (name === "jump") {
    if (active && !state.input.jumpHeld) {
      state.input.jumpBuffer = 0.13;
    } else if (!active && state.input.jumpHeld) {
      state.input.jumpCut = true;
    }
    state.input.jumpHeld = active;
  } else if (name === "dash") {
    if (active) state.input.dashPressed = true;
  } else {
    state.input[name] = active;
    if (active && name === "left") state.input.leftLatch = true;
    if (active && name === "right") state.input.rightLatch = true;
  }
}

function addFever(state, amount) {
  state.feverStreak += amount;
  state.feverTimer = 3.0;
  if (!state.overclocked && state.feverStreak >= 5) {
    state.overclocked = true;
    state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.055);
    state.impactFlashColor = "green";
    if (state.hero) {
      spawnShockwave(state, state.hero.x + 11, state.hero.y + 12, 46, "green");
      spawnBurst(state, state.hero.x + 11, state.hero.y + 12, "green", 16);
      spawnPopup(state, state.hero.x + 11, state.hero.y - 14, "OVERCLOCKED!", "green");
    }
  }
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({
    x: x, y: y, r: 4, maxR: maxR || 34, life: 0.28, maxLife: 0.28, colorKey: colorKey || "cyan"
  });
}

function spawnBurst(state, x, y, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    var spd = 35 + Math.random() * 105;
    state.particles.push({
      x: x, y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 38,
      size: Math.random() < 0.45 ? 3 : 2,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
      colorKey: colorKey,
      gravity: 240
    });
  }
}

function spawnDust(state, x, y, count) {
  for (var i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y,
      vx: -20 - Math.random() * 35,
      vy: -12 - Math.random() * 24,
      size: 2,
      life: 0.22 + Math.random() * 0.18,
      maxLife: 0.4,
      colorKey: "muted",
      gravity: 30
    });
  }
}

function spawnPopup(state, x, y, text, colorKey) {
  state.popups.push({
    x: x, y: y, vy: -28, text: text, colorKey: colorKey, life: 1.05, maxLife: 1.05
  });
}

function triggerShake(state, mag, duration) {
  state.shakeMag = Math.max(state.shakeMag, mag);
  state.shakeTime = Math.max(state.shakeTime, duration);
}

// =============================================================================
// AUTONOMOUS SPEEDRUNNER + BOSS-FIGHTER + BIOME-AWARE AI
// =============================================================================
function computeAiControls(state, dt) {
  var h = state.hero;
  var lvl = state.level;
  var ctrl = { moveDir: 1, wantJump: false, wantDash: false };
  var heroFootY = h.y + h.h;
  var heroCenterX = h.x + h.w * 0.5;

  if (lvl.hasBoss && lvl.boss && lvl.boss.alive && h.x >= lvl.boss.arenaStartX - 10) {
    var b = lvl.boss;
    var bossCx = b.x + b.w * 0.5;
    var dxBoss = bossCx - heroCenterX;

    if (b.hurtTimer > 0) {
      ctrl.moveDir = dxBoss > 0 ? -1 : 1;
      if (h.x < b.minX + 30) ctrl.moveDir = 1;
      if (h.x > b.maxX - 45) ctrl.moveDir = -1;
      if (h.onGround && Math.abs(dxBoss) < 60) ctrl.wantJump = true;
    } else {
      ctrl.moveDir = dxBoss >= 0 ? 1 : -1;
      if (Math.abs(dxBoss) < 72 && h.onGround) ctrl.wantJump = true;
      else if (!h.onGround && h.vy > 30 && Math.abs(dxBoss) < 42 && h.y > b.y - 24 && h.airJumpsLeft > 0) ctrl.wantJump = true;
    }
    return ctrl;
  }

  while (h.waypointIdx < lvl.waypoints.length && h.x > lvl.waypoints[h.waypointIdx].x + 14) {
    h.waypointIdx++;
  }
  var wp = h.waypointIdx < lvl.waypoints.length ? lvl.waypoints[h.waypointIdx] : null;

  if (lvl.swimMode && h.y > 146 && h.vy > 22) ctrl.wantJump = true;

  if (lvl.hasChaser && h.x - state.chaser.x < 165 && h.dashCooldown <= 0 && h.dashTimer <= 0) {
    ctrl.wantDash = true;
  }

  for (var pIdx = 0; pIdx < lvl.pendulums.length; pIdx++) {
    var pen = lvl.pendulums[pIdx];
    var pdx = pen.cx - heroCenterX;
    if (pdx > -10 && pdx < 56 && Math.abs(pen.cy - (h.y + 12)) < 48) {
      if (h.onGround || (h.vy > 20 && h.airJumpsLeft > 0)) ctrl.wantJump = true;
    }
  }

  for (var si = 0; si < lvl.stalactites.length; si++) {
    var st = lvl.stalactites[si];
    if (st.state === "shake" || st.state === "fall") {
      var sdx = st.x - heroCenterX;
      if (sdx > -10 && sdx < 46 && h.dashCooldown <= 0) ctrl.wantDash = true;
    }
  }

  for (var i = 0; i < lvl.enemies.length; i++) {
    var e = lvl.enemies[i];
    if (!e.alive) continue;
    var dx = (e.x + e.w * 0.5) - heroCenterX;
    var dy = (e.y + e.h * 0.5) - (h.y + h.h * 0.5);

    if ((e.kind === "bug" || e.kind === "slime") && dx > 6 && dx < 56 && Math.abs(dy) < 26) {
      if (h.onGround && dx < 48) ctrl.wantJump = true;
    } else if ((e.kind === "saw" || e.kind === "anchor" || e.kind === "meteor") && dx > 4 && dx < 68 && Math.abs(dy) < 36) {
      if (h.onGround || lvl.swimMode) {
        ctrl.wantJump = true;
        if (dx < 44 && h.dashCooldown <= 0) ctrl.wantDash = true;
      } else if (h.vy > 10 && h.airJumpsLeft > 0 && Math.abs(dx) < 34) {
        ctrl.wantJump = true;
      }
    } else if (e.kind === "sat" && (e.firing || e.warning) && dx > 6 && dx < 54) {
      if (h.dashCooldown <= 0) ctrl.wantDash = true;
    } else if (e.kind === "clock" && dx > 4 && dx < 62 && Math.abs(dy) < 32) {
      if (h.onGround) {
        ctrl.wantJump = true;
        if (dx < 40 && h.dashCooldown <= 0) ctrl.wantDash = true;
      }
    } else if ((e.kind === "glitch" || e.kind === "swooper" || e.kind === "jelly") && dx > 6 && dx < 54 && Math.abs(dy) < 28) {
      if ((h.onGround || lvl.swimMode) && e.y > h.y - 10) ctrl.wantJump = true;
    }
  }

  if (wp && h.onGround) {
    var distWp = wp.x - heroCenterX;
    if (wp.action === "jump" && distWp > -10 && distWp < 28) ctrl.wantJump = true;
  }

  if (h.onGround && heroFootY < Level.GROUND_Y - 10) {
    var lookAheadX = heroCenterX + 14;
    var stillSupported = false;
    for (var p = 0; p < lvl.platforms.length; p++) {
      var pl = lvl.platforms[p];
      if (Math.abs(pl.y - heroFootY) <= 5 && lookAheadX >= pl.x && lookAheadX <= pl.x + pl.w) {
        stillSupported = true;
        break;
      }
    }
    if (!stillSupported) {
      for (var m = 0; m < lvl.movers.length; m++) {
        var mv = lvl.movers[m];
        if (Math.abs(mv.y - heroFootY) <= 5 && lookAheadX >= mv.x && lookAheadX <= mv.x + mv.w) {
          stillSupported = true;
          break;
        }
      }
    }
    if (!stillSupported && h.x < lvl.finishX - 45) ctrl.wantJump = true;
  }

  if (!h.onGround && !lvl.swimMode && h.vy > 70 && h.airJumpsLeft > 0 && h.y > 142 && (lvl.stageIndex === 2 || lvl.stageIndex === 5)) {
    ctrl.wantJump = true;
  }

  if (h.onGround && heroFootY >= Level.GROUND_Y - 4 && h.x > 130 && h.x < lvl.finishX - 60) {
    for (var k = 0; k < lvl.platforms.length; k++) {
      var pf = lvl.platforms[k];
      if (!pf.solid && pf.y < Level.GROUND_Y - 18 && pf.y >= Level.GROUND_Y - 72) {
        if (heroCenterX + 20 >= pf.x && heroCenterX <= pf.x + pf.w - 6) {
          ctrl.wantJump = true;
          break;
        }
      }
    }
  }

  if (h.onGround && heroFootY >= Level.GROUND_Y - 4 && heroCenterX > lvl.finishX - 96 && heroCenterX < lvl.finishX - 36) {
    ctrl.wantJump = true;
  }

  if (h.stuckTimer > 0.45 && (h.onGround || lvl.swimMode)) {
    ctrl.wantJump = true;
    h.stuckTimer = 0;
  }

  return ctrl;
}

// =============================================================================
// SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.introTimer > 0) state.introTimer = Math.max(0, state.introTimer - dt);
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateShockwaves(state, dt);

  // Hitstop (freeze frames on big stomps & boss hits!): keep particles/shake alive
  // while freezing gameplay motion for punchy arcade impact!
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    updateParticlesAndPopups(state, dt * 0.35);
    return;
  }

  for (var c = 0; c < state.clouds.length; c++) {
    state.clouds[c].x -= state.clouds[c].speed * dt;
    if (state.clouds[c].x + state.clouds[c].w < -20) state.clouds[c].x = 1260 + Math.random() * 140;
  }
  for (var b = 0; b < state.bubbles.length; b++) {
    state.bubbles[b].y -= state.bubbles[b].speed * dt;
    if (state.bubbles[b].y < 28) state.bubbles[b].y = Level.GROUND_Y - 4;
  }

  updateParticlesAndPopups(state, dt);

  // Fade transition into next stage
  if (state.phase === "transition") {
    state.phaseTimer += dt;
    if (state.phaseTimer < 0.42) {
      state.fadeAlpha = state.phaseTimer / 0.42;
    } else if (state.phaseTimer < 0.52) {
      if (state.fadeAlpha < 1) {
        state.fadeAlpha = 1;
        var nextRun = state.nextStageIndex === 0 ? state.runIndex + 1 : state.runIndex;
        loadStage(state, state.nextStageIndex, nextRun);
        state.phase = "transition";
        state.phaseTimer = 0.52;
      }
    } else if (state.phaseTimer < 0.94) {
      state.fadeAlpha = 1 - (state.phaseTimer - 0.52) / 0.42;
    } else {
      state.fadeAlpha = 0;
      state.phase = "running";
      state.phaseTimer = 0;
    }
    return;
  }

  // Victory celebration!
  if (state.phase === "victory") {
    state.phaseTimer += dt;
    var hv = state.hero;
    hv.scaleX += (1.0 - hv.scaleX) * Math.min(1, 14 * dt);
    hv.scaleY += (1.0 - hv.scaleY) * Math.min(1, 14 * dt);
    var podY = state.level.finishPodiumY;
    hv.vy += GRAVITY * state.level.gravityScale * dt;
    hv.y += hv.vy * dt;
    if (hv.y + hv.h >= podY) {
      hv.y = podY - hv.h;
      hv.vy = -170 * Math.sqrt(state.level.gravityScale);
      hv.scaleX = 1.24;
      hv.scaleY = 0.78;
      hv.onGround = true;
      if (Math.random() < 0.72) {
        spawnBurst(state, state.level.finishX + (Math.random() - 0.5) * 65, podY - 75 + Math.random() * 45,
          Math.random() < 0.5 ? "green" : "accent", 10);
      }
    }
    if (state.phaseTimer > 2.8) {
      state.phase = "transition";
      state.phaseTimer = 0;
      if (state.randomMode) state.nextStageIndex = -1;
      else if (state.stageIndex === Level.STAGE_COUNT - 1) state.nextStageIndex = -1;
      else if (state.stageIndex < 0) state.nextStageIndex = 0;
      else state.nextStageIndex = state.stageIndex + 1;
    }
    return;
  }

  // ---------------------------------------------------------------------------
  // RUNNING PHASE
  // ---------------------------------------------------------------------------
  state.runTime += dt;
  var h = state.hero;
  var lvl = state.level;

  // Fever / Overclocked decay
  if (state.feverTimer > 0) {
    state.feverTimer = Math.max(0, state.feverTimer - dt);
    if (state.feverTimer <= 0) {
      state.feverStreak = 0;
      state.overclocked = false;
    }
  }

  // Spring squash & stretch smoothly back to 1.0
  h.scaleX += (1.0 - h.scaleX) * Math.min(1, 14 * dt);
  h.scaleY += (1.0 - h.scaleY) * Math.min(1, 14 * dt);

  if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
  if (h.jumpCooldown > 0) h.jumpCooldown = Math.max(0, h.jumpCooldown - dt);
  if (h.dashTimer > 0) h.dashTimer = Math.max(0, h.dashTimer - dt);
  if (h.dashCooldown > 0) h.dashCooldown = Math.max(0, h.dashCooldown - dt);
  if (state.input.jumpBuffer > 0) state.input.jumpBuffer = Math.max(0, state.input.jumpBuffer - dt);

  for (var mi = 0; mi < lvl.movers.length; mi++) {
    var mv = lvl.movers[mi];
    mv.prevX = mv.x;
    mv.x += mv.speed * mv.dir * dt;
    if (mv.x < mv.minX) { mv.x = mv.minX; mv.dir = 1; }
    if (mv.x + mv.w > mv.maxX) { mv.x = mv.maxX - mv.w; mv.dir = -1; }
  }

  for (var pi = 0; pi < lvl.pendulums.length; pi++) {
    lvl.pendulums[pi].angle += lvl.pendulums[pi].angularSpeed * dt;
  }

  var moveDir = 0, wantJump = false, wantDash = false;
  if (state.manualMode) {
    if (state.input.left || state.input.leftLatch) moveDir -= 1;
    if (state.input.right || state.input.rightLatch) moveDir += 1;
    state.input.leftLatch = false;
    state.input.rightLatch = false;
    wantJump = state.input.jumpBuffer > 0;
    wantDash = state.input.dashPressed;
    state.input.dashPressed = false;
  } else {
    var ai = computeAiControls(state, dt);
    moveDir = ai.moveDir;
    wantJump = ai.wantJump;
    wantDash = ai.wantDash;
  }

  if (wantDash && h.dashCooldown <= 0 && h.dashTimer <= 0) {
    h.dashTimer = 0.28;
    h.dashCooldown = 0.85;
    h.vx = (moveDir !== 0 ? moveDir : h.facing) * DASH_SPEED;
    h.vy = Math.min(h.vy, 0) * 0.25;
    h.scaleX = 1.34;
    h.scaleY = 0.74;
    emitSfx(state, "dash");
    spawnBurst(state, h.x + h.w * 0.5, h.y + h.h * 0.5, "cyan", 8);
    spawnShockwave(state, h.x + h.w * 0.5, h.y + h.h * 0.5, 22, "cyan");
    spawnPopup(state, h.x + 8, h.y - 8, "DASH!", "cyan");
  }

  var feverMult = state.overclocked ? 1.15 : 1.0;
  var baseSpeed = (lvl.swimMode ? RUN_SPEED * 0.92 : RUN_SPEED) * feverMult;
  var targetSpeed = (h.dashTimer > 0 ? DASH_SPEED : baseSpeed) * (moveDir !== 0 ? moveDir : (h.dashTimer > 0 ? h.facing : 0));
  var accel = h.onGround ? 16 : (lvl.swimMode ? 8 : 10);
  h.vx += (targetSpeed - h.vx) * Math.min(1, accel * dt);
  if (moveDir !== 0) h.facing = moveDir;

  if (h.onGround) {
    h.coyoteTime = 0.11;
    h.airJumpsLeft = 1;
    state.comboCount = 0;
  } else {
    h.coyoteTime = Math.max(0, h.coyoteTime - dt);
  }

  if (wantJump && h.jumpCooldown <= 0) {
    if (lvl.swimMode) {
      h.vy = SWIM_KICK_VEL;
      h.onGround = false;
      h.jumpCooldown = 0.18;
      h.scaleX = 0.82;
      h.scaleY = 1.22;
      state.input.jumpBuffer = 0;
      emitSfx(state, "swim");
      spawnBurst(state, h.x + h.w * 0.5, h.y + h.h, "cyan", 5);
    } else if (h.coyoteTime > 0) {
      h.vy = JUMP_VEL * (lvl.gravityScale < 0.7 ? 0.82 : 1.0);
      h.onGround = false;
      h.coyoteTime = 0;
      h.jumpCooldown = 0.14;
      h.scaleX = 0.76;
      h.scaleY = 1.28;
      state.input.jumpBuffer = 0;
      emitSfx(state, "jump");
      spawnDust(state, h.x + h.w * 0.5, h.y + h.h, 5);
    } else if (h.airJumpsLeft > 0) {
      h.vy = DOUBLE_JUMP_VEL * (lvl.gravityScale < 0.7 ? 0.84 : 1.0);
      h.airJumpsLeft--;
      h.jumpCooldown = 0.16;
      h.scaleX = 0.78;
      h.scaleY = 1.24;
      state.input.jumpBuffer = 0;
      emitSfx(state, "doublejump");
      spawnBurst(state, h.x + h.w * 0.5, h.y + h.h, "cyan", 8);
      spawnShockwave(state, h.x + h.w * 0.5, h.y + h.h, 18, "cyan");
    }
  }

  if (state.manualMode && state.input.jumpCut) {
    state.input.jumpCut = false;
    if (!lvl.swimMode && h.vy < -110) h.vy *= 0.52;
  }

  for (var bs = 0; bs < lvl.bubbleStreams.length; bs++) {
    var stream = lvl.bubbleStreams[bs];
    if (h.x + h.w > stream.x && h.x < stream.x + stream.w && h.y > 54) {
      h.vy = Math.max(-210, h.vy - 520 * dt);
    }
  }

  // Celeste-style Apex Hang Time: softer gravity right near the peak of a jump!
  var apexScale = (!h.onGround && !lvl.swimMode && Math.abs(h.vy) < 42) ? 0.58 : 1.0;
  var prevBottom = h.y + h.h;
  var effGrav = GRAVITY * lvl.gravityScale * apexScale * (h.dashTimer > 0 ? 0.28 : 1.0);
  var maxFall = lvl.swimMode ? 170 : (lvl.gravityScale < 0.7 ? 290 : 490);
  h.vy = Math.min(maxFall, h.vy + effGrav * dt);
  h.x += h.vx * dt;
  h.y += h.vy * dt;

  if (h.y < 28) { h.y = 28; if (h.vy < 0) h.vy = 0; }
  if (h.x < 10) h.x = 10;
  var maxHeroX = lvl.worldWidth - h.w - 10;
  if (lvl.hasBoss && lvl.boss && lvl.boss.alive) maxHeroX = Math.min(maxHeroX, 1272 - h.w);
  if (h.x > maxHeroX) h.x = maxHeroX;

  var wasOnGround = h.onGround;
  h.onGround = false;
  if (h.vy >= 0) {
    var newBottom = h.y + h.h;
    for (var p = 0; p < lvl.platforms.length; p++) {
      var pl = lvl.platforms[p];
      if (h.x + h.w - 3 > pl.x && h.x + 3 < pl.x + pl.w) {
        if (prevBottom <= pl.y + 7 && newBottom >= pl.y) {
          h.y = pl.y - h.h;
          h.vy = 0;
          h.onGround = true;
          if (!wasOnGround) {
            h.scaleX = 1.28;
            h.scaleY = 0.74;
            spawnDust(state, h.x + h.w * 0.5, pl.y, 4);
          }
          break;
        }
      }
    }
    if (!h.onGround) {
      for (var m = 0; m < lvl.movers.length; m++) {
        var mvp = lvl.movers[m];
        if (h.x + h.w - 3 > mvp.x && h.x + 3 < mvp.x + mvp.w) {
          if (prevBottom <= mvp.y + 7 && newBottom >= mvp.y) {
            h.y = mvp.y - h.h;
            h.x += (mvp.x - mvp.prevX);
            h.vy = 0;
            h.onGround = true;
            if (!wasOnGround) {
              h.scaleX = 1.26;
              h.scaleY = 0.76;
              spawnDust(state, h.x + h.w * 0.5, mvp.y, 4);
            }
            break;
          }
        }
      }
    }
  }

  if (!state.manualMode) {
    if (Math.abs(h.x - h.lastX) < 1.2) h.stuckTimer += dt;
    else { h.stuckTimer = 0; h.lastX = h.x; }
  }

  if (h.onGround && Math.abs(h.vx) > 20) {
    h.animTimer += dt * (h.dashTimer > 0 || state.overclocked ? 15 : 10);
    if (Math.random() < 0.16) spawnDust(state, h.x + 4, h.y + h.h, 1);
  }
  if (h.dashTimer > 0 || h.vy < -320 || state.overclocked) {
    if (Math.floor(state.time * (state.overclocked ? 24 : 42)) % 2 === 0) {
      state.afterimages.push({
        x: h.x, y: h.y, facing: h.facing, life: 0.22, maxLife: 0.22,
        tint: state.overclocked ? "green" : "cyan"
      });
    }
  }

  // Spring pads
  for (var s = 0; s < lvl.springs.length; s++) {
    var sp = lvl.springs[s];
    if (sp.cooldown > 0) sp.cooldown = Math.max(0, sp.cooldown - dt);
    if (rectsOverlap(h.x + 2, h.y + h.h - 8, h.w - 4, 10, sp.x - 2, sp.y - 2, sp.w + 4, sp.h + 4)) {
      if (h.vy >= -20) {
        h.vy = SPRING_VEL * (lvl.gravityScale < 0.7 ? 0.78 : 1.0);
        h.onGround = false;
        h.airJumpsLeft = 1;
        h.scaleX = 0.72;
        h.scaleY = 1.34;
        sp.cooldown = 0.35;
        emitSfx(state, "spring");
        spawnBurst(state, sp.x + sp.w * 0.5, sp.y, "cyan", 8);
        spawnShockwave(state, sp.x + sp.w * 0.5, sp.y, 24, "cyan");
        spawnPopup(state, sp.x + 6, sp.y - 10, "BOOST!", "cyan");
      }
    }
  }

  // Turbo Boost Pads
  for (var bp = 0; bp < lvl.boostPads.length; bp++) {
    var pad = lvl.boostPads[bp];
    if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
    if (pad.cooldown <= 0 && rectsOverlap(h.x, h.y + h.h - 10, h.w, 12, pad.x, pad.y - 2, pad.w, pad.h + 4)) {
      pad.cooldown = 0.7;
      h.dashTimer = 0.55;
      h.vx = DASH_SPEED;
      h.facing = 1;
      h.scaleX = 1.35;
      h.scaleY = 0.72;
      spawnBurst(state, pad.x + pad.w * 0.5, pad.y, "cyan", 10);
      spawnPopup(state, pad.x + 12, pad.y - 10, "TURBO>>>", "cyan");
    }
  }

  // Collectible package gems (with real Arch/Omarchy package popups!)
  for (var g = 0; g < lvl.gems.length; g++) {
    var gem = lvl.gems[g];
    if (gem.collected) continue;
    var gy = gem.y + Math.sin(state.time * 4 + gem.bobPhase) * 3;
    if (rectsOverlap(h.x, h.y, h.w, h.h, gem.x - 6, gy - 6, 14, 14)) {
      gem.collected = true;
      state.pkgsCollected++;
      addFever(state, 1);
      emitSfx(state, "pkg", state.pkgsCollected);
      spawnBurst(state, gem.x, gy, "green", 7);
      if (state.pkgsCollected % 3 === 1) {
        var pkgText = PKG_POPUPS[state.pkgPopupIdx % PKG_POPUPS.length];
        state.pkgPopupIdx++;
        spawnPopup(state, gem.x, gy - 8, pkgText, "green");
      }
    }
  }

  for (var li = 0; li < lvl.letters.length; li++) {
    var lt = lvl.letters[li];
    var lk = lt.ch.toLowerCase();
    if (!state.litLetters[lk] && (h.x + h.w * 0.5) >= lt.x + lt.w * 0.35) {
      state.litLetters[lk] = true;
      spawnBurst(state, lt.x + lt.w * 0.5, lt.topY || 152, "green", 6);
    }
  }

  updatePendulumCollisions(state);
  updateStalactites(state, dt);
  updateEnemies(state, dt);
  if (lvl.hasBoss && lvl.boss) updateBoss(state, dt);

  if (lvl.hasChaser) {
    var ch = state.chaser;
    ch.angle += dt * 4.4;
    if (lvl.hasBoss && h.x >= lvl.boss.arenaStartX - 30) {
      var parkX = lvl.boss.arenaStartX - 42;
      ch.x += (parkX - ch.x) * Math.min(1, 3 * dt);
      ch.y = 148 + Math.sin(state.time * 2.5) * 10;
    } else {
      var targetGap = 158;
      var distBehind = h.x - ch.x;
      var chSpeed = ch.speed;
      if (distBehind > targetGap + 45) chSpeed = RUN_SPEED * 1.18;
      else if (distBehind < 105) chSpeed = ch.speed * 0.82;
      ch.x += chSpeed * dt;
      ch.y = 166 + Math.sin(state.time * 2.2) * 14;

      if (h.invulnTimer <= 0 && (h.x - ch.x) < ch.radius - 6) {
        h.invulnTimer = 1.1;
        h.dashTimer = 0.65;
        h.vy = -190;
        ch.x -= 48;
        state.hitstopTimer = 0.045;
        triggerShake(state, 4, 0.22);
        spawnBurst(state, h.x, h.y + 12, "yellow", 12);
        spawnPopup(state, h.x + 6, h.y - 10, "BEAT TIME!", "yellow");
      }
    }
  }

  var finishUnlocked = !lvl.hasBoss || !lvl.boss || !lvl.boss.alive;
  if (finishUnlocked && h.x + h.w >= lvl.finishX) {
    state.phase = "victory";
    state.phaseTimer = 0;
    var scoreKey = lvl.stageIndex < 0 ? ("RND-" + lvl.randomSeed) : lvl.code;
    var best = state.bestTimes[scoreKey];
    if (!best || state.runTime < best) {
      state.bestTimes[scoreKey] = state.runTime;
      state.newRecordFlag = true;
      state.newRecordEvent = { code: scoreKey, time: Math.round(state.runTime * 100) / 100 };
    }
    var allL = ["o", "m", "a", "r", "c", "h", "y"];
    for (var L = 0; L < allL.length; L++) state.litLetters[allL[L]] = true;
    state.hitstopTimer = 0.07;
    state.impactFlashTimer = 0.07;
    state.impactFlashColor = "green";
    emitSfx(state, "victory");
    triggerShake(state, 4.5, 0.28);
    spawnShockwave(state, lvl.finishX, lvl.finishPodiumY - 45, 64, "green");
    spawnBurst(state, lvl.finishX, lvl.finishPodiumY - 45, "green", 28);
    spawnBurst(state, lvl.finishX, lvl.finishPodiumY - 65, "accent", 22);
    spawnPopup(state, lvl.finishX - 24, lvl.finishPodiumY - 76, state.newRecordFlag ? "NEW RECORD!" : "INSTALLED!", "green");
  }

  var desiredCam = h.x - state.viewW * 0.36;
  if (lvl.hasBoss && lvl.boss && lvl.boss.alive && h.x >= lvl.boss.arenaStartX - 30) {
    desiredCam = Math.max(desiredCam, lvl.boss.arenaStartX - 24);
  }
  var maxCam = Math.max(0, lvl.worldWidth - state.viewW);
  desiredCam = Math.max(0, Math.min(maxCam, desiredCam));
  state.cameraX += (desiredCam - state.cameraX) * Math.min(1, 6.5 * dt);
}

function updateStalactites(state, dt) {
  var h = state.hero;
  var sts = state.level.stalactites;
  for (var i = 0; i < sts.length; i++) {
    var st = sts[i];
    if (st.state === "hang") {
      if (Math.abs((h.x + h.w * 0.5) - (st.x + st.w * 0.5)) < 48 && h.y > st.y) {
        st.state = "shake";
        st.timer = 0.42;
      }
    } else if (st.state === "shake") {
      st.timer -= dt;
      if (st.timer <= 0) { st.state = "fall"; st.vy = 20; }
    } else if (st.state === "fall") {
      st.vy = Math.min(340, st.vy + 680 * dt);
      st.y += st.vy * dt;
      if (h.invulnTimer <= 0 && rectsOverlap(h.x + 3, h.y + 2, h.w - 6, h.h - 4, st.x + 1, st.y, st.w - 2, st.h)) {
        hurtHero(state, "CRACK!");
        st.state = "respawn";
        st.timer = 2.6;
        spawnBurst(state, st.x + 6, st.y + 12, "muted", 8);
      } else if (st.y + st.h >= Level.GROUND_Y) {
        spawnBurst(state, st.x + 6, Level.GROUND_Y - 4, "muted", 8);
        st.state = "respawn";
        st.timer = 2.6;
      }
    } else if (st.state === "respawn") {
      st.timer -= dt;
      if (st.timer <= 0) { st.y = st.baseY; st.vy = 0; st.state = "hang"; }
    }
  }
}

function updatePendulumCollisions(state) {
  var h = state.hero;
  if (h.invulnTimer > 0) return;
  var pens = state.level.pendulums;
  for (var i = 0; i < pens.length; i++) {
    var pen = pens[i];
    for (var o = 1; o <= pen.orbs; o++) {
      var dist = (pen.length / pen.orbs) * o;
      var ox = pen.cx + Math.cos(pen.angle) * dist;
      var oy = pen.cy + Math.sin(pen.angle) * dist;
      if (rectsOverlap(h.x + 4, h.y + 4, h.w - 8, h.h - 6, ox - 4, oy - 4, 8, 8)) {
        hurtHero(state, "TIME HIT!");
        return;
      }
    }
  }
}

function hurtHero(state, label) {
  var h = state.hero;
  h.invulnTimer = 1.15;
  h.vy = -185;
  h.dashTimer = 0.35;
  h.scaleX = 1.32;
  h.scaleY = 0.72;
  state.comboCount = 0;
  state.feverStreak = 0;
  state.overclocked = false;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.045);
  emitSfx(state, "hurt");
  triggerShake(state, 4, 0.22);
  spawnBurst(state, h.x + h.w * 0.5, h.y + h.h * 0.5, "red", 12);
  spawnPopup(state, h.x, h.y - 8, label || "HOTFIX!", "red");
}

function updateEnemies(state, dt) {
  var h = state.hero;
  var enemies = state.level.enemies;

  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (!e.alive) continue;
    e.anim += dt * 7;

    if (e.kind === "bug") {
      e.x += e.vx * dt;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.speed); }
      if (e.x + e.w > e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.speed); }
    } else if (e.kind === "glitch" || e.kind === "jelly") {
      e.y = e.baseY + Math.sin(state.time * e.freq + e.phase) * e.amp;
      e.x = e.baseX + Math.cos(state.time * 1.5 + e.phase) * (e.kind === "jelly" ? 10 : 8);
    } else if (e.kind === "anchor") {
      var cyc = (state.time * 1.15 + e.phase) % 4.0;
      if (cyc < 1.2) e.y = e.topY;
      else if (cyc < 1.65) { var tDrop = (cyc - 1.2) / 0.45; e.y = e.topY + (e.dropY - e.topY) * (tDrop * tDrop); }
      else if (cyc < 2.25) e.y = e.dropY;
      else { var tUp = (cyc - 2.25) / 1.75; e.y = e.dropY - (e.dropY - e.topY) * tUp; }
    } else if (e.kind === "meteor") {
      e.x += e.vx * dt;
      e.y = e.baseY + Math.sin(state.time * 4 + e.minX) * 6;
      if (e.x < e.minX) e.x = e.maxX;
      if (Math.random() < 0.3) {
        state.particles.push({
          x: e.x + e.w, y: e.y + 8, vx: 22, vy: (Math.random() - 0.5) * 18,
          size: 2, life: 0.25, maxLife: 0.25, colorKey: "yellow", gravity: 0
        });
      }
    } else if (e.kind === "sat") {
      var sc = (state.time + e.phase) % 3.6;
      e.warning = (sc >= 1.9 && sc < 2.5);
      e.firing = (sc >= 2.5 && sc < 3.15);
      if (e.firing && h.invulnTimer <= 0) {
        var bx = e.x + e.w * 0.5 - 4;
        if (rectsOverlap(h.x + 3, h.y + 2, h.w - 6, h.h - 4, bx, e.y + e.h, 8, Level.GROUND_Y - (e.y + e.h))) {
          hurtHero(state, "ZAP!");
        }
      }
    } else if (e.kind === "slime") {
      e.x += e.vx * dt;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.speed); }
      if (e.x + e.w > e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.speed); }
      e.hopTimer -= dt;
      if (e.hopTimer <= 0 && e.y + e.h >= e.groundY - 1) {
        e.vy = -140;
        e.hopTimer = 0.9 + Math.random() * 0.7;
      }
      e.vy += 580 * dt;
      e.y += e.vy * dt;
      if (e.y + e.h > e.groundY) { e.y = e.groundY - e.h; e.vy = 0; }
    } else if (e.kind === "saw") {
      e.x += e.vx * dt;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.speed); }
      if (e.x + e.w > e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.speed); }
    } else if (e.kind === "clock") {
      e.x += e.vx * dt;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.speed); }
      if (e.x + e.w > e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.speed); }
      if (e.bouncy) {
        e.bounceTimer -= dt;
        if (e.bounceTimer <= 0 && e.y + e.h >= e.groundY - 1) {
          e.vy = -165;
          e.bounceTimer = 1.1 + Math.random() * 0.6;
        }
        e.vy += 620 * dt;
        e.y += e.vy * dt;
        if (e.y + e.h > e.groundY) { e.y = e.groundY - e.h; e.vy = 0; }
      }
    } else if (e.kind === "swooper") {
      var distHero = (e.x + e.w * 0.5) - (h.x + h.w * 0.5);
      if (e.state === "hover") {
        e.y = e.baseY + Math.sin(state.time * 3 + e.baseX) * 6;
        if (distHero > -20 && distHero < 145) { e.state = "dive"; e.vx = -52; e.vy = 148; }
      } else if (e.state === "dive") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy -= 170 * dt;
        if (e.y < e.baseY - 4 || e.vy < -95) e.state = "recover";
      } else {
        e.x += (e.baseX - e.x) * Math.min(1, 2.5 * dt);
        e.y += (e.baseY - e.y) * Math.min(1, 3.0 * dt);
        if (Math.abs(e.y - e.baseY) < 4) e.state = "hover";
      }
    }

    if (rectsOverlap(h.x + 3, h.y + 2, h.w - 6, h.h - 2, e.x + 2, e.y + 2, e.w - 4, e.h - 4)) {
      var isStomp = (h.vy > 15) && ((h.y + h.h) < (e.y + e.h * 0.72));
      var stompable = (e.kind === "bug" || e.kind === "glitch" || e.kind === "slime" || e.kind === "swooper" || e.kind === "jelly");
      var isDashSmash = h.dashTimer > 0 && stompable;

      if (e.kind === "saw" || e.kind === "anchor" || e.kind === "meteor" || e.kind === "sat") {
        if (h.invulnTimer <= 0) hurtHero(state, e.kind === "saw" ? "KERNEL PANIC!" : (e.kind === "anchor" ? "SUNK!" : "IMPACT!"));
      } else if ((isStomp || isDashSmash) && stompable) {
        e.alive = false;
        state.bugsSquashed++;
        state.comboCount++;
        addFever(state, 2);
        if (isStomp) {
          h.vy = STOMP_VEL * (state.level.gravityScale < 0.7 ? 0.75 : 1.0);
          h.onGround = false;
          h.airJumpsLeft = 1;
          h.scaleX = 1.32;
          h.scaleY = 0.70;
        }
        // Crunchy hitstop + shockwave + impact flash on combos!
        state.hitstopTimer = Math.max(state.hitstopTimer, state.comboCount >= 2 ? 0.068 : 0.044);
        emitSfx(state, "stomp", state.comboCount);
        if (state.comboCount >= 2) {
          state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.05);
          state.impactFlashColor = "brightFg";
        }
        triggerShake(state, state.comboCount >= 2 ? 4.2 : 3.0, 0.16);
        var burstCol = e.kind === "slime" ? "green" : (e.kind === "glitch" || e.kind === "jelly" ? "magenta" : (e.kind === "swooper" ? "yellow" : "red"));
        var msg;
        if (state.comboCount >= 2) {
          msg = state.comboCount + "x COMBO!";
        } else if (e.kind === "slime") {
          msg = SLIME_POPUPS[state.slimePopupIdx % SLIME_POPUPS.length];
          state.slimePopupIdx++;
        } else if (e.kind === "jelly") {
          msg = "DE-GLITCHED!";
        } else if (e.kind === "swooper") {
          msg = "TIMEOUT FIXED!";
        } else {
          msg = BUG_POPUPS[state.bugPopupIdx % BUG_POPUPS.length];
          state.bugPopupIdx++;
        }
        spawnShockwave(state, e.x + e.w * 0.5, e.y + e.h * 0.5, state.comboCount >= 2 ? 36 : 26, burstCol);
        spawnBurst(state, e.x + e.w * 0.5, e.y + e.h * 0.5, burstCol, 15);
        spawnPopup(state, e.x + e.w * 0.5, e.y - 6, msg, "green");
      } else if (isStomp && e.kind === "clock") {
        h.vy = STOMP_VEL * 1.12;
        h.onGround = false;
        h.airJumpsLeft = 1;
        h.dashTimer = 0.4;
        h.scaleX = 1.30;
        h.scaleY = 0.72;
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.04);
        emitSfx(state, "clock");
        triggerShake(state, 2.8, 0.14);
        spawnShockwave(state, e.x + e.w * 0.5, e.y, 26, "yellow");
        spawnBurst(state, e.x + e.w * 0.5, e.y, "yellow", 10);
        spawnPopup(state, e.x + 8, e.y - 8, "SNOOZED!", "yellow");
      } else if (h.invulnTimer <= 0) {
        hurtHero(state, e.kind === "clock" || e.kind === "swooper" ? "TICK!" : "HOTFIX!");
      }
    }
  }
}

function updateBoss(state, dt) {
  var b = state.level.boss;
  var h = state.hero;
  if (!b.alive) return;

  b.anim += dt * 7;
  if (b.hurtTimer > 0) b.hurtTimer = Math.max(0, b.hurtTimer - dt);
  if (h.x < b.arenaStartX - 90) return;

  var enraged = (b.hp === 1) ? 1.35 : (b.hp === 2 ? 1.15 : 1.0);
  b.x += b.vx * enraged * dt;
  if (b.x < b.minX) { b.x = b.minX; b.vx = Math.abs(b.vx); }
  if (b.x + b.w > b.maxX) { b.x = b.maxX - b.w; b.vx = -Math.abs(b.vx); }

  b.hopTimer -= dt;
  if (b.hopTimer <= 0 && b.y + b.h >= Level.GROUND_Y - 1) {
    b.vy = -210;
    b.hopTimer = 1.6 / enraged;
    spawnDust(state, b.x + b.w * 0.5, Level.GROUND_Y, 6);
  }
  b.vy += 650 * dt;
  b.y += b.vy * dt;
  if (b.y + b.h > Level.GROUND_Y) { b.y = Level.GROUND_Y - b.h; b.vy = 0; }

  if (rectsOverlap(h.x + 2, h.y + 2, h.w - 4, h.h - 2, b.x + 3, b.y + 2, b.w - 6, b.h - 2)) {
    var isStomp = (h.vy > 10) && ((h.y + h.h) < (b.y + b.h * 0.62));
    if (isStomp && b.hurtTimer <= 0) {
      b.hp--;
      b.hurtTimer = 0.95;
      h.vy = STOMP_VEL * 1.18;
      h.onGround = false;
      h.airJumpsLeft = 1;
      h.scaleX = 1.38;
      h.scaleY = 0.66;
      addFever(state, 3);

      // Dramatic Boss Hitstop + Impact Flash + Shockwave!
      if (b.hp <= 0) {
        b.alive = false;
        state.bugsSquashed += 5;
        state.hitstopTimer = 0.14;
        state.impactFlashTimer = 0.095;
        state.impactFlashColor = "brightFg";
        emitSfx(state, "bossko");
        triggerShake(state, 7.5, 0.42);
        spawnShockwave(state, b.x + b.w * 0.5, b.y + b.h * 0.5, 86, "green");
        spawnShockwave(state, b.x + b.w * 0.5, b.y + b.h * 0.5, 58, "yellow");
        spawnBurst(state, b.x + b.w * 0.5, b.y + b.h * 0.5, "red", 30);
        spawnBurst(state, b.x + b.w * 0.5, b.y + b.h * 0.5, "green", 26);
        spawnPopup(state, b.x + 18, b.y - 10, "CHRONO-BUG FIXED!", "green");
      } else {
        state.hitstopTimer = 0.095;
        state.impactFlashTimer = 0.065;
        state.impactFlashColor = "yellow";
        emitSfx(state, "bosshit");
        triggerShake(state, 5.5, 0.28);
        spawnShockwave(state, b.x + b.w * 0.5, b.y + 8, 52, "yellow");
        spawnBurst(state, b.x + b.w * 0.5, b.y + 8, "yellow", 20);
        spawnPopup(state, b.x + 18, b.y - 8, "CRIT! (" + b.hp + " LEFT)", "yellow");
      }
    } else if (h.invulnTimer <= 0 && b.hurtTimer <= 0) {
      hurtHero(state, "CRUSHED!");
    }
  }
}

function updateShockwaves(state, dt) {
  for (var i = state.shockwaves.length - 1; i >= 0; i--) {
    var sw = state.shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(i, 1); continue; }
    var p = 1 - (sw.life / sw.maxLife);
    sw.r = 4 + (sw.maxR - 4) * (1 - (1 - p) * (1 - p));
  }
}

function updateParticlesAndPopups(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += pop.vy * dt;
  }
  for (var a = state.afterimages.length - 1; a >= 0; a--) {
    var ai = state.afterimages[a];
    ai.life -= dt;
    if (ai.life <= 0) state.afterimages.splice(a, 1);
  }
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function paletteByKey(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "red": return pal.brightRed;
    case "yellow": return pal.brightYellow;
    case "green": return pal.brightGreen;
    case "cyan": return pal.brightCyan;
    case "magenta": return pal.brightMagenta;
    case "muted": return pal.muted;
    default: return pal.brightFg;
  }
}

function formatClock(sec) {
  var s = Math.max(0, sec);
  var mins = Math.floor(s / 60);
  var rem = s - mins * 60;
  var whole = Math.floor(rem);
  var hundredths = Math.floor((rem - whole) * 100);
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  return p2(mins) + ":" + p2(whole) + "." + p2(hundredths);
}

// =============================================================================
// RENDERER
// =============================================================================
function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;

  var scale = height / Level.WORLD_HEIGHT;
  var viewW = width / scale;
  state.viewW = Math.min(state.level.worldWidth, viewW);
  state.viewH = Level.WORLD_HEIGHT;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  var skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, pal.darkerBg);
  skyGrad.addColorStop(0.75, pal.bg);
  skyGrad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(scale, scale);

  var shakeX = 0, shakeY = 0;
  if (state.shakeTime > 0) {
    shakeX = (Math.random() - 0.5) * state.shakeMag * 2;
    shakeY = (Math.random() - 0.5) * state.shakeMag * 2;
  }

  drawBackdrop(ctx, state, pal, viewW);

  ctx.save();
  ctx.translate(Math.round(-state.cameraX + shakeX), Math.round(shakeY));

  drawGround(ctx, state, pal);
  drawBubbleStreams(ctx, state, pal);
  drawCrystals(ctx, state, pal);
  drawLevelBlocks(ctx, state, pal);
  drawMovers(ctx, state, pal);
  drawStalactites(ctx, state, pal);
  drawFinishBeacon(ctx, state, pal);
  drawSpringsAndBoosts(ctx, state, pal);
  drawPendulums(ctx, state, pal);
  drawGems(ctx, state, pal);
  drawEnemies(ctx, state, pal);
  if (state.level.hasBoss && state.level.boss) drawBoss(ctx, state, pal);
  drawHero(ctx, state, pal);
  if (state.level.hasChaser) drawChaserClock(ctx, state, pal);
  drawShockwaves(ctx, state, pal);
  drawParticlesAndPopups(ctx, state, pal);

  ctx.restore();

  // Impact Flash Frame (stylized anime/arcade crunch flash on big hits!)
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.32, state.impactFlashTimer * 4.5);
    ctx.fillStyle = paletteByKey(pal, state.impactFlashColor);
    ctx.fillRect(0, 24, viewW, Level.WORLD_HEIGHT - 24);
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, state, pal, viewW);
  if (state.level.hasBoss && state.level.boss && state.level.boss.alive && state.hero.x >= state.level.boss.arenaStartX - 60) {
    drawBossHealthBar(ctx, state, pal, viewW);
  }
  if (state.dropInBannerTimer > 0) {
    drawDropInBanner(ctx, state, pal, viewW);
  } else if (state.introTimer > 0 && state.phase === "running") {
    drawStageIntroCard(ctx, state, pal, viewW);
  }
  if (state.themeToastTimer > 0 && state.phase === "running") {
    drawThemeToast(ctx, state, pal, viewW);
  }
  if (state.manualMode) {
    drawPlayHintBar(ctx, pal, viewW);
  } else if (state.showAttractHint) {
    drawAttractHintBar(ctx, state, pal, viewW);
  }
  if (state.phase === "victory") {
    drawVictoryBanner(ctx, state, pal, viewW);
  }

  ctx.fillStyle = pal.isLight ? "rgba(0,0,0,0.022)" : "rgba(0,0,0,0.075)";
  for (var sl = 0; sl < Level.WORLD_HEIGHT; sl += 4) ctx.fillRect(0, sl, viewW, 1);

  if (state.fadeAlpha > 0.01) {
    ctx.globalAlpha = Math.max(0, Math.min(1, state.fadeAlpha));
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(0, 0, viewW, Level.WORLD_HEIGHT);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function drawBackdrop(ctx, state, pal, viewW) {
  var style = state.level.backdropStyle;

  if (!pal.isLight || style === "space") {
    for (var i = 0; i < state.stars.length; i++) {
      var st = state.stars[i];
      var sx = ((st.x - state.cameraX * (style === "space" ? 0.16 : 0.12)) % (viewW + 40) + (viewW + 40)) % (viewW + 40) - 20;
      var tw = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(state.time * 2.5 + st.phase));
      ctx.globalAlpha = style === "space" ? tw : tw * 0.85;
      ctx.fillStyle = (i % 7 === 0) ? pal.accent : (i % 11 === 0 ? pal.cyan : pal.fg);
      ctx.fillRect(Math.round(sx), st.y, st.size, st.size);
    }
    ctx.globalAlpha = 1;
  }

  if (style !== "underwater" && style !== "space" && style !== "cavern") {
    ctx.globalAlpha = pal.isLight ? 0.75 : (style === "skyislands" ? 0.24 : 0.15);
    ctx.fillStyle = pal.isLight ? "#ffffff" : pal.muted;
    for (var c = 0; c < state.clouds.length; c++) {
      var cl = state.clouds[c];
      var cx = ((cl.x - state.cameraX * 0.18) % (viewW + 160) + (viewW + 160)) % (viewW + 160) - 80;
      ctx.fillRect(Math.round(cx), cl.y, cl.w, 8);
      ctx.fillRect(Math.round(cx + 8), cl.y - 6, cl.w - 16, 6);
    }
    ctx.globalAlpha = 1;
  }

  if (style === "skyline") {
    ctx.fillStyle = pal.lightBg;
    ctx.globalAlpha = pal.isLight ? 0.55 : 0.45;
    var step = 56;
    var offset = -(state.cameraX * 0.28) % step;
    for (var bx = offset - step; bx < viewW + step; bx += step) {
      var idx = Math.abs(Math.floor((bx - offset + state.cameraX * 0.28) / step));
      var bh = 36 + ((idx * 29) % 44);
      ctx.fillRect(Math.round(bx), Level.GROUND_Y - bh, step - 6, bh);
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = pal.isLight ? 0.20 : 0.18;
      for (var wy = Level.GROUND_Y - bh + 6; wy < Level.GROUND_Y - 10; wy += 10) {
        ctx.fillRect(Math.round(bx + 8), wy, 4, 4);
        ctx.fillRect(Math.round(bx + 22), wy, 4, 4);
      }
      ctx.fillStyle = pal.lightBg;
      ctx.globalAlpha = pal.isLight ? 0.55 : 0.45;
    }
    ctx.globalAlpha = 1;
  } else if (style === "citadel") {
    ctx.fillStyle = pal.lightBg;
    ctx.globalAlpha = pal.isLight ? 0.5 : 0.4;
    var cStep = 84;
    var cOff = -(state.cameraX * 0.24) % cStep;
    for (var tx = cOff - cStep; tx < viewW + cStep; tx += cStep) {
      ctx.fillRect(Math.round(tx), Level.GROUND_Y - 76, 44, 76);
      ctx.fillRect(Math.round(tx - 4), Level.GROUND_Y - 84, 12, 8);
      ctx.fillRect(Math.round(tx + 16), Level.GROUND_Y - 84, 12, 8);
      ctx.fillRect(Math.round(tx + 36), Level.GROUND_Y - 84, 12, 8);
      ctx.fillRect(Math.round(tx + 44), Level.GROUND_Y - 46, 40, 46);
    }
    ctx.globalAlpha = 1;
  } else if (style === "skyislands") {
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = pal.isLight ? 0.16 : 0.18;
    ctx.lineWidth = 1;
    for (var gy = 186; gy < Level.GROUND_Y; gy += 14) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(viewW, gy); ctx.stroke();
    }
    var gOff = -(state.cameraX * 0.35) % 32;
    for (var gx = gOff - 32; gx < viewW + 32; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 186); ctx.lineTo(gx, Level.GROUND_Y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (style === "clockwork") {
    var gears = [
      { x: 120, y: 120, r: 44, spd: 0.4 },
      { x: 260, y: 184, r: 58, spd: -0.3 },
      { x: 430, y: 112, r: 48, spd: 0.35 }
    ];
    ctx.strokeStyle = pal.yellow;
    ctx.globalAlpha = pal.isLight ? 0.22 : 0.15;
    for (var gi = 0; gi < gears.length; gi++) {
      var gr = gears[gi];
      var gx2 = ((gr.x - state.cameraX * 0.18) % (viewW + 120) + (viewW + 120)) % (viewW + 120) - 60;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(gx2, gr.y, gr.r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      for (var sp = 0; sp < 8; sp++) {
        var ang = state.time * gr.spd + (sp / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(gx2, gr.y); ctx.lineTo(gx2 + Math.cos(ang) * (gr.r + 7), gr.y + Math.sin(ang) * (gr.r + 7)); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (style === "underwater") {
    ctx.fillStyle = pal.cyan;
    ctx.globalAlpha = pal.isLight ? 0.12 : 0.10;
    ctx.fillRect(0, 24, viewW, Level.GROUND_Y - 24);
    for (var ray = 0; ray < 6; ray++) {
      var rx = ((ray * 110 + 30 - state.cameraX * 0.15) % (viewW + 110) + (viewW + 110)) % (viewW + 110) - 40;
      ctx.globalAlpha = 0.07 + 0.04 * Math.sin(state.time * 1.8 + ray);
      ctx.fillStyle = pal.brightCyan;
      ctx.beginPath();
      ctx.moveTo(rx, 24); ctx.lineTo(rx + 28, 24); ctx.lineTo(rx + 64, Level.GROUND_Y); ctx.lineTo(rx + 18, Level.GROUND_Y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.35;
    for (var wx = 0; wx < viewW; wx += 12) {
      var wy = 26 + Math.round(Math.sin(state.time * 3 + wx * 0.08) * 2);
      ctx.fillRect(wx, wy, 10, 3);
    }
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.45;
    for (var bi = 0; bi < state.bubbles.length; bi++) {
      var bb = state.bubbles[bi];
      var bbx = ((bb.x - state.cameraX * 0.25) % (viewW + 40) + (viewW + 40)) % (viewW + 40) - 20;
      ctx.strokeRect(Math.round(bbx + Math.sin(state.time * 2 + bb.phase) * 3), Math.round(bb.y), bb.r, bb.r);
    }
    ctx.globalAlpha = 1;
  } else if (style === "space") {
    var px = Math.round(viewW * 0.72 - (state.cameraX * 0.05) % 90);
    var py = 74;
    ctx.fillStyle = pal.magenta;
    ctx.globalAlpha = pal.isLight ? 0.14 : 0.12;
    ctx.fillRect(0, 62, viewW, 38);
    ctx.globalAlpha = pal.isLight ? 0.45 : 0.38;
    ctx.fillStyle = pal.accent;
    ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.22);
    ctx.scale(1, 0.26);
    ctx.strokeStyle = pal.brightYellow;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  } else if (style === "cavern") {
    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(0, 24, viewW, 12);
    var rStep = 28;
    var rOff = -(state.cameraX * 0.4) % rStep;
    for (var rx2 = rOff - rStep; rx2 < viewW + rStep; rx2 += rStep) {
      var rh = 10 + (Math.abs(Math.floor((rx2 - rOff) / rStep)) * 7) % 14;
      ctx.fillRect(Math.round(rx2), 34, 18, rh);
    }
    ctx.fillStyle = pal.lightBg;
    ctx.globalAlpha = pal.isLight ? 0.35 : 0.25;
    var pStep = 110;
    var pOff = -(state.cameraX * 0.22) % pStep;
    for (var px2 = pOff - pStep; px2 < viewW + pStep; px2 += pStep) {
      ctx.fillRect(Math.round(px2), 40, 22, Level.GROUND_Y - 40);
    }
    ctx.globalAlpha = 1;
  }
}

function drawBubbleStreams(ctx, state, pal) {
  var streams = state.level.bubbleStreams;
  if (!streams || streams.length === 0) return;
  for (var i = 0; i < streams.length; i++) {
    var s = streams[i];
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(s.x, 42, s.w, Level.GROUND_Y - 42);
    ctx.globalAlpha = 0.72;
    for (var k = 0; k < 7; k++) {
      var by = Level.GROUND_Y - ((state.time * 58 + k * 30 + s.phase * 40) % (Level.GROUND_Y - 44));
      var bx = s.x + 4 + ((k * 7) % (s.w - 8)) + Math.sin(state.time * 4 + k) * 2;
      ctx.fillRect(Math.round(bx), Math.round(by), 3, 3);
    }
    ctx.globalAlpha = 1;
  }
}

function drawCrystals(ctx, state, pal) {
  var crs = state.level.crystals;
  if (!crs || crs.length === 0) return;
  for (var i = 0; i < crs.length; i++) Sprites.drawSprite(ctx, Sprites.CRYSTAL_1, crs[i].x, crs[i].y, 2, pal, false);
}

function drawStalactites(ctx, state, pal) {
  var sts = state.level.stalactites;
  if (!sts || sts.length === 0) return;
  for (var i = 0; i < sts.length; i++) {
    var st = sts[i];
    if (st.state === "respawn") continue;
    var jx = st.state === "shake" ? Math.round(Math.sin(state.time * 55) * 2) : 0;
    var x = Math.round(st.x + jx), y = Math.round(st.y);
    ctx.fillStyle = st.state === "shake" || st.state === "fall" ? pal.brightRed : pal.muted;
    ctx.fillRect(x, y, 12, 8); ctx.fillRect(x + 2, y + 8, 8, 8); ctx.fillRect(x + 4, y + 16, 4, 8);
  }
}

function drawGround(ctx, state, pal) {
  var w = state.level.worldWidth;
  ctx.fillStyle = pal.darkBg;
  ctx.fillRect(0, Level.GROUND_Y, w, Level.WORLD_HEIGHT - Level.GROUND_Y);
  ctx.fillStyle = pal.muted;
  ctx.fillRect(0, Level.GROUND_Y, w, 3);
  ctx.fillStyle = state.level.backdropStyle === "underwater" ? pal.brightCyan : pal.accent;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, Level.GROUND_Y, w, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.lightBg;
  for (var x = 0; x < w; x += 24) {
    ctx.fillRect(x + 2, Level.GROUND_Y + 6, 20, 8);
    ctx.fillRect(x + 14, Level.GROUND_Y + 17, 20, 8);
  }
}

function drawLevelBlocks(ctx, state, pal) {
  var blocks = state.level.blocks;
  for (var i = 0; i < blocks.length; i++) {
    var b = blocks[i];
    var isLit = b.letter && b.letter.length === 1 && !!state.litLetters[b.letter];
    var isLogo = b.letter === "logo";
    var isFinish = b.letter === "finish";

    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = pal.isLight ? 0.20 : 0.55;
    ctx.fillRect(b.x + 4, b.y + 4, b.w, b.h);
    ctx.globalAlpha = 1;

    ctx.fillStyle = isLogo || isFinish ? pal.selection : pal.lightBg;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = pal.bg;
    ctx.globalAlpha = 0.55;
    for (var sy = b.y + 8; sy < b.y + b.h - 2; sy += 8) ctx.fillRect(b.x + 2, sy, b.w - 4, 1);
    for (var sx = b.x + 12; sx < b.x + b.w - 2; sx += 16) ctx.fillRect(sx, b.y + 2, 1, b.h - 4);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = isLit ? pal.green : (isLogo ? pal.accent : pal.fg);
    ctx.globalAlpha = isLit ? 0.92 : (isLogo ? 0.85 : 0.55);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
    ctx.globalAlpha = 1;

    if (b.walkable) {
      var trimCol = isLit ? pal.green : (isFinish ? pal.brightGreen : (state.level.backdropStyle === "underwater" ? pal.cyan : pal.accent));
      ctx.fillStyle = trimCol;
      ctx.fillRect(b.x, b.y, b.w, 3);
      ctx.fillStyle = pal.isLight ? "#ffffff" : pal.brightFg;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(b.x + 2, b.y, b.w - 4, 1);
      ctx.globalAlpha = 1;
    }

    if (isFinish) {
      for (var cx = b.x + 4; cx < b.x + b.w - 8; cx += 12) {
        ctx.fillStyle = pal.brightFg;
        ctx.fillRect(cx, b.y + 6, 6, 6);
        ctx.fillRect(cx + 6, b.y + 12, 6, 6);
      }
    }
  }

  if (state.level.stageIndex === 3) {
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    for (var li = 0; li < state.level.letters.length; li++) {
      var lt = state.level.letters[li];
      var lk = lt.ch.toLowerCase();
      var py = (li % 2 === 0) ? 174 : 150;
      ctx.fillStyle = state.litLetters[lk] ? pal.brightGreen : pal.accent;
      ctx.fillText(lt.ch, lt.x + lt.w * 0.5, py + 34);
    }
    ctx.textAlign = "left";
  }
}

function drawMovers(ctx, state, pal) {
  var movers = state.level.movers;
  for (var i = 0; i < movers.length; i++) {
    var mv = movers[i];
    ctx.strokeStyle = pal.muted;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mv.minX + 6, mv.y + mv.h * 0.5); ctx.lineTo(mv.maxX - 6, mv.y + mv.h * 0.5); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.selection;
    ctx.fillRect(Math.round(mv.x), mv.y, mv.w, mv.h);
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(Math.round(mv.x), mv.y, mv.w, 3);
    ctx.strokeStyle = pal.cyan;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(mv.x) + 0.75, mv.y + 0.75, mv.w - 1.5, mv.h - 1.5);
  }
}

function drawFinishBeacon(ctx, state, pal) {
  var fx = state.level.finishX;
  var podY = state.level.finishPodiumY;
  var poleTop = podY - 98;
  var locked = state.level.hasBoss && state.level.boss && state.level.boss.alive;

  if (locked) {
    ctx.fillStyle = pal.brightRed;
    ctx.globalAlpha = 0.35 + 0.2 * Math.sin(state.time * 12);
    ctx.fillRect(1274, 90, 6, Level.GROUND_Y - 90);
    ctx.globalAlpha = 1;
  }

  var pulse = 0.25 + 0.15 * Math.sin(state.time * 5);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = locked ? pal.red : (state.phase === "victory" ? pal.brightGreen : pal.accent);
  ctx.fillRect(fx - 10, poleTop - 8, 24, 24);
  ctx.globalAlpha = 1;

  ctx.fillStyle = pal.brightFg;
  ctx.fillRect(fx, poleTop, 4, podY - poleTop);
  ctx.fillStyle = pal.yellow;
  ctx.fillRect(fx - 2, poleTop - 6, 8, 6);

  var wave = Math.sin(state.time * 7) * 2;
  ctx.fillStyle = locked ? pal.red : (state.phase === "victory" ? pal.green : (state.level.stageIndex === 3 ? pal.yellow : pal.accent));
  ctx.fillRect(fx + 4, poleTop + 4, 28, 16);
  ctx.fillRect(fx + 32, poleTop + 4 + wave, 10, 14);

  ctx.fillStyle = pal.isLight ? pal.fg : pal.darkerBg;
  ctx.fillRect(fx + 10, poleTop + 7, 10, 10);
  ctx.fillStyle = pal.isLight ? pal.bg : pal.brightFg;
  ctx.fillRect(fx + 12, poleTop + 9, 6, 6);
}

function drawSpringsAndBoosts(ctx, state, pal) {
  var springs = state.level.springs;
  for (var i = 0; i < springs.length; i++) {
    var sp = springs[i];
    Sprites.drawSprite(ctx, sp.cooldown > 0 ? Sprites.SPRING_BOUNCE : Sprites.SPRING_IDLE, sp.x, sp.y + (sp.cooldown > 0 ? -3 : 0), 2, pal, false);
  }
  var pads = state.level.boostPads;
  var bf = Math.floor(state.time * 8) % 2;
  for (var b = 0; b < pads.length; b++) Sprites.drawSprite(ctx, bf === 0 ? Sprites.BOOST_PAD_1 : Sprites.BOOST_PAD_2, pads[b].x, pads[b].y, 2, pal, false);
}

function drawPendulums(ctx, state, pal) {
  var pens = state.level.pendulums;
  for (var i = 0; i < pens.length; i++) {
    var pen = pens[i];
    ctx.fillStyle = pal.yellow;
    ctx.beginPath(); ctx.arc(pen.cx, pen.cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.isLight ? pal.fg : pal.darkerBg;
    ctx.fillRect(pen.cx - 2, pen.cy - 2, 4, 4);
    for (var o = 1; o <= pen.orbs; o++) {
      var dist = (pen.length / pen.orbs) * o;
      var ox = pen.cx + Math.cos(pen.angle) * dist;
      var oy = pen.cy + Math.sin(pen.angle) * dist;
      ctx.fillStyle = (o === pen.orbs) ? pal.brightRed : pal.brightYellow;
      ctx.beginPath(); ctx.arc(ox, oy, o === pen.orbs ? 4.5 : 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawGems(ctx, state, pal) {
  var gems = state.level.gems;
  var frame = Math.floor(state.time * 5) % 2;
  for (var i = 0; i < gems.length; i++) {
    var g = gems[i];
    if (g.collected) continue;
    var gy = g.y + Math.sin(state.time * 4 + g.bobPhase) * 3;
    Sprites.drawSprite(ctx, frame === 0 ? Sprites.PKG_GEM_1 : Sprites.PKG_GEM_2, g.x - 6, gy - 6, 1.5, pal, false);
  }
}

function drawEnemies(ctx, state, pal) {
  var enemies = state.level.enemies;
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (!e.alive) continue;
    var f = Math.floor(e.anim) % 2;

    if (e.kind === "bug") {
      Sprites.drawSprite(ctx, f === 0 ? Sprites.BUG_WALK_1 : Sprites.BUG_WALK_2, e.x, e.y, 2, pal, e.vx < 0);
    } else if (e.kind === "glitch") {
      var jx = (Math.floor(state.time * 18 + i) % 9 === 0) ? 2 : 0;
      Sprites.drawSprite(ctx, f === 0 ? Sprites.GLITCH_BUG_1 : Sprites.GLITCH_BUG_2, e.x + jx, e.y, 2, pal, false);
    } else if (e.kind === "jelly") {
      Sprites.drawSprite(ctx, f === 0 ? Sprites.JELLY_1 : Sprites.JELLY_2, e.x, e.y, 2, pal, false);
    } else if (e.kind === "anchor") {
      ctx.fillStyle = pal.muted;
      for (var cy = 24; cy < e.y; cy += 6) ctx.fillRect(Math.round(e.x + 11), cy, 2, 4);
      Sprites.drawSprite(ctx, Sprites.ANCHOR_CLOCK, e.x, e.y, 2, pal, false);
    } else if (e.kind === "meteor") {
      Sprites.drawSprite(ctx, f === 0 ? Sprites.METEOR_1 : Sprites.METEOR_2, e.x, e.y, 2, pal, false);
    } else if (e.kind === "sat") {
      if (e.warning) {
        ctx.fillStyle = pal.yellow;
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(state.time * 24);
        ctx.fillRect(Math.round(e.x + 13), e.y + e.h, 2, Level.GROUND_Y - (e.y + e.h));
        ctx.globalAlpha = 1;
      } else if (e.firing) {
        ctx.fillStyle = pal.brightRed;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(Math.round(e.x + 10), e.y + e.h, 8, Level.GROUND_Y - (e.y + e.h));
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.85;
        ctx.fillRect(Math.round(e.x + 13), e.y + e.h, 2, Level.GROUND_Y - (e.y + e.h));
        ctx.globalAlpha = 1;
      }
      Sprites.drawSprite(ctx, (e.firing || e.warning) ? Sprites.SAT_2 : Sprites.SAT_1, e.x, e.y, 2, pal, false);
    } else if (e.kind === "slime") {
      Sprites.drawSprite(ctx, f === 0 ? Sprites.SLIME_1 : Sprites.SLIME_2, e.x, e.y, 2, pal, e.vx < 0);
    } else if (e.kind === "saw") {
      ctx.fillStyle = pal.red;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(e.minX, e.railY - 2, e.maxX - e.minX, 2);
      ctx.globalAlpha = 1;
      Sprites.drawSprite(ctx, f === 0 ? Sprites.SAW_1 : Sprites.SAW_2, e.x, e.y, 2, pal, false);
    } else if (e.kind === "swooper") {
      Sprites.drawSprite(ctx, f === 0 ? Sprites.SWOOPER_1 : Sprites.SWOOPER_2, e.x, e.y, 2, pal, e.vx > 0);
    } else if (e.kind === "clock") {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = pal.yellow;
      ctx.fillRect(e.x + 2, e.groundY - 2, e.w - 4, 2);
      ctx.globalAlpha = 1;
      Sprites.drawSprite(ctx, f === 0 ? Sprites.CLOCK_1 : Sprites.CLOCK_2, e.x, e.y, 2, pal, e.vx > 0);
    }
  }
}

function drawBoss(ctx, state, pal) {
  var b = state.level.boss;
  if (!b.alive) return;
  if (b.hurtTimer > 0 && Math.floor(state.time * 22) % 2 === 0) ctx.globalAlpha = 0.45;
  var f = Math.floor(b.anim) % 2;
  Sprites.drawSprite(ctx, f === 0 ? Sprites.BOSS_1 : Sprites.BOSS_2, b.x, b.y, 2, pal, b.vx > 0);
  ctx.globalAlpha = 1;
}

function drawHero(ctx, state, pal) {
  var h = state.hero;
  for (var a = 0; a < state.afterimages.length; a++) {
    var ai = state.afterimages[a];
    ctx.globalAlpha = (ai.life / ai.maxLife) * 0.36;
    Sprites.drawSprite(ctx, Sprites.HERO_DASH, ai.x - 1, ai.y, 2, pal, ai.facing < 0);
  }
  ctx.globalAlpha = 1;

  // Overclocked aura ring around the hero!
  if (state.overclocked) {
    ctx.strokeStyle = (Math.floor(state.time * 16) % 2 === 0) ? pal.brightGreen : pal.brightCyan;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(h.x + h.w * 0.5, h.y + h.h * 0.5, 16 + Math.sin(state.time * 14) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (h.invulnTimer > 0 && Math.floor(state.time * 18) % 2 === 0) ctx.globalAlpha = 0.45;
  var sprite;
  if (h.dashTimer > 0) sprite = Sprites.HERO_DASH;
  else if (!h.onGround) sprite = h.vy < 0 ? Sprites.HERO_JUMP : Sprites.HERO_FALL;
  else if (Math.abs(h.vx) < 12) sprite = Sprites.HERO_RUN_2;
  else {
    var f = Math.floor(h.animTimer) % 3;
    sprite = f === 0 ? Sprites.HERO_RUN_1 : (f === 1 ? Sprites.HERO_RUN_2 : Sprites.HERO_RUN_3);
  }

  // Foot-anchored Squash & Stretch!
  var footX = Math.round(h.x + h.w * 0.5);
  var footY = Math.round(h.y + h.h);
  ctx.save();
  ctx.translate(footX, footY);
  ctx.scale(h.scaleX, h.scaleY);
  Sprites.drawSprite(ctx, sprite, -12, -24, 2, pal, h.facing < 0);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawShockwaves(ctx, state, pal) {
  for (var i = 0; i < state.shockwaves.length; i++) {
    var sw = state.shockwaves[i];
    ctx.globalAlpha = Math.max(0, Math.min(1, sw.life / sw.maxLife));
    ctx.strokeStyle = paletteByKey(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.round(sw.x), Math.round(sw.y), Math.round(sw.r), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawChaserClock(ctx, state, pal) {
  var ch = state.chaser;
  var cx = Math.round(ch.x), cy = Math.round(ch.y), r = ch.radius;

  var auraGrad = ctx.createLinearGradient(cx - r * 2.4, 0, cx, 0);
  auraGrad.addColorStop(0, "rgba(0,0,0,0)");
  auraGrad.addColorStop(0.7, pal.yellow);
  auraGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = pal.isLight ? 0.18 : 0.16;
  ctx.fillStyle = auraGrad;
  ctx.fillRect(cx - r * 2.4, 24, r * 2.4, Level.GROUND_Y - 24);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = pal.orange;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.45 + 0.25 * Math.sin(state.time * 8);
  ctx.beginPath(); ctx.arc(cx, cy, r + 6 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = pal.red;
  ctx.beginPath();
  ctx.arc(cx - r * 0.62, cy - r * 0.72, 11, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.62, cy - r * 0.72, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.yellow;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
  ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
  for (var t = 0; t < 12; t++) {
    var ang = (t / 12) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(ang) * (r - 12) - 1.5), Math.round(cy + Math.sin(ang) * (r - 12) - 1.5), 3, 3);
  }

  ctx.strokeStyle = pal.brightYellow;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ch.angle * 0.25) * (r - 20), cy + Math.sin(ch.angle * 0.25) * (r - 20)); ctx.stroke();

  ctx.strokeStyle = pal.brightRed;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ch.angle) * (r - 12), cy + Math.sin(ch.angle) * (r - 12)); ctx.stroke();

  ctx.fillStyle = pal.isLight ? pal.fg : pal.brightFg;
  ctx.fillRect(cx - 2, cy - 2, 4, 4);
}

function drawParticlesAndPopups(ctx, state, pal) {
  for (var i = 0; i < state.particles.length; i++) {
    var pt = state.particles[i];
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = paletteByKey(pal, pt.colorKey);
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  ctx.font = "bold 8px monospace";
  ctx.textAlign = "center";
  for (var j = 0; j < state.popups.length; j++) {
    var pop = state.popups[j];
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    ctx.fillStyle = pal.isLight ? pal.bg : pal.darkerBg;
    ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
    ctx.fillStyle = paletteByKey(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
}

function drawHud(ctx, state, pal, viewW) {
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.74;
  ctx.fillRect(0, 0, viewW, 24);
  ctx.globalAlpha = 1;

  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.globalAlpha = state.overclocked ? 0.75 : 0.45;
  ctx.fillRect(0, 23, viewW, 1);
  ctx.globalAlpha = 1;

  Sprites.drawSprite(ctx, Sprites.OMARCHY_EMBLEM, 8, 5, 1, pal, false);
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.accent;
  ctx.fillText(state.level.code, 30, 15);

  var word = ["o", "m", "a", "r", "c", "h", "y"];
  for (var i = 0; i < word.length; i++) {
    ctx.fillStyle = state.litLetters[word[i]] ? pal.brightGreen : pal.muted;
    ctx.fillText(word[i].toUpperCase(), 54 + i * 10, 15);
  }

  var centerX = Math.round(viewW * 0.50);
  ctx.textAlign = "center";
  ctx.fillStyle = pal.brightRed;
  ctx.fillText("BUGS: " + state.bugsSquashed, centerX - 42, 15);
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("PKGS: " + state.pkgsCollected + "/" + state.totalPkgs, centerX + 40, 15);

  // Overclocked badge OR active Random Seed / Omarchy theme badge!
  if (state.overclocked) {
    ctx.fillStyle = (Math.floor(state.time * 10) % 2 === 0) ? pal.brightGreen : pal.brightCyan;
    ctx.fillText("OVERCLOCKED!", centerX + 126, 15);
  } else if (state.level.stageIndex < 0 && state.level.randomSeed && viewW >= 440) {
    ctx.font = "bold 7px monospace";
    ctx.fillStyle = pal.brightCyan;
    ctx.fillText("SEED #" + state.level.randomSeed, centerX + 122, 14);
    ctx.font = "bold 9px monospace";
  } else if (state.themeName && viewW >= 460) {
    ctx.font = "bold 7px monospace";
    ctx.fillStyle = pal.fg;
    ctx.globalAlpha = 0.72;
    ctx.fillText(state.themeName, centerX + 122, 14);
    ctx.globalAlpha = 1;
    ctx.font = "bold 9px monospace";
  }

  ctx.textAlign = "right";
  ctx.fillStyle = state.phase === "victory" ? pal.brightGreen : pal.brightYellow;
  ctx.fillText("INSTALL " + formatClock(state.runTime), viewW - 10, 15);
  ctx.textAlign = "left";
}

function drawStageIntroCard(ctx, state, pal, viewW) {
  var alpha = Math.min(1, state.introTimer * 1.4);
  var bw = 228, bh = 36;
  var bx = Math.round((viewW - bw) * 0.5), by = 34;

  ctx.globalAlpha = alpha * 0.88;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5);

  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 10px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText(state.level.code + "  " + state.level.name, bx + bw * 0.5, by + 15);
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.accent;
  ctx.fillText(state.level.subtitle || "OMARCHY INSTALL RUN", bx + bw * 0.5, by + 27);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function drawThemeToast(ctx, state, pal, viewW) {
  var alpha = Math.min(1, state.themeToastTimer * 1.5);
  var bw = 176, bh = 22;
  var by = state.dropInBannerTimer > 0 ? 106 : (state.introTimer > 0 ? 78 : 48);
  var bx = Math.round((viewW - bw) * 0.5);
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.accent;
  ctx.fillText("THEME: " + state.themeName, bx + bw * 0.5, by + 14);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function drawDropInBanner(ctx, state, pal, viewW) {
  var alpha = Math.min(1, state.dropInBannerTimer * 1.6);
  var bw = 224, bh = 47;
  var bx = Math.round((viewW - bw) * 0.5), by = 52;
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = pal.brightCyan;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 11px monospace";
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText("PLAYER 1 JOINED!", bx + bw * 0.5, by + 16);
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("A/D MOVE • SPACE JUMP • SHIFT DASH • ESC EXIT", bx + bw * 0.5, by + 29);
  ctx.font = "6.5px monospace";
  ctx.fillStyle = pal.fg;
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillText("Built by @cgranier with Neon", bx + bw * 0.5, by + 41);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function drawBossHealthBar(ctx, state, pal, viewW) {
  var b = state.level.boss;
  var bw = 160, bx = Math.round((viewW - bw) * 0.5), by = 32;
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(bx - 4, by - 4, bw + 8, 22);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.red;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 3.5, by - 3.5, bw + 7, 21);

  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = pal.brightRed;
  ctx.fillText("BOSS: " + b.name + "  (STOMP TOP!)", bx + bw * 0.5, by + 5);
  var segW = Math.floor((bw - 8) / b.maxHp);
  for (var i = 0; i < b.maxHp; i++) {
    ctx.fillStyle = i < b.hp ? pal.brightRed : pal.muted;
    ctx.fillRect(bx + 2 + i * (segW + 2), by + 9, segW, 5);
  }
  ctx.textAlign = "left";
}

function drawAttractHintBar(ctx, state, pal, viewW) {
  var pulse = 0.42 + 0.25 * Math.sin(state.time * 3.2);
  ctx.globalAlpha = pulse;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = pal.fg;
  ctx.fillText("PRESS SPACE TO PLAY  •  MOVE MOUSE OR ESC TO EXIT", viewW * 0.5, Level.WORLD_HEIGHT - 5);
  ctx.globalAlpha = 0.72;
  ctx.textAlign = "right";
  ctx.font = "6px monospace";
  ctx.fillStyle = pal.fg;
  ctx.fillText("@cgranier • Neon", viewW - 8, Level.WORLD_HEIGHT - 5);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function drawPlayHintBar(ctx, pal, viewW) {
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.84 : 0.74;
  ctx.fillRect(0, Level.WORLD_HEIGHT - 14, viewW, 14);
  ctx.globalAlpha = 1;
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = pal.fg;
  ctx.fillText("[A/D] MOVE  [SPACE] JUMP/SWIM  [SHIFT] DASH  [1-7] STAGE  [G] RANDOM  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, Level.WORLD_HEIGHT - 4);
  ctx.textAlign = "left";
}

function drawVictoryBanner(ctx, state, pal, viewW) {
  var bw = 270, bh = 62;
  var bx = Math.round((viewW - bw) * 0.5), by = 52;
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(bx, by, bw, bh);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.green;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

  ctx.textAlign = "center";
  ctx.font = "bold 11px monospace";
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText(state.level.code + " " + state.level.name + " CLEAR!", bx + bw * 0.5, by + 20);

  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText(
    "TIME " + formatClock(state.runTime) + "  •  BUGS " + state.bugsSquashed + "  •  PKGS " + state.pkgsCollected,
    bx + bw * 0.5,
    by + 37
  );

  var scoreKey = state.level.stageIndex < 0 ? ("RND-" + state.level.randomSeed) : state.level.code;
  var best = state.bestTimes[scoreKey] || state.runTime;
  ctx.font = "8px monospace";
  ctx.fillStyle = state.newRecordFlag ? pal.brightYellow : pal.accent;
  ctx.fillText((state.newRecordFlag ? "NEW RECORD! " : "BEST: ") + formatClock(best) + "  •  NEXT STAGE...", bx + bw * 0.5, by + 51);
  ctx.textAlign = "left";
}
