.pragma library

// =============================================================================
// O-MAZE RUNNER — Omarchy Pac-Maze Arcade Screensaver & Game Vibes Edition
// =============================================================================

var WORLD_HEIGHT = 292;
var COLS = 21;
var ROWS = 17;

// 3 symmetrical Omarchy O-Maze corridor layouts:
// '#' = neon maze wall, '.' = package pellet, 'o' = SUPER power orb,
// 'G' = ghost house interior, '-' = ghost door, ' ' = open corridor / tunnel
var MAZES = [
  [
    "#####################",
    "#o........#........o#",
    "#.##.####.#.####.##.#",
    "#.##.####.#.####.##.#",
    "#...................#",
    "#.##.#.#######.#.##.#",
    "#....#....#....#....#",
    "####.#### # ####.####",
    "    .#   G-G   #.    ",
    "####.#  #GGG#  #.####",
    "#....#  #####  #....#",
    "#.##.............##.#",
    "#.##.####.#.####.##.#",
    "#o..#..... .....#..o#",
    "###.#.#.#####.#.#.###",
    "#.....#...#...#.....#",
    "#####################"
  ],
  [
    "#####################",
    "#o....#.......#....o#",
    "#.###.#.#####.#.###.#",
    "#.#...#.......#...#.#",
    "#.#.#####.#.#####.#.#",
    "#.........#.........#",
    "####.#.#######.#.####",
    "#....#....#....#....#",
    "  ##.#  G-G  #.##    ",
    "#....# #GGG# #....#  ",
    "####.# ##### #.####  ",
    "#.........#.........#",
    "#.##.####.#.####.##.#",
    "#o.#.............#.o#",
    "#.##.#.#######.#.##.#",
    "#....#.........#....#",
    "#####################"
  ],
  [
    "#####################",
    "#o........#........o#",
    "#.#######.#.#######.#",
    "#.#....... .......#.#",
    "#.#.#####.#.#####.#.#",
    "#.#.#...........#.#.#",
    "#...#.#### ####.#...#",
    "###.#.#  G-G  #.#.###",
    "   ...# #GGG# #...   ",
    "###.#.# ##### #.#.###",
    "#...#...........#...#",
    "#.#.#####.#.#####.#.#",
    "#.#.......#.......#.#",
    "#o#######.#.#######o#",
    "#.........#.........#",
    "#.###.###.#.###.###.#",
    "#####################"
  ]
];

// Normalize all maze rows cleanly to exactly 21 chars with aligned warp tunnel on row 8
function buildMazeGrid(levelIdx) {
  var raw = MAZES[((levelIdx % MAZES.length) + MAZES.length) % MAZES.length];
  var grid = [];
  var pellets = 0;
  for (var r = 0; r < ROWS; r++) {
    var line = raw[r] || "";
    while (line.length < COLS) line += "#";
    var row = [];
    for (var c = 0; c < COLS; c++) {
      var ch = line.charAt(c);
      // Force clean row 8 left/right warp tunnel & symmetric right border on rows 9-11
      if (r === 8 && (c === 0 || c === COLS - 1)) ch = " ";
      else if (r !== 8 && (c === 0 || c === COLS - 1)) ch = "#";
      if (ch === "." || ch === "o") pellets++;
      row.push(ch);
    }
    grid.push(row);
  }
  // Ensure center ghost door & player spawn at (10, 13) are always open
  grid[13][10] = " ";
  grid[8][10] = "-";
  grid[9][9] = "G"; grid[9][10] = "G"; grid[9][11] = "G";
  grid[8][9] = " "; grid[8][11] = " ";
  // Recount pellets cleanly
  pellets = 0;
  for (var rr = 0; rr < ROWS; rr++) {
    for (var cc = 0; cc < COLS; cc++) {
      if (grid[rr][cc] === "." || grid[rr][cc] === "o") pellets++;
    }
  }
  return { grid: grid, totalPellets: pellets };
}

var DIRS = [
  { name: "right", dx: 1,  dy: 0,  opp: 2 },
  { name: "down",  dx: 0,  dy: 1,  opp: 3 },
  { name: "left",  dx: -1, dy: 0,  opp: 0 },
  { name: "up",    dx: 0,  dy: -1, opp: 1 }
];

var GHOST_SPECS = [
  { name: "SEGFAULT", color: "brightRed",     scatterC: 19, scatterR: 1,  startC: 10, startR: 7, delay: 0.8 },
  { name: "OOM",      color: "brightMagenta", scatterC: 1,  scatterR: 1,  startC: 9,  startR: 9, delay: 3.8 },
  { name: "XORG",     color: "brightCyan",    scatterC: 19, scatterR: 15, startC: 10, startR: 9, delay: 7.2 },
  { name: "DKMS",     color: "brightYellow",  scatterC: 1,  scatterR: 15, startC: 11, startR: 9, delay: 10.5 }
];

var BONUS_PKGS = ["+hyprland", "+neovim", "+omarchy", "+ghostty", "+quickshell", "+ripgrep"];

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA",
  "A.........A",
  "A.AAAAAAA.A",
  "A.A.....A.A",
  "A.A.AAA.A.A",
  "A...A.A...A",
  "A.AAA.AAA.A",
  "A.A.....A.A",
  "A.AAAAAAA.A",
  "A.........A",
  "AAAAAAAAAAA"
];

function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startLvl = Math.max(0, opts.initialStage || 0);

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    time: 0,
    runTime: 0,
    level: startLvl + 1,
    mazeIdx: startLvl,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    stageBannerTimer: 1.5,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "cyan",
    shakeTime: 0,
    shakeMag: 0,
    phase: "playing",   // "playing" | "dying" | "clear" | "gameover"
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    lives: 3,
    pelletsLeft: 0,
    totalPellets: 0,
    frightTimer: 0,
    frightCombo: 0,
    boostMeter: 100,
    boosting: false,
    bonusPkg: null,
    bonusTimer: 11.0,
    bonusIdx: 0,
    grid: null,
    hero: null,
    ghosts: [],
    newRecordEvent: null,
    sfxQueue: [],
    input: { left: false, right: false, up: false, down: false, boost: false, wantDir: -1 },
    particles: [],
    shockwaves: [],
    popups: [],
    trail: []
  };

  loadLevel(state, startLvl, true);
  return state;
}

function loadLevel(state, mazeIdx, resetActors) {
  state.mazeIdx = mazeIdx;
  state.level = mazeIdx + 1;
  var built = buildMazeGrid(mazeIdx);
  state.grid = built.grid;
  state.totalPellets = built.totalPellets;
  state.pelletsLeft = built.totalPellets;
  state.frightTimer = 0;
  state.frightCombo = 0;
  state.bonusPkg = null;
  state.bonusTimer = 10.0;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.stageBannerTimer = 1.45;
  state.trail = [];
  if (resetActors) resetPositions(state);
}

function resetPositions(state) {
  state.hero = {
    x: 10.0,
    y: 13.0,
    dir: 0,
    nextDir: 0,
    mouth: 0,
    speed: 4.5 + Math.min(1.4, (state.level - 1) * 0.22)
  };
  state.ghosts = [];
  for (var i = 0; i < GHOST_SPECS.length; i++) {
    var sp = GHOST_SPECS[i];
    state.ghosts.push({
      id: i,
      name: sp.name,
      color: sp.color,
      scatterC: sp.scatterC,
      scatterR: sp.scatterR,
      x: sp.startC,
      y: sp.startR,
      dir: (i % 2 === 0) ? 2 : 0,
      state: "house", // "house" | "active" | "fright" | "eyes"
      releaseTimer: sp.delay,
      speed: 3.15 + Math.min(1.4, (state.level - 1) * 0.22)
    });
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
    state.impactFlashTimer = Math.max(state.impactFlashTimer, 0.045);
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
    var spd = 24 + Math.random() * 78;
    state.particles.push({
      x: gx, y: gy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      size: Math.random() < 0.45 ? 3 : 2, life: 0.35 + Math.random() * 0.3, maxLife: 0.65,
      colorKey: colorKey
    });
  }
}

function spawnPopup(state, gx, gy, text, colorKey) {
  state.popups.push({ x: gx, y: gy, vy: -22, text: text, colorKey: colorKey || "brightFg", life: 1.05, maxLife: 1.05 });
}

function spawnShockwave(state, gx, gy, maxR, colorKey) {
  state.shockwaves.push({ x: gx, y: gy, r: 4, maxR: maxR || 42, life: 0.30, maxLife: 0.30, colorKey: colorKey || "cyan" });
}

function clearInputs(state) {
  if (!state || !state.input) return;
  state.input.left = false;
  state.input.right = false;
  state.input.up = false;
  state.input.down = false;
  state.input.boost = false;
  state.input.wantDir = -1;
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  clearInputs(state);
  state.dropInBannerTimer = 1.65;
  state.stageBannerTimer = 0;
  state.hitstopTimer = 0.055;
  state.impactFlashTimer = 0.06;
  state.impactFlashColor = "cyan";
  if (state.hero) {
    spawnShockwave(state, state.hero.x, state.hero.y, 48, "cyan");
    spawnBurst(state, state.hero.x, state.hero.y, "cyan", 16);
  }
  emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) { triggerDropIn(state); return; }
  state.manualMode = false;
  clearInputs(state);
  if (state.hero) spawnPopup(state, state.hero.x, state.hero.y, "AUTO-AI MODE", "accent");
}

function restartGame(state) {
  state.score = 0;
  state.lives = 3;
  state.boostMeter = 100;
  loadLevel(state, 0, true);
}

function nextStage(state) {
  loadLevel(state, state.mazeIdx + 1, true);
}

function generateRandom(state) {
  loadLevel(state, (state.mazeIdx + 1) % MAZES.length, true);
}

function jumpToStage(state, idx) {
  loadLevel(state, Math.max(0, idx || 0), true);
}

function setInput(state, name, active) {
  if (!state || !state.input) return;
  if (name === "right") { state.input.right = active; if (active) state.input.wantDir = 0; }
  else if (name === "down") { state.input.down = active; if (active) state.input.wantDir = 1; }
  else if (name === "left") { state.input.left = active; if (active) state.input.wantDir = 2; }
  else if (name === "up" || name === "rotCW") { state.input.up = active; if (active) state.input.wantDir = 3; }
  else if (name === "primary" || name === "secondary") { state.input.boost = active; }
}

// =============================================================================
// GRID & PATHFINDING HELPERS
// =============================================================================
function wrapCol(c) {
  return ((c % COLS) + COLS) % COLS;
}

function isWalkable(grid, c, r, allowDoor) {
  if (r < 0 || r >= ROWS) return false;
  c = wrapCol(c);
  var ch = grid[r][c];
  if (ch === "#") return false;
  if (ch === "-" || ch === "G") return !!allowDoor;
  return true;
}

// BFS next-step direction for smart Auto-AI!
function computeAiDirection(state) {
  var h = state.hero;
  var hc = wrapCol(Math.round(h.x));
  var hr = Math.round(h.y);

  // Build danger map around active (non-frightened) ghosts
  var danger = [];
  for (var r = 0; r < ROWS; r++) {
    danger.push(new Array(COLS).fill(0));
  }
  for (var gi = 0; gi < state.ghosts.length; gi++) {
    var g = state.ghosts[gi];
    if (g.state !== "active") continue;
    var gc = wrapCol(Math.round(g.x));
    var gr = Math.round(g.y);
    for (var dr = -3; dr <= 3; dr++) {
      for (var dc = -3; dc <= 3; dc++) {
        var nr = gr + dr, nc = wrapCol(gc + dc);
        var dist = Math.abs(dr) + Math.abs(dc);
        if (nr >= 0 && nr < ROWS && dist <= 3) {
          danger[nr][nc] += (4 - dist) * 18;
        }
      }
    }
  }

  // BFS from hero tile to find best target (frightened ghost > power orb when threatened > bonus > nearest pellet)
  var visited = [];
  for (var vr = 0; vr < ROWS; vr++) visited.push(new Array(COLS).fill(false));
  var queue = [];
  visited[hr][hc] = true;

  var validDirs = [];
  for (var d = 0; d < 4; d++) {
    var nc0 = wrapCol(hc + DIRS[d].dx);
    var nr0 = hr + DIRS[d].dy;
    if (!isWalkable(state.grid, nc0, nr0, false)) continue;
    validDirs.push(d);
    if (danger[nr0][nc0] < 48) {
      visited[nr0][nc0] = true;
      queue.push({ c: nc0, r: nr0, firstDir: d, dist: 1 });
    }
  }

  var bestDir = -1;
  var bestScore = -1e9;
  var head = 0;

  while (head < queue.length) {
    var cur = queue[head++];
    if (cur.dist > 28) break;
    var cell = state.grid[cur.r][cur.c];
    var score = -1e9;

    // Chase frightened ghosts!
    for (var fg = 0; fg < state.ghosts.length; fg++) {
      var gh = state.ghosts[fg];
      if (gh.state === "fright" && Math.abs(gh.x - cur.c) < 1.2 && Math.abs(gh.y - cur.r) < 1.2) {
        score = Math.max(score, 260 - cur.dist * 10);
      }
    }
    if (state.bonusPkg && Math.abs(state.bonusPkg.c - cur.c) < 0.8 && Math.abs(state.bonusPkg.r - cur.r) < 0.8) {
      score = Math.max(score, 190 - cur.dist * 8);
    }
    if (cell === "o") {
      score = Math.max(score, (danger[hr][hc] > 18 ? 220 : 120) - cur.dist * 6);
    } else if (cell === ".") {
      score = Math.max(score, 95 - cur.dist * 5 - danger[cur.r][cur.c] * 0.9);
    }

    if (score > bestScore) {
      bestScore = score;
      bestDir = cur.firstDir;
    }

    for (var nd = 0; nd < 4; nd++) {
      var nx = wrapCol(cur.c + DIRS[nd].dx);
      var ny = cur.r + DIRS[nd].dy;
      if (ny < 0 || ny >= ROWS || visited[ny][nx]) continue;
      if (!isWalkable(state.grid, nx, ny, false)) continue;
      if (danger[ny][nx] >= 54 && cur.dist < 4) continue;
      visited[ny][nx] = true;
      queue.push({ c: nx, r: ny, firstDir: cur.firstDir, dist: cur.dist + 1 });
    }
  }

  if (bestDir >= 0) return bestDir;

  // Escape fallback: pick lowest-danger walkable direction
  var safeDir = h.dir;
  var minD = 1e9;
  for (var vd = 0; vd < validDirs.length; vd++) {
    var dd = validDirs[vd];
    var sc = danger[hr + DIRS[dd].dy][wrapCol(hc + DIRS[dd].dx)] + (dd === DIRS[h.dir].opp ? 6 : 0);
    if (sc < minD) { minD = sc; safeDir = dd; }
  }
  return safeDir;
}

function chooseGhostDir(state, g) {
  var gc = wrapCol(Math.round(g.x));
  var gr = Math.round(g.y);
  var h = state.hero;

  // Target tile by ghost personality!
  var tc = Math.round(h.x);
  var tr = Math.round(h.y);
  var allowDoor = (g.state === "eyes" || state.grid[gr][gc] === "G" || state.grid[gr][gc] === "-");

  if (g.state === "eyes") {
    tc = 10; tr = 9;
  } else if (state.grid[gr][gc] === "G" || state.grid[gr][gc] === "-") {
    tc = 10; tr = 7;
  } else if (g.state === "fright") {
    // Run away from hero
    tc = (h.x < COLS * 0.5) ? (COLS - 2) : 1;
    tr = (h.y < ROWS * 0.5) ? (ROWS - 2) : 1;
  } else {
    var scatterPhase = (Math.floor(state.time / 12) % 4) === 0;
    if (scatterPhase) {
      tc = g.scatterC; tr = g.scatterR;
    } else if (g.id === 1) {
      // OOM: ambush 4 tiles ahead of hero
      tc = wrapCol(Math.round(h.x) + DIRS[h.dir].dx * 4);
      tr = Math.max(1, Math.min(ROWS - 2, Math.round(h.y) + DIRS[h.dir].dy * 4));
    } else if (g.id === 2) {
      // XORG: flank offset
      tc = wrapCol(Math.round(h.x) - DIRS[h.dir].dx * 2 + 2);
      tr = Math.max(1, Math.min(ROWS - 2, Math.round(h.y) + 2));
    } else if (g.id === 3) {
      // DKMS: chase if far, scatter if close
      var dHero = Math.abs(g.x - h.x) + Math.abs(g.y - h.y);
      if (dHero < 5) { tc = g.scatterC; tr = g.scatterR; }
    }
  }

  var bestDir = g.dir;
  var bestDist = 1e9;
  for (var d = 0; d < 4; d++) {
    if (d === DIRS[g.dir].opp) continue;
    var nc = wrapCol(gc + DIRS[d].dx);
    var nr = gr + DIRS[d].dy;
    if (!isWalkable(state.grid, nc, nr, allowDoor)) continue;
    // Prevent re-entering ghost house unless eyes
    if (g.state !== "eyes" && state.grid[gr][gc] !== "G" && state.grid[gr][gc] !== "-" && (state.grid[nr][nc] === "-" || state.grid[nr][nc] === "G")) {
      continue;
    }
    var dist = (nc - tc) * (nc - tc) + (nr - tr) * (nr - tr);
    if (g.state === "fright") dist += (Math.random() - 0.5) * 14;
    if (dist < bestDist) {
      bestDist = dist;
      bestDir = d;
    }
  }
  return bestDir;
}

function stepMover(state, entity, speed, dt, isHero, allowDoor) {
  var move = speed * dt;
  var guard = 0;
  while (move > 1e-6 && guard++ < 8) {
    var cx = Math.round(entity.x);
    var cy = Math.round(entity.y);
    var atCenter = Math.abs(entity.x - cx) < 1e-4 && Math.abs(entity.y - cy) < 1e-4;

    if (atCenter) {
      entity.x = cx;
      entity.y = cy;
      if (isHero) {
        var desired = state.manualMode ? state.input.wantDir : computeAiDirection(state);
        if (desired >= 0) entity.nextDir = desired;
        if (entity.nextDir >= 0 && isWalkable(state.grid, cx + DIRS[entity.nextDir].dx, cy + DIRS[entity.nextDir].dy, false)) {
          entity.dir = entity.nextDir;
        }
        if (!isWalkable(state.grid, cx + DIRS[entity.dir].dx, cy + DIRS[entity.dir].dy, false)) {
          break;
        }
      } else {
        entity.dir = chooseGhostDir(state, entity);
        if (!isWalkable(state.grid, cx + DIRS[entity.dir].dx, cy + DIRS[entity.dir].dy, allowDoor)) {
          var opp = DIRS[entity.dir].opp;
          if (isWalkable(state.grid, cx + DIRS[opp].dx, cy + DIRS[opp].dy, allowDoor)) {
            entity.dir = opp;
          } else {
            break;
          }
        }
      }
      var stepOut = Math.min(move, 1.0);
      entity.x += DIRS[entity.dir].dx * stepOut;
      entity.y += DIRS[entity.dir].dy * stepOut;
      move -= stepOut;
    } else {
      // Allow instant 180-degree reversal mid-tile AND forgiving corner-cutting near intersections!
      if (isHero && state.manualMode && state.input.wantDir >= 0) {
        var wd = state.input.wantDir;
        if (wd === DIRS[entity.dir].opp) {
          entity.dir = wd;
          entity.nextDir = wd;
        } else if (wd !== entity.dir) {
          var nearDist = Math.abs(entity.x - cx) + Math.abs(entity.y - cy);
          if (nearDist < 0.24 && isWalkable(state.grid, cx + DIRS[wd].dx, cy + DIRS[wd].dy, false)) {
            entity.x = cx;
            entity.y = cy;
            entity.dir = wd;
            entity.nextDir = wd;
            continue;
          }
        }
      }
      var dx = DIRS[entity.dir].dx;
      var dy = DIRS[entity.dir].dy;
      var distToNext = 0;
      var targetX = entity.x;
      var targetY = entity.y;
      if (dx > 0) {
        targetX = Math.floor(entity.x + 1e-6) + 1;
        distToNext = targetX - entity.x;
      } else if (dx < 0) {
        targetX = Math.ceil(entity.x - 1e-6) - 1;
        distToNext = entity.x - targetX;
      } else if (dy > 0) {
        targetY = Math.floor(entity.y + 1e-6) + 1;
        distToNext = targetY - entity.y;
      } else if (dy < 0) {
        targetY = Math.ceil(entity.y - 1e-6) - 1;
        distToNext = entity.y - targetY;
      }

      if (move >= distToNext - 1e-6) {
        entity.x = targetX;
        entity.y = targetY;
        move = Math.max(0, move - distToNext);
      } else {
        entity.x += dx * move;
        entity.y += dy * move;
        move = 0;
      }
    }

    if (entity.x < -0.5) entity.x += COLS;
    if (entity.x >= COLS - 0.5) entity.x -= COLS;
  }
}

// =============================================================================
// SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  var dt = Math.min(rawDt, 0.05);
  state.time += dt;
  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  updateEffects(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === "clear") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 1.65) loadLevel(state, state.mazeIdx + 1, true);
    return;
  }
  if (state.phase === "dying") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 1.1) {
      if (state.lives > 0) {
        state.phase = "playing";
        resetPositions(state);
      } else {
        state.phase = "gameover";
        state.phaseTimer = 0;
      }
    }
    return;
  }
  if (state.phase === "gameover") {
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.1) restartGame(state);
    return;
  }

  state.runTime += dt;
  var h = state.hero;

  // Frightened timer decay
  if (state.frightTimer > 0) {
    state.frightTimer = Math.max(0, state.frightTimer - dt);
    if (state.frightTimer === 0) {
      for (var gf = 0; gf < state.ghosts.length; gf++) {
        if (state.ghosts[gf].state === "fright") state.ghosts[gf].state = "active";
      }
    }
  }

  // Boost meter (Space in manual mode for temporary speed surge!)
  state.boosting = state.manualMode && state.input.boost && state.boostMeter > 5;
  if (state.boosting) state.boostMeter = Math.max(0, state.boostMeter - 42 * dt);
  else state.boostMeter = Math.min(100, state.boostMeter + 14 * dt);

  // Move hero
  var effSpeed = h.speed * (state.boosting ? 1.38 : 1.0);
  stepMover(state, h, effSpeed, dt, true, false);
  h.mouth += dt * 13;

  // Leave subtle neon trail
  if (Math.random() < 0.45) {
    state.trail.push({ x: h.x, y: h.y, life: 0.22, maxLife: 0.22 });
  }
  for (var tr = state.trail.length - 1; tr >= 0; tr--) {
    state.trail[tr].life -= dt;
    if (state.trail[tr].life <= 0) state.trail.splice(tr, 1);
  }

  // Eat pellets / SUPER power orbs
  var hc = wrapCol(Math.round(h.x));
  var hr = Math.round(h.y);
  var cell = state.grid[hr][hc];
  if (cell === ".") {
    state.grid[hr][hc] = " ";
    state.pelletsLeft--;
    state.score += 10;
    emitSfx(state, "pkg", state.pelletsLeft);
  } else if (cell === "o") {
    state.grid[hr][hc] = " ";
    state.pelletsLeft--;
    state.score += 50;
    state.frightTimer = Math.max(5.5, 9.0 - (state.level - 1) * 0.45);
    state.frightCombo = 0;
    for (var gi = 0; gi < state.ghosts.length; gi++) {
      if (state.ghosts[gi].state === "active") {
        state.ghosts[gi].state = "fright";
        state.ghosts[gi].dir = DIRS[state.ghosts[gi].dir].opp;
      }
    }
    state.hitstopTimer = 0.045;
    state.impactFlashTimer = 0.06;
    state.impactFlashColor = "brightCyan";
    spawnShockwave(state, hc, hr, 58, "brightCyan");
    spawnPopup(state, hc, hr, "ROOT ACCESS!", "brightCyan");
    emitSfx(state, "levelup");
  }

  // Bonus package spawn & pickup
  state.bonusTimer -= dt;
  if (!state.bonusPkg && state.bonusTimer <= 0) {
    state.bonusPkg = {
      c: 10, r: 11,
      label: BONUS_PKGS[state.bonusIdx % BONUS_PKGS.length],
      life: 9.0
    };
    state.bonusIdx++;
    state.bonusTimer = 16.0;
  }
  if (state.bonusPkg) {
    state.bonusPkg.life -= dt;
    if (Math.abs(h.x - state.bonusPkg.c) < 0.7 && Math.abs(h.y - state.bonusPkg.r) < 0.7) {
      state.score += 500;
      spawnBurst(state, state.bonusPkg.c, state.bonusPkg.r, "brightGreen", 14);
      spawnPopup(state, state.bonusPkg.c, state.bonusPkg.r, state.bonusPkg.label + " +500", "brightGreen");
      emitSfx(state, "tetris");
      state.bonusPkg = null;
    } else if (state.bonusPkg.life <= 0) {
      state.bonusPkg = null;
    }
  }

  // Board clear!
  if (state.pelletsLeft <= 0) {
    state.score += 1000 * state.level;
    state.phase = "clear";
    state.phaseTimer = 0;
    spawnShockwave(state, 10, 8, 95, "brightGreen");
    spawnPopup(state, 10, 8, "MAZE CLEAR! +" + (1000 * state.level), "brightGreen");
    emitSfx(state, "victory");
    checkHighScore(state);
    return;
  }

  // Move ghosts & check collisions
  for (var gIdx = 0; gIdx < state.ghosts.length; gIdx++) {
    var g = state.ghosts[gIdx];
    if (g.state === "house") {
      g.releaseTimer -= dt;
      if (g.releaseTimer <= 0) {
        g.state = state.frightTimer > 0 ? "fright" : "active";
        g.x = 10; g.y = 7; g.dir = (gIdx % 2 === 0) ? 2 : 0;
      }
      continue;
    }
    var gSpd = g.speed * (g.state === "fright" ? 0.62 : (g.state === "eyes" ? 1.85 : 1.0));
    stepMover(state, g, gSpd, dt, false, g.state === "eyes");

    if (g.state === "eyes" && Math.abs(g.x - 10) < 0.6 && Math.abs(g.y - 9) < 0.6) {
      g.state = "active";
      g.x = 10; g.y = 7;
      continue;
    }

    var dx = Math.abs(h.x - g.x);
    var dy = Math.abs(h.y - g.y);
    if (dx < 0.62 && dy < 0.62) {
      if (g.state === "fright") {
        g.state = "eyes";
        state.frightCombo++;
        var bonus = 200 * Math.pow(2, Math.min(3, state.frightCombo - 1));
        state.score += bonus;
        state.hitstopTimer = 0.068;
        state.impactFlashTimer = 0.055;
        state.impactFlashColor = "brightCyan";
        state.shakeMag = 3.2; state.shakeTime = 0.16;
        spawnShockwave(state, g.x, g.y, 44, "brightCyan");
        spawnBurst(state, g.x, g.y, g.color, 16);
        spawnPopup(state, g.x, g.y, "FIXED: " + g.name + " +" + bonus, "brightCyan");
        emitSfx(state, "stomp", state.frightCombo);
      } else if (g.state === "active") {
        state.lives--;
        state.phase = "dying";
        state.phaseTimer = 0;
        state.shakeMag = 4.5; state.shakeTime = 0.25;
        spawnBurst(state, h.x, h.y, "brightRed", 22);
        spawnPopup(state, h.x, h.y, g.name + "!", "brightRed");
        emitSfx(state, state.lives > 0 ? "hurt" : "gameover");
        checkHighScore(state);
        return;
      }
    }
  }

  checkHighScore(state);
}

function checkHighScore(state) {
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function updateEffects(state, dt) {
  for (var i = state.particles.length - 1; i >= 0; i--) {
    var p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += (p.vx * dt) / 13;
    p.y += (p.vy * dt) / 13;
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
    pop.y += (pop.vy * dt) / 13;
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
    case "muted": return pal.muted;
    default: return pal.brightFg;
  }
}

function drawGhost(ctx, px, py, g, pal, state) {
  var bodyColor = g.state === "fright"
    ? ((state.frightTimer < 1.8 && Math.floor(state.time * 10) % 2 === 0) ? pal.brightFg : pal.cyan)
    : palColor(pal, g.color);

  if (g.state !== "eyes") {
    ctx.fillStyle = bodyColor;
    // Pixel-art rounded ghost dome + animated wavy skirt
    ctx.fillRect(px - 4, py - 5, 8, 2);
    ctx.fillRect(px - 5, py - 3, 10, 6);
    var wave = Math.floor(state.time * 8 + g.id) % 2;
    ctx.fillRect(px - 5, py + 3, 3, wave ? 2 : 1);
    ctx.fillRect(px - 1, py + 3, 2, wave ? 1 : 2);
    ctx.fillRect(px + 2, py + 3, 3, wave ? 2 : 1);
  }

  // Expressive eyes looking in travel direction
  var ex = DIRS[g.dir].dx;
  var ey = DIRS[g.dir].dy;
  if (g.state === "fright") {
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(px - 3, py - 2, 2, 2);
    ctx.fillRect(px + 1, py - 2, 2, 2);
    ctx.fillRect(px - 3, py + 1, 6, 1);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px - 4, py - 3, 3, 3);
    ctx.fillRect(px + 1, py - 3, 3, 3);
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(px - 3 + ex, py - 2 + ey, 1.5, 1.5);
    ctx.fillRect(px + 2 + ex, py - 2 + ey, 1.5, 1.5);
  }
}

function drawCard(ctx, x, y, w, h, title, pal, borderCol) {
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(x + 1, y + 1, w - 2, 11);
  ctx.strokeStyle = borderCol || pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = "bold 6.5px monospace";
  ctx.fillStyle = borderCol || pal.accent;
  ctx.fillText(title, x + 5, y + 9);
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

  var cell = 13;
  var mazeW = COLS * cell;   // 273
  var mazeH = ROWS * cell;   // 221
  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var mx = Math.round((viewW - mazeW) * 0.5 + shakeX);
  var my = Math.round(35 + shakeY);

  // Side panels (only if wide enough — gracefully fits 3:2 AND 16:9!)
  var sideW = Math.floor((viewW - mazeW - 28) * 0.5);
  if (sideW >= 62) {
    var lx = mx - sideW - 8;
    var rx = mx + mazeW + 8;

    drawCard(ctx, lx, my, sideW, 112, "DAEMONS", pal, pal.red);
    for (var gi = 0; gi < state.ghosts.length; gi++) {
      var gh = state.ghosts[gi];
      var gy = my + 24 + gi * 22;
      ctx.fillStyle = gh.state === "fright" ? pal.brightCyan : palColor(pal, gh.color);
      ctx.fillRect(lx + 6, gy - 4, 6, 6);
      ctx.font = "bold 6.5px monospace";
      ctx.fillStyle = pal.brightFg;
      ctx.fillText(gh.name, lx + 16, gy + 1);
      ctx.font = "6px monospace";
      ctx.fillStyle = gh.state === "fright" ? pal.brightCyan : pal.darkFg;
      ctx.fillText(gh.state === "fright" ? "PATCHABLE" : (gh.state === "house" ? "QUEUED" : "ACTIVE"), lx + 16, gy + 9);
    }

    drawCard(ctx, rx, my, sideW, 130, "TELEMETRY", pal, pal.accent);
    var rows = [
      ["SCORE", String(state.score), pal.brightFg],
      ["BEST", String(Math.max(state.bestScore, state.score)), pal.brightYellow],
      ["MAZE", "L" + state.level, pal.brightGreen],
      ["LEFT", String(state.pelletsLeft), pal.cyan],
      ["LIVES", "● ".repeat(Math.max(0, state.lives)).trim() || "0", pal.brightRed]
    ];
    for (var sr = 0; sr < rows.length; sr++) {
      var sy = my + 22 + sr * 21;
      ctx.font = "bold 6px monospace";
      ctx.fillStyle = pal.darkFg;
      ctx.fillText(rows[sr][0], rx + 6, sy);
      ctx.font = "bold 8px monospace";
      ctx.fillStyle = rows[sr][2];
      ctx.fillText(rows[sr][1], rx + 6, sy + 9);
    }

    drawCard(ctx, rx, my + 138, sideW, 40, "BOOST [SPC]", pal, state.boosting ? pal.brightCyan : pal.muted);
    ctx.fillStyle = pal.lightBg;
    ctx.fillRect(rx + 6, my + 158, sideW - 12, 8);
    ctx.fillStyle = state.boosting ? pal.brightCyan : pal.accent;
    ctx.fillRect(rx + 6, my + 158, Math.round((sideW - 12) * (state.boostMeter / 100)), 8);
  }

  // Maze backdrop
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(mx - 2, my - 2, mazeW + 4, mazeH + 4);
  ctx.globalAlpha = 1;

  // Render glowing Omarchy O-Maze neon walls & pellets
  var wallStroke = (state.phase === "clear" && Math.floor(state.time * 12) % 2 === 0)
    ? pal.brightGreen
    : (state.frightTimer > 0 ? pal.brightCyan : pal.accent);

  for (var r = 0; r < ROWS; r++) {
    for (var c = 0; c < COLS; c++) {
      var ch = state.grid[r][c];
      var tx = mx + c * cell;
      var ty = my + r * cell;

      if (ch === "#") {
        ctx.fillStyle = pal.lightBg;
        ctx.fillRect(tx + 1, ty + 1, cell - 2, cell - 2);
        ctx.fillStyle = wallStroke;
        // Draw glowing outline only on exposed corridor edges -> crisp Omarchy O-Maze silhouette!
        if (r > 0 && state.grid[r - 1][c] !== "#") ctx.fillRect(tx, ty + 1, cell, 1.5);
        if (r < ROWS - 1 && state.grid[r + 1][c] !== "#") ctx.fillRect(tx, ty + cell - 2.5, cell, 1.5);
        if (c > 0 && state.grid[r][c - 1] !== "#") ctx.fillRect(tx + 1, ty, 1.5, cell);
        if (c < COLS - 1 && state.grid[r][c + 1] !== "#") ctx.fillRect(tx + cell - 2.5, ty, 1.5, cell);
      } else if (ch === "-") {
        ctx.fillStyle = pal.brightMagenta;
        ctx.fillRect(tx, ty + 5, cell, 2);
      } else if (ch === ".") {
        ctx.fillStyle = pal.brightYellow;
        ctx.fillRect(tx + 5, ty + 5, 3, 3);
      } else if (ch === "o") {
        var pulse = 2.6 + Math.sin(state.time * 7) * 0.9;
        ctx.fillStyle = pal.brightCyan;
        ctx.beginPath();
        ctx.arc(tx + cell * 0.5, ty + cell * 0.5, pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle OMARCHY watermark inside ghost house
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = pal.muted;
  ctx.fillText("O-MAZE", mx + 10.5 * cell, my + 9.7 * cell);
  ctx.textAlign = "left";

  // Bonus package gem
  if (state.bonusPkg) {
    var bx = mx + (state.bonusPkg.c + 0.5) * cell;
    var by = my + (state.bonusPkg.r + 0.5) * cell + Math.sin(state.time * 6) * 1.5;
    ctx.fillStyle = pal.brightGreen;
    ctx.beginPath();
    ctx.moveTo(bx, by - 5); ctx.lineTo(bx + 5, by); ctx.lineTo(bx, by + 5); ctx.lineTo(bx - 5, by);
    ctx.closePath(); ctx.fill();
  }

  // Hero trail
  for (var ti = 0; ti < state.trail.length; ti++) {
    var trp = state.trail[ti];
    ctx.globalAlpha = (trp.life / trp.maxLife) * 0.32;
    ctx.fillStyle = state.boosting ? pal.brightCyan : pal.brightYellow;
    ctx.fillRect(mx + (trp.x + 0.5) * cell - 2, my + (trp.y + 0.5) * cell - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  // Hero chomper
  if (state.hero && state.phase !== "gameover") {
    var h = state.hero;
    var hx = mx + (h.x + 0.5) * cell;
    var hy = my + (h.y + 0.5) * cell;
    var baseAng = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5][h.dir] || 0;
    var open = state.phase === "dying"
      ? Math.min(Math.PI, state.phaseTimer * 3.2)
      : (0.18 + Math.abs(Math.sin(h.mouth)) * 0.62);
    ctx.fillStyle = state.boosting ? pal.brightCyan : pal.brightYellow;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.arc(hx, hy, 5.4, baseAng + open, baseAng + Math.PI * 2 - open);
    ctx.closePath();
    ctx.fill();
    if (pal.isLight) {
      ctx.strokeStyle = pal.brightFg;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }

  // Ghosts
  for (var g2 = 0; g2 < state.ghosts.length; g2++) {
    var gg = state.ghosts[g2];
    drawGhost(ctx, mx + (gg.x + 0.5) * cell, my + (gg.y + 0.5) * cell, gg, pal, state);
  }

  // Shockwaves, Particles & Popups
  for (var swi = 0; swi < state.shockwaves.length; swi++) {
    var sw = state.shockwaves[swi];
    ctx.globalAlpha = (sw.life / sw.maxLife) * 0.8;
    ctx.strokeStyle = palColor(pal, sw.colorKey);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx + (sw.x + 0.5) * cell, my + (sw.y + 0.5) * cell, sw.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (var pi = 0; pi < state.particles.length; pi++) {
    var pt = state.particles[pi];
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = palColor(pal, pt.colorKey);
    ctx.fillRect(Math.round(mx + (pt.x + 0.5) * cell), Math.round(my + (pt.y + 0.5) * cell), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  for (var pj = 0; pj < state.popups.length; pj++) {
    var pop = state.popups[pj];
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = "bold 7.5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pal.darkerBg;
    ctx.fillText(pop.text, Math.round(mx + (pop.x + 0.5) * cell) + 1, Math.round(my + (pop.y + 0.5) * cell) + 1);
    ctx.fillStyle = palColor(pal, pop.colorKey);
    ctx.fillText(pop.text, Math.round(mx + (pop.x + 0.5) * cell), Math.round(my + (pop.y + 0.5) * cell));
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // Impact Flash
  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(0.28, state.impactFlashTimer * 4.0);
    ctx.fillStyle = palColor(pal, state.impactFlashColor);
    ctx.fillRect(0, 22, viewW, WORLD_HEIGHT - 22);
    ctx.globalAlpha = 1;
  }

  // Top Bar
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.94;
  ctx.fillRect(0, 0, viewW, 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = state.frightTimer > 0 ? pal.brightCyan : pal.accent;
  ctx.fillRect(0, 21, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("O-MAZE RUNNER", 24, 14);
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = state.frightTimer > 0 ? pal.brightCyan : pal.brightGreen;
  ctx.fillText(state.frightTimer > 0 ? ("ROOT ACCESS " + state.frightTimer.toFixed(1) + "s") : ("MAZE " + state.level + " • PKGS LEFT " + state.pelletsLeft), viewW * 0.5, 14);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Banners
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 224, 38, "PLAYER 1 JOINED!", "WASD/ARROWS STEER • SPACE BOOST • ESC EXIT", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 200, 40, "KERNEL PANIC!", "SCORE " + state.score + "  •  REBOOTING...", pal.brightRed, pal, 1);
  } else if (state.stageBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 178, 24, "O-MAZE SECTOR " + state.level, "", pal.accent, pal, Math.min(1, state.stageBannerTimer * 1.6));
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
    ctx.fillText("[WASD/ARROWS] STEER  [SPACE] BOOST  [M] SOUND  [R] RESET  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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
