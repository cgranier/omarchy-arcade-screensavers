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
  let _lineDash = [];
  const stack = [];
  let drawOps = 0;

  function checkFinite(name, ...vals) {
    for (const v of vals) {
      if (typeof v !== "number" || !isFinite(v)) {
        throw new Error(`Invalid numeric arg in ${name}: ${vals.join(", ")}`);
      }
    }
  }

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
      if (typeof v !== "number" || !isFinite(v) || v < 0) throw new Error(`Invalid lineWidth: ${v}`);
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
      checkFinite("createLinearGradient", x0, y0, x1, y1);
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
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      checkFinite("createRadialGradient", x0, y0, r0, x1, y1, r1);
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
        textBaseline: _textBaseline,
        lineDash: _lineDash.slice()
      });
    },
    restore() {
      if (stack.length === 0) throw new Error("ctx.restore() underflow");
      const top = stack.pop();
      _fillStyle = top.fillStyle;
      _strokeStyle = top.strokeStyle;
      _globalAlpha = top.globalAlpha;
      _lineWidth = top.lineWidth;
      _font = top.font;
      _textAlign = top.textAlign;
      _textBaseline = top.textBaseline;
      _lineDash = top.lineDash;
    },
    scale(sx, sy) { checkFinite("scale", sx, sy); },
    translate(x, y) { checkFinite("translate", x, y); },
    rotate(a) { checkFinite("rotate", a); },
    setLineDash(arr) { _lineDash = Array.isArray(arr) ? arr.slice() : []; },
    getLineDash() { return _lineDash.slice(); },
    beginPath() {},
    closePath() {},
    moveTo(x, y) { checkFinite("moveTo", x, y); },
    lineTo(x, y) { checkFinite("lineTo", x, y); },
    quadraticCurveTo(cpx, cpy, x, y) { checkFinite("quadraticCurveTo", cpx, cpy, x, y); },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) { checkFinite("bezierCurveTo", cp1x, cp1y, cp2x, cp2y, x, y); },
    arc(x, y, r, sa, ea) {
      checkFinite("arc", x, y, r, sa, ea);
      if (r < 0) throw new Error(`Negative arc radius: ${r}`);
    },
    rect(x, y, w, h) { checkFinite("rect", x, y, w, h); },
    clip() {},
    fill() { drawOps++; },
    stroke() { drawOps++; },
    fillRect(x, y, w, h) { checkFinite("fillRect", x, y, w, h); drawOps++; },
    strokeRect(x, y, w, h) { checkFinite("strokeRect", x, y, w, h); drawOps++; },
    clearRect(x, y, w, h) { checkFinite("clearRect", x, y, w, h); drawOps++; },
    fillText(txt, x, y) { checkFinite("fillText", x, y); drawOps++; },
    strokeText(txt, x, y) { checkFinite("strokeText", x, y); drawOps++; },
    measureText(txt) { return { width: String(txt || "").length * 5 }; },
    ellipse() { throw new Error("FORBIDDEN Canvas2D call: ctx.ellipse"); },
    roundRect() { throw new Error("FORBIDDEN Canvas2D call: ctx.roundRect"); },
    getDrawOps() { return drawOps; },
    getStackDepth() { return stack.length; }
  };
  return ctx;
}

function assertInvariants(state, Mechanics) {
  const B = Mechanics.BALANCE;
  assert(isFinite(state.score) && state.score >= 0, `Invalid score: ${state.score}`);
  assert(isFinite(state.shield) && state.shield >= 0 && state.shield <= Mechanics.MAX_SHIELD + 1e-6, `Invalid shield: ${state.shield}`);
  assert(isFinite(state.speed) && state.speed > 0, `Invalid speed: ${state.speed}`);
  assert(isFinite(state.jet.x) && isFinite(state.jet.y), `Invalid jet pos: ${state.jet.x}, ${state.jet.y}`);
  assert(isFinite(state.jet.vx) && isFinite(state.jet.vy), `Invalid jet vel: ${state.jet.vx}, ${state.jet.vy}`);
  assert(state.particles.length <= B.maxParticles, `Particles exceeded cap: ${state.particles.length} > ${B.maxParticles}`);
  assert(state.popups.length <= B.maxPopups, `Popups exceeded cap: ${state.popups.length} > ${B.maxPopups}`);
  assert(state.shockwaves.length <= B.maxShockwaves, `Shockwaves exceeded cap: ${state.shockwaves.length} > ${B.maxShockwaves}`);
  const sec = (state.sectorIdx || 0) % 4;
  const maxShotCap = Math.max(B.enemyShotMax[sec], B.bossShotMax[sec]) + Math.min(4, (state.loopCount || 0) * 2);
  assert(state.enemyShots.length <= maxShotCap, `Enemy shots exceeded cap: ${state.enemyShots.length} > ${maxShotCap}`);
  for (const s of state.enemyShots) {
    assert(isFinite(s.x) && isFinite(s.y) && isFinite(s.z), `NaN enemyShot`);
  }
  for (const p of state.bolts) {
    assert(isFinite(p.x) && isFinite(p.y) && isFinite(p.z), `NaN bolt`);
  }
  if (state.boss) {
    assert(isFinite(state.boss.x) && isFinite(state.boss.y) && isFinite(state.boss.z) && isFinite(state.boss.hp), `NaN boss`);
  }
}

function testRenderMatrix(loaded) {
  const { Game, Bosses, Mechanics, Squadrons } = loaded;
  const { darkPal, lightPal } = makeMockPalettes();
  const palettes = [
    { name: "dark", pal: darkPal },
    { name: "light", pal: lightPal }
  ];
  const viewports = [
    { name: "4:3", w: 640, h: 480 },
    { name: "16:9", w: 1280, h: 720 }
  ];

  let casesRendered = 0;

  for (const { name: pName, pal } of palettes) {
    for (const vp of viewports) {
      // Case A: Attract Mode
      {
        const s = Game.createGame({ manualMode: false, seed: 101 });
        for (let i = 0; i < 90; i++) Game.stepGame(s, 1 / 60);
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, vp.w, vp.h, s, pal);
        assert(ctx.getDrawOps() > 40, `Too few draw ops in Attract (${pName} ${vp.name})`);
        assert.strictEqual(ctx.getStackDepth(), 0, `Unbalanced ctx.save/restore in Attract (${pName} ${vp.name})`);
        casesRendered++;
      }

      // Case B: Drop-In / Active Manual Play (with Vulcan, Missiles, Barrel Roll, Effects)
      {
        const s = Game.createGame({ manualMode: false, seed: 202 });
        Game.triggerDropIn(s);
        s.jet.weaponLv = 3;
        s.jet.missiles = 6;
        Game.setInput(s, "primary", true);
        Game.setInput(s, "secondary", true);
        for (let i = 0; i < 40; i++) {
          Game.stepGame(s, 1 / 60);
          if (i === 1) Game.setInput(s, "secondary", false);
        }
        Mechanics.spawnPopup(s, 0, -10, "TEST POPUP", "brightYellow");
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, vp.w, vp.h, s, pal);
        assert(ctx.getDrawOps() > 50, `Too few draw ops in Drop-In/Play (${pName} ${vp.name})`);
        assert.strictEqual(ctx.getStackDepth(), 0, `Unbalanced save/restore in Drop-In/Play`);
        casesRendered++;
      }

      // Case C: All 4 Biomes & Sector Bosses (including active beams, damaged parts, obstacles)
      for (let sec = 0; sec < 4; sec++) {
        const s = Game.createGame({ manualMode: true, seed: 300 + sec, initialStage: sec });
        Squadrons.spawnEncounter(s);
        Squadrons.spawnEncounter(s);
        Bosses.spawnBoss(s, sec);
        s.boss.entering = false;
        s.boss.z = s.boss.targetZ;
        s.boss.hp = s.boss.maxHp * 0.45; // Phase 2!
        if (s.boss.parts && s.boss.parts[0]) s.boss.parts[0].alive = false;
        s.bossWarningTimer = 0.8;
        // Step enough to trigger boss attacks & beams (for Aegis/Singularity)
        for (let i = 0; i < 160; i++) {
          Game.setInput(s, "primary", i % 4 === 0);
          Game.stepGame(s, 1 / 60);
          if (!s.boss) break;
        }
        if (!s.boss) {
          Bosses.spawnBoss(s, sec);
          s.boss.entering = false;
          s.boss.z = s.boss.targetZ;
        }
        // Inject both warn & fire beam states to guarantee both beam render paths are verified
        s.boss.beams.push(
          { id: "w1", x: -0.3, y: 0.0, r: 0.22, originDx: 0, originDy: 0, state: "warn", timer: 0.35, maxTimer: 0.7, fireDuration: 0.8, grazed: false },
          { id: "f1", x: 0.3, y: 0.0, r: 0.22, originDx: 0, originDy: 0, state: "fire", timer: 0.4, maxTimer: 0.8, fireDuration: 0.8, grazed: false }
        );
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, vp.w, vp.h, s, pal);
        assert(ctx.getDrawOps() > 60, `Too few draw ops in Sector ${sec + 1} Boss (${pName} ${vp.name})`);
        assert.strictEqual(ctx.getStackDepth(), 0, `Unbalanced save/restore in Sector ${sec + 1} Boss`);
        casesRendered++;
      }

      // Case D: GameOver & ThemeToast
      {
        const s = Game.createGame({ manualMode: true, seed: 404 });
        Game.setThemeName(s, "TOKYO NIGHT", false);
        Game.setThemeName(s, "CATPPUCCIN LATTE", true);
        assert(s.themeToastTimer > 0, "ThemeToast timer did not trigger");
        s.phase = "gameover";
        s.shield = 0;
        const ctx = createStrictMockContext();
        Game.renderGame(ctx, vp.w, vp.h, s, pal);
        assert(ctx.getDrawOps() > 40, `Too few draw ops in GameOver+ThemeToast (${pName} ${vp.name})`);
        assert.strictEqual(ctx.getStackDepth(), 0, `Unbalanced save/restore in GameOver+ThemeToast`);
        casesRendered++;
      }
    }
  }

  console.log(`[PASS] Render matrix: ${casesRendered} render states passed (dark & light x 4:3 & 16:9 x Attract/Play/4 Biomes+Bosses/GameOver+ThemeToast).`);
}

// =============================================================================
// 4. DETERMINISM & CLEAN RESET CHECK
// =============================================================================
function runScriptedSequence(Game, state, steps) {
  const dt = 1 / 60;
  for (let i = 0; i < steps; i++) {
    Game.setInput(state, "left", (i % 90) < 30);
    Game.setInput(state, "right", (i % 90) >= 45 && (i % 90) < 75);
    Game.setInput(state, "up", (i % 120) < 35);
    Game.setInput(state, "down", (i % 120) >= 60 && (i % 120) < 95);
    Game.setInput(state, "primary", (i % 6) < 4);
    if (i === 180 || i === 420) Game.setInput(state, "secondary", true);
    else Game.setInput(state, "secondary", false);
    Game.stepGame(state, dt);
  }
  return {
    score: state.score,
    sectorIdx: state.sectorIdx,
    shield: state.shield,
    ringsCleared: state.ringsCleared,
    dronesDown: state.dronesDown,
    jetX: Math.round(state.jet.x * 1e6),
    jetY: Math.round(state.jet.y * 1e6),
    objCount: state.objects.length,
    bossHp: state.boss ? Math.round(state.boss.hp * 100) : -1
  };
}

function testDeterminismAndReset(loaded) {
  const { Game, Bosses } = loaded;
  const seed = 777123;
  const s1 = Game.createGame({ manualMode: true, seed });
  const s2 = Game.createGame({ manualMode: true, seed });

  const r1 = runScriptedSequence(Game, s1, 1500);
  const r2 = runScriptedSequence(Game, s2, 1500);
  assert.deepStrictEqual(r1, r2, `Determinism mismatch between fresh runs:\n  r1=${JSON.stringify(r1)}\n  r2=${JSON.stringify(r2)}`);

  // Dirty s1 thoroughly (damage, boss, streak, high sector) then restartGame()
  s1.sectorIdx = 3;
  s1.shield = 12;
  s1.score = 99999;
  s1.streak = 22;
  s1.overclocked = true;
  Bosses.spawnBoss(s1, 3);
  Game.restartGame(s1);
  Game.clearInputs(s1);

  assert.strictEqual(s1.score, 0, "restartGame did not reset score");
  assert.strictEqual(s1.sectorIdx, 0, "restartGame did not reset sectorIdx");
  assert.strictEqual(s1.shield, 100, "restartGame did not reset shield");
  assert.strictEqual(s1.ringsCleared, 0, "restartGame did not reset ringsCleared");
  assert.strictEqual(s1.dronesDown, 0, "restartGame did not reset dronesDown");
  assert.strictEqual(s1.boss, null, "restartGame did not clear boss");

  const r3 = runScriptedSequence(Game, s1, 1500);
  assert.deepStrictEqual(r1, r3, `Determinism mismatch after restartGame():\n  fresh=${JSON.stringify(r1)}\n  reset=${JSON.stringify(r3)}`);

  console.log(`[PASS] Determinism & reset check: identical seed+inputs -> score=${r1.score}, sector=${r1.sectorIdx + 1}, shield=${r1.shield}, rings=${r1.ringsCleared}, kills=${r1.dronesDown}.`);
}

// =============================================================================
// 5. AUTOPILOT ATTRACT MODE CHECK (5 x 60s)
// =============================================================================
function testAutopilotAttract(loaded) {
  const { Game, Mechanics } = loaded;
  const seeds = [1001, 2002, 3003, 4004, 5005];
  const dt = 1 / 60;
  let totalRings = 0;
  let totalKills = 0;
  let totalBossEngages = 0;
  let totalSectors = 0;
  let deaths = 0;

  for (const seed of seeds) {
    const s = Game.createGame({ manualMode: false, seed });
    let sawBoss = false;
    let died = false;
    for (let i = 0; i < 60 * 60; i++) {
      Game.stepGame(s, dt);
      if (i % 15 === 0) assertInvariants(s, Mechanics);
      if (s.boss) sawBoss = true;
      if (s.phase === "gameover") died = true;
    }
    totalRings += s.ringsCleared;
    totalKills += s.dronesDown;
    totalSectors += s.telemetry.sectorsCleared;
    if (sawBoss) totalBossEngages++;
    if (died) deaths++;
  }

  const avgRings = totalRings / seeds.length;
  const avgKills = totalKills / seeds.length;
  assert(avgRings >= 5, `Autopilot avg rings too low: ${avgRings.toFixed(1)}`);
  assert(avgKills >= 6, `Autopilot avg kills too low: ${avgKills.toFixed(1)}`);
  assert(totalBossEngages === seeds.length, `Autopilot did not engage boss in all runs (${totalBossEngages}/${seeds.length})`);

  console.log(`[PASS] Autopilot Attract (5x60s): avgRings=${avgRings.toFixed(1)}, avgKills=${avgKills.toFixed(1)}, bossEngaged=${totalBossEngages}/5, sectorsCleared=${totalSectors}, deaths=${deaths}/5.`);
}

// =============================================================================
// 6. HUMAN-LATENCY 2.5D PILOT AGENTS (strictly via Game.setInput & observables)
// =============================================================================
function makeBotRng(seed) {
  let s = (seed >>> 0) || 1234567;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PILOT_PROFILES = {
  casual: {
    name: "Casual (~220ms)",
    reactSec: 0.22,
    aimJitter: 0.13,
    dodgeMargin: 0.24,
    shotReactZ: 3.1,
    rollThreatZ: 1.65,
    rollProactive: false,
    ringChaseZ: 6.0,
    pickupChaseZ: 5.5,
    focusBossParts: false,
    fireDuty: 0.72,
    deadzone: 0.09
  },
  solid: {
    name: "Solid Arcade (~120ms)",
    reactSec: 0.12,
    aimJitter: 0.055,
    dodgeMargin: 0.34,
    shotReactZ: 4.5,
    rollThreatZ: 2.05,
    rollProactive: true,
    ringChaseZ: 8.2,
    pickupChaseZ: 7.4,
    focusBossParts: true,
    fireDuty: 0.90,
    deadzone: 0.055
  },
  ace: {
    name: "Ace (~70ms)",
    reactSec: 0.07,
    aimJitter: 0.018,
    dodgeMargin: 0.40,
    shotReactZ: 5.4,
    rollThreatZ: 2.25,
    rollProactive: true,
    ringChaseZ: 9.8,
    pickupChaseZ: 8.5,
    focusBossParts: true,
    fireDuty: 0.98,
    deadzone: 0.035
  }
};

function createHumanBot(profile, seed) {
  const rng = makeBotRng(seed * 9973 + 17);
  let nextThinkTime = 0;
  let targetX = 0;
  let targetY = 0.08;
  let wantFire = false;
  let wantRoll = false;
  let jitterX = 0;
  let jitterY = 0;

  return function updateBot(Game, Bosses, Mechanics, state, dt) {
    const j = state.jet;

    if (state.time >= nextThinkTime) {
      nextThinkTime = state.time + profile.reactSec * (0.85 + rng() * 0.30);
      jitterX = (rng() - 0.5) * 2 * profile.aimJitter;
      jitterY = (rng() - 0.5) * 2 * profile.aimJitter * 0.7;

      wantRoll = false;
      wantFire = false;
      let tx = 0;
      let ty = 0.06;
      let evading = false;

      // 1. Boss beam danger zones (observable telegraphed beams)
      const beams = Bosses.getBossDangerZones(state);
      for (let i = 0; i < beams.length; i++) {
        const bz = beams[i];
        const d = Math.hypot(j.x - bz.x, j.y - bz.y);
        if (d < bz.r + profile.dodgeMargin * 0.72) {
          evading = true;
          // Pick cleanest lane away from all beams
          const candidates = [
            { x: 0.0, y: 0.06 },
            { x: -0.68, y: 0.08 },
            { x: 0.68, y: 0.08 },
            { x: -0.58, y: -0.26 },
            { x: 0.58, y: -0.26 },
            { x: -0.58, y: 0.28 },
            { x: 0.58, y: 0.28 }
          ];
          let bestC = candidates[0];
          let bestScore = -1e9;
          for (const c of candidates) {
            let minB = 1e9;
            for (const b2 of beams) {
              const bd = Math.hypot(c.x - b2.x, c.y - b2.y) - b2.r;
              if (bd < minB) minB = bd;
            }
            const score = minB * 3.0 - Math.hypot(c.x - j.x, c.y - j.y) * 0.45;
            if (score > bestScore) {
              bestScore = score;
              bestC = c;
            }
          }
          tx = bestC.x;
          ty = bestC.y;
          if (bz.urgent && d < bz.r + 0.14 && j.barrelCd <= 0) {
            wantRoll = true;
          }
          break;
        }
      }

      // 2. Incoming enemy/boss plasma shots
      if (!evading) {
        const projectedShots = [];
        let worstShot = null;
        let worstZ = 99;
        for (let i = 0; i < state.enemyShots.length; i++) {
          const s = state.enemyShots[i];
          if (!s.alive || s.z < 0.75 || s.z > profile.shotReactZ) continue;
          const tHit = Math.max(0, (s.z - Mechanics.JET_Z) / Math.max(1.5, s.vz));
          const px = s.x + s.vx * tHit;
          const py = s.y + s.vy * tHit;
          const d = Math.hypot(px - j.x, py - j.y);
          projectedShots.push({ x: px, y: py, z: s.z, d });
          if (d < profile.dodgeMargin && s.z < worstZ) {
            worstZ = s.z;
            worstShot = { x: px, y: py, z: s.z, d };
          }
        }
        if (worstShot) {
          evading = true;
          if (worstShot.z <= profile.rollThreatZ && j.barrelCd <= 0) {
            if (profile.rollProactive || worstShot.d < 0.20) {
              wantRoll = true;
            }
          }
          if (profile.name.startsWith("Ace")) {
            // Ace reads multi-shot spread gaps cleanly instead of running into flank shots
            const spots = [
              { x: j.x, y: j.y },
              { x: -0.68, y: -0.24 }, { x: 0.68, y: -0.24 },
              { x: -0.68, y: 0.24 },  { x: 0.68, y: 0.24 },
              { x: 0.0, y: -0.28 },   { x: 0.0, y: 0.28 },
              { x: -0.45, y: 0.0 },   { x: 0.45, y: 0.0 }
            ];
            let bestSpot = spots[0];
            let bestVal = -1e9;
            for (const sp of spots) {
              let minD = 1e9;
              for (const ps of projectedShots) {
                const dist = Math.hypot(sp.x - ps.x, sp.y - ps.y);
                if (dist < minD) minD = dist;
              }
              const val = Math.min(0.65, minD) * 3.0 - Math.hypot(sp.x - j.x, sp.y - j.y) * 0.40;
              if (val > bestVal) {
                bestVal = val;
                bestSpot = sp;
              }
            }
            tx = bestSpot.x;
            ty = bestSpot.y;
          } else {
            const escapeX = worstShot.x > 0.12 ? -0.60 : (worstShot.x < -0.12 ? 0.60 : (j.x >= 0 ? 0.62 : -0.62));
            const escapeY = worstShot.y > 0.05 ? -0.25 : 0.24;
            tx = escapeX;
            ty = escapeY;
          }
        }
      }

      // 3. Obstacles (towers & overhead arches)
      if (!evading) {
        let nearestObs = null;
        for (let i = 0; i < state.objects.length; i++) {
          const o = state.objects[i];
          if (!o.alive || o.z < 0.9 || o.z > 5.4) continue;
          if (o.kind === "tower" && Math.abs(o.x - j.x) < 0.34 && j.y > (o.topY !== undefined ? o.topY : -0.16) - 0.08) {
            if (!nearestObs || o.z < nearestObs.z) nearestObs = o;
          } else if (o.kind === "arch" && Math.abs(j.x - o.x) < (o.halfW || 0.78) && j.y < (o.clearY !== undefined ? o.clearY : -0.10) + 0.12) {
            if (!nearestObs || o.z < nearestObs.z) nearestObs = o;
          }
        }
        if (nearestObs) {
          evading = true;
          if (nearestObs.kind === "arch") {
            tx = Mechanics.clamp(j.x * 0.7, -0.5, 0.5);
            ty = 0.24;
          } else {
            tx = nearestObs.x > 0 ? -0.35 : 0.35;
            ty = -0.14;
          }
        }
      }

      // 4. Offensive / Objective pursuit (Pickups > Rings > Boss > Enemies)
      let nearestPickup = null;
      let nearestRing = null;
      let nearestEnemy = null;

      for (let i = 0; i < state.objects.length; i++) {
        const o = state.objects[i];
        if (!o.alive || o.z < 1.0) continue;
        if (o.kind === "pickup" && o.z < profile.pickupChaseZ) {
          if (!nearestPickup || o.z < nearestPickup.z) nearestPickup = o;
        } else if (o.kind === "ring" && o.z < profile.ringChaseZ) {
          if (!nearestRing || o.z < nearestRing.z) nearestRing = o;
        } else if (o.kind === "scout" || o.kind === "clock" || o.kind === "wing" || o.kind === "pylon" || o.kind === "ace") {
          if (o.z < 10.5 && (!nearestEnemy || o.z < nearestEnemy.z)) nearestEnemy = o;
        }
      }

      if (!evading) {
        if (nearestPickup) {
          tx = nearestPickup.x;
          ty = nearestPickup.y;
        } else if (state.boss && state.boss.hp > 0) {
          const bTargets = Bosses.getBossTargets(state);
          let chosen = state.boss;
          if (profile.focusBossParts && bTargets.length > 0) {
            // Focus destructible subsystems first (parts come before core in getBossTargets)
            chosen = bTargets[0];
          }
          tx = chosen.x;
          ty = chosen.y;
          // Ace saves barrel roll primarily for shot deflection/beam escapes, only rolling offensively if no boss shots exist
          if (profile.name.startsWith("Ace") && j.missiles >= 3 && j.barrelCd <= 0 && state.enemyShots.length === 0) {
            const lockedCount = (j.locks || []).filter((l) => l.locked).length;
            if (lockedCount >= 2) wantRoll = true;
          }
        } else if (nearestRing) {
          tx = nearestRing.x;
          ty = nearestRing.y;
        } else if (nearestEnemy) {
          tx = nearestEnemy.x;
          ty = nearestEnemy.y;
        } else {
          tx = Math.sin(state.time * 0.7) * 0.22;
          ty = 0.04;
        }
      }

      // Decide firing
      if (state.boss && state.boss.hp > 0 && !state.boss.entering) {
        wantFire = rng() < profile.fireDuty;
      } else if (nearestEnemy && Math.hypot(nearestEnemy.x - j.x, nearestEnemy.y - j.y) < 0.45) {
        wantFire = rng() < profile.fireDuty;
      } else if (state.objects.some((o) => o.alive && (o.kind === "scout" || o.kind === "clock" || o.kind === "wing" || o.kind === "pylon" || o.kind === "ace") && o.z < 9.5)) {
        wantFire = rng() < (profile.fireDuty * 0.65);
      }

      targetX = Mechanics.clamp(tx + jitterX, -0.88, 0.88);
      targetY = Mechanics.clamp(ty + jitterY, -0.44, 0.42);
    }

    // Drive strictly through Game.setInput()!
    const dx = targetX - j.x;
    const dy = targetY - j.y;
    Game.setInput(state, "left", dx < -profile.deadzone);
    Game.setInput(state, "right", dx > profile.deadzone);
    Game.setInput(state, "up", dy < -profile.deadzone);
    Game.setInput(state, "down", dy > profile.deadzone);
    Game.setInput(state, "primary", wantFire);
    if (wantRoll) {
      Game.setInput(state, "secondary", true);
      wantRoll = false; // one-shot pulse
    } else {
      Game.setInput(state, "secondary", false);
    }
  };
}

// =============================================================================
// 7. 3-TIER CAMPAIGN BENCHMARK (30 FULL RUNS: 10 SEEDS x 3 PROFILES)
// =============================================================================
function runCampaignBenchmark(loaded) {
  const { Game, Bosses, Mechanics } = loaded;
  const seeds = [101, 202, 303, 404, 505, 606, 707, 808, 909, 1010];
  const dt = 1 / 60;
  const maxSimSec = 260;

  const summary = {};

  for (const [tierKey, profile] of Object.entries(PILOT_PROFILES)) {
    const runs = [];
    const hitCausesAgg = {};

    for (const seed of seeds) {
      const s = Game.createGame({ manualMode: true, seed });
      const bot = createHumanBot(profile, seed);
      let reachedBoss1 = false;
      let maxWeaponLv = 1;
      let rankBest = "D";
      const rankOrder = { "D": 0, "C": 1, "B": 2, "A": 3, "S": 4, "S+": 5 };

      const maxSteps = Math.round(maxSimSec / dt);
      for (let step = 0; step < maxSteps; step++) {
        bot(Game, Bosses, Mechanics, s, dt);
        Game.stepGame(s, dt);
        if (step % 30 === 0) assertInvariants(s, Mechanics);

        if (s.boss && s.sectorIdx === 0) reachedBoss1 = true;
        if (s.jet.weaponLv > maxWeaponLv) maxWeaponLv = s.jet.weaponLv;
        const rk = Mechanics.getRankInfo(s.maxStreak).grade;
        if (rankOrder[rk] > rankOrder[rankBest]) rankBest = rk;

        if (s.phase === "gameover") break;
        if (s.telemetry.sectorsCleared >= 4) break;
      }

      for (const [cause, cnt] of Object.entries(s.telemetry.hitCauses)) {
        hitCausesAgg[cause] = (hitCausesAgg[cause] || 0) + cnt;
      }

      runs.push({
        seed,
        time: s.time,
        score: s.score,
        shield: s.shield,
        sectorsCleared: s.telemetry.sectorsCleared,
        reachedBoss1: reachedBoss1 || s.telemetry.sectorsCleared >= 1,
        earlyHit: s.telemetry.earlyHits > 0,
        hitsTaken: s.telemetry.hitsTaken,
        rings: s.ringsCleared,
        kills: s.dronesDown,
        deflects: s.telemetry.deflects,
        graze: s.telemetry.grazeTotal,
        maxWeaponLv,
        maxStreak: s.maxStreak,
        rankBest,
        bossClearTimes: s.telemetry.bossClearTimes.slice(),
        maxEnemyShots: s.telemetry.maxEnemyShots,
        maxParticles: s.telemetry.maxParticles
      });
    }

    const n = runs.length;
    const pct = (fn) => Math.round((runs.filter(fn).length / n) * 100);
    const avg = (fn) => runs.reduce((acc, r) => acc + fn(r), 0) / n;

    const bossTimesBySec = [[], [], [], []];
    for (const r of runs) {
      for (let i = 0; i < Math.min(4, r.bossClearTimes.length); i++) {
        bossTimesBySec[i].push(r.bossClearTimes[i]);
      }
    }

    summary[tierKey] = {
      name: profile.name,
      earlyHitPct: pct((r) => r.earlyHit),
      reachBoss1Pct: pct((r) => r.reachedBoss1),
      s1Pct: pct((r) => r.sectorsCleared >= 1),
      s2Pct: pct((r) => r.sectorsCleared >= 2),
      s3Pct: pct((r) => r.sectorsCleared >= 3),
      s4Pct: pct((r) => r.sectorsCleared >= 4),
      rankAPct: pct((r) => ["A", "S", "S+"].includes(r.rankBest)),
      avgScore: Math.round(avg((r) => r.score)),
      avgRings: Number(avg((r) => r.rings).toFixed(1)),
      avgKills: Number(avg((r) => r.kills).toFixed(1)),
      avgHits: Number(avg((r) => r.hitsTaken).toFixed(1)),
      avgDeflects: Number(avg((r) => r.deflects).toFixed(1)),
      avgWeaponLv: Number(avg((r) => r.maxWeaponLv).toFixed(2)),
      avgShieldEnd: Math.round(avg((r) => r.shield)),
      maxEnemyShots: Math.max(...runs.map((r) => r.maxEnemyShots)),
      maxParticles: Math.max(...runs.map((r) => r.maxParticles)),
      bossAvgTimes: bossTimesBySec.map((arr) => arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null),
      hitCauses: hitCausesAgg
    };
  }

  console.log("\n=== 3-TIER HUMAN-LATENCY 4-SECTOR CAMPAIGN BENCHMARK (10 seeds x 3 tiers) ===");
  console.log("Tier                  | <15s | Boss1 |  S1  |  S2  |  S3  |  S4  | A/S+ | Rings | Kills | Defl | WpnLv | Hits | AvgScore");
  console.log("----------------------+------+-------+------+------+------+------+------+-------+-------+------+-------+------+---------");
  for (const key of ["casual", "solid", "ace"]) {
    const m = summary[key];
    console.log(
      `${m.name.padEnd(21)} | ${String(m.earlyHitPct + "%").padStart(4)} | ${String(m.reachBoss1Pct + "%").padStart(5)} | ` +
      `${String(m.s1Pct + "%").padStart(4)} | ${String(m.s2Pct + "%").padStart(4)} | ${String(m.s3Pct + "%").padStart(4)} | ${String(m.s4Pct + "%").padStart(4)} | ` +
      `${String(m.rankAPct + "%").padStart(4)} | ${String(m.avgRings).padStart(5)} | ${String(m.avgKills).padStart(5)} | ` +
      `${String(m.avgDeflects).padStart(4)} | ${String(m.avgWeaponLv).padStart(5)} | ${String(m.avgHits).padStart(4)} | ${String(m.avgScore).padStart(8)}`
    );
    if (VERBOSE || true) {
      const causes = Object.entries(m.hitCauses).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(", ");
      console.log(`   -> Boss Avg KO(s): [${m.bossAvgTimes.map((v) => v === null ? "-" : v + "s").join(", ")}] | MaxShots:${m.maxEnemyShots} MaxPart:${m.maxParticles} | Hits: ${causes || "none"}`);
    }
  }

  return summary;
}

// =============================================================================
// 8. STANDALONE BOSS ENCOUNTERS (SECTORS 0..3)
// =============================================================================
function runStandaloneBosses(loaded) {
  const { Game, Bosses, Mechanics } = loaded;
  const seeds = [11, 22, 33, 44, 55, 66];
  const dt = 1 / 60;
  const bossStats = [];

  console.log("\n=== STANDALONE SECTOR BOSS ENCOUNTERS (Solid Arcade, 6 seeds/boss) ===");
  console.log("Boss                  | WpnLv | Win% | AvgKO(s) | Min..Max KO | AvgShield | Hits | Causes");
  console.log("----------------------+-------+------+----------+-------------+-----------+------+------------------");

  for (let sec = 0; sec < 4; sec++) {
    const spec = Bosses.BOSS_SPECS[sec];
    const wpnLv = sec === 0 ? 1 : (sec === 1 ? 2 : 3);
    const koTimes = [];
    let wins = 0;
    let totalShield = 0;
    let totalHits = 0;
    const causes = {};

    for (const seed of seeds) {
      const s = Game.createGame({ manualMode: true, seed, initialStage: sec });
      s.objects = [];
      s.jet.weaponLv = wpnLv;
      s.jet.missiles = 3;
      Bosses.spawnBoss(s, sec);
      const bot = createHumanBot(PILOT_PROFILES.solid, seed + sec * 100);

      for (let step = 0; step < 90 * 60; step++) {
        bot(Game, Bosses, Mechanics, s, dt);
        Game.stepGame(s, dt);
        if (s.phase === "gameover") break;
        if (s.telemetry.sectorsCleared >= 1) {
          wins++;
          if (s.telemetry.bossClearTimes.length > 0) {
            koTimes.push(s.telemetry.bossClearTimes[0]);
          }
          break;
        }
      }
      totalShield += s.shield;
      totalHits += s.telemetry.hitsTaken;
      for (const [k, v] of Object.entries(s.telemetry.hitCauses)) {
        causes[k] = (causes[k] || 0) + v;
      }
    }

    const winPct = Math.round((wins / seeds.length) * 100);
    const avgKo = koTimes.length ? Number((koTimes.reduce((a, b) => a + b, 0) / koTimes.length).toFixed(1)) : null;
    const minKo = koTimes.length ? Number(Math.min(...koTimes).toFixed(1)) : null;
    const maxKo = koTimes.length ? Number(Math.max(...koTimes).toFixed(1)) : null;
    const avgShield = Math.round(totalShield / seeds.length);
    const avgHits = Number((totalHits / seeds.length).toFixed(1));
    const cStr = Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(", ");

    console.log(
      `${spec.name.padEnd(21)} |   LV${wpnLv} | ${String(winPct + "%").padStart(4)} | ${String(avgKo !== null ? avgKo + "s" : "N/A").padStart(8)} | ` +
      `${String(minKo !== null ? `${minKo}..${maxKo}s` : "-").padStart(11)} | ${String(avgShield + "%").padStart(9)} | ${String(avgHits).padStart(4)} | ${cStr || "none"}`
    );

    bossStats.push({ sec, name: spec.name, winPct, avgKo, minKo, maxKo, avgShield, avgHits });
  }

  return bossStats;
}

// =============================================================================
// 9. BALANCE CONTRACT ASSERTIONS
// =============================================================================
function assertBalanceTargets(summary, bossStats) {
  const failures = [];
  const c = summary.casual;
  const s = summary.solid;
  const a = summary.ace;

  // Casual (~220ms)
  if (c.earlyHitPct > 15) failures.push(`Casual <15s hit ${c.earlyHitPct}% > 15%`);
  if (c.reachBoss1Pct < 80) failures.push(`Casual reach Boss 1 ${c.reachBoss1Pct}% < 80%`);
  if (c.s1Pct < 50 || c.s1Pct > 80) failures.push(`Casual S1 clear ${c.s1Pct}% outside 50-80%`);

  // Solid Arcade (~120ms)
  if (s.s1Pct < 90) failures.push(`Solid S1 clear ${s.s1Pct}% < 90%`);
  if (s.s2Pct < 80) failures.push(`Solid S2 clear ${s.s2Pct}% < 80%`);
  if (s.s3Pct < 65 || s.s3Pct > 95) failures.push(`Solid S3 clear ${s.s3Pct}% outside 65-95%`);
  if (s.s4Pct < 50 || s.s4Pct > 85) failures.push(`Solid S4 clear ${s.s4Pct}% outside 50-85%`);

  // Ace (~70ms)
  if (a.earlyHitPct > 0) failures.push(`Ace <15s hit ${a.earlyHitPct}% > 0%`);
  if (a.s4Pct < 85) failures.push(`Ace S4 campaign clear ${a.s4Pct}% < 85%`);
  if (a.rankAPct < 80) failures.push(`Ace A/S/S+ rank rate ${a.rankAPct}% < 80%`);

  // Standalone Boss Clear Times (14-32s sweet spot)
  for (const b of bossStats) {
    if (b.avgKo === null) {
      failures.push(`Boss ${b.name} had 0 clears`);
    } else if (b.avgKo < 14 || b.avgKo > 32) {
      failures.push(`Boss ${b.name} avg KO ${b.avgKo}s outside 14-32s`);
    }
  }

  if (failures.length > 0) {
    console.error("\n[FAIL] Balance contract assertions failed:");
    for (const f of failures) console.error("  - " + f);
    process.exitCode = 1;
    return false;
  }

  console.log("\nALL BALANCE, CONTRACT & RENDER TESTS PASSED.");
  return true;
}

// =============================================================================
// MAIN ENTRYPOINT
// =============================================================================
function main() {
  const t0 = Date.now();
  const { loaded, sources } = loadModulesFromGameJson();
  testHygiene(sources);
  testRenderMatrix(loaded);
  testDeterminismAndReset(loaded);
  testAutopilotAttract(loaded);
  const campaign = runCampaignBenchmark(loaded);
  const bosses = runStandaloneBosses(loaded);
  assertBalanceTargets(campaign, bosses);
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`Elapsed: ${elapsed}s`);
}

main();
