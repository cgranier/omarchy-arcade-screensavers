.pragma library

.import "mechanics.js" as Mechanics
.import "levels.js" as Levels
.import "enemies_air.js" as EnemiesAir
.import "enemies_ground.js" as EnemiesGround
.import "player.js" as Player
.import "bosses.js" as Bosses

// =============================================================================
// SILICON RAID — Orchestrator, Auto-AI Pilot, HUD & Cabinet Telemetry
// =============================================================================

var WORLD_HEIGHT = Mechanics.WORLD_HEIGHT;
var TOP_BAR_H = Mechanics.TOP_BAR_H;
var BOT_BAR_H = Mechanics.BOT_BAR_H;
var ARENA_W = Mechanics.ARENA_W;
var ARENA_H = Mechanics.ARENA_H;

var OMARCHY_EMBLEM = [
  "AAAAAAAAAAA","A.........A","A.AAAAAAA.A","A.A.....A.A","A.A.AAA.A.A",
  "A...A.A...A","A.AAA.AAA.A","A.A.....A.A","A.AAAAAAA.A","A.........A","AAAAAAAAAAA"
];

function pointToSegDist(px, py, x1, y1, x2, y2) {
  var vx = x2 - x1;
  var vy = y2 - y1;
  var lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  var t = Mechanics.clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

function syncBestScore(state) {
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.newRecordEvent = { bestScore: state.bestScore };
  }
}

function clearSectorOnClear(state) {
  state.eBullets = [];
  state.groundHazards = [];
  state.telegraphs = [];
  if (state.boss) Bosses.clearBossHazards(state.boss);
  if (state.levelState) Levels.clearActiveHazards(state.levelState);
  EnemiesAir.resetAirEnemies(state);
  state.groundEnemies = [];
  syncBestScore(state);
}

var PLAYER_HOOKS = {
  onBomb: function(state) {
    EnemiesAir.applyEmpToAir(state, 16);
    EnemiesGround.applyEmpToGround(state, 16);
    if (state.boss) {
      Bosses.damageBoss(state, 24, state.boss.x, state.boss.y, { hitAll: true });
    }
    if (state.boss) {
      Bosses.clearBossHazards(state.boss);
    }
    Levels.clearActiveHazards(state.levelState);
    if (state.phase === "sectorClear") {
      clearSectorOnClear(state);
    }
  },
  getTargets: function(state) {
    var out = [];
    var air = EnemiesAir.getAirTargets(state);
    var i;
    for (i = 0; i < air.length; i++) out.push(air[i]);
    if (state.boss) {
      var bt = Bosses.getBossTargets(state.boss);
      for (i = 0; i < bt.length; i++) out.push(bt[i]);
    }
    var gnd = EnemiesGround.getGroundTargets(state);
    for (i = 0; i < gnd.length; i++) out.push(gnd[i]);
    return out;
  },
  hitAir: function(state, b) {
    var enemies = state.enemies || [];
    for (var ei = enemies.length - 1; ei >= 0; ei--) {
      var en = enemies[ei];
      if (!en) continue;
      if (b.hitEntities && b.hitEntities[en.id]) continue;
      if (Math.hypot(b.x - en.x, b.y - en.y) <= b.r + en.r) {
        if (b.hitEntities) b.hitEntities[en.id] = true;
        var res = EnemiesAir.damageAirEnemy(state, ei, b.dmg, {
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          kind: b.kind,
          pierce: b.pierce,
          fromBomb: false
        });
        if (res && res.hit) {
          Mechanics.spawnBurst(state, b.x, b.y, res.shielded ? "brightCyan" : "brightCyan", 3, 0.45);
          if (b.pierce && b.pierce > 0) {
            b.pierce--;
          } else {
            return { hit: true, consumed: true };
          }
        }
      }
    }
    return { hit: false, consumed: false };
  },
  hitBoss: function(state, b) {
    if (!state.boss) return { hit: false, consumed: false };
    var bh = Bosses.checkBossHit(state.boss, b.x, b.y, b.r);
    if (!bh) return { hit: false, consumed: false };
    if (b.hitBossParts && b.hitBossParts[bh.id]) return { hit: false, consumed: false };
    var dRes = Bosses.damageBoss(state, b.dmg, b.x, b.y, {
      hitRadius: b.r,
      hitSet: b.hitBossParts
    });
    if (dRes && dRes.hit) {
      Mechanics.spawnBurst(state, b.x, b.y, "brightYellow", 4, 0.55);
      if (state.phase === "sectorClear") {
        clearSectorOnClear(state);
        return { hit: true, consumed: true };
      }
      if (b.pierce && b.pierce > 0) {
        b.pierce--;
        return { hit: true, consumed: false };
      }
      return { hit: true, consumed: true };
    }
    return { hit: false, consumed: false };
  },
  hitGround: function(state, b) {
    var gRes = EnemiesGround.damageGroundAt(state, b.x, b.y, b.r, b.dmg, b.hitEntities);
    if (gRes && gRes.hit) {
      Mechanics.spawnBurst(state, gRes.hitX, gRes.hitY, "orange", 3, 0.45);
      if (b.pierce && b.pierce > 0) {
        b.pierce--;
        return { hit: true, consumed: false };
      }
      return { hit: true, consumed: true };
    }
    return { hit: false, consumed: false };
  }
};

// =============================================================================
// GAME LIFECYCLE & HOST EXPORTS
// =============================================================================
function createGame(opts) {
  opts = opts || {};
  var manualMode = !!opts.manualMode;
  var startSector = ((Math.floor(opts.initialStage || 0) % Levels.SECTOR_COUNT) + Levels.SECTOR_COUNT) % Levels.SECTOR_COUNT;
  var seed = opts.initialSeed ? Number(opts.initialSeed) : 202612;

  var state = {
    manualMode: manualMode,
    showAttractHint: !manualMode,
    seed: seed,
    rng: Mechanics.makeRng(seed + 19),
    fxRng: Mechanics.makeRng(seed + 777),
    time: 0,
    lastViewW: ARENA_W,
    sectorIdx: startSector,
    loopNum: 1,
    sectorProgress: 0,
    phase: "playing", // "playing" | "bossWarn" | "boss" | "sectorClear" | "gameover"
    phaseTimer: 0,
    score: 0,
    bestScore: 0,
    kills: 0,
    chain: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    grazeCount: 0,
    overclockGauge: 0,
    overclockTimer: 0,
    overclockCount: 0,
    grazeSfxCd: 0,
    nextEntityId: 1,
    nextSquadId: 1,
    nextTelegraphId: 1,
    groundSeq: 0,
    waveCounter: 0,
    weaponDropCd: Mechanics.BALANCE.pickupPacing.initialWeaponCd,
    shieldDropCd: 0,
    bombDropCd: 0,
    themeName: "",
    themeToastTimer: 0,
    dropInBannerTimer: 0,
    sectorBannerTimer: 1.8,
    bossWarnTimer: 0,
    hitstopTimer: 0,
    impactFlashTimer: 0,
    impactFlashColor: "brightCyan",
    shakeTime: 0,
    shakeMaxTime: 0,
    shakeMag: 0,
    newRecordEvent: null,
    sfxQueue: [],
    sfxCooldowns: {},
    pointerActive: false,
    pointerX: ARENA_W * 0.5,
    pointerY: ARENA_H - 42,
    levelState: Levels.createLevelState(startSector, 1, seed),
    player: Player.createPlayerState(),
    pBullets: [],
    eBullets: [],
    enemies: [],
    groundEnemies: [],
    groundHazards: [],
    craters: [],
    pickups: [],
    boss: null,
    particles: [],
    shockwaves: [],
    popups: [],
    telegraphs: [],
    input: null
  };

  Player.clearInputs(state);
  EnemiesAir.resetAirEnemies(state);
  EnemiesGround.resetGround(state);
  return state;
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
    Mechanics.triggerFlash(state, "accent", 0.045);
  }
}

function setInput(state, name, active) {
  Player.setInput(state, name, active);
}

function setPointer(state, normX, normY) {
  Player.setPointer(state, normX, normY);
}

function clearInputs(state) {
  Player.clearInputs(state);
}

function triggerDropIn(state) {
  if (!state || state.manualMode) return;
  state.manualMode = true;
  state.pointerActive = false;
  Player.clearInputs(state);
  state.dropInBannerTimer = 1.7;
  state.sectorBannerTimer = 0;
  state.player.invuln = Math.max(state.player.invuln, Mechanics.BALANCE.hitFairness.dropInInvuln);
  state.player.shields = Math.max(state.player.shields, 3);
  state.player.bombs = Math.max(state.player.bombs, 2);
  Mechanics.triggerHitstop(state, 0.045);
  Mechanics.triggerFlash(state, "brightCyan", 0.06);
  Mechanics.spawnShockwave(state, state.player.x, state.player.y, 54, "brightCyan", 2.4);
  Mechanics.emitSfx(state, "dropin");
}

function toggleManualMode(state) {
  if (!state) return;
  if (!state.manualMode) {
    triggerDropIn(state);
    return;
  }
  state.manualMode = false;
  state.pointerActive = false;
  Player.clearInputs(state);
  Mechanics.spawnPopup(state, state.player.x, state.player.y - 14, "AUTO-AI PILOT", "accent");
}

function resetSector(state, sectorIdx, keepPlayer) {
  state.sectorIdx = ((Math.floor(sectorIdx || 0) % Levels.SECTOR_COUNT) + Levels.SECTOR_COUNT) % Levels.SECTOR_COUNT;
  state.sectorProgress = 0;
  state.phase = "playing";
  state.phaseTimer = 0;
  state.sectorBannerTimer = 1.8;
  state.bossWarnTimer = 0;
  state.boss = null;
  state.eBullets = [];
  state.telegraphs = [];

  if (!keepPlayer) {
    state.score = 0;
    state.kills = 0;
    state.chain = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.maxCombo = 0;
    state.grazeCount = 0;
    state.overclockGauge = 0;
    state.overclockTimer = 0;
    state.overclockCount = 0;
    state.grazeSfxCd = 0;
    state.loopNum = 1;
    state.weaponDropCd = Mechanics.BALANCE.pickupPacing.initialWeaponCd;
    state.shieldDropCd = 0;
    state.bombDropCd = 0;
    state.waveCounter = 0;
    state.pickups = [];
    state.particles = [];
    state.shockwaves = [];
    state.popups = [];
  } else {
    var floorCd = Mechanics.BALANCE.pickupPacing.sectorFloorCd;
    if (state.sectorIdx === 1 && state.player.weaponLv < 2) {
      state.weaponDropCd = Math.min(state.weaponDropCd, floorCd);
    } else if (state.sectorIdx === 2 && state.player.weaponLv < 3) {
      state.weaponDropCd = Math.min(state.weaponDropCd, floorCd);
    } else if (state.sectorIdx >= 3 && state.player.weaponLv < 4) {
      state.weaponDropCd = Math.min(state.weaponDropCd, floorCd);
    }
  }

  Levels.resetLevel(state.levelState, state.sectorIdx, state.loopNum, state.seed);
  EnemiesAir.resetAirEnemies(state);
  EnemiesGround.resetGround(state);
  Player.resetPlayer(state, keepPlayer);
}

function restartGame(state) {
  var seed = state.seed || 202612;
  state.rng = Mechanics.makeRng(seed + 19);
  state.fxRng = Mechanics.makeRng(seed + 777);
  resetSector(state, 0, false);
}

function nextStage(state) {
  var nextIdx = (state.sectorIdx + 1) % Levels.SECTOR_COUNT;
  if (nextIdx === 0) state.loopNum++;
  resetSector(state, nextIdx, true);
  Mechanics.emitSfx(state, "levelup");
}

function generateRandom(state, seed) {
  state.seed = (seed && seed > 0) ? Number(seed) : (((state.seed || 202612) + 7919) % 999983 + 17);
  state.rng = Mechanics.makeRng(state.seed);
  state.fxRng = Mechanics.makeRng(state.seed + 777);
  nextStage(state);
}

function jumpToStage(state, idx) {
  resetSector(state, Math.max(0, idx || 0), true);
}

// =============================================================================
// SMART AUTO-AI PILOT (Screensaver Attract Mode & TAB Toggle)
// =============================================================================
function computeAutoAi(state) {
  var p = state.player;
  var goalX = ARENA_W * 0.5 + Math.sin(state.time * 0.85) * 44;
  var goalY = ARENA_H - 56;
  var alignedBossTarget = false;

  // Count nearby bullets & track closest bullet for pickup gating + Focus-Fire gating
  var nearBullets = 0;
  var closestBulletDist = 9999;
  for (var nb = 0; nb < state.eBullets.length; nb++) {
    var eb0 = state.eBullets[nb];
    var bd0 = Math.hypot(eb0.x - p.x, eb0.y - p.y);
    if (bd0 < closestBulletDist) closestBulletDist = bd0;
    if (bd0 < 48) nearBullets++;
  }

  var bossHazards = state.boss ? Bosses.getBossHazards(state.boss) : [];
  var gndHazards = state.groundHazards || [];
  var lvlHazards = state.levelState ? Levels.getHazards(state.levelState) : [];
  var noActiveDanger = closestBulletDist > 64 && bossHazards.length === 0 && gndHazards.length === 0 && lvlHazards.length === 0;

  // 1. Prioritize valuable pickups first (never bait shards into walls or bottom edge)
  var bestPickup = null;
  var bestPDist = 220;
  for (var pi = 0; pi < state.pickups.length; pi++) {
    var pk = state.pickups[pi];
    var isUtil = pk.kind !== "shard";
    if (pk.y < (isUtil ? 90 : 145) || pk.y > (isUtil ? ARENA_H - 12 : ARENA_H - 22)) continue;
    if (!isUtil && !noActiveDanger && (pk.x < 28 || pk.x > ARENA_W - 28 || pk.y > ARENA_H - 26)) continue;
    if (pk.kind === "shard" && bestPickup && bestPickup.kind !== "shard") continue;
    var pd = Math.hypot(pk.x - p.x, pk.y - p.y);
    var bonus = isUtil ? -120 : 0;
    if (pd + bonus < bestPDist) {
      bestPDist = pd + bonus;
      bestPickup = pk;
    }
  }
  var utilChase = !!(bestPickup && bestPickup.kind !== "shard");

  if (bestPickup) {
    goalX = bestPickup.x;
    goalY = bestPickup.y + 4;
  } else if (state.boss) {
    var bossTargets = Bosses.getBossTargets(state.boss);
    if (bossTargets.length > 0) {
      var bestBt = bossTargets[0];
      var bestBtScore = 1e9;
      for (var bi = 0; bi < bossTargets.length; bi++) {
        var bt = bossTargets[bi];
        var bSc = Math.abs(bt.x - p.x) - bt.priority * 2.2;
        if (bSc < bestBtScore) {
          bestBtScore = bSc;
          bestBt = bt;
        }
      }
      goalX = bestBt.x;
      goalY = ARENA_H - 46;
      if (Math.abs(p.x - bestBt.x) < 15 && !(state.sectorIdx === 0 && state.boss.phase === 1)) {
        alignedBossTarget = true;
      }
    }
  } else {
    var airTargets = EnemiesAir.getAirTargets(state);
    var gndTargets = EnemiesGround.getGroundTargets(state);
    var bestTarget = null;
    var bestTScore = 1e9;
    var ti;
    for (ti = 0; ti < airTargets.length; ti++) {
      var at = airTargets[ti];
      if (at.y < 8 || at.y > ARENA_H - 56) continue;
      var aSc = Math.abs(at.x - p.x) + (ARENA_H - at.y) * 0.25 - at.priority * 22;
      if (aSc < bestTScore) { bestTScore = aSc; bestTarget = at; }
    }
    for (ti = 0; ti < gndTargets.length; ti++) {
      var gt = gndTargets[ti];
      if (gt.y < 14 || gt.y > ARENA_H - 60) continue;
      var gSc = Math.abs(gt.x - p.x) + (ARENA_H - gt.y) * 0.30 - gt.priority * 16;
      if (gSc < bestTScore) { bestTScore = gSc; bestTarget = gt; }
    }
    if (bestTarget) goalX = bestTarget.x;
  }

  if (!utilChase) {
    goalX = Mechanics.clamp(goalX, 36, ARENA_W - 36);
    goalY = Mechanics.clamp(goalY, ARENA_H - 82, ARENA_H - 34);
  }

  var escapingWallTelegraph = false;

  // Proactively steer goalX into open corridor if a data_barrier or vertical hazard threatens current goalX
  if (!bestPickup || bestPickup.kind === "shard") {
    for (var lhi = 0; lhi < lvlHazards.length; lhi++) {
      var lhz = lvlHazards[lhi];
      if (!lhz.lethal || lhz.phase === "cooldown") continue;
      if (lhz.shape === "barrier_h") {
        goalX = lhz.gapX + lhz.gapW * 0.5;
        break;
      }
      if (lhz.shape === "rect_v") {
        var leftSafe = lhz.x - 20;
        var rightSafe = lhz.x + lhz.w + 20;
        if (lhz.phase === "telegraph" && lhz.timer > 0.25) {
          if (p.x < lhz.x + 4 && lhz.x < 52) {
            goalX = rightSafe;
            escapingWallTelegraph = true;
          } else if (p.x > lhz.x + lhz.w - 4 && lhz.x + lhz.w > ARENA_W - 52) {
            goalX = leftSafe;
            escapingWallTelegraph = true;
          }
        }
        if (!escapingWallTelegraph && goalX >= lhz.x - 14 && goalX <= lhz.x + lhz.w + 14) {
          if (leftSafe < 40) goalX = rightSafe;
          else if (rightSafe > ARENA_W - 40) goalX = leftSafe;
          else goalX = (Math.abs(p.x - leftSafe) <= Math.abs(p.x - rightSafe)) ? leftSafe : rightSafe;
        }
      } else if (lhz.shape === "circle" && Math.abs(p.x - lhz.x) < lhz.r + 14 && lhz.y > 70) {
        var cLeft = lhz.x - lhz.r - 18;
        var cRight = lhz.x + lhz.r + 18;
        if (cLeft < 36) goalX = cRight;
        else if (cRight > ARENA_W - 36) goalX = cLeft;
        else goalX = (p.x <= lhz.x) ? cLeft : cRight;
      }
    }
  }

  var dirs = [
    [0, 0],
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707],
    [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45],
    [0.32, 0.32], [-0.32, 0.32], [0.32, -0.32], [-0.32, -0.32]
  ];
  var bestDir = dirs[0];
  var bestCost = 1e12;
  var bestBombDanger = 1e12;
  var curDanger = 0;
  var curBombDanger = 0;
  var lookStep = Player.PLAYER_SPEED * 0.14;
  var prevAx = state._aiDirX || 0;
  var prevAy = state._aiDirY || 0;
  var hasPrevDir = (prevAx * prevAx + prevAy * prevAy) > 0.1;

  for (var di = 0; di < dirs.length; di++) {
    var dx = dirs[di][0];
    var dy = dirs[di][1];
    var nx = Mechanics.clamp(p.x + dx * lookStep, 14, ARENA_W - 14);
    var ny = Mechanics.clamp(p.y + dy * lookStep, ARENA_H - 108, ARENA_H - 16);

    var cost = Math.hypot(nx - goalX, (ny - goalY) * 1.35) * 0.28;
    var edgeCost = 0;
    if (!utilChase) {
      if (nx < 30) edgeCost += (30 - nx) * 7.5;
      if (nx > ARENA_W - 30) edgeCost += (nx - (ARENA_W - 30)) * 7.5;
      if (ny > ARENA_H - 34) edgeCost += (ny - (ARENA_H - 34)) * 5.0;
      if ((p.x < 22 && dx < 0) || (p.x > ARENA_W - 22 && dx > 0)) edgeCost += 55;
      if (p.y > ARENA_H - 24 && dy > 0) edgeCost += 55;
    }
    if (hasPrevDir && (dx * prevAx + dy * prevAy) < -0.15) {
      cost += 2.0;
    }

    var danger = 0;
    var bombDanger = 0;

    // Check near-step segment [p -> 55% of step] at 0.03s, [55% -> nx] at 0.10s, plus 0.06s, 0.13s, 0.22s
    var nearX = p.x + (nx - p.x) * 0.55;
    var nearY = p.y + (ny - p.y) * 0.55;
    for (var bIdx = 0; bIdx < state.eBullets.length; bIdx++) {
      var eb = state.eBullets[bIdx];
      var dPath1 = pointToSegDist(eb.x + eb.vx * 0.03, eb.y + eb.vy * 0.03, p.x, p.y, nearX, nearY);
      var dPath2 = pointToSegDist(eb.x + eb.vx * 0.10, eb.y + eb.vy * 0.10, nearX, nearY, nx, ny);
      var dPath = dPath1 < dPath2 ? dPath1 : dPath2;
      var d1 = Math.hypot(nx - (eb.x + eb.vx * 0.06), ny - (eb.y + eb.vy * 0.06));
      var d2 = Math.hypot(nx - (eb.x + eb.vx * 0.13), ny - (eb.y + eb.vy * 0.13));
      var d3 = Math.hypot(nx - (eb.x + eb.vx * 0.22), ny - (eb.y + eb.vy * 0.22));
      var mdFuture = d1 < d2 ? (d1 < d3 ? d1 : d3) : (d2 < d3 ? d2 : d3);
      var md = dPath < mdFuture ? dPath : mdFuture;
      var snipeW = eb.speedClass === "snipe" ? 1.45 : 1.0;
      if (md < 36) {
        var inv = (36 - md) / 36;
        danger += inv * inv * (md < 13 ? 1050 : 240) * snipeW;
      }
      if (mdFuture < 34) {
        var invF = (34 - mdFuture) / 34;
        bombDanger += invF * invF * (mdFuture < 12 ? 980 : 210) * snipeW;
      }
    }

    // Air enemy body collision avoidance
    for (var ei = 0; ei < state.enemies.length; ei++) {
      var en = state.enemies[ei];
      var ed = Math.hypot(nx - (en.x + (en.vx || 0) * 0.14), ny - (en.y + (en.vy || 0) * 0.14));
      if (ed < 46) {
        var einv = (46 - ed) / 46;
        var ePen = einv * einv * (ed < 20 ? 1250 : 270);
        danger += ePen;
        bombDanger += ePen;
      }
    }

    // Linked capacitor coil arc hazards
    for (var ghi = 0; ghi < gndHazards.length; ghi++) {
      var gh = gndHazards[ghi];
      var gd = pointToSegDist(nx, ny, gh.x1, gh.y1, gh.x2, gh.y2) - (gh.halfW || 5.5);
      if (gd < 24) {
        var gpen = (24 - Math.max(-6, gd)) / 24;
        var gVal = gpen * gpen * (gh.live ? 980 : 420);
        danger += gVal;
        bombDanger += gVal;
      }
    }

    // Level scrolling hazards (0.04s + 0.16s + 0.28s lookahead + strict lethal boundary guard)
    var hVal = 0;
    if (!escapingWallTelegraph) {
      var h0 = Levels.sampleHazardDanger(state.levelState, nx, ny, 0.04);
      var h1 = Levels.sampleHazardDanger(state.levelState, nx, ny, 0.16);
      var h2 = Levels.sampleHazardDanger(state.levelState, nx, ny, 0.28);
      hVal = h0 > h1 ? (h0 > h2 ? h0 : h2) : (h1 > h2 ? h1 : h2);
      for (var lhc = 0; lhc < lvlHazards.length; lhc++) {
        var lh = lvlHazards[lhc];
        if (!lh.lethal || lh.phase === "cooldown") continue;
        if (lh.phase === "telegraph" && lh.timer > 0.65) continue;
        if (lh.shape === "circle") {
          var cd0 = Math.hypot(nx - lh.x, ny - lh.y);
          var cd1 = Math.hypot(nx - lh.x, ny - (lh.y + 18));
          var mcd = cd0 < cd1 ? cd0 : cd1;
          if (mcd < lh.r + 6) hVal = Math.max(hVal, lh.phase === "active" ? 950 : 620);
        } else if (lh.shape === "rect_v") {
          if (nx >= lh.x - 4 && nx <= lh.x + lh.w + 4) {
            hVal = Math.max(hVal, lh.phase === "active" ? 950 : 620);
          }
        }
      }
    }
    danger += hVal;
    if (hVal > 450) bombDanger += hVal * 0.65;

    // Boss beams & imminent pincer telegraphs
    for (var bhi = 0; bhi < bossHazards.length; bhi++) {
      var bh = bossHazards[bhi];
      var bd = pointToSegDist(nx, ny, bh.x1, bh.y1, bh.x2, bh.y2) - (bh.halfW || 6);
      if (bd < 26) {
        var bpen = (26 - Math.max(-8, bd)) / 26;
        var bVal = bpen * bpen * (bh.active ? 1150 : 580);
        danger += bVal;
        bombDanger += bVal;
      }
    }

    if (di === 0) {
      curDanger = danger;
      curBombDanger = bombDanger;
    }
    var effEdge = state.boss ? edgeCost * 0.25 : edgeCost;
    cost += danger + (danger > 480 ? Math.min(24, effEdge * 0.25) : effEdge);
    if (cost < bestCost) {
      bestCost = cost;
      bestBombDanger = bombDanger;
      bestDir = dirs[di];
    }
  }

  state._aiDirX = bestDir[0];
  state._aiDirY = bestDir[1];

  var curHazDanger = Levels.sampleHazardDanger(state.levelState, p.x, p.y, 0.25);
  var nearBossHaz = false;
  for (var bhz = 0; bhz < bossHazards.length; bhz++) {
    var bh0 = bossHazards[bhz];
    if (pointToSegDist(p.x, p.y, bh0.x1, bh0.y1, bh0.x2, bh0.y2) - (bh0.halfW || 6) < 34) {
      nearBossHaz = true;
      break;
    }
  }
  var nearGndHaz = false;
  for (var ghz = 0; ghz < gndHazards.length; ghz++) {
    var gh0 = gndHazards[ghz];
    if (pointToSegDist(p.x, p.y, gh0.x1, gh0.y1, gh0.x2, gh0.y2) - (gh0.halfW || 5.5) < 34) {
      nearGndHaz = true;
      break;
    }
  }

  var safeForFocus = curHazDanger <= 25 && !nearBossHaz && !nearGndHaz && curDanger <= 140 && closestBulletDist > 24;
  var wantFocus = safeForFocus && (nearBullets >= 4 || alignedBossTarget);
  var bombCurMin = p.shields <= 1 ? 460 : 660;
  var bombBestMin = p.shields <= 1 ? 200 : 380;
  var wantBomb = (curBombDanger > bombCurMin && bestBombDanger > bombBestMin &&
    p.bombs > 0 && p.invuln <= 0 &&
    (state.eBullets.length >= 12 || nearBossHaz || p.shields <= 1));
  return { mx: bestDir[0], my: bestDir[1], focus: wantFocus, fire: true, bomb: wantBomb };
}

// =============================================================================
// SIMULATION STEP
// =============================================================================
function stepGame(state, rawDt) {
  if (!state) return;
  var dt = Math.min(rawDt || 0.016, 0.05);
  state.time += dt;

  if (state.themeToastTimer > 0) state.themeToastTimer = Math.max(0, state.themeToastTimer - dt);
  if (state.dropInBannerTimer > 0) state.dropInBannerTimer = Math.max(0, state.dropInBannerTimer - dt);
  if (state.sectorBannerTimer > 0) state.sectorBannerTimer = Math.max(0, state.sectorBannerTimer - dt);
  if (state.bossWarnTimer > 0) state.bossWarnTimer = Math.max(0, state.bossWarnTimer - dt);
  if (state.impactFlashTimer > 0) state.impactFlashTimer = Math.max(0, state.impactFlashTimer - dt);
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

  Mechanics.stepComboAndOverclock(state, dt);
  Mechanics.updateEffects(state, dt);
  Mechanics.updateTelegraphs(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  var hasCarrier = false;
  for (var hc = 0; hc < state.enemies.length; hc++) {
    if (state.enemies[hc].kind === "carrier") {
      hasCarrier = true;
      break;
    }
  }

  var lvlStep = Levels.stepLevel(state.levelState, dt, state.phase, {
    playerX: state.player.x,
    playerY: state.player.y,
    playerWeaponLv: state.player.weaponLv,
    playerShields: state.player.shields,
    playerBombs: state.player.bombs,
    activeAirCount: state.enemies.length,
    activeGroundCount: state.groundEnemies.length,
    hasCarrier: hasCarrier,
    state: state
  });
  state.sectorProgress = state.levelState.sectorProgress;

  if (state.phase === "gameover") {
    EnemiesGround.updateGround(state, dt, lvlStep.scrollSpd);
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.2) restartGame(state);
    return;
  }

  if (state.phase === "sectorClear") {
    clearSectorOnClear(state);
    if (state.input) state.input.bombQueued = false;
    Player.stepPlayer(state, dt, state.manualMode ? null : { mx: 0, my: 0, fire: false, focus: false, bomb: false }, PLAYER_HOOKS);
    Mechanics.updatePickups(state, dt);
    syncBestScore(state);
    state.phaseTimer += dt;
    if (state.phaseTimer >= 2.0) {
      nextStage(state);
    }
    return;
  }

  // Handle level timeline spawns & boss transitions
  var si;
  for (si = 0; si < lvlStep.airSpawns.length; si++) {
    var asp = lvlStep.airSpawns[si];
    EnemiesAir.spawnFormation(state, asp.pattern, asp);
  }
  for (si = 0; si < lvlStep.groundSpawns.length; si++) {
    EnemiesGround.spawnGroundWave(state, lvlStep.groundSpawns[si]);
  }

  if (lvlStep.triggerBossWarn && state.phase === "playing") {
    state.phase = "bossWarn";
    state.phaseTimer = 0;
    state.bossWarnTimer = 2.0;
    Levels.clearActiveHazards(state.levelState);
    Mechanics.emitSfx(state, "clock");
  }
  if (lvlStep.triggerBossSpawn && state.phase === "bossWarn") {
    Bosses.spawnBoss(state, state.sectorIdx, state.loopNum);
  }

  // Player movement, focus-fire, bombs & level hazard push/damage
  var aiCmd = state.manualMode ? null : computeAutoAi(state);
  Player.stepPlayer(state, dt, aiCmd, PLAYER_HOOKS);
  if (state.phase === "sectorClear") return;

  var hazRes = Levels.evaluateHazardAt(state.levelState, state.player.x, state.player.y, Mechanics.PLAYER_HIT_R);
  if (hazRes.pushVx !== 0 || hazRes.pushVy !== 0) {
    state.player.x = Mechanics.clamp(state.player.x + hazRes.pushVx * dt, 11, ARENA_W - 11);
    state.player.y = Mechanics.clamp(state.player.y + hazRes.pushVy * dt, 20, ARENA_H - 13);
  }
  if (hazRes.hit) {
    Mechanics.applyHitPlayer(state);
  }

  if (EnemiesGround.checkPlayerHazardHit(state, state.player.x, state.player.y, Mechanics.PLAYER_HIT_R)) {
    Mechanics.applyHitPlayer(state);
  }

  // Bullets, Ground, Air, Boss, Enemy Bullets & Pickups
  Player.stepPlayerBullets(state, dt, PLAYER_HOOKS);
  if (state.phase === "sectorClear") {
    clearSectorOnClear(state);
    return;
  }

  EnemiesGround.updateGround(state, dt, lvlStep.scrollSpd);
  EnemiesAir.updateAirEnemies(state, dt);

  if (state.boss) {
    Bosses.updateBoss(state, dt);
  }

  Mechanics.checkGrazeAndBulletHits(state, dt);
  Mechanics.updatePickups(state, dt);
  syncBestScore(state);
}

// =============================================================================
// RENDERER — LIVE MOTHERBOARD PCB, TELEMETRY BEZELS & HUD
// =============================================================================
function renderGame(ctx, width, height, state, pal) {
  if (!ctx || !state || !pal || width <= 0 || height <= 0) return;
  var scale = height / WORLD_HEIGHT;
  var viewW = width / scale;
  state.lastViewW = viewW;

  var sec = Levels.getSector(state.sectorIdx);
  var secAccent = Mechanics.palColor(pal, sec.accentKey);
  var warnCol = Mechanics.palColor(pal, sec.warnKey);
  var rankInfo = Mechanics.getRankInfo(state);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(scale, scale);

  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(0, 0, viewW, WORLD_HEIGHT);

  var shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * state.shakeMag * 2 : 0;
  var ox = Math.round((viewW - ARENA_W) * 0.5 + shakeX);
  var oy = Math.round(TOP_BAR_H + shakeY);

  if (viewW > ARENA_W + 64) {
    drawCabinetBezels(ctx, viewW, ox, state, pal, sec, secAccent, rankInfo);
  }

  // --- CLIPPED VERTICAL MOTHERBOARD PLAYFIELD ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, ARENA_W, ARENA_H);
  ctx.clip();

  Levels.renderBackground(ctx, ox, oy, state.levelState, pal);
  Levels.renderHazards(ctx, ox, oy, state.levelState, pal, "ground");
  EnemiesGround.renderGroundLayer(ctx, ox, oy, state, pal, secAccent);
  Mechanics.renderPickups(ctx, ox, oy, state, pal);
  EnemiesAir.renderAirEnemies(ctx, ox, oy, state, pal);

  if (state.boss) {
    Bosses.drawBoss(ctx, ox, oy, state.boss, state, pal, secAccent);
  }

  Levels.renderHazards(ctx, ox, oy, state.levelState, pal, "overlay");
  Mechanics.renderTelegraphs(ctx, ox, oy, state, pal);
  Player.renderPlayerBullets(ctx, ox, oy, state, pal);
  Player.renderPlayerShip(ctx, ox, oy, state, pal, secAccent);

  // Enemy Bullets (high-contrast glowing cores)
  for (var ebi = 0; ebi < state.eBullets.length; ebi++) {
    var eb = state.eBullets[ebi];
    var ex = ox + eb.x;
    var ey = oy + eb.y;
    ctx.fillStyle = Mechanics.palColor(pal, eb.colorKey);
    ctx.beginPath(); ctx.arc(ex, ey, eb.r + 1.0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.brightFg;
    ctx.beginPath(); ctx.arc(ex, ey, eb.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }

  Mechanics.renderEffects(ctx, ox, oy, state, pal);

  if (state.boss) {
    Bosses.drawBossHud(ctx, ox, oy, ARENA_W, state.boss, state, pal, secAccent);
  }

  if (state.impactFlashTimer > 0) {
    ctx.globalAlpha = Math.min(Mechanics.BALANCE.fxCaps.maxFlashAlpha, state.impactFlashTimer * 2.2);
    ctx.fillStyle = Mechanics.palColor(pal, state.impactFlashColor);
    ctx.fillRect(ox, oy, ARENA_W, ARENA_H);
    ctx.globalAlpha = 1;
  }

  ctx.restore(); // End clipped playfield

  // Playfield border frame
  ctx.strokeStyle = rankInfo.overclockActive ? pal.brightCyan : secAccent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox + 0.5, oy + 0.5, ARENA_W - 1, ARENA_H - 1);

  // --- TOP HUD BAR ---
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = 0.96;
  ctx.fillRect(0, 0, viewW, TOP_BAR_H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = secAccent;
  ctx.fillRect(0, TOP_BAR_H - 1, viewW, 1);

  ctx.fillStyle = pal.accent;
  for (var er = 0; er < OMARCHY_EMBLEM.length; er++) {
    for (var ec = 0; ec < OMARCHY_EMBLEM[er].length; ec++) {
      if (OMARCHY_EMBLEM[er].charAt(ec) === "A") ctx.fillRect(8 + ec, 5 + er, 1, 1);
    }
  }
  ctx.font = "bold 9px monospace";
  ctx.fillStyle = pal.brightFg;
  ctx.fillText("SILICON RAID", 24, 14);

  ctx.textAlign = "center";
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = secAccent;
  ctx.fillText("SEC " + (state.sectorIdx + 1) + ": " + sec.name, viewW * 0.5, 14);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.brightYellow;
  ctx.fillText("SCORE " + state.score, viewW - 8, 14);
  ctx.textAlign = "left";

  // Compact HUD pips inside arena when narrow (no side bezels)
  if (viewW <= ARENA_W + 64) {
    ctx.font = "bold 6.5px monospace";
    ctx.fillStyle = pal.brightGreen;
    var narrowOc = rankInfo.overclockActive ? ("OC " + rankInfo.overclockTimer.toFixed(1) + "s") : ("OC " + Math.round(rankInfo.overclockPct * 100) + "%");
    ctx.fillText(
      "SHD " + state.player.shields + "  EMP " + state.player.bombs + "  LV" + state.player.weaponLv +
      "  " + rankInfo.rank + " x" + rankInfo.mult.toFixed(1) + "  GRZ " + state.grazeCount + "  " + narrowOc,
      ox + 5,
      oy + ARENA_H - 5
    );
  }

  // --- NON-OVERLAPPING BANNERS ---
  if (state.dropInBannerTimer > 0) {
    drawBanner(ctx, viewW, 56, 232, 47, "PLAYER 1 JOINED!", "WASD/MOUSE MOVE • Z/SPACE FOCUS • SHIFT EMP", pal.brightCyan, pal, Math.min(1, state.dropInBannerTimer * 1.6), "Built by @cgranier with Neon");
  } else if (state.phase === "gameover") {
    drawBanner(ctx, viewW, 110, 198, 40, "KERNEL PANIC!", "SCORE " + state.score + "  •  REBOOTING...", pal.brightRed, pal, 1);
  } else if (state.bossWarnTimer > 0) {
    var pulse = 0.65 + 0.35 * Math.sin(state.time * 18);
    drawBanner(ctx, viewW, 102, 212, 36, "WARNING: BOSS DETECTED", sec.bossName, warnCol, pal, pulse);
  } else if (state.phase === "sectorClear") {
    drawBanner(ctx, viewW, 106, 206, 36, "SECTOR CLEARED!", "ADVANCING TO NEXT BUS...", pal.brightGreen, pal, 1);
  } else if (state.sectorBannerTimer > 0) {
    drawBanner(ctx, viewW, 54, 196, 28, "SECTOR " + (state.sectorIdx + 1) + " • " + sec.name, "", secAccent, pal, Math.min(1, state.sectorBannerTimer * 1.6));
  }

  if (state.themeToastTimer > 0) {
    var ty = state.dropInBannerTimer > 0 ? 112 : 94;
    drawBanner(ctx, viewW, ty, 168, 22, "THEME: " + state.themeName, "", pal.accent, pal, Math.min(1, state.themeToastTimer * 1.6));
  }

  // --- BOTTOM HINT BAR + ATTRACT CREDIT ---
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.90 : 0.84;
  ctx.fillRect(0, WORLD_HEIGHT - BOT_BAR_H, viewW, BOT_BAR_H);
  ctx.globalAlpha = 1;
  ctx.font = "bold 6.8px monospace";
  ctx.textAlign = "center";
  if (state.manualMode) {
    ctx.fillStyle = pal.fg;
    ctx.fillText("[WASD/MOUSE] MOVE  [Z/SPACE/CLICK] FOCUS  [SHIFT] EMP  [1-4] SECTOR  [R] RESET  [M] SOUND  [TAB] AI  [ESC] QUIT", viewW * 0.5, WORLD_HEIGHT - 4);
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

  // Theme-safe CRT scanlines (zero rgba)
  ctx.fillStyle = pal.darkerBg;
  ctx.globalAlpha = pal.isLight ? 0.025 : 0.07;
  for (var sl = 0; sl < WORLD_HEIGHT; sl += 4) ctx.fillRect(0, sl, viewW, 1);
  ctx.globalAlpha = 1;

  ctx.restore();
}

// =============================================================================
// SIDE CABINET TELEMETRY BEZELS & BANNERS
// =============================================================================
function drawCabinetBezels(ctx, viewW, ox, state, pal, sec, secAccent, rankInfo) {
  var sideW = ox - 10;
  if (sideW < 58) return;
  var lx = 8;
  var rx = ox + ARENA_W + 6;
  var rw = viewW - rx - 8;
  var py = TOP_BAR_H + 10;
  var panelH = 192;
  var lBarW = Math.max(24, sideW - 16);
  var rBarW = Math.max(24, rw - 14);

  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(lx, py, sideW - 4, panelH);
  ctx.fillRect(rx, py, rw, panelH);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = rankInfo.overclockActive ? pal.brightCyan : pal.muted;
  ctx.lineWidth = 1;
  ctx.strokeRect(lx + 0.5, py + 0.5, sideW - 5, panelH - 1);
  ctx.strokeRect(rx + 0.5, py + 0.5, rw - 1, panelH - 1);

  // Left Panel: Ship Systems (Shields, EMP Bombs, Weapon Tier, Overclock Surge, Mode, Loop)
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = secAccent;
  ctx.fillText("SYSTEMS", lx + 6, py + 13);

  ctx.fillStyle = pal.fg;
  ctx.fillText("SHIELD", lx + 6, py + 29);
  for (var sh = 0; sh < Mechanics.MAX_SHIELDS; sh++) {
    ctx.fillStyle = sh < state.player.shields ? pal.brightGreen : pal.lightBg;
    ctx.fillRect(lx + 6 + sh * 12, py + 33, 9, 6);
  }

  ctx.fillStyle = pal.fg;
  ctx.fillText("EMP BOMBS", lx + 6, py + 53);
  for (var bm = 0; bm < Mechanics.MAX_BOMBS; bm++) {
    ctx.fillStyle = bm < state.player.bombs ? pal.brightYellow : pal.lightBg;
    ctx.fillRect(lx + 6 + bm * 10, py + 57, 7, 6);
  }

  ctx.fillStyle = pal.fg;
  ctx.fillText("WEAPON", lx + 6, py + 77);
  ctx.fillStyle = state.player.weaponLv >= 4 ? pal.brightMagenta : pal.brightCyan;
  ctx.font = "bold 7.5px monospace";
  var wLbl = state.player.weaponLv >= 4 ? "LV4 MAX" : ("LV" + state.player.weaponLv + " PULSE");
  if (state.player.isFocus) wLbl += " [FOC]";
  ctx.fillText(wLbl, lx + 6, py + 88);

  ctx.font = "bold 7px monospace";
  ctx.fillStyle = rankInfo.overclockActive ? pal.brightCyan : pal.fg;
  ctx.fillText(rankInfo.overclockActive ? "OVERCLOCK!" : "SURGE GAUGE", lx + 6, py + 106);
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(lx + 6, py + 110, lBarW, 6);
  var ocFill = rankInfo.overclockActive
    ? Mechanics.clamp(rankInfo.overclockTimer / Mechanics.BALANCE.overclock.duration, 0, 1)
    : rankInfo.overclockPct;
  ctx.fillStyle = rankInfo.overclockActive ? pal.brightCyan : (ocFill > 0.75 ? pal.brightYellow : pal.accent);
  ctx.fillRect(lx + 6, py + 110, Math.round(lBarW * ocFill), 6);
  ctx.fillStyle = rankInfo.overclockActive ? pal.brightYellow : pal.muted;
  ctx.fillText(rankInfo.overclockActive ? (rankInfo.overclockTimer.toFixed(1) + "s SURGE") : (Math.round(ocFill * 100) + "%"), lx + 6, py + 126);

  ctx.fillStyle = pal.fg;
  ctx.fillText("MODE", lx + 6, py + 146);
  ctx.fillStyle = state.manualMode ? pal.brightCyan : pal.accent;
  ctx.fillText(state.manualMode ? "MANUAL P1" : "AUTO-AI", lx + 6, py + 157);
  ctx.fillStyle = pal.muted;
  ctx.fillText("LOOP " + state.loopNum, lx + 6, py + 178);

  // Right Panel: Telemetry (Best, Chain Rank & Mult, Graze, Kills, Boss/Sector Progress)
  ctx.font = "bold 7px monospace";
  ctx.fillStyle = secAccent;
  ctx.fillText("TELEMETRY", rx + 6, py + 13);

  ctx.fillStyle = pal.fg;
  ctx.fillText("BEST", rx + 6, py + 29);
  ctx.fillStyle = pal.brightYellow;
  ctx.font = "bold 8.5px monospace";
  ctx.fillText(String(state.bestScore), rx + 6, py + 40);

  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.fg;
  ctx.fillText("CHAIN RANK", rx + 6, py + 58);
  ctx.fillStyle = Mechanics.palColor(pal, rankInfo.colorKey);
  ctx.font = "bold 8.5px monospace";
  ctx.fillText(rankInfo.rank + "  x" + rankInfo.mult.toFixed(1), rx + 6, py + 69);

  ctx.font = "bold 7px monospace";
  ctx.fillStyle = pal.fg;
  ctx.fillText("GRAZE", rx + 6, py + 87);
  ctx.fillStyle = pal.brightCyan;
  ctx.fillText(String(state.grazeCount), rx + 6, py + 98);

  ctx.fillStyle = pal.fg;
  ctx.fillText("KILLS", rx + 6, py + 116);
  ctx.fillStyle = pal.brightFg;
  ctx.fillText(String(state.kills), rx + 6, py + 127);

  ctx.fillStyle = pal.fg;
  ctx.fillText("SECTOR PROG", rx + 6, py + 146);
  var prog = state.boss ? 1.0 : Mechanics.clamp(state.sectorProgress / Math.max(1, sec.sectorDist), 0, 1);
  ctx.fillStyle = pal.lightBg;
  ctx.fillRect(rx + 6, py + 151, rBarW, 6);
  ctx.fillStyle = state.boss ? pal.brightRed : secAccent;
  ctx.fillRect(rx + 6, py + 151, Math.round(rBarW * prog), 6);
  ctx.fillStyle = state.boss ? pal.brightRed : pal.muted;
  ctx.fillText(state.boss ? "BOSS ACTIVE" : (Math.round(prog * 100) + "%"), rx + 6, py + 169);
}

function drawBanner(ctx, viewW, y, w, h, title, sub, borderCol, pal, alpha, credit) {
  var bx = Math.round((viewW - w) * 0.5);
  ctx.save();
  ctx.globalAlpha = Mechanics.clamp(alpha, 0, 1);
  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(bx, y, w, h);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(bx + 0.5, y + 0.5, w - 1, h - 1);
  ctx.textAlign = "center";
  ctx.font = "bold 10px monospace";
  ctx.fillStyle = borderCol;
  ctx.fillText(title, viewW * 0.5, y + (sub ? 15 : Math.round(h * 0.64)));
  if (sub) {
    ctx.font = "bold 6.8px monospace";
    ctx.fillStyle = pal.brightFg;
    ctx.fillText(sub, viewW * 0.5, y + 29);
  }
  if (credit) {
    ctx.font = "6px monospace";
    ctx.fillStyle = pal.muted;
    ctx.fillText(credit, viewW * 0.5, y + h - 5);
  }
  ctx.restore();
}
