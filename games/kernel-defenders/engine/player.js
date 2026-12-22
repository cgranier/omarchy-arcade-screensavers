.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL DEFENDERS — Player Ship, Controls, Dual-Layer Arsenal & Wingman Drone
// Pure theme-adaptive Canvas2D, deterministic logic.
// =============================================================================

var PLAYER_SPEED = Mechanics.BALANCE.playerSpeed;
var _bulletSeq = 1;

function ensureInput(state) {
  if (!state.input) {
    state.input = {
      left: false,
      right: false,
      fire: false,
      dash: false,
      leftLatch: false,
      rightLatch: false,
      pointerActive: false,
      pointerX: Mechanics.PLAY_W * 0.5,
      pointerY: Mechanics.SHIP_Y,
      pointerFire: false
    };
  }
  return state.input;
}

function createPlayerState() {
  return {
    x: Mechanics.PLAY_W * 0.5,
    y: Mechanics.SHIP_Y,
    w: 20,
    h: 12,
    vx: 0,
    bank: 0,
    lastDir: 1,
    fireCd: 0,
    invuln: 0.9,
    dashTimer: 0,
    dashCd: 0,
    dashTrail: [],
    weaponLv: 1,
    powerKind: "",
    powerTimer: 0,
    wingman: false,
    wingmanSide: 1,
    wingmanX: Mechanics.PLAY_W * 0.5 + 17,
    wingmanY: Mechanics.SHIP_Y + 3,
    muzzleFlash: 0,
    _trailAcc: 0
  };
}

function resetPlayer(state, keepProgress) {
  if (!state) return;
  var prevLv = (state.ship && keepProgress) ? Mechanics.clamp(state.ship.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV) : 1;
  var prevWingman = (state.ship && keepProgress) ? !!state.ship.wingman : false;

  var fresh = createPlayerState();
  fresh.weaponLv = prevLv;
  fresh.wingman = prevWingman;
  state.ship = fresh;
}

function setInput(state, name, active) {
  if (!state) return;
  var inp = ensureInput(state);
  var on = !!active;
  if (name === "left") {
    inp.left = on;
    if (on) {
      inp.leftLatch = true;
      inp.pointerActive = false;
    }
  } else if (name === "right") {
    inp.right = on;
    if (on) {
      inp.rightLatch = true;
      inp.pointerActive = false;
    }
  } else if (name === "primary" || name === "up" || name === "rotCW" || name === "fire") {
    inp.fire = on;
  } else if (name === "secondary" || name === "hold" || name === "dash") {
    if (on) inp.dash = true;
  }
}

function setPointer(state, normX, normY, active, pressed) {
  if (!state) return;
  var inp = ensureInput(state);
  if (active === false) {
    inp.pointerActive = false;
    inp.pointerFire = false;
    return;
  }
  var nx = Mechanics.clamp(Number(normX) || 0, 0, 1);
  var ny = Mechanics.clamp(Number(normY) || 0, 0, 1);
  inp.pointerActive = true;
  inp.pointerX = nx * Mechanics.PLAY_W;
  inp.pointerY = ny * Mechanics.WORLD_HEIGHT;
  if (pressed !== undefined) {
    inp.pointerFire = !!pressed;
  }
}

function clearInputs(state) {
  if (!state) return;
  var inp = ensureInput(state);
  inp.left = false;
  inp.right = false;
  inp.fire = false;
  inp.dash = false;
  inp.leftLatch = false;
  inp.rightLatch = false;
  inp.pointerActive = false;
  inp.pointerFire = false;
}

function pushBullet(state, x, y, vx, vy, opts) {
  if (!state || !state.bullets) return;
  opts = opts || {};
  if (state.bullets.length >= 72) state.bullets.shift();
  var pierce = !!opts.pierce;
  state.bullets.push({
    id: _bulletSeq++,
    x: x,
    y: y,
    vx: vx,
    vy: vy,
    w: opts.w || (pierce ? 3 : 2),
    h: opts.h || (pierce ? 16 : 9),
    dmg: opts.dmg !== undefined ? opts.dmg : 1,
    pierce: pierce,
    hitIds: pierce ? {} : null,
    color: opts.color || "accent",
    kind: opts.kind || "pulse",
    overclocked: !!state.overclocked
  });
}

function fireShipWeapon(state) {
  var sh = state.ship;
  if (!sh || sh.fireCd > 0) return;

  var lv = Mechanics.clamp(sh.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);
  var pk = sh.powerTimer > 0 ? sh.powerKind : "";
  var baseCd = 0.17;
  var sfxName = "jump";

  if (pk === "spread") {
    baseCd = lv >= 3 ? 0.165 : 0.175;
    if (lv <= 1) {
      pushBullet(state, sh.x,     sh.y - 9,  0,   -330, { dmg: 1, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x - 4, sh.y - 7, -58,  -312, { dmg: 1, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x + 4, sh.y - 7,  58,  -312, { dmg: 1, color: "brightCyan", kind: "spread", w: 3, h: 8 });
    } else {
      var spDmg = lv >= 3 ? 1.15 : 1;
      pushBullet(state, sh.x,     sh.y - 9,   0,  -338, { dmg: spDmg, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x - 4, sh.y - 7,  -52, -320, { dmg: spDmg, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x + 4, sh.y - 7,   52, -320, { dmg: spDmg, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x - 7, sh.y - 5, -104, -296, { dmg: spDmg, color: "brightCyan", kind: "spread", w: 3, h: 8 });
      pushBullet(state, sh.x + 7, sh.y - 5,  104, -296, { dmg: spDmg, color: "brightCyan", kind: "spread", w: 3, h: 8 });
    }
  } else if (pk === "laser") {
    baseCd = 0.21;
    sfxName = "rotate";
    var laserDmg = 1.5 + 0.25 * lv;
    pushBullet(state, sh.x, sh.y - 11, 0, -430, {
      dmg: laserDmg,
      pierce: true,
      color: "brightMagenta",
      kind: "laser",
      w: lv >= 3 ? 4 : 3,
      h: 18
    });
  } else if (pk === "rapid") {
    var rapidBase = lv === 1 ? 0.17 : (lv === 2 ? 0.16 : 0.155);
    baseCd = rapidBase * 0.62;
    var rDmg = lv >= 3 ? 1.15 : 1;
    pushBullet(state, sh.x - 5, sh.y - 8, 0, -378, { dmg: rDmg, color: "brightYellow", kind: "rapid", w: 2, h: 10 });
    pushBullet(state, sh.x + 5, sh.y - 8, 0, -378, { dmg: rDmg, color: "brightYellow", kind: "rapid", w: 2, h: 10 });
  } else {
    // Permanent Weapon Tiers LV1..LV3
    if (lv <= 1) {
      baseCd = 0.17;
      pushBullet(state, sh.x, sh.y - 9, 0, -342, { dmg: 1, color: "accent", kind: "pulse", w: 2, h: 9 });
    } else if (lv === 2) {
      baseCd = 0.16;
      pushBullet(state, sh.x - 5, sh.y - 8, 0, -352, { dmg: 1, color: "accent", kind: "twin", w: 2, h: 9 });
      pushBullet(state, sh.x + 5, sh.y - 8, 0, -352, { dmg: 1, color: "accent", kind: "twin", w: 2, h: 9 });
    } else {
      baseCd = 0.16;
      pushBullet(state, sh.x,     sh.y - 10,  0,  -368, { dmg: 1.35, color: "brightCyan", kind: "heavy", w: 3, h: 11 });
      pushBullet(state, sh.x - 7, sh.y - 6,  -36, -345, { dmg: 0.85, color: "accent",     kind: "wing",  w: 2, h: 8 });
      pushBullet(state, sh.x + 7, sh.y - 6,   36, -345, { dmg: 0.85, color: "accent",     kind: "wing",  w: 2, h: 8 });
    }
  }

  // Synchronized Daemon Wingman Drone support bolt!
  if (sh.wingman) {
    var wx = sh.wingmanX !== undefined ? sh.wingmanX : (sh.x + (sh.wingmanSide || 1) * 17);
    var wy = sh.wingmanY !== undefined ? sh.wingmanY : (sh.y + 3);
    var wmColor = pk === "laser" ? "brightMagenta" : (pk === "spread" ? "brightCyan" : (pk === "rapid" ? "brightYellow" : "accent"));
    pushBullet(state, wx, wy - 6, 0, -350, {
      dmg: 1,
      pierce: pk === "laser",
      color: wmColor,
      kind: "wingman",
      w: 2,
      h: pk === "laser" ? 12 : 7
    });
  }

  if (state.overclocked) {
    baseCd *= 0.82;
  }

  sh.fireCd = baseCd;
  sh.muzzleFlash = 0.065;
  Mechanics.emitSfx(state, sfxName);
}

function recordDashGhost(sh) {
  if (!sh.dashTrail) sh.dashTrail = [];
  if (sh.dashTrail.length >= 5) sh.dashTrail.shift();
  sh.dashTrail.push({
    x: sh.x,
    y: sh.y,
    bank: sh.bank,
    life: 0.18,
    maxLife: 0.18
  });
}

function stepPowerups(state, dt, onRepair) {
  if (!state.powerups || state.powerups.length === 0) return;
  var sh = state.ship;
  var wx = sh.wingmanX !== undefined ? sh.wingmanX : (sh.x + (sh.wingmanSide || 1) * 17);
  var wy = sh.wingmanY !== undefined ? sh.wingmanY : (sh.y + 3);

  for (var i = state.powerups.length - 1; i >= 0; i--) {
    var pu = state.powerups[i];
    pu.y += (pu.vy || 66) * dt;
    if (pu.y > Mechanics.PLAY_BOTTOM + 6) {
      state.powerups.splice(i, 1);
      continue;
    }

    var hitShip = Math.abs(pu.x - sh.x) < 16 && Math.abs(pu.y - sh.y) < 13;
    var hitWingman = sh.wingman && Math.abs(pu.x - wx) < 11 && Math.abs(pu.y - wy) < 10;
    if (!hitShip && !hitWingman) continue;

    var col = pu.color || "brightCyan";
    var popupText = pu.label || ("+" + String(pu.kind || "POWER").toUpperCase());

    if (pu.kind === "upgrade") {
      if ((sh.weaponLv || 1) < Mechanics.MAX_WEAPON_LV) {
        sh.weaponLv = (sh.weaponLv || 1) + 1;
        state.score += 300;
        popupText = "KERNEL LV" + sh.weaponLv + "!";
      } else {
        state.score += 400;
        popupText = "MAX LV +400!";
      }
    } else if (pu.kind === "wingman") {
      if (!sh.wingman) {
        sh.wingman = true;
        sh.wingmanSide = sh.x > Mechanics.PLAY_W - 44 ? -1 : 1;
        sh.wingmanX = sh.x + sh.wingmanSide * 17;
        sh.wingmanY = sh.y + 3;
        state.score += 250;
        popupText = pu.label || "+daemon WINGMAN";
      } else {
        state.score += 350;
        popupText = "WINGMAN SYNC +350!";
      }
    } else if (pu.kind === "repair") {
      if (typeof onRepair === "function") onRepair(state, pu);
      state.score += 250;
      popupText = pu.label || "+btop SHIELDS!";
    } else {
      // spread | laser | rapid
      sh.powerKind = pu.kind;
      sh.powerTimer = Mechanics.BALANCE.powerDuration;
      state.score += 250;
    }

    Mechanics.spawnShockwave(state, sh.x, sh.y, 40, col);
    Mechanics.spawnBurst(state, pu.x, pu.y, col, 10);
    Mechanics.spawnPopup(state, sh.x, sh.y - 16, popupText, col);
    Mechanics.emitSfx(state, "levelup");
    state.powerups.splice(i, 1);
  }
}

function stepPlayer(state, dt, controls, callbacks) {
  if (!state || !state.ship || state.phase === "gameover") return;
  var sh = state.ship;
  var inp = ensureInput(state);

  if (sh.fireCd > 0) sh.fireCd = Math.max(0, sh.fireCd - dt);
  if (sh.invuln > 0) sh.invuln = Math.max(0, sh.invuln - dt);
  if (sh.dashTimer > 0) sh.dashTimer = Math.max(0, sh.dashTimer - dt);
  if (sh.dashCd > 0) sh.dashCd = Math.max(0, sh.dashCd - dt);
  if (sh.muzzleFlash > 0) sh.muzzleFlash = Math.max(0, sh.muzzleFlash - dt);
  if (sh.powerTimer > 0) {
    sh.powerTimer = Math.max(0, sh.powerTimer - dt);
    if (sh.powerTimer === 0) sh.powerKind = "";
  }

  // Resolve controls (supports explicit { moveDir, wantFire, wantDash } or internal input state)
  var moveDir = 0;
  var wantFire = false;
  var wantDash = false;
  var onRepair = null;

  if (typeof callbacks === "function") {
    onRepair = callbacks;
  } else if (callbacks && typeof callbacks.onRepair === "function") {
    onRepair = callbacks.onRepair;
  } else if (controls && typeof controls.onRepair === "function") {
    onRepair = controls.onRepair;
  }

  if (controls) {
    if (controls.moveDir !== undefined) moveDir = controls.moveDir;
    else if (controls.move !== undefined) moveDir = controls.move;
    wantFire = !!(controls.wantFire !== undefined ? controls.wantFire : controls.fire);
    wantDash = !!(controls.wantDash !== undefined ? controls.wantDash : controls.dash);

    // Smooth speed-capped horizontal pointer steering in manual mode when keyboard is idle
    if (state.manualMode && Math.abs(moveDir) < 0.01 && inp.pointerActive) {
      var pdx = inp.pointerX - sh.x;
      if (Math.abs(pdx) > 1.5) {
        moveDir = Mechanics.clamp(pdx / 14, -1, 1);
      }
    }
    if (state.manualMode && inp.pointerFire) {
      wantFire = true;
    }
  } else {
    if (inp.left || inp.leftLatch) moveDir -= 1;
    if (inp.right || inp.rightLatch) moveDir += 1;
    inp.leftLatch = false;
    inp.rightLatch = false;
    if (moveDir === 0 && inp.pointerActive) {
      var diff = inp.pointerX - sh.x;
      if (Math.abs(diff) > 1.5) {
        moveDir = Mechanics.clamp(diff / 14, -1, 1);
      }
    }
    wantFire = !!(inp.fire || inp.pointerFire);
    wantDash = !!inp.dash;
    inp.dash = false;
  }

  moveDir = Mechanics.clamp(moveDir, -1, 1);
  if (Math.abs(moveDir) > 0.05) {
    sh.lastDir = moveDir > 0 ? 1 : -1;
  }

  // Barrel-Roll Dash
  if (wantDash && sh.dashCd <= 0) {
    var dashDir = Math.abs(moveDir) > 0.05 ? (moveDir > 0 ? 1 : -1) : (sh.lastDir || 1);
    sh.lastDir = dashDir;
    sh.dashTimer = Mechanics.BALANCE.dashDuration;
    sh.dashCd = Mechanics.BALANCE.dashCooldown;
    sh.invuln = Math.max(sh.invuln, Mechanics.BALANCE.dashInvuln);
    sh.vx = dashDir * Mechanics.BALANCE.dashSpeed;
    sh._trailAcc = 0;
    recordDashGhost(sh);
    Mechanics.spawnBurst(state, sh.x, sh.y, "brightCyan", 8);
    Mechanics.emitSfx(state, "dash");
  }

  // Horizontal physics & dash phantom trail
  if (sh.dashTimer > 0) {
    sh._trailAcc = (sh._trailAcc || 0) + dt;
    if (sh._trailAcc >= 0.032) {
      sh._trailAcc -= 0.032;
      recordDashGhost(sh);
    }
  } else {
    var targetVx = moveDir * PLAYER_SPEED;
    sh.vx += (targetVx - sh.vx) * Math.min(1, 20 * dt);
    if (Math.abs(moveDir) < 0.01 && Math.abs(sh.vx) < 2) sh.vx = 0;
  }

  sh.x = Mechanics.clamp(sh.x + sh.vx * dt, 18, Mechanics.PLAY_W - 18);
  sh.y = Mechanics.SHIP_Y;

  // Smooth banking tilt (-1..1)
  var targetBank = Mechanics.clamp(sh.vx / PLAYER_SPEED, -1, 1);
  sh.bank += (targetBank - sh.bank) * Math.min(1, 14 * dt);
  if (Math.abs(sh.bank) < 0.01 && Math.abs(targetBank) < 0.01) sh.bank = 0;

  // Fade dash afterimages
  if (sh.dashTrail && sh.dashTrail.length > 0) {
    for (var ti = sh.dashTrail.length - 1; ti >= 0; ti--) {
      sh.dashTrail[ti].life -= dt;
      if (sh.dashTrail[ti].life <= 0) sh.dashTrail.splice(ti, 1);
    }
  }

  // Orbiting Daemon Wingman Drone position (flips smoothly away from walls)
  if (sh.x > Mechanics.PLAY_W - 42) sh.wingmanSide = -1;
  else if (sh.x < 42) sh.wingmanSide = 1;
  else if (!sh.wingmanSide) sh.wingmanSide = 1;

  var targetWx = sh.x + sh.wingmanSide * 17;
  var targetWy = sh.y + 3 + Math.sin((state.time || 0) * 6.5) * 1.8;
  if (sh.wingmanX === undefined) sh.wingmanX = targetWx;
  if (sh.wingmanY === undefined) sh.wingmanY = targetWy;
  sh.wingmanX += (targetWx - sh.wingmanX) * Math.min(1, 12 * dt);
  sh.wingmanY += (targetWy - sh.wingmanY) * Math.min(1, 12 * dt);

  if (wantFire) {
    fireShipWeapon(state);
  }

  stepPowerups(state, dt, onRepair);
}

function stepPlayerBullets(state, dt, callbacks) {
  if (!state || !state.bullets) return;
  callbacks = callbacks || {};
  var hitBoss = typeof callbacks.hitBoss === "function" ? callbacks.hitBoss : null;
  var hitInvaders = typeof callbacks.hitInvaders === "function" ? callbacks.hitInvaders : null;

  for (var i = state.bullets.length - 1; i >= 0; i--) {
    var bl = state.bullets[i];
    bl.x += bl.vx * dt;
    bl.y += bl.vy * dt;

    if (bl.y < Mechanics.PLAY_TOP - 8 || bl.y > Mechanics.PLAY_BOTTOM + 8 ||
        bl.x < -10 || bl.x > Mechanics.PLAY_W + 10) {
      state.bullets.splice(i, 1);
      continue;
    }

    if (bl.pierce && !bl.hitIds) bl.hitIds = {};
    var consumed = false;

    if (hitBoss && !(bl.pierce && bl.hitIds.__boss)) {
      var prevKeyCount = bl.pierce ? Object.keys(bl.hitIds).length : 0;
      var bossHit = hitBoss(bl);
      if (bossHit) {
        if (!bl.pierce || bl.consumed) {
          consumed = true;
        } else if (Object.keys(bl.hitIds).length === prevKeyCount) {
          bl.hitIds.__boss = true;
        }
      }
    }

    if (!consumed && hitInvaders) {
      var invHit = hitInvaders(bl);
      if (invHit && (!bl.pierce || bl.consumed)) {
        consumed = true;
      }
    }

    if (consumed || bl.consumed) {
      state.bullets.splice(i, 1);
    }
  }
}

// =============================================================================
// CRISP PIXEL-ART SHIP & BULLET RENDERERS
// =============================================================================

function drawDeltaSilhouette(ctx, cx, cy, bank) {
  var lean = bank * 2.2;
  var leftW = 10 - bank * 2.0;
  var rightW = 10 + bank * 2.0;
  ctx.beginPath();
  ctx.moveTo(cx + lean, cy - 8);
  ctx.lineTo(cx + rightW * 0.48, cy - 2);
  ctx.lineTo(cx + rightW, cy + 3);
  ctx.lineTo(cx + rightW - 1.5, cy + 5);
  ctx.lineTo(cx + 3.5, cy + 4);
  ctx.lineTo(cx, cy + 5.5);
  ctx.lineTo(cx - 3.5, cy + 4);
  ctx.lineTo(cx - leftW + 1.5, cy + 5);
  ctx.lineTo(cx - leftW, cy + 3);
  ctx.lineTo(cx - leftW * 0.48, cy - 2);
  ctx.closePath();
}

function renderPlayerShip(ctx, ox, shakeY, state, pal) {
  if (!state || !state.ship || state.phase === "gameover") return;
  var sh = state.ship;
  var t = state.time || 0;
  var sx = Math.round(ox + sh.x);
  var sy = Math.round(sh.y + shakeY);
  var bank = sh.bank || 0;
  var lv = Mechanics.clamp(sh.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);
  var pk = sh.powerTimer > 0 ? sh.powerKind : "";
  var trimCol = pal.isLight ? Mechanics.palColor(pal, "fg") : Mechanics.palColor(pal, "darkerBg");
  var shieldCol = pal.isLight ? Mechanics.palColor(pal, "cyan") : Mechanics.palColor(pal, "brightCyan");
  var powerCol = pk === "spread" ? Mechanics.palColor(pal, "brightCyan")
               : pk === "laser"  ? Mechanics.palColor(pal, "brightMagenta")
               : pk === "rapid"  ? Mechanics.palColor(pal, "brightYellow")
               : Mechanics.palColor(pal, "cyan");

  // 1. Barrel-Roll Dash cyan phantom afterimages
  if (sh.dashTrail && sh.dashTrail.length > 0) {
    for (var ti = 0; ti < sh.dashTrail.length; ti++) {
      var tr = sh.dashTrail[ti];
      var frac = Mechanics.clamp(tr.life / tr.maxLife, 0, 1);
      ctx.globalAlpha = frac * (pal.isLight ? 0.36 : 0.46);
      ctx.fillStyle = shieldCol;
      drawDeltaSilhouette(ctx, Math.round(ox + tr.x), Math.round(tr.y + shakeY), tr.bank || 0);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 2. Overclock Surge aura ring
  if (state.overclocked) {
    var ocPulse = 0.32 + 0.28 * Math.sin(t * 16);
    var ocCol = Mechanics.palColor(pal, "brightGreen");
    ctx.globalAlpha = ocPulse;
    ctx.strokeStyle = ocCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx, sy, 15 + Math.sin(t * 10) * 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating corner ticks
    var ang0 = t * 4.5;
    ctx.globalAlpha = ocPulse + 0.22;
    for (var oc = 0; oc < 4; oc++) {
      var a = ang0 + oc * (Math.PI * 0.5);
      var rx = Math.round(sx + Math.cos(a) * 16);
      var ry = Math.round(sy + Math.sin(a) * 16);
      ctx.fillStyle = ocCol;
      ctx.fillRect(rx - 1, ry - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // 3. Translucent invulnerability hex + arc shield shimmer
  if (sh.invuln > 0) {
    var shPulse = 0.44 + 0.36 * Math.sin(t * 26);
    ctx.globalAlpha = shPulse * 0.22;
    ctx.fillStyle = shieldCol;
    ctx.beginPath();
    ctx.arc(sx, sy, 13.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = shPulse;
    ctx.strokeStyle = shieldCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var hi = 0; hi < 6; hi++) {
      var ha = (Math.PI / 3) * hi + t * 2.2;
      var hx = sx + Math.cos(ha) * 14;
      var hy = sy + Math.sin(ha) * 14;
      if (hi === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 4. Orbiting Daemon Wingman mini-fighter
  if (sh.wingman) {
    var wx = Math.round(ox + (sh.wingmanX !== undefined ? sh.wingmanX : (sh.x + (sh.wingmanSide || 1) * 17)));
    var wy = Math.round((sh.wingmanY !== undefined ? sh.wingmanY : (sh.y + 3)) + shakeY);

    // Subtle neural link beam to mothership
    ctx.globalAlpha = 0.20 + 0.12 * Math.sin(t * 14);
    ctx.strokeStyle = Mechanics.palColor(pal, "accent");
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + (sh.wingmanSide || 1) * 7, sy + 2);
    ctx.lineTo(wx, wy + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Mini thruster
    var wtLen = 2 + (Math.floor(t * 22) % 2);
    ctx.fillStyle = Mechanics.palColor(pal, "brightYellow");
    ctx.fillRect(wx - 1, wy + 3, 2, wtLen);

    // Mini delta hull
    ctx.fillStyle = Mechanics.palColor(pal, "accent");
    ctx.beginPath();
    ctx.moveTo(wx, wy - 5);
    ctx.lineTo(wx + 4.5, wy + 2);
    ctx.lineTo(wx + 2, wy + 3);
    ctx.lineTo(wx - 2, wy + 3);
    ctx.lineTo(wx - 4.5, wy + 2);
    ctx.closePath();
    ctx.fill();

    // Crisp outline on light theme
    if (pal.isLight) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Sensor core + nose barrel
    ctx.fillStyle = shieldCol;
    ctx.fillRect(wx - 1, wy - 2, 2, 2);
    ctx.fillStyle = Mechanics.palColor(pal, "brightFg");
    ctx.fillRect(wx, wy - 6, 1, 2);

    if (sh.muzzleFlash > 0) {
      ctx.globalAlpha = sh.muzzleFlash / 0.065;
      ctx.fillStyle = powerCol;
      ctx.fillRect(wx - 1, wy - 8, 2, 2);
      ctx.globalAlpha = 1;
    }
  }

  // 5. Dual Pulsing Thrusters (behind hull)
  var flame1 = 3 + Math.round(1.5 + 1.5 * Math.sin(t * 34));
  var flame2 = 3 + Math.round(1.5 + 1.5 * Math.cos(t * 29));
  var dashBoost = sh.dashTimer > 0 ? 3 : 0;
  var outerFlameCol = sh.dashTimer > 0 ? shieldCol : (state.overclocked ? Mechanics.palColor(pal, "brightGreen") : Mechanics.palColor(pal, "brightYellow"));
  var leftTx = sx - 5 + Math.round(bank * 0.8);
  var rightTx = sx + 3 + Math.round(bank * 0.8);

  ctx.fillStyle = outerFlameCol;
  ctx.fillRect(leftTx,  sy + 4, 2, flame1 + dashBoost);
  ctx.fillRect(rightTx, sy + 4, 2, flame2 + dashBoost);
  ctx.fillStyle = Mechanics.palColor(pal, "brightFg");
  ctx.fillRect(leftTx,  sy + 4, 1, Math.max(1, flame1 - 2));
  ctx.fillRect(rightTx + 1, sy + 4, 1, Math.max(1, flame2 - 2));

  // 6. Wing-mounted weapon pods (grow visually at LV2 and LV3!)
  var lean = Math.round(bank * 2.0);
  var podCol = pk ? powerCol : Mechanics.palColor(pal, "brightYellow");
  if (lv >= 2) {
    // LV2 twin inboard blasters
    ctx.fillStyle = trimCol;
    ctx.fillRect(sx - 6, sy - 5, 2, 6);
    ctx.fillRect(sx + 4, sy - 5, 2, 6);
    ctx.fillStyle = podCol;
    ctx.fillRect(sx - 6, sy - 6, 2, 2);
    ctx.fillRect(sx + 4, sy - 6, 2, 2);
  }
  if (lv >= 3) {
    // LV3 outer wing cannon pods + reinforced nose rail
    ctx.fillStyle = Mechanics.palColor(pal, "accent");
    ctx.fillRect(sx - 10, sy - 2, 2, 6);
    ctx.fillRect(sx + 8,  sy - 2, 2, 6);
    ctx.fillStyle = podCol;
    ctx.fillRect(sx - 10, sy - 4, 2, 2);
    ctx.fillRect(sx + 8,  sy - 4, 2, 2);
    ctx.fillStyle = shieldCol;
    ctx.fillRect(sx - 1 + lean, sy - 10, 2, 3);
  }

  // 7. Sleek Banking Delta-Wing Omarchy Defender Hull
  var hullCol = sh.dashTimer > 0 ? shieldCol : Mechanics.palColor(pal, "accent");
  ctx.fillStyle = hullCol;
  drawDeltaSilhouette(ctx, sx, sy, bank);
  ctx.fill();

  // Crisp contrast contour on light theme
  if (pal.isLight) {
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Fuselage armor spine & wingtip power stripes
  ctx.fillStyle = pal.isLight ? Mechanics.palColor(pal, "lightBg") : Mechanics.palColor(pal, "brightFg");
  ctx.globalAlpha = pal.isLight ? 0.55 : 0.30;
  ctx.fillRect(sx - 2 + lean, sy - 5, 4, 8);
  ctx.globalAlpha = 1;

  // Active overdrive wing accents
  ctx.fillStyle = powerCol;
  ctx.fillRect(sx - 8, sy + 1, 2, 3);
  ctx.fillRect(sx + 6, sy + 1, 2, 3);

  // Nose barrel (LV1/LV2)
  if (lv < 3) {
    ctx.fillStyle = Mechanics.palColor(pal, "brightFg");
    ctx.fillRect(sx - 1 + lean, sy - 9, 2, 2);
  }

  // Canopy visor + specular highlight
  ctx.fillStyle = trimCol;
  ctx.fillRect(sx - 2 + lean, sy - 4, 4, 5);
  ctx.fillStyle = sh.dashTimer > 0 ? Mechanics.palColor(pal, "brightFg") : shieldCol;
  ctx.fillRect(sx - 1 + lean, sy - 3, 2, 3);
  ctx.fillStyle = Mechanics.palColor(pal, "brightFg");
  ctx.fillRect(sx - 1 + lean, sy - 3, 1, 1);

  // 8. Muzzle Flash
  if (sh.muzzleFlash > 0) {
    var mf = sh.muzzleFlash / 0.065;
    var mfCol = pk ? powerCol : Mechanics.palColor(pal, "brightFg");
    ctx.globalAlpha = mf;
    ctx.fillStyle = mfCol;
    if (pk === "rapid" || (pk === "" && lv === 2)) {
      ctx.fillRect(sx - 6, sy - 10, 2, 3);
      ctx.fillRect(sx + 4, sy - 10, 2, 3);
    } else {
      ctx.fillRect(sx - 2 + lean, sy - 11, 4, 2);
      ctx.fillRect(sx - 1 + lean, sy - 13, 2, 5);
    }
    ctx.globalAlpha = 1;
  }

  // 9. Tiny Dash Cooldown Bar beneath ship while recharging
  if (sh.dashCd > 0) {
    var barW = 16;
    var bx = sx - 8;
    var by = sy + 10;
    var readyFrac = Mechanics.clamp(1 - sh.dashCd / Mechanics.BALANCE.dashCooldown, 0, 1);
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = Mechanics.palColor(pal, "darkerBg");
    ctx.fillRect(bx, by, barW, 2);
    ctx.fillStyle = shieldCol;
    ctx.fillRect(bx, by, Math.round(barW * readyFrac), 2);
    ctx.globalAlpha = 1;
  }
}

function renderPlayerBullets(ctx, ox, shakeY, state, pal) {
  if (!state || !state.bullets || state.bullets.length === 0) return;
  var coreCol = Mechanics.palColor(pal, "brightFg");
  var ocCol = Mechanics.palColor(pal, "brightGreen");

  for (var i = 0; i < state.bullets.length; i++) {
    var bl = state.bullets[i];
    var bx = Math.round(ox + bl.x);
    var by = Math.round(bl.y + shakeY);
    var col = Mechanics.palColor(pal, bl.color || "accent");

    if (bl.kind === "laser" || bl.pierce) {
      // Piercing tapered laser beam with glow trail
      ctx.globalAlpha = pal.isLight ? 0.28 : 0.32;
      ctx.fillStyle = bl.overclocked ? ocCol : col;
      ctx.fillRect(bx - 3, by - 8, 6, 22);

      ctx.globalAlpha = 0.92;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx, by - 11);
      ctx.lineTo(bx + 2, by - 6);
      ctx.lineTo(bx + 1.5, by + 10);
      ctx.lineTo(bx, by + 13);
      ctx.lineTo(bx - 1.5, by + 10);
      ctx.lineTo(bx - 2, by - 6);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 9, 1, 16);
    } else if (bl.kind === "spread") {
      // Crisp plasma bolt angled along trajectory
      if (bl.overclocked) {
        ctx.globalAlpha = pal.isLight ? 0.28 : 0.34;
        ctx.fillStyle = ocCol;
        ctx.fillRect(bx - 3, by - 5, 6, 10);
        ctx.globalAlpha = 1;
      }
      var tilt = Mechanics.clamp(bl.vx / 220, -0.5, 0.5) * 3;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx + tilt, by - 5);
      ctx.lineTo(bx + 2.2, by);
      ctx.lineTo(bx - tilt, by + 4.5);
      ctx.lineTo(bx - 2.2, by);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 2, 1.5, 3);
    } else if (bl.kind === "rapid") {
      // High-cadence brightYellow tracer
      if (bl.overclocked) {
        ctx.globalAlpha = pal.isLight ? 0.25 : 0.32;
        ctx.fillStyle = ocCol;
        ctx.fillRect(bx - 2, by - 6, 4, 12);
      }
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1, by + 2, 2, 5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1, by - 6, 2, 9);
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 6, 1, 4);
    } else if (bl.kind === "heavy") {
      // LV3 center heavy plasma lance
      if (bl.overclocked) {
        ctx.globalAlpha = pal.isLight ? 0.28 : 0.35;
        ctx.fillStyle = ocCol;
        ctx.fillRect(bx - 3, by - 8, 6, 15);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1.5, by - 7, 3, 12);
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 6, 1, 9);
    } else if (bl.kind === "wingman") {
      // Daemon Wingman support bolt
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1, by - 4, 2, 7);
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 4, 1, 3);
    } else {
      // Standard / twin / wing plasma pulse bolt
      if (bl.overclocked) {
        ctx.globalAlpha = pal.isLight ? 0.26 : 0.32;
        ctx.fillStyle = ocCol;
        ctx.fillRect(bx - 2.5, by - 6, 5, 12);
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1, by + 2, 2, 3);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.fillRect(bx - 1, by - 5, 2, 8);
      ctx.fillStyle = coreCol;
      ctx.fillRect(bx - 0.5, by - 5, 1, 4);
    }
  }
  ctx.globalAlpha = 1;
}
