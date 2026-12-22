#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const GAME_DIR = __dirname;
const META_PATH = path.join(GAME_DIR, "game.json");
const VERBOSE = process.argv.includes("--verbose") || process.argv.includes("-v");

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

  // Compile in an isolated strict function scope (native V8 JIT speed, no Node globals exposed)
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
      assert(
        loaded[mod.name][exp] !== undefined,
        `Module ${mod.name} missing export "${exp}"`
      );
    }
  }
  return { loaded, meta, sources };
}

// =============================================================================
// 2. STATIC HYGIENE CHECKS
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
  console.log("[PASS] Hygiene check: zero ctx.ellipse/roundRect, zero #hex/rgb/rgba, zero Math.random() across all 6 engine modules.");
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

function isValidStyle(v) {
  if (v && typeof v === "object" && v.__isGradient) return true;
  return isValidColorString(v);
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
      if (!isValidStyle(v)) throw new Error(`Invalid/empty fillStyle: ${JSON.stringify(v)}`);
      _fillStyle = v;
    },
    get strokeStyle() { return _strokeStyle; },
    set strokeStyle(v) {
      if (!isValidStyle(v)) throw new Error(`Invalid/empty strokeStyle: ${JSON.stringify(v)}`);
      _strokeStyle = v;
    },
    get globalAlpha() { return _globalAlpha; },
    set globalAlpha(v) {
      if (typeof v !== "number" || !isFinite(v)) throw new Error(`Invalid globalAlpha: ${v}`);
      _globalAlpha = v;
    },
    get lineWidth() { return _lineWidth; },
    set lineWidth(v) {
      if (typeof v !== "number" || !isFinite(v)) throw new Error(`Invalid lineWidth: ${v}`);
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

    createLinearGradient(x0, y0, x1, y1) {
      if (!isFinite(x0) || !isFinite(y0) || !isFinite(x1) || !isFinite(y1)) {
        throw new Error(`Invalid createLinearGradient(${x0}, ${y0}, ${x1}, ${y1})`);
      }
      return {
        __isGradient: true,
        stops: [],
        addColorStop(offset, color) {
          if (typeof offset !== "number" || !isFinite(offset) || offset < 0 || offset > 1) {
            throw new Error(`Invalid gradient stop offset: ${offset}`);
          }
          if (!isValidColorString(color)) {
            throw new Error(`Invalid gradient stop color: ${JSON.stringify(color)}`);
          }
          this.stops.push([offset, color]);
        }
      };
    },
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
    get() { throw new Error("FORBIDDEN Canvas2D API accessed: ctx.ellipse"); }
  });
  Object.defineProperty(ctx, "roundRect", {
    enumerable: true,
    get() { throw new Error("FORBIDDEN Canvas2D API accessed: ctx.roundRect"); }
  });

  return ctx;
}

function testRenderMatrix(Game, Bosses) {
  const { darkPal, lightPal } = makeMockPalettes();
  const sizes = [
    { name: "4:3", w: 640, h: 480 },
    { name: "16:9", w: 1040, h: 584 }
  ];
  const palettes = [
    { name: "dark", pal: darkPal },
    { name: "light", pal: lightPal }
  ];

  for (const pInfo of palettes) {
    for (const sInfo of sizes) {
      for (let sec = 0; sec < 4; sec++) {
        // Attract mode + Theme toast
        const state = Game.createGame({ manualMode: false, initialStage: sec, seed: 4201 + sec });
        Game.setThemeName(state, "initial-theme", false);
        Game.setThemeName(state, pInfo.name === "dark" ? "tokyo-night" : "catppuccin-latte", true);

        for (let f = 0; f < 45; f++) Game.stepGame(state, 1 / 60);
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);
        assert(ctx.getDrawOps() > 80, `Expected drawOps > 80 for attract ${pInfo.name}/${sInfo.name}/sec${sec}`);

        // Drop-in / Play mode + Wingman + Overclock + Dash
        Game.triggerDropIn(state);
        state.ship.weaponLv = Math.min(3, sec + 1);
        state.ship.wingman = true;
        state.overclocked = true;
        Game.setInput(state, "right", true);
        Game.setInput(state, "fire", true);
        Game.setInput(state, "dash", true);
        for (let f = 0; f < 10; f++) Game.stepGame(state, 1 / 60);
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);

        // Boss wave (Wave 3, 6, 9, 12) with active boss + beams
        const bossWave = (sec + 1) * 3;
        state.wave = bossWave;
        Bosses.spawnBoss(state, bossWave);
        state.bossWarningTimer = 1.0;
        for (let f = 0; f < 75; f++) Game.stepGame(state, 1 / 60);
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);

        // GameOver screen
        state.phase = "gameover";
        state.phaseTimer = 0.6;
        Game.renderGame(ctx, sInfo.w, sInfo.h, state, pInfo.pal);
      }
    }
  }
  console.log("[PASS] Render matrix: dark & light palettes x 4:3 & 16:9 x Attract/Play/Boss/GameOver/ThemeToast across all 4 sectors.");
}

// =============================================================================
// 4. STATE INVARIANT CHECKER
// =============================================================================
function checkInvariants(state, Mechanics, contextLabel) {
  const sh = state.ship;
  assert(isFinite(state.time) && state.time >= 0, `${contextLabel}: invalid time ${state.time}`);
  assert(isFinite(state.score) && state.score >= 0, `${contextLabel}: invalid score ${state.score}`);
  assert(isFinite(sh.x) && isFinite(sh.y) && isFinite(sh.vx), `${contextLabel}: NaN ship coords`);
  assert(sh.x >= 0 && sh.x <= Mechanics.PLAY_W, `${contextLabel}: ship out of bounds ${sh.x}`);
  assert(isFinite(state.bunkerIntegrity) && state.bunkerIntegrity >= 0 && state.bunkerIntegrity <= 1.0001,
    `${contextLabel}: invalid bunkerIntegrity ${state.bunkerIntegrity}`);
  assert(state.particles.length <= Mechanics.BALANCE.maxParticles,
    `${contextLabel}: particle cap exceeded (${state.particles.length})`);
  assert(state.shockwaves.length <= Mechanics.BALANCE.maxShockwaves,
    `${contextLabel}: shockwave cap exceeded (${state.shockwaves.length})`);
  assert(state.popups.length <= Mechanics.BALANCE.maxPopups,
    `${contextLabel}: popup cap exceeded (${state.popups.length})`);
  assert(state.telegraphs.length <= Mechanics.BALANCE.maxTelegraphs,
    `${contextLabel}: telegraph cap exceeded (${state.telegraphs.length})`);

  const sec = Mechanics.getSectorIdx(state.wave);
  const loop = Mechanics.getLoopCount(state.wave);
  const maxBulletsCap = Math.max(Mechanics.BALANCE.enemyBulletMax[sec], Mechanics.BALANCE.bossBulletMax[sec]) + Math.min(4, loop * 2);
  assert(state.enemyBullets.length <= maxBulletsCap,
    `${contextLabel}: enemy bullet cap exceeded (${state.enemyBullets.length} > ${maxBulletsCap})`);

  for (let i = 0; i < state.enemyBullets.length; i++) {
    const eb = state.enemyBullets[i];
    assert(isFinite(eb.x) && isFinite(eb.y) && isFinite(eb.vx) && isFinite(eb.vy), `${contextLabel}: NaN enemy bullet`);
  }
  if (state.boss) {
    assert(isFinite(state.boss.x) && isFinite(state.boss.y) && isFinite(state.boss.hp), `${contextLabel}: NaN boss`);
  }
}

// =============================================================================
// 5. DETERMINISM & RESET CHECK
// =============================================================================
function testDeterminism(Game, Mechanics) {
  function runScripted(seed) {
    const st = Game.createGame({ manualMode: true, seed });
    for (let f = 0; f < 30 * 60; f++) {
      const cycle = Math.floor(f / 45) % 4;
      Game.setInput(st, "left", cycle === 0 || cycle === 3);
      Game.setInput(st, "right", cycle === 1);
      Game.setInput(st, "fire", f % 2 === 0);
      if (f % 180 === 90) Game.setInput(st, "dash", true);
      Game.stepGame(st, 1 / 60);
      if (f % 30 === 0) checkInvariants(st, Mechanics, "determinism");
    }
    return {
      score: st.score,
      wave: st.wave,
      bunkerIntegrity: st.bunkerIntegrity,
      shipX: Math.round(st.ship.x * 1000) / 1000,
      lives: st.lives,
      grazeCount: st.grazeCount
    };
  }

  const a = runScripted(987654);
  const b = runScripted(987654);
  assert.deepStrictEqual(a, b, `Determinism mismatch:\n  A=${JSON.stringify(a)}\n  B=${JSON.stringify(b)}`);

  // Also test clean restartGame()
  const st = Game.createGame({ manualMode: true, seed: 55555 });
  for (let f = 0; f < 10 * 60; f++) {
    Game.setInput(st, "fire", true);
    Game.stepGame(st, 1 / 60);
  }
  Game.restartGame(st);
  assert.strictEqual(st.score, 0, "restartGame did not reset score");
  assert.strictEqual(st.wave, 1, "restartGame did not reset wave");
  assert.strictEqual(st.lives, 3, "restartGame did not reset lives");
  assert.strictEqual(st.bunkerIntegrity, 1.0, "restartGame did not reset bunkerIntegrity");
  console.log(`[PASS] Determinism & clean reset: seed 987654 -> score=${a.score}, wave=${a.wave}, bunker=${(a.bunkerIntegrity * 100).toFixed(0)}%.`);
}

// =============================================================================
// 6. ATTRACT MODE AI CHECK
// =============================================================================
function testAttractAI(Game, Mechanics) {
  const seeds = [101, 202, 303, 404, 505];
  let totalScore = 0;
  let totalWaves = 0;
  let survivedCount = 0;

  for (const seed of seeds) {
    const st = Game.createGame({ manualMode: false, seed });
    let diedOnce = false;
    for (let f = 0; f < 60 * 60; f++) {
      Game.stepGame(st, 1 / 60);
      if (st.phase === "gameover") diedOnce = true;
      if (f % 30 === 0) checkInvariants(st, Mechanics, `attract-${seed}`);
    }
    totalScore += st.score;
    totalWaves += st.wave;
    if (!diedOnce) survivedCount++;
  }
  const avgScore = Math.round(totalScore / seeds.length);
  const avgWave = (totalWaves / seeds.length).toFixed(1);
  assert(avgScore >= 1500, `Attract AI avgScore too low: ${avgScore}`);
  assert(survivedCount >= 3, `Attract AI survived only ${survivedCount}/${seeds.length} 60s runs`);
  console.log(`[PASS] Attract AI (5x 60s): avgScore=${avgScore}, avgWave=${avgWave}, survived=${survivedCount}/${seeds.length}.`);
}

// =============================================================================
// 7. 3-TIER HUMAN-LATENCY AGENT (Pure observable state + Game.setInput ONLY)
// =============================================================================
const PROFILES = {
  casual: {
    name: "Casual (~220ms)",
    reactionSec: 0.22,
    aimJitter: 15,
    aimDeadzone: 10,
    dodgeMargin: 22,
    lookaheadSec: 0.42,
    dashThreshold: 14,
    dashProactive: false,
    powerupRange: 85,
    powerupMinY: 165,
    fireDuty: 0.88,
    beamMargin: 20,
    targetPriority: 0.5,
    grazeSeek: false
  },
  solid: {
    name: "Solid Arcade (~120ms)",
    reactionSec: 0.12,
    aimJitter: 6,
    aimDeadzone: 5,
    dodgeMargin: 28,
    lookaheadSec: 0.65,
    dashThreshold: 20,
    dashProactive: true,
    powerupRange: 175,
    powerupMinY: 130,
    fireDuty: 0.97,
    beamMargin: 26,
    targetPriority: 1.0,
    grazeSeek: false
  },
  ace: {
    name: "Ace (~70ms)",
    reactionSec: 0.07,
    aimJitter: 1.5,
    aimDeadzone: 3,
    dodgeMargin: 32,
    lookaheadSec: 0.80,
    dashThreshold: 24,
    dashProactive: true,
    powerupRange: 250,
    powerupMinY: 110,
    fireDuty: 1.0,
    beamMargin: 30,
    targetPriority: 1.4,
    grazeSeek: true
  }
};

function createHumanAgent(profile, agentSeed, Mechanics) {
  const rng = Mechanics.makeRng(agentSeed ^ 0x51A7BEEF);
  let decisionTimer = 0;
  let heldLeft = false;
  let heldRight = false;
  let heldFire = true;
  let pendingDash = false;
  let jitterOffset = 0;

  function buildThreatSnapshot(state, prof) {
    const sh = state.ship;
    const beams = [];
    if (state.boss && state.boss.beams) {
      for (let i = 0; i < state.boss.beams.length; i++) {
        const bm = state.boss.beams[i];
        beams.push({
          x: bm.x,
          halfW: bm.halfW,
          active: bm.state === "fire",
          soon: bm.state === "fire" || bm.timer < 0.35,
          weight: bm.state === "fire" ? 460 : (bm.timer < 0.35 ? 320 : 180)
        });
      }
    }
    if (state.activeBeams) {
      for (let i = 0; i < state.activeBeams.length; i++) {
        const bm = state.activeBeams[i];
        beams.push({
          x: bm.x,
          halfW: bm.halfW || 18,
          active: !!bm.active,
          soon: !!bm.active,
          weight: bm.active ? 340 : 150
        });
      }
    }

    const bullets = [];
    for (let i = 0; i < state.enemyBullets.length; i++) {
      const eb = state.enemyBullets[i];
      if (eb.y > sh.y + 10 || eb.y < 60) continue;
      const vy = Math.max(40, eb.vy || 100);
      const tHit = (sh.y - eb.y) / vy;
      if (tHit < -0.05 || tHit > prof.lookaheadSec) continue;
      bullets.push({
        predX: eb.x + eb.vx * Math.max(0, tHit),
        tHit: Math.max(0, tHit),
        urgency: 1 / Math.max(0.10, tHit + 0.08)
      });
    }

    const divers = [];
    for (let i = 0; i < state.invaders.length; i++) {
      const iv = state.invaders[i];
      if (!iv.alive || !iv.diving) continue;
      if (iv.y < 130 || iv.y > sh.y + 16) continue;
      divers.push({
        x: iv.x,
        dy: Math.max(1, sh.y - iv.y)
      });
    }
    return { beams, bullets, divers };
  }

  const _evalOut = { hazard: 0, lethalNow: false };

  // Evaluate lane hazard score at candidate X over upcoming lookahead (zero-alloc)
  function laneHazard(snap, cx, prof, fromX) {
    let hazard = 0;
    let lethalNow = false;

    if (cx < 24 || cx > Mechanics.PLAY_W - 24) hazard += 45;

    for (let i = 0; i < snap.beams.length; i++) {
      const bm = snap.beams[i];
      const dx = Math.abs(cx - bm.x);
      const zone = bm.halfW + prof.beamMargin * 0.65;
      if (dx < zone) {
        hazard += bm.weight * (1 - dx / zone + 0.4);
        if (dx < bm.halfW + 8 && bm.soon) lethalNow = true;
      }
      // Humans don't walk straight through an active/imminent vertical laser beam!
      if (fromX !== undefined && bm.soon) {
        const curSide = fromX - bm.x;
        const candSide = cx - bm.x;
        if (Math.abs(curSide) > bm.halfW + 4 && curSide * candSide < 0) {
          hazard += 600;
        }
      }
    }

    for (let i = 0; i < snap.bullets.length; i++) {
      const b = snap.bullets[i];
      const dx = Math.abs(cx - b.predX);
      if (dx < prof.dodgeMargin) {
        hazard += b.urgency * (prof.dodgeMargin - dx) * 1.45;
        if (b.tHit < 0.26 && dx < prof.dashThreshold) lethalNow = true;
      }
    }

    for (let i = 0; i < snap.divers.length; i++) {
      const d = snap.divers[i];
      const dx = Math.abs(cx - d.x);
      const dMargin = prof.dodgeMargin + 15;
      if (dx < dMargin) {
        hazard += (190 / (d.dy + 12)) * (dMargin - dx) * 1.25;
        if (d.dy < 62 && dx < 26) lethalNow = true;
      }
    }

    _evalOut.hazard = hazard;
    _evalOut.lethalNow = lethalNow;
    return _evalOut;
  }

  function pickTargetX(state, snap, prof) {
    const sh = state.ship;
    // 1. High-value powerups (upgrades / wingman / repair / weapons)
    let bestPu = null;
    let bestPuScore = -1e9;
    for (let i = 0; i < state.powerups.length; i++) {
      const pu = state.powerups[i];
      if (pu.y < prof.powerupMinY || pu.y > sh.y + 6) continue;
      const dist = Math.abs(pu.x - sh.x);
      if (dist > prof.powerupRange) continue;
      let val = 80;
      if (pu.kind === "upgrade" && sh.weaponLv < 3) val = 240;
      else if (pu.kind === "wingman" && !sh.wingman) val = 210;
      else if (pu.kind === "repair" && state.bunkerIntegrity < 0.72) val = 170;
      else if (pu.kind === "spread" || pu.kind === "rapid" || pu.kind === "laser") val = 150;
      const sc = val + pu.y * 0.5 - dist * 0.9;
      if (sc > bestPuScore) {
        bestPuScore = sc;
        bestPu = pu;
      }
    }
    if (bestPu) {
      const puCheck = laneHazard(snap, bestPu.x, prof);
      if (puCheck.hazard < 90) return bestPu.x;
    }

    // 2. Priority combat targets: beaming commander > diving invader > boss part/core > formation invader
    let bestX = Mechanics.PLAY_W * 0.5;
    let bestScore = -1e9;

    for (let i = 0; i < state.invaders.length; i++) {
      const iv = state.invaders[i];
      if (!iv.alive || iv.x < 8 || iv.x > Mechanics.PLAY_W - 8) continue;
      let sc = iv.y * 1.0 - Math.abs(iv.x - sh.x) * 0.35;
      if (iv.beaming) sc += 320 * prof.targetPriority;
      else if (iv.diving) sc += 200 * prof.targetPriority;
      else if (iv.kind === "commander") sc += 65 * prof.targetPriority;
      else if (iv.kind === "clock") sc += 35 * prof.targetPriority;
      if (sc > bestScore) {
        bestScore = sc;
        bestX = iv.x;
      }
    }

    if (state.boss && state.boss.hp > 0) {
      const b = state.boss;
      let bossBestX = b.x;
      let bossBestScore = (b.kind === "carrier" ? 190 : 230) - Math.abs(b.x - sh.x) * 0.25;
      for (let i = 0; i < b.parts.length; i++) {
        const p = b.parts[i];
        if (!p.alive) continue;
        const px = b.x + p.dx;
        const pBonus = (b.kind === "carrier" ? 280 : 250) * prof.targetPriority;
        const psc = pBonus - Math.abs(px - sh.x) * 0.3;
        if (psc > bossBestScore) {
          bossBestScore = psc;
          bossBestX = px;
        }
      }
      if (bossBestScore > bestScore) {
        bestScore = bossBestScore;
        bestX = bossBestX;
      }
    }

    return bestX;
  }

  return function act(state, dt, Game) {
    decisionTimer -= dt;
    if (decisionTimer <= 0) {
      decisionTimer = profile.reactionSec * (0.85 + rng.next() * 0.30);
      jitterOffset = (rng.next() * 2 - 1) * profile.aimJitter;
      const sh = state.ship;
      const snap = buildThreatSnapshot(state, profile);
      const curEvalObj = laneHazard(snap, sh.x, profile);
      const curHazard = curEvalObj.hazard;
      const curLethal = curEvalObj.lethalNow;
      const desiredTarget = Mechanics.clamp(pickTargetX(state, snap, profile) + jitterOffset, 22, Mechanics.PLAY_W - 22);

      let chosenX = desiredTarget;
      pendingDash = false;

      if (curHazard > 14 || laneHazard(snap, desiredTarget, profile, sh.x).hazard > 30) {
        const maxReach = Mechanics.BALANCE.playerSpeed * Math.max(0.24, profile.reactionSec * 2.1);
        const step = profile.name.startsWith("Casual") ? 18 : 12;
        let bestLaneX = sh.x;
        let bestLaneCost = 1e9;
        for (let cx = 24; cx <= Mechanics.PLAY_W - 24; cx += step) {
          const distFromShip = Math.abs(cx - sh.x);
          if (distFromShip > maxReach + 40) continue;
          const ev = laneHazard(snap, cx, profile, sh.x);
          const aimCost = Math.abs(cx - desiredTarget) * 0.26;
          const moveCost = distFromShip * 0.14;
          const grazeBonus = (profile.grazeSeek && ev.hazard > 4 && ev.hazard < 22 && !ev.lethalNow) ? -8 : 0;
          const totalCost = ev.hazard + aimCost + moveCost + grazeBonus;
          if (totalCost < bestLaneCost) {
            bestLaneCost = totalCost;
            bestLaneX = cx;
          }
        }
        chosenX = bestLaneX;

        if (curLethal && sh.dashCd <= 0) {
          pendingDash = true;
        } else if (profile.dashProactive && curHazard > 125 && sh.dashCd <= 0) {
          pendingDash = true;
        }
      }

      const dx = chosenX - sh.x;
      if (Math.abs(dx) <= profile.aimDeadzone) {
        heldLeft = false;
        heldRight = false;
      } else {
        heldLeft = dx < 0;
        heldRight = dx > 0;
      }
      heldFire = rng.next() < profile.fireDuty;
    }

    Game.setInput(state, "left", heldLeft);
    Game.setInput(state, "right", heldRight);
    Game.setInput(state, "fire", heldFire);
    if (pendingDash) {
      Game.setInput(state, "dash", true);
      pendingDash = false;
    }
  };
}

// =============================================================================
// 8. 3-TIER CAMPAIGN BENCHMARK (30 full 12-wave runs: 10 seeds x 3 profiles)
// =============================================================================
function runCampaignBenchmark(Game, Mechanics) {
  const seeds = [1001, 2002, 3003, 4004, 5005, 6006, 7007, 8008, 9009, 10010];
  const profileKeys = ["casual", "solid", "ace"];
  const results = {};

  for (const key of profileKeys) {
    const prof = PROFILES[key];
    const runs = [];
    const aggCauses = {};

    for (const seed of seeds) {
      const st = Game.createGame({ manualMode: true, seed });
      const act = createHumanAgent(prof, seed + key.length * 997, Mechanics);
      const dt = 1 / 60;
      const maxFrames = 360 * 60; // 6 min safety cap
      let peakWeaponLv = 1;
      let lv2Time = null;
      let lv3Time = null;
      let integritySum = 0;
      let integritySamples = 0;
      let maxBullets = 0;
      let maxParticles = 0;

      for (let f = 0; f < maxFrames; f++) {
        act(st, dt, Game);
        Game.stepGame(st, dt);

        if (st.ship.weaponLv > peakWeaponLv) {
          peakWeaponLv = st.ship.weaponLv;
          if (peakWeaponLv >= 2 && lv2Time === null) lv2Time = st.time;
          if (peakWeaponLv >= 3 && lv3Time === null) lv3Time = st.time;
        }
        if (f % 30 === 0) {
          checkInvariants(st, Mechanics, `${key}-${seed}`);
          integritySum += st.bunkerIntegrity;
          integritySamples++;
        }
        if (st.enemyBullets.length > maxBullets) maxBullets = st.enemyBullets.length;
        if (st.particles.length > maxParticles) maxParticles = st.particles.length;

        // Campaign complete (cleared Wave 12 -> entered Wave 13) or Game Over
        if (st.wave >= 13 || st.phase === "gameover") break;
      }

      const causes = st.telemetry.hitCauses || {};
      for (const [c, n] of Object.entries(causes)) {
        aggCauses[c] = (aggCauses[c] || 0) + n;
      }

      runs.push({
        seed,
        wave: st.wave,
        reachedBoss1: st.wave >= 3,
        clearedS1: st.wave >= 4,
        clearedS2: st.wave >= 7,
        clearedS3: st.wave >= 10,
        clearedS4: st.wave >= 13,
        earlyHit: st.telemetry.earlyHits > 0,
        hitsTaken: st.telemetry.hitsTaken,
        wmBlocks: st.telemetry.wingmanBlocks || 0,
        score: st.score,
        maxCombo: st.maxCombo || 0,
        rank: Mechanics.getRankInfo(st.maxCombo || 0).grade,
        time: st.time,
        peakWeaponLv,
        lv2Time,
        lv3Time,
        avgBunker: integritySamples > 0 ? integritySum / integritySamples : 1,
        bossClearTimes: st.telemetry.bossClearTimes || [],
        maxBullets,
        maxParticles,
        graze: st.grazeCount || 0
      });
    }

    const n = runs.length;
    const pct = (fn) => Math.round((runs.filter(fn).length / n) * 100);
    const avg = (fn) => runs.reduce((a, r) => a + fn(r), 0) / n;
    const ranksHigh = pct((r) => r.rank === "A" || r.rank === "S" || r.rank === "S+");

    const summary = {
      name: prof.name,
      earlyHitPct: pct((r) => r.earlyHit),
      reachBoss1Pct: pct((r) => r.reachedBoss1),
      s1Pct: pct((r) => r.clearedS1),
      s2Pct: pct((r) => r.clearedS2),
      s3Pct: pct((r) => r.clearedS3),
      s4Pct: pct((r) => r.clearedS4),
      avgWave: avg((r) => Math.min(12, r.wave)),
      avgHits: avg((r) => r.hitsTaken),
      avgScore: Math.round(avg((r) => r.score)),
      avgCombo: Math.round(avg((r) => r.maxCombo)),
      highRankPct: ranksHigh,
      avgBunkerPct: Math.round(avg((r) => r.avgBunker) * 100),
      avgGraze: Math.round(avg((r) => r.graze)),
      maxBullets: Math.max(...runs.map((r) => r.maxBullets)),
      maxParticles: Math.max(...runs.map((r) => r.maxParticles)),
      causes: aggCauses,
      runs
    };
    results[key] = summary;
  }

  console.log("\n=== 3-TIER HUMAN-LATENCY CAMPAIGN BENCHMARK (10 seeds x 3 profiles = 30 runs) ===");
  console.log(
    "Profile                 | <15s | Boss1 |  S1  |  S2  |  S3  |  S4  | AvgW | Hits | Rank>=A | Bunker | AvgScore"
  );
  console.log(
    "------------------------+------+-------+------+------+------+------+------+------+---------+--------+---------"
  );
  for (const key of profileKeys) {
    const s = results[key];
    console.log(
      `${s.name.padEnd(23)} | ${String(s.earlyHitPct + "%").padStart(4)} | ${String(s.reachBoss1Pct + "%").padStart(5)} | ` +
      `${String(s.s1Pct + "%").padStart(4)} | ${String(s.s2Pct + "%").padStart(4)} | ` +
      `${String(s.s3Pct + "%").padStart(4)} | ${String(s.s4Pct + "%").padStart(4)} | ` +
      `${s.avgWave.toFixed(1).padStart(4)} | ${s.avgHits.toFixed(1).padStart(4)} | ` +
      `${String(s.highRankPct + "%").padStart(7)} | ${String(s.avgBunkerPct + "%").padStart(6)} | ${String(s.avgScore).padStart(8)}`
    );
  }
  for (const key of profileKeys) {
    const s = results[key];
    const causeStr = Object.entries(s.causes)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}:${v}`)
      .join(", ") || "none";
    const lv2Times = s.runs.filter((r) => r.lv2Time !== null).map((r) => r.lv2Time);
    const lv3Times = s.runs.filter((r) => r.lv3Time !== null).map((r) => r.lv3Time);
    const lv2Avg = lv2Times.length ? (lv2Times.reduce((a, b) => a + b, 0) / lv2Times.length).toFixed(1) + "s" : "n/a";
    const lv3Avg = lv3Times.length ? (lv3Times.reduce((a, b) => a + b, 0) / lv3Times.length).toFixed(1) + "s" : "n/a";
    const avgWm = (s.runs.reduce((a, r) => a + r.wmBlocks, 0) / s.runs.length).toFixed(1);
    console.log(`  [${key}] hitCauses: { ${causeStr} } | wmBlk=${avgWm} | LV2@${lv2Avg} LV3@${lv3Avg} | graze=${s.avgGraze} | maxBul=${s.maxBullets} maxPart=${s.maxParticles}`);
    if (VERBOSE) {
      for (const r of s.runs) {
        console.log(`    seed=${r.seed} W${r.wave} score=${r.score} hits=${r.hitsTaken} rank=${r.rank}(x${r.maxCombo}) lv=${r.peakWeaponLv} bosses=[${r.bossClearTimes.join(",")}]`);
      }
    }
  }
  return results;
}

// =============================================================================
// 9. STANDALONE BOSS ENCOUNTERS (Waves 3, 6, 9, 12)
// =============================================================================
function runBossBenchmark(Game, Mechanics, Bosses) {
  const configs = [
    { wave: 3,  sector: 0, startLv: 1, name: "Coredump Mothership" },
    { wave: 6,  sector: 1, startLv: 2, name: "Kernel Panic Carrier" },
    { wave: 9,  sector: 2, startLv: 3, name: "Deadlock Dreadnought" },
    { wave: 12, sector: 3, startLv: 3, name: "Zero-Day Leviathan" }
  ];
  const seeds = [3101, 3202, 3303, 3404, 3505];
  const bossResults = [];

  console.log("\n=== STANDALONE BOSS ENCOUNTERS (Solid Arcade & Ace, 5 seeds each) ===");
  console.log(
    "Boss (Wave / StartLV)           | Solid KO(s) | Solid Surv | Ace KO(s) | Ace Surv | AvgHits(S/A)"
  );
  console.log(
    "--------------------------------+-------------+------------+-----------+----------+-------------"
  );

  for (const cfg of configs) {
    const perProf = {};
    for (const pKey of ["solid", "ace"]) {
      const prof = PROFILES[pKey];
      const koTimes = [];
      let survived = 0;
      let totalHits = 0;

      for (const seed of seeds) {
        const st = Game.createGame({ manualMode: true, seed });
        while (st.wave < cfg.wave) Game.nextStage(st);
        st.ship.weaponLv = cfg.startLv;
        const act = createHumanAgent(prof, seed + cfg.wave * 31, Mechanics);
        const dt = 1 / 60;
        let koSec = null;

        for (let f = 0; f < 90 * 60; f++) {
          act(st, dt, Game);
          Game.stepGame(st, dt);
          if (f % 30 === 0) checkInvariants(st, Mechanics, `boss-W${cfg.wave}-${pKey}`);
          if (st.telemetry.bossClearTimes && st.telemetry.bossClearTimes.length > 0 && koSec === null) {
            koSec = st.telemetry.bossClearTimes[0];
          }
          if (st.wave > cfg.wave || st.phase === "gameover") break;
        }
        totalHits += st.telemetry.hitsTaken;
        if (st.phase !== "gameover" && koSec !== null) {
          survived++;
          koTimes.push(koSec);
        }
      }
      const avgKo = koTimes.length ? (koTimes.reduce((a, b) => a + b, 0) / koTimes.length) : 99;
      perProf[pKey] = {
        avgKo,
        minKo: koTimes.length ? Math.min(...koTimes) : 0,
        maxKo: koTimes.length ? Math.max(...koTimes) : 0,
        survPct: Math.round((survived / seeds.length) * 100),
        avgHits: totalHits / seeds.length
      };
    }

    const label = `W${String(cfg.wave).padStart(2)} ${cfg.name} (LV${cfg.startLv})`;
    console.log(
      `${label.padEnd(31)} | ${perProf.solid.avgKo.toFixed(1).padStart(10)}s | ${String(perProf.solid.survPct + "%").padStart(10)} | ` +
      `${perProf.ace.avgKo.toFixed(1).padStart(8)}s | ${String(perProf.ace.survPct + "%").padStart(8)} | ` +
      `${perProf.solid.avgHits.toFixed(1)} / ${perProf.ace.avgHits.toFixed(1)}`
    );
    bossResults.push({ cfg, solid: perProf.solid, ace: perProf.ace });
  }
  return bossResults;
}

// =============================================================================
// 10. SWEET-SPOT TARGET ASSERTIONS
// =============================================================================
function assertSweetSpot(campaign, bosses) {
  const failures = [];
  const c = campaign.casual;
  const s = campaign.solid;
  const a = campaign.ace;

  // Casual (~220ms)
  if (c.earlyHitPct > 20) failures.push(`Casual <15s hit rate ${c.earlyHitPct}% > 20%`);
  if (c.reachBoss1Pct < 75) failures.push(`Casual reach Boss 1 ${c.reachBoss1Pct}% < 75%`);
  if (c.s1Pct < 45 || c.s1Pct > 80) failures.push(`Casual S1 clear ${c.s1Pct}% outside 45-80%`);

  // Solid Arcade (~120ms)
  if (s.s1Pct < 90) failures.push(`Solid S1 clear ${s.s1Pct}% < 90%`);
  if (s.s2Pct < 75) failures.push(`Solid S2 clear ${s.s2Pct}% < 75%`);
  if (s.s3Pct < 60 || s.s3Pct > 95) failures.push(`Solid S3 clear ${s.s3Pct}% outside 60-95%`);
  if (s.s4Pct < 45 || s.s4Pct > 85) failures.push(`Solid S4 clear ${s.s4Pct}% outside 45-85%`);

  // Ace (~70ms)
  if (a.earlyHitPct > 0) failures.push(`Ace <15s hit rate ${a.earlyHitPct}% > 0%`);
  if (a.s4Pct < 85) failures.push(`Ace S4 full clear ${a.s4Pct}% < 85%`);
  if (a.highRankPct < 80) failures.push(`Ace A/S/S+ rank rate ${a.highRankPct}% < 80%`);

  // Boss clear times (14-34s sweet spot across Boss 1-4)
  for (const br of bosses) {
    const tSolid = br.solid.avgKo;
    const tAce = br.ace.avgKo;
    if (br.solid.survPct < 60) failures.push(`${br.cfg.name} Solid survival ${br.solid.survPct}% < 60%`);
    if (br.ace.survPct < 80) failures.push(`${br.cfg.name} Ace survival ${br.ace.survPct}% < 80%`);
    if (tSolid < 14 || tSolid > 34) failures.push(`${br.cfg.name} Solid KO time ${tSolid.toFixed(1)}s outside 14-34s`);
    if (tAce < 14 || tAce > 34) failures.push(`${br.cfg.name} Ace KO time ${tAce.toFixed(1)}s outside 14-34s`);
  }

  if (failures.length > 0) {
    console.error("\n[BALANCE TARGETS MISSED]");
    for (const f of failures) console.error("  - " + f);
    process.exit(1);
  }
}

// =============================================================================
// MAIN
// =============================================================================
const t0 = Date.now();
const { loaded, sources } = loadModulesFromGameJson();
const { Mechanics, Bosses, Game } = loaded;

testHygiene(sources);
testRenderMatrix(Game, Bosses);
testDeterminism(Game, Mechanics);
testAttractAI(Game, Mechanics);

const campaign = runCampaignBenchmark(Game, Mechanics);
const bosses = runBossBenchmark(Game, Mechanics, Bosses);

assertSweetSpot(campaign, bosses);

const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
console.log(`\nALL BALANCE, CONTRACT & RENDER TESTS PASSED. (${elapsed}s)`);
