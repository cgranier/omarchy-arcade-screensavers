#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const GAME_DIR = __dirname;
const META_PATH = path.join(GAME_DIR, "game.json");

function stripQmlDirectives(src) {
  return src
    .split(/\r?\n/)
    .filter((line) => !/^\s*\.(pragma|import)\s+/.test(line))
    .join("\n");
}

function loadModulesFromGameJson() {
  const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
  assert(Array.isArray(meta.modules) && meta.modules.length === 7, "Expected 7 modules in game.json");

  const blocks = [];
  for (const mod of meta.modules) {
    const src = fs.readFileSync(path.join(GAME_DIR, mod.file), "utf8");
    const body = stripQmlDirectives(src);
    const deps = (mod.deps || []).join(", ");
    const expPairs = (mod.exports || []).map((e) => `${e}: ${e}`).join(", ");
    blocks.push(
      `const ${mod.name} = (function(${deps}) {\n${body}\nreturn { ${expPairs} };\n})(${deps});`
    );
  }
  const modNames = meta.modules.map((m) => m.name).join(", ");
  const scriptCode = `"use strict";\n${blocks.join("\n\n")}\n({ ${modNames} });`;

  const sandbox = {
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    isFinite,
    isNaN,
    parseInt,
    parseFloat,
    console
  };
  const ctx = vm.createContext(sandbox);
  const loaded = vm.runInContext(scriptCode, ctx, { filename: "silicon-raid-bundle.js" });

  for (const mod of meta.modules) {
    assert(loaded[mod.name], `Module ${mod.name} failed to load`);
    for (const exp of mod.exports) {
      assert(
        loaded[mod.name][exp] !== undefined,
        `Module ${mod.name} missing export "${exp}"`
      );
    }
  }
  return loaded;
}

function makeMockPalettes() {
  const darkPal = {
    isLight: false,
    bg: "#1a1b26",
    darkBg: "#13141c",
    darkerBg: "#0e0e14",
    lightBg: "#24283b",
    selection: "#292e42",
    muted: "#414868",
    fg: "#a9b1d6",
    darkFg: "#565f89",
    brightFg: "#c0caf5",
    accent: "#7aa2f7",
    red: "#f7768e",
    brightRed: "#ff7a93",
    yellow: "#e0af68",
    brightYellow: "#ff9e64",
    orange: "#eb927b",
    green: "#9ece6a",
    brightGreen: "#b9f27c",
    cyan: "#449dab",
    brightCyan: "#0db9d7",
    blue: "#7aa2f7",
    magenta: "#ad8ee6",
    brightMagenta: "#bb9af7"
  };

  const lightPal = {
    isLight: true,
    bg: "#eff1f5",
    darkBg: "#e6e9ef",
    darkerBg: "#dce0e8",
    lightBg: "#ccd0da",
    selection: "#bcc0cc",
    muted: "#9ca0b0",
    fg: "#4c4f69",
    darkFg: "#6c6f85",
    brightFg: "#1e2030",
    accent: "#1e66f5",
    red: "#d20f39",
    brightRed: "#e64553",
    yellow: "#df8e1d",
    brightYellow: "#fe640b",
    orange: "#fe640b",
    green: "#40a02b",
    brightGreen: "#40a02b",
    cyan: "#179299",
    brightCyan: "#04a5e5",
    blue: "#1e66f5",
    magenta: "#8839ef",
    brightMagenta: "#ea76cb"
  };

  return { darkPal, lightPal };
}

function isValidColorString(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return true;
  if (/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(\s*,\s*[\d.]+\s*)?\)$/i.test(s)) return true;
  if (/^[a-z]+$/i.test(s)) return true;
  return false;
}

function createStrictMockContext() {
  let _fillStyle = "#000000";
  let _strokeStyle = "#000000";
  let _globalAlpha = 1;
  let _lineWidth = 1;
  let _font = "10px monospace";
  let _textAlign = "left";
  let _textBaseline = "alphabetic";
  let _imageSmoothingEnabled = true;
  const stack = [];
  let drawOps = 0;

  const ctx = {
    get fillStyle() { return _fillStyle; },
    set fillStyle(v) {
      if (!isValidColorString(v)) {
        throw new Error(`Invalid/empty fillStyle: ${JSON.stringify(v)}`);
      }
      _fillStyle = v;
    },
    get strokeStyle() { return _strokeStyle; },
    set strokeStyle(v) {
      if (!isValidColorString(v)) {
        throw new Error(`Invalid/empty strokeStyle: ${JSON.stringify(v)}`);
      }
      _strokeStyle = v;
    },
    get globalAlpha() { return _globalAlpha; },
    set globalAlpha(v) {
      if (typeof v !== "number" || !isFinite(v)) {
        throw new Error(`Invalid globalAlpha: ${v}`);
      }
      _globalAlpha = v;
    },
    get lineWidth() { return _lineWidth; },
    set lineWidth(v) {
      if (typeof v !== "number" || !isFinite(v)) {
        throw new Error(`Invalid lineWidth: ${v}`);
      }
      _lineWidth = v;
    },
    get font() { return _font; },
    set font(v) { _font = String(v); },
    get textAlign() { return _textAlign; },
    set textAlign(v) { _textAlign = String(v); },
    get textBaseline() { return _textBaseline; },
    set textBaseline(v) { _textBaseline = String(v); },
    get imageSmoothingEnabled() { return _imageSmoothingEnabled; },
    set imageSmoothingEnabled(v) { _imageSmoothingEnabled = !!v; },

    save() {
      stack.push({
        fillStyle: _fillStyle,
        strokeStyle: _strokeStyle,
        globalAlpha: _globalAlpha,
        lineWidth: _lineWidth,
        font: _font,
        textAlign: _textAlign,
        textBaseline: _textBaseline
      });
    },
    restore() {
      const top = stack.pop();
      if (top) {
        _fillStyle = top.fillStyle;
        _strokeStyle = top.strokeStyle;
        _globalAlpha = top.globalAlpha;
        _lineWidth = top.lineWidth;
        _font = top.font;
        _textAlign = top.textAlign;
        _textBaseline = top.textBaseline;
      }
    },
    scale(sx, sy) {
      if (!isFinite(sx) || !isFinite(sy)) throw new Error(`Invalid scale(${sx}, ${sy})`);
    },
    translate(x, y) {
      if (!isFinite(x) || !isFinite(y)) throw new Error(`Invalid translate(${x}, ${y})`);
    },
    rotate(a) {
      if (!isFinite(a)) throw new Error(`Invalid rotate(${a})`);
    },
    beginPath() {},
    closePath() {},
    clip() { drawOps++; },
    rect(x, y, w, h) {
      if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) {
        throw new Error(`Invalid rect(${x}, ${y}, ${w}, ${h})`);
      }
      drawOps++;
    },
    fillRect(x, y, w, h) {
      if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) {
        throw new Error(`Invalid fillRect(${x}, ${y}, ${w}, ${h})`);
      }
      drawOps++;
    },
    strokeRect(x, y, w, h) {
      if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) {
        throw new Error(`Invalid strokeRect(${x}, ${y}, ${w}, ${h})`);
      }
      drawOps++;
    },
    clearRect(x, y, w, h) { drawOps++; },
    moveTo(x, y) {
      if (!isFinite(x) || !isFinite(y)) throw new Error(`Invalid moveTo(${x}, ${y})`);
    },
    lineTo(x, y) {
      if (!isFinite(x) || !isFinite(y)) throw new Error(`Invalid lineTo(${x}, ${y})`);
    },
    arc(x, y, r, sa, ea) {
      if (!isFinite(x) || !isFinite(y) || !isFinite(r) || r < 0 || !isFinite(sa) || !isFinite(ea)) {
        throw new Error(`Invalid arc(${x}, ${y}, ${r}, ${sa}, ${ea})`);
      }
      drawOps++;
    },
    fill() { drawOps++; },
    stroke() { drawOps++; },
    fillText(txt, x, y) {
      if (!isFinite(x) || !isFinite(y)) throw new Error(`Invalid fillText(${txt}, ${x}, ${y})`);
      drawOps++;
    },
    setLineDash() {},
    getDrawOps() { return drawOps; }
  };

  Object.defineProperty(ctx, "ellipse", {
    enumerable: true,
    get() {
      throw new Error("FORBIDDEN Canvas2D API accessed: ctx.ellipse");
    }
  });
  Object.defineProperty(ctx, "roundRect", {
    enumerable: true,
    get() {
      throw new Error("FORBIDDEN Canvas2D API accessed: ctx.roundRect");
    }
  });

  return ctx;
}

function testRenderMatrix(Game, Bosses) {
  const { darkPal, lightPal } = makeMockPalettes();
  const sizes = [
    { name: "narrow", w: 488, h: 584 },
    { name: "widescreen", w: 1040, h: 584 }
  ];
  const palettes = [
    { name: "dark", pal: darkPal },
    { name: "light", pal: lightPal }
  ];

  // Exercise multiple states across sectors & bosses
  for (const pInfo of palettes) {
    for (const sInfo of sizes) {
      for (let sec = 0; sec < 4; sec++) {
        const state = Game.createGame({ manualMode: sec % 2 === 1, initialStage: sec, initialSeed: 101 + sec });
        Game.setThemeName(state, pInfo.name === "dark" ? "tokyo-night" : "catppuccin-latte", true);
        if (sec === 0) Game.triggerDropIn(state);

        // Step 12 seconds so air, ground, bullets, pickups, hazards, telegraphs are active
        for (let f = 0; f < 12 * 60; f++) {
          Game.stepGame(state, 1 / 60);
        }

        const ctx = createStrictMockContext();
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);
        assert(ctx.getDrawOps() > 50, `Expected drawOps > 50 for ${pInfo.name}/${sInfo.name}/sec${sec}`);

        // Also render active boss + bossWarn + gameover states
        Bosses.spawnBoss(state, sec, 1);
        for (let f = 0; f < 4 * 60; f++) {
          Game.stepGame(state, 1 / 60);
        }
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);

        state.phase = "sectorClear";
        state.phaseTimer = 0.5;
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);

        state.phase = "gameover";
        state.phaseTimer = 0.5;
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);
      }
    }
  }
  console.log("[PASS] Render matrix: dark & light palettes x narrow (488x584) & widescreen (1040x584) x 4 sectors & bosses, zero forbidden APIs or invalid colors.");
}

function stepSeconds(Game, state, sec) {
  const dt = 1 / 60;
  const n = Math.max(1, Math.round(sec / dt));
  for (let i = 0; i < n; i++) Game.stepGame(state, dt);
}

function testHostControlsAndIsolation(Game, Mechanics, Player, EnemiesAir) {
  const state = Game.createGame({ manualMode: false, initialStage: 0, initialSeed: 202612 });
  assert.strictEqual(state.manualMode, false);

  // loadSavedScores & setThemeName
  Game.loadSavedScores(state, { bestScore: 42000 });
  assert.strictEqual(state.bestScore, 42000, "loadSavedScores should update bestScore");
  Game.setThemeName(state, "tokyo-night", false);
  assert.strictEqual(state.themeName, "TOKYO NIGHT");
  Game.setThemeName(state, "catppuccin-latte", true);
  assert.strictEqual(state.themeName, "CATPPUCCIN LATTE");
  assert(state.themeToastTimer > 0, "setThemeName with announce=true should trigger toast on change");

  // triggerDropIn
  Game.triggerDropIn(state);
  assert.strictEqual(state.manualMode, true, "triggerDropIn should enable manualMode");
  assert(state.dropInBannerTimer > 0, "triggerDropIn should show banner");
  assert(state.player.invuln >= Mechanics.BALANCE.hitFairness.dropInInvuln - 0.01);
  assert(state.player.shields >= 3 && state.player.bombs >= 2);
  // Step past drop-in hitstop (0.045s)
  stepSeconds(Game, state, 0.08);

  // WASD movement speed check
  state.player.invuln = 0;
  const startX = state.player.x;
  Game.setInput(state, "left", true);
  stepSeconds(Game, state, 0.1);
  const dxNormal = startX - state.player.x;
  assert(
    Math.abs(dxNormal - Player.PLAYER_SPEED * 0.1) < 2.5,
    `Normal horizontal movement mismatch: got ${dxNormal.toFixed(2)}, expected ~${(Player.PLAYER_SPEED * 0.1).toFixed(2)}`
  );
  Game.setInput(state, "left", false);

  Game.setInput(state, "up", true);
  const yBeforeUp = state.player.y;
  stepSeconds(Game, state, 0.1);
  assert(state.player.y < yBeforeUp, "Up input should move ship upward");
  Game.setInput(state, "up", false);

  Game.setInput(state, "down", true);
  const yBeforeDown = state.player.y;
  stepSeconds(Game, state, 0.1);
  assert(state.player.y > yBeforeDown, "Down input should move ship downward");
  Game.setInput(state, "down", false);

  // Focus-Fire via primary (Space) and leftShift (Z)
  Game.setInput(state, "primary", true);
  Game.setInput(state, "right", true);
  const xBeforeFocus = state.player.x;
  stepSeconds(Game, state, 0.1);
  const dxFocus = state.player.x - xBeforeFocus;
  assert.strictEqual(state.player.isFocus, true, "Primary (Space) must activate Focus-Fire");
  assert(
    Math.abs(dxFocus - Player.FOCUS_SPEED * 0.1) < 2.5,
    `Focus horizontal movement mismatch: got ${dxFocus.toFixed(2)}, expected ~${(Player.FOCUS_SPEED * 0.1).toFixed(2)}`
  );

  // Holding primary (Space) + tapping secondary (Shift EMP) must NOT drop Focus-Fire
  const bombsBefore = state.player.bombs;
  Mechanics.fireEnemyBullet(state, state.player.x + 20, state.player.y - 20, 0, 50, "brightRed", 3, "aimed");
  Game.setInput(state, "secondary", true);
  stepSeconds(Game, state, 0.05);
  assert.strictEqual(state.player.bombs, bombsBefore - 1, "Secondary (Shift) must trigger EMP Smart Bomb");
  assert.strictEqual(state.player.isFocus, true, "Holding primary + secondary must preserve Focus-Fire");
  Game.setInput(state, "secondary", false);
  Game.setInput(state, "primary", false);
  Game.setInput(state, "right", false);

  // Shift EMP Bomb WITHOUT primary/Z must NOT activate Focus-Fire
  state.player.bombCd = 0;
  state.hitstopTimer = 0;
  stepSeconds(Game, state, 0.05);
  Game.setInput(state, "secondary", true);
  stepSeconds(Game, state, 0.05);
  assert.strictEqual(state.player.isFocus, false, "Secondary (Shift) alone must NOT activate Focus-Fire");
  assert.strictEqual(state.player.bombs, bombsBefore - 2, "Second Shift press should consume second EMP bomb");
  Game.setInput(state, "secondary", false);

  // Z (leftShift) Focus-Fire without bombing
  state.hitstopTimer = 0;
  Game.setInput(state, "leftShift", true);
  stepSeconds(Game, state, 0.05);
  assert.strictEqual(state.player.isFocus, true, "leftShift (Z) must activate Focus-Fire");
  Game.setInput(state, "leftShift", false);

  // Pointer control
  state.player.x = 60;
  state.player.y = 180;
  Game.setPointer(state, 0.8, 0.7);
  assert.strictEqual(state.pointerActive, true, "setPointer should activate pointer in manualMode");
  const px0 = state.player.x;
  stepSeconds(Game, state, 0.1);
  assert(state.player.x > px0, "Pointer movement should steer ship toward pointer");

  // toggleManualMode
  Game.toggleManualMode(state);
  assert.strictEqual(state.manualMode, false, "toggleManualMode should return to Auto-AI");
  Game.toggleManualMode(state);
  assert.strictEqual(state.manualMode, true, "toggleManualMode from Auto-AI should drop in");

  // jumpToStage(0..3), nextStage, restartGame, generateRandom
  for (let idx = 0; idx < 4; idx++) {
    Game.jumpToStage(state, idx);
    assert.strictEqual(state.sectorIdx, idx, `jumpToStage(${idx}) failed`);
    assert.strictEqual(state.phase, "playing");
  }
  Game.jumpToStage(state, 3);
  const loopBefore = state.loopNum;
  Game.nextStage(state);
  assert.strictEqual(state.sectorIdx, 0, "nextStage from sector 3 should wrap to 0");
  assert.strictEqual(state.loopNum, loopBefore + 1, "Wrapping to sector 0 should increment loopNum");

  Game.generateRandom(state, 998877);
  assert.strictEqual(state.seed, 998877, "generateRandom should apply explicit seed");
  assert.strictEqual(state.sectorIdx, 1, "generateRandom calls nextStage");

  Game.restartGame(state);
  assert.strictEqual(state.sectorIdx, 0);
  assert.strictEqual(state.loopNum, 1);
  assert.strictEqual(state.score, 0);
  assert.strictEqual(state.player.weaponLv, 1);
  assert.strictEqual(state.player.shields, 3);
  assert.strictEqual(state.player.bombs, 2);

  console.log("[PASS] Host controls, Drop-In, WASD, Space/Z Focus vs Shift EMP isolation, Pointer, Stage switching, Restart, Random, Scores & Theme verified.");
}

function testGate2Regressions(modules) {
  const { Mechanics, Bosses, Player, Game } = modules;

  // 1. Boss KO & sectorClear high-score sync (via EMP and bullet hit + shard pickup in sectorClear)
  {
    const state = Game.createGame({ manualMode: true, initialStage: 0, initialSeed: 12345 });
    state.bestScore = 0;
    state.score = 0;
    state.newRecordEvent = null;
    state.player.invuln = 0;
    state.player.bombCd = 0;
    state.player.bombs = 2;

    Bosses.spawnBoss(state, 0, 1);
    assert(state.boss, "Sector 1 boss should spawn");
    for (const part of state.boss.parts) part.hp = 0;
    state.boss.coreHp = 1;

    // Defeat Sector 1 boss via EMP Smart Bomb
    Game.setInput(state, "secondary", true);
    Game.stepGame(state, 1 / 60);
    Game.setInput(state, "secondary", false);

    assert.strictEqual(state.phase, "sectorClear", "Boss KO via EMP should transition to sectorClear");
    assert(state.score > 0, `Expected score > 0 after Boss KO, got ${state.score}`);
    assert(
      state.bestScore >= state.score && state.bestScore > 0,
      `Expected bestScore (${state.bestScore}) >= score (${state.score}) > 0 immediately on Boss KO`
    );
    assert(
      state.newRecordEvent && state.newRecordEvent.bestScore === state.bestScore,
      `Expected newRecordEvent={bestScore:${state.bestScore}}, got ${JSON.stringify(state.newRecordEvent)}`
    );

    // 2. EMP bomb suppression during sectorClear
    state.player.bombs = 2;
    state.player.bombCd = 0;
    state.hitstopTimer = 0;
    Game.setInput(state, "secondary", true);
    Game.stepGame(state, 1 / 60);
    Game.setInput(state, "secondary", false);
    assert.strictEqual(state.player.bombs, 2, "EMP bomb input during sectorClear must NOT consume bombs");
    assert.strictEqual(
      Player.triggerSmartBomb(state, null),
      false,
      "triggerSmartBomb during sectorClear must return false"
    );
    assert.strictEqual(state.player.bombs, 2, "triggerSmartBomb during sectorClear must leave bombs unchanged");

    // 3. Shard pickup during sectorClear updates bestScore immediately
    const scoreBeforeShard = state.score;
    const bestBeforeShard = state.bestScore;
    Mechanics.spawnPickup(state, state.player.x, state.player.y, "shard");
    Game.stepGame(state, 1 / 60);
    assert(state.score > scoreBeforeShard, "Shard pickup during sectorClear should increase score");
    assert(
      state.bestScore > bestBeforeShard && state.bestScore === state.score,
      `Expected bestScore (${state.bestScore}) to sync immediately to score (${state.score}) during sectorClear`
    );
    assert(
      state.newRecordEvent && state.newRecordEvent.bestScore === state.bestScore,
      "Expected newRecordEvent to update on sectorClear shard high score"
    );
  }

  // Also verify Boss KO via player bullet hit syncs bestScore & newRecordEvent immediately
  {
    const state = Game.createGame({ manualMode: true, initialStage: 0, initialSeed: 54321 });
    state.bestScore = 0;
    state.score = 0;
    state.newRecordEvent = null;
    state.player.invuln = 0;

    Bosses.spawnBoss(state, 0, 1);
    state.boss.y = state.boss.targetY;
    for (const part of state.boss.parts) part.hp = 0;
    state.boss.coreHp = 0.5;
    state.pBullets.push({
      x: state.boss.x + state.boss.coreOx,
      y: state.boss.y + state.boss.coreOy + 4,
      vx: 0,
      vy: -300,
      dmg: 10,
      kind: "rail",
      r: 3
    });

    Game.stepGame(state, 1 / 60);
    assert.strictEqual(state.phase, "sectorClear", "Boss KO via bullet hit should transition to sectorClear");
    assert(state.score > 0 && state.bestScore >= state.score, "Bullet Boss KO must sync bestScore immediately");
    assert(
      state.newRecordEvent && state.newRecordEvent.bestScore === state.bestScore,
      "Bullet Boss KO must set newRecordEvent"
    );
  }

  console.log("[PASS] Gate 2 regressions: Boss KO & sectorClear high-score sync + sectorClear EMP bomb suppression verified.");
}

function runSectorSimulation(modules, seed, sectorIdx, weaponLv) {
  const { Mechanics, Game } = modules;
  const state = Game.createGame({ manualMode: false, initialStage: sectorIdx, initialSeed: seed });
  state.player.weaponLv = weaponLv;
  const tracker = Mechanics.createTelemetryTracker();
  const dt = 1 / 60;
  let steps = 0;
  const maxSteps = 140 * 60; // up to 140s per sector + boss

  while (steps < maxSteps) {
    Game.stepGame(state, dt);
    Mechanics.recordTelemetrySample(tracker, state, dt);
    steps++;

    if (state.phase === "sectorClear" || state.phase === "gameover") {
      break;
    }
  }

  const failures = [];
  if (state.phase === "gameover") {
    failures.push(`Auto-AI died (gameover) in Sector ${sectorIdx + 1} (seed=${seed}, t=${(steps * dt).toFixed(1)}s, score=${state.score})`);
  } else if (state.phase !== "sectorClear") {
    failures.push(`Sector ${sectorIdx + 1} (seed=${seed}) did not clear within 140s (phase=${state.phase})`);
  }
  if (state.phase === "sectorClear" && tracker.bossDurations.length !== 1) {
    failures.push(`Expected 1 boss duration recorded for Sector ${sectorIdx + 1}, got ${tracker.bossDurations.length}`);
  }
  const inv = Mechanics.validateBalanceInvariants(tracker);
  if (!inv.ok) {
    failures.push(...inv.failures);
  }

  return {
    ok: failures.length === 0,
    failures,
    sectorIdx,
    seed,
    phase: state.phase,
    clearTime: steps * dt,
    bossDuration: tracker.bossDurations[0] ? tracker.bossDurations[0].duration : null,
    maxBullets: tracker.maxBullets,
    maxEnemies: tracker.maxEnemies,
    maxGround: tracker.maxGround,
    maxSpeedByClass: tracker.maxSpeedByClass,
    minTelegraphSeen: tracker.minTelegraphSeen,
    weaponReachTimes: tracker.weaponReachTimes,
    endWeaponLv: state.player.weaponLv,
    grazeCount: state.grazeCount,
    score: state.score,
    shieldsLeft: state.player.shields
  };
}

function testFullCampaignMultiSeed(modules) {
  const { Mechanics, Game } = modules;
  const seeds = [202612, 424242, 777777];
  const dt = 1 / 60;
  const allFailures = [];

  for (const seed of seeds) {
    const state = Game.createGame({ manualMode: false, initialStage: 0, initialSeed: seed });
    const tracker = Mechanics.createTelemetryTracker();
    let totalSteps = 0;
    const maxCampaignSteps = 450 * 60; // 450s cap for full 4 sectors + bosses
    let sectorsCleared = 0;
    let prevPhase = state.phase;
    const seedFailures = [];

    while (totalSteps < maxCampaignSteps) {
      Game.stepGame(state, dt);
      Mechanics.recordTelemetrySample(tracker, state, dt);
      totalSteps++;

      if (prevPhase !== "sectorClear" && state.phase === "sectorClear") {
        sectorsCleared++;
        if (sectorsCleared >= 4) break;
      }
      prevPhase = state.phase;

      if (state.phase === "gameover") {
        seedFailures.push(`Auto-AI gameover at sector=${state.sectorIdx + 1}, t=${(totalSteps * dt).toFixed(1)}s, score=${state.score}`);
        break;
      }
    }

    if (state.phase !== "gameover" && sectorsCleared < 4) {
      seedFailures.push(`Cleared only ${sectorsCleared}/4 sectors within 450s`);
    }
    if (sectorsCleared === 4 && tracker.bossDurations.length !== 4) {
      seedFailures.push(`Recorded ${tracker.bossDurations.length}/4 boss fights`);
    }

    const inv = Mechanics.validateBalanceInvariants(tracker);
    if (!inv.ok) seedFailures.push(...inv.failures);

    if (tracker.weaponReachTimes[2] === undefined || tracker.weaponReachTimes[2] > 45) {
      seedFailures.push(`LV2 weapon reached too late (${tracker.weaponReachTimes[2]})`);
    }
    if (tracker.weaponReachTimes[3] === undefined || tracker.weaponReachTimes[3] > 120) {
      seedFailures.push(`LV3 weapon reached too late (${tracker.weaponReachTimes[3]})`);
    }
    if (tracker.weaponReachTimes[4] === undefined || tracker.weaponReachTimes[4] > 210) {
      seedFailures.push(`LV4 weapon reached too late (${tracker.weaponReachTimes[4]})`);
    }

    const bossStr = tracker.bossDurations
      .map((b) => `S${b.sectorIdx + 1}=${b.duration.toFixed(1)}s`)
      .join(", ");
    const wStr = [2, 3, 4]
      .map((lv) => `L${lv}=${tracker.weaponReachTimes[lv] !== undefined ? tracker.weaponReachTimes[lv].toFixed(1) + "s" : "N/A"}`)
      .join(", ");
    const summary =
      `Campaign seed=${seed}: ${sectorsCleared}/4 sectors in ${(totalSteps * dt).toFixed(1)}s | Bosses: [${bossStr}] | ` +
      `Peaks(B=${tracker.maxBullets}, Air=${tracker.maxEnemies}, Gnd=${tracker.maxGround}) | ` +
      `MaxSpd(curtain=${tracker.maxSpeedByClass.curtain.toFixed(1)}, aimed=${tracker.maxSpeedByClass.aimed.toFixed(1)}, snipe=${tracker.maxSpeedByClass.snipe.toFixed(1)}) | ` +
      `MinTelegraph=${tracker.minTelegraphSeen.toFixed(2)}s | Weapons(${wStr})`;

    if (seedFailures.length === 0) {
      console.log(`[PASS] ${summary}`);
    } else {
      console.error(`[FAIL] ${summary}\n       -> ${seedFailures.join("; ")}`);
      for (const f of seedFailures) allFailures.push(`seed=${seed}: ${f}`);
    }
  }
  return allFailures;
}

function testDirectBossDurations(modules) {
  const expectedWeapon = [2, 3, 4, 4];
  const allFailures = [];
  for (let sec = 0; sec < 4; sec++) {
    const res = runSectorSimulation(modules, 9001 + sec * 31, sec, expectedWeapon[sec]);
    const bossTxt = res.bossDuration !== null ? `${res.bossDuration.toFixed(1)}s` : "none";
    const summary =
      `Sector ${sec + 1} standalone (start LV${expectedWeapon[sec]}): phase=${res.phase} at ${res.clearTime.toFixed(1)}s, ` +
      `boss=${bossTxt}, shieldsLeft=${res.shieldsLeft}, graze=${res.grazeCount}, score=${res.score}`;
    if (res.ok) {
      console.log(`[PASS] ${summary}`);
    } else {
      console.error(`[FAIL] ${summary}\n       -> ${res.failures.join("; ")}`);
      for (const f of res.failures) allFailures.push(`standalone S${sec + 1}: ${f}`);
    }
  }
  return allFailures;
}

function main() {
  try {
    const modules = loadModulesFromGameJson();
    console.log("[PASS] Loaded all 7 modules with build-vibes.py strip_qml_directives + IIFE wiring and verified exports.");

    testHostControlsAndIsolation(modules.Game, modules.Mechanics, modules.Player, modules.EnemiesAir);
    testGate2Regressions(modules);
    testRenderMatrix(modules.Game, modules.Bosses);
    const campFailures = testFullCampaignMultiSeed(modules);
    const sectorFailures = testDirectBossDurations(modules);

    const allFailures = [...campFailures, ...sectorFailures];
    if (allFailures.length > 0) {
      console.error(`\n[FAIL] ${allFailures.length} balance/survival invariant failure(s):`);
      for (const f of allFailures) console.error(`  - ${f}`);
      process.exit(1);
    }

    console.log("\nALL BALANCE, CONTRACT & RENDER TESTS PASSED.");
    process.exit(0);
  } catch (err) {
    console.error("\n[FAIL]", err && err.stack ? err.stack : err);
    process.exit(1);
  }
}

main();
