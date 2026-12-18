.pragma library

// =============================================================================
// SYMLINK SNAKE — Smooth Interpolated Neon Cyber-Snake with Smart Survival AI
// =============================================================================

var WORLD_HEIGHT = 292;
var COLS = 34;
var ROWS = 20;

var PKGS = ["+hyprland", "+neovim", "+ghostty", "+quickshell", "+btop", "+lazygit", "+fzf", "+ripgrep", "+omarchy"];
var DIRS = [
  { dx: 1, dy: 0 },   // 0 right
  { dx: 0, dy: 1 },   // 1 down
  { dx: -1, dy: 0 },  // 2 left
  { dx: 0, dy: -1 }   // 3 up
];
var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",
    phaseTimer: 0,
    stageIdx: 0,
    stageName: "OPEN FS",
    stageBannerTimer: 0,
    score: 0,
    bestScore: 0,
    eaten: 0,
    combo: 0,
    comboTimer: 0,
    overclocked: false,
    pkgIdx: 0,
    newRecordEvent: null,
    sfxQueue: [],
    walls: [],
    portals: [],
    snake: [],
    prevSnake: [],
    dir: 0,
    dirQueue: [],
    moveAccum: 0,
    stepPeriod: 0.155,
    apple: null,
    goldApple: null,
    goldTimer: 9.0,
    particles: [],
    shockwaves: [],
    popups: [],
    input: { boost: false }
  };

  resetSnake(state);
  return state;
}

var STAGE_NAMES = ["OPEN FS", "TWIN PARTITIONS", "KERNEL CROSS", "MOUNT BRACKETS"];

function buildStageWalls(state, stageIdx, safeAroundSnake) {
  var idx = ((stageIdx % STAGE_NAMES.length) + STAGE_NAMES.length) % STAGE_NAMES.length;
  state.stageIdx = idx;
  state.stageName = STAGE_NAMES[idx];
  var pts = [];
  if (idx === 1) {
    for (var y1 = 5; y1 <= 14; y1++) { pts.push({ x: 10, y: y1 }); pts.push({ x: 23, y: y1 }); }
  } else if (idx === 2) {
    for (var x2 = 13; x2 <= 20; x2++) { if (x2 !== 16 && x2 !== 17) pts.push({ x: x2, y: 10 }); }
    for (var y2 = 5; y2 <= 15; y2++) { if (y2 !== 9 && y2 !== 10 && y2 !== 11) pts.push({ x: 17, y: y2 }); }
  } else if (idx === 3) {
    var corners = [[6,4],[7,4],[8,4],[6,5],[6,6],[27,4],[26,4],[25,4],[27,5],[27,6],[6,15],[7,15],[8,15],[6,14],[6,13],[27,15],[26,15],[25,15],[27,14],[27,13]];
    for (var ci = 0; ci < corners.length; ci++) pts.push({ x: corners[ci][0], y: corners[ci][1] });
  }
  state.walls = [];
  var h = state.snake[0];
  for (var i = 0; i < pts.length; i++) {
    var pt = pts[i];
    if (safeAroundSnake && h) {
      if (Math.abs(pt.x - h.x) + Math.abs(pt.y - h.y) < 4) continue;
      if (isSnakeBody(state, pt.x, pt.y, false)) continue;
    }
    state.walls.push(pt);
  }
}

function spawnPortals(state) {
  state.portals = [];
  var candidates = [
    { a: { x: 5, y: 4 },   b: { x: 28, y: 15 } },
    { a: { x: 28, y: 4 },  b: { x: 5, y: 15 } },
    { a: { x: 8, y: 10 },  b: { x: 25, y: 10 } }
  ];
  var pick = candidates[state.stageIdx % candidates.length];
  if (!isOccupied(state, pick.a.x, pick.a.y, false) && !isOccupied(state, pick.b.x, pick.b.y, false)) {
    state.portals = [
      { x: pick.a.x, y: pick.a.y, color: "brightCyan", label: "ln" },
      { x: pick.b.x, y: pick.b.y, color: "brightMagenta", label: "->"}
    ];
  }
}

function resetSnake(state, targetStage) {
  state.snake = [
    { x: 12, y: 10 }, { x: 11, y: 10 }, { x: 10, y: 10 },
    { x: 9, y: 10 },  { x: 8, y: 10 },  { x: 7, y: 10 }
  ];
  state.prevSnake = state.snake.map(function(s) { return { x: s.x, y: s.y }; });
  state.dir = 0;
  state.dirQueue = [];
  state.moveAccum = 0;
  state.score = 0;
  state.eaten = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.overclocked = false;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.goldApple = null;
  state.goldTimer = 8.0;
  buildStageWalls(state, targetStage !== undefined ? targetStage : 0, true);
  spawnPortals(state);
  state.stageBannerTimer = 1.25;
  spawnApple(state, false);
}

function isSnakeBody(state, x, y, ignoreTail) {
  var len = state.snake.length - (ignoreTail ? 1 : 0);
  for (var i = 0; i < len; i++) {
    if (state.snake[i].x === x && state.snake[i].y === y) return true;
  }
  return false;
}

function isWall(state, x, y) {
  for (var i = 0; i < state.walls.length; i++) {
    if (state.walls[i].x === x && state.walls[i].y === y) return true;
  }
  return false;
}

function isOccupied(state, x, y, ignoreTail) {
  if (isWall(state, x, y)) return true;
  return isSnakeBody(state, x, y, ignoreTail);
}

function spawnApple(state, isGold) {
  for (var tries = 0; tries < 200; tries++) {
    var x = 1 + Math.floor(Math.random() * (COLS - 2));
    var y = 1 + Math.floor(Math.random() * (ROWS - 2));
    if (isOccupied(state, x, y, false)) continue;
    if (state.portals.length === 2 && ((state.portals[0].x === x && state.portals[0].y === y) || (state.portals[1].x === x && state.portals[1].y === y))) continue;
    if (state.apple && state.apple.x === x && state.apple.y === y) continue;
    if (isGold) {
      state.goldApple = { x: x, y: y, life: 7.5 };
    } else {
      state.apple = { x: x, y: y, label: PKGS[state.pkgIdx % PKGS.length] };
      state.pkgIdx++;
    }
    return;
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

function spawnBurst(state, gx, gy, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    var spd = 24 + Math.random() * 75;
    state.particles.push({
      x: gx, y: gy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      size: Math.random() < 0.45 ? 3 : 2, life: 0.30 + Math.random() * 0.30, maxLife: 0.60, colorKey: colorKey
    });
  }
}

function spawnPopup(state, gx, gy, text, colorKey) {
  state.popups.push({ x: gx, y: gy, vy: -20, text: text, colorKey: colorKey || "brightFg", life: 1.0, maxLife: 1.0 });
}

function spawnShockwave(state, gx, gy, maxR, colorKey) {
  state.shockwaves.push({ x: gx, y: gy, r: 4, maxR: maxR || 40, life: 0.28, maxLife: 0.28, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.boost = false;
  state.dirQueue = [];
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  var h = state.snake[0];
  spawnShockwave(state, h.x, h.y, 46, "cyan");
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  spawnPopup(state, state.snake[0].x, state.snake[0].y, "AUTO-AI MODE", "accent");
}

function restartGame(state) { resetSnake(state, 0); }
function nextStage(state) { resetSnake(state, (state.stageIdx + 1) % STAGE_NAMES.length); }
function generateRandom(state) { resetSnake(state, (state.stageIdx + 1) % STAGE_NAMES.length); }
function jumpToStage(state, idx) { resetSnake(state, Math.max(0, idx || 0)); }

function queueDir(state, newDir) {
  var lastDir = state.dirQueue.length > 0 ? state.dirQueue[state.dirQueue.length - 1] : state.dir;
  if (newDir === lastDir || ((newDir + 2) % 4) === lastDir) return;
  if (state.dirQueue.length < 2) state.dirQueue.push(newDir);
}

function setInput(state, name, active) {
  if (!state) return;
  if (active) {
    if (name === "right") queueDir(state, 0);
    else if (name === "down") queueDir(state, 1);
    else if (name === "left") queueDir(state, 2);
    else if (name === "up" || name === "rotCW") queueDir(state, 3);
  }
  if (name === "primary" || name === "secondary") state.input.boost = active;
}

// Flood-fill reachable area from (sx, sy) so AI never traps itself!
function floodCount(state, sx, sy, limit) {
  var vis = {};
  var q = [{ x: sx, y: sy }];
  vis[sx + "," + sy] = true;
  var head = 0;
  while (head < q.length && head < limit) {
    var cur = q[head++];
    for (var d = 0; d < 4; d++) {
      var nx = cur.x + DIRS[d].dx;
      var ny = cur.y + DIRS[d].dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      var k = nx + "," + ny;
      if (vis[k] || isOccupied(state, nx, ny, true)) continue;
      vis[k] = true;
      q.push({ x: nx, y: ny });
    }
  }
  return q.length;
}

function computeAiDir(state) {
  var h = state.snake[0];
  var target = state.goldApple || state.apple;
  var bestDir = state.dir;
  var bestScore = -1e9;

  // BFS shortest distance map from target
  var distMap = {};
  if (target) {
    var q = [{ x: target.x, y: target.y, d: 0 }];
    distMap[target.x + "," + target.y] = 0;
    var hi = 0;
    while (hi < q.length) {
      var cur = q[hi++];
      for (var dd = 0; dd < 4; dd++) {
        var nx = cur.x + DIRS[dd].dx, ny = cur.y + DIRS[dd].dy;
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        var k = nx + "," + ny;
        if (distMap[k] !== undefined) continue;
        if (isOccupied(state, nx, ny, true) && !(nx === h.x && ny === h.y)) continue;
        distMap[k] = cur.d + 1;
        q.push({ x: nx, y: ny, d: cur.d + 1 });
      }
    }
  }

  for (var d = 0; d < 4; d++) {
    if (((d + 2) % 4) === state.dir) continue;
    var nx2 = h.x + DIRS[d].dx;
    var ny2 = h.y + DIRS[d].dy;
    if (nx2 < 0 || nx2 >= COLS || ny2 < 0 || ny2 >= ROWS) continue;
    if (isOccupied(state, nx2, ny2, true)) continue;

    var space = floodCount(state, nx2, ny2, Math.min(110, state.snake.length + 28));
    var needSpace = Math.min(90, state.snake.length + 6);
    var dist = distMap[nx2 + "," + ny2];
    var score = 0;
    if (space < needSpace) {
      score = -500 + space * 4;
    } else if (dist !== undefined) {
      score = 200 - dist * 3 + Math.min(20, space * 0.1);
    } else {
      score = space * 1.5;
    }
    // Slight preference to continue straight for sleek geometric coils
    if (d === state.dir) score += 0.4;
    if (score > bestScore) { bestScore = score; bestDir = d; }
  }
  return bestDir;
}

function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.0) resetSnake(state);
    return;
  }

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) { state.combo = 0; state.overclocked = false; }
  }

  state.goldTimer -= dt;
  if (!state.goldApple && state.goldTimer <= 0) {
    spawnApple(state, true);
    state.goldTimer = 15.0;
  }
  if (state.goldApple) {
    state.goldApple.life -= dt;
    if (state.goldApple.life <= 0) state.goldApple = null;
  }

  var basePeriod = Math.max(0.075, 0.155 - state.eaten * 0.0022);
  var boost = state.manualMode && state.input.boost;
  state.stepPeriod = boost ? basePeriod * 0.58 : basePeriod;

  state.moveAccum += dt;
  while (state.moveAccum >= state.stepPeriod) {
    state.moveAccum -= state.stepPeriod;
    state.prevSnake = state.snake.map(function(s) { return { x: s.x, y: s.y }; });

    if (state.manualMode) {
      if (state.dirQueue.length > 0) state.dir = state.dirQueue.shift();
    } else {
      state.dir = computeAiDir(state);
    }

    var h = state.snake[0];
    var nx = h.x + DIRS[state.dir].dx;
    var ny = h.y + DIRS[state.dir].dy;

    // Symlink Portal warp! Entering Portal A emerges from Portal B cleanly!
    var warped = false;
    if (state.portals.length === 2) {
      if (nx === state.portals[0].x && ny === state.portals[0].y) {
        nx = state.portals[1].x + DIRS[state.dir].dx;
        ny = state.portals[1].y + DIRS[state.dir].dy;
        warped = true;
      } else if (nx === state.portals[1].x && ny === state.portals[1].y) {
        nx = state.portals[0].x + DIRS[state.dir].dx;
        ny = state.portals[0].y + DIRS[state.dir].dy;
        warped = true;
      }
      if (warped) {
        state.score += 75;
        spawnShockwave(state, state.portals[0].x, state.portals[0].y, 28, "brightCyan");
        spawnShockwave(state, state.portals[1].x, state.portals[1].y, 28, "brightMagenta");
        spawnPopup(state, nx, ny - 1, "SYMLINK JUMP! +75", "brightCyan");
        emitSfx(state, "dash");
      }
    }

    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || isOccupied(state, nx, ny, true)) {
      state.phase = "gameover";
      state.phaseTimer = 0;
      state.shakeMag = 4.5; state.shakeTime = 0.25;
      spawnBurst(state, h.x, h.y, "brightRed", 22);
      spawnPopup(state, h.x, h.y, "BROKEN SYMLINK!", "brightRed");
      emitSfx(state, "gameover");
      break;
    }

    var ateNormal = state.apple && nx === state.apple.x && ny === state.apple.y;
    var ateGold = state.goldApple && nx === state.goldApple.x && ny === state.goldApple.y;

    state.snake.unshift({ x: nx, y: ny });
    if (!ateNormal && !ateGold) {
      state.snake.pop();
    } else {
      // Keep prevSnake same length for silky interpolation
      state.prevSnake.push({ x: state.prevSnake[state.prevSnake.length - 1].x, y: state.prevSnake[state.prevSnake.length - 1].y });
      state.eaten++;
      state.combo++;
      state.comboTimer = 4.2;
      if (state.combo >= 4 && !state.overclocked) {
        state.overclocked = true;
        spawnPopup(state, nx, ny - 1, "OVERCLOCKED!", "brightCyan");
      }
      if (ateGold) {
        state.score += 300;
        spawnShockwave(state, nx, ny, 48, "brightYellow");
        spawnBurst(state, nx, ny, "brightYellow", 16);
        spawnPopup(state, nx, ny, "CLOCK BOOST +300", "brightYellow");
        emitSfx(state, "levelup");
        state.goldApple = null;
      } else {
        var pts = 50 * (state.overclocked ? 2 : 1);
        state.score += pts;
        spawnBurst(state, nx, ny, "brightGreen", 10);
        spawnPopup(state, nx, ny, state.apple.label, "brightGreen");
        emitSfx(state, "pkg", state.combo);
        if (state.eaten > 0 && state.eaten % 10 === 0) {
          buildStageWalls(state, state.stageIdx + 1, true);
          spawnPortals(state);
          state.stageBannerTimer = 1.45;
          spawnPopup(state, nx, ny - 1, "STAGE: " + state.stageName, "accent");
          emitSfx(state, "levelup");
        }
        spawnApple(state, false);
      }
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        state.newRecordEvent = { bestScore: state.bestScore };
      }
    }
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i]; p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += (p.vx * dt) / 12; p.y += (p.vy * dt) / 12;
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s]; sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(s, 1); continue; }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var j = state.popups.length - 1; j >= 0; j--) {
    var pop = state.popups[j]; pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(j, 1); continue; }
    pop.y += (pop.vy * dt) / 12;
  }
}

function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "brightRed": return pal.brightRed;
    case "brightYellow": return pal.brightYellow;
    case "brightGreen": return pal.brightGreen;
    case "brightCyan": return pal.brightCyan;
    case "brightMagenta": return pal.brightMagenta;
    default: return pal.brightFg;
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
  grad.addColorStop(0.55, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.scale(scale, scale);

  var cell = 12;
  var boardW = COLS * cell; // 408
  var boardH = ROWS * cell; // 240
  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - boardW) * 0.5 + shakeX);
  var oy = Math.round(30 + shakeY);

  // Arena backdrop & subtle grid
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.86;
  ctx.fillRect(ox, oy, boardW, boardH);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.5 : 0.35;
  ctx.lineWidth = 1;
  for (var c = 1; c < COLS; c++) {
    ctx.beginPath(); ctx.moveTo(ox + c * cell + 0.5, oy); ctx.lineTo(ox + c * cell + 0.5, oy + boardH); ctx.stroke();
  }
  for (var r = 1; r < ROWS; r++) {
    ctx.beginPath(); ctx.moveTo(ox, oy + r * cell + 0.5); ctx.lineTo(ox + boardW, oy + r * cell + 0.5); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = state.overclocked ? pal.brightCyan : pal.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 1, oy - 1, boardW + 2, boardH + 2);

  // Stage Obstacle Walls
  for (var wi = 0; wi < state.walls.length; wi++) {
    var wl = state.walls[wi];
    var wx = ox + wl.x * cell + 1, wy = oy + wl.y * cell + 1;
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(wx, wy, cell - 2, cell - 2);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(wx + 0.5, wy + 0.5, cell - 3, cell - 3);
  }

  // Linked Symlink Portals (ln -s)
  if (state.portals.length === 2) {
    for (var pti = 0; pti < 2; pti++) {
      var prt = state.portals[pti];
      var px = ox + (prt.x + 0.5) * cell;
      var py = oy + (prt.y + 0.5) * cell;
      var pr = 4.6 + Math.sin(state.time * 7 + pti * Math.PI) * 0.8;
      ctx.strokeStyle = palColor(pal, prt.color);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = palColor(pal, prt.color);
      ctx.beginPath(); ctx.arc(px, py, pr - 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Package Apple
  if (state.apple) {
    var ax = ox + (state.apple.x + 0.5) * cell;
    var ay = oy + (state.apple.y + 0.5) * cell;
    var pulse = 4.2 + Math.sin(state.time * 6) * 0.8;
    ctx.fillStyle = pal.brightGreen;
    ctx.beginPath();
    ctx.moveTo(ax, ay - pulse); ctx.lineTo(ax + pulse, ay);
    ctx.lineTo(ax, ay + pulse); ctx.lineTo(ax - pulse, ay);
    ctx.closePath(); ctx.fill();
  }

  // Golden Clock Apple
  if (state.goldApple) {
    var gx = ox + (state.goldApple.x + 0.5) * cell;
    var gy = oy + (state.goldApple.y + 0.5) * cell;
    ctx.fillStyle = pal.brightYellow;
    ctx.beginPath(); ctx.arc(gx, gy, 4.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(gx - 0.5, gy - 3, 1.5, 3);
    ctx.fillRect(gx, gy - 0.5, 2.5, 1.5);
  }

  // Smoothly interpolated glowing cyber-snake!
  var frac = state.phase === "playing" ? Math.min(1, state.moveAccum / Math.max(0.001, state.stepPeriod)) : 1;
  for (var i = state.snake.length - 1; i >= 0; i--) {
    var cur = state.snake[i];
    var prv = state.prevSnake[i] || cur;
    var jumped = Math.abs(cur.x - prv.x) + Math.abs(cur.y - prv.y) > 2;
    var ix = jumped ? cur.x : (prv.x + (cur.x - prv.x) * frac);
    var iy = jumped ? cur.y : (prv.y + (cur.y - prv.y) * frac);
    var sx = ox + ix * cell + 1;
    var sy = oy + iy * cell + 1;
    var sz = cell - 2;

    var ratio = i / Math.max(1, state.snake.length - 1);
    ctx.fillStyle = i === 0 ? pal.brightCyan : (ratio < 0.45 ? pal.accent : pal.brightGreen);
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
    ctx.fillStyle = pal.darkerBg;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(Math.round(sx + 2), Math.round(sy + 2), sz - 4, sz - 4);
    ctx.globalAlpha = 1;

    if (i === 0) {
      // Eyes on head
      var dx = DIRS[state.dir].dx, dy = DIRS[state.dir].dy;
      ctx.fillStyle = pal.darkerBg;
      ctx.fillRect(Math.round(sx + 4 + dx * 2 - dy * 2), Math.round(sy + 4 + dy * 2 - dx * 2), 2, 2);
      ctx.fillRect(Math.round(sx + 4 + dx * 2 + dy * 2), Math.round(sy + 4 + dy * 2 + dx * 2), 2, 2);
    }
  }

  // Effects
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox + (sw.x + 0.5) * cell, oy + (sw.y + 0.5) * cell, sw.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(ox + (pt.x + 0.5) * cell), Math.round(oy + (pt.y + 0.5) * cell), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(ox + (pop.x + 0.5) * cell) + 1, Math.round(oy + (pop.y + 0.5) * cell) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(ox + (pop.x + 0.5) * cell), Math.round(oy + (pop.y + 0.5) * cell));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.fillStyle = state.overclocked ? pal.brightCyan : pal.brightGreen;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("SYMLINK SNAKE", 24, 14);
  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = pal.brightGreen;
  ctx.fillText("LENGTH " + state.snake.length + "  •  PKGS " + state.eaten, viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 224, 38, "PLAYER 1 JOINED!", "WASD/ARROWS STEER • SPACE TURBO • ESC EXIT", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "BROKEN SYMLINK!", "LENGTH " + state.snake.length + "  •  SCORE " + state.score, pal.brightRed, pal, 1);
  } else if (state.stageBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 186, 24, "FS " + (state.stageIdx + 1) + " • " + state.stageName, "", pal.accent, pal, Math.min(1, state.stageBannerTimer * 1.6));
  }
  if (state.themeToastTimer > 0) {
    var toastY = state.dropInBannerTimer > 0 ? 108 : ((state.stageBannerTimer > 0 || state.waveBannerTimer > 0 || state.sectorBannerTimer > 0 || state.workspaceBannerTimer > 0) ? 88 : 56);
    drawBanner(ctx, viewW, toastY, 168, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // Bottom Hint Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, WORLD_HEIGHT - 14, viewW, 14);
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[WASD/ARROWS] STEER  [SPACE] TURBO  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
