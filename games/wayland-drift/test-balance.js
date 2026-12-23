#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const GAME_DIR = __dirname;
const META_PATH = path.join(GAME_DIR, "game.json");
const VERBOSE = process.argv.includes("--verbose") || process.argv.includes("-v");

const T0 = Date.now();

// =============================================================================
// 1. MODULE LOADER (game.json topological order, QML pragma/import stripped)
// =============================================================================
function stripQmlDirectives(src) {
  return src
    .split(/\r?\n/)
    .filter((line) => !/^\s*\.(pragma|import)\s+/.test(line))
    .join("\n");
}

function loadModulesFromGameJson() {
  const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
  assert(Array.isArray(meta.modules) && meta.modules.length === 6, "Expected 6 modules in game.json");

  const blocks = [];
  const sources = {};
  for (const mod of meta.modules) {
    const src = fs.readFileSync(path.join(GAME_DIR, mod.file), "utf8");
    sources[mod.file] = src;
    const body = stripQmlDirectives(src);
    const deps = (mod.deps || []).join(", ");
    const expPairs = (mod.exports || []).map((e) => `${e}: ${e}`).join(", ");
    blocks.push(
      `const ${mod.name} = (function(${deps}) {\n${body}\nreturn { ${expPairs} };\n})(${deps});`
    );
  }
  const modNames = meta.modules.map((m) => m.name).join(", ");
  const scriptCode = `"use strict";\n${blocks.join("\n\n")}\nreturn { ${modNames} };`;

  const factory = new Function(
    "Math", "Number", "String", "Boolean", "Array", "Object", "JSON",
    "isFinite", "isNaN", "parseInt", "parseFloat", "console",
    scriptCode
  );
  const loaded = factory(
    Math, Number, String, Boolean, Array, Object, JSON,
    isFinite, isNaN, parseInt, parseFloat, console
  );

  for (const mod of meta.modules) {
    assert(loaded[mod.name], `Module ${mod.name} failed to load`);
    for (const exp of mod.exports) {
      assert(loaded[mod.name][exp] !== undefined, `Module ${mod.name} missing export "${exp}"`);
    }
  }
  return { loaded, meta, sources };
}

// =============================================================================
// 2. STATIC HYGIENE CHECK
// =============================================================================
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\r\n]*/g, "");
}

function testHygiene(sources) {
  const issues = [];
  for (const [file, raw] of Object.entries(sources)) {
    const code = stripComments(raw);
    if (/\bctx\s*\.\s*ellipse\b/.test(code)) {
      issues.push(`${file}: forbidden ctx.ellipse`);
    }
    if (/\bctx\s*\.\s*roundRect\b/.test(code)) {
      issues.push(`${file}: forbidden ctx.roundRect`);
    }
    if (/\bMath\s*\.\s*random\s*\(/.test(code)) {
      issues.push(`${file}: forbidden Math.random()`);
    }
    const hexMatch = code.match(/["']#[0-9a-fA-F]{3,8}["']/g);
    if (hexMatch) {
      issues.push(`${file}: hardcoded hex color ${hexMatch.join(", ")}`);
    }
    const rgbMatch = code.match(/["']rgba?\s*\(/gi);
    if (rgbMatch) {
      issues.push(`${file}: hardcoded rgb/rgba color ${rgbMatch.join(", ")}`);
    }
  }
  assert.strictEqual(issues.length, 0, `Hygiene violations:\n  ${issues.join("\n  ")}`);
  console.log("[PASS] Static Hygiene: zero ctx.ellipse/roundRect, zero #hex/rgb/rgba, zero Math.random().");
}

// =============================================================================
// 3. STRICT MOCK CANVAS CONTEXT & RENDER MATRIX
// =============================================================================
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

  function checkNum(v, name) {
    if (typeof v !== "number" || !isFinite(v)) {
      throw new Error(`Invalid numeric argument ${name}: ${v}`);
    }
  }

  const ctx = {
    get fillStyle() { return _fillStyle; },
    set fillStyle(v) {
      if (!isValidColorString(v)) throw new Error(`Invalid fillStyle: ${JSON.stringify(v)}`);
      _fillStyle = v;
    },
    get strokeStyle() { return _strokeStyle; },
    set strokeStyle(v) {
      if (!isValidColorString(v)) throw new Error(`Invalid strokeStyle: ${JSON.stringify(v)}`);
      _strokeStyle = v;
    },
    get globalAlpha() { return _globalAlpha; },
    set globalAlpha(v) {
      checkNum(v, "globalAlpha");
      _globalAlpha = v;
    },
    get lineWidth() { return _lineWidth; },
    set lineWidth(v) {
      checkNum(v, "lineWidth");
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
      stack.push({ _fillStyle, _strokeStyle, _globalAlpha, _lineWidth, _font, _textAlign, _textBaseline });
    },
    restore() {
      assert(stack.length > 0, "ctx.restore() underflow");
      const top = stack.pop();
      _fillStyle = top._fillStyle;
      _strokeStyle = top._strokeStyle;
      _globalAlpha = top._globalAlpha;
      _lineWidth = top._lineWidth;
      _font = top._font;
      _textAlign = top._textAlign;
      _textBaseline = top._textBaseline;
    },
    scale(sx, sy) { checkNum(sx, "sx"); checkNum(sy, "sy"); },
    translate(x, y) { checkNum(x, "tx"); checkNum(y, "ty"); },
    rotate(a) { checkNum(a, "angle"); },
    beginPath() {},
    closePath() {},
    clip() {},
    rect(x, y, w, h) { checkNum(x, "x"); checkNum(y, "y"); checkNum(w, "w"); checkNum(h, "h"); },
    moveTo(x, y) { checkNum(x, "x"); checkNum(y, "y"); },
    lineTo(x, y) { checkNum(x, "x"); checkNum(y, "y"); },
    arc(x, y, r, a0, a1) {
      checkNum(x, "x"); checkNum(y, "y"); checkNum(r, "r"); checkNum(a0, "a0"); checkNum(a1, "a1");
      if (r < 0) throw new Error(`Negative arc radius: ${r}`);
    },
    fill() { drawOps++; },
    stroke() { drawOps++; },
    fillRect(x, y, w, h) { checkNum(x, "x"); checkNum(y, "y"); checkNum(w, "w"); checkNum(h, "h"); drawOps++; },
    strokeRect(x, y, w, h) { checkNum(x, "x"); checkNum(y, "y"); checkNum(w, "w"); checkNum(h, "h"); drawOps++; },
    fillText(txt, x, y) {
      if (txt === undefined || txt === null) throw new Error("fillText undefined/null");
      checkNum(x, "x"); checkNum(y, "y");
      drawOps++;
    },
    ellipse() { throw new Error("FORBIDDEN: ctx.ellipse called!"); },
    roundRect() { throw new Error("FORBIDDEN: ctx.roundRect called!"); },
    getDrawOps() { return drawOps; },
    getStackDepth() { return stack.length; }
  };
  return ctx;
}

function testRenderMatrix(mods) {
  const { Game, Mechanics, Sectors, Asteroids, Ship, Bosses } = mods;
  const { darkPal, lightPal } = makeMockPalettes();
  const palettes = [
    { name: "dark", pal: darkPal },
    { name: "light", pal: lightPal }
  ];
  const viewports = [
    { name: "4:3", w: 640, h: 480 },
    { name: "16:9", w: 960, h: 540 }
  ];

  let renderCount = 0;
  function checkRender(state, label) {
    for (const p of palettes) {
      for (const vp of viewports) {
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, vp.w, vp.h, state, p.pal);
        assert(ctx.getDrawOps() > 10, `Too few drawOps on ${label} (${p.name} ${vp.name})`);
        assert.strictEqual(ctx.getStackDepth(), 0, `Unbalanced save/restore on ${label} (${p.name} ${vp.name})`);
        renderCount++;
      }
    }
  }

  // 1. Attract mode + Safe-Ring Aura + ThemeToast
  const st = Game.createGame({ manualMode: false, seed: 10101 });
  Game.setThemeName(st, "tokyo-night", false);
  Game.setThemeName(st, "catppuccin-latte", true);
  checkRender(st, "Attract+SafeRing+ThemeToast");

  // 2. Drop-In / Manual Play + Warp Trail + Shield + Overclock + LV2/LV3 + Powerups + Bullets
  Game.triggerDropIn(st);
  st.ship.weaponLv = 3;
  st.ship.shieldTimer = 8.0;
  st.ship.powerKind = "rail";
  st.ship.powerTimer = 6.0;
  st.overclocked = true;
  st.combo = 18;
  st.comboTimer = 3.0;
  Game.setInput(st, "thrust", true);
  Game.setInput(st, "fire", true);
  Game.setInput(st, "warp", true);
  Game.stepGame(st, 1 / 60);
  Game.stepGame(st, 1 / 60);
  Mechanics.spawnPowerup(st, 120, 120, "upgrade");
  Mechanics.spawnPowerup(st, 180, 120, "shield");
  checkRender(st, "DropIn+WarpTrail+LV3+Rail+Shield");

  // 3. All 4 Vector Sectors + Hazards + Volatile Chain Blasts + Mines + Hunters
  for (let secIdx = 0; secIdx < 4; secIdx++) {
    const s = Game.createGame({ manualMode: true, seed: 20200 + secIdx, initialStage: secIdx });
    s.safeRingTimer = 0.8;
    // Advance time past initial hazard delays so Ion Arcs / Gravity Pulses spawn & fire
    for (let k = 0; k < 280; k++) {
      s.ship.invuln = 2.0; // keep alive for matrix snapshots
      Game.stepGame(s, 1 / 60);
      if (secIdx === 1 || secIdx === 3) {
        if (s.sector.ionArcs.length > 0 && s.sector.ionArcs[0].state === "warn") {
          checkRender(s, `Sector${secIdx + 1}_IonWarn`);
        }
        if (s.sector.ionArcs.length > 0 && s.sector.ionArcs[0].state === "fire") {
          checkRender(s, `Sector${secIdx + 1}_IonFire`);
          break;
        }
      } else if (secIdx === 2) {
        if (s.sector.gravity.phase === "idle" && s.sector.gravity.chargeFrac > 0.2) {
          checkRender(s, "Sector3_GravCharge");
        }
        if (s.sector.gravity.phase === "active" && s.sector.gravity.strength > 0.3) {
          checkRender(s, "Sector3_GravActive");
          break;
        }
      }
    }
    // Also exercise volatile chain blasts, cracked armored rocks, mines, hunters
    s.pendingBlasts.push({ x: 240, y: 128, r: 46, timer: 0.25, maxTimer: 0.48, chainDepth: 0, label: "CHAIN NOVA!" });
    s.mines.push({
      x: 160, y: 120, vx: 0, vy: 0, angle: 0.3, rotSpd: 1, r: 7.5, triggerR: 42, blastR: 30,
      hp: 1, maxHp: 1, hurtTimer: 0, grazeCd: 0, armed: true, detonateTimer: 0.3, detonateDuration: 0.65,
      life: 10, phase: 0, colorKey: "brightMagenta"
    });
    if (s.rocks.length > 0) {
      s.rocks[0].kind = "armored";
      s.rocks[0].maxHp = 2;
      s.rocks[0].hp = 1;
    }
    checkRender(s, `Sector${secIdx + 1}_Entities`);
  }

  // 4. All 4 Vector Bosses (Waves 3, 6, 9, 12) including beams (warn & active) and Phase 2
  const bossWaves = [3, 6, 9, 12];
  for (const bw of bossWaves) {
    const bs = Game.createGame({ manualMode: true, seed: 30300 + bw });
    bs.wave = bw;
    bs.sectorIdx = Mechanics.getSectorIdx(bw);
    Asteroids.spawnWaveEntities(bs, bw);
    Bosses.spawnBoss(bs, bw);
    bs.bossWarningTimer = 1.2;
    checkRender(bs, `BossW${bw}_EntryWarning`);

    // Step past entry and trigger Phase 2 + beams
    for (let k = 0; k < 120; k++) {
      bs.ship.invuln = 2.0;
      Game.stepGame(bs, 1 / 60);
    }
    if (bs.boss) {
      bs.boss.hp = Math.floor(bs.boss.maxHp * 0.45);
      for (let k = 0; k < 150; k++) {
        bs.ship.invuln = 2.0;
        Game.stepGame(bs, 1 / 60);
        if (bs.boss && bs.boss.beams && bs.boss.beams.length > 0) {
          checkRender(bs, `BossW${bw}_Phase2_${bs.boss.beams[0].state}`);
          if (bs.boss.beams[0].state === "active") break;
        }
      }
      checkRender(bs, `BossW${bw}_Phase2`);
    }
  }

  // 5. GameOver state
  const go = Game.createGame({ manualMode: true, seed: 40404 });
  go.lives = 1;
  go.ship.invuln = 0;
  Mechanics.applyShipDamage(go, "rock");
  assert.strictEqual(go.phase, "gameover");
  checkRender(go, "GameOver");

  console.log(`[PASS] Render Matrix: ${renderCount} strict Canvas2D renders across dark/light × 4:3/16:9 × all states/sectors/bosses.`);
}

// =============================================================================
// 4. INVARIANT CHECKER
// =============================================================================
function checkInvariants(state, Mechanics, contextLabel) {
  const sh = state.ship;
  assert(sh && isFinite(sh.x) && isFinite(sh.y) && isFinite(sh.vx) && isFinite(sh.vy) && isFinite(sh.angle),
    `[${contextLabel}] NaN/Inf ship state`);
  assert(isFinite(state.score) && isFinite(state.time), `[${contextLabel}] NaN/Inf score/time`);

  // Caps
  const bal = Mechanics.BALANCE;
  assert(state.particles.length <= bal.maxParticles, `[${contextLabel}] particle cap exceeded: ${state.particles.length}`);
  assert(state.shockwaves.length <= bal.maxShockwaves, `[${contextLabel}] shockwave cap exceeded: ${state.shockwaves.length}`);
  assert(state.popups.length <= bal.maxPopups, `[${contextLabel}] popup cap exceeded: ${state.popups.length}`);
  assert(state.telegraphs.length <= bal.maxTelegraphs, `[${contextLabel}] telegraph cap exceeded: ${state.telegraphs.length}`);
  assert(state.mines.length <= 4, `[${contextLabel}] mine cap exceeded: ${state.mines.length}`);
  assert(state.hunters.length <= 2, `[${contextLabel}] hunter cap exceeded: ${state.hunters.length}`);

  const sec = Mechanics.getSectorIdx(state.wave);
  const loop = Mechanics.getLoopCount(state.wave);
  const maxBullets = Math.max(bal.enemyBulletMax[sec], bal.bossBulletMax[sec]) + Math.min(4, loop * 2);
  assert(state.ufoBullets.length <= maxBullets,
    `[${contextLabel}] enemy bullet cap exceeded: ${state.ufoBullets.length} > ${maxBullets}`);

  for (let i = 0; i < state.rocks.length; i++) {
    const r = state.rocks[i];
    assert(isFinite(r.x) && isFinite(r.y) && isFinite(r.vx) && isFinite(r.vy), `[${contextLabel}] NaN rock`);
  }
  for (let i = 0; i < state.hunters.length; i++) {
    const h = state.hunters[i];
    assert(isFinite(h.x) && isFinite(h.y) && isFinite(h.vx) && isFinite(h.vy), `[${contextLabel}] NaN hunter`);
  }
  for (let i = 0; i < state.ufoBullets.length; i++) {
    const eb = state.ufoBullets[i];
    assert(isFinite(eb.x) && isFinite(eb.y) && isFinite(eb.vx) && isFinite(eb.vy), `[${contextLabel}] NaN enemy bullet`);
  }
  if (state.boss) {
    const b = state.boss;
    assert(isFinite(b.x) && isFinite(b.y) && isFinite(b.hp), `[${contextLabel}] NaN boss`);
  }
}

function checkSpawnRing(state, Mechanics, contextLabel) {
  const sh = state.ship;
  const safeR = Mechanics.BALANCE.safeSpawnRadius;
  for (let i = 0; i < state.rocks.length; i++) {
    const rk = state.rocks[i];
    const d = Mechanics.wrapDist(sh.x, sh.y, rk.x, rk.y);
    assert(d >= safeR - 0.5, `[${contextLabel}] Spawn-ring violation: rock dist ${d.toFixed(1)} < ${safeR}`);
  }
}

// =============================================================================
// 5. DETERMINISM & CLEAN RESET CHECK
// =============================================================================
function testDeterminismAndReset(mods) {
  const { Game, Mechanics } = mods;

  function runScripted(state) {
    for (let f = 0; f < 600; f++) {
      Game.setInput(state, "left", (f % 90) < 25);
      Game.setInput(state, "right", (f % 90) >= 40 && (f % 90) < 62);
      Game.setInput(state, "thrust", (f % 45) < 20);
      Game.setInput(state, "brake", (f % 90) >= 75);
      Game.setInput(state, "fire", (f % 10) < 6);
      if (f === 180 || f === 420) Game.setInput(state, "warp", true);
      Game.stepGame(state, 1 / 60);
      checkInvariants(state, Mechanics, "Determinism");
    }
    return {
      score: state.score,
      wave: state.wave,
      lives: state.lives,
      shipX: Math.round(state.ship.x * 1e6),
      shipY: Math.round(state.ship.y * 1e6),
      shipVx: Math.round(state.ship.vx * 1e6),
      shipVy: Math.round(state.ship.vy * 1e6),
      shipAng: Math.round(state.ship.angle * 1e6),
      rockCount: state.rocks.length,
      rockSig: state.rocks.map((r) => `${r.kind}:${r.tier}:${Math.round(r.x * 1e3)},${Math.round(r.y * 1e3)}`).join("|")
    };
  }

  const a = Game.createGame({ manualMode: true, seed: 987654 });
  const b = Game.createGame({ manualMode: true, seed: 987654 });
  checkSpawnRing(a, Mechanics, "InitA");
  const resA = runScripted(a);
  const resB = runScripted(b);
  assert.deepStrictEqual(resA, resB, "Determinism failure: identical seed + inputs diverged!");

  // Clean restartGame() should reproduce identical replay
  Game.restartGame(a);
  Game.clearInputs(a);
  assert.strictEqual(a.score, 0, "restartGame did not reset score");
  assert.strictEqual(a.wave, 1, "restartGame did not reset wave");
  assert.strictEqual(a.lives, 3, "restartGame did not reset lives");
  assert.strictEqual(a.time, 0, "restartGame did not reset time");
  checkSpawnRing(a, Mechanics, "RestartA");
  const resRestart = runScripted(a);
  assert.deepStrictEqual(resA, resRestart, "restartGame() replay diverged from fresh createGame()!");

  console.log(`[PASS] Determinism & Reset: identical seed+inputs and clean restartGame() matched bit-for-bit (score=${resA.score}, wave=${resA.wave}, rocks=${resA.rockCount}).`);
}

// =============================================================================
// 6. AUTO-AI ATTRACT MODE CHECK (5x 60s)
// =============================================================================
function testAttractAi(mods) {
  const { Game, Mechanics } = mods;
  const seeds = [11101, 22202, 33303, 44404, 55505];
  let totalScore = 0;
  let totalWaves = 0;
  let totalWarps = 0;
  let survived = 0;
  let bossReached = 0;

  for (const seed of seeds) {
    const st = Game.createGame({ manualMode: false, seed });
    checkSpawnRing(st, Mechanics, `Attract-${seed}`);
    let maxWave = 1;
    let maxScore = 0;
    let died = false;
    let prevWave = st.wave;

    for (let f = 0; f < 3600; f++) {
      Game.stepGame(st, 1 / 60);
      if (st.wave !== prevWave) {
        checkSpawnRing(st, Mechanics, `Attract-${seed}-W${st.wave}`);
        prevWave = st.wave;
      }
      if (st.wave > maxWave) maxWave = st.wave;
      if (st.score > maxScore) maxScore = st.score;
      if (st.phase === "gameover") died = true;
      if ((f % 15) === 0) checkInvariants(st, Mechanics, `Attract-${seed}`);
    }
    if (!died) survived++;
    if (maxWave >= 3) bossReached++;
    totalScore += maxScore;
    totalWaves += maxWave;
    totalWarps += (st.telemetry ? st.telemetry.warpsUsed : 0);
  }

  const avgScore = Math.round(totalScore / seeds.length);
  const avgWave = (totalWaves / seeds.length).toFixed(1);
  const avgWarps = (totalWarps / seeds.length).toFixed(1);
  assert(avgScore >= 1500, `Attract AI avg score too low: ${avgScore}`);
  assert(survived >= 3, `Attract AI survival too low: ${survived}/5`);
  console.log(`[PASS] Auto-AI Attract (5×60s): avgScore=${avgScore}, avgMaxWave=${avgWave}, bossReached=${bossReached}/5, survived=${survived}/5, avgWarps=${avgWarps}`);
}

// =============================================================================
// 7. HUMAN-LATENCY ZERO-G PILOT SIMULATOR (Observable Entities + Game.setInput)
// =============================================================================
function wrapNormAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), cx, cy };
}

const PILOT_PROFILES = {
  casual: {
    name: "Casual (~220ms)",
    latencySec: 0.22,
    aimJitter: 0.16,
    leadFactor: 0.42,
    fireCone: 0.34,
    bulletLookahead: 0.35,
    bulletMissPad: 11.5,
    rockLookahead: 0.55,
    warpTimeWindow: 0.20,
    powerupRange: 85,
    useBrake: false,
    maxCruiseSpd: 130,
    smartPriority: false,
    beamMargin: 10,
    orbitBossDist: 105
  },
  solid: {
    name: "Solid Arcade (~120ms)",
    latencySec: 0.12,
    aimJitter: 0.06,
    leadFactor: 0.82,
    fireCone: 0.25,
    bulletLookahead: 0.48,
    bulletMissPad: 12.8,
    rockLookahead: 0.80,
    warpTimeWindow: 0.23,
    powerupRange: 130,
    useBrake: true,
    maxCruiseSpd: 94,
    smartPriority: true,
    beamMargin: 18,
    orbitBossDist: 130
  },
  ace: {
    name: "Ace (~70ms)",
    latencySec: 0.07,
    aimJitter: 0.015,
    leadFactor: 0.98,
    fireCone: 0.24,
    bulletLookahead: 0.45,
    bulletMissPad: 12.2,
    rockLookahead: 0.80,
    warpTimeWindow: 0.24,
    powerupRange: 155,
    useBrake: true,
    maxCruiseSpd: 92,
    smartPriority: true,
    beamMargin: 20,
    orbitBossDist: 132,
    evadeCommitSec: 0.22
  }
};

function createHumanPilot(profile, seed, mods) {
  const { Mechanics, Sectors, Bosses } = mods;
  const rng = Mechanics.makeRng((seed * 7919 + 1337) >>> 0);
  const ARENA_W = Mechanics.ARENA_W;
  const ARENA_H = Mechanics.ARENA_H;

  let accum = profile.latencySec;
  let desiredAimAngle = -Math.PI * 0.5;
  let wantThrust = false;
  let wantBrake = false;
  let wantFire = false;
  let wantWarp = false;
  let evadeCommitTimer = 0;
  let committedEscAngle = 0;

  // Score a candidate direction/point for safety (observable hazards only)
  function evalPointSafety(state, px, py, dangers) {
    let minClr = 999;
    for (let i = 0; i < state.rocks.length; i++) {
      const rk = state.rocks[i];
      const clr = Mechanics.wrapDist(px, py, rk.x, rk.y) - rk.r - 8;
      if (clr < minClr) minClr = clr;
    }
    if (state.boss && state.boss.hp > 0) {
      const clr = Mechanics.wrapDist(px, py, state.boss.x, state.boss.y) - state.boss.r - 16;
      if (clr < minClr) minClr = clr;
    }
    for (let i = 0; i < state.hunters.length; i++) {
      const h = state.hunters[i];
      const clr = Mechanics.wrapDist(px, py, h.x, h.y) - h.r - 10;
      if (clr < minClr) minClr = clr;
    }
    for (let i = 0; i < state.mines.length; i++) {
      const m = state.mines[i];
      const mr = m.armed ? (m.blastR + 10) : (m.r + 16);
      const clr = Mechanics.wrapDist(px, py, m.x, m.y) - mr;
      if (clr < minClr) minClr = clr;
    }
    for (let i = 0; i < state.ufoBullets.length; i++) {
      const eb = state.ufoBullets[i];
      const clr = Mechanics.wrapDist(px, py, eb.x + eb.vx * 0.15, eb.y + eb.vy * 0.15) - 14;
      if (clr < minClr) minClr = clr;
    }
    for (let i = 0; i < dangers.length; i++) {
      const dz = dangers[i];
      const info = segDist(px, py, dz.x1, dz.y1, dz.x2, dz.y2);
      const clr = info.dist - (dz.halfW || 7) - 10;
      if (clr < minClr) minClr = clr;
    }
    return minClr;
  }

  function pickSafeEscapeAngle(state, awayAng, dangers) {
    const sh = state.ship;
    const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, Math.PI];
    let bestAng = awayAng;
    let bestScore = -1e9;
    for (let i = 0; i < offsets.length; i++) {
      const a = wrapNormAngle(awayAng + offsets[i]);
      const px = Mechanics.wrapX(sh.x + Math.cos(a) * 52);
      const py = Mechanics.wrapY(sh.y + Math.sin(a) * 52);
      const clr = evalPointSafety(state, px, py, dangers);
      const alignBonus = Math.cos(offsets[i]) * 8;
      const turnPenalty = Math.abs(wrapNormAngle(a - sh.angle)) * 6;
      const sc = clr + alignBonus - turnPenalty;
      if (sc > bestScore) {
        bestScore = sc;
        bestAng = a;
      }
    }
    return bestAng;
  }

  function decide(state) {
    const sh = state.ship;
    wantThrust = false;
    wantBrake = false;
    wantFire = false;
    wantWarp = false;

    const shipSpd = Math.hypot(sh.vx, sh.vy);
    const dangers = Sectors.getSectorHazardZones(state).concat(Bosses.getBossDangerZones(state));

    // 1. Imminent beam check (Ion Arcs & Boss Lasers)
    for (let i = 0; i < dangers.length; i++) {
      const dz = dangers[i];
      const info = segDist(sh.x, sh.y, dz.x1, dz.y1, dz.x2, dz.y2);
      const safeLine = (dz.halfW || 7) + profile.beamMargin;
      if (info.dist < safeLine) {
        let escX = sh.x - info.cx;
        let escY = sh.y - info.cy;
        if (escX * escX + escY * escY < 1) {
          escX = -(dz.y2 - dz.y1);
          escY = (dz.x2 - dz.x1);
        }
        const escAng = pickSafeEscapeAngle(state, Math.atan2(escY, escX), dangers);
        desiredAimAngle = escAng;
        wantThrust = true;
        if (dz.urgent && sh.warpCd <= 0 && sh.invuln <= 0.1 && info.dist < (dz.halfW || 7) + 12) {
          wantWarp = true;
        }
        return;
      }
    }

    // 2. Predictive collision check (only genuinely threatening bullets/rocks/mines/boss/hunters)
    let mostUrgentT = 999;
    let urgentAwayAng = null;
    let urgentKind = "";
    let urgentCanShoot = false;
    let urgentTarget = null;

    // 2a. Enemy bullets on collision trajectory
    for (let i = 0; i < state.ufoBullets.length; i++) {
      const eb = state.ufoBullets[i];
      const dx = Mechanics.wrapDelta(eb.x, sh.x, ARENA_W);
      const dy = Mechanics.wrapDelta(eb.y, sh.y, ARENA_H);
      const rvx = eb.vx - sh.vx;
      const rvy = eb.vy - sh.vy;
      const rSpdSq = rvx * rvx + rvy * rvy;
      if (rSpdSq < 1) continue;
      const tClose = Mechanics.clamp((dx * rvx + dy * rvy) / rSpdSq, 0, profile.bulletLookahead);
      const missX = dx - rvx * tClose;
      const missY = dy - rvy * tClose;
      const missDist = Math.hypot(missX, missY);
      if (missDist < profile.bulletMissPad && tClose < mostUrgentT) {
        mostUrgentT = tClose;
        urgentKind = "bullet";
        urgentCanShoot = false;
        const bLen = Math.sqrt(rSpdSq);
        let px = -rvy / bLen;
        let py = rvx / bLen;
        if (px * missX + py * missY < 0) { px = -px; py = -py; }
        urgentAwayAng = Math.atan2(py, px);
      }
    }

    // 2b. Boss body proximity / collision trajectory
    if (state.boss && state.boss.hp > 0) {
      const b = state.boss;
      const dx = Mechanics.wrapDelta(b.x, sh.x, ARENA_W);
      const dy = Mechanics.wrapDelta(b.y, sh.y, ARENA_H);
      const d = Math.hypot(dx, dy);
      const rvx = (b.vx || 0) - sh.vx;
      const rvy = (b.vy || 0) - sh.vy;
      const rSpdSq = rvx * rvx + rvy * rvy;
      const tClose = rSpdSq > 1 ? Mechanics.clamp((dx * rvx + dy * rvy) / rSpdSq, 0, 0.9) : 0;
      const missDist = Math.hypot(dx - rvx * tClose, dy - rvy * tClose);
      const safeR = b.r + Mechanics.SHIP_HIT_R + 20;
      if (d < safeR || missDist < safeR - 6) {
        const effT = d < b.r + 18 ? 0.08 : Math.min(0.45, tClose);
        if (effT < mostUrgentT) {
          mostUrgentT = effT;
          urgentKind = "boss_body";
          urgentCanShoot = false;
          urgentAwayAng = Math.atan2(dy, dx);
        }
      }
    }

    // 2c. Armed mines
    for (let i = 0; i < state.mines.length; i++) {
      const m = state.mines[i];
      const dx = Mechanics.wrapDelta(m.x, sh.x, ARENA_W);
      const dy = Mechanics.wrapDelta(m.y, sh.y, ARENA_H);
      const d = Math.hypot(dx, dy);
      const dangerR = m.armed ? (m.blastR + 18) : (m.r + 22);
      if (d < dangerR) {
        const effT = m.armed ? Math.min(m.detonateTimer, 0.35) : 0.45;
        if (effT < mostUrgentT) {
          mostUrgentT = effT;
          urgentKind = "mine";
          urgentCanShoot = !m.armed;
          urgentAwayAng = Math.atan2(dy, dx);
        }
      }
    }

    // 2d. Rocks on collision trajectory
    for (let i = 0; i < state.rocks.length; i++) {
      const rk = state.rocks[i];
      const dx = Mechanics.wrapDelta(rk.x, sh.x, ARENA_W);
      const dy = Mechanics.wrapDelta(rk.y, sh.y, ARENA_H);
      const d = Math.hypot(dx, dy);
      const rvx = rk.vx - sh.vx;
      const rvy = rk.vy - sh.vy;
      const rSpdSq = rvx * rvx + rvy * rvy;
      const tClose = rSpdSq > 1 ? Mechanics.clamp((dx * rvx + dy * rvy) / rSpdSq, 0, profile.rockLookahead) : 0;
      const missDist = Math.hypot(dx - rvx * tClose, dy - rvy * tClose);
      const hitPad = rk.r + Mechanics.SHIP_HIT_R + 10;
      if (missDist < hitPad || d < hitPad) {
        const effT = d < rk.r + 14 ? 0.12 : tClose;
        if (effT < mostUrgentT) {
          mostUrgentT = effT;
          urgentKind = "rock";
          urgentAwayAng = Math.atan2(dy, dx);
          // Can we shoot it before it reaches us?
          const angToRock = Math.atan2(-dy, -dx);
          const turnNeeded = Math.abs(wrapNormAngle(angToRock - sh.angle));
          urgentCanShoot = (turnNeeded < 0.75 && effT > 0.20 && rk.hp <= 1);
          urgentTarget = { x: rk.x, y: rk.y, vx: rk.vx, vy: rk.vy, dx: -dx, dy: -dy, d };
        }
      }
    }

    // 2e. Hunters body collision
    for (let i = 0; i < state.hunters.length; i++) {
      const h = state.hunters[i];
      const dx = Mechanics.wrapDelta(h.x, sh.x, ARENA_W);
      const dy = Mechanics.wrapDelta(h.y, sh.y, ARENA_H);
      const d = Math.hypot(dx, dy);
      if (d < h.r + 24) {
        const effT = 0.25;
        if (effT < mostUrgentT) {
          mostUrgentT = effT;
          urgentKind = "hunter";
          urgentCanShoot = false;
          urgentAwayAng = Math.atan2(dy, dx);
        }
      }
    }

    // Handle urgent threat!
    if (mostUrgentT < 999) {
      if (urgentCanShoot && urgentTarget) {
        const leadT = Math.min(0.4, (urgentTarget.d / 340) * profile.leadFactor);
        desiredAimAngle = Math.atan2(
          urgentTarget.dy + (urgentTarget.vy - sh.vy * 0.22) * leadT,
          urgentTarget.dx + (urgentTarget.vx - sh.vx * 0.22) * leadT
        );
        wantFire = true;
        if (profile.useBrake && shipSpd > 55) wantBrake = true;
        return;
      }

      let escAng;
      if (profile.evadeCommitSec && evadeCommitTimer > 0) {
        const testX = Mechanics.wrapX(sh.x + Math.cos(committedEscAngle) * 48);
        const testY = Mechanics.wrapY(sh.y + Math.sin(committedEscAngle) * 48);
        if (evalPointSafety(state, testX, testY, dangers) > 10) {
          escAng = committedEscAngle;
        } else {
          escAng = pickSafeEscapeAngle(state, urgentAwayAng, dangers);
          committedEscAngle = escAng;
          evadeCommitTimer = profile.evadeCommitSec;
        }
      } else {
        escAng = pickSafeEscapeAngle(state, urgentAwayAng, dangers);
        if (profile.evadeCommitSec) {
          committedEscAngle = escAng;
          evadeCommitTimer = profile.evadeCommitSec;
        }
      }
      desiredAimAngle = escAng;
      if (mostUrgentT <= profile.warpTimeWindow && sh.warpCd <= 0 && sh.invuln <= 0.1) {
        wantWarp = true;
        wantThrust = false;
      } else {
        wantThrust = true;
        if (profile.useBrake && shipSpd > 115 && Math.abs(wrapNormAngle(escAng - sh.angle)) > 1.2) {
          wantBrake = true;
        }
      }
      // Opportunistic fire if boss/hunter is right in front of nose while dodging
      if (state.boss && state.boss.hp > 0) {
        const bdx = Mechanics.wrapDelta(sh.x, state.boss.x, ARENA_W);
        const bdy = Mechanics.wrapDelta(sh.y, state.boss.y, ARENA_H);
        if (Math.abs(wrapNormAngle(Math.atan2(bdy, bdx) - sh.angle)) < 0.28) wantFire = true;
      }
      return;
    }

    // 3. Pick best shooting target
    let bestTarget = null;
    let bestScore = -1e9;
    const addCandidate = (x, y, vx, vy, r, prio) => {
      const dx = Mechanics.wrapDelta(sh.x, x, ARENA_W);
      const dy = Mechanics.wrapDelta(sh.y, y, ARENA_H);
      const d = Math.hypot(dx, dy);
      const sc = prio - d;
      if (sc > bestScore) {
        bestScore = sc;
        bestTarget = { x, y, vx: vx || 0, vy: vy || 0, r: r || 10, dx, dy, d };
      }
    };

    for (let i = 0; i < state.hunters.length; i++) {
      const h = state.hunters[i];
      addCandidate(h.x, h.y, h.vx, h.vy, h.r, profile.smartPriority ? 155 : 45);
    }

    if (state.boss && state.boss.hp > 0 && state.boss.entryTimer <= 0.25) {
      const b = state.boss;
      let hasParts = false;
      for (let i = 0; i < b.parts.length; i++) {
        const pt = b.parts[i];
        if (pt.hp > 0 && !pt.destroyed) {
          hasParts = true;
          const partPrio = profile.smartPriority
            ? (b.kind === "carrier" ? 150 : 120)
            : 40;
          addCandidate(pt.x, pt.y, pt.vx, pt.vy, pt.r, partPrio);
        }
      }
      const corePrio = profile.smartPriority ? (hasParts && b.kind === "carrier" ? 70 : 112) : 50;
      addCandidate(b.x, b.y, b.vx, b.vy, b.r, corePrio);
    }

    for (let i = 0; i < state.mines.length; i++) {
      const m = state.mines[i];
      addCandidate(m.x, m.y, m.vx, m.vy, m.r, profile.smartPriority ? (m.armed ? 130 : 65) : 25);
    }

    for (let i = 0; i < state.rocks.length; i++) {
      const rk = state.rocks[i];
      let prio = 0;
      if (profile.smartPriority) {
        if (rk.kind === "volatile") prio = 55;
        else if (rk.kind === "crystal") prio = 38;
        else if (rk.tier === 1) prio = 18;
      }
      const dx = Mechanics.wrapDelta(sh.x, rk.x, ARENA_W);
      const dy = Mechanics.wrapDelta(sh.y, rk.y, ARENA_H);
      const d = Math.hypot(dx, dy);
      if (d < 85) prio += 110;
      addCandidate(rk.x, rk.y, rk.vx, rk.vy, rk.r, prio);
    }

    // 4. Safe nearby powerup pickup
    let pickupTarget = null;
    if (evalPointSafety(state, sh.x, sh.y, dangers) > 34) {
      let bestPuD = profile.powerupRange;
      for (let i = 0; i < state.powerups.length; i++) {
        const pu = state.powerups[i];
        const d = Mechanics.wrapDist(sh.x, sh.y, pu.x, pu.y);
        const bonus = (pu.kind === "upgrade" || pu.kind === "shield") ? 45 : 0;
        if (d - bonus < bestPuD && evalPointSafety(state, pu.x, pu.y, dangers) > 22) {
          bestPuD = d - bonus;
          pickupTarget = pu;
        }
      }
    }

    if (pickupTarget) {
      const pdx = Mechanics.wrapDelta(sh.x, pickupTarget.x, ARENA_W);
      const pdy = Mechanics.wrapDelta(sh.y, pickupTarget.y, ARENA_H);
      desiredAimAngle = Math.atan2(pdy, pdx);
      wantThrust = shipSpd < profile.maxCruiseSpd + 15;
      if (bestTarget && Math.abs(wrapNormAngle(Math.atan2(bestTarget.dy, bestTarget.dx) - sh.angle)) < 0.25) {
        wantFire = true;
      }
      return;
    }

    // 5. Aim, fire, and maintain crisp Zero-G engagement positioning
    if (bestTarget) {
      const bulletSpd = (sh.powerKind === "rail" && sh.powerTimer > 0) ? 480 : 340;
      const leadT = Math.min(0.65, (bestTarget.d / bulletSpd) * profile.leadFactor);
      const aimX = bestTarget.dx + (bestTarget.vx - sh.vx * 0.22) * leadT;
      const aimY = bestTarget.dy + (bestTarget.vy - sh.vy * 0.22) * leadT;
      const jitter = (rng.next() - 0.5) * 2 * profile.aimJitter;
      desiredAimAngle = wrapNormAngle(Math.atan2(aimY, aimX) + jitter);

      const aimErr = Math.abs(wrapNormAngle(desiredAimAngle - sh.angle));
      if (aimErr < profile.fireCone && bestTarget.d < 290) {
        wantFire = true;
      }

      if (profile.useBrake && shipSpd > profile.maxCruiseSpd) {
        wantBrake = true;
      } else if (state.boss && state.boss.hp > 0) {
        if (bestTarget.d > profile.orbitBossDist + 48 && shipSpd < profile.maxCruiseSpd * 0.85 && aimErr < 0.7) {
          wantThrust = true;
        } else if (profile.useBrake && shipSpd > 55 && bestTarget.d < profile.orbitBossDist) {
          wantBrake = true;
        }
      } else {
        if (bestTarget.d > 155 && shipSpd < profile.maxCruiseSpd * 0.85 && aimErr < 0.65) {
          wantThrust = true;
        }
      }
    }
  }

  return function stepPilot(state, dt) {
    if (evadeCommitTimer > 0) evadeCommitTimer = Math.max(0, evadeCommitTimer - dt);
    accum += dt;
    if (accum >= profile.latencySec) {
      accum -= profile.latencySec;
      decide(state);
    }

    const sh = state.ship;
    const diff = wrapNormAngle(desiredAimAngle - sh.angle);
    const deadzone = 0.05;
    mods.Game.setInput(state, "left", diff < -deadzone);
    mods.Game.setInput(state, "right", diff > deadzone);
    mods.Game.setInput(state, "thrust", wantThrust && Math.abs(diff) < 0.85);
    mods.Game.setInput(state, "brake", wantBrake);
    mods.Game.setInput(state, "fire", wantFire && Math.abs(diff) < profile.fireCone + 0.14);
    if (wantWarp) {
      mods.Game.setInput(state, "warp", true);
      wantWarp = false;
    }
  };
}

// =============================================================================
// 8. 3-TIER 12-WAVE (4-SECTOR) CAMPAIGN BENCHMARK (10 seeds × 3 profiles)
// =============================================================================
function runCampaignBenchmark(mods) {
  const { Game, Mechanics } = mods;
  const seeds = [1001, 2002, 3003, 4004, 5005, 6006, 7007, 8008, 9009, 10010];
  const DT = 1 / 60;
  const MAX_SIM_SEC = 340;
  const MAX_STEPS = Math.round(MAX_SIM_SEC / DT);

  const summary = {};
  const allBossTimes = [[], [], [], []];

  for (const tierKey of ["casual", "solid", "ace"]) {
    const profile = PILOT_PROFILES[tierKey];
    const stats = {
      runs: seeds.length,
      earlyHitRuns: 0,
      reachedBoss1: 0,
      clearedS1: 0,
      clearedS2: 0,
      clearedS3: 0,
      clearedS4: 0,
      totalScore: 0,
      totalMaxCombo: 0,
      rankAorBetter: 0,
      totalHits: 0,
      totalWarps: 0,
      maxEnemyBullets: 0,
      maxParticles: 0,
      hitCauses: {},
      endWeaponLvSum: 0,
      maxWaveSum: 0
    };

    for (const seed of seeds) {
      const st = Game.createGame({ manualMode: true, seed });
      const pilot = createHumanPilot(profile, seed, mods);
      checkSpawnRing(st, Mechanics, `${tierKey}-${seed}-W1`);

      let prevWave = st.wave;
      let maxWaveReached = 1;
      let clearedCampaign = false;

      for (let f = 0; f < MAX_STEPS; f++) {
        pilot(st, DT);
        Game.stepGame(st, DT);

        if (st.wave !== prevWave) {
          if (st.wave > maxWaveReached) maxWaveReached = st.wave;
          if (st.wave > 12) {
            clearedCampaign = true;
            break;
          }
          checkSpawnRing(st, Mechanics, `${tierKey}-${seed}-W${st.wave}`);
          prevWave = st.wave;
        }
        if ((f % 30) === 0) checkInvariants(st, Mechanics, `${tierKey}-${seed}`);
        if (st.phase === "gameover") break;
      }

      const tel = st.telemetry;
      if (tel.earlyHits > 0) stats.earlyHitRuns++;
      if (maxWaveReached >= 3) stats.reachedBoss1++;
      if (maxWaveReached >= 4) stats.clearedS1++;
      if (maxWaveReached >= 7) stats.clearedS2++;
      if (maxWaveReached >= 10) stats.clearedS3++;
      if (clearedCampaign || maxWaveReached >= 13) stats.clearedS4++;
      stats.totalScore += st.score;
      stats.totalMaxCombo += st.maxCombo || 0;
      const bestGrade = Mechanics.getRankInfo(st.maxCombo || 0).grade;
      if (bestGrade === "A" || bestGrade === "S" || bestGrade === "S+") stats.rankAorBetter++;
      stats.totalHits += tel.hitsTaken;
      stats.totalWarps += tel.warpsUsed;
      stats.endWeaponLvSum += st.ship.weaponLv;
      stats.maxWaveSum += Math.min(13, maxWaveReached);
      if (tel.maxEnemyBullets > stats.maxEnemyBullets) stats.maxEnemyBullets = tel.maxEnemyBullets;
      if (tel.maxParticles > stats.maxParticles) stats.maxParticles = tel.maxParticles;

      for (const [k, v] of Object.entries(tel.hitCauses || {})) {
        stats.hitCauses[k] = (stats.hitCauses[k] || 0) + v;
      }
      if (tel.bossClearTimes) {
        for (let bi = 0; bi < Math.min(4, tel.bossClearTimes.length); bi++) {
          allBossTimes[bi].push(tel.bossClearTimes[bi]);
        }
      }
    }

    summary[tierKey] = stats;
  }

  console.log("\n=== 3-TIER 12-WAVE CAMPAIGN BENCHMARK (10 seeds × 3 profiles) ===");
  console.log("Tier              | <15sHit | Boss1 |  S1   |  S2   |  S3   |  S4   | AvgW | LV  | A/S+ | Warps | Hits | AvgScore");
  console.log("------------------|---------|-------|-------|-------|-------|-------|------|-----|------|-------|------|---------");
  for (const tierKey of ["casual", "solid", "ace"]) {
    const s = summary[tierKey];
    const pct = (n) => `${Math.round((n / s.runs) * 100)}%`.padStart(4);
    console.log(
      `${PILOT_PROFILES[tierKey].name.padEnd(17)} | ${pct(s.earlyHitRuns)}    | ${pct(s.reachedBoss1)}  | ${pct(s.clearedS1)}  | ${pct(s.clearedS2)}  | ${pct(s.clearedS3)}  | ${pct(s.clearedS4)}  | ${(s.maxWaveSum / s.runs).toFixed(1).padStart(4)} | ${(s.endWeaponLvSum / s.runs).toFixed(1)} | ${pct(s.rankAorBetter)} | ${(s.totalWarps / s.runs).toFixed(1).padStart(5)} | ${(s.totalHits / s.runs).toFixed(1).padStart(4)} | ${Math.round(s.totalScore / s.runs)}`
    );
    if (VERBOSE || true) {
      const causes = Object.entries(s.hitCauses).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(", ");
      console.log(`   hitCauses: ${causes || "none"} | maxEnemyBullets=${s.maxEnemyBullets}, maxParticles=${s.maxParticles}`);
    }
  }

  console.log("\n=== CAMPAIGN BOSS CLEAR TIMES (Campaign Observed) ===");
  const bNames = ["W3 X11 Monolith", "W6 Cron Singularity", "W9 Swarm Carrier", "W12 Omarchy Core Nexus"];
  for (let i = 0; i < 4; i++) {
    const arr = allBossTimes[i];
    if (arr.length === 0) {
      console.log(`  ${bNames[i]}: no KOs recorded`);
    } else {
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      console.log(`  ${bNames[i].padEnd(23)}: n=${String(arr.length).padStart(2)}, avg=${avg.toFixed(1)}s (min=${min.toFixed(1)}s, max=${max.toFixed(1)}s)`);
    }
  }

  return summary;
}

// =============================================================================
// 9. STANDALONE BOSS ENCOUNTERS (Waves 3, 6, 9, 12)
// =============================================================================
function runStandaloneBossBenchmarks(mods) {
  const { Game, Mechanics, Asteroids, Bosses } = mods;
  const DT = 1 / 60;
  const MAX_STEPS = Math.round(90 / DT);
  const seeds = [7101, 7202, 7303, 7404, 7505];
  const encounters = [
    { wave: 3,  name: "X11 Monolith",       weaponLv: 1 },
    { wave: 6,  name: "Cron Singularity",   weaponLv: 2 },
    { wave: 9,  name: "Swarm Carrier",      weaponLv: 2 },
    { wave: 12, name: "Omarchy Core Nexus", weaponLv: 3 }
  ];

  console.log("\n=== STANDALONE BOSS ENCOUNTERS (5 seeds × Solid & Ace) ===");
  console.log("Boss                    | LV | Solid KO% | Solid Time | Ace KO% | Ace Time | Causes");
  console.log("------------------------|----|-----------|------------|---------|----------|-------");

  const results = [];
  for (const enc of encounters) {
    const row = { ...enc, solidKO: 0, solidTimes: [], aceKO: 0, aceTimes: [], causes: {} };
    for (const tierKey of ["solid", "ace"]) {
      const profile = PILOT_PROFILES[tierKey];
      for (const seed of seeds) {
        const st = Game.createGame({ manualMode: true, seed: seed + enc.wave * 31 });
        st.wave = enc.wave;
        st.sectorIdx = Mechanics.getSectorIdx(enc.wave);
        st.ship.weaponLv = enc.weaponLv;
        st.lives = 3;
        st.safeRingTimer = 1.6;
        Asteroids.spawnWaveEntities(st, enc.wave);
        Bosses.spawnBoss(st, enc.wave);
        const pilot = createHumanPilot(profile, seed + enc.wave, mods);

        let koTime = null;
        for (let f = 0; f < MAX_STEPS; f++) {
          pilot(st, DT);
          Game.stepGame(st, DT);
          if (!st.boss && st.telemetry.bossClearTimes.length > 0) {
            koTime = st.telemetry.bossClearTimes[0];
            break;
          }
          if (st.phase === "gameover") break;
        }

        if (koTime !== null) {
          if (tierKey === "solid") { row.solidKO++; row.solidTimes.push(koTime); }
          else { row.aceKO++; row.aceTimes.push(koTime); }
        }
        for (const [k, v] of Object.entries(st.telemetry.hitCauses || {})) {
          row.causes[k] = (row.causes[k] || 0) + v;
        }
      }
    }

    const avgT = (arr) => arr.length ? `${(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)}s` : "  N/A";
    const causesStr = Object.entries(row.causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(", ");
    console.log(
      `W${String(enc.wave).padEnd(2)} ${enc.name.padEnd(19)} | ${enc.weaponLv}  | ${String(Math.round((row.solidKO / seeds.length) * 100) + "%").padStart(9)} | ${avgT(row.solidTimes).padStart(10)} | ${String(Math.round((row.aceKO / seeds.length) * 100) + "%").padStart(7)} | ${avgT(row.aceTimes).padStart(8)} | ${causesStr || "none"}`
    );
    results.push(row);
  }
  return results;
}

// =============================================================================
// 10. TARGET BALANCE ASSERTIONS
// =============================================================================
function assertBalanceTargets(summary, bossResults) {
  const c = summary.casual;
  const s = summary.solid;
  const a = summary.ace;

  const pct = (n, d) => (n / d) * 100;

  // Casual targets
  assert(pct(c.earlyHitRuns, c.runs) <= 15, `Casual <15s hit too high: ${pct(c.earlyHitRuns, c.runs)}% > 15%`);
  assert(pct(c.reachedBoss1, c.runs) >= 75, `Casual Boss 1 reach too low: ${pct(c.reachedBoss1, c.runs)}% < 75%`);
  const cS1 = pct(c.clearedS1, c.runs);
  assert(cS1 >= 45 && cS1 <= 80, `Casual S1 clear out of sweet spot (45-80%): ${cS1}%`);

  // Solid Arcade targets
  const sS1 = pct(s.clearedS1, s.runs);
  const sS2 = pct(s.clearedS2, s.runs);
  const sS3 = pct(s.clearedS3, s.runs);
  const sS4 = pct(s.clearedS4, s.runs);
  assert(sS1 >= 90, `Solid S1 clear too low: ${sS1}% < 90%`);
  assert(sS2 >= 75, `Solid S2 clear too low: ${sS2}% < 75%`);
  assert(sS3 >= 60 && sS3 <= 95, `Solid S3 clear out of range (60-95%): ${sS3}%`);
  assert(sS4 >= 45 && sS4 <= 85, `Solid S4 clear out of range (45-85%): ${sS4}%`);

  // Ace targets
  const aS4 = pct(a.clearedS4, a.runs);
  assert(aS4 >= 85, `Ace 12-wave clear too low: ${aS4}% < 85%`);
  assert.strictEqual(a.earlyHitRuns, 0, `Ace had <15s hits: ${a.earlyHitRuns}`);
  assert(pct(a.rankAorBetter, a.runs) >= 80, `Ace A/S/S+ rank rate too low: ${pct(a.rankAorBetter, a.runs)}%`);

  // Boss KO time sweet spot (14-32s across all 4 bosses)
  for (const br of bossResults) {
    const combined = br.solidTimes.concat(br.aceTimes);
    assert(combined.length >= 6, `Boss ${br.name} too few KOs: ${combined.length}/10`);
    const avg = combined.reduce((x, y) => x + y, 0) / combined.length;
    assert(avg >= 14.0 && avg <= 32.0, `Boss ${br.name} avg KO time ${avg.toFixed(1)}s outside 14-32s sweet spot!`);
  }
}

// =============================================================================
// MAIN RUNNER
// =============================================================================
function main() {
  const { loaded, sources } = loadModulesFromGameJson();
  testHygiene(sources);
  testRenderMatrix(loaded);
  testDeterminismAndReset(loaded);
  testAttractAi(loaded);

  const summary = runCampaignBenchmark(loaded);
  const bossResults = runStandaloneBossBenchmarks(loaded);

  assertBalanceTargets(summary, bossResults);

  const elapsed = ((Date.now() - T0) / 1000).toFixed(2);
  console.log(`\nALL BALANCE, CONTRACT & RENDER TESTS PASSED. (${elapsed}s)`);
}

main();
