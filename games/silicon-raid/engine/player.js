.pragma library

.import "mechanics.js" as Mechanics

// =============================================================================
// SILICON RAID — Player Ship, Focus-Fire, 4-Tier Weapons & EMP Smart Bomb
// =============================================================================

var PLAYER_SPEED = 154;
var FOCUS_SPEED = 82;
var POINTER_MAX_SPEED = 192;

function createPlayerState() {
  return {
    x: Mechanics.ARENA_W * 0.5,
    y: Mechanics.ARENA_H - 40,
    vx: 0,
    vy: 0,
    bank: 0,
    focusBlend: 0,
    isFocus: false,
    shields: 3,
    bombs: 2,
    weaponLv: 1,
    fireCd: 0,
    missileCd: 0,
    invuln: 1.6,
    bombCd: 0,
    droneAngle: 0,
    hitFlash: 0,
    grazeFlash: 0
  };
}

function ensureInput(state) {
  if (!state.input) {
    state.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      fire: false,
      leftShift: false,
      rightShift: false,
      secondaryHeld: false,
      bombQueued: false
    };
  }
  return state.input;
}

function resetPlayer(state, keepProgress) {
  if (!state) return;
  if (!state.player) state.player = createPlayerState();
  var p = state.player;
  if (!keepProgress) {
    p.x = Mechanics.ARENA_W * 0.5;
    p.y = Mechanics.ARENA_H - 40;
    p.vx = 0;
    p.vy = 0;
    p.bank = 0;
    p.focusBlend = 0;
    p.isFocus = false;
    p.shields = 3;
    p.bombs = 2;
    p.weaponLv = 1;
    p.fireCd = 0;
    p.missileCd = 0;
    p.invuln = 1.6;
    p.bombCd = 0;
    p.droneAngle = 0;
    p.hitFlash = 0;
    p.grazeFlash = 0;
  } else {
    p.invuln = Math.max(p.invuln, 1.2);
    p.hitFlash = 0;
    p.grazeFlash = 0;
    p.fireCd = 0;
    p.missileCd = 0;
  }
  state.pBullets = [];
}

function setInput(state, name, active) {
  if (!state) return;
  var inp = ensureInput(state);
  var flag = !!active;
  if (name === "left") {
    inp.left = flag;
    if (flag) state.pointerActive = false;
  } else if (name === "right") {
    inp.right = flag;
    if (flag) state.pointerActive = false;
  } else if (name === "up" || name === "rotCW") {
    inp.up = flag;
    if (flag) state.pointerActive = false;
  } else if (name === "down") {
    inp.down = flag;
    if (flag) state.pointerActive = false;
  } else if (name === "primary") {
    inp.fire = flag;
  } else if (name === "leftShift") {
    inp.leftShift = flag;
  } else if (name === "rightShift") {
    inp.rightShift = flag;
  } else if (name === "secondary" || name === "hold") {
    if (flag && !inp.secondaryHeld) {
      inp.bombQueued = true;
    }
    inp.secondaryHeld = flag;
  }
}

function setPointer(state, normX, normY) {
  if (!state || !state.manualMode) return;
  var vw = state.lastViewW || Mechanics.ARENA_W;
  var ox = (vw - Mechanics.ARENA_W) * 0.5;
  if (typeof normX === "number" && isFinite(normX)) {
    state.pointerX = Mechanics.clamp(normX * vw - ox, 12, Mechanics.ARENA_W - 12);
    state.pointerActive = true;
  }
  if (typeof normY === "number" && isFinite(normY)) {
    state.pointerY = Mechanics.clamp(
      normY * Mechanics.WORLD_HEIGHT - Mechanics.TOP_BAR_H,
      24,
      Mechanics.ARENA_H - 14
    );
    state.pointerActive = true;
  }
}

function clearInputs(state) {
  if (!state) return;
  var inp = ensureInput(state);
  inp.left = false;
  inp.right = false;
  inp.up = false;
  inp.down = false;
  inp.fire = false;
  inp.leftShift = false;
  inp.rightShift = false;
  inp.secondaryHeld = false;
  inp.bombQueued = false;
}

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function getLv3DronePos(p, f) {
  var sx = Math.sin(p.droneAngle * 1.6) * 12 * (1 - f);
  return {
    x: p.x + sx,
    y: p.y - 11 - 2 * f
  };
}

function getLv4DroneOffset(p, f) {
  var spreadX = 17 + Math.sin(p.droneAngle * 2.0) * 2.2;
  var spreadY = 2 + Math.cos(p.droneAngle * 2.0) * 2.2;
  return {
    dx: lerpVal(spreadX, 10, f),
    dy: lerpVal(spreadY, -3, f)
  };
}

function firePlayerWeapons(state) {
  var p = state.player;
  var lv = p.weaponLv;
  var f = Mechanics.clamp(p.focusBlend || 0, 0, 1);

  if (!state.pBullets) state.pBullets = [];

  if (lv === 1) {
    var x1 = lerpVal(4.5, 2.5, f);
    var vy1 = -lerpVal(305, 340, f);
    var d1 = lerpVal(1.05, 1.15, f);
    state.pBullets.push({ x: p.x - x1, y: p.y - 7, vx: 0, vy: vy1, dmg: d1, kind: "pulse", r: 2.2 });
    state.pBullets.push({ x: p.x + x1, y: p.y - 7, vx: 0, vy: vy1, dmg: d1, kind: "pulse", r: 2.2 });
  } else if (lv === 2) {
    var x2a = lerpVal(4.5, 3.0, f);
    var vy2a = -lerpVal(315, 345, f);
    var d2a = lerpVal(1.00, 1.05, f);
    var x2b = lerpVal(7.0, 5.5, f);
    var vx2b = lerpVal(62, 16, f);
    var vy2b = -lerpVal(290, 335, f);
    var d2b = lerpVal(0.80, 0.85, f);
    state.pBullets.push({ x: p.x - x2a, y: p.y - 8, vx: 0, vy: vy2a, dmg: d2a, kind: "pulse", r: 2.3 });
    state.pBullets.push({ x: p.x + x2a, y: p.y - 8, vx: 0, vy: vy2a, dmg: d2a, kind: "pulse", r: 2.3 });
    state.pBullets.push({ x: p.x - x2b, y: p.y - 5, vx: -vx2b, vy: vy2b, dmg: d2b, kind: "spread", r: 2.0 });
    state.pBullets.push({ x: p.x + x2b, y: p.y - 5, vx: vx2b, vy: vy2b, dmg: d2b, kind: "spread", r: 2.0 });
  } else if (lv === 3) {
    var railVy3 = -lerpVal(345, 375, f);
    var railD3 = lerpVal(1.30, 1.45, f);
    var x3a = lerpVal(5.5, 3.5, f);
    var vx3a = lerpVal(28, 10, f);
    var vy3a = -lerpVal(310, 345, f);
    var d3a = lerpVal(0.75, 0.72, f);
    var x3b = lerpVal(8.0, 6.0, f);
    var vx3b = lerpVal(86, 24, f);
    var vy3b = -lerpVal(280, 345, f);
    var d3b = lerpVal(0.55, 0.62, f);

    state.pBullets.push({ x: p.x, y: p.y - 11, vx: 0, vy: railVy3, dmg: railD3, kind: "rail", r: 2.7 });
    state.pBullets.push({ x: p.x - x3a, y: p.y - 7, vx: -vx3a, vy: vy3a, dmg: d3a, kind: "pulse", r: 2.2 });
    state.pBullets.push({ x: p.x + x3a, y: p.y - 7, vx: vx3a, vy: vy3a, dmg: d3a, kind: "pulse", r: 2.2 });
    state.pBullets.push({ x: p.x - x3b, y: p.y - 4, vx: -vx3b, vy: vy3b, dmg: d3b, kind: "spread", r: 2.0 });
    state.pBullets.push({ x: p.x + x3b, y: p.y - 4, vx: vx3b, vy: vy3b, dmg: d3b, kind: "spread", r: 2.0 });

    // 1x Daemon Wingman Drone
    var dr3 = getLv3DronePos(p, f);
    state.pBullets.push({
      x: dr3.x,
      y: dr3.y - 4,
      vx: 0,
      vy: -lerpVal(315, 355, f),
      dmg: lerpVal(0.60, 0.70, f),
      kind: "drone",
      r: 1.9
    });
  } else {
    // LV 4 OVERCLOCK MAX: Piercing Core Rail + 4 Needles/Spread + Dual Wingman Drones
    var railVy4 = -lerpVal(370, 400, f);
    var railD4 = lerpVal(1.45, 1.65, f);
    var x4a = lerpVal(5.5, 3.5, f);
    var vx4a = lerpVal(26, 10, f);
    var vy4a = -lerpVal(320, 360, f);
    var d4a = lerpVal(0.85, 0.80, f);
    var x4b = lerpVal(8.5, 6.0, f);
    var vx4b = lerpVal(92, 22, f);
    var vy4b = -lerpVal(285, 360, f);
    var d4b = lerpVal(0.72, 0.80, f);

    state.pBullets.push({
      x: p.x,
      y: p.y - 12,
      vx: 0,
      vy: railVy4,
      dmg: railD4,
      kind: "rail",
      r: 3.1,
      pierce: 1,
      hitEntities: {},
      hitBossParts: {}
    });
    state.pBullets.push({ x: p.x - x4a, y: p.y - 8, vx: -vx4a, vy: vy4a, dmg: d4a, kind: "pulse", r: 2.2 });
    state.pBullets.push({ x: p.x + x4a, y: p.y - 8, vx: vx4a, vy: vy4a, dmg: d4a, kind: "pulse", r: 2.2 });
    state.pBullets.push({ x: p.x - x4b, y: p.y - 5, vx: -vx4b, vy: vy4b, dmg: d4b, kind: "spread", r: 2.0 });
    state.pBullets.push({ x: p.x + x4b, y: p.y - 5, vx: vx4b, vy: vy4b, dmg: d4b, kind: "spread", r: 2.0 });

    // 2x Daemon Wingman Drones
    var dr4 = getLv4DroneOffset(p, f);
    var dvx = lerpVal(8, 0, f);
    var dvy = -lerpVal(315, 365, f);
    var ddmg = lerpVal(0.58, 0.70, f);
    state.pBullets.push({ x: p.x - dr4.dx, y: p.y + dr4.dy - 4, vx: -dvx, vy: dvy, dmg: ddmg, kind: "drone", r: 1.9 });
    state.pBullets.push({ x: p.x + dr4.dx, y: p.y + dr4.dy - 4, vx: dvx, vy: dvy, dmg: ddmg, kind: "drone", r: 1.9 });
  }

  Mechanics.emitSfx(state, "move");
}

function fireHomingMissiles(state) {
  var p = state.player;
  if (!p || p.weaponLv < 3) return;
  if (!state.pBullets) state.pBullets = [];
  var dmg = p.weaponLv >= 4 ? 1.60 : 1.45;
  state.pBullets.push({ x: p.x - 9, y: p.y, vx: -58, vy: -90, dmg: dmg, kind: "missile", r: 2.5, life: 2.4 });
  state.pBullets.push({ x: p.x + 9, y: p.y, vx: 58, vy: -90, dmg: dmg, kind: "missile", r: 2.5, life: 2.4 });
}

function triggerSmartBomb(state, hooks) {
  if (!state || !state.player) return false;
  if (state.phase === "sectorClear" || state.phase === "gameover") return false;
  var p = state.player;
  if (p.bombs <= 0 || p.bombCd > 0) return false;

  p.bombs--;
  p.bombCd = 1.1;
  p.invuln = Math.max(p.invuln, 1.5);

  Mechanics.triggerHitstop(state, 0.055);
  Mechanics.triggerFlash(state, "brightCyan", 0.14);
  Mechanics.triggerShake(state, 4.2, 0.35);
  Mechanics.spawnShockwave(state, p.x, p.y, 175, "brightCyan", 3.0);
  Mechanics.spawnShockwave(state, p.x, p.y, 115, "brightYellow", 2.0);
  Mechanics.spawnPopup(state, p.x, p.y - 16, "OVERCLOCK EMP!", "brightCyan");
  Mechanics.emitSfx(state, "tetris");

  var eBullets = state.eBullets || [];
  var shardCount = 0;
  var overflowCount = 0;
  if (!state.pickups) state.pickups = [];

  for (var bi = 0; bi < eBullets.length; bi++) {
    var eb = eBullets[bi];
    if (shardCount < 48 && state.pickups.length < 64) {
      Mechanics.spawnPickup(state, eb.x, eb.y, "shard");
      var lastPk = state.pickups[state.pickups.length - 1];
      if (lastPk) lastPk.magnet = true;
      shardCount++;
    } else {
      overflowCount++;
      Mechanics.spawnBurst(state, eb.x, eb.y, "brightYellow", 2, 0.5);
    }
  }
  state.eBullets = [];

  if (shardCount > 0 || overflowCount > 0) {
    state.score = (state.score || 0) + shardCount * 25 + overflowCount * 35;
  }

  if (hooks && hooks.onBomb) {
    hooks.onBomb(state);
  }
  return true;
}

function stepPlayer(state, dt, aiCmd, hooks) {
  if (!state || !state.player) return;
  var p = state.player;
  var inp = ensureInput(state);

  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  if (p.grazeFlash > 0) p.grazeFlash = Math.max(0, p.grazeFlash - dt);
  if (p.bombCd > 0) p.bombCd = Math.max(0, p.bombCd - dt);
  p.droneAngle += dt * 3.2;

  var mx = 0;
  var my = 0;
  var isFocus = false;
  var wantFire = false;
  var wantBomb = false;
  var usingPointer = false;

  if (state.manualMode) {
    isFocus = !!(inp.fire || ((inp.leftShift || inp.rightShift) && !inp.secondaryHeld));
    wantFire = (state.phase === "playing" || state.phase === "bossWarn" || state.phase === "boss");
    wantBomb = !!inp.bombQueued;
    inp.bombQueued = false;

    if (state.pointerActive) {
      var pdx = state.pointerX - p.x;
      var pdy = state.pointerY - p.y;
      var pd = Math.hypot(pdx, pdy);
      if (pd > 1.5) {
        var step = Math.min(1, pd / 14);
        mx = (pdx / pd) * step;
        my = (pdy / pd) * step;
        usingPointer = true;
      }
    } else {
      if (inp.left) mx -= 1;
      if (inp.right) mx += 1;
      if (inp.up) my -= 1;
      if (inp.down) my += 1;
      var ml = Math.hypot(mx, my);
      if (ml > 1) {
        mx /= ml;
        my /= ml;
      }
    }
  } else {
    var cmd = aiCmd || {};
    mx = cmd.mx || 0;
    my = cmd.my || 0;
    isFocus = !!cmd.focus;
    wantFire = cmd.fire !== undefined ? !!cmd.fire : true;
    wantBomb = !!cmd.bomb;
  }

  p.isFocus = isFocus;
  p.focusBlend = Mechanics.clamp(
    (p.focusBlend || 0) + ((isFocus ? 1 : 0) - (p.focusBlend || 0)) * Math.min(1, 12 * dt),
    0,
    1
  );

  var moveCap = isFocus ? FOCUS_SPEED : (usingPointer ? POINTER_MAX_SPEED : PLAYER_SPEED);
  var targetVx = mx * moveCap;
  var targetVy = my * moveCap;
  var rateX = Math.abs(targetVx) < 1 ? 48 : 38;
  var rateY = Math.abs(targetVy) < 1 ? 48 : 38;

  p.vx += (targetVx - p.vx) * Math.min(1, rateX * dt);
  p.vy += (targetVy - p.vy) * Math.min(1, rateY * dt);
  if (Math.abs(targetVx) < 0.5 && Math.abs(p.vx) < 1.5) p.vx = 0;
  if (Math.abs(targetVy) < 0.5 && Math.abs(p.vy) < 1.5) p.vy = 0;

  p.x = Mechanics.clamp(p.x + p.vx * dt, 11, Mechanics.ARENA_W - 11);
  p.y = Mechanics.clamp(p.y + p.vy * dt, 20, Mechanics.ARENA_H - 13);

  var bankTarget = Mechanics.clamp(p.vx / PLAYER_SPEED, -1, 1);
  p.bank += (bankTarget - p.bank) * Math.min(1, 14 * dt);

  // Subtle twin thruster trail & low-shield damage sparks
  if (state.particles && state.particles.length < 160) {
    var fxRand = state.fxRng || Math.random;
    var exhaustChance = p.vy < -20 ? 0.72 : 0.50;
    if (fxRand() < exhaustChance) {
      var side = fxRand() < 0.5 ? -3.0 : 3.0;
      state.particles.push({
        x: p.x + side + (fxRand() - 0.5) * 1.4,
        y: p.y + 8,
        vx: (fxRand() - 0.5) * 12,
        vy: 44 + fxRand() * 26,
        life: 0.14,
        maxLife: 0.14,
        size: 1.5,
        colorKey: p.weaponLv >= 4 ? "brightMagenta" : "brightCyan"
      });
    }
    if (p.shields === 1 && fxRand() < 0.28 && state.particles.length < 160) {
      state.particles.push({
        x: p.x - 3.5 + (fxRand() - 0.5) * 2.0,
        y: p.y + 7,
        vx: -14 + fxRand() * 10,
        vy: 28 + fxRand() * 18,
        life: 0.18,
        maxLife: 0.18,
        size: 1.6,
        colorKey: fxRand() < 0.5 ? "orange" : "brightRed"
      });
    }
  }

  if (wantBomb) {
    triggerSmartBomb(state, hooks);
  }

  p.fireCd = Math.max(0, p.fireCd - dt);
  p.missileCd = Math.max(0, p.missileCd - dt);
  var ocMul = (state.overclockTimer && state.overclockTimer > 0) ? 0.84 : 1.0;

  if (wantFire && p.fireCd <= 0) {
    firePlayerWeapons(state);
    var baseCd = p.weaponLv >= 4 ? 0.125 : (p.weaponLv === 3 ? 0.138 : (p.weaponLv === 2 ? 0.140 : 0.145));
    p.fireCd = baseCd * ocMul;
  }

  if (wantFire && p.weaponLv >= 3 && p.missileCd <= 0) {
    fireHomingMissiles(state);
    var baseMisCd = p.weaponLv >= 4 ? 0.80 : 0.90;
    p.missileCd = baseMisCd * ocMul;
  }
}

function stepPlayerBullets(state, dt, hooks) {
  if (!state || !state.pBullets) return;
  var targets = (hooks && hooks.getTargets) ? hooks.getTargets(state) : [];

  for (var pi = state.pBullets.length - 1; pi >= 0; pi--) {
    var b = state.pBullets[pi];
    if (!b) {
      state.pBullets.splice(pi, 1);
      continue;
    }

    if (b.kind === "missile") {
      b.life -= dt;
      if (b.life <= 0) {
        state.pBullets.splice(pi, 1);
        continue;
      }
      var tx = Mechanics.ARENA_W * 0.5;
      var ty = -20;
      var bestScore = 1e9;
      var bestRealDist = 9999;
      for (var ti = 0; ti < targets.length; ti++) {
        var t = targets[ti];
        if (!t || t.y < -10 || t.y > Mechanics.ARENA_H + 8) continue;
        var dT = Math.hypot(t.x - b.x, t.y - b.y);
        var scoreT = dT - (t.priority || 0) * 18;
        if (scoreT < bestScore) {
          bestScore = scoreT;
          bestRealDist = dT;
          tx = t.x;
          ty = t.y;
        }
      }
      if (bestRealDist < 260) {
        var angT = Math.atan2(ty - b.y, tx - b.x);
        b.vx += (Math.cos(angT) * 235 - b.vx) * Math.min(1, 8.5 * dt);
        b.vy += (Math.sin(angT) * 235 - b.vy) * Math.min(1, 8.5 * dt);
      }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < -14 || b.x > Mechanics.ARENA_W + 14 || b.y < -18 || b.y > Mechanics.ARENA_H + 18) {
      state.pBullets.splice(pi, 1);
      continue;
    }

    var consumed = false;
    if (hooks && hooks.hitAir) {
      var airRes = hooks.hitAir(state, b);
      if (airRes && airRes.consumed) consumed = true;
    }
    if (!consumed && state.boss && hooks && hooks.hitBoss) {
      var bossRes = hooks.hitBoss(state, b);
      if (bossRes && bossRes.consumed) consumed = true;
    }
    if (!consumed && hooks && hooks.hitGround) {
      var gndRes = hooks.hitGround(state, b);
      if (gndRes && gndRes.consumed) consumed = true;
    }

    if (consumed) {
      state.pBullets.splice(pi, 1);
    }
  }
}

function drawDronePod(ctx, dx, dy, outlineCol, pal) {
  ctx.fillStyle = pal.brightMagenta;
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(dx, dy - 4.4);
  ctx.lineTo(dx + 3.4, dy + 2.2);
  ctx.lineTo(dx, dy + 3.2);
  ctx.lineTo(dx - 3.4, dy + 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.brightCyan;
  ctx.fillRect(Math.round(dx - 1), Math.round(dy - 1.5), 2, 2);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(Math.round(dx - 0.8), Math.round(dy + 3.0), 1.6, 1.8);
}

function renderPlayerShip(ctx, ox, oy, state, pal, secAccent) {
  if (!state || !state.player || state.phase === "gameover") return;
  var p = state.player;
  var x = ox + p.x;
  var y = oy + p.y;
  var f = Mechanics.clamp(p.focusBlend || 0, 0, 1);
  var outlineCol = pal.isLight ? pal.bg : pal.darkerBg;
  var hullCol = p.hitFlash > 0 ? pal.brightRed : pal.brightFg;
  var accentCol = secAccent || pal.brightCyan;

  // 1. Daemon Wingman Drones (LV3: 1 Drone, LV4: Dual Drones)
  if (p.weaponLv === 3) {
    var d3 = getLv3DronePos(p, f);
    var d3x = ox + d3.x;
    var d3y = oy + d3.y;
    ctx.strokeStyle = pal.brightMagenta;
    ctx.globalAlpha = 0.28 + 0.25 * f;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(d3x, d3y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawDronePod(ctx, d3x, d3y, outlineCol, pal);
  } else if (p.weaponLv >= 4) {
    var d4 = getLv4DroneOffset(p, f);
    for (var s = -1; s <= 1; s += 2) {
      var d4x = x + s * d4.dx;
      var d4y = y + d4.dy;
      ctx.strokeStyle = pal.brightMagenta;
      ctx.globalAlpha = 0.24 + 0.28 * f;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x + s * 4, y);
      ctx.lineTo(d4x, d4y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      drawDronePod(ctx, d4x, d4y, outlineCol, pal);
    }
  }

  // 2. Focus Graze Halo
  if (f > 0.05 || p.grazeFlash > 0) {
    var haloAlpha = Math.min(0.92, f * 0.42 + (p.grazeFlash > 0 ? 0.48 : 0));
    ctx.strokeStyle = p.grazeFlash > 0 ? pal.brightYellow : accentCol;
    ctx.globalAlpha = haloAlpha;
    ctx.lineWidth = p.grazeFlash > 0 ? 1.5 : 1.0;
    ctx.beginPath();
    ctx.arc(x, y, Mechanics.GRAZE_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 3. Invulnerability Ring Shimmer
  if (p.invuln > 0) {
    ctx.strokeStyle = pal.brightCyan;
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(state.time * 24);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, 12.5, 0, Math.PI * 2);
    ctx.stroke();
    for (var ti = 0; ti < 4; ti++) {
      var ta = state.time * 5.0 + (ti * Math.PI) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ta) * 10.5, y + Math.sin(ta) * 10.5);
      ctx.lineTo(x + Math.cos(ta) * 13.5, y + Math.sin(ta) * 13.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 4. Micro-Fighter Hull with Asymmetric 3D Banking & Focus Wing-Tuck
  ctx.save();
  ctx.translate(x, y);

  var b = Mechanics.clamp(p.bank || 0, -1, 1);
  var spineX = b * 2.2;
  var tuck = f * 2.2;
  var leftScale = 1 + b * 0.22;
  var rightScale = 1 - b * 0.22;
  var leftLift = -b * 1.6;
  var rightLift = b * 1.6;
  var leftWingX = -(10.2 - tuck) * leftScale;
  var rightWingX = (10.2 - tuck) * rightScale;

  // Dynamic dual afterburner cones
  var thrustMod = p.vy < -20 ? 3.2 : (p.vy > 20 ? -1.8 : 0);
  var fLen = Math.max(2.5, 5.5 + thrustMod + Math.sin(state.time * 42) * 1.8);
  var flameOuter = p.weaponLv >= 4 ? pal.brightMagenta : pal.brightCyan;
  var flameInner = p.weaponLv >= 4 ? pal.brightYellow : pal.brightFg;

  ctx.fillStyle = flameOuter;
  ctx.beginPath();
  ctx.moveTo(spineX - 4.2, 6.8);
  ctx.lineTo(spineX - 1.6, 6.8);
  ctx.lineTo(spineX - 2.9, 6.8 + fLen);
  ctx.closePath();
  ctx.moveTo(spineX + 1.6, 6.8);
  ctx.lineTo(spineX + 4.2, 6.8);
  ctx.lineTo(spineX + 2.9, 6.8 + fLen);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = flameInner;
  ctx.beginPath();
  ctx.moveTo(spineX - 3.6, 6.8);
  ctx.lineTo(spineX - 2.2, 6.8);
  ctx.lineTo(spineX - 2.9, 6.8 + fLen * 0.58);
  ctx.closePath();
  ctx.moveTo(spineX + 2.2, 6.8);
  ctx.lineTo(spineX + 3.6, 6.8);
  ctx.lineTo(spineX + 2.9, 6.8 + fLen * 0.58);
  ctx.closePath();
  ctx.fill();

  // Delta-canard main silhouette with theme-safe outline
  ctx.fillStyle = hullCol;
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(spineX, -11.0);
  ctx.lineTo(spineX + 3.6 * rightScale, -4.5 + rightLift * 0.4);
  ctx.lineTo(rightWingX, 5.2 + rightLift);
  ctx.lineTo(spineX + 4.5 * rightScale, 7.6 + rightLift * 0.4);
  ctx.lineTo(spineX, 4.8);
  ctx.lineTo(spineX - 4.5 * leftScale, 7.6 + leftLift * 0.4);
  ctx.lineTo(leftWingX, 5.2 + leftLift);
  ctx.lineTo(spineX - 3.6 * leftScale, -4.5 + leftLift * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent wing inlays
  ctx.fillStyle = accentCol;
  ctx.beginPath();
  ctx.moveTo(spineX - 4.2 * leftScale, -0.8 + leftLift * 0.25);
  ctx.lineTo(leftWingX + 1.0, 4.8 + leftLift);
  ctx.lineTo(spineX - 5.2 * leftScale, 6.2 + leftLift * 0.35);
  ctx.closePath();
  ctx.moveTo(spineX + 4.2 * rightScale, -0.8 + rightLift * 0.25);
  ctx.lineTo(rightWingX - 1.0, 4.8 + rightLift);
  ctx.lineTo(spineX + 5.2 * rightScale, 6.2 + rightLift * 0.35);
  ctx.closePath();
  ctx.fill();

  // Low-shield warning / healthy wingtip shield pips
  if (p.shields === 1) {
    ctx.strokeStyle = pal.brightRed;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(state.time * 18);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(spineX - 6.5, 8.8);
    ctx.lineTo(spineX, 10.6);
    ctx.lineTo(spineX + 6.5, 8.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (p.shields >= 2) {
    ctx.fillStyle = p.shields >= 3 ? pal.brightGreen : pal.yellow;
    ctx.fillRect(Math.round(leftWingX + 0.5), Math.round(3.8 + leftLift), 1.6, 1.6);
    ctx.fillRect(Math.round(rightWingX - 2.1), Math.round(3.8 + rightLift), 1.6, 1.6);
  }

  // Cockpit canopy
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(spineX, -6.4);
  ctx.lineTo(spineX + 2.3, 0.2);
  ctx.lineTo(spineX, 2.2);
  ctx.lineTo(spineX - 2.3, 0.2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // 5. True Core Hitbox Indicator + Focus Crosshairs (unskewed center)
  ctx.fillStyle = outlineCol;
  ctx.beginPath();
  ctx.arc(x, y, Mechanics.PLAYER_HIT_R + 0.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.brightYellow;
  ctx.beginPath();
  ctx.arc(x, y, Mechanics.PLAYER_HIT_R * 0.68, 0, Math.PI * 2);
  ctx.fill();

  if (f > 0.05) {
    var rot = state.time * 3.6;
    var r1 = Mechanics.PLAYER_HIT_R + 1.4;
    var r2 = Mechanics.PLAYER_HIT_R + 4.0;
    ctx.strokeStyle = p.grazeFlash > 0 ? pal.brightYellow : pal.brightFg;
    ctx.globalAlpha = f * 0.9;
    ctx.lineWidth = 1.0;
    for (var ci = 0; ci < 4; ci++) {
      var ca = rot + (ci * Math.PI) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ca) * r1, y + Math.sin(ca) * r1);
      ctx.lineTo(x + Math.cos(ca) * r2, y + Math.sin(ca) * r2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function renderPlayerBullets(ctx, ox, oy, state, pal) {
  if (!state || !state.pBullets) return;
  var bullets = state.pBullets;
  for (var i = 0; i < bullets.length; i++) {
    var pb = bullets[i];
    var pbx = ox + pb.x;
    var pby = oy + pb.y;

    if (pb.kind === "rail") {
      ctx.fillStyle = pb.pierce > 0 ? pal.brightMagenta : pal.brightCyan;
      ctx.fillRect(Math.round(pbx - 2), Math.round(pby - 8), 4, 15);
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(Math.round(pbx - 1), Math.round(pby - 7), 2, 13);
    } else if (pb.kind === "missile") {
      ctx.fillStyle = pal.brightYellow;
      ctx.fillRect(Math.round(pbx - 2), Math.round(pby - 3), 4, 6);
      ctx.fillStyle = pal.orange;
      ctx.fillRect(Math.round(pbx - 1), Math.round(pby + 3), 2, 3);
    } else if (pb.kind === "drone") {
      ctx.fillStyle = pal.brightMagenta;
      ctx.fillRect(Math.round(pbx - 1.2), Math.round(pby - 4.5), 2.4, 9);
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(Math.round(pbx - 0.5), Math.round(pby - 3.5), 1, 7);
    } else if (pb.kind === "spread") {
      ctx.fillStyle = pal.brightGreen;
      ctx.fillRect(Math.round(pbx - 1.3), Math.round(pby - 5), 2.6, 9);
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(Math.round(pbx - 0.5), Math.round(pby - 4), 1, 7);
    } else {
      ctx.fillStyle = pal.brightCyan;
      ctx.fillRect(Math.round(pbx - 1.3), Math.round(pby - 5.5), 2.6, 10);
      ctx.fillStyle = pal.brightFg;
      ctx.fillRect(Math.round(pbx - 0.5), Math.round(pby - 4.5), 1, 8);
    }
  }
}
