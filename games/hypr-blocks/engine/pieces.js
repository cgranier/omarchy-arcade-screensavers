.pragma library

// =============================================================================
// HYPR-BLOCKS — SRS Tetromino Definitions & Omarchy Mini-Window Skins
// =============================================================================

var PIECE_KINDS = ["I", "O", "T", "S", "Z", "J", "L"];

var PIECE_META = {
  I: { name: "ghostty",    tag: ">_",  color: "cyan",    bright: "brightCyan"    },
  O: { name: "btop",       tag: "[]",  color: "yellow",  bright: "brightYellow"  },
  T: { name: "nvim",       tag: "NV",  color: "magenta", bright: "brightMagenta" },
  S: { name: "lazygit",    tag: "GT",  color: "green",   bright: "brightGreen"   },
  Z: { name: "hypr",       tag: "HP",  color: "red",     bright: "brightRed"     },
  J: { name: "omarchy",    tag: "OM",  color: "accent",  bright: "blue"          },
  L: { name: "quickshell", tag: "QS",  color: "orange",  bright: "brightYellow"  }
};

// Official SRS rotation coordinates (each rotation is 4 [col, row] offsets within its bounding box)
var SHAPES = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]]
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]]
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]]
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]]
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]]
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]]
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]]
  ]
};

// Official SRS Wall-Kick tables (dx, dy where +y is DOWN)
var KICKS_JLSTZ = {
  "0>1": [[0, 0], [-1, 0], [-1, -1], [0,  2], [-1,  2]],
  "1>0": [[0, 0], [ 1, 0], [ 1,  1], [0, -2], [ 1, -2]],
  "1>2": [[0, 0], [ 1, 0], [ 1,  1], [0, -2], [ 1, -2]],
  "2>1": [[0, 0], [-1, 0], [-1, -1], [0,  2], [-1,  2]],
  "2>3": [[0, 0], [ 1, 0], [ 1, -1], [0,  2], [ 1,  2]],
  "3>2": [[0, 0], [-1, 0], [-1,  1], [0, -2], [-1, -2]],
  "3>0": [[0, 0], [-1, 0], [-1,  1], [0, -2], [-1, -2]],
  "0>3": [[0, 0], [ 1, 0], [ 1, -1], [0,  2], [ 1,  2]]
};

var KICKS_I = {
  "0>1": [[0, 0], [-2, 0], [ 1, 0], [-2,  1], [ 1, -2]],
  "1>0": [[0, 0], [ 2, 0], [-1, 0], [ 2, -1], [-1,  2]],
  "1>2": [[0, 0], [-1, 0], [ 2, 0], [-1, -2], [ 2,  1]],
  "2>1": [[0, 0], [ 1, 0], [-2, 0], [ 1,  2], [-2, -1]],
  "2>3": [[0, 0], [ 2, 0], [-1, 0], [ 2, -1], [-1,  2]],
  "3>2": [[0, 0], [-2, 0], [ 1, 0], [-2,  1], [ 1, -2]],
  "3>0": [[0, 0], [ 1, 0], [-2, 0], [ 1,  2], [-2, -1]],
  "0>3": [[0, 0], [-1, 0], [ 2, 0], [-1, -2], [ 2,  1]]
};

function getCells(kind, rot) {
  var list = SHAPES[kind];
  if (!list) return SHAPES.T[0];
  return list[((rot % 4) + 4) % 4];
}

function getKicks(kind, fromRot, toRot) {
  if (kind === "O") return [[0, 0]];
  var key = (((fromRot % 4) + 4) % 4) + ">" + (((toRot % 4) + 4) % 4);
  if (kind === "I") return KICKS_I[key] || [[0, 0]];
  return KICKS_JLSTZ[key] || [[0, 0]];
}

function createRng(seed) {
  var a = (seed >>> 0) || 1337;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeShuffledBag(rng) {
  var bag = PIECE_KINDS.slice();
  for (var i = bag.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

// Crisp Omarchy O-Maze 11x11 pixel emblem for the top HUD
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
