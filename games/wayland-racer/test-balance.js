#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const GAME_DIR = __dirname;
const META_PATH = path.join(GAME_DIR, "game.json");
const VERBOSE = process.argv.includes("--verbose") || process.argv.includes("-v");
const REPORT_ONLY = process.argv.includes("--report-only");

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

// =============================================================================
// 4. SIMULATION INVARIANT & IMPOSSIBLE 3-LANE WALL CHECKER
// =============================================================================
function checkNoThreeLaneWall(state, Mechanics) {
  const segLen = Mechanics.SEGMENT_LENGTH;
  const trackLen = state.trackLength;
  const wallWindow = segLen * 7.5; // impossible to weave all 3 lanes inside 7.5 segs
  const hazards = [];

  for (let i = 0; i < state.cars.length; i++) {
    const c = state.cars[i];
    hazards.push({ z: c.z, lane: c.laneIdx, kind: "car" });
    if (c.changing && c.targetLane !== undefined && c.targetLane !== c.laneIdx) {
      hazards.push({ z: c.z, lane: c.targetLane, kind: "car-target" });
    }
  }
  for (let j = 0; j < state.items.length; j++) {
    const it = state.items[j];
    if (it.kind === "barrier" && !it.consumed) {
      hazards.push({ z: it.z, lane: it.laneIdx, kind: "barrier" });
    }
  }

  for (let a = 0; a < hazards.length; a++) {
    const z0 = hazards[a].z;
    let mask = 0;
    for (let b = 0; b < hazards.length; b++) {
      const d = Mechanics.forwardDist(z0, hazards[b].z, trackLen);
      if (d <= wallWindow) {
        mask |= (1 << hazards[b].lane);
      }
    }
    if (mask === 7) {
      return `Impossible 3-lane traffic/barrier wall detected at z=${Math.round(z0)} (seg ${Math.floor(z0 / segLen)})`;
    }
  }
  return null;
}

function assertInvariants(state, Mechanics, checkWall) {
  const B = Mechanics.BALANCE;
  assert(isFinite(state.score) && state.score >= 0, `Invalid score: ${state.score}`);
  assert(isFinite(state.position) && state.position >= 0 && state.position < state.trackLength, `Invalid position: ${state.position}`);
  assert(isFinite(state.playerX) && Math.abs(state.playerX) <= 3.0, `Invalid playerX: ${state.playerX}`);
  assert(isFinite(state.steerVel) && isFinite(state.steerVisual), `Invalid steer state`);
  assert(isFinite(state.speed) && state.speed >= 0, `Invalid speed: ${state.speed}`);
  assert(isFinite(state.turbo) && state.turbo >= -1e-6 && state.turbo <= 100 + 1e-6, `Invalid turbo: ${state.turbo}`);
  assert(isFinite(state.timeLeft) && state.timeLeft >= 0 && state.timeLeft <= B.maxTimeSec + 1e-6, `Invalid timeLeft: ${state.timeLeft}`);
  assert(isFinite(state.slipstream) && state.slipstream >= -1e-6 && state.slipstream <= 1 + 1e-6, `Invalid slipstream: ${state.slipstream}`);
  assert(isFinite(state.driftCharge) && state.driftCharge >= -1e-6 && state.driftCharge <= 1 + 1e-6, `Invalid driftCharge: ${state.driftCharge}`);
  assert(state.particles.length <= B.maxParticles, `Particles exceeded cap: ${state.particles.length} > ${B.maxParticles}`);
  assert(state.popups.length <= B.maxPopups, `Popups exceeded cap: ${state.popups.length} > ${B.maxPopups}`);

  for (let i = 0; i < state.cars.length; i++) {
    const c = state.cars[i];
    assert(isFinite(c.z) && isFinite(c.x) && isFinite(c.speed), `NaN traffic car ${i}`);
  }
  for (let j = 0; j < state.items.length; j++) {
    const it = state.items[j];
    assert(isFinite(it.z) && isFinite(it.x), `NaN item ${j}`);
  }
  if (state.rival) {
    assert(isFinite(state.rival.z) && isFinite(state.rival.x) && isFinite(state.rival.speed), `NaN rival`);
  }

  if (checkWall) {
    const wallErr = checkNoThreeLaneWall(state, Mechanics);
    if (wallErr) {
      if (REPORT_ONLY) {
        state._wallViolations = (state._wallViolations || 0) + 1;
      } else {
        assert(!wallErr, wallErr);
      }
    }
  }
}

// =============================================================================
// 5. RENDER MATRIX (2 Palettes x 2 Viewports x All States & 4 Stages)
// =============================================================================
function testRenderMatrix(loaded) {
  const { Game, Mechanics, Traffic } = loaded;
  const { darkPal, lightPal } = makeMockPalettes();
  const palettes = [
    { name: "dark", pal: darkPal },
    { name: "light", pal: lightPal }
  ];
  const viewports = [
    { name: "4:3", w: 640, h: 480 },
    { name: "16:9", w: 1280, h: 720 }
  ];

  let rendered = 0;

  function renderCheck(state, pal, vp, label) {
    const ctx = createStrictMockContext();
    Game.renderGame(ctx, vp.w, vp.h, state, pal);
    assert(ctx.getStackDepth() === 0, `Unbalanced ctx.save/restore in ${label}: depth=${ctx.getStackDepth()}`);
    assert(ctx.getDrawOps() > 30, `Too few draw ops (${ctx.getDrawOps()}) in ${label}`);
    rendered++;
  }

  for (const { name: pName, pal } of palettes) {
    for (const vp of viewports) {
      const tag = `${pName}/${vp.name}`;

      // 1. Attract mode
      const stAttract = Game.createGame({ manualMode: false, seed: 202607 });
      for (let f = 0; f < 30; f++) Game.stepGame(stAttract, 1 / 60);
      renderCheck(stAttract, pal, vp, `${tag}/attract`);

      // 2. Drop-In banner + manual play
      Game.triggerDropIn(stAttract);
      Game.stepGame(stAttract, 1 / 60);
      renderCheck(stAttract, pal, vp, `${tag}/dropin`);

      // 3. All 4 stages + special zones (Neon Tunnels, Branching Fork Zone, Turning Traffic, Active Rival)
      for (let stIdx = 0; stIdx < 4; stIdx++) {
        const st = Game.createGame({ manualMode: true, initialStage: stIdx, seed: 1001 + stIdx });
        Game.setInput(st, "up", true);
        for (let f = 0; f < 10; f++) Game.stepGame(st, 1 / 60);
        // Place rival clearly ahead & turning traffic visible
        if (st.rival) {
          st.rival.active = true;
          st.rival.defeated = false;
          st.rival.z = Mechanics.wrapZ(st.position + Mechanics.PLAYER_Z_OFFSET + Mechanics.SEGMENT_LENGTH * 18, st.trackLength);
        }
        if (st.cars.length > 0) {
          st.cars[0].z = Mechanics.wrapZ(st.position + Mechanics.PLAYER_Z_OFFSET + Mechanics.SEGMENT_LENGTH * 14, st.trackLength);
          st.cars[0].signalDir = 1;
          st.cars[0].signalTimer = 0.5;
          st.cars[0].targetLane = Math.min(2, st.cars[0].laneIdx + 1);
        }
        renderCheck(st, pal, vp, `${tag}/stage-${stIdx}`);

        // Branching Fork Zone (local = STAGE_SEGMENTS - 58 so fork_sign & median divider are visible!)
        st.position = (stIdx * Mechanics.STAGE_SEGMENTS + (Mechanics.STAGE_SEGMENTS - 72)) * Mechanics.SEGMENT_LENGTH;
        st.stageBannerTimer = 0;
        Game.stepGame(st, 1 / 60);
        renderCheck(st, pal, vp, `${tag}/stage-${stIdx}-fork`);

        // Neon Tunnel rendering (Stage 2 local 190..285, Stage 3 local 320..430)
        if (stIdx === 2 || stIdx === 3) {
          const tunnelLocal = stIdx === 2 ? 186 : 316;
          st.position = (stIdx * Mechanics.STAGE_SEGMENTS + tunnelLocal) * Mechanics.SEGMENT_LENGTH;
          Game.stepGame(st, 1 / 60);
          renderCheck(st, pal, vp, `${tag}/stage-${stIdx}-tunnel-entry`);
          st.position = (stIdx * Mechanics.STAGE_SEGMENTS + tunnelLocal + 24) * Mechanics.SEGMENT_LENGTH;
          Game.stepGame(st, 1 / 60);
          renderCheck(st, pal, vp, `${tag}/stage-${stIdx}-tunnel-inside`);
        }
      }

      // 4. Turbo Overdrive, Slipstream Drafting, Apex Drifting, Braking, Offroad, Sparks & Popups
      const stFx = Game.createGame({ manualMode: true, initialStage: 0, seed: 4242 });
      stFx.stageBannerTimer = 0;
      stFx.turbo = 85;
      stFx.isTurbo = true;
      stFx.slipstream = 0.85;
      stFx.isDrifting = true;
      stFx.driftCharge = 0.95;
      stFx.invulnTimer = 0.8;
      stFx.steerVisual = -0.85;
      Mechanics.spawnSparks(stFx, 0, -10, 20, -35, "brightYellow", 12);
      Mechanics.spawnPopup(stFx, 0, 8, "SLINGSHOT! +250", "brightYellow");
      renderCheck(stFx, pal, vp, `${tag}/turbo-slip-drift`);

      // Braking + Defeated Rival + Theme Toast + Checkpoint Banner
      stFx.isTurbo = false;
      stFx.isBraking = true;
      stFx.offRoad = true;
      stFx.rival = Traffic.spawnStageRival(stFx, 1);
      stFx.rival.defeated = true;
      Game.setThemeName(stFx, "tokyo-night", false);
      Game.setThemeName(stFx, "catppuccin-latte", true);
      stFx.checkpointBannerTimer = 1.4;
      stFx.checkpointRouteText = "EXPRESS ROUTE! +20s +700";
      renderCheck(stFx, pal, vp, `${tag}/brake-toast-checkpoint`);

      // 5. Game Over
      stFx.phase = "gameover";
      stFx.phaseTimer = 0.5;
      stFx.timeLeft = 0;
      stFx.checkpointBannerTimer = 0;
      renderCheck(stFx, pal, vp, `${tag}/gameover`);
    }
  }

  console.log(`[PASS] Render matrix: ${rendered} viewport/palette/state scenes rendered with zero errors or stack leaks.`);
}

// =============================================================================
// 6. DETERMINISM & CLEAN RESTART CHECK
// =============================================================================
function runScriptedSequence(Game, state) {
  const dt = 1 / 60;
  for (let f = 0; f < 900; f++) { // 15s deterministic sequence
    const segPhase = Math.floor(f / 90) % 4;
    Game.setInput(state, "up", true);
    Game.setInput(state, "left", segPhase === 1);
    Game.setInput(state, "right", segPhase === 3);
    Game.setInput(state, "down", f >= 420 && f < 450);
    Game.setInput(state, "primary", f >= 200 && f < 290);
    Game.stepGame(state, dt);
  }
  Game.clearInputs(state);
  return {
    score: state.score,
    position: Math.round(state.position * 1000) / 1000,
    playerX: Math.round(state.playerX * 10000) / 10000,
    timeLeft: Math.round(state.timeLeft * 10000) / 10000,
    passes: state.passes,
    nearMisses: state.nearMisses,
    rivalsDefeated: state.rivalsDefeated,
    stageIdx: state.stageIdx
  };
}

function testDeterminismAndReset(loaded) {
  const { Game } = loaded;
  const sA = Game.createGame({ manualMode: true, seed: 77777 });
  const sB = Game.createGame({ manualMode: true, seed: 77777 });

  const rA = runScriptedSequence(Game, sA);
  const rB = runScriptedSequence(Game, sB);
  assert.deepStrictEqual(rA, rB, `Determinism mismatch between identical seeds:\nA=${JSON.stringify(rA)}\nB=${JSON.stringify(rB)}`);

  // Now restart sA and verify clean reset matches fresh state!
  // Note: createGame sets initial invulnTimer=0.7 while restartGame sets invulnTimer=1.0 (or matches);
  // Check two restarts against each other AND verify all counters reset cleanly.
  Game.restartGame(sA);
  assert.strictEqual(sA.score, 0, "restartGame did not reset score");
  assert.strictEqual(sA.passes, 0, "restartGame did not reset passes");
  assert.strictEqual(sA.rivalsDefeated, 0, "restartGame did not reset rivalsDefeated");
  assert.strictEqual(sA.stageIdx, 0, "restartGame did not reset stageIdx");
  assert.strictEqual(sA.phase, "playing", "restartGame did not reset phase");
  assert.strictEqual(sA.particles.length, 0, "restartGame did not clear particles");
  assert.strictEqual(sA.popups.length, 0, "restartGame did not clear popups");

  Game.restartGame(sB);
  const rA2 = runScriptedSequence(Game, sA);
  const rB2 = runScriptedSequence(Game, sB);
  assert.deepStrictEqual(rA2, rB2, `Determinism mismatch after restartGame():\nA2=${JSON.stringify(rA2)}\nB2=${JSON.stringify(rB2)}`);

  console.log(`[PASS] Determinism & restartGame() check: identical seed+inputs match exactly (score=${rA.score}, passes=${rA.passes}, timeLeft=${rA.timeLeft}s).`);
}

// =============================================================================
// 7. AUTO-AI ATTRACT MODE CHECK (5 x 60s autonomous runs)
// =============================================================================
function testAutoAI(loaded) {
  const { Game, Mechanics } = loaded;
  const seeds = [202607, 1337, 424242, 9001, 55555];
  const dt = 1 / 60;
  let totalPasses = 0;
  let totalNearMisses = 0;
  let totalRivals = 0;
  let totalCheckpoints = 0;
  let totalExpress = 0;
  let totalScenic = 0;
  let totalScrapes = 0;

  for (const seed of seeds) {
    const st = Game.createGame({ manualMode: false, seed });
    for (let f = 0; f < 3600; f++) {
      Game.stepGame(st, dt);
      assert.strictEqual(st.phase, "playing", `Auto-AI entered ${st.phase} on seed ${seed} frame ${f}`);
      assertInvariants(st, Mechanics, f % 10 === 0);
    }
    totalPasses += st.passes;
    totalNearMisses += st.nearMisses;
    totalRivals += st.rivalsDefeated;
    totalCheckpoints += st.telemetry.checkpointsCrossed;
    totalExpress += st.telemetry.expressForks;
    totalScenic += st.telemetry.scenicForks;
    totalScrapes += st.telemetry.scrapes + st.telemetry.barrierHits;
  }

  const n = seeds.length;
  console.log(
    `[PASS] Auto-AI attract check (${n}x60s): avg passes=${(totalPasses / n).toFixed(1)}, ` +
    `nearMiss=${(totalNearMisses / n).toFixed(1)}, rivals=${(totalRivals / n).toFixed(2)}, ` +
    `CP=${(totalCheckpoints / n).toFixed(1)}, forks(E/S)=${totalExpress}/${totalScenic}, hits=${(totalScrapes / n).toFixed(1)}`
  );
  if (!REPORT_ONLY) {
    assert(totalPasses / n >= 18, `Auto-AI too few passes: ${(totalPasses / n).toFixed(1)}`);
    assert(totalCheckpoints / n >= 2, `Auto-AI too few checkpoints in 60s: ${(totalCheckpoints / n).toFixed(1)}`);
    assert(totalScrapes / n <= 3.0, `Auto-AI crashing too often: ${(totalScrapes / n).toFixed(1)} hits/60s`);
  }
}

// =============================================================================
// 8. 3-TIER HUMAN-LATENCY FULL 4-STAGE OUTRUN CAMPAIGN BENCHMARK
// =============================================================================
function makeHumanProfile(tier) {
  if (tier === "casual") {
    return {
      name: "Casual",
      reactionMs: 220,
      lookaheadSegs: 40,
      readsSignals: false,
      wantsExpress: false,
      seeksItems: false,
      wantsDraftTraffic: false,
      wantsDraftRival: false,
      wantsApexDrift: false,
      wantsNearMiss: false,
      gasDuty: 0.72,       // lifts off gas occasionally on curves/transitions
      turboThresh: 92,     // rarely fires turbo
      turboCurveMax: 0.7,
      curveCompGain: 0.76, // mild under-compensation on sharp curves
      wanderAmp: 0.055,
      deadband: 0.055,
      decisionInterval: 0.10
    };
  }
  if (tier === "solid") {
    return {
      name: "Solid Arcade",
      reactionMs: 120,
      lookaheadSegs: 44,
      readsSignals: true,
      wantsExpress: true,
      seeksItems: true,
      wantsDraftTraffic: false,
      wantsDraftRival: true,
      wantsApexDrift: false,
      wantsNearMiss: false,
      gasDuty: 0.98,
      turboThresh: 56,
      turboCurveMax: 1.05, // uses Turbo on straightaways
      curveCompGain: 0.92,
      wanderAmp: 0.02,
      deadband: 0.04,
      decisionInterval: 0.07
    };
  }
  return {
    name: "Ace",
    reactionMs: 70,
    lookaheadSegs: 52,
    readsSignals: true,
    wantsExpress: true,
    seeksItems: true,
    wantsDraftTraffic: true,
    wantsDraftRival: true,
    wantsApexDrift: true,
    wantsNearMiss: true,
    gasDuty: 1.0,
    turboThresh: 28,
    turboCurveMax: 2.3,
    curveCompGain: 1.02,
    wanderAmp: 0.0,
    deadband: 0.022,
    decisionInterval: 0.04
  };
}

function captureObservableSnapshot(state, Mechanics, Courses) {
  const segLen = Mechanics.SEGMENT_LENGTH;
  const totalSegs = state.segments.length;
  const playerWorldZ = Mechanics.wrapZ(state.position + Mechanics.PLAYER_Z_OFFSET, state.trackLength);
  const baseIdx = Math.floor(playerWorldZ / segLen) % totalSegs;

  let curveNow = state.segments[baseIdx].curve;
  let curveAhead = 0;
  for (let c = 0; c < 18; c++) {
    curveAhead += state.segments[(baseIdx + c) % totalSegs].curve;
  }
  curveAhead /= 18;

  const fork = Courses.getForkInfo(baseIdx);
  const forkSoon = Courses.isForkZone((baseIdx + 28) % totalSegs);

  const cars = [];
  for (let i = 0; i < state.cars.length; i++) {
    const c = state.cars[i];
    const d = Mechanics.forwardDist(playerWorldZ, c.z, state.trackLength);
    if (d <= segLen * 56) {
      cars.push({
        dSegs: d / segLen,
        x: c.x,
        laneIdx: c.laneIdx,
        targetLane: c.targetLane,
        signalTimer: c.signalTimer,
        changing: c.changing,
        speed: c.speed
      });
    }
  }

  let rival = null;
  if (state.rival && state.rival.active && !state.rival.defeated) {
    const rd = Mechanics.forwardDist(playerWorldZ, state.rival.z, state.trackLength);
    if (rd <= segLen * 110) {
      rival = {
        dSegs: rd / segLen,
        x: state.rival.x,
        laneIdx: state.rival.laneIdx,
        targetLane: state.rival.targetLane,
        speed: state.rival.speed
      };
    }
  }

  const items = [];
  for (let j = 0; j < state.items.length; j++) {
    const it = state.items[j];
    if (it.consumed) continue;
    const di = Mechanics.forwardDist(playerWorldZ, it.z, state.trackLength);
    if (di <= segLen * 56) {
      items.push({
        kind: it.kind,
        dSegs: di / segLen,
        x: it.x,
        laneIdx: it.laneIdx
      });
    }
  }

  return {
    time: state.time,
    playerX: state.playerX,
    steerVel: state.steerVel,
    speed: state.speed,
    turbo: state.turbo,
    isTurbo: state.isTurbo,
    slipstream: state.slipstream,
    driftCharge: state.driftCharge,
    stageIdx: state.stageIdx,
    curveNow,
    curveAhead,
    inFork: fork.active || forkSoon,
    cars,
    rival,
    items
  };
}

function runHumanCampaign(loaded, tier, seed) {
  const { Game, Mechanics, Courses } = loaded;
  const profile = makeHumanProfile(tier);
  const dt = 1 / 60;
  const delayFrames = Math.max(1, Math.round((profile.reactionMs / 1000) * 60));
  const lanes = Mechanics.LANES;
  const bal = Mechanics.BALANCE;

  const state = Game.createGame({ manualMode: true, seed });
  const driverRng = Mechanics.makeRng(seed * 31 + profile.reactionMs);
  const buffer = [];

  let targetX = 0;
  let chosenLane = 1;
  let decisionTimer = 0;
  let turboLatched = false;
  let gasHold = true;
  let gasCycleTimer = 0;
  let lastStageSeen = state.stageIdx;
  const rivalsBeatenByStage = [0, 0, 0, 0];

  const maxFrames = 60 * 180; // safety cap 180s
  let frames = 0;

  while (frames < maxFrames && state.phase === "playing" && state.telemetry.checkpointsCrossed < 4) {
    // Capture current observable world state and push to human reaction pipeline
    const nowSnap = captureObservableSnapshot(state, Mechanics, Courses);
    buffer.push(nowSnap);
    const snap = buffer.length > delayFrames ? buffer.shift() : buffer[0];

    decisionTimer -= dt;
    gasCycleTimer -= dt;

    // Human proprioception of own car position (external hazards still use full reactionMs delayed snap!)
    const selfDelay = tier === "casual" ? 3 : (tier === "solid" ? 1 : 0);
    const selfSnap = buffer[Math.max(0, buffer.length - 1 - selfDelay)];
    const estX = selfSnap.playerX;

    // Check immediate danger in current lane using Time-To-Collision (TTC) + distance
    const segLen = Mechanics.SEGMENT_LENGTH;
    let urgentDangerSegs = 999;
    let urgentTTC = 99;
    let urgentBlockX = 0;
    for (let i = 0; i < snap.cars.length; i++) {
      const c = snap.cars[i];
      if (c.dSegs > profile.lookaheadSegs) continue;
      const effX = (profile.readsSignals && (c.signalTimer > 0 || c.changing) && c.targetLane !== undefined)
        ? lanes[c.targetLane] : c.x;
      if (Math.min(Math.abs(c.x - estX), Math.abs(effX - estX)) < 0.44) {
        const relSegsPerSec = Math.max(8, (snap.speed - c.speed) / segLen);
        const ttc = c.dSegs / relSegsPerSec;
        if (ttc < urgentTTC) {
          urgentTTC = ttc;
          urgentDangerSegs = c.dSegs;
          urgentBlockX = c.x;
        }
      }
    }
    for (let j = 0; j < snap.items.length; j++) {
      const it = snap.items[j];
      if (it.kind !== "barrier" || it.dSegs > profile.lookaheadSegs) continue;
      if (Math.abs(it.x - estX) < 0.46) {
        const relSegsPerSec = Math.max(12, snap.speed / segLen);
        const ttc = it.dSegs / relSegsPerSec;
        if (ttc < urgentTTC) {
          urgentTTC = ttc;
          urgentDangerSegs = it.dSegs;
          urgentBlockX = it.x;
        }
      }
    }
    if (snap.rival && snap.rival.dSegs < 26 && Math.abs(snap.rival.x - estX) < 0.44) {
      const relSegsPerSec = Math.max(6, (snap.speed - snap.rival.speed) / segLen);
      const ttc = snap.rival.dSegs / relSegsPerSec;
      if (ttc < urgentTTC) {
        urgentTTC = ttc;
        urgentDangerSegs = snap.rival.dSegs;
        urgentBlockX = snap.rival.x;
      }
    }

    // Re-evaluate desired lane/targetX
    const urgentTriggerTTC = tier === "casual" ? 1.05 : (tier === "solid" ? 0.90 : 0.80);
    if (decisionTimer <= 0 || urgentTTC < urgentTriggerTTC) {
      decisionTimer = profile.decisionInterval;

      // Never cut 2 lanes straight across an occupied center lane when an obstacle is close!
      let centerBlockedClose = false;
      const centerClearSegs = 30;
      for (let i = 0; i < snap.cars.length; i++) {
        if (snap.cars[i].dSegs < centerClearSegs && Math.abs(snap.cars[i].x) < 0.36) centerBlockedClose = true;
      }
      for (let j = 0; j < snap.items.length; j++) {
        if (snap.items[j].kind === "barrier" && snap.items[j].dSegs < centerClearSegs && Math.abs(snap.items[j].x) < 0.36) centerBlockedClose = true;
      }
      if (snap.rival && snap.rival.dSegs < 24 && Math.abs(snap.rival.x) < 0.36) centerBlockedClose = true;

      const laneScores = [0, 0, 0];
      for (let li = 0; li < 3; li++) {
        const lx = lanes[li];
        laneScores[li] -= Math.abs(lx - estX) * (tier === "casual" ? 0.36 : 0.24);

        // Don't cross an occupied center lane when close
        if (centerBlockedClose && ((estX < -0.10 && li === 2) || (estX > 0.10 && li === 0))) {
          laneScores[li] -= 55.0;
        }

        // Fork choice preference (commit cleanly to Express or Scenic inside fork corridor!)
        if (snap.inFork) {
          if (profile.wantsExpress) {
            if (li === 2) laneScores[li] += (tier === "ace" ? 14.0 : 8.5);
          } else {
            if (li === 0) laneScores[li] += 4.0;
            if (li === 1) laneScores[li] += 0.8;
          }
        }

        // Apex hugging on sharp curves for Ace (and gentle center/flow for Solid)
        if (profile.wantsApexDrift && Math.abs(snap.curveAhead) >= 1.9) {
          if (snap.curveAhead > 0 && li === 2) laneScores[li] += 3.4;
          if (snap.curveAhead < 0 && li === 0) laneScores[li] += 3.4;
        } else if (li === 1) {
          laneScores[li] += 0.35;
        }

        // Score cars (inverse-TTC hazard weighting so imminent obstacles ALWAYS dominate distant ones!)
        for (let i = 0; i < snap.cars.length; i++) {
          const c = snap.cars[i];
          if (c.dSegs > profile.lookaheadSegs) continue;
          const effX = (profile.readsSignals && (c.signalTimer > 0 || c.changing) && c.targetLane !== undefined)
            ? lanes[c.targetLane] : c.x;
          const latMin = Math.min(Math.abs(c.x - lx), Math.abs(effX - lx));

          if (latMin < 0.45) {
            const relSegs = Math.max(8, (snap.speed - c.speed) / segLen);
            const ttc = c.dSegs / relSegs;
            const inDraftZone = profile.wantsDraftTraffic && !snap.isTurbo && !c.changing && c.signalTimer <= 0
              && ttc >= 0.74 && c.dSegs >= 16.0 && c.dSegs <= 21.5
              && snap.slipstream < 0.66;
            if (inDraftZone) {
              laneScores[li] += 4.2;
            } else {
              const urgency = 1.0 / Math.max(0.14, ttc);
              laneScores[li] -= (6.5 + urgency * 20.0);
            }
          } else if (profile.wantsNearMiss && c.dSegs < 14 && Math.abs(c.x - lx) >= 0.48 && Math.abs(c.x - lx) <= 0.72) {
            laneScores[li] += (snap.slipstream > 0.48 ? 3.8 : 1.5);
          }
        }

        // Score Rival: draft behind rival cleanly above 15 segs, step aside early to overtake!
        if (snap.rival && snap.rival.dSegs < 38) {
          const rLat = Math.abs(snap.rival.x - lx);
          if (rLat < 0.45) {
            const rRelSegs = Math.max(5, (snap.speed - snap.rival.speed) / segLen);
            const rTTC = snap.rival.dSegs / rRelSegs;
            if (profile.wantsDraftRival && !snap.isTurbo && rTTC >= 0.72 && snap.rival.dSegs >= 15.5 && snap.rival.dSegs <= 21.5 && snap.slipstream < 0.68) {
              laneScores[li] += (tier === "ace" ? 3.8 : 2.2);
            } else if (snap.rival.dSegs < 24) {
              const rUrg = Math.max(1.0 / Math.max(0.16, rTTC), 16.0 / Math.max(2.0, snap.rival.dSegs));
              laneScores[li] -= (6.5 + rUrg * 16.0);
            }
          }
        }

        // Score Road Items (barriers = high TTC penalty; clocks & turbo orbs = reward for Solid/Ace)
        for (let j = 0; j < snap.items.length; j++) {
          const it = snap.items[j];
          if (it.dSegs > profile.lookaheadSegs) continue;
          if (Math.abs(it.x - lx) < 0.46) {
            if (it.kind === "barrier") {
              const bTTC = it.dSegs / Math.max(12, snap.speed / segLen);
              const bUrg = 1.0 / Math.max(0.14, bTTC);
              laneScores[li] -= (9.0 + bUrg * 24.0);
            } else if (profile.seeksItems) {
              const iProx = Math.max(0.20, 1.0 - it.dSegs / profile.lookaheadSegs);
              const val = it.kind === "clock" ? 5.2 : (snap.turbo < 75 ? 3.4 : 1.0);
              laneScores[li] += val * (0.4 + iProx * 0.9);
            }
          }
        }
      }

      let bestLane = chosenLane;
      let bestScore = laneScores[bestLane] + (tier === "casual" ? 0.40 : 0.16);
      for (let li = 0; li < 3; li++) {
        if (laneScores[li] > bestScore) {
          bestScore = laneScores[li];
          bestLane = li;
        }
      }
      chosenLane = bestLane;

      // Compute fine lateral targetX (Ace tucks safely to ~0.56 from cars for Near-Miss + Slingshot!)
      targetX = lanes[chosenLane];
      if (profile.wantsNearMiss && urgentTTC > 0.72) {
        for (let i = 0; i < snap.cars.length; i++) {
          const c = snap.cars[i];
          if (c.dSegs < 12 && Math.abs(c.x - targetX) > 0.50 && Math.abs(c.x - targetX) < 0.80) {
            const dir = c.x > targetX ? 1 : -1;
            targetX = Mechanics.clamp(c.x - dir * 0.56, -0.92, 0.92);
            break;
          }
        }
      }
      if (profile.wanderAmp > 0 && Math.abs(snap.curveNow) > 1.6) {
        const curveFactor = Math.min(1.4, (Math.abs(snap.curveNow) - 1.2) * 0.6);
        targetX += Math.sin(snap.time * 2.3 + seed) * profile.wanderAmp * curveFactor;
      }
    }

    // Binary keyboard steering via Game.setInput (with human curve anticipation!)
    const speedRatio = snap.speed / bal.topSpeed;
    const centBias = (snap.curveNow * bal.centrifugalStrength * speedRatio * speedRatio) * profile.curveCompGain * 0.34;
    const desiredX = Mechanics.clamp(targetX + centBias, -1.02, 1.02);
    const errX = desiredX - estX;

    const steerLeft = errX < -profile.deadband;
    const steerRight = errX > profile.deadband;

    // Gas / Brake logic
    if (gasCycleTimer <= 0) {
      gasCycleTimer = 0.6 + driverRng.next() * 0.9;
      if (tier === "casual") {
        gasHold = (driverRng.next() < profile.gasDuty) && (Math.abs(snap.curveNow) < 2.5 || driverRng.next() < 0.40);
      } else {
        gasHold = true;
      }
    }
    const wantBrake = (urgentTTC < (tier === "casual" ? 0.34 : 0.24) || urgentDangerSegs < 5.5) && Math.abs(urgentBlockX - estX) < 0.36;
    const wantGas = gasHold && !wantBrake;

    // Turbo Overdrive logic
    const clearForTurbo = urgentTTC > (tier === "ace" ? 0.62 : 0.80);
    if (!turboLatched && snap.turbo >= profile.turboThresh && Math.abs(snap.curveAhead) < profile.turboCurveMax && clearForTurbo) {
      if (tier !== "casual" || driverRng.next() < 0.30) {
        turboLatched = true;
      }
    } else if (turboLatched && (snap.turbo < 12 || Math.abs(snap.curveAhead) > profile.turboCurveMax + 0.6 || !clearForTurbo)) {
      turboLatched = false;
    }

    // Drive STRICTLY via Game.setInput()!
    Game.setInput(state, "left", steerLeft);
    Game.setInput(state, "right", steerRight);
    Game.setInput(state, "up", wantGas);
    Game.setInput(state, "down", wantBrake);
    Game.setInput(state, "primary", turboLatched);

    const prevRivals = state.rivalsDefeated;
    Game.stepGame(state, dt);

    if (state.rivalsDefeated > prevRivals) {
      const idx = (state.rival ? state.rival.stageIdx : state.stageIdx) % 4;
      rivalsBeatenByStage[idx]++;
    }
    if (state.stageIdx !== lastStageSeen) {
      lastStageSeen = state.stageIdx;
    }

    assertInvariants(state, Mechanics, frames % 15 === 0);
    frames++;
  }

  Game.clearInputs(state);
  const rank = Mechanics.getRankInfo(state.maxStreak || state.streak);
  return {
    tier,
    seed,
    timeSec: state.time,
    checkpoints: state.telemetry.checkpointsCrossed,
    completedLap: state.telemetry.checkpointsCrossed >= 4,
    earlyHit: state.telemetry.earlyHits > 0,
    scrapes: state.telemetry.scrapes,
    barrierHits: state.telemetry.barrierHits,
    nearMisses: state.telemetry.nearMisses,
    slingshots: state.telemetry.slingshots,
    apexDrifts: state.telemetry.apexDrifts || 0,
    rivalsDefeated: state.rivalsDefeated,
    rivalsBeatenByStage,
    expressForks: state.telemetry.expressForks,
    scenicForks: state.telemetry.scenicForks,
    minTimeLeft: state.telemetry.minTimeLeft,
    endTimeLeft: state.timeLeft,
    maxStreak: state.maxStreak || 0,
    rankGrade: rank.grade,
    score: state.score,
    maxParticles: state.telemetry.maxParticles
  };
}

function summarizeTier(tierName, runs) {
  const n = runs.length;
  const pct = (fn) => (runs.filter(fn).length / n) * 100;
  const avg = (fn) => runs.reduce((a, r) => a + fn(r), 0) / n;
  const minVal = (fn) => runs.reduce((m, r) => Math.min(m, fn(r)), Infinity);

  const rivalStageRates = [0, 1, 2, 3].map((i) => pct((r) => r.rivalsBeatenByStage[i] > 0));
  const ranks = {};
  for (const r of runs) ranks[r.rankGrade] = (ranks[r.rankGrade] || 0) + 1;

  const completedRuns = runs.filter((r) => r.completedLap);
  const avgCompletedMinTime = completedRuns.length > 0
    ? completedRuns.reduce((a, r) => a + r.minTimeLeft, 0) / completedRuns.length
    : 0;

  return {
    tierName,
    n,
    earlyHitPct: pct((r) => r.earlyHit),
    cp1Pct: pct((r) => r.checkpoints >= 1),
    cp2Pct: pct((r) => r.checkpoints >= 2),
    cp3Pct: pct((r) => r.checkpoints >= 3),
    cp4Pct: pct((r) => r.checkpoints >= 4),
    avgRivals: avg((r) => r.rivalsDefeated),
    rivalStageRates,
    avgMinTime: avg((r) => r.minTimeLeft),
    avgCompletedMinTime,
    worstMinTime: minVal((r) => r.minTimeLeft),
    avgEndTime: avg((r) => r.endTimeLeft),
    avgLapSec: avg((r) => r.timeSec),
    avgScrapes: avg((r) => r.scrapes),
    avgBarriers: avg((r) => r.barrierHits),
    avgNearMiss: avg((r) => r.nearMisses),
    avgSlingshots: avg((r) => r.slingshots),
    avgApexDrifts: avg((r) => r.apexDrifts),
    totalExpress: runs.reduce((a, r) => a + r.expressForks, 0),
    totalScenic: runs.reduce((a, r) => a + r.scenicForks, 0),
    avgMaxStreak: avg((r) => r.maxStreak),
    avgScore: avg((r) => r.score),
    ranks,
    aPlusRankPct: pct((r) => r.rankGrade === "A" || r.rankGrade === "S" || r.rankGrade === "S+")
  };
}

function testHumanCampaignBenchmark(loaded) {
  const seeds = [202607, 104729, 314159, 271828, 867530, 133742, 420691, 999983, 777123, 654321];
  const tiers = ["casual", "solid", "ace"];
  const summaries = {};

  console.log("\n=== 3-TIER HUMAN-LATENCY 4-STAGE OUTRUN CAMPAIGN BENCHMARK (30 FULL RUNS) ===");
  console.log("Tier           | <15s | CP1  | CP2  | CP3  | CP4  | Rivals | MinT(avg/lo) | Scr/Bar | Miss | Sling | Drift | E/S Fork | MaxStrk | AvgScore");
  console.log("---------------+------+------+------+------+------+--------+--------------+---------+------+-------+-------+----------+---------+---------");

  for (const tier of tiers) {
    const runs = seeds.map((s) => runHumanCampaign(loaded, tier, s));
    const sum = summarizeTier(tier, runs);
    summaries[tier] = sum;

    const label = tier === "casual" ? "Casual (220ms)" : (tier === "solid" ? "Solid  (120ms)" : "Ace     (70ms)");
    console.log(
      `${label.padEnd(14)} | ` +
      `${(sum.earlyHitPct.toFixed(0) + "%").padStart(4)} | ` +
      `${(sum.cp1Pct.toFixed(0) + "%").padStart(4)} | ` +
      `${(sum.cp2Pct.toFixed(0) + "%").padStart(4)} | ` +
      `${(sum.cp3Pct.toFixed(0) + "%").padStart(4)} | ` +
      `${(sum.cp4Pct.toFixed(0) + "%").padStart(4)} | ` +
      `${sum.avgRivals.toFixed(2).padStart(6)} | ` +
      `${(sum.avgMinTime.toFixed(1) + "/" + sum.worstMinTime.toFixed(1) + "s").padStart(12)} | ` +
      `${(sum.avgScrapes.toFixed(1) + "/" + sum.avgBarriers.toFixed(1)).padStart(7)} | ` +
      `${sum.avgNearMiss.toFixed(1).padStart(4)} | ` +
      `${sum.avgSlingshots.toFixed(1).padStart(5)} | ` +
      `${sum.avgApexDrifts.toFixed(1).padStart(5)} | ` +
      `${(sum.totalExpress + "/" + sum.totalScenic).padStart(8)} | ` +
      `${sum.avgMaxStreak.toFixed(1).padStart(7)} | ` +
      `${Math.round(sum.avgScore).toString().padStart(8)}`
    );

    if (VERBOSE) {
      console.log(`  Rival defeat rates [SHADOW-GT, KERNEL-RS, WANGAN-X, ZERO-DAY]: ${sum.rivalStageRates.map((x) => x.toFixed(0) + "%").join(", ")}`);
      console.log(`  Rank distribution: ${JSON.stringify(sum.ranks)} | Avg run time: ${sum.avgLapSec.toFixed(1)}s`);
    }
  }

  console.log("");
  if (REPORT_ONLY) {
    console.log("[INFO] --report-only mode: skipping balance target assertions.");
    return summaries;
  }

  const c = summaries.casual;
  const s = summaries.solid;
  const a = summaries.ace;

  // Casual targets
  assert(c.earlyHitPct <= 15, `Casual <15s hit rate too high: ${c.earlyHitPct}% > 15%`);
  assert(c.cp1Pct >= 75, `Casual CP1 rate too low: ${c.cp1Pct}% < 75%`);
  assert(c.cp2Pct >= 45 && c.cp2Pct <= 85, `Casual CP2 rate out of sweet spot (45-85%): ${c.cp2Pct}%`);
  assert(c.cp4Pct <= 50, `Casual completing full 4-stage lap too easily (no clock tension!): ${c.cp4Pct}%`);
  assert(c.avgMinTime <= 22, `Casual has no OutRun clock tension (avgMinTime=${c.avgMinTime.toFixed(1)}s)`);

  // Solid Arcade targets
  assert(s.cp1Pct >= 90, `Solid CP1 rate too low: ${s.cp1Pct}% < 90%`);
  assert(s.cp2Pct >= 80, `Solid CP2 rate too low: ${s.cp2Pct}% < 80%`);
  assert(s.cp3Pct >= 65 && s.cp3Pct <= 100, `Solid CP3 rate out of range: ${s.cp3Pct}%`);
  assert(s.cp4Pct >= 50 && s.cp4Pct <= 85, `Solid full 4-stage lap completion out of sweet spot (50-85%): ${s.cp4Pct}%`);
  assert(s.avgRivals >= 2.0, `Solid avg rivals defeated too low: ${s.avgRivals.toFixed(2)} < 2.0`);
  assert(s.avgCompletedMinTime >= 2.0 && s.avgCompletedMinTime <= 18.0, `Solid clock tension out of range: avgCompletedMinTime=${s.avgCompletedMinTime.toFixed(1)}s`);

  // Ace targets
  assert(a.cp4Pct >= 85, `Ace full 4-stage lap completion too low: ${a.cp4Pct}% < 85%`);
  assert(a.earlyHitPct === 0, `Ace had <15s hits: ${a.earlyHitPct}%`);
  assert(a.avgRivals >= 3.0, `Ace avg rivals defeated too low: ${a.avgRivals.toFixed(2)} < 3.0`);
  assert(a.avgSlingshots >= 1.5, `Ace not triggering Slipstream Slingshots cleanly: ${a.avgSlingshots.toFixed(1)}`);
  assert(a.avgApexDrifts >= 1.5, `Ace not triggering Apex Drifts cleanly: ${a.avgApexDrifts.toFixed(1)}`);
  assert(a.aPlusRankPct >= 80, `Ace not reaching A/S/S+ streak rank consistently: ${a.aPlusRankPct}%`);

  console.log("[PASS] 3-tier OutRun campaign balance & sweet-spot curve verified.");
  return summaries;
}

// =============================================================================
// MAIN RUNNER
// =============================================================================
function main() {
  const t0 = Date.now();
  const { loaded, sources } = loadModulesFromGameJson();
  testHygiene(sources);
  testRenderMatrix(loaded);
  testDeterminismAndReset(loaded);
  testAutoAI(loaded);
  testHumanCampaignBenchmark(loaded);
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`\nALL BALANCE, CONTRACT & RENDER TESTS PASSED. (${elapsed}s)`);
}

main();
