.pragma library

// 7-Stage Omarchy Platformer Level Suite + Procedural Random Level Creator!
//   Stage 1 (0): 1-1 OMARCHY SKYLINE   — O-Maze Shrine & classic "omarchy" rooftops
//   Stage 2 (1): 1-2 O-MAZE CITADEL    — Giant O-Maze towers, moving lifts, slimes & clock pendulums
//   Stage 3 (2): 1-3 HYPER-COMPILE     — High-altitude floating "omarchy" sky-islands, speed pads, sawblades & swoopers
//   Stage 4 (3): 1-4 BEAT THE CLOCK    — Clockwork gauntlet & CHRONO-BEETLE Boss Arena!
//   Stage 5 (4): 1-5 DEEP KERNEL       — Underwater reef, buoyant swimming physics, bubbles, jellyfish & anchor clocks
//   Stage 6 (5): 1-6 ZERO-G ORBIT      — Low-gravity space asteroids, meteor clocks & laser satellites
//   Stage 7 (6): 1-7 ROOT CAVERN       — Crystal caverns, dropping stalactites, minecart lifts & sawblades
//   Random  (-1): RND #SEED            — Seeded procedural level generator across all 7 biomes!

var GROUND_Y = 256;
var WORLD_HEIGHT = 292;
var STAGE_COUNT = 7;

function block(x, y, w, h, letter, walkable) {
  return {
    x: x,
    y: y,
    w: w,
    h: h,
    letter: letter,
    walkable: walkable !== false
  };
}

function makeOMazeTower(blocks, mx, my, tag) {
  blocks.push(block(mx, my, 104, 14, tag, true));
  blocks.push(block(mx, my + 14, 14, 90, tag, false));
  blocks.push(block(mx + 90, my + 14, 14, 90, tag, false));
  blocks.push(block(mx + 22, my + 26, 42, 12, tag, true));
  blocks.push(block(mx + 70, my + 26, 12, 12, tag, true));
  blocks.push(block(mx + 22, my + 38, 12, 46, tag, false));
  blocks.push(block(mx + 70, my + 38, 12, 46, tag, false));
  blocks.push(block(mx + 14, my + 56, 20, 10, tag, true));
  blocks.push(block(mx + 22, my + 76, 60, 12, tag, true));
}

function addSingleLetter(blocks, letters, ch, x, topY, h) {
  var botY = topY + h - 16;
  var lower = ch.toLowerCase();
  if (lower === "o") {
    letters.push({ ch: "O", x: x, w: 100, topY: topY });
    blocks.push(block(x + 12, topY, 76, 16, "o", true));
    blocks.push(block(x, topY + 16, 22, Math.max(16, h - 32), "o", false));
    blocks.push(block(x + 78, topY + 16, 22, Math.max(16, h - 32), "o", false));
    blocks.push(block(x + 12, botY, 76, 16, "o", true));
    return 100;
  }
  if (lower === "m") {
    letters.push({ ch: "M", x: x, w: 148, topY: topY });
    blocks.push(block(x + 54, topY - 28, 40, 12, "m", true));
    blocks.push(block(x + 12, topY, 124, 16, "m", true));
    blocks.push(block(x, topY + 16, 22, Math.max(16, h - 16), "m", false));
    blocks.push(block(x + 63, topY + 16, 22, Math.max(16, h - 16), "m", false));
    blocks.push(block(x + 126, topY + 16, 22, Math.max(16, h - 16), "m", false));
    return 148;
  }
  if (lower === "a") {
    letters.push({ ch: "A", x: x, w: 100, topY: topY });
    blocks.push(block(x + 12, topY, 76, 16, "a", true));
    blocks.push(block(x, topY + 16, 22, Math.max(16, h - 16), "a", false));
    blocks.push(block(x + 78, topY + 16, 22, Math.max(16, h - 16), "a", false));
    blocks.push(block(x + 12, topY + Math.round(h * 0.48), 76, 14, "a", true));
    return 100;
  }
  if (lower === "r") {
    letters.push({ ch: "R", x: x, w: 100, topY: topY });
    blocks.push(block(x + 12, topY, 76, 16, "r", true));
    blocks.push(block(x, topY + 16, 22, Math.max(16, h - 16), "r", false));
    blocks.push(block(x + 78, topY + 16, 22, Math.round(h * 0.32), "r", false));
    blocks.push(block(x + 12, topY + Math.round(h * 0.48), 76, 14, "r", true));
    blocks.push(block(x + 76, topY + Math.round(h * 0.62), 24, Math.max(16, h - Math.round(h * 0.62)), "r", false));
    return 100;
  }
  if (lower === "c") {
    letters.push({ ch: "C", x: x, w: 96, topY: topY });
    blocks.push(block(x + 12, topY, 80, 16, "c", true));
    blocks.push(block(x, topY + 16, 22, Math.max(16, h - 32), "c", false));
    blocks.push(block(x + 12, botY, 80, 16, "c", true));
    return 96;
  }
  if (lower === "h") {
    letters.push({ ch: "H", x: x, w: 104, topY: topY });
    blocks.push(block(x, topY - 24, 24, h + 24, "h", true));
    blocks.push(block(x + 80, topY, 24, h, "h", true));
    blocks.push(block(x + 24, topY + Math.round(h * 0.42), 56, 16, "h", true));
    return 104;
  }
  // y
  letters.push({ ch: "Y", x: x, w: 104, topY: topY });
  blocks.push(block(x, topY, 24, Math.round(h * 0.5), "y", true));
  blocks.push(block(x + 80, topY, 24, Math.max(24, h - 16), "y", true));
  blocks.push(block(x + 12, topY + Math.round(h * 0.46), 80, 14, "y", true));
  blocks.push(block(x + 14, botY, 80, 16, "y", true));
  return 104;
}

function addOmarchyWordmark(blocks, letters, baseX, topY, spacing, includeBottom) {
  var word = ["o", "m", "a", "r", "c", "h", "y"];
  var x = baseX;
  var h = includeBottom ? 96 : 64;
  for (var i = 0; i < word.length; i++) {
    var w = addSingleLetter(blocks, letters, word[i], x, topY, h);
    x += w + spacing;
  }
  return x - spacing;
}

function buildPlatformsFromBlocks(blocks, worldWidth) {
  var platforms = [
    { x: 0, y: GROUND_Y, w: worldWidth, h: 36, solid: true, letter: "ground" }
  ];
  for (var i = 0; i < blocks.length; i++) {
    var b = blocks[i];
    if (b.walkable) {
      platforms.push({
        x: b.x, y: b.y, w: b.w, h: b.h,
        solid: false, letter: b.letter
      });
    }
  }
  return platforms;
}

function finalizeStage(cfg) {
  cfg.gravityScale = cfg.gravityScale || 1.0;
  cfg.swimMode = !!cfg.swimMode;
  cfg.finishPodiumY = cfg.finishPodiumY || 228;
  cfg.bubbleStreams = cfg.bubbleStreams || [];
  cfg.crystals = cfg.crystals || [];
  cfg.stalactites = cfg.stalactites || [];
  cfg.platforms = buildPlatformsFromBlocks(cfg.blocks, cfg.worldWidth);
  return cfg;
}

// =============================================================================
// STAGE ROUTER
// =============================================================================
function buildStage(stageIndex, runIndex, randomSeed) {
  if (stageIndex < 0) return buildRandomStage(randomSeed || (Date.now() % 99991));
  var s = ((stageIndex % STAGE_COUNT) + STAGE_COUNT) % STAGE_COUNT;
  if (s === 0) return buildStage1Skyline(runIndex);
  if (s === 1) return buildStage2Citadel(runIndex);
  if (s === 2) return buildStage3SkyIslands(runIndex);
  if (s === 3) return buildStage4BeatTheClock(runIndex);
  if (s === 4) return buildStage5Underwater(runIndex);
  if (s === 5) return buildStage6Space(runIndex);
  return buildStage7Cavern(runIndex);
}

// =============================================================================
// STAGE 1 — 1-1 OMARCHY SKYLINE
// =============================================================================
function buildStage1Skyline(runIndex) {
  var worldWidth = 1360, finishX = 1252;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];

  makeOMazeTower(blocks, 32, 152, "logo");
  springs.push({ x: 146, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  addOmarchyWordmark(blocks, letters, 184, 160, 36, true);
  springs.push({ x: 750, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  springs.push({ x: 954, y: 200 - 10, w: 20, h: 10, cooldown: 0 });
  boostPads.push({ x: 344, y: 160 - 8, w: 24, h: 8, cooldown: 0 });
  blocks.push(block(1198, 228, 118, 28, "finish", true));

  var gemCoords = [
    [66, 134], [94, 134], [214, 140], [234, 136], [254, 140],
    [354, 140], [394, 112], [434, 140], [486, 136], [536, 140],
    [568, 140], [622, 136], [676, 140], [708, 140], [806, 140],
    [838, 140], [894, 136], [924, 116], [964, 174], [1004, 140],
    [1064, 140], [1104, 184], [1142, 140], [1184, 152]
  ];
  for (var g = 0; g < gemCoords.length; g++) gems.push({ x: gemCoords[g][0], y: gemCoords[g][1], collected: false, bobPhase: g * 0.55 });

  var shift = (runIndex % 3) * 6;
  enemies.push(makeBug(212 + shift, 160, 198, 270, 36));
  enemies.push(makeBug(360, 160, 336, 452, 44));
  enemies.push(makeBug(534, 160, 518, 590, 38));
  enemies.push(makeBug(806 + shift, 160, 796, 868, 42));
  enemies.push(makeSlime(390, GROUND_Y, 300, 495, 34));
  enemies.push(makeBug(666, 206, 656, 724, 34));
  enemies.push(makeBug(1072, 204, 1068, 1140, 40));
  enemies.push(makeGlitchBug(302, 144, 14, 2.6, 0.0));
  enemies.push(makeGlitchBug(622, 142, 16, 2.9, 1.4));
  enemies.push(makeGlitchBug(894, 144, 15, 2.7, 2.6));
  enemies.push(makeGlitchBug(1034, 146, 14, 3.1, 0.8));
  enemies.push(makeClock(415, 160, 340, 450, 52, true));
  enemies.push(makeClock(696, 160, 656, 724, 46, false));
  enemies.push(makeClock(996, 160, 992, 1014, 24, true));
  enemies.push(makeClock(1110, 240, 1068, 1144, 54, true));

  return finalizeStage({
    stageIndex: 0, code: "1-1", name: "OMARCHY SKYLINE", subtitle: "CLASSIC INSTALL RUN",
    backdropStyle: "skyline", worldWidth: worldWidth, finishX: finishX, finishPodiumY: 228,
    spawnX: 72, spawnY: 152 - 24, hasChaser: true, chaserSpeed: 78, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies,
    waypoints: [
      { x: 154, y: GROUND_Y, action: "spring" }, { x: 280, y: 160, action: "jump" },
      { x: 374, y: 160, action: "jump" }, { x: 452, y: 160, action: "jump" },
      { x: 588, y: 160, action: "jump" }, { x: 724, y: 160, action: "jump" },
      { x: 864, y: 160, action: "jump" }, { x: 960, y: 200, action: "spring" },
      { x: 1004, y: 160, action: "jump" }, { x: 1068, y: 160, action: "jump" },
      { x: 1146, y: 160, action: "jump" }, { x: finishX, y: 228 }
    ]
  });
}

// =============================================================================
// STAGE 2 — 1-2 O-MAZE CITADEL
// =============================================================================
function buildStage2Citadel(runIndex) {
  var worldWidth = 1480, finishX = 1368;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];

  makeOMazeTower(blocks, 36, 152, "o");
  letters.push({ ch: "O", x: 36, w: 104 });
  movers.push(makeMover(168, 178, 56, 12, 160, 236, 44, 0, "m"));

  letters.push({ ch: "M", x: 294, w: 116 });
  blocks.push(block(294, 158, 116, 16, "m", true));
  blocks.push(block(294, 174, 20, 82, "m", false));
  blocks.push(block(342, 174, 20, 82, "m", false));
  blocks.push(block(390, 174, 20, 82, "m", false));
  boostPads.push({ x: 318, y: 158 - 8, w: 24, h: 8, cooldown: 0 });

  letters.push({ ch: "A", x: 448, w: 100 });
  blocks.push(block(448, 144, 100, 16, "a", true));
  blocks.push(block(448, 160, 20, 96, "a", false));
  blocks.push(block(528, 160, 20, 96, "a", false));
  blocks.push(block(458, 198, 80, 14, "a", true));

  makeOMazeTower(blocks, 594, 134, "r");
  blocks.push(block(594, 238, 104, 18, "r", true));
  letters.push({ ch: "R", x: 594, w: 104 });
  springs.push({ x: 562, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });

  movers.push(makeMover(734, 166, 62, 12, 720, 810, 48, 1.5, "c"));
  letters.push({ ch: "C", x: 874, w: 96 });
  blocks.push(block(874, 152, 96, 16, "c", true));
  blocks.push(block(874, 168, 20, 72, "c", false));
  blocks.push(block(884, 240, 86, 16, "c", true));

  letters.push({ ch: "H", x: 1004, w: 104 });
  blocks.push(block(1004, 126, 22, 130, "h", true));
  blocks.push(block(1086, 154, 22, 102, "h", true));
  blocks.push(block(1026, 194, 60, 14, "h", true));
  springs.push({ x: 1046, y: 194 - 10, w: 20, h: 10, cooldown: 0 });

  makeOMazeTower(blocks, 1146, 152, "y");
  letters.push({ ch: "Y", x: 1146, w: 104 });
  blocks.push(block(1306, 228, 128, 28, "finish", true));

  pendulums.push(makePendulum(430, 184, 34, 2.3, 0.2));
  pendulums.push(makePendulum(846, 186, 36, -2.5, 1.4));
  pendulums.push(makePendulum(1126, 178, 32, 2.6, 2.5));

  enemies.push(makeSlime(330, 158, 300, 404, 38));
  enemies.push(makeSlime(472, 198, 460, 534, 34));
  enemies.push(makeSlime(630, 134, 600, 692, 40));
  enemies.push(makeSlime(756, GROUND_Y, 704, 864, 48));
  enemies.push(makeBug(476, 144, 454, 540, 42));
  enemies.push(makeBug(900, 152, 880, 964, 44));
  enemies.push(makeBug(1174, 152, 1152, 1244, 44));
  enemies.push(makeClock(218, GROUND_Y, 146, 286, 56, true));
  enemies.push(makeClock(920, 240, 888, 966, 48, false));
  enemies.push(makeGlitchBug(570, 126, 14, 2.8, 0.4));
  enemies.push(makeGlitchBug(986, 136, 16, 2.9, 1.8));
  enemies.push(makeGlitchBug(1276, 150, 15, 2.6, 0.9));

  var gemCoords = [
    [76, 130], [108, 130], [202, 152], [238, 152], [340, 136], [376, 136],
    [486, 122], [516, 122], [624, 112], [656, 112], [770, 140], [804, 140],
    [906, 130], [938, 130], [1014, 106], [1056, 168], [1096, 132], [1182, 130], [1216, 130], [1274, 174]
  ];
  for (var g = 0; g < gemCoords.length; g++) gems.push({ x: gemCoords[g][0], y: gemCoords[g][1], collected: false, bobPhase: g * 0.5 });

  return finalizeStage({
    stageIndex: 1, code: "1-2", name: "O-MAZE CITADEL", subtitle: "FORTRESS OF TIME",
    backdropStyle: "citadel", worldWidth: worldWidth, finishX: finishX, finishPodiumY: 228,
    spawnX: 66, spawnY: 152 - 24, hasChaser: true, chaserSpeed: 84, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies,
    waypoints: [
      { x: 132, y: 152, action: "jump" }, { x: 256, y: 178, action: "jump" },
      { x: 404, y: 158, action: "jump" }, { x: 540, y: 144, action: "jump" },
      { x: 690, y: 134, action: "jump" }, { x: 830, y: 166, action: "jump" },
      { x: 964, y: 152, action: "jump" }, { x: 1054, y: 194, action: "spring" },
      { x: 1102, y: 154, action: "jump" }, { x: 1244, y: 152, action: "jump" },
      { x: finishX, y: 228 }
    ]
  });
}

// =============================================================================
// STAGE 3 — 1-3 HYPER-COMPILE RUSH
// =============================================================================
function buildStage3SkyIslands(runIndex) {
  var worldWidth = 1520, finishX = 1412;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];

  blocks.push(block(26, 178, 108, 18, "logo", true));
  boostPads.push({ x: 88, y: 178 - 8, w: 24, h: 8, cooldown: 0 });
  addOmarchyWordmark(blocks, letters, 176, 134, 48, false);

  movers.push(makeMover(474, 152, 50, 10, 464, 520, 42, 0.4, "a"));
  movers.push(makeMover(896, 146, 52, 10, 886, 946, 46, 1.9, "h"));

  var springXs = [148, 300, 492, 640, 792, 944, 1100, 1280];
  for (var s = 0; s < springXs.length; s++) springs.push({ x: springXs[s], y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });

  boostPads.push({ x: 214, y: 134 - 8, w: 24, h: 8, cooldown: 0 });
  boostPads.push({ x: 548, y: 134 - 8, w: 24, h: 8, cooldown: 0 });
  boostPads.push({ x: 846, y: 134 - 8, w: 24, h: 8, cooldown: 0 });
  boostPads.push({ x: 1170, y: 134 - 8, w: 24, h: 8, cooldown: 0 });

  blocks.push(block(1348, 174, 134, 22, "finish", true));
  blocks.push(block(1366, 196, 98, 60, "finish", false));

  enemies.push(makeSawblade(344, 134, 336, 462, 74));
  enemies.push(makeSawblade(696, 134, 686, 774, 70));
  enemies.push(makeSawblade(1018, 160, 1004, 1084, 68));
  enemies.push(makeSawblade(440, GROUND_Y, 330, 610, 92));
  enemies.push(makeSwooper(306, 72));
  enemies.push(makeSwooper(652, 70));
  enemies.push(makeSwooper(962, 68));
  enemies.push(makeSwooper(1284, 74));
  enemies.push(makeBug(236, 134, 192, 268, 40));
  enemies.push(makeBug(578, 134, 540, 626, 46));
  enemies.push(makeSlime(868, 134, 836, 916, 40));
  enemies.push(makeClock(1194, 162, 1152, 1230, 52, true));
  enemies.push(makeGlitchBug(796, 114, 15, 3.1, 0.7));

  var gemCoords = [
    [66, 154], [150, 120], [206, 112], [244, 112], [302, 104], [380, 86], [412, 86],
    [492, 118], [560, 112], [596, 112], [650, 106], [712, 112], [748, 112], [800, 108],
    [860, 112], [898, 112], [954, 110], [1004, 86], [1086, 110], [1166, 112], [1218, 112], [1292, 128], [1334, 140]
  ];
  for (var g = 0; g < gemCoords.length; g++) gems.push({ x: gemCoords[g][0], y: gemCoords[g][1], collected: false, bobPhase: g * 0.45 });

  return finalizeStage({
    stageIndex: 2, code: "1-3", name: "HYPER-COMPILE RUSH", subtitle: "SKY-ISLAND OVERDRIVE",
    backdropStyle: "skyislands", worldWidth: worldWidth, finishX: finishX, finishPodiumY: 174,
    spawnX: 48, spawnY: 178 - 24, hasChaser: true, chaserSpeed: 94, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies,
    waypoints: [
      { x: 126, y: 178, action: "jump" }, { x: 268, y: 134, action: "jump" },
      { x: 462, y: 134, action: "jump" }, { x: 622, y: 134, action: "jump" },
      { x: 774, y: 134, action: "jump" }, { x: 916, y: 134, action: "jump" },
      { x: 1086, y: 134, action: "jump" }, { x: 1236, y: 134, action: "jump" },
      { x: finishX, y: 174 }
    ]
  });
}

// =============================================================================
// STAGE 4 — 1-4 BEAT THE CLOCK (BOSS ARENA)
// =============================================================================
function buildStage4BeatTheClock(runIndex) {
  var worldWidth = 1440, finishX = 1352;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];

  var word = ["O", "M", "A", "R", "C", "H", "Y"];
  var sx = 128;
  for (var i = 0; i < word.length; i++) {
    var py = (i % 2 === 0) ? 174 : 150;
    letters.push({ ch: word[i], x: sx, w: 82 });
    blocks.push(block(sx, py, 82, 16, word[i].toLowerCase(), true));
    blocks.push(block(sx + 8, py + 16, 16, GROUND_Y - (py + 16), word[i].toLowerCase(), false));
    blocks.push(block(sx + 58, py + 16, 16, GROUND_Y - (py + 16), word[i].toLowerCase(), false));
    gems.push({ x: sx + 41, y: py - 22, collected: false, bobPhase: i * 0.6 });
    sx += 108;
  }

  blocks.push(block(24, 194, 80, 62, "logo", true));
  boostPads.push({ x: 52, y: 194 - 8, w: 24, h: 8, cooldown: 0 });
  boostPads.push({ x: 582, y: 174 - 8, w: 24, h: 8, cooldown: 0 });

  pendulums.push(makePendulum(332, 184, 34, 2.7, 0.3));
  pendulums.push(makePendulum(656, 180, 34, -2.8, 1.5));
  enemies.push(makeSawblade(244, 150, 236, 316, 66));
  enemies.push(makeBug(460, 150, 454, 532, 46));
  enemies.push(makeClock(680, 150, 668, 748, 52, true));
  enemies.push(makeSwooper(546, 74));

  blocks.push(block(926, 188, 78, 14, "arena", true));
  blocks.push(block(1152, 188, 78, 14, "arena", true));
  springs.push({ x: 902, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  springs.push({ x: 1236, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  gems.push({ x: 965, y: 164, collected: false, bobPhase: 0.2 });
  gems.push({ x: 1078, y: 138, collected: false, bobPhase: 1.0 });
  gems.push({ x: 1191, y: 164, collected: false, bobPhase: 1.8 });

  blocks.push(block(1296, 224, 120, 32, "finish", true));

  var boss = {
    name: "CHRONO-BEETLE", x: 1084, y: GROUND_Y - 32, w: 44, h: 32,
    vx: -72, vy: 0, minX: 912, maxX: 1268, hp: 3, maxHp: 3,
    alive: true, hurtTimer: 0, hopTimer: 1.4, anim: 0, arenaStartX: 896
  };

  return finalizeStage({
    stageIndex: 3, code: "1-4", name: "BEAT THE CLOCK", subtitle: "CHRONO-BEETLE BOSS",
    backdropStyle: "clockwork", worldWidth: worldWidth, finishX: finishX, finishPodiumY: 224,
    spawnX: 44, spawnY: 194 - 24, hasChaser: true, chaserSpeed: 88, hasBoss: true, boss: boss,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies,
    waypoints: [
      { x: 96, y: 194, action: "jump" }, { x: 202, y: 174, action: "jump" },
      { x: 310, y: 150, action: "jump" }, { x: 418, y: 174, action: "jump" },
      { x: 526, y: 150, action: "jump" }, { x: 634, y: 174, action: "jump" },
      { x: 742, y: 150, action: "jump" }, { x: 850, y: 174, action: "jump" },
      { x: finishX, y: 224 }
    ]
  });
}

// =============================================================================
// STAGE 5 — 1-5 DEEP KERNEL (UNDERWATER REEF — Buoyant Swimming, Bubbles, Jellyfish & Anchors!)
// =============================================================================
function buildStage5Underwater(runIndex) {
  var worldWidth = 1460, finishX = 1352;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];
  var bubbleStreams = [];

  makeOMazeTower(blocks, 28, 152, "logo");
  addOmarchyWordmark(blocks, letters, 178, 162, 42, true);
  blocks.push(block(1288, 224, 132, 32, "finish", true));

  // Rising underwater bubble geysers lift the runner effortlessly!
  bubbleStreams.push({ x: 152, w: 22, phase: 0.0 });
  bubbleStreams.push({ x: 478, w: 24, phase: 1.1 });
  bubbleStreams.push({ x: 760, w: 24, phase: 2.0 });
  bubbleStreams.push({ x: 1054, w: 24, phase: 0.6 });
  bubbleStreams.push({ x: 1244, w: 24, phase: 1.7 });

  // Underwater enemies: Pulsing Jellyfish Glitches, Sinking Anchor Clocks, Reef Slimes & Bugs
  enemies.push(makeJelly(298, 126, 30, 1.8, 0.2));
  enemies.push(makeJelly(482, 118, 28, 2.0, 1.5));
  enemies.push(makeJelly(634, 124, 32, 1.7, 2.4));
  enemies.push(makeJelly(918, 116, 26, 2.1, 0.8));
  enemies.push(makeJelly(1070, 128, 28, 1.9, 1.9));

  enemies.push(makeAnchorClock(392, 62, 148, 0.0));
  enemies.push(makeAnchorClock(708, 60, 152, 1.6));
  enemies.push(makeAnchorClock(1004, 58, 150, 2.8));

  enemies.push(makeSlime(216, 162, 194, 268, 30));
  enemies.push(makeSlime(552, 162, 532, 604, 32));
  enemies.push(makeBug(820, 162, 804, 878, 34));
  enemies.push(makeClock(1134, 240, 1094, 1170, 42, true));

  var gemCoords = [
    [76, 128], [158, 112], [218, 134], [252, 134], [302, 92],
    [364, 134], [404, 108], [442, 134], [550, 134], [586, 134],
    [688, 134], [726, 134], [824, 134], [858, 134], [954, 106],
    [1020, 134], [1110, 134], [1166, 134], [1252, 140]
  ];
  for (var g = 0; g < gemCoords.length; g++) gems.push({ x: gemCoords[g][0], y: gemCoords[g][1], collected: false, bobPhase: g * 0.5 });

  return finalizeStage({
    stageIndex: 4, code: "1-5", name: "DEEP KERNEL", subtitle: "UNDERWATER BIOME • SWIM JUMP",
    backdropStyle: "underwater", gravityScale: 0.44, swimMode: true,
    worldWidth: worldWidth, finishX: finishX, finishPodiumY: 224,
    spawnX: 66, spawnY: 152 - 24, hasChaser: true, chaserSpeed: 74, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies, bubbleStreams: bubbleStreams,
    waypoints: [
      { x: 158, y: 180, action: "jump" }, { x: 274, y: 162, action: "jump" },
      { x: 462, y: 162, action: "jump" }, { x: 604, y: 162, action: "jump" },
      { x: 744, y: 162, action: "jump" }, { x: 888, y: 162, action: "jump" },
      { x: 1038, y: 162, action: "jump" }, { x: 1188, y: 162, action: "jump" },
      { x: finishX, y: 224 }
    ]
  });
}

// =============================================================================
// STAGE 6 — 1-6 ZERO-G ORBIT (OUTER SPACE — Low Gravity, Meteor Clocks & Laser Satellites!)
// =============================================================================
function buildStage6Space(runIndex) {
  var worldWidth = 1540, finishX = 1432;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];

  blocks.push(block(24, 186, 108, 18, "logo", true));
  boostPads.push({ x: 84, y: 186 - 8, w: 24, h: 8, cooldown: 0 });

  // Floating asteroid letters at dramatic staggered orbital altitudes!
  var word = ["o", "m", "a", "r", "c", "h", "y"];
  var altYs = [156, 128, 152, 122, 150, 126, 146];
  var x = 180;
  for (var i = 0; i < word.length; i++) {
    var w = addSingleLetter(blocks, letters, word[i], x, altYs[i], 64);
    if (i % 2 === 0) boostPads.push({ x: x + 28, y: altYs[i] - 8, w: 24, h: 8, cooldown: 0 });
    gems.push({ x: x + Math.round(w * 0.35), y: altYs[i] - 24, collected: false, bobPhase: i * 0.6 });
    gems.push({ x: x + Math.round(w * 0.72), y: altYs[i] - 24, collected: false, bobPhase: i * 0.6 + 0.5 });
    x += w + 52;
  }

  // Orbital shuttle lifts & moon-bounce pads on the lower asteroid belt
  movers.push(makeMover(496, 148, 52, 10, 488, 548, 44, 0.2, "a"));
  movers.push(makeMover(944, 144, 52, 10, 932, 996, 48, 1.8, "h"));
  var spXs = [148, 306, 514, 672, 834, 988, 1144, 1300];
  for (var s = 0; s < spXs.length; s++) springs.push({ x: spXs[s], y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });

  blocks.push(block(1366, 174, 136, 22, "finish", true));
  blocks.push(block(1386, 196, 96, 60, "finish", false));

  // Space enemies: Meteor Clocks streaking across orbit + Laser Satellites + Glitch Bugs!
  enemies.push(makeMeteor(460, 88, 180, 620, -108));
  enemies.push(makeMeteor(860, 82, 540, 1040, -116));
  enemies.push(makeMeteor(1260, 92, 920, 1400, -112));

  enemies.push(makeSatellite(404, 56, 0.0));
  enemies.push(makeSatellite(756, 52, 1.5));
  enemies.push(makeSatellite(1110, 56, 2.7));

  enemies.push(makeGlitchBug(304, 116, 18, 2.5, 0.3));
  enemies.push(makeGlitchBug(664, 112, 18, 2.8, 1.4));
  enemies.push(makeSawblade(568, 152, 560, 646, 64));
  enemies.push(makeBug(906, 150, 894, 968, 38));

  return finalizeStage({
    stageIndex: 5, code: "1-6", name: "ZERO-G ORBIT", subtitle: "LOW-GRAVITY SPACE RUN",
    backdropStyle: "space", gravityScale: 0.50,
    worldWidth: worldWidth, finishX: finishX, finishPodiumY: 174,
    spawnX: 44, spawnY: 186 - 24, hasChaser: true, chaserSpeed: 90, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies,
    waypoints: [
      { x: 126, y: 186, action: "jump" }, { x: 274, y: 156, action: "jump" },
      { x: 472, y: 128, action: "jump" }, { x: 642, y: 152, action: "jump" },
      { x: 794, y: 122, action: "jump" }, { x: 960, y: 150, action: "jump" },
      { x: 1120, y: 126, action: "jump" }, { x: 1280, y: 146, action: "jump" },
      { x: finishX, y: 174 }
    ]
  });
}

// =============================================================================
// STAGE 7 — 1-7 ROOT CAVERN (CRYSTAL CAVERNS — Stalactites, Crystals & Minecart Lifts!)
// =============================================================================
function buildStage7Cavern(runIndex) {
  var worldWidth = 1480, finishX = 1368;
  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];
  var crystals = [], stalactites = [];

  makeOMazeTower(blocks, 30, 152, "logo");
  springs.push({ x: 144, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  addOmarchyWordmark(blocks, letters, 184, 166, 40, true);
  blocks.push(block(1306, 224, 134, 32, "finish", true));

  // Minecart lifts & subterranean springs
  movers.push(makeMover(496, 154, 52, 10, 486, 536, 42, 0.5, "a"));
  movers.push(makeMover(904, 150, 52, 10, 892, 944, 46, 1.4, "h"));
  springs.push({ x: 766, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  springs.push({ x: 988, y: 206 - 10, w: 20, h: 10, cooldown: 0 });

  // Glowing cavern crystals lining the floor & letter shelves
  var crXs = [18, 168, 306, 494, 636, 790, 932, 1084, 1244, 1272];
  for (var c = 0; c < crXs.length; c++) crystals.push({ x: crXs[c], y: GROUND_Y - 18 });

  // Hanging ceiling stalactites (some wobble and drop as the runner approaches!)
  var stXs = [234, 384, 558, 704, 856, 1022, 1172];
  for (var st = 0; st < stXs.length; st++) {
    stalactites.push({
      x: stXs[st], y: 34, baseY: 34, w: 12, h: 24,
      state: "hang", // "hang" | "shake" | "fall" | "respawn"
      timer: 0, vy: 0
    });
  }

  // Cavern hazards: Sawblades, Slimes, Pendulums, Bugs & Clocks
  pendulums.push(makePendulum(486, 198, 32, 2.5, 0.4));
  pendulums.push(makePendulum(904, 198, 34, -2.6, 1.9));
  enemies.push(makeSlime(218, 166, 196, 272, 36));
  enemies.push(makeSawblade(366, 166, 340, 460, 72));
  enemies.push(makeBug(544, 166, 526, 604, 42));
  enemies.push(makeClock(692, 166, 672, 744, 48, true));
  enemies.push(makeSlime(834, 166, 816, 892, 38));
  enemies.push(makeSawblade(1118, 210, 1106, 1190, 66));
  enemies.push(makeGlitchBug(632, 144, 15, 2.8, 0.9));
  enemies.push(makeGlitchBug(1072, 144, 16, 3.0, 2.1));

  var gemCoords = [
    [72, 130], [218, 142], [250, 142], [362, 142], [404, 116], [442, 142],
    [554, 142], [588, 142], [696, 142], [730, 142], [834, 142], [870, 142],
    [964, 120], [1038, 142], [1124, 142], [1174, 142], [1262, 174]
  ];
  for (var g = 0; g < gemCoords.length; g++) gems.push({ x: gemCoords[g][0], y: gemCoords[g][1], collected: false, bobPhase: g * 0.55 });

  return finalizeStage({
    stageIndex: 6, code: "1-7", name: "ROOT CAVERN", subtitle: "CRYSTAL UNDERGROUND",
    backdropStyle: "cavern", worldWidth: worldWidth, finishX: finishX, finishPodiumY: 224,
    spawnX: 66, spawnY: 152 - 24, hasChaser: true, chaserSpeed: 84, hasBoss: false, boss: null,
    blocks: blocks, letters: letters, springs: springs, boostPads: boostPads, movers: movers,
    pendulums: pendulums, gems: gems, enemies: enemies, crystals: crystals, stalactites: stalactites,
    waypoints: [
      { x: 152, y: GROUND_Y, action: "spring" }, { x: 278, y: 166, action: "jump" },
      { x: 464, y: 166, action: "jump" }, { x: 608, y: 166, action: "jump" },
      { x: 750, y: 166, action: "jump" }, { x: 896, y: 166, action: "jump" },
      { x: 996, y: 206, action: "spring" }, { x: 1052, y: 166, action: "jump" },
      { x: 1196, y: 166, action: "jump" }, { x: finishX, y: 224 }
    ]
  });
}

// =============================================================================
// PROCEDURAL RANDOM LEVEL CREATOR (Seeded Mulberry32 PRNG across all 7 Biomes!)
// Guarantees jumpable "omarchy" letter elevations, springs/lifts, and biome enemies!
// =============================================================================
function makeRng(seed) {
  var a = (seed >>> 0) || 1337;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRandomStage(seed) {
  var cleanSeed = Math.abs(Math.floor(seed || 42)) % 99999;
  var rng = makeRng(cleanSeed);

  var biomes = [
    { style: "skyline",    label: "RANDOM SKYLINE",    grav: 1.0,  swim: false, floatLetters: false },
    { style: "citadel",    label: "RANDOM CITADEL",    grav: 1.0,  swim: false, floatLetters: false },
    { style: "skyislands", label: "RANDOM SKY-ISLANDS",grav: 1.0,  swim: false, floatLetters: true  },
    { style: "clockwork",  label: "RANDOM CLOCKWORK",  grav: 1.0,  swim: false, floatLetters: false },
    { style: "underwater", label: "RANDOM REEF",       grav: 0.45, swim: true,  floatLetters: false },
    { style: "space",      label: "RANDOM ORBIT",      grav: 0.50, swim: false, floatLetters: true  },
    { style: "cavern",     label: "RANDOM CAVERN",     grav: 1.0,  swim: false, floatLetters: false }
  ];
  var biome = biomes[Math.floor(rng() * biomes.length)];

  var blocks = [], letters = [], springs = [], boostPads = [], movers = [], pendulums = [], gems = [], enemies = [];
  var bubbleStreams = [], crystals = [], stalactites = [], waypoints = [];

  // Start shrine
  makeOMazeTower(blocks, 28, 152, "logo");
  springs.push({ x: 144, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
  waypoints.push({ x: 152, y: GROUND_Y, action: "spring" });

  var word = ["o", "m", "a", "r", "c", "h", "y"];
  var x = 186;
  var prevY = 156;

  for (var i = 0; i < word.length; i++) {
    // Bounded elevation step guarantees every jump is fair & fun!
    var deltaY = Math.round((rng() - 0.5) * 44);
    var topY = Math.max(122, Math.min(176, prevY + deltaY));
    var h = biome.floatLetters ? 64 : (GROUND_Y - topY);
    var w = addSingleLetter(blocks, letters, word[i], x, topY, Math.max(60, h));

    // Collectible gems arced over each letter
    gems.push({ x: x + Math.round(w * 0.32), y: topY - 22, collected: false, bobPhase: i * 0.6 });
    gems.push({ x: x + Math.round(w * 0.68), y: topY - 22, collected: false, bobPhase: i * 0.6 + 0.5 });

    // Occasional turbo boost pad
    if (rng() < 0.38) {
      boostPads.push({ x: x + 20, y: topY - 8, w: 24, h: 8, cooldown: 0 });
    }

    // Spawn 1–2 biome-appropriate enemies on each letter
    var roll = rng();
    if (biome.style === "space" && roll < 0.4) {
      enemies.push(makeSatellite(x + Math.round(w * 0.5), 54, i * 1.1));
      enemies.push(makeMeteor(x + 260, 84 + (i % 2) * 14, Math.max(120, x - 120), x + 320, -106));
    } else if (biome.style === "underwater" && roll < 0.45) {
      enemies.push(makeAnchorClock(x + Math.round(w * 0.5), 60, topY - 12, i * 1.2));
      enemies.push(makeSlime(x + 24, topY, x + 14, x + w - 16, 32));
    } else if (roll < 0.30) {
      enemies.push(makeBug(x + 26, topY, x + 14, x + w - 14, 36 + Math.floor(rng() * 14)));
    } else if (roll < 0.55) {
      enemies.push(makeSlime(x + 26, topY, x + 14, x + w - 14, 34 + Math.floor(rng() * 12)));
    } else if (roll < 0.78) {
      enemies.push(makeClock(x + 30, topY, x + 14, x + w - 14, 44 + Math.floor(rng() * 12), rng() < 0.65));
    } else {
      enemies.push(makeSawblade(x + 24, topY, x + 14, x + w - 14, 62 + Math.floor(rng() * 14)));
    }

    if (biome.style === "cavern") {
      crystals.push({ x: x + w + 8, y: GROUND_Y - 18 });
      if (rng() < 0.65) {
        stalactites.push({ x: x + Math.round(w * 0.5), y: 34, baseY: 34, w: 12, h: 24, state: "hang", timer: 0, vy: 0 });
      }
    }

    var gap = 38 + Math.floor(rng() * 24);
    var gapMid = x + w + Math.round(gap * 0.5);

    // Gap features: spring below, moving lift, bubble geyser, pendulum, jellyfish, or swooper!
    if (biome.floatLetters || gap >= 50) {
      springs.push({ x: gapMid - 10, y: GROUND_Y - 10, w: 20, h: 10, cooldown: 0 });
    }
    if (biome.style === "underwater" && rng() < 0.6) {
      bubbleStreams.push({ x: gapMid - 11, w: 22, phase: i * 0.8 });
    }
    if (gap >= 52 && rng() < 0.6) {
      movers.push(makeMover(gapMid - 22, Math.min(topY + 18, 174), 46, 10, x + w + 4, x + w + gap - 4, 36, i, word[i]));
    } else if (rng() < 0.35) {
      pendulums.push(makePendulum(gapMid, Math.min(topY + 34, 196), 32, (i % 2 === 0 ? 1 : -1) * 2.4, i * 0.9));
    } else if (biome.style === "underwater") {
      enemies.push(makeJelly(gapMid - 12, topY - 26, 26, 1.9, i * 0.7));
    } else if (rng() < 0.5) {
      enemies.push(makeGlitchBug(gapMid - 12, topY - 16, 15, 2.7, i * 0.8));
    } else {
      enemies.push(makeSwooper(gapMid - 14, 70));
    }

    waypoints.push({ x: x + w - 12, y: topY, action: "jump" });
    prevY = topY;
    x += w + gap;
  }

  var finishPodiumY = biome.floatLetters ? 176 : 224;
  var finishX = x + 64;
  var worldWidth = x + 170;
  blocks.push(block(x + 12, finishPodiumY, 128, 28, "finish", true));
  if (biome.floatLetters) blocks.push(block(x + 30, finishPodiumY + 28, 92, GROUND_Y - (finishPodiumY + 28), "finish", false));
  waypoints.push({ x: finishX, y: finishPodiumY });

  return finalizeStage({
    stageIndex: -1,
    randomSeed: cleanSeed,
    code: "RND",
    name: biome.label + " #" + cleanSeed,
    subtitle: "PROCEDURAL STAGE • PRESS G TO REROLL",
    backdropStyle: biome.style,
    gravityScale: biome.grav,
    swimMode: biome.swim,
    worldWidth: worldWidth,
    finishX: finishX,
    finishPodiumY: finishPodiumY,
    spawnX: 66,
    spawnY: 152 - 24,
    hasChaser: true,
    chaserSpeed: 82 + (cleanSeed % 12),
    hasBoss: false,
    boss: null,
    blocks: blocks,
    letters: letters,
    springs: springs,
    boostPads: boostPads,
    movers: movers,
    pendulums: pendulums,
    gems: gems,
    enemies: enemies,
    bubbleStreams: bubbleStreams,
    crystals: crystals,
    stalactites: stalactites,
    waypoints: waypoints
  });
}

// =============================================================================
// ENTITY FACTORIES
// =============================================================================
function makeBug(x, groundY, minX, maxX, speed) {
  return { kind: "bug", x: x, y: groundY - 18, w: 24, h: 18, vx: speed, vy: 0, minX: minX, maxX: maxX, speed: speed, alive: true, anim: Math.random() * 6 };
}

function makeGlitchBug(x, baseY, amp, freq, phase) {
  return { kind: "glitch", x: x, baseX: x, y: baseY, baseY: baseY, w: 24, h: 18, amp: amp, freq: freq, phase: phase, alive: true, anim: phase };
}

function makeClock(x, groundY, minX, maxX, speed, bouncy) {
  return { kind: "clock", x: x, y: groundY - 24, groundY: groundY, w: 24, h: 24, vx: -speed, vy: 0, minX: minX, maxX: maxX, speed: speed, bouncy: bouncy, bounceTimer: 0.4 + Math.random() * 0.9, alive: true, anim: Math.random() * 6 };
}

function makeSlime(x, groundY, minX, maxX, speed) {
  return { kind: "slime", x: x, y: groundY - 18, groundY: groundY, w: 24, h: 18, vx: speed, vy: 0, minX: minX, maxX: maxX, speed: speed, hopTimer: 0.5 + Math.random() * 0.8, alive: true, anim: Math.random() * 6 };
}

function makeSawblade(x, railY, minX, maxX, speed) {
  return { kind: "saw", x: x, y: railY - 14, railY: railY, w: 24, h: 24, vx: speed, minX: minX, maxX: maxX, speed: speed, alive: true, anim: Math.random() * 6 };
}

function makeSwooper(x, baseY) {
  return { kind: "swooper", x: x, baseX: x, y: baseY, baseY: baseY, w: 28, h: 20, state: "hover", vx: 0, vy: 0, alive: true, anim: Math.random() * 6 };
}

function makeJelly(x, baseY, amp, freq, phase) {
  return { kind: "jelly", x: x, baseX: x, y: baseY, baseY: baseY, w: 24, h: 22, amp: amp, freq: freq, phase: phase, alive: true, anim: phase };
}

function makeAnchorClock(x, topY, dropY, phase) {
  return { kind: "anchor", x: x, y: topY, topY: topY, dropY: dropY, w: 24, h: 24, phase: phase, alive: true, anim: 0 };
}

function makeMeteor(x, y, minX, maxX, speed) {
  return { kind: "meteor", x: x, y: y, baseY: y, w: 24, h: 20, vx: speed, minX: minX, maxX: maxX, alive: true, anim: Math.random() * 6 };
}

function makeSatellite(x, y, phase) {
  return { kind: "sat", x: x, y: y, w: 28, h: 20, phase: phase, firing: false, warning: false, alive: true, anim: 0 };
}

function makeMover(x, y, w, h, minX, maxX, speed, phase, letter) {
  return { x: x, y: y, w: w, h: h, prevX: x, minX: minX, maxX: maxX, speed: speed, dir: (phase > 1) ? -1 : 1, letter: letter };
}

function makePendulum(cx, cy, length, angularSpeed, startAngle) {
  return { cx: cx, cy: cy, length: length, angularSpeed: angularSpeed, angle: startAngle, orbs: 3 };
}
