.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND DRIFT 2.0 — Ship Physics, Safe Blink-Warp, Weapon Tiers & Vector Art
// Pure theme-adaptive Canvas2D (palette-driven strokes/fills, deterministic RNG).
// =============================================================================

var WARP_OFFSETS = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, Math.PI];
var WARP_SAFE_CLEARANCE = 28.0;
var WARP_REPULSE_RADIUS = 56.0;
var MAX_PLAYER_BULLETS = 72;

function _normAngle(a) {
  var out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function _ensureInput(state) {
  if (!state.input) {
    state.input = {
      left: false,
      right: false,
      thrust: false,
      brake: false,
      fire: false,
      warp: false,
      pointerActive: false,
      pointerX: Mechanics.ARENA_W * 0.5,
      pointerY: Mechanics.ARENA_H * 0.5,
      pointerPressed: false
    };
  }
  return state.input;
}

function createShipState() {
  return {
    x: Mechanics.ARENA_W * 0.5,
    y: Mechanics.ARENA_H * 0.5,
    vx: 0,
    vy: 0,
    angle: -Math.PI * 0.5,
    fireCd: 0,
    warpCd: 0,
    invuln: 1.5,
    thrusting: false,
    braking: false,
    weaponLv: 1,
    powerKind: "",
    powerTimer: 0,
    shieldTimer: 0,
    warpTrail: [],
    muzzleFlash: 0,
    _exhaustAcc: 0
  };
}

function resetShip(state, keepProgress) {
  if (!state) return;
  var prev = state.ship;
  var prevLv = (keepProgress && prev)
    ? Mechanics.clamp(prev.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV)
    : 1;
  var prevShield = (keepProgress && prev)
    ? Math.max(0, prev.shieldTimer || 0)
    : 0;
  var prevPowerKind = (keepProgress && prev && (prev.powerTimer || 0) > 0)
    ? (prev.powerKind || "")
    : "";
  var prevPowerTimer = (keepProgress && prev && prevPowerKind)
    ? Math.max(0, prev.powerTimer || 0)
    : 0;

  var ship = createShipState();
  ship.invuln = 1.6;
  ship.weaponLv = prevLv;
  ship.shieldTimer = prevShield;
  ship.powerKind = prevPowerKind;
  ship.powerTimer = prevPowerTimer;

  state.ship = ship;
  if (!state.bullets) state.bullets = [];
  _ensureInput(state);
}

function setInput(state, name, active) {
  if (!state) return;
  var inp = _ensureInput(state);
  var on = !!active;

  if (name === "left") {
    inp.left = on;
    if (on) inp.pointerActive = false;
  } else if (name === "right") {
    inp.right = on;
    if (on) inp.pointerActive = false;
  } else if (name === "up" || name === "rotCW" || name === "thrust") {
    inp.thrust = on;
  } else if (name === "down" || name === "brake") {
    inp.brake = on;
  } else if (name === "primary" || name === "fire") {
    inp.fire = on;
  } else if (name === "secondary" || name === "hold" || name === "warp") {
    if (on) inp.warp = true;
  }
}

function setPointer(state, normX, normY, active, pressed) {
  if (!state) return;
  var inp = _ensureInput(state);
  if (active === false) {
    inp.pointerActive = false;
    inp.pointerPressed = false;
    return;
  }
  var nx = Mechanics.clamp(Number(normX) || 0, 0, 1);
  var ny = Mechanics.clamp(normY !== undefined ? (Number(normY) || 0) : 0.5, 0, 1);
  inp.pointerActive = true;
  inp.pointerX = nx * Mechanics.ARENA_W;
  inp.pointerY = Mechanics.clamp(
    ny * Mechanics.WORLD_HEIGHT - Mechanics.TOP_BAR_H,
    0,
    Mechanics.ARENA_H
  );
  if (pressed !== undefined) {
    inp.pointerPressed = !!pressed;
  }
}

function clearInputs(state) {
  if (!state) return;
  var inp = _ensureInput(state);
  inp.left = false;
  inp.right = false;
  inp.thrust = false;
  inp.brake = false;
  inp.fire = false;
  inp.warp = false;
  inp.pointerActive = false;
  inp.pointerPressed = false;
}

// =============================================================================
// COLLISION-AVOIDING DIRECTIONAL BLINK-WARP
// =============================================================================

function _ptSegDist(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1;
  var dy = y2 - y1;
  var lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
  var t = Mechanics.clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  var cx = x1 + t * dx;
  var cy = y1 + t * dy;
  return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
}

function _minHazardClearance(state, cx, cy) {
  var minClr = 1e9;
  var shipR = Mechanics.SHIP_HIT_R;
  var i, obj, r, clr;

  if (state.rocks && state.rocks.length > 0) {
    for (i = 0; i < state.rocks.length; i++) {
      obj = state.rocks[i];
      if (!obj) continue;
      r = (obj.r !== undefined ? obj.r : 14) + shipR;
      clr = Mechanics.wrapDist(cx, cy, obj.x, obj.y) - r;
      if (clr < minClr) minClr = clr;
    }
  }

  if (state.hunters && state.hunters.length > 0) {
    for (i = 0; i < state.hunters.length; i++) {
      obj = state.hunters[i];
      if (!obj || obj.alive === false) continue;
      r = (obj.r !== undefined ? obj.r : 11) + shipR;
      clr = Mechanics.wrapDist(cx, cy, obj.x, obj.y) - r;
      if (clr < minClr) minClr = clr;
    }
  }

  if (state.ufo && state.ufo.alive !== false) {
    r = (state.ufo.r !== undefined ? state.ufo.r : 12) + shipR;
    clr = Mechanics.wrapDist(cx, cy, state.ufo.x, state.ufo.y) - r;
    if (clr < minClr) minClr = clr;
  }

  if (state.mines && state.mines.length > 0) {
    for (i = 0; i < state.mines.length; i++) {
      obj = state.mines[i];
      if (!obj || obj.alive === false) continue;
      var mineR = obj.r !== undefined ? obj.r : 10;
      if (obj.armed || obj.detonating) mineR += 20;
      r = mineR + shipR;
      clr = Mechanics.wrapDist(cx, cy, obj.x, obj.y) - r;
      if (clr < minClr) minClr = clr;
    }
  }

  // Avoid warping onto incoming enemy/boss bullets (current & 0.14s projected pos)
  if (state.ufoBullets && state.ufoBullets.length > 0) {
    for (i = 0; i < state.ufoBullets.length; i++) {
      obj = state.ufoBullets[i];
      if (!obj) continue;
      r = (obj.r || 2.8) + shipR + 10;
      clr = Mechanics.wrapDist(cx, cy, obj.x, obj.y) - r;
      if (clr < minClr) minClr = clr;
      var fx = Mechanics.wrapX(obj.x + (obj.vx || 0) * 0.14);
      var fy = Mechanics.wrapY(obj.y + (obj.vy || 0) * 0.14);
      var fclr = Mechanics.wrapDist(cx, cy, fx, fy) - r;
      if (fclr < minClr) minClr = fclr;
    }
  }

  // Avoid warping into active/warning Sector Ion Arcs
  if (state.sector && state.sector.ionArcs && state.sector.ionArcs.length > 0) {
    for (i = 0; i < state.sector.ionArcs.length; i++) {
      var arc = state.sector.ionArcs[i];
      clr = _ptSegDist(cx, cy, arc.x1, arc.y1, arc.x2, arc.y2) - (arc.halfW || 7) - shipR - 8;
      if (clr < minClr) minClr = clr;
    }
  }

  if (state.boss && state.boss.alive !== false && state.boss.hp > 0) {
    var b = state.boss;
    r = (b.r !== undefined ? b.r : 26) + shipR + 8;
    clr = Mechanics.wrapDist(cx, cy, b.x, b.y) - r;
    if (clr < minClr) minClr = clr;

    // Avoid warping into active/warning Boss Laser Beams
    if (b.beams && b.beams.length > 0) {
      for (i = 0; i < b.beams.length; i++) {
        var bm = b.beams[i];
        clr = _ptSegDist(cx, cy, bm.x1, bm.y1, bm.x2, bm.y2) - (bm.halfW || 6) - shipR - 10;
        if (clr < minClr) minClr = clr;
      }
    }

    var parts = b.parts || b.turrets || b.segments || null;
    if (parts && parts.length > 0) {
      for (i = 0; i < parts.length; i++) {
        obj = parts[i];
        if (!obj || obj.alive === false || (obj.hp !== undefined && obj.hp <= 0)) continue;
        var px = obj.wx !== undefined ? obj.wx : (obj.x !== undefined ? obj.x : b.x);
        var py = obj.wy !== undefined ? obj.wy : (obj.y !== undefined ? obj.y : b.y);
        r = (obj.r !== undefined ? obj.r : 11) + shipR;
        clr = Mechanics.wrapDist(cx, cy, px, py) - r;
        if (clr < minClr) minClr = clr;
      }
    }
  }

  return minClr;
}

function _executeSafeWarp(state, sh) {
  var bal = Mechanics.BALANCE;
  var dist = bal.warpDist;
  var origX = sh.x;
  var origY = sh.y;

  // Evaluate 8 candidate landing points along facing vector + angular offsets
  var bestX = Mechanics.wrapX(origX + Math.cos(sh.angle) * dist);
  var bestY = Mechanics.wrapY(origY + Math.sin(sh.angle) * dist);
  var bestClr = _minHazardClearance(state, bestX, bestY);

  // If the primary forward warp point is blocked, pick the candidate with
  // maximum minimum toroidal clearance from all rocks, hunters, mines & boss.
  if (bestClr < WARP_SAFE_CLEARANCE) {
    for (var i = 1; i < WARP_OFFSETS.length; i++) {
      var ang = sh.angle + WARP_OFFSETS[i];
      var cx = Mechanics.wrapX(origX + Math.cos(ang) * dist);
      var cy = Mechanics.wrapY(origY + Math.sin(ang) * dist);
      var clr = _minHazardClearance(state, cx, cy);
      if (clr > bestClr + 0.5) {
        bestClr = clr;
        bestX = cx;
        bestY = cy;
      }
    }
  }

  // Record crisp cyan warp vector trail using shortest toroidal delta
  var tdx = Mechanics.wrapDelta(origX, bestX, Mechanics.ARENA_W);
  var tdy = Mechanics.wrapDelta(origY, bestY, Mechanics.ARENA_H);
  if (!sh.warpTrail) sh.warpTrail = [];
  if (sh.warpTrail.length >= 6) sh.warpTrail.shift();
  sh.warpTrail.push({
    x1: origX,
    y1: origY,
    x2: bestX,
    y2: bestY,
    dx: tdx,
    dy: tdy,
    angle: sh.angle,
    life: 0.34,
    maxLife: 0.34
  });

  sh.x = bestX;
  sh.y = bestY;
  sh.invuln = Math.max(sh.invuln || 0, bal.warpInvuln);
  sh.warpCd = bal.warpCooldown;

  // Warp Repulsion Shockwave: gently push nearby rocks (< 56px) outward
  if (state.rocks && state.rocks.length > 0) {
    for (var ri = 0; ri < state.rocks.length; ri++) {
      var rk = state.rocks[ri];
      if (!rk) continue;
      var rdx = Mechanics.wrapDelta(bestX, rk.x, Mechanics.ARENA_W);
      var rdy = Mechanics.wrapDelta(bestY, rk.y, Mechanics.ARENA_H);
      var rd = Math.sqrt(rdx * rdx + rdy * rdy);
      if (rd < WARP_REPULSE_RADIUS) {
        var nx = rd > 0.001 ? rdx / rd : Math.cos(sh.angle);
        var ny = rd > 0.001 ? rdy / rd : Math.sin(sh.angle);
        var push = (1 - rd / WARP_REPULSE_RADIUS) * 52 + 18;
        rk.vx = (rk.vx || 0) + nx * push;
        rk.vy = (rk.vy || 0) + ny * push;
        var rSpd = Math.sqrt(rk.vx * rk.vx + rk.vy * rk.vy);
        if (rSpd > 125) {
          rk.vx *= 125 / rSpd;
          rk.vy *= 125 / rSpd;
        }
      }
    }
  }

  Mechanics.spawnShockwave(state, origX, origY, 34, "brightCyan");
  Mechanics.spawnShockwave(state, bestX, bestY, WARP_REPULSE_RADIUS, "brightCyan");
  Mechanics.spawnBurst(state, origX, origY, "brightCyan", 8);
  Mechanics.spawnBurst(state, bestX, bestY, "brightCyan", 10);
  Mechanics.spawnPopup(state, bestX, bestY - 12, "WARP!", "brightCyan");
  Mechanics.emitSfx(state, "dash");

  if (state.telemetry) {
    state.telemetry.warpsUsed = (state.telemetry.warpsUsed || 0) + 1;
  }
}

// =============================================================================
// WEAPON TIERS (LV1-LV3) + OVERDRIVE CAPSULES
// =============================================================================

function _pushBullet(state, x, y, vx, vy, angle, opts) {
  if (!state.bullets) state.bullets = [];
  opts = opts || {};
  if (state.bullets.length >= MAX_PLAYER_BULLETS) state.bullets.shift();
  var pierce = !!opts.pierce;
  var life = opts.life !== undefined ? opts.life : 0.85;
  state.bullets.push({
    id: (state._bulletSeq = (state._bulletSeq || 0) + 1),
    x: Mechanics.wrapX(x),
    y: Mechanics.wrapY(y),
    vx: vx,
    vy: vy,
    angle: angle,
    dmg: opts.dmg !== undefined ? opts.dmg : 1,
    life: life,
    maxLife: life,
    r: opts.r !== undefined ? opts.r : (pierce ? 3.5 : 2.5),
    len: opts.len !== undefined ? opts.len : (pierce ? 20 : 8.5),
    pierce: pierce,
    hitIds: pierce ? {} : null,
    kind: opts.kind || "bolt",
    color: opts.color || "brightCyan",
    overclocked: !!state.overclocked
  });
}

function _fireShipWeapon(state, sh) {
  var lv = Mechanics.clamp(sh.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);
  var pk = (sh.powerTimer > 0 && sh.powerKind) ? sh.powerKind : "";
  var cosA = Math.cos(sh.angle);
  var sinA = Math.sin(sh.angle);
  var perpX = -sinA;
  var perpY = cosA;

  var baseCd = lv === 1 ? 0.16 : (lv === 2 ? 0.155 : 0.15);
  var inherit = 0.22;
  var spd = 335;
  var sfx = "jump";

  if (pk === "rail") {
    baseCd = 0.20;
    spd = 485;
    inherit = 0.10;
    sfx = "doublejump";
    var railDmg = 1.6 + 0.3 * lv;
    _pushBullet(
      state,
      sh.x + cosA * 12,
      sh.y + sinA * 12,
      cosA * spd + sh.vx * inherit,
      sinA * spd + sh.vy * inherit,
      sh.angle,
      {
        dmg: railDmg,
        life: 0.72,
        r: 3.8,
        len: 19 + lv * 2,
        pierce: true,
        kind: "rail",
        color: "brightMagenta"
      }
    );
  } else if (pk === "spread") {
    baseCd = 0.145;
    spd = 340;
    var fan = lv === 1
      ? [-0.22, 0, 0.22]
      : [-0.30, -0.15, 0, 0.15, 0.30];
    for (var fi = 0; fi < fan.length; fi++) {
      var fa = sh.angle + fan[fi];
      var isCenter = (fan[fi] === 0 && lv >= 3);
      _pushBullet(
        state,
        sh.x + Math.cos(fa) * 10,
        sh.y + Math.sin(fa) * 10,
        Math.cos(fa) * spd + sh.vx * inherit,
        Math.sin(fa) * spd + sh.vy * inherit,
        fa,
        {
          dmg: isCenter ? 1.35 : 1,
          life: 0.80,
          r: isCenter ? 3.0 : 2.5,
          len: isCenter ? 10 : 8,
          kind: "spread",
          color: "brightYellow"
        }
      );
    }
  } else {
    // Base LV1-LV3 (also boosted when pk === "overdrive")
    var boltColor = pk === "overdrive"
      ? "accent"
      : (state.overclocked ? "brightGreen" : "brightCyan");
    if (pk === "overdrive") {
      baseCd *= 0.72;
      spd = 375;
    }

    if (lv === 1) {
      _pushBullet(
        state,
        sh.x + cosA * 10.5,
        sh.y + sinA * 10.5,
        cosA * spd + sh.vx * inherit,
        sinA * spd + sh.vy * inherit,
        sh.angle,
        {
          dmg: 1,
          life: 0.85,
          r: 2.5,
          len: 8.5,
          kind: "bolt",
          color: boltColor
        }
      );
    } else if (lv === 2) {
      var offsets = [-3.5, 3.5];
      for (var ti = 0; ti < offsets.length; ti++) {
        var lat = offsets[ti];
        _pushBullet(
          state,
          sh.x + cosA * 9.5 + perpX * lat,
          sh.y + sinA * 9.5 + perpY * lat,
          cosA * spd + sh.vx * inherit,
          sinA * spd + sh.vy * inherit,
          sh.angle,
          {
            dmg: 1,
            life: 0.85,
            r: 2.5,
            len: 8.5,
            kind: "bolt",
            color: boltColor
          }
        );
      }
    } else {
      // LV3 Tri-Vector Interceptor: center heavy bolt (1.4) + angled flank bolts (+/- 0.11 rad)
      _pushBullet(
        state,
        sh.x + cosA * 12,
        sh.y + sinA * 12,
        cosA * (spd + 20) + sh.vx * inherit,
        sinA * (spd + 20) + sh.vy * inherit,
        sh.angle,
        {
          dmg: 1.4,
          life: 0.88,
          r: 3.1,
          len: 10.8,
          kind: "heavy",
          color: pk === "overdrive" ? "brightYellow" : boltColor
        }
      );
      var flanks = [-0.11, 0.11];
      for (var fl = 0; fl < flanks.length; fl++) {
        var fla = sh.angle + flanks[fl];
        var side = fl === 0 ? -4.0 : 4.0;
        _pushBullet(
          state,
          sh.x + cosA * 7.5 + perpX * side,
          sh.y + sinA * 7.5 + perpY * side,
          Math.cos(fla) * spd + sh.vx * inherit,
          Math.sin(fla) * spd + sh.vy * inherit,
          fla,
          {
            dmg: 1,
            life: 0.82,
            r: 2.4,
            len: 8.0,
            kind: "bolt",
            color: boltColor
          }
        );
      }
    }
  }

  // Overclock trims fire cooldown by 16%
  if (state.overclocked) {
    baseCd *= 0.84;
  }

  sh.fireCd = Math.max(0.075, baseCd);
  sh.muzzleFlash = 0.08;
  Mechanics.emitSfx(state, sfx);
}

// =============================================================================
// POWERUP PICKUPS
// =============================================================================

function _stepPowerups(state, sh, dt) {
  if (!state.powerups || state.powerups.length === 0) return;
  var dur = Mechanics.BALANCE.powerDuration;

  for (var i = state.powerups.length - 1; i >= 0; i--) {
    var pu = state.powerups[i];
    if (!pu) {
      state.powerups.splice(i, 1);
      continue;
    }
    pu.life -= dt;
    if (pu.life <= 0) {
      state.powerups.splice(i, 1);
      continue;
    }
    if (Mechanics.wrapDist(pu.x, pu.y, sh.x, sh.y) < 17) {
      var col = pu.color || "brightCyan";
      var label = pu.label || "POWERUP!";

      if (pu.kind === "shield") {
        sh.shieldTimer = dur;
        state.score += 250;
        col = "brightGreen";
        label = pu.label || "ENERGY SHIELD!";
      } else if (pu.kind === "upgrade") {
        col = "brightYellow";
        if ((sh.weaponLv || 1) < Mechanics.MAX_WEAPON_LV) {
          sh.weaponLv = (sh.weaponLv || 1) + 1;
          state.score += 250;
          label = "CANNON LV" + sh.weaponLv + "!";
        } else {
          state.score += 400;
          label = "MAX CANNON +400";
        }
      } else if (pu.kind === "overdrive") {
        sh.powerKind = "overdrive";
        sh.powerTimer = dur;
        state.overclocked = true;
        state.comboTimer = Math.max(state.comboTimer || 0, Mechanics.BALANCE.comboDuration);
        state.score += 250;
        col = pu.color || "accent";
        label = pu.label || "OVERCLOCK!";
      } else {
        // spread | rail
        sh.powerKind = pu.kind;
        sh.powerTimer = dur;
        state.score += 250;
      }

      Mechanics.spawnShockwave(state, sh.x, sh.y, 44, col);
      Mechanics.spawnBurst(state, pu.x, pu.y, col, 10);
      Mechanics.spawnPopup(state, sh.x, sh.y - 12, label, col);
      Mechanics.emitSfx(state, "levelup");
      state.powerups.splice(i, 1);
    }
  }
}

// =============================================================================
// STEPPING: SHIP & PLAYER BULLETS
// =============================================================================

function stepShip(state, dt, controls) {
  if (!state || !state.ship || state.phase === "gameover") return;
  var sh = state.ship;
  var inp = _ensureInput(state);
  var bal = Mechanics.BALANCE;

  if (sh.fireCd > 0) sh.fireCd = Math.max(0, sh.fireCd - dt);
  if (sh.warpCd > 0) sh.warpCd = Math.max(0, sh.warpCd - dt);
  if (sh.invuln > 0) sh.invuln = Math.max(0, sh.invuln - dt);
  if (sh.shieldTimer > 0) sh.shieldTimer = Math.max(0, sh.shieldTimer - dt);
  if (sh.muzzleFlash > 0) sh.muzzleFlash = Math.max(0, sh.muzzleFlash - dt);

  if (sh.powerTimer > 0) {
    sh.powerTimer = Math.max(0, sh.powerTimer - dt);
    if (sh.powerTimer === 0) {
      sh.powerKind = "";
    } else if (sh.powerKind === "overdrive") {
      state.overclocked = true;
    }
  }

  // Fade warp vector trails
  if (sh.warpTrail && sh.warpTrail.length > 0) {
    for (var ti = sh.warpTrail.length - 1; ti >= 0; ti--) {
      sh.warpTrail[ti].life -= dt;
      if (sh.warpTrail[ti].life <= 0) sh.warpTrail.splice(ti, 1);
    }
  }

  // Resolve controls (explicit controls object or internal input state)
  var turn = 0;
  var thrust = false;
  var brake = false;
  var wantFire = false;
  var wantWarp = false;

  if (controls) {
    turn = Number(controls.turn) || 0;
    thrust = !!controls.thrust;
    brake = !!controls.brake;
    wantFire = !!controls.fire;
    wantWarp = !!controls.warp;
  } else {
    if (inp.left) turn -= 1;
    if (inp.right) turn += 1;
    thrust = !!inp.thrust;
    brake = !!inp.brake;
    wantFire = !!(inp.fire || inp.pointerPressed);
    wantWarp = !!inp.warp;
    inp.warp = false;

    // Smooth pointer aim when keyboard turn keys are idle
    if (turn === 0 && inp.pointerActive) {
      var pdx = inp.pointerX - sh.x;
      var pdy = inp.pointerY - sh.y;
      if (pdx * pdx + pdy * pdy > 16) {
        var desired = Math.atan2(pdy, pdx);
        var diff = _normAngle(desired - sh.angle);
        if (Math.abs(diff) < 0.03) {
          sh.angle = desired;
          turn = 0;
        } else {
          turn = Mechanics.clamp(diff * 4.0, -1, 1);
        }
      }
    }
  }

  turn = Mechanics.clamp(turn, -1, 1);
  sh.angle = _normAngle(sh.angle + turn * bal.turnRate * dt);
  sh.thrusting = thrust;
  sh.braking = brake && !thrust;

  // Newtonian thrust & deterministic thruster exhaust
  if (thrust) {
    sh.vx += Math.cos(sh.angle) * bal.thrustAccel * dt;
    sh.vy += Math.sin(sh.angle) * bal.thrustAccel * dt;

    sh._exhaustAcc = (sh._exhaustAcc || 0) + dt;
    if (sh._exhaustAcc >= 0.038 && state.particles) {
      sh._exhaustAcc = 0;
      if (state.particles.length >= bal.maxParticles) state.particles.shift();
      var rng = state.rng;
      var spread = rng
        ? (rng.next() - 0.5) * 0.55
        : Math.sin((state.time || 0) * 37) * 0.24;
      var exAng = sh.angle + Math.PI + spread;
      var exSpd = 68 + (rng ? rng.next() * 34 : 18);
      state.particles.push({
        x: Mechanics.wrapX(sh.x - Math.cos(sh.angle) * 8.5),
        y: Mechanics.wrapY(sh.y - Math.sin(sh.angle) * 8.5),
        vx: Math.cos(exAng) * exSpd + sh.vx * 0.20,
        vy: Math.sin(exAng) * exSpd + sh.vy * 0.20,
        size: 1.8,
        life: 0.20,
        maxLife: 0.20,
        colorKey: state.overclocked ? "brightGreen" : "brightCyan"
      });
    }
  }

  // Space drag + gentle retro-brake damping
  var dragPow = Math.pow(bal.dragPerFrame, dt * 60);
  sh.vx *= dragPow;
  sh.vy *= dragPow;

  if (brake) {
    var brakePow = Math.pow(0.90, dt * 60);
    sh.vx *= brakePow;
    sh.vy *= brakePow;
    if (sh.vx * sh.vx + sh.vy * sh.vy < 4) {
      sh.vx = 0;
      sh.vy = 0;
    }
  }

  var spd = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy);
  if (spd > bal.maxShipSpeed && spd > 0.001) {
    var inv = bal.maxShipSpeed / spd;
    sh.vx *= inv;
    sh.vy *= inv;
  }

  // Collision-Avoiding Directional Blink-Warp
  if (wantWarp && sh.warpCd <= 0) {
    _executeSafeWarp(state, sh);
  }

  // Toroidal integration
  sh.x = Mechanics.wrapX(sh.x + sh.vx * dt);
  sh.y = Mechanics.wrapY(sh.y + sh.vy * dt);

  // Weapon firing
  if (wantFire && sh.fireCd <= 0) {
    _fireShipWeapon(state, sh);
  }

  // Powerup pickups
  _stepPowerups(state, sh, dt);
}

function stepPlayerBullets(state, dt, callbacks) {
  if (!state || !state.bullets) return;
  callbacks = callbacks || {};
  var hitBoss = typeof callbacks.hitBoss === "function" ? callbacks.hitBoss : null;
  var hitHunters = typeof callbacks.hitHunters === "function" ? callbacks.hitHunters : null;
  var hitMines = typeof callbacks.hitMines === "function" ? callbacks.hitMines : null;
  var hitRocks = typeof callbacks.hitRocks === "function" ? callbacks.hitRocks : null;

  for (var i = state.bullets.length - 1; i >= 0; i--) {
    var b = state.bullets[i];
    b.life -= dt;
    if (b.life <= 0) {
      state.bullets.splice(i, 1);
      continue;
    }
    b.x = Mechanics.wrapX(b.x + b.vx * dt);
    b.y = Mechanics.wrapY(b.y + b.vy * dt);

    if (b.pierce && !b.hitIds) b.hitIds = {};
    var consumed = false;

    if (hitBoss && !(b.pierce && b.hitIds.__boss)) {
      var prevBossKeys = b.pierce ? Object.keys(b.hitIds).length : 0;
      var bossHit = hitBoss(b);
      if (bossHit) {
        if (!b.pierce || b.consumed) {
          consumed = true;
        } else if (Object.keys(b.hitIds).length === prevBossKeys) {
          b.hitIds.__boss = true;
        }
      }
    }

    if (!consumed && hitHunters) {
      var hunterHit = hitHunters(b);
      if (hunterHit && (!b.pierce || b.consumed)) {
        consumed = true;
      }
    }

    if (!consumed && hitMines) {
      var mineHit = hitMines(b);
      if (mineHit && (!b.pierce || b.consumed)) {
        consumed = true;
      }
    }

    if (!consumed && hitRocks) {
      var rockHit = hitRocks(b);
      if (rockHit && (!b.pierce || b.consumed)) {
        consumed = true;
      }
    }

    if (consumed || b.consumed) {
      state.bullets.splice(i, 1);
    }
  }
}

// =============================================================================
// SEAMLESS WRAP VECTOR RENDERING (DARK & LIGHT THEME SAFE)
// =============================================================================

function _renderWarpTrails(ctx, ox, oy, sh, pal) {
  if (!sh.warpTrail || sh.warpTrail.length === 0) return;
  var cyanCol = pal.isLight ? Mechanics.palColor(pal, "cyan") : Mechanics.palColor(pal, "brightCyan");
  var coreCol = pal.isLight ? Mechanics.palColor(pal, "brightFg") : Mechanics.palColor(pal, "brightFg");
  var aw = Mechanics.ARENA_W;
  var ah = Mechanics.ARENA_H;

  for (var i = 0; i < sh.warpTrail.length; i++) {
    var tr = sh.warpTrail[i];
    var frac = Mechanics.clamp(tr.life / tr.maxLife, 0, 1);
    var endX = tr.x1 + tr.dx;
    var endY = tr.y1 + tr.dy;

    var wrapXs = [0];
    if (endX < 0 || tr.x1 < 14) wrapXs.push(aw);
    if (endX > aw || tr.x1 > aw - 14) wrapXs.push(-aw);
    var wrapYs = [0];
    if (endY < 0 || tr.y1 < 14) wrapYs.push(ah);
    if (endY > ah || tr.y1 > ah - 14) wrapYs.push(-ah);

    for (var wx = 0; wx < wrapXs.length; wx++) {
      for (var wy = 0; wy < wrapYs.length; wy++) {
        var sx1 = ox + tr.x1 + wrapXs[wx];
        var sy1 = oy + tr.y1 + wrapYs[wy];
        var sx2 = sx1 + tr.dx;
        var sy2 = sy1 + tr.dy;

        // Outer cyan vector streak
        ctx.globalAlpha = frac * (pal.isLight ? 0.34 : 0.40);
        ctx.strokeStyle = cyanCol;
        ctx.lineWidth = 4.2 * frac + 0.8;
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Crisp inner laser core
        ctx.globalAlpha = frac * 0.90;
        ctx.strokeStyle = coreCol;
        ctx.lineWidth = Math.max(1.0, 1.8 * frac);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Fading departure chevron silhouette
        ctx.save();
        ctx.translate(sx1, sy1);
        ctx.rotate(tr.angle || 0);
        ctx.globalAlpha = frac * 0.50;
        ctx.strokeStyle = cyanCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5.5, -5);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-5.5, 5);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function _drawHexRing(ctx, radius, rot) {
  ctx.beginPath();
  for (var i = 0; i < 6; i++) {
    var a = rot + (i * Math.PI) / 3;
    var px = Math.cos(a) * radius;
    var py = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
}

function renderShip(ctx, ox, oy, state, pal) {
  if (!state || !state.ship || state.phase === "gameover") return;
  var sh = state.ship;
  var t = state.time || 0;
  var lv = Mechanics.clamp(sh.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);
  var pk = (sh.powerTimer > 0 && sh.powerKind) ? sh.powerKind : "";

  _renderWarpTrails(ctx, ox, oy, sh, pal);

  var cyanCol = pal.isLight ? Mechanics.palColor(pal, "cyan") : Mechanics.palColor(pal, "brightCyan");
  var shieldCol = pal.isLight ? Mechanics.palColor(pal, "green") : Mechanics.palColor(pal, "brightGreen");
  var flameOuter = pal.isLight ? Mechanics.palColor(pal, "orange") : Mechanics.palColor(pal, "brightYellow");
  var flameInner = pal.isLight ? Mechanics.palColor(pal, "accent") : Mechanics.palColor(pal, "brightFg");
  var accentCol = Mechanics.palColor(pal, "accent");
  var hullFill = Mechanics.palColor(pal, "bg");
  var hullStroke = pk === "rail"
    ? (pal.isLight ? Mechanics.palColor(pal, "magenta") : Mechanics.palColor(pal, "brightMagenta"))
    : pk === "spread"
      ? (pal.isLight ? Mechanics.palColor(pal, "yellow") : Mechanics.palColor(pal, "brightYellow"))
      : (pk === "overdrive" || state.overclocked)
        ? shieldCol
        : cyanCol;

  var aw = Mechanics.ARENA_W;
  var ah = Mechanics.ARENA_H;
  var margin = 18;
  var sWrapX = [0];
  if (sh.x < margin) sWrapX.push(aw);
  else if (sh.x > aw - margin) sWrapX.push(-aw);
  var sWrapY = [0];
  if (sh.y < margin) sWrapY.push(ah);
  else if (sh.y > ah - margin) sWrapY.push(-ah);

  for (var swx = 0; swx < sWrapX.length; swx++) {
    for (var swy = 0; swy < sWrapY.length; swy++) {
      var sx = ox + sh.x + sWrapX[swx];
      var sy = oy + sh.y + sWrapY[swy];

      ctx.save();
      ctx.translate(sx, sy);

      // Energy Shield hex + inner circle shimmer
      if (sh.shieldTimer > 0) {
        var warnFast = sh.shieldTimer < 2.2 ? 26 : 12;
        var sPulse = 0.55 + 0.35 * Math.sin(t * warnFast);
        ctx.globalAlpha = sPulse * 0.85;
        ctx.strokeStyle = shieldCol;
        ctx.lineWidth = 1.4;
        _drawHexRing(ctx, 13.8, t * 1.4);
        ctx.globalAlpha = sPulse * 0.42;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(0, 0, 11.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Invulnerability ring shimmer (ship remains visible, never vanishes)
      var shipAlpha = 1;
      if (sh.invuln > 0) {
        var invPulse = 0.50 + 0.38 * Math.sin(t * 26);
        ctx.globalAlpha = invPulse;
        ctx.strokeStyle = cyanCol;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
        ctx.stroke();
        shipAlpha = 0.62 + 0.32 * Math.sin(t * 28);
      }

      ctx.save();
      ctx.rotate(sh.angle);
      ctx.globalAlpha = shipAlpha;

      // Deterministic pulsing thruster flame (trig phase driven)
      if (sh.thrusting) {
        var flameLen = 12.2 + Math.sin(t * 52) * 2.8 + Math.cos(t * 83) * 1.4;
        var innerLen = 8.4 + Math.sin(t * 68 + 1.1) * 1.6;
        ctx.strokeStyle = flameOuter;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-5.5, -3.0);
        ctx.lineTo(-flameLen, 0);
        ctx.lineTo(-5.5, 3.0);
        ctx.stroke();

        ctx.strokeStyle = flameInner;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-5.0, -1.4);
        ctx.lineTo(-innerLen, 0);
        ctx.lineTo(-5.0, 1.4);
        ctx.stroke();

        if (lv >= 2) {
          var subLen = 7.8 + Math.sin(t * 60 + 2.0) * 1.4;
          ctx.strokeStyle = cyanCol;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(-6.2, -5.2);
          ctx.lineTo(-subLen - 2.2, -5.2);
          ctx.moveTo(-6.2, 5.2);
          ctx.lineTo(-subLen - 2.2, 5.2);
          ctx.stroke();
        }
      }

      // Subtle retro-brake forward vernier ticks
      if (sh.braking) {
        var brPulse = 0.45 + 0.40 * Math.abs(Math.sin(t * 34));
        ctx.globalAlpha = shipAlpha * brPulse;
        ctx.strokeStyle = flameOuter;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(6.5, -3.2);
        ctx.lineTo(10.0, -5.2);
        ctx.moveTo(6.5, 3.2);
        ctx.lineTo(10.0, 5.2);
        ctx.stroke();
        ctx.globalAlpha = shipAlpha;
      }

      // LV2+ Twin Parallel Cannon Pods & Outer Stabilizer Wingtips
      if (lv >= 2) {
        ctx.strokeStyle = hullStroke;
        ctx.fillStyle = hullFill;
        ctx.lineWidth = 1.4;
        // Left & right twin cannon rails
        ctx.beginPath();
        ctx.moveTo(5.8, -3.5);
        ctx.lineTo(-5.2, -3.5);
        ctx.lineTo(-7.8, -8.5);
        ctx.lineTo(-2.5, -6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(5.8, 3.5);
        ctx.lineTo(-5.2, 3.5);
        ctx.lineTo(-7.8, 8.5);
        ctx.lineTo(-2.5, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // LV3 Swept Tri-Vector Interceptor Winglets + Glowing Pips
      if (lv >= 3) {
        ctx.strokeStyle = accentCol;
        ctx.fillStyle = hullFill;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(2.0, -6.2);
        ctx.lineTo(-6.5, -10.5);
        ctx.lineTo(-9.0, -8.8);
        ctx.lineTo(-5.5, -6.0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(2.0, 6.2);
        ctx.lineTo(-6.5, 10.5);
        ctx.lineTo(-9.0, 8.8);
        ctx.lineTo(-5.5, 6.0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Primary Sleek Vector Delta Hull
      var noseX = lv >= 3 ? 12.0 : 10.2;
      ctx.strokeStyle = hullStroke;
      ctx.fillStyle = hullFill;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(noseX, 0);
      ctx.lineTo(-7.0, -6.5);
      ctx.lineTo(-4.0, 0);
      ctx.lineTo(-7.0, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp Cockpit Spine
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(noseX - 4.0, 0);
      ctx.lineTo(-1.8, 0);
      ctx.stroke();

      // Muzzle Flash flare
      if (sh.muzzleFlash > 0) {
        var mf = Mechanics.clamp(sh.muzzleFlash / 0.08, 0, 1);
        var mfCol = pk === "rail"
          ? Mechanics.palColor(pal, "brightMagenta")
          : Mechanics.palColor(pal, "brightFg");
        ctx.globalAlpha = shipAlpha * mf * 0.9;
        ctx.strokeStyle = mfCol;
        ctx.lineWidth = 1.4;
        if (lv === 2 && pk !== "rail") {
          ctx.beginPath();
          ctx.moveTo(6.5, -3.5);
          ctx.lineTo(6.5 + 4.5 * mf, -3.5);
          ctx.moveTo(6.5, 3.5);
          ctx.lineTo(6.5 + 4.5 * mf, 3.5);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(noseX + 0.5, 0);
          ctx.lineTo(noseX + 5.5 * mf, 0);
          ctx.stroke();
        }
      }

      ctx.restore();

      // Subtle Warp-Cooldown Pip (unrotated below ship)
      if (sh.warpCd > 0) {
        var readyRatio = Mechanics.clamp(1 - sh.warpCd / Mechanics.BALANCE.warpCooldown, 0, 1);
        var barW = 12;
        ctx.globalAlpha = pal.isLight ? 0.45 : 0.35;
        ctx.fillStyle = Mechanics.palColor(pal, "muted");
        ctx.fillRect(-6, 12, barW, 2);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = cyanCol;
        ctx.fillRect(-6, 12, Math.max(1, Math.round(barW * readyRatio)), 2);
      } else {
        var pipPulse = 0.45 + 0.40 * Math.sin(t * 5.0);
        ctx.globalAlpha = pipPulse;
        ctx.fillStyle = cyanCol;
        ctx.beginPath();
        ctx.moveTo(0, 11.2);
        ctx.lineTo(2.0, 13.0);
        ctx.lineTo(0, 14.8);
        ctx.lineTo(-2.0, 13.0);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

function renderBullets(ctx, ox, oy, state, pal) {
  if (!state || !state.bullets || state.bullets.length === 0) return;
  var aw = Mechanics.ARENA_W;
  var ah = Mechanics.ARENA_H;
  var coreCol = Mechanics.palColor(pal, "brightFg");

  for (var i = 0; i < state.bullets.length; i++) {
    var b = state.bullets[i];
    var isRail = b.kind === "rail" || !!b.pierce;
    var isHeavy = b.kind === "heavy";
    var len = b.len || (isRail ? 20 : 8.5);
    var margin = isRail ? len + 4 : 10;

    var ang = b.angle;
    if (ang === undefined || ang === null) {
      ang = Math.atan2(b.vy || 0, b.vx || 1);
    }

    var bColorKey = b.color || "brightCyan";
    if (pal.isLight) {
      if (bColorKey === "brightCyan") bColorKey = "cyan";
      else if (bColorKey === "brightMagenta") bColorKey = "magenta";
      else if (bColorKey === "brightYellow") bColorKey = "orange";
      else if (bColorKey === "brightGreen") bColorKey = "green";
    }
    var col = Mechanics.palColor(pal, bColorKey);

    var wrapXs = [0];
    if (b.x < margin) wrapXs.push(aw);
    else if (b.x > aw - margin) wrapXs.push(-aw);
    var wrapYs = [0];
    if (b.y < margin) wrapYs.push(ah);
    else if (b.y > ah - margin) wrapYs.push(-ah);

    for (var wx = 0; wx < wrapXs.length; wx++) {
      for (var wy = 0; wy < wrapYs.length; wy++) {
        ctx.save();
        ctx.translate(ox + b.x + wrapXs[wx], oy + b.y + wrapYs[wy]);
        ctx.rotate(ang);

        if (isRail) {
          // Piercing Rail Laser beam
          ctx.globalAlpha = pal.isLight ? 0.34 : 0.42;
          ctx.strokeStyle = col;
          ctx.lineWidth = 4.4;
          ctx.beginPath();
          ctx.moveTo(-len * 0.68, 0);
          ctx.lineTo(len * 0.36, 0);
          ctx.stroke();

          ctx.globalAlpha = 0.92;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-len * 0.65, 0);
          ctx.lineTo(len * 0.40, 0);
          ctx.stroke();

          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = coreCol;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(-len * 0.50, 0);
          ctx.lineTo(len * 0.42, 0);
          ctx.stroke();

          // Leading energy diamond
          ctx.fillStyle = coreCol;
          ctx.beginPath();
          ctx.moveTo(len * 0.48, 0);
          ctx.lineTo(len * 0.32, -2.1);
          ctx.lineTo(len * 0.22, 0);
          ctx.lineTo(len * 0.32, 2.1);
          ctx.closePath();
          ctx.fill();
        } else {
          // Tapered glowing vector bolt
          var hw = isHeavy ? 2.1 : 1.5;
          var head = len * 0.42;
          var tail = -len * 0.58;

          ctx.globalAlpha = pal.isLight ? 0.26 : 0.34;
          ctx.strokeStyle = col;
          ctx.lineWidth = isHeavy ? 3.8 : 3.0;
          ctx.beginPath();
          ctx.moveTo(tail, 0);
          ctx.lineTo(head, 0);
          ctx.stroke();

          ctx.globalAlpha = 0.96;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(head + 1.2, 0);
          ctx.lineTo(0, -hw);
          ctx.lineTo(tail, 0);
          ctx.lineTo(0, hw);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = coreCol;
          ctx.fillRect(Math.round(head - 1.5), -0.8, 2.2, 1.6);
        }

        ctx.restore();
      }
    }
  }
  ctx.globalAlpha = 1;
}
