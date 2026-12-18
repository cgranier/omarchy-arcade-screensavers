.pragma library

.import "pieces.js" as Pieces

var WORLD_HEIGHT = 292;
var BOARD_COLS = 10;
var BOARD_ROWS = 22;     // Top 2 rows are hidden spawn buffer
var VISIBLE_ROWS = 20;
var HIDDEN_ROWS = 2;

var DAS_DELAY = 0.135;   // Initial auto-shift delay (s)
var ARR_RATE = 0.032;    // Auto-repeat rate (s)
var LOCK_DELAY = 0.52;   // Grace time before piece locks on floor (s)
var MAX_LOCK_RESETS = 15;

var CLEAR_TITLES = [
  "",
  "TILED!",
  "DOUBLE SPLIT!",
  "TRIPLE WORKSPACE!",
  "4x HYPR-CLEAR!"
];

var APP_CLEAR_FLAVOR = [
  "hyprctl dispatch killactive",
  "workspace cleaned!",
  "0 floating windows!",
  "gaps aligned!",
  "focus restored!",
  "monocle optimized!"
];

function createEmptyBoard() {
  var grid = [];
  for (var r = 0; r < BOARD_ROWS; r++) {
    var row = [];
    for (var c = 0; c < BOARD_COLS; c++) row.push(null);
    grid.push(row);
  }
  return grid;
}

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var seed = (opts.initialSeed && opts.initialSeed > 0)
    ? opts.initialSeed
    : (Math.floor(Math.random() * 899999) + 100000);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Pieces.createRng(seed),
    time: 0,
    runTime: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    workspaceBannerTimer: 0,
    workspaceBannerText: "",
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "accent",
    shakeTime: 0,
    shakeMag: 0,
    boardBounceY: 0,
    boardBounceVy: 0,
    phase: "playing",       // "playing" | "clearing" | "gameover"
    phaseTimer: 0,
    clearingRows: [],
    clearAnimTimer: 0,
    board: createEmptyBoard(),
    nextGroupId: 1,
    bag: [],
    queue: [],
    holdKind: null,
    holdUsed: false,
    active: null,           // { kind, rot, x, y, groupId, lastAction }
    gravityAccum: 0,
    lockTimer: 0,
    lockResets: 0,
    score: 0,
    bestScore: 0,
    lines: 0,
    level: 1,
    workspace: 1,
    combo: -1,
    b2bCount: 0,
    overclocked: false,
    overclockMeter: 0,      // 0..100
    piecesPlaced: 0,
    flavorIdx: 0,
    newRecordFlag: false,
    newRecordEvent: null,
    sfxQueue: [],
    input: {
      left: false,
      right: false,
      down: false,
      leftLatch: false,
      rightLatch: false,
      dasDir: 0,
      dasTimer: 0,
      arrTimer: 0,
      rotCWPressed: false,
      rotCCWPressed: false,
      hardDropPressed: false,
      holdPressed: false
    },
    ai: {
      plan: null,           // { useHold, targetRot, targetX, phase }
      stepTimer: 0
    },
    particles: [],
    dropTrails: [],
    shockwaves: [],
    popups: [],
    bgWindows: [],
    stars: []
  };

  initBackdrop(state);
  refillQueue(state);
  spawnNextPiece(state);
  return state;
}

function initBackdrop(state) {
  state.stars = [];
  for (var i = 0; i < 48; i++) {
    state.stars.push({
      x: (i * 97 + 19) % 620,
      y: 26 + ((i * 53 + 11) % 245),
      size: (i % 5 === 0) ? 2 : 1,
      phase: i * 0.65
    });
  }
  state.bgWindows = [];
  for (var w = 0; w < 8; w++) {
    state.bgWindows.push({
      x: (w * 89 + 14) % 560,
      y: 34 + (w % 4) * 58,
      w: 44 + (w % 3) * 18,
      h: 28 + ((w + 1) % 3) * 14,
      speed: 4 + (w % 3) * 2.5,
      label: Pieces.PIECE_META[Pieces.PIECE_KINDS[w % 7]].name
    });
  }
}

function loadSavedScores(state, obj) {
  if (!state || !obj || typeof obj !== "object") return;
  var best = Number(obj.bestScore || obj.hyprBlocksBest || 0);
  if (isFinite(best) && best > state.bestScore) state.bestScore = best;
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
  }
}

function emitSfx(state, name, extra) {
  if (!state || !state.sfxQueue) return;
  if (state.sfxQueue.length < 16) state.sfxQueue.push({ name: name, extra: extra || 0 });
}

function triggerShake(state, mag, dur) {
  state.shakeMag = Math.max(state.shakeMag, mag);
  state.shakeTime = Math.max(state.shakeTime, dur);
}

function spawnPopup(state, x, y, text, colorKey, scale) {
  state.popups.push({
    x: x, y: y, vy: -24, text: text, colorKey: colorKey || "brightFg",
    scale: scale || 1, life: 1.15, maxLife: 1.15
  });
}

function spawnShockwave(state, x, y, maxR, colorKey) {
  state.shockwaves.push({
    x: x, y: y, r: 6, maxR: maxR || 54, life: 0.30, maxLife: 0.30, colorKey: colorKey || "cyan"
  });
}

function spawnBurst(state, x, y, colorKey, count) {
  for (var i = 0; i < count; i++) {
    var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    var spd = 30 + Math.random() * 110;
    state.particles.push({
      x: x, y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 30,
      size: Math.random() < 0.45 ? 3 : 2,
      life: 0.32 + Math.random() * 0.40,
      maxLife: 0.72,
      colorKey: colorKey,
      gravity: 220
    });
  }
}

function resetRun(state, keepManual) {
  state.board = createEmptyBoard();
  state.nextGroupId = 1;
  state.bag = [];
  state.queue = [];
  state.holdKind = null;
  state.holdUsed = false;
  state.active = null;
  state.gravityAccum = 0;
  state.lockTimer = 0;
  state.lockResets = 0;
  state.score = 0;
  state.lines = 0;
  state.level = 1;
  state.workspace = 1;
  state.combo = -1;
  state.b2bCount = 0;
  state.overclocked = false;
  state.overclockMeter = 0;
  state.piecesPlaced = 0;
  state.runTime = 0;
  state.newRecordFlag = false;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.clearingRows = [];
  state.clearAnimTimer = 0;
  state.particles = [];
  state.dropTrails = [];
  state.shockwaves = [];
  state.popups = [];
  state.ai.plan = null;
  state.ai.stepTimer = 0.08;
  if (!keepManual) state.manualMode = false;
  clearInputs(state);
  refillQueue(state);
  spawnNextPiece(state);
}

function restartGame(state) {
  resetRun(state, state.manualMode);
  spawnPopup(state, 0, -24, "WORKSPACE RESET", "accent", 1);
}

function generateRandom(state, optionalSeed) {
  state.seed = optionalSeed || (Math.floor(Math.random() * 899999) + 100000);
  state.rng = Pieces.createRng(state.seed);
  resetRun(state, state.manualMode);
  spawnPopup(state, 0, -24, "SEED #" + state.seed, "cyan", 1);
}

function nextStage(state) {
  state.level = Math.min(15, state.level + 1);
  state.workspace = ((state.level - 1) % 9) + 1;
  state.workspaceBannerText = "WORKSPACE " + state.workspace + "  •  LVL " + state.level;
  state.workspaceBannerTimer = 1.4;
  emitSfx(state, "levelup");
}

function jumpToStage(state, idx) {
  var lvl = Math.max(1, Math.min(9, (idx || 0) + 1));
  state.level = lvl;
  state.workspace = lvl;
  state.workspaceBannerText = "WORKSPACE " + state.workspace + "  •  LVL " + state.level;
  state.workspaceBannerTimer = 1.4;
  emitSfx(state, "levelup");
}

function clearInputs(state) {
  if (!state || !state.input) return;
  var inp = state.input;
  inp.left = false;
  inp.right = false;
  inp.down = false;
  inp.leftLatch = false;
  inp.rightLatch = false;
  inp.dasDir = 0;
  inp.dasTimer = 0;
  inp.arrTimer = 0;
  inp.rotCWPressed = false;
  inp.rotCCWPressed = false;
  inp.hardDropPressed = false;
  inp.holdPressed = false;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.ai.plan = null;
  state.dropInBannerTimer = 1.65;
  state.workspaceBannerTimer = 0;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
  state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.06);
  state.impactFlashColor = "cyan";
  spawnShockwave(state, 0, 0, 74, "cyan");
  spawnBurst(state, 0, 0, "cyan", 18);
  emitSfx(state, "dropin");
  triggerShake(state, 3.5, 0.18);
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) {
    triggerDropIn(state);
    return;
  }
  state.manualMode = false;
  clearInputs(state);
  state.ai.plan = null;
  state.ai.stepTimer = 0.06;
  spawnPopup(state, 0, -28, "AUTO-AI MODE", "accent", 1);
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  var inp = state.input;
  if (name === "left") {
    if (active && !inp.left) {
      inp.leftLatch = true;
      inp.dasDir = -1;
      inp.dasTimer = 0;
      inp.arrTimer = 0;
    } else if (!active && inp.dasDir === -1) {
      inp.dasDir = inp.right ? 1 : 0;
      inp.dasTimer = 0;
      inp.arrTimer = 0;
    }
    inp.left = active;
  } else if (name === "right") {
    if (active && !inp.right) {
      inp.rightLatch = true;
      inp.dasDir = 1;
      inp.dasTimer = 0;
      inp.arrTimer = 0;
    } else if (!active && inp.dasDir === 1) {
      inp.dasDir = inp.left ? -1 : 0;
      inp.dasTimer = 0;
      inp.arrTimer = 0;
    }
    inp.right = active;
  } else if (name === "down") {
    inp.down = active;
  } else if (name === "rotCW" || name === "up") {
    if (active) inp.rotCWPressed = true;
  } else if (name === "rotCCW") {
    if (active) inp.rotCCWPressed = true;
  } else if (name === "primary") {
    if (active) inp.hardDropPressed = true;
  } else if (name === "hold" || name === "secondary") {
    if (active) inp.holdPressed = true;
  }
}

// =============================================================================
// BOARD & PIECE HELPERS
// =============================================================================
function refillQueue(state) {
  while (state.queue.length < 7) {
    if (state.bag.length === 0) state.bag = Pieces.makeShuffledBag(state.rng);
    state.queue.push(state.bag.pop());
  }
}

function collides(board, kind, rot, px, py) {
  var cells = Pieces.getCells(kind, rot);
  for (var i = 0; i < cells.length; i++) {
    var cx = px + cells[i][0];
    var cy = py + cells[i][1];
    if (cx < 0 || cx >= BOARD_COLS || cy >= BOARD_ROWS) return true;
    if (cy >= 0 && board[cy][cx] !== null) return true;
  }
  return false;
}

function getGhostY(board, kind, rot, px, py) {
  var gy = py;
  while (!collides(board, kind, rot, px, gy + 1)) gy++;
  return gy;
}

function spawnNextPiece(state, overrideKind) {
  refillQueue(state);
  var kind = overrideKind || state.queue.shift();
  refillQueue(state);
  var startX = 3;
  var startY = (kind === "I") ? 0 : 1;
  state.active = {
    kind: kind,
    rot: 0,
    x: startX,
    y: startY,
    groupId: state.nextGroupId++,
    lastAction: "spawn"
  };
  state.gravityAccum = 0;
  state.lockTimer = 0;
  state.lockResets = 0;
  state.ai.plan = null;

  if (collides(state.board, kind, 0, startX, startY)) {
    // Try nudging 1 row higher into hidden buffer before declaring top-out
    if (!collides(state.board, kind, 0, startX, startY - 1)) {
      state.active.y = startY - 1;
    } else {
      triggerGameOver(state);
    }
  }
}

function triggerGameOver(state) {
  state.phase = "gameover";
  state.phaseTimer = 0;
  state.active = null;
  triggerShake(state, 5.0, 0.35);
  emitSfx(state, "gameover");
  // Shatter top tiles into particles for drama
  for (var r = HIDDEN_ROWS; r < BOARD_ROWS; r += 2) {
    for (var c = 0; c < BOARD_COLS; c += 2) {
      if (state.board[r][c]) {
        var meta = Pieces.PIECE_META[state.board[r][c].kind];
        spawnBurst(state, (c - 4.5) * 11, (r - HIDDEN_ROWS - 9.5) * 11, meta.bright, 2);
      }
    }
  }
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordFlag = true;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function tryMove(state, dx, dy) {
  var a = state.active;
  if (!a) return false;
  if (!collides(state.board, a.kind, a.rot, a.x + dx, a.y + dy)) {
    a.x += dx;
    a.y += dy;
    a.lastAction = "move";
    if (dx !== 0 && state.lockTimer > 0 && state.lockResets < MAX_LOCK_RESETS) {
      state.lockTimer = 0;
      state.lockResets++;
    }
    return true;
  }
  return false;
}

function tryRotate(state, dir) {
  var a = state.active;
  if (!a) return false;
  var fromRot = a.rot;
  var toRot = (((fromRot + dir) % 4) + 4) % 4;
  var kicks = Pieces.getKicks(a.kind, fromRot, toRot);
  for (var i = 0; i < kicks.length; i++) {
    var kx = kicks[i][0];
    var ky = kicks[i][1];
    if (!collides(state.board, a.kind, toRot, a.x + kx, a.y + ky)) {
      a.rot = toRot;
      a.x += kx;
      a.y += ky;
      a.lastAction = "rotate";
      if (state.lockTimer > 0 && state.lockResets < MAX_LOCK_RESETS) {
        state.lockTimer = 0;
        state.lockResets++;
      }
      emitSfx(state, "rotate");
      return true;
    }
  }
  return false;
}

function doHold(state) {
  if (!state.active || state.holdUsed) return false;
  var curKind = state.active.kind;
  state.holdUsed = true;
  emitSfx(state, "hold");
  if (state.holdKind) {
    var swap = state.holdKind;
    state.holdKind = curKind;
    spawnNextPiece(state, swap);
  } else {
    state.holdKind = curKind;
    spawnNextPiece(state);
  }
  return true;
}

function isTSpin(state) {
  var a = state.active;
  if (!a || a.kind !== "T" || a.lastAction !== "rotate") return false;
  // Center of T in 3x3 SRS box is (a.x + 1, a.y + 1)
  var cx = a.x + 1;
  var cy = a.y + 1;
  var corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  var filled = 0;
  for (var i = 0; i < corners.length; i++) {
    var x = cx + corners[i][0];
    var y = cy + corners[i][1];
    if (x < 0 || x >= BOARD_COLS || y < 0 || y >= BOARD_ROWS || state.board[y][x] !== null) {
      filled++;
    }
  }
  return filled >= 3;
}

function hardDrop(state) {
  var a = state.active;
  if (!a) return;
  var startY = a.y;
  var targetY = getGhostY(state.board, a.kind, a.rot, a.x, a.y);
  var dist = targetY - startY;

  // Record vertical neon hard-drop trail!
  if (dist > 0) {
    var cells = Pieces.getCells(a.kind, a.rot);
    var minC = 99, maxC = -1;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i][0] < minC) minC = cells[i][0];
      if (cells[i][0] > maxC) maxC = cells[i][0];
    }
    state.dropTrails.push({
      col: a.x + minC,
      spanCols: (maxC - minC + 1),
      topRow: Math.max(HIDDEN_ROWS, startY),
      botRow: targetY + 1,
      colorKey: Pieces.PIECE_META[a.kind].bright,
      life: 0.22,
      maxLife: 0.22
    });
    state.score += dist * 2;
    spawnBurst(state, (a.x + (minC + maxC) * 0.5 - 4.5) * 11, (targetY - HIDDEN_ROWS - 9.5) * 11, Pieces.PIECE_META[a.kind].bright, 5);
  }

  a.y = targetY;
  state.boardBounceVy = Math.max(state.boardBounceVy, 42);
  emitSfx(state, "drop");
  lockActivePiece(state);
}

function lockActivePiece(state) {
  var a = state.active;
  if (!a) return;
  var tspin = isTSpin(state);
  var cells = Pieces.getCells(a.kind, a.rot);
  var meta = Pieces.PIECE_META[a.kind];

  var avgCol = 0, avgRow = 0;
  for (var i = 0; i < cells.length; i++) {
    var cx = a.x + cells[i][0];
    var cy = a.y + cells[i][1];
    if (cy >= 0 && cy < BOARD_ROWS && cx >= 0 && cx < BOARD_COLS) {
      state.board[cy][cx] = {
        kind: a.kind,
        groupId: a.groupId
      };
    }
    avgCol += cx;
    avgRow += cy;
  }
  avgCol /= 4;
  avgRow /= 4;

  // Subtle landing dust
  spawnBurst(state, (avgCol - 4.5) * 11, (avgRow - HIDDEN_ROWS - 9.5) * 11, meta.color, 5);
  emitSfx(state, "lock");

  state.piecesPlaced++;
  state.holdUsed = false;
  state.active = null;

  // Find full rows
  var fullRows = [];
  for (var r = 0; r < BOARD_ROWS; r++) {
    var full = true;
    for (var c = 0; c < BOARD_COLS; c++) {
      if (state.board[r][c] === null) { full = false; break; }
    }
    if (full) fullRows.push(r);
  }

  if (fullRows.length > 0) {
    state.combo++;
    var n = fullRows.length;
    var isDifficult = (n === 4 || tspin);
    if (isDifficult) state.b2bCount++;
    else state.b2bCount = 0;

    state.overclockMeter = Math.min(100, state.overclockMeter + n * 18 + (isDifficult ? 22 : 0) + state.combo * 8);
    if (state.overclockMeter >= 75 || state.combo >= 2 || state.b2bCount >= 2) {
      if (!state.overclocked) {
        state.overclocked = true;
        spawnPopup(state, 0, -48, "OVERCLOCKED!", "green", 1.1);
        spawnShockwave(state, 0, 0, 72, "green");
      }
    }

    var basePts = tspin
      ? ([0, 800, 1200, 1600, 2000][n] || 800)
      : ([0, 100, 300, 500, 800][n] || 100);
    var mult = state.level * (state.b2bCount >= 2 ? 1.5 : 1.0) * (state.overclocked ? 1.5 : 1.0);
    var pts = Math.round(basePts * mult) + Math.max(0, state.combo) * 50 * state.level;
    state.score += pts;

    // Popups & juice!
    var midRow = fullRows[Math.floor(fullRows.length / 2)];
    var py = (midRow - HIDDEN_ROWS - 9.5) * 11;
    var title = tspin
      ? ("T-SPIN " + (n === 1 ? "SINGLE!" : (n === 2 ? "DOUBLE!" : "TRIPLE!")))
      : (CLEAR_TITLES[n] || "CLEARED!");
    var colKey = (n === 4 || tspin) ? "brightCyan" : (n >= 2 ? "brightGreen" : "accent");
    spawnPopup(state, 0, py - 8, title, colKey, (n === 4 || tspin) ? 1.2 : 1.0);
    if (state.combo >= 1) {
      spawnPopup(state, 0, py + 6, "COMBO x" + (state.combo + 1) + "  +" + pts, "brightYellow", 0.9);
    } else if (n === 4) {
      var fl = APP_CLEAR_FLAVOR[state.flavorIdx % APP_CLEAR_FLAVOR.length];
      state.flavorIdx++;
      spawnPopup(state, 0, py + 7, fl, "brightFg", 0.85);
    }

    // Impact crunch!
    state.hitstopTimer = (n === 4 || tspin) ? 0.068 : (n >= 2 ? 0.042 : 0.022);
    state.impactFlashTimer = (n === 4 || tspin) ? 0.075 : (n >= 2 ? 0.04 : 0);
    state.impactFlashColor = (n === 4) ? "brightCyan" : (tspin ? "brightMagenta" : "accent");
    triggerShake(state, (n === 4 || tspin) ? 4.5 : (n * 1.1), (n === 4) ? 0.24 : 0.12);
    if (n >= 3 || tspin) spawnShockwave(state, 0, py, n === 4 ? 86 : 58, colKey);

    // Emit audio cue
    if (tspin) emitSfx(state, "tspin", n);
    else if (n === 4) emitSfx(state, "tetris", state.combo);
    else emitSfx(state, "clear" + n, state.combo);

    // Enter quick row-flash/laser-sweep clear phase
    state.clearingRows = fullRows;
    state.clearAnimTimer = (n === 4 || tspin) ? 0.22 : 0.14;
    state.phase = "clearing";
  } else {
    state.combo = -1;
    state.overclockMeter = Math.max(0, state.overclockMeter - 6);
    if (state.overclockMeter <= 15) state.overclocked = false;
    checkHighScore(state);
    spawnNextPiece(state);
  }
}

function finishRowClear(state) {
  var cleared = state.clearingRows.length;
  var rowSet = {};
  for (var i = 0; i < state.clearingRows.length; i++) {
    var r = state.clearingRows[i];
    rowSet[r] = true;
    var py = (r - HIDDEN_ROWS - 9.5) * 11;
    for (var c = 0; c < BOARD_COLS; c++) {
      var cell = state.board[r][c];
      if (cell) {
        var meta = Pieces.PIECE_META[cell.kind];
        spawnBurst(state, (c - 4.5) * 11, py, meta.bright, 3);
      }
    }
  }

  var newBoard = [];
  for (var y = 0; y < BOARD_ROWS; y++) {
    if (!rowSet[y]) newBoard.push(state.board[y]);
  }
  while (newBoard.length < BOARD_ROWS) {
    var empty = [];
    for (var x = 0; x < BOARD_COLS; x++) empty.push(null);
    newBoard.unshift(empty);
  }
  state.board = newBoard;
  state.clearingRows = [];

  // Perfect / All Clear check!
  var allEmpty = true;
  for (var ay = 0; ay < BOARD_ROWS && allEmpty; ay++) {
    for (var ax = 0; ax < BOARD_COLS; ax++) {
      if (state.board[ay][ax] !== null) { allEmpty = false; break; }
    }
  }
  if (allEmpty) {
    state.score += 1800 * state.level;
    spawnPopup(state, 0, -10, "ALL CLEAR! +1800", "brightYellow", 1.2);
    spawnShockwave(state, 0, 0, 92, "brightYellow");
  }

  var prevLevel = state.level;
  state.lines += cleared;
  state.level = Math.min(15, 1 + Math.floor(state.lines / 10));
  if (state.level > prevLevel) {
    state.workspace = ((state.level - 1) % 9) + 1;
    state.workspaceBannerText = "WORKSPACE " + state.workspace + "  •  LVL " + state.level;
    state.workspaceBannerTimer = 1.65;
    emitSfx(state, "levelup");
  }

  checkHighScore(state);
  state.phase = "playing";
  spawnNextPiece(state);
}

function checkHighScore(state) {
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordFlag = true;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

// =============================================================================
// DELLACHERIE / HEURISTIC AUTO-AI SOLVER (Hypnotic Tetris Master!)
// =============================================================================
function evaluatePlacement(board, kind, rot, px) {
  var py = 0;
  if (collides(board, kind, rot, px, py)) return -1e9;
  var dropY = getGhostY(board, kind, rot, px, py);
  var cells = Pieces.getCells(kind, rot);

  // Copy occupancy as lightweight bitmask per row (10 bits per row -> ultra fast!)
  var rows = new Array(BOARD_ROWS);
  for (var r = 0; r < BOARD_ROWS; r++) {
    var mask = 0;
    var br = board[r];
    for (var c = 0; c < BOARD_COLS; c++) {
      if (br[c] !== null) mask |= (1 << c);
    }
    rows[r] = mask;
  }

  var landingSum = 0;
  for (var i = 0; i < 4; i++) {
    var cx = px + cells[i][0];
    var cy = dropY + cells[i][1];
    if (cy < 0 || cy >= BOARD_ROWS || cx < 0 || cx >= BOARD_COLS) return -1e9;
    rows[cy] |= (1 << cx);
    landingSum += (BOARD_ROWS - cy);
  }
  var landingHeight = landingSum / 4.0;

  // Count and remove full lines
  var fullMask = (1 << BOARD_COLS) - 1;
  var linesCleared = 0;
  var compact = [];
  for (var r2 = 0; r2 < BOARD_ROWS; r2++) {
    if (rows[r2] === fullMask) linesCleared++;
    else compact.push(rows[r2]);
  }
  while (compact.length < BOARD_ROWS) compact.unshift(0);

  // Compute column heights, holes, transitions, wells, bumpiness
  var colHeights = new Array(BOARD_COLS);
  var holes = 0;
  var colTrans = 0;
  var rowTrans = 0;
  var maxHeight = 0;

  for (var c2 = 0; c2 < BOARD_COLS; c2++) {
    var bit = 1 << c2;
    var seen = false;
    var prevFilled = 1; // Floor is filled
    var h = 0;
    for (var ry = BOARD_ROWS - 1; ry >= 0; ry--) {
      var filled = (compact[ry] & bit) ? 1 : 0;
      if (filled !== prevFilled) colTrans++;
      prevFilled = filled;
      if (filled) h = BOARD_ROWS - ry;
    }
    if (prevFilled === 1) colTrans++;
    colHeights[c2] = h;
    if (h > maxHeight) maxHeight = h;

    for (var ry2 = 0; ry2 < BOARD_ROWS; ry2++) {
      if (compact[ry2] & bit) seen = true;
      else if (seen) holes++;
    }
  }

  for (var r3 = 0; r3 < BOARD_ROWS; r3++) {
    var m = compact[r3];
    var prev = 1; // Left wall
    for (var c3 = 0; c3 < BOARD_COLS; c3++) {
      var f = (m & (1 << c3)) ? 1 : 0;
      if (f !== prev) rowTrans++;
      prev = f;
    }
    if (prev === 0) rowTrans++; // Right wall
  }

  var bumpiness = 0;
  var wells = 0;
  for (var c4 = 0; c4 < BOARD_COLS; c4++) {
    if (c4 < BOARD_COLS - 1) bumpiness += Math.abs(colHeights[c4] - colHeights[c4 + 1]);
    var leftH = (c4 === 0) ? 20 : colHeights[c4 - 1];
    var rightH = (c4 === BOARD_COLS - 1) ? 20 : colHeights[c4 + 1];
    var minSide = Math.min(leftH, rightH);
    if (minSide > colHeights[c4]) {
      var depth = minSide - colHeights[c4];
      // Allow a single clean right-hand Tetris well when stack is low!
      if (c4 === BOARD_COLS - 1 && maxHeight <= 11 && depth <= 4) {
        wells += depth * 0.25;
      } else {
        wells += (depth * (depth + 1)) * 0.5;
      }
    }
  }

  // Reward 4-line Tetrises strongly, penalize holes & height aggressively
  var lineScore = [0, 3.4, 8.2, 14.5, 32.0][linesCleared] || 0;
  return (
    lineScore
    - 4.50 * landingHeight
    - 7.90 * holes
    - 3.22 * rowTrans
    - 9.35 * colTrans
    - 3.38 * wells
    - 1.45 * bumpiness
    - (maxHeight > 13 ? (maxHeight - 13) * 10.0 : 0)
  );
}

function findBestPlanForKind(board, kind) {
  var bestScore = -1e12;
  var best = null;
  var maxRots = (kind === "O") ? 1 : ((kind === "I" || kind === "S" || kind === "Z") ? 2 : 4);
  for (var rot = 0; rot < maxRots; rot++) {
    for (var px = -2; px < BOARD_COLS + 2; px++) {
      var sc = evaluatePlacement(board, kind, rot, px);
      if (sc > bestScore) {
        bestScore = sc;
        best = { targetRot: rot, targetX: px, score: sc };
      }
    }
  }
  return best;
}

function computeAiPlan(state) {
  if (!state.active) return null;
  var curBest = findBestPlanForKind(state.board, state.active.kind);
  var bestPlan = curBest ? { useHold: false, targetRot: curBest.targetRot, targetX: curBest.targetX, score: curBest.score } : null;

  if (!state.holdUsed) {
    var altKind = state.holdKind || (state.queue.length > 0 ? state.queue[0] : null);
    if (altKind && altKind !== state.active.kind) {
      var altBest = findBestPlanForKind(state.board, altKind);
      if (altBest && (!bestPlan || altBest.score > bestPlan.score + 4.5)) {
        bestPlan = { useHold: true, targetRot: altBest.targetRot, targetX: altBest.targetX, score: altBest.score };
      }
    }
  }
  return bestPlan;
}

function stepAi(state, dt) {
  if (!state.active) return;
  state.ai.stepTimer -= dt;
  if (state.ai.stepTimer > 0) return;

  if (!state.ai.plan) {
    state.ai.plan = computeAiPlan(state);
    if (!state.ai.plan) {
      hardDrop(state);
      return;
    }
    state.ai.plan.aligned = false;
    if (state.ai.plan.useHold) {
      if (doHold(state)) {
        state.ai.stepTimer = 0.20;
        return;
      }
    }
    // Brief spawn beat so each incoming mini-window is clearly readable
    state.ai.stepTimer = 0.16;
    return;
  }

  var p = state.ai.plan;
  var a = state.active;
  // Relaxed, readable screensaver cadence (~1.0 - 1.4 pieces/sec)
  var moveCadence = Math.max(0.085, 0.125 - (state.level - 1) * 0.004);

  if (a.rot !== p.targetRot) {
    var diff = ((p.targetRot - a.rot) + 4) % 4;
    if (!tryRotate(state, diff === 3 ? -1 : 1)) {
      hardDrop(state);
      return;
    }
    state.ai.stepTimer = moveCadence;
    return;
  }

  if (a.x < p.targetX) {
    if (!tryMove(state, 1, 0)) { hardDrop(state); return; }
    emitSfx(state, "move");
    state.ai.stepTimer = moveCadence;
    return;
  }
  if (a.x > p.targetX) {
    if (!tryMove(state, -1, 0)) { hardDrop(state); return; }
    emitSfx(state, "move");
    state.ai.stepTimer = moveCadence;
    return;
  }

  // Pause briefly once aligned over the ghost outline, then crisp hard drop
  if (!p.aligned) {
    p.aligned = true;
    state.ai.stepTimer = Math.max(0.11, 0.17 - (state.level - 1) * 0.005);
    return;
  }

  hardDrop(state);
  state.ai.stepTimer = Math.max(0.16, 0.26 - (state.level - 1) * 0.008);
}

// =============================================================================
// SIMULATION STEP (60fps)
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.workspaceBannerTimer > 0) state.workspaceBannerTimer = Math.max(0, state.workspaceBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  // Spring board hard-drop bounce back to 0
  state.boardBounceY += state.boardBounceVy * dt;
  state.boardBounceVy += (-state.boardBounceY * 220 - state.boardBounceVy * 22) * dt;
  if (Math.abs(state.boardBounceY) < 0.05 && Math.abs(state.boardBounceVy) < 0.5) {
    state.boardBounceY = 0;
    state.boardBounceVy = 0;
  }

  // Drift background floating Hyprland wireframe windows
  for (var w = 0; w < state.bgWindows.length; w++) {
    state.bgWindows[w].x -= state.bgWindows[w].speed * dt;
    if (state.bgWindows[w].x + state.bgWindows[w].w < -20) state.bgWindows[w].x = 580;
  }

  updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) {
      resetRun(state, state.manualMode);
    }
    return;
  }

  if (state.phase === "clearing") {
    state.clearAnimTimer -= dt;
    if (state.clearAnimTimer <= 0) finishRowClear(state);
    return;
  }

  state.runTime += dt;

  if (!state.manualMode) {
    stepAi(state, dt);
    if (!state.active || state.phase !== "playing") return;
  } else {
    stepManualInputs(state, dt);
    if (!state.active || state.phase !== "playing") return;
  }

  // Gravity + Lock Delay
  var a = state.active;
  if (!a) return;
  var gravRate = Math.max(0.06, 0.86 * Math.pow(0.84, state.level - 1));
  if (state.manualMode && state.input.down) gravRate = Math.min(gravRate, 0.042);

  var onFloor = collides(state.board, a.kind, a.rot, a.x, a.y + 1);
  if (onFloor) {
    state.lockTimer += dt;
    if (state.lockTimer >= LOCK_DELAY) {
      lockActivePiece(state);
    }
  } else {
    state.lockTimer = 0;
    state.gravityAccum += dt;
    while (state.gravityAccum >= gravRate) {
      state.gravityAccum -= gravRate;
      if (tryMove(state, 0, 1)) {
        if (state.manualMode && state.input.down) state.score += 1;
      } else {
        break;
      }
    }
  }
}

function stepManualInputs(state, dt) {
  var inp = state.input;

  if (inp.holdPressed) {
    inp.holdPressed = false;
    doHold(state);
    if (!state.active) return;
  }
  if (inp.rotCWPressed) {
    inp.rotCWPressed = false;
    tryRotate(state, 1);
  }
  if (inp.rotCCWPressed) {
    inp.rotCCWPressed = false;
    tryRotate(state, -1);
  }

  // Immediate tap latch (never drops fast taps!)
  if (inp.leftLatch) {
    inp.leftLatch = false;
    if (tryMove(state, -1, 0)) emitSfx(state, "move");
  }
  if (inp.rightLatch) {
    inp.rightLatch = false;
    if (tryMove(state, 1, 0)) emitSfx(state, "move");
  }

  // Smooth DAS / ARR horizontal glide when held
  if (inp.dasDir !== 0 && ((inp.dasDir < 0 && inp.left) || (inp.dasDir > 0 && inp.right))) {
    inp.dasTimer += dt;
    if (inp.dasTimer >= DAS_DELAY) {
      inp.arrTimer += dt;
      while (inp.arrTimer >= ARR_RATE) {
        inp.arrTimer -= ARR_RATE;
        if (tryMove(state, inp.dasDir, 0)) emitSfx(state, "move");
        else break;
      }
    }
  }

  if (inp.hardDropPressed) {
    inp.hardDropPressed = false;
    hardDrop(state);
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  for (var t = state.dropTrails.length - 1; t >= 0; t--) {
    state.dropTrails[t].life -= dt;
    if (state.dropTrails[t].life <= 0) state.dropTrails.splice(t, 1);
  }
  for (var s = state.shockwaves.length - 1; s >= 0; s--) {
    var sw = state.shockwaves[s];
    sw.life -= dt;
    if (sw.life <= 0) { state.shockwaves.splice(s, 1); continue; }
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
  }
  for (var p = state.popups.length - 1; p >= 0; p--) {
    var pop = state.popups[p];
    pop.life -= dt;
    if (pop.life <= 0) { state.popups.splice(p, 1); continue; }
    pop.y += pop.vy * dt;
  }
}

// =============================================================================
// RENDERER (Crisp Pixel/Vector Hyprland Tiling-WM Aesthetic)
// =============================================================================
function palColor(pal, key) {
  switch (key) {
    case "accent": return pal.accent;
    case "blue": return pal.blue || pal.accent;
    case "red": return pal.red;
    case "brightRed": return pal.brightRed;
    case "yellow": return pal.yellow;
    case "brightYellow": return pal.brightYellow;
    case "orange": return pal.orange;
    case "green": return pal.green;
    case "brightGreen": return pal.brightGreen;
    case "cyan": return pal.cyan;
    case "brightCyan": return pal.brightCyan;
    case "magenta": return pal.magenta;
    case "brightMagenta": return pal.brightMagenta;
    case "muted": return pal.muted;
    default: return pal.brightFg;
  }
}

function drawOmarchyEmblem(ctx, x, y, pal) {
  var rows = Pieces.OMARCHY_EMBLEM;
  ctx.fillStyle = pal.accent;
  for (var r = 0; r < rows.length; r++) {
    for (var c = 0; c < rows[r].length; c++) {
      if (rows[r].charAt(c) === "A") ctx.fillRect(x + c, y + r, 1, 1);
    }
  }
}

function drawTiledWindowCell(ctx, x, y, size, kind, pal, connTop, connRight, connBottom, connLeft, isTopLeftAnchor) {
  var meta = Pieces.PIECE_META[kind];
  var base = palColor(pal, meta.color);
  var bright = palColor(pal, meta.bright);
  var ink = pal.isLight ? pal.darkerBg : pal.darkerBg;

  // 1px Hyprland tiling gap on outer edges, seamless merge across connected same-window edges!
  var padL = connLeft ? 0 : 1;
  var padR = connRight ? 0 : 1;
  var padT = connTop ? 0 : 1;
  var padB = connBottom ? 0 : 1;

  var rx = x + padL;
  var ry = y + padT;
  var rw = size - padL - padR;
  var rh = size - padT - padB;

  // Window body fill (dark/light theme adaptive tinted pane!)
  ctx.fillStyle = pal.isLight ? pal.bg : pal.darkBg;
  ctx.fillRect(rx, ry, rw, rh);

  // Subtle colored window tint inside pane
  ctx.globalAlpha = pal.isLight ? 0.34 : 0.36;
  ctx.fillStyle = base;
  ctx.fillRect(rx + (connLeft ? 0 : 1), ry + (connTop ? 0 : 1),
    rw - (connLeft ? 0 : 1) - (connRight ? 0 : 1),
    rh - (connTop ? 0 : 1) - (connBottom ? 0 : 1));
  ctx.globalAlpha = 1;

  // Crisp Hyprland active-window border on outer edges!
  ctx.fillStyle = bright;
  if (!connTop) ctx.fillRect(rx, ry, rw, 1);
  if (!connBottom) ctx.fillRect(rx, ry + rh - 1, rw, 1);
  if (!connLeft) ctx.fillRect(rx, ry, 1, rh);
  if (!connRight) ctx.fillRect(rx + rw - 1, ry, 1, rh);

  // Subtle inner titlebar highlight strip along top outer edge
  if (!connTop) {
    ctx.globalAlpha = pal.isLight ? 0.55 : 0.50;
    ctx.fillStyle = base;
    ctx.fillRect(rx + (connLeft ? 0 : 1), ry + 1, rw - (connLeft ? 0 : 1) - (connRight ? 0 : 1), 2);
    ctx.globalAlpha = 1;
  }

  // Tiny window-control pixel dots on the anchor cell of each mini tiled window!
  if (isTopLeftAnchor && rw >= 6 && rh >= 6) {
    ctx.fillStyle = pal.isLight ? ink : pal.brightFg;
    ctx.fillRect(rx + 2, ry + 2, 1, 1);
    ctx.fillRect(rx + 4, ry + 2, 1, 1);
    if (size >= 10) {
      ctx.fillStyle = bright;
      ctx.fillRect(rx + 2, ry + 5, 4, 1);
      ctx.fillRect(rx + 2, ry + 7, 3, 1);
    }
  }
}

function drawMiniPiecePreview(ctx, kind, cx, cy, cellSize, pal, dim) {
  if (!kind) return;
  var cells = Pieces.getCells(kind, 0);
  var minC = 9, maxC = -1, minR = 9, maxR = -1;
  var lookup = {};
  for (var i = 0; i < cells.length; i++) {
    var c = cells[i][0], r = cells[i][1];
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    lookup[c + "," + r] = true;
  }
  var pw = (maxC - minC + 1) * cellSize;
  var ph = (maxR - minR + 1) * cellSize;
  var ox = Math.round(cx - pw * 0.5);
  var oy = Math.round(cy - ph * 0.5);

  if (dim) ctx.globalAlpha = 0.42;
  // Find top-left cell for window dots
  var anchorIdx = 0;
  for (var j = 1; j < cells.length; j++) {
    if (cells[j][1] < cells[anchorIdx][1] || (cells[j][1] === cells[anchorIdx][1] && cells[j][0] < cells[anchorIdx][0])) {
      anchorIdx = j;
    }
  }
  for (var k = 0; k < cells.length; k++) {
    var cc = cells[k][0], rr = cells[k][1];
    drawTiledWindowCell(
      ctx,
      ox + (cc - minC) * cellSize,
      oy + (rr - minR) * cellSize,
      cellSize,
      kind,
      pal,
      !!lookup[cc + "," + (rr - 1)],
      !!lookup[(cc + 1) + "," + rr],
      !!lookup[cc + "," + (rr + 1)],
      !!lookup[(cc - 1) + "," + rr],
      k === anchorIdx
    );
  }
  ctx.globalAlpha = 1;
}

function drawCard(ctx, x, y, w, h, title, pal, borderColor) {
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.88 : 0.84;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;

  // Titlebar strip
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(x + 1, y + 1, w - 2, 11);

  ctx.strokeStyle = borderColor || pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = borderColor || pal.accent;
  ctx.font = "bold 6.5px monospace";
  ctx.textAlign = "left";
  ctx.fillText(title, x + 5, y + 9);
}

function renderGame(ctx, width, height, state, pal) {
  if (width <= 0 || height <= 0) return;

  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Gradient sky/desktop backdrop
  var grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, pal.darkerBg);
  grad.addColorStop(0.55, pal.bg);
  grad.addColorStop(1, pal.darkBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(scale, scale);

  // Subtle background tiling grid & drifting wireframe Hyprland windows
  ctx.strokeStyle = pal.muted;
  ctx.globalAlpha = pal.isLight ? 0.14 : 0.11;
  ctx.lineWidth = 1;
  for (var gx = 0; gx < viewW; gx += 28) {
    ctx.beginPath(); ctx.moveTo(gx + 0.5, 22); ctx.lineTo(gx + 0.5, WORLD_HEIGHT - 14); ctx.stroke();
  }
  for (var gy = 28; gy < WORLD_HEIGHT - 14; gy += 28) {
    ctx.beginPath(); ctx.moveTo(0, gy + 0.5); ctx.lineTo(viewW, gy + 0.5); ctx.stroke();
  }

  for (var w = 0; w < state.bgWindows.length; w++) {
    var bw = state.bgWindows[w];
    ctx.globalAlpha = pal.isLight ? 0.14 : 0.10;
    ctx.strokeStyle = (w % 2 === 0) ? pal.accent : pal.cyan;
    ctx.strokeRect(Math.round(bw.x) + 0.5, Math.round(bw.y) + 0.5, bw.w, bw.h);
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(Math.round(bw.x) + 1, Math.round(bw.y) + 1, bw.w - 2, 6);
  }
  ctx.globalAlpha = 1;

  // Subtle twinkling stars on dark themes
  if (!pal.isLight) {
    for (var stIdx = 0; stIdx < state.stars.length; stIdx++) {
      var st = state.stars[stIdx];
      var sx = st.x % viewW;
      ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(state.time * 2.2 + st.phase));
      ctx.fillStyle = (stIdx % 6 === 0) ? pal.accent : pal.fg;
      ctx.fillRect(Math.round(sx), st.y, st.size, st.size);
    }
    ctx.globalAlpha = 1;
  }

  // Board geometry (centered cleanly across 16:9, 3:2, ultrawide!)
  var cellSize = 11;
  var boardW = BOARD_COLS * cellSize;       // 110
  var boardH = VISIBLE_ROWS * cellSize;     // 220
  var shakeX = 0, shakeY = 0;
  if (state.shakeTime > 0) {
    shakeX = (Math.random() - 0.5) * state.shakeMag * 2;
    shakeY = (Math.random() - 0.5) * state.shakeMag * 2;
  }
  var boardX = Math.round((viewW - boardW) * 0.5 + shakeX);
  var boardY = Math.round(36 + state.boardBounceY + shakeY);
  var boardCx = boardX + boardW * 0.5;
  var boardCy = boardY + boardH * 0.5;

  // Side panels (responsive width so 3:2 AND 16:9 look balanced!)
  var panelW = Math.min(92, Math.max(72, Math.floor((viewW - boardW - 36) * 0.5)));
  var leftX = boardX - panelW - 10;
  var rightX = boardX + boardW + 10;

  // ---------------------------------------------------------------------------
  // LEFT COLUMN: HOLD + WORKSPACES + STATS
  // ---------------------------------------------------------------------------
  drawCard(ctx, leftX, boardY, panelW, 54, "HOLD [C]", pal, state.holdUsed ? pal.muted : pal.accent);
  drawMiniPiecePreview(ctx, state.holdKind, leftX + panelW * 0.5, boardY + 34, 8, pal, state.holdUsed);

  // Active app tag below Hold
  var activeMeta = state.active ? Pieces.PIECE_META[state.active.kind] : null;
  drawCard(ctx, leftX, boardY + 62, panelW, 38, "ACTIVE TILE", pal, activeMeta ? palColor(pal, activeMeta.bright) : pal.muted);
  if (activeMeta) {
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = palColor(pal, activeMeta.bright);
    ctx.fillText(activeMeta.name, leftX + panelW * 0.5, boardY + 89);
    ctx.textAlign = "left";
  }

  // Stats card
  drawCard(ctx, leftX, boardY + 108, panelW, 112, "TELEMETRY", pal, pal.cyan);
  var statRows = [
    ["SCORE", String(state.score), pal.brightFg],
    ["BEST", String(Math.max(state.bestScore, state.score)), pal.brightYellow],
    ["LINES", String(state.lines), pal.brightGreen],
    ["LEVEL", "WS " + state.workspace + " • L" + state.level, pal.accent],
    ["PPS", (state.runTime > 1 ? (state.piecesPlaced / state.runTime).toFixed(1) : "0.0") + "/s", pal.cyan]
  ];
  for (var sr = 0; sr < statRows.length; sr++) {
    var sy = boardY + 129 + sr * 18;
    ctx.font = "bold 6px monospace";
    ctx.fillStyle = pal.darkFg;
    ctx.fillText(statRows[sr][0], leftX + 6, sy);
    ctx.font = "bold 8px monospace";
    ctx.fillStyle = statRows[sr][2];
    ctx.fillText(statRows[sr][1], leftX + 6, sy + 9);
  }

  // ---------------------------------------------------------------------------
  // RIGHT COLUMN: NEXT QUEUE + OVERCLOCK METER
  // ---------------------------------------------------------------------------
  drawCard(ctx, rightX, boardY, panelW, 152, "NEXT TILES", pal, pal.accent);
  for (var q = 0; q < 4 && q < state.queue.length; q++) {
    var qKind = state.queue[q];
    var qCy = boardY + 30 + q * 31;
    drawMiniPiecePreview(ctx, qKind, rightX + panelW * 0.5, qCy, q === 0 ? 8 : 7, pal, false);
  }

  // Overclock / Combo meter
  var ocBorder = state.overclocked ? pal.brightGreen : pal.muted;
  drawCard(ctx, rightX, boardY + 160, panelW, 60, state.overclocked ? "OVERCLOCKED!" : "OVERCLOCK", pal, ocBorder);
  var barX = rightX + 6, barY = boardY + 178, barW = panelW - 12, barH = 8;
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(barX, barY, barW, barH);
  var fillW = Math.round(barW * (state.overclockMeter / 100));
  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.fillRect(barX, barY, fillW, barH);

  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = state.combo >= 1 ? pal.brightYellow : pal.fg;
  ctx.fillText("COMBO: " + (state.combo >= 0 ? ("x" + (state.combo + 1)) : "-"), rightX + 6, boardY + 199);
  ctx.fillStyle = state.b2bCount >= 2 ? pal.brightCyan : pal.darkFg;
  ctx.fillText("B2B:   " + (state.b2bCount >= 1 ? ("x" + state.b2bCount) : "-"), rightX + 6, boardY + 211);

  // ---------------------------------------------------------------------------
  // CENTER HYPRLAND WORKSPACE BOARD
  // ---------------------------------------------------------------------------
  // Outer glow shadow
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(boardX - 2, boardY - 2, boardW + 4, boardH + 4);
  ctx.globalAlpha = 1;

  // Inner workspace grid lines
  ctx.strokeStyle = pal.lightBg;
  ctx.globalAlpha = pal.isLight ? 0.55 : 0.40;
  ctx.lineWidth = 1;
  for (var bc = 1; bc < BOARD_COLS; bc++) {
    ctx.beginPath();
    ctx.moveTo(boardX + bc * cellSize + 0.5, boardY);
    ctx.lineTo(boardX + bc * cellSize + 0.5, boardY + boardH);
    ctx.stroke();
  }
  for (var br = 1; br < VISIBLE_ROWS; br++) {
    ctx.beginPath();
    ctx.moveTo(boardX, boardY + br * cellSize + 0.5);
    ctx.lineTo(boardX + boardW, boardY + br * cellSize + 0.5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Hard-drop neon vertical beams
  for (var dtIdx = 0; dtIdx < state.dropTrails.length; dtIdx++) {
    var tr = state.dropTrails[dtIdx];
    var ta = (tr.life / tr.maxLife) * 0.28;
    var tx = boardX + tr.col * cellSize;
    var tw = tr.spanCols * cellSize;
    var ty1 = boardY + (tr.topRow - HIDDEN_ROWS) * cellSize;
    var ty2 = boardY + (tr.botRow - HIDDEN_ROWS) * cellSize;
    ctx.globalAlpha = ta;
    ctx.fillStyle = palColor(pal, tr.colorKey);
    ctx.fillRect(tx + 1, ty1, tw - 2, Math.max(4, ty2 - ty1));
    ctx.globalAlpha = 1;
  }

  // Compute anchor (top-leftmost cell) per locked groupId so each tiled window gets crisp dots
  var groupAnchor = {};
  for (var gr = HIDDEN_ROWS; gr < BOARD_ROWS; gr++) {
    for (var gc = 0; gc < BOARD_COLS; gc++) {
      var gcell = state.board[gr][gc];
      if (gcell && groupAnchor[gcell.groupId] === undefined) {
        groupAnchor[gcell.groupId] = gr * 100 + gc;
      }
    }
  }

  // Draw locked tiled windows with smart same-group neighbor merging!
  for (var r = HIDDEN_ROWS; r < BOARD_ROWS; r++) {
    for (var c = 0; c < BOARD_COLS; c++) {
      var cell = state.board[r][c];
      if (!cell) continue;
      var gid = cell.groupId;
      var cTop = (r > HIDDEN_ROWS && state.board[r - 1][c] && state.board[r - 1][c].groupId === gid);
      var cBot = (r < BOARD_ROWS - 1 && state.board[r + 1][c] && state.board[r + 1][c].groupId === gid);
      var cLeft = (c > 0 && state.board[r][c - 1] && state.board[r][c - 1].groupId === gid);
      var cRight = (c < BOARD_COLS - 1 && state.board[r][c + 1] && state.board[r][c + 1].groupId === gid);
      drawTiledWindowCell(
        ctx,
        boardX + c * cellSize,
        boardY + (r - HIDDEN_ROWS) * cellSize,
        cellSize,
        cell.kind,
        pal,
        cTop, cRight, cBot, cLeft,
        groupAnchor[gid] === (r * 100 + c)
      );
    }
  }

  // Draw ghost landing preview & active falling window piece
  if (state.active && state.phase === "playing") {
    var a = state.active;
    var aCells = Pieces.getCells(a.kind, a.rot);
    var aMeta = Pieces.PIECE_META[a.kind];
    var gy = getGhostY(state.board, a.kind, a.rot, a.x, a.y);

    // Ghost outline + subtle tinted preview fill
    var ghostCol = palColor(pal, aMeta.bright);
    ctx.fillStyle = ghostCol;
    ctx.strokeStyle = ghostCol;
    ctx.lineWidth = 1.5;
    for (var gi = 0; gi < aCells.length; gi++) {
      var gcx = a.x + aCells[gi][0];
      var gcy = gy + aCells[gi][1];
      if (gcy >= HIDDEN_ROWS) {
        var gx0 = boardX + gcx * cellSize + 1.5;
        var gy0 = boardY + (gcy - HIDDEN_ROWS) * cellSize + 1.5;
        ctx.globalAlpha = pal.isLight ? 0.16 : 0.10;
        ctx.fillRect(gx0, gy0, cellSize - 3, cellSize - 3);
        ctx.globalAlpha = pal.isLight ? 0.70 : 0.48;
        ctx.strokeRect(gx0, gy0, cellSize - 3, cellSize - 3);
      }
    }
    ctx.globalAlpha = 1;

    // Active piece connected cells
    var aMap = {};
    var anchorK = 0;
    for (var ai = 0; ai < aCells.length; ai++) {
      aMap[aCells[ai][0] + "," + aCells[ai][1]] = true;
      if (aCells[ai][1] < aCells[anchorK][1] || (aCells[ai][1] === aCells[anchorK][1] && aCells[ai][0] < aCells[anchorK][0])) {
        anchorK = ai;
      }
    }
    for (var ak = 0; ak < aCells.length; ak++) {
      var ac = aCells[ak][0], ar = aCells[ak][1];
      var px = a.x + ac, py = a.y + ar;
      if (py < HIDDEN_ROWS) continue;
      drawTiledWindowCell(
        ctx,
        boardX + px * cellSize,
        boardY + (py - HIDDEN_ROWS) * cellSize,
        cellSize,
        a.kind,
        pal,
        !!aMap[ac + "," + (ar - 1)],
        !!aMap[(ac + 1) + "," + ar],
        !!aMap[ac + "," + (ar + 1)],
        !!aMap[(ac - 1) + "," + ar],
        ak === anchorK
      );
    }
  }

  // Row-clearing neon laser sweep!
  if (state.phase === "clearing" && state.clearingRows.length > 0) {
    var prog = 1 - Math.max(0, state.clearAnimTimer / 0.22);
    for (var cr = 0; cr < state.clearingRows.length; cr++) {
      var rowY = boardY + (state.clearingRows[cr] - HIDDEN_ROWS) * cellSize;
      ctx.fillStyle = state.clearingRows.length === 4 ? pal.brightCyan : pal.brightFg;
      ctx.globalAlpha = Math.max(0.25, 1 - prog * 0.65);
      ctx.fillRect(boardX, rowY, boardW, cellSize);
      // Bright horizontal laser beam
      ctx.fillStyle = pal.brightYellow;
      ctx.globalAlpha = 1;
      ctx.fillRect(boardX - 12 * prog, rowY + 4, boardW + 24 * prog, 3);
    }
  }

  // Active Hyprland Board Border (pulses green when OVERCLOCKED, cyan on Drop-In!)
  ctx.strokeStyle = state.overclocked
    ? pal.brightGreen
    : (state.manualMode ? pal.brightCyan : pal.accent);
  ctx.lineWidth = 2;
  ctx.strokeRect(boardX - 1, boardY - 1, boardW + 2, boardH + 2);

  // Shockwaves, Particles & Popups (centered on board!)
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.75;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(boardCx + sw.x, boardCy + sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(boardCx + pt.x), Math.round(boardCy + pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  for (var popi = 0; popi < state.popups.length; popi++) {
    var pop = state.popups[popi];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold " + Math.round(8 * pop.scale) + "px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(boardCx + pop.x) + 1, Math.round(boardCy + pop.y) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(boardCx + pop.x), Math.round(boardCy + pop.y));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Impact Flash Frame
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.28, state.impactFlashTimer * 4.0);
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, 22, viewW, WORLD_HEIGHT - 22);
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // TOP OMARCHY BAR (Hyprland Waybar-inspired HUD!)
  // ---------------------------------------------------------------------------
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.overclocked ? pal.brightGreen : pal.accent;
  ctx.fillRect(0, 21, viewW, 1);

  drawOmarchyEmblem(ctx, 8, 5, pal);
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("HYPR-BLOCKS", 24, 14);

  // Hyprland workspace pills centered in top bar!
  var wsStart = Math.round(viewW * 0.5 - 45);
  for (var ws = 1; ws <= 5; ws++) {
    var activeWs = (((state.workspace - 1) % 5) + 1) === ws;
    var wx = wsStart + (ws - 1) * 18;
    ctx.fillStyle = activeWs ? pal.accent : pal.lightBg;
    ctx.fillRect(wx, 5, 14, 11);
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = activeWs ? pal.darkerBg : pal.fg;
    ctx.fillText(String(ws), wx + 7, 13);
  }
  ctx.textAlign = "right";
  if (state.themeName) {
    ctx.font = "bold 7px monospace";
    ctx.fillStyle = pal.muted;
    ctx.fillText(state.themeName, viewW - 86, 13);
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners (Drop-In, Theme Swap, Workspace Level-Up, Game Over)
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 224, 38, "PLAYER 1 JOINED!", "A/D MOVE • W ROTATE • SPACE DROP • C HOLD", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 210, 44, "WORKSPACE OVERFLOW", "SCORE " + state.score + "  •  LINES " + state.lines + "  •  RESTARTING...", pal.brightRed, pal, 1);
  } else if (state.workspaceBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 196, 26, state.workspaceBannerText, "", pal.brightGreen, pal, Math.min(1, state.workspaceBannerTimer * 1.6));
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
    ctx.fillText("[A/D] MOVE  [W/↑] ROTATE  [S/↓] SOFT  [SPACE] DROP  [C] HOLD  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  // Subtle retro CRT scanlines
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
