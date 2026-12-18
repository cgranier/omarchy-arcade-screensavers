.pragma library

// Pixel-art sprite matrices rendered via semantic palette keys so every sprite
// automatically adapts to the active Omarchy theme (dark, light, or monochrome).
//
// Legend:
//   '.' = transparent
//   'A' = accent          (hero suit / hood / highlights)
//   'F' = brightFg        (crisp highlights)
//   'W' = light face      (white/bright in dark mode, bg in light mode — eyes/clock faces)
//   'D' = dark ink        (darkerBg in dark mode, fg in light mode — pupils/clock hands)
//   'C' = brightCyan      (hero scarf / energy trail / speed pads)
//   'B' = dark ink alias
//   'R' = red             (bug shell / alarm bell / sawblade)
//   'r' = brightRed       (bug highlight / glowing eyes)
//   'Y' = yellow          (clock body / brass / stars)
//   'y' = brightYellow    (clock gleam / spark)
//   'O' = orange          (winged bug / hazard trim)
//   'G' = green           (package gem / memory-leak slime)
//   'g' = brightGreen     (gem / slime highlight)
//   'M' = magenta         (glitch bug wings)
//   'm' = brightMagenta   (glitch gleam)
//   'U' = muted           (legs / metallic rim)
//   'T' = fg              (boots / neutral detail)

var HERO_RUN_1 = [
  "....AAAA....",
  "...AAAAAA...",
  "..AAWWWWAA..",
  "..AAWDDWAA..",
  "..AAAAAAAA..",
  "CC.AAAAAA...",
  ".CC.AAAA....",
  "...AAAAAA...",
  "...AA..AA...",
  "..AA....AA..",
  "..TT....TT..",
  "............"
];

var HERO_RUN_2 = [
  "............",
  "....AAAA....",
  "...AAAAAA...",
  "..AAWWWWAA..",
  "..AAWDDWAA..",
  "CCAAAAAAAA..",
  "..CCAAAA....",
  "...AAAAAA...",
  "....AAAA....",
  "...AA..AA...",
  "...TT..TT...",
  "............"
];

var HERO_RUN_3 = [
  "....AAAA....",
  "...AAAAAA...",
  "..AAWWWWAA..",
  "..AAWDDWAA..",
  "..AAAAAAAA..",
  ".CCAAAAAA...",
  "CC..AAAA....",
  "...AAAAAA...",
  "..AA....AA..",
  ".AA......AA.",
  ".TT......TT.",
  "............"
];

var HERO_JUMP = [
  "....AAAA....",
  "...AAAAAA...",
  "..AAWWWWAA..",
  "..AAWDDWAA..",
  ".CAAAAAAAA..",
  "CC.AAAAAA.A.",
  "C...AAAA..A.",
  "...AAAAAA...",
  "..AA....AA..",
  ".TT......TT.",
  "............",
  "............"
];

var HERO_FALL = [
  "C...AAAA....",
  ".C.AAAAAA...",
  ".CAAWWWWAA..",
  "..AAWDDWAA..",
  "..AAAAAAAA..",
  "..AAAAAAAA..",
  "...AAAAAA...",
  "...AA..AA...",
  "...AA..AA...",
  "..TT....TT..",
  "............",
  "............"
];

var HERO_DASH = [
  "............",
  ".....AAAA...",
  "CCCCAAAAAA..",
  ".CCCAAWWWWAA",
  "..CCAAWDDWAA",
  "CCCAAAAAAAAA",
  "..CCAAAAAAA.",
  "....AA...AA.",
  "...TT.....TT",
  "............",
  "............",
  "............"
];

// 1. Scuttling Code Bug (crawling beetle enemy, 12x9)
var BUG_WALK_1 = [
  "..U......U..",
  "...U....U...",
  "..RRRRRRRR..",
  ".RRrRRRRrRR.",
  "RRRRBBBBBBBB",
  "RRrRBrBBrBRR",
  ".RRRRRRRRRR.",
  "U..U....U..U",
  "U.U......U.U"
];

var BUG_WALK_2 = [
  "...U....U...",
  "..U......U..",
  "..RRRRRRRR..",
  ".RRrRRRRrRR.",
  "RRRRBBBBBBBB",
  "RRrRBrBBrBRR",
  ".RRRRRRRRRR.",
  ".U..U..U..U.",
  "..U.U..U.U.."
];

// 2. Winged Glitch Bug (hovering hazard, 12x9)
var GLITCH_BUG_1 = [
  "MM........MM",
  "MmM......MmM",
  ".MM.OOOO.MM.",
  "...OOrOrO...",
  "..OOBBBBOO..",
  "..OOrBBrOO..",
  "...OOOOOO...",
  "....U..U....",
  "............"
];

var GLITCH_BUG_2 = [
  "............",
  "....OOOO....",
  "...OOrOrO...",
  "MMOOBBBBOOMM",
  "MmOOrBBrOOmM",
  ".MMOOOOOOMM.",
  "....U..U....",
  "...U....U...",
  "............"
];

// 3. Rolling / Bouncing Alarm Clock Hazard (12x12)
var CLOCK_1 = [
  ".YY......YY.",
  "YyY.YYYY.YyY",
  ".YY.YWWY.YY.",
  "..YYWWWWYY..",
  ".YYWWDDWWYY.",
  ".YYWWDWWWYY.",
  ".YYWWDDDDYY.",
  ".YYWWWWWWYY.",
  "..YYWWWWYY..",
  "...YYYYYY...",
  "..UU....UU..",
  ".UU......UU."
];

var CLOCK_2 = [
  "YY........YY",
  "yYY.YYYY.YYy",
  ".YY.YWWY.YY.",
  "..YYWWWWYY..",
  ".YYWWWWWWYY.",
  ".YYWWDDDDYY.",
  ".YYWWWDWWYY.",
  ".YYWWWDWWYY.",
  "..YYWWWWYY..",
  "...YYYYYY...",
  "...UU..UU...",
  "..UU....UU.."
];

// 4. Memory-Leak Slime (oozing blob, 12x9)
var SLIME_1 = [
  "............",
  "....GGGG....",
  "..GGggGGGG..",
  ".GGgGWWGGWG.",
  ".GGGGWDGGWD.",
  "GGgGGGGGGGGG",
  "GGGGGGGGGGGG",
  "CCGGGGGGGGCC",
  ".CC..CC..CC."
];

var SLIME_2 = [
  "....GGGG....",
  "...GggGGG...",
  "..GGgGGGG...",
  "..GGWWGGWG..",
  "..GGWDGGWD..",
  ".GGGGGGGGGG.",
  ".GggGGGGGGG.",
  ".CCGGGGGGCC.",
  "..CC....CC.."
];

// 5. Kernel-Panic Sawblade (spinning razor cog, 12x12)
var SAW_1 = [
  "....RR......",
  "....RRR...R.",
  ".RR..RRRRRR.",
  ".RRRRUUUUR..",
  "..RRUWWWWUR.",
  "RRRUWDDDDWUR",
  "RRRUWDDDDWUR",
  "..RUWWWWUUR.",
  "..RUUUURRRR.",
  ".RRRRRR..RR.",
  ".R...RRR....",
  "......RR...."
];

var SAW_2 = [
  "......RR....",
  ".R...RRR....",
  ".RRRRRR..RR.",
  "..RUUUURRRR.",
  "..RUWWWWUUR.",
  "RRRUWDDDDWUR",
  "RRRUWDDDDWUR",
  "..RRUWWWWUR.",
  ".RRRRUUUUR..",
  ".RR..RRRRRR.",
  "....RRR...R.",
  "....RR......"
];

// 6. Stopwatch Swooper (winged ticking dive-bomber, 14x10)
var SWOOPER_1 = [
  "CC....YY....CC",
  "CCC..YYYY..CCC",
  ".CCCYWWWWYCCC.",
  "..CCYWDDWYCC..",
  "....YWWDDY....",
  "....YWWWWY....",
  ".....YYYY.....",
  "....RR..RR....",
  "...rR....Rr...",
  ".............."
];

var SWOOPER_2 = [
  "......YY......",
  ".....YYYY.....",
  "....YWWWWY....",
  "CCCCYWDDWYCCCC",
  ".CCCYWWDDYCCC.",
  "..CCYWWWWYCC..",
  ".....YYYY.....",
  "....RR..RR....",
  "....rR..Rr....",
  ".............."
];

// 7. BOSS: CHRONO-BEETLE (giant clockwork bug, 22x16)
var BOSS_1 = [
  "....YY..........YY....",
  "...YyYY..RRRR..YYyY...",
  "....YY.RRRRRRRR.YY....",
  "......RRYYYYYYRR......",
  "....RRYYWWWWWWYYRR....",
  "...RRYWWDDDDDDWWYRR...",
  "..RRRYWWDWWWWWWWYRRR..",
  "..RRRYWWDDDDWWWWYRRR..",
  ".RRRRRYWWWWWWWWYRRRRR.",
  ".RRrRRYYWWWWWWYYRRrRR.",
  ".RRRRRRRYYYYYYRRRRRRR.",
  "..RRRRBBBBBBBBBBBRRR..",
  "...RRRBBrBBBBBBrBRR...",
  "..UU..UUUUUUUUUU..UU..",
  ".UU..UU..U..U..UU..UU.",
  "UU..UU..........UU..UU"
];

var BOSS_2 = [
  "...YY............YY...",
  "..yYYY...RRRR...YYYy..",
  "....YY.RRRRRRRR.YY....",
  "......RRYYYYYYRR......",
  "....RRYYWWWWWWYYRR....",
  "...RRYWWWWWWWWWWYRR...",
  "..RRRYWWDDDDDDWWYRRR..",
  "..RRRYWWWWWDWWWWYRRR..",
  ".RRRRRYWWWWWDWWYRRRRR.",
  ".RRrRRYYWWWWWWYYRRrRR.",
  ".RRRRRRRYYYYYYRRRRRRR.",
  "..RRRRBBBBBBBBBBBRRR..",
  "...RRRBBrBBBBBBrBRR...",
  "...UU.UUUUUUUUUU.UU...",
  "..UU...UU.UU.UU...UU..",
  ".UU....UU....UU....UU."
];

// Collectible Package Gem (8x8)
var PKG_GEM_1 = [
  "...GG...",
  "..GgGG..",
  ".GgWWGG.",
  "GgWWWWGG",
  "GGWWWWGG",
  ".GGGGGG.",
  "..GGGG..",
  "...GG..."
];

var PKG_GEM_2 = [
  "........",
  "...GG...",
  "..GgGG..",
  ".GgWWGG.",
  ".GGWWGG.",
  "..GGGG..",
  "...GG...",
  "........"
];

// Spring Pad (10x5)
var SPRING_IDLE = [
  ".CCCCCCCC.",
  "CCWWWWWWCC",
  "..U....U..",
  ".U..UU..U.",
  "UUUUUUUUUU"
];

var SPRING_BOUNCE = [
  ".CCWWWWCC.",
  "CCCCCCCCCC",
  "..U....U..",
  "..U....U..",
  "UUUUUUUUUU"
];

// Speed Boost Chevron Pad (12x4)
var BOOST_PAD_1 = [
  "..CC..CC..CC",
  ".CWW.CWW.CWW",
  "..CC..CC..CC",
  "UUUUUUUUUUUU"
];

var BOOST_PAD_2 = [
  ".CC..CC..CC.",
  "CWW.CWW.CWW.",
  ".CC..CC..CC.",
  "UUUUUUUUUUUU"
];

// 8. Underwater Jellyfish Glitch (12x11)
var JELLY_1 = [
  "...MMMMMM...",
  ".MMmMMMMmMM.",
  "MMmMWWMMWWMM",
  "MMMMWDMMWDMM",
  "MMMMMMMMMMMM",
  ".MMCCCCCCMM.",
  "..C..CC..C..",
  ".C...C....C.",
  "..C..C...C..",
  "...C....C...",
  "............"
];

var JELLY_2 = [
  "....MMMM....",
  "..MMmMMmMM..",
  ".MMMWWMMWWM.",
  ".MMMWDMMWDM.",
  ".MMMMMMMMMM.",
  "..MCCCCCCM..",
  "..C.C..C.C..",
  "..C..C.C..C.",
  ".C...C....C.",
  "..C......C..",
  "............"
];

// 9. Sinking Anchor Clock (12x12)
var ANCHOR_CLOCK = [
  "....YYYY....",
  "...YYWWYY...",
  "..YYWDDWYY..",
  "..YYWWDDYY..",
  "...YYYYYY...",
  ".....UU.....",
  "..UUUUUUUU..",
  ".....UU.....",
  ".R...UU...R.",
  "RR...UU...RR",
  ".RRR.UU.RRR.",
  "...RRRRRR..."
];

// 10. Space Meteor Clock (12x10)
var METEOR_1 = [
  "....YYYY..OO",
  "..YYWWWWYYOO",
  ".YYWWDDWWYrR",
  ".YYWWDWWWYOO",
  ".YYWWDDDDYrR",
  ".YYWWWWWWYOO",
  "..YYYYYYYY..",
  "....OOOO..r.",
  "............",
  "............"
];

var METEOR_2 = [
  "....YYYY.rOO",
  "..YYWWWWYYr.",
  ".YYWWDDDDYOO",
  ".YYWWWDWWYrR",
  ".YYWWWDWWYOO",
  ".YYWWWWWWYr.",
  "..YYYYYYYY..",
  "...rOOOO....",
  "............",
  "............"
];

// 11. Space Laser Satellite (14x10)
var SAT_1 = [
  "CC...UUUU...CC",
  "CCC.UYYYYU.CCC",
  "CCC.UYWWYU.CCC",
  "CCC.UYDDYU.CCC",
  "CC...UUUU...CC",
  "......UU......",
  ".....RRRR.....",
  "......rR......",
  "..............",
  ".............."
];

var SAT_2 = [
  "CC...UUUU...CC",
  "CCC.UYYYYU.CCC",
  "CCC.UYWWYU.CCC",
  "CCC.UYDDYU.CCC",
  "CC...UUUU...CC",
  "......UU......",
  ".....rrrr.....",
  ".....rWWrr....",
  "......rr......",
  ".............."
];

// 12. Glowing Cavern Crystal (8x9)
var CRYSTAL_1 = [
  "....C...",
  "...CC...",
  "..CWWC..",
  ".CCWWCC.",
  ".CWWWWC.",
  "CCWWWWCC",
  "CCCCCCCC",
  ".CCCCCC.",
  "..UUUU.."
];

// Omarchy O-Maze Emblem (faithful to /usr/share/omarchy/icon.txt, 17x15)
var OMARCHY_EMBLEM = [
  "AAAAAAAAAAAAAAAAA",
  "A...............A",
  "A..AAAAAAAA..AA.A",
  "A..A..........A.A",
  "A..A..........A.A",
  "A..A..........A.A",
  "AAAA..........A.A",
  "A..A..........A.A",
  "A..A..........A.A",
  "A..A..........A.A",
  "A..A..........A.A",
  "A..AAAAAAAAAAAA.A",
  "A...............A",
  "AAAAAAAAA..AAAAAA",
  "................."
];

function resolveColor(ch, pal) {
  switch (ch) {
    case "A": return pal.accent;
    case "F": return pal.brightFg;
    case "W": return pal.isLight ? pal.bg : pal.brightFg;
    case "D": return pal.isLight ? pal.fg : pal.darkerBg;
    case "C": return pal.brightCyan;
    case "B": return pal.isLight ? pal.fg : pal.darkerBg;
    case "R": return pal.red;
    case "r": return pal.brightRed;
    case "Y": return pal.yellow;
    case "y": return pal.brightYellow;
    case "O": return pal.orange;
    case "G": return pal.green;
    case "g": return pal.brightGreen;
    case "M": return pal.magenta;
    case "m": return pal.brightMagenta;
    case "U": return pal.muted;
    case "T": return pal.fg;
    default: return null;
  }
}

function drawSprite(ctx, sprite, x, y, pixelSize, pal, flipX) {
  var rows = sprite.length;
  var cols = sprite[0].length;
  var rx = Math.round(x);
  var ry = Math.round(y);
  var ps = Math.max(1, Math.round(pixelSize));

  for (var r = 0; r < rows; r++) {
    var row = sprite[r];
    for (var c = 0; c < cols; c++) {
      var ch = row.charAt(c);
      if (ch === ".") continue;
      var col = resolveColor(ch, pal);
      if (!col) continue;
      ctx.fillStyle = col;
      var dx = flipX ? (cols - 1 - c) : c;
      ctx.fillRect(rx + dx * ps, ry + r * ps, ps, ps);
    }
  }
}
