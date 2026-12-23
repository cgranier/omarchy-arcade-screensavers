.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// KERNEL FLIGHT 2.0 — Player Jet, Flight Controls, Vulcan Tiers & Auto-Lock
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ellipse/roundRect,
// deterministic logic without non-seeded randomness).
// =============================================================================

var VULCAN_SPEED_Z = 17.5;
var MISSILE_SPEED_Z = 13.5;
var MISSILE_DAMAGE = 2.6;
var MISSILE_COOLDOWN = 0.55;
var MAX_MISSILES = 6;
var RETICLE_Z = 4.6;
var LOCK_RADIUS = 0.28;
var LOCK_STICKY_RADIUS = 0.54;
var LOCK_MIN_Z = 2.2;
var LOCK_MAX_Z = 11.5;

function _nextProjId(state) {
  if (!state) return 1;
  state._projSeq = (state._projSeq || 0) + 1;
  return state._projSeq;
}

function ensureInput(state) {
  if (!state.input) {
    state.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      fire: false,
      boost: false,
      boostLatch: false,
      pointerActive: false,
      pointerX: 0,
      pointerY: 0.10,
      pointerPressed: false
    };
  }
  return state.input;
}

function createJetState() {
  return {
    x: 0,
    y: 0.10,
    vx: 0,
    vy: 0,
    roll: 0,
    pitch: 0,
    barrelTimer: 0,
    barrelCd: 0,
    boostTimer: 0,
    fireCd: 0,
    invuln: 0.9,
    weaponLv: 1,
    missiles: 3,
    missileCd: 0,
    locks: [],
    muzzleFlash: 0,
    barrelDir: 1,
    afterimage: [],
    _trailAcc: 0
  };
}

function resetJet(state, keepProgress) {
  if (!state) return;
  var prevLv = (keepProgress && state.jet)
    ? Mechanics.clamp(state.jet.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV)
    : 1;
  var prevMissiles = (keepProgress && state.jet)
    ? Mechanics.clamp(state.jet.missiles !== undefined ? state.jet.missiles : 3, 0, MAX_MISSILES)
    : 3;

  var jet = createJetState();
  jet.weaponLv = prevLv;
  jet.missiles = prevMissiles;
  state.jet = jet;
  state._projSeq = 0;

  if (!state.bolts) state.bolts = [];
  ensureInput(state);
}

function setInput(state, name, active) {
  if (!state) return;
  var inp = ensureInput(state);
  var on = !!active;

  if (name === "left") {
    inp.left = on;
  } else if (name === "right") {
    inp.right = on;
  } else if (name === "up" || name === "rotCW") {
    inp.up = on;
  } else if (name === "down") {
    inp.down = on;
  } else if (name === "primary") {
    inp.fire = on;
  } else if (name === "secondary" || name === "hold") {
    if (on) {
      inp.boost = true;
      inp.boostLatch = true;
    } else {
      inp.boost = false;
    }
  } else if (name === "invertY" && on) {
    state.invertY = !state.invertY;
    Mechanics.spawnPopup(
      state,
      0,
      -34,
      state.invertY ? "PITCH: INVERTED" : "PITCH: NORMAL",
      "brightCyan"
    );
    Mechanics.emitSfx(state, "coin");
  }
}

function setPointer(state, normX, normY, active, pressed) {
  if (!state) return;
  var inp = ensureInput(state);
  var nx = Mechanics.clamp(Number(normX) || 0, 0, 1);
  var ny = Mechanics.clamp(Number(normY) || 0, 0, 1);
  inp.pointerActive = !!active;
  inp.pointerX = Mechanics.clamp(-0.88 + nx * 1.76, -0.88, 0.88);
  inp.pointerY = Mechanics.clamp(-0.48 + ny * 0.94, -0.48, 0.46);
  inp.pointerPressed = !!pressed;
}

function clearInputs(state) {
  if (!state) return;
  var inp = ensureInput(state);
  inp.left = false;
  inp.right = false;
  inp.up = false;
  inp.down = false;
  inp.fire = false;
  inp.boost = false;
  inp.boostLatch = false;
  inp.pointerActive = false;
  inp.pointerPressed = false;
}

function _findTargetById(targets, id) {
  if (!targets || !targets.length) return null;
  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    if (t && t.id === id && t.alive !== false) return t;
  }
  return null;
}

function _updateLocks(state, j, dt, targets) {
  var bal = Mechanics.BALANCE;
  var list = Array.isArray(targets) ? targets : [];
  if (!j.locks) j.locks = [];

  // Update existing lock entries against live target positions
  for (var i = j.locks.length - 1; i >= 0; i--) {
    var lk = j.locks[i];
    var tgt = _findTargetById(list, lk.id);
    if (!tgt || tgt.z < 1.6 || tgt.z > 12.2) {
      j.locks.splice(i, 1);
      continue;
    }
    lk.x = tgt.x;
    lk.y = tgt.y;
    lk.z = tgt.z;
    lk.isBoss = !!tgt.isBoss;

    var dx = tgt.x - j.x;
    var dy = tgt.y - j.y;
    var dist = Math.sqrt(dx * dx + dy * dy);

    if (lk.locked) {
      if (dist > LOCK_STICKY_RADIUS) {
        j.locks.splice(i, 1);
      }
    } else if (dist < LOCK_RADIUS && tgt.z >= LOCK_MIN_Z && tgt.z <= LOCK_MAX_Z) {
      lk.lockT = Math.min(bal.lockAcquireSec, lk.lockT + dt);
      if (lk.lockT >= bal.lockAcquireSec) {
        lk.locked = true;
        Mechanics.emitSfx(state, "coin");
      }
    } else {
      lk.lockT -= dt * 1.6;
      if (lk.lockT <= 0) {
        j.locks.splice(i, 1);
      }
    }
  }

  // Acquire new targets inside reticle cone up to BALANCE.maxLocks
  if (j.locks.length >= bal.maxLocks || list.length === 0) return;

  var candidates = [];
  for (var c = 0; c < list.length; c++) {
    var cand = list[c];
    if (!cand || cand.alive === false || cand.id === undefined || cand.id === null) continue;
    if (cand.z < LOCK_MIN_Z || cand.z > LOCK_MAX_Z) continue;
    var cdx = cand.x - j.x;
    var cdy = cand.y - j.y;
    var cdist = Math.sqrt(cdx * cdx + cdy * cdy);
    if (cdist >= LOCK_RADIUS) continue;

    var exists = false;
    for (var k = 0; k < j.locks.length; k++) {
      if (j.locks[k].id === cand.id) {
        exists = true;
        break;
      }
    }
    if (!exists) {
      candidates.push({ target: cand, dist: cdist });
    }
  }

  if (candidates.length === 0) return;
  candidates.sort(function (a, b) { return a.dist - b.dist; });

  for (var m = 0; m < candidates.length && j.locks.length < bal.maxLocks; m++) {
    var tNew = candidates[m].target;
    var initT = Math.min(bal.lockAcquireSec, dt);
    var instant = initT >= bal.lockAcquireSec;
    j.locks.push({
      id: tNew.id,
      x: tNew.x,
      y: tNew.y,
      z: tNew.z,
      lockT: initT,
      locked: instant,
      isBoss: !!tNew.isBoss
    });
    if (instant) {
      Mechanics.emitSfx(state, "coin");
    }
  }
}

function _spawnHomingMissile(state, j, lockRef, sideSign) {
  if (!state.bolts) state.bolts = [];
  if (j.missiles <= 0 || !lockRef) return false;

  j.missiles = Math.max(0, j.missiles - 1);
  var sx = sideSign || 1;
  state.bolts.push({
    id: _nextProjId(state),
    kind: "missile",
    x: j.x + sx * 0.13,
    y: j.y + 0.05,
    z: 1.15,
    vx: sx * 0.48,
    vy: 0.14,
    vz: MISSILE_SPEED_Z,
    dmg: MISSILE_DAMAGE,
    targetId: lockRef.id,
    tx: lockRef.x,
    ty: lockRef.y,
    tz: lockRef.z,
    isBoss: !!lockRef.isBoss,
    color: "brightYellow",
    trail: [{ x: j.x + sx * 0.13, y: j.y + 0.05, z: 1.05 }],
    age: 0,
    alive: true
  });
  return true;
}

function _spawnVulcanSalvo(state, j) {
  if (!state.bolts) state.bolts = [];
  var lv = Mechanics.clamp(j.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);
  var baseCd = lv === 1 ? 0.15 : (lv === 2 ? 0.125 : 0.115);
  if (state.overclocked) {
    baseCd *= 0.82;
  }
  j.fireCd = baseCd;
  j.muzzleFlash = 0.075;

  if (lv === 1) {
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x - 0.08, y: j.y + 0.03, z: 1.15,
      vx: 0, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.0, lv: 1, heavy: false, color: "brightCyan", alive: true
    });
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x + 0.08, y: j.y + 0.03, z: 1.15,
      vx: 0, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.0, lv: 1, heavy: false, color: "brightCyan", alive: true
    });
  } else if (lv === 2) {
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x - 0.095, y: j.y + 0.03, z: 1.15,
      vx: 0.055, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.15, lv: 2, heavy: false, color: "brightCyan", alive: true
    });
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x + 0.095, y: j.y + 0.03, z: 1.15,
      vx: -0.055, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.15, lv: 2, heavy: false, color: "brightCyan", alive: true
    });
  } else {
    // LV3: Tri-stream overdrive (twin wing bolts + heavy center brightYellow pulse)
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x - 0.115, y: j.y + 0.035, z: 1.15,
      vx: 0.065, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.15, lv: 3, heavy: false, color: "brightCyan", alive: true
    });
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x + 0.115, y: j.y + 0.035, z: 1.15,
      vx: -0.065, vy: 0, vz: VULCAN_SPEED_Z,
      dmg: 1.15, lv: 3, heavy: false, color: "brightCyan", alive: true
    });
    state.bolts.push({
      id: _nextProjId(state), kind: "bolt",
      x: j.x, y: j.y + 0.015, z: 1.22,
      vx: 0, vy: 0, vz: VULCAN_SPEED_Z + 0.8,
      dmg: 1.35, lv: 3, heavy: true, color: "brightYellow", alive: true
    });
  }

  Mechanics.emitSfx(state, "jump");
}

function stepJet(state, dt, controls, targets) {
  if (!state) return;
  if (!state.jet) resetJet(state, false);
  if (!state.bolts) state.bolts = [];
  var j = state.jet;
  var bal = Mechanics.BALANCE;

  // Step cooldowns and timers
  if (j.fireCd > 0) j.fireCd = Math.max(0, j.fireCd - dt);
  if (j.invuln > 0) j.invuln = Math.max(0, j.invuln - dt);
  if (j.barrelTimer > 0) j.barrelTimer = Math.max(0, j.barrelTimer - dt);
  if (j.barrelCd > 0) j.barrelCd = Math.max(0, j.barrelCd - dt);
  if (j.boostTimer > 0) j.boostTimer = Math.max(0, j.boostTimer - dt);
  if (j.missileCd > 0) j.missileCd = Math.max(0, j.missileCd - dt);
  if (j.muzzleFlash > 0) j.muzzleFlash = Math.max(0, j.muzzleFlash - dt);

  // Resolve input axes & action triggers
  var ax = 0;
  var ay = 0;
  var wantFire = false;
  var wantBoost = false;

  if (controls) {
    ax = Mechanics.clamp(Number(controls.ax) || 0, -1, 1);
    ay = Mechanics.clamp(Number(controls.ay) || 0, -1, 1);
    wantFire = !!(controls.wantFire !== undefined ? controls.wantFire : controls.fire);
    wantBoost = !!(controls.wantBoost !== undefined ? controls.wantBoost : controls.boost);
  } else {
    var inp = ensureInput(state);
    var kx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var pitchSign = state.invertY ? -1 : 1;
    var ky = ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * pitchSign;

    if (kx !== 0 || ky !== 0) {
      ax = kx;
      ay = ky;
    } else if (inp.pointerActive) {
      ax = Mechanics.clamp((inp.pointerX - j.x) * 4.6, -1, 1);
      ay = Mechanics.clamp((inp.pointerY - j.y) * 5.0, -1, 1);
    }

    wantFire = !!(inp.fire || inp.pointerPressed);
    wantBoost = !!(inp.boost || inp.boostLatch);
    inp.boost = false;
    inp.boostLatch = false;
  }

  // Smooth acceleration, flight envelope clamping, bank & pitch attitude
  var boostMult = j.boostTimer > 0 ? 1.16 : (state.overclocked ? 1.07 : 1.0);
  var accel = Math.min(1, 10.5 * dt);
  j.vx += (ax * bal.jetSpeedX * boostMult - j.vx) * accel;
  j.vy += (ay * bal.jetSpeedY * boostMult - j.vy) * accel;

  j.x = Mechanics.clamp(j.x + j.vx * dt, -0.92, 0.92);
  j.y = Mechanics.clamp(j.y + j.vy * dt, -0.50, 0.48);

  var targetRoll = Mechanics.clamp(-j.vx * 0.34, -0.58, 0.58);
  var targetPitch = Mechanics.clamp(j.vy * 0.36, -0.45, 0.45);
  j.roll += (targetRoll - j.roll) * Math.min(1, 11.0 * dt);
  j.pitch += (targetPitch - j.pitch) * Math.min(1, 10.0 * dt);

  // Update auto-lock reticle acquisition before weapon & barrel-roll triggers
  _updateLocks(state, j, dt, targets);

  // Barrel Roll + automatic locked missile volley
  if (wantBoost && j.barrelCd <= 0) {
    j.barrelTimer = bal.barrelDuration;
    j.boostTimer = Math.max(j.boostTimer, bal.boostDuration);
    j.barrelCd = bal.barrelCooldown;
    j.invuln = Math.max(j.invuln, bal.barrelInvuln);
    j.barrelDir = ax < -0.1 ? -1 : (ax > 0.1 ? 1 : (j.roll > 0 ? -1 : 1));

    var firedVolley = 0;
    for (var li = j.locks.length - 1; li >= 0; li--) {
      if (j.missiles <= 0) break;
      if (j.locks[li].locked) {
        var side = (firedVolley % 2 === 0) ? -1 : 1;
        if (_spawnHomingMissile(state, j, j.locks[li], side)) {
          firedVolley++;
          j.locks.splice(li, 1);
        }
      }
    }
    if (firedVolley > 0) {
      j.missileCd = Math.max(j.missileCd, 0.45);
    }

    var rollOff = Mechanics.worldToEffectOffset(j.x, j.y, 1.35, j);
    Mechanics.spawnShockwave(state, rollOff.ex, rollOff.ey + 18, 42, "brightCyan");
    Mechanics.spawnBurst(state, rollOff.ex, rollOff.ey + 18, "brightCyan", 10);
    Mechanics.spawnPopup(state, 0, -26, "BARREL ROLL!", "brightCyan");
    Mechanics.emitSfx(state, "dash");
  }

  // Vulcan Cannon + locked homing missile fire
  if (wantFire) {
    if (j.fireCd <= 0) {
      _spawnVulcanSalvo(state, j);
    }
    if (j.missiles > 0 && j.missileCd <= 0 && j.locks.length > 0) {
      var lockedIdx = -1;
      for (var mi = 0; mi < j.locks.length; mi++) {
        if (j.locks[mi].locked) {
          lockedIdx = mi;
          break;
        }
      }
      if (lockedIdx >= 0) {
        var mSide = (j.missiles % 2 === 0) ? 1 : -1;
        if (_spawnHomingMissile(state, j, j.locks[lockedIdx], mSide)) {
          j.missileCd = MISSILE_COOLDOWN;
          j.locks.splice(lockedIdx, 1);
          Mechanics.emitSfx(state, "dash");
        }
      }
    }
  }

  // Update lightweight motion afterimages during barrel roll / boost
  if (!j.afterimage) j.afterimage = [];
  for (var ai = j.afterimage.length - 1; ai >= 0; ai--) {
    j.afterimage[ai].life -= dt;
    if (j.afterimage[ai].life <= 0) {
      j.afterimage.splice(ai, 1);
    }
  }
  if (j.barrelTimer > 0 || j.boostTimer > 0) {
    j._trailAcc = (j._trailAcc || 0) + dt;
    if (j._trailAcc >= 0.045) {
      j._trailAcc = 0;
      var barrelFrac = j.barrelTimer > 0 ? (j.barrelTimer / bal.barrelDuration) : 0;
      var rollSnap = j.roll + (barrelFrac > 0 ? (1 - barrelFrac) * Math.PI * 2 * (j.barrelDir || 1) : 0);
      j.afterimage.push({ x: j.x, y: j.y, roll: rollSnap, life: 0.16, maxLife: 0.16 });
      if (j.afterimage.length > 4) j.afterimage.shift();
    }
  } else {
    j._trailAcc = 0;
  }
}

function _resolveLiveMissileTarget(state, p, targets) {
  if (targets && targets.length) {
    var fromList = _findTargetById(targets, p.targetId);
    if (fromList) return fromList;
  }
  if (state.boss && state.boss.hp > 0) {
    if (p.isBoss || state.boss.id === p.targetId) {
      return state.boss;
    }
  }
  if (state.objects && state.objects.length) {
    for (var i = 0; i < state.objects.length; i++) {
      var o = state.objects[i];
      if (o && o.alive !== false && o.id === p.targetId) return o;
    }
  }
  if (state.jet && state.jet.locks) {
    for (var k = 0; k < state.jet.locks.length; k++) {
      if (state.jet.locks[k].id === p.targetId) return state.jet.locks[k];
    }
  }
  return null;
}

function stepPlayerProjectiles(state, dt, targetsOrCallbacks, maybeCallbacks) {
  if (!state || !state.bolts || state.bolts.length === 0) return;

  var targets = null;
  var callbacks = null;
  if (Array.isArray(targetsOrCallbacks)) {
    targets = targetsOrCallbacks;
    callbacks = maybeCallbacks || {};
  } else {
    callbacks = targetsOrCallbacks || {};
    targets = Array.isArray(callbacks.targets) ? callbacks.targets : null;
  }

  var hitBoss = typeof callbacks.hitBoss === "function" ? callbacks.hitBoss : null;
  var hitObjects = typeof callbacks.hitObjects === "function" ? callbacks.hitObjects : null;

  for (var i = state.bolts.length - 1; i >= 0; i--) {
    var p = state.bolts[i];
    if (!p || p.alive === false) {
      state.bolts.splice(i, 1);
      continue;
    }

    if (p.kind === "missile") {
      p.age = (p.age || 0) + dt;
      if (!p.trail) p.trail = [];
      p.trail.push({ x: p.x, y: p.y, z: p.z });
      if (p.trail.length > 7) p.trail.shift();

      var live = _resolveLiveMissileTarget(state, p, targets);
      if (live) {
        p.tx = live.x;
        p.ty = live.y;
        p.tz = live.z;
      }

      var dz = Math.max(0.45, (p.tz !== undefined ? p.tz : (p.z + 3.0)) - p.z);
      var eta = Mechanics.clamp(dz / MISSILE_SPEED_Z, 0.06, 1.1);
      var wantVx = Mechanics.clamp(((p.tx !== undefined ? p.tx : p.x) - p.x) / eta, -3.6, 3.6);
      var wantVy = Mechanics.clamp(((p.ty !== undefined ? p.ty : p.y) - p.y) / eta, -2.8, 2.8);
      var turn = Math.min(1, 9.5 * dt);
      p.vx = (p.vx || 0) + (wantVx - (p.vx || 0)) * turn;
      p.vy = (p.vy || 0) + (wantVy - (p.vy || 0)) * turn;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += (p.vz || MISSILE_SPEED_Z) * dt;
      if (p.dmg === undefined) p.dmg = MISSILE_DAMAGE;
    } else {
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      p.z += (p.vz || VULCAN_SPEED_Z) * dt;
      if (p.dmg === undefined) p.dmg = 1.0;
    }

    if (p.z > Mechanics.MAX_Z || Math.abs(p.x) > 2.5 || Math.abs(p.y) > 1.8) {
      state.bolts.splice(i, 1);
      continue;
    }

    var consumed = false;
    if (hitBoss && hitBoss(p)) {
      consumed = true;
    } else if (p.alive === false) {
      consumed = true;
    } else if (hitObjects && hitObjects(p)) {
      consumed = true;
    } else if (p.alive === false) {
      consumed = true;
    }

    if (consumed) {
      state.bolts.splice(i, 1);
    }
  }
}

// =============================================================================
// VECTOR-PIXEL RENDERERS (Dark & Light Theme Adaptive)
// =============================================================================

function _hudColor(pal, lightKey, darkKey) {
  return Mechanics.palColor(pal, pal && pal.isLight ? lightKey : darkKey);
}

function renderProjectiles(ctx, cx, horizonY, shakeX, state, pal) {
  if (!state || !state.bolts || state.bolts.length === 0) return;
  var j = state.jet;
  var isLight = !!(pal && pal.isLight);
  var time = state.time || 0;

  // Painter's sort back-to-front so closer projectiles layer cleanly over distant ones
  var sorted = state.bolts.slice().sort(function (a, b) { return b.z - a.z; });

  for (var i = 0; i < sorted.length; i++) {
    var p = sorted[i];
    if (!p || p.alive === false) continue;

    if (p.kind === "missile") {
      // Contrail ribbon
      var trail = p.trail || [];
      var prevProj = null;
      var ribOuter = _hudColor(pal, "orange", "brightYellow");
      var ribInner = isLight ? pal.fg : pal.brightFg;

      for (var ti = 0; ti <= trail.length; ti++) {
        var pt = (ti < trail.length) ? trail[ti] : p;
        var curProj = Mechanics.project3D(pt.x, pt.y, pt.z, cx, horizonY, j, shakeX);
        if (prevProj) {
          var frac = (ti + 1) / (trail.length + 1);
          ctx.globalAlpha = (isLight ? 0.55 : 0.72) * frac;
          ctx.strokeStyle = ribOuter;
          ctx.lineWidth = Math.max(1.2, 3.2 * curProj.sc * frac);
          ctx.beginPath();
          ctx.moveTo(prevProj.sx, prevProj.sy);
          ctx.lineTo(curProj.sx, curProj.sy);
          ctx.stroke();

          ctx.globalAlpha = (isLight ? 0.50 : 0.85) * frac;
          ctx.strokeStyle = ribInner;
          ctx.lineWidth = Math.max(0.7, 1.3 * curProj.sc * frac);
          ctx.beginPath();
          ctx.moveTo(prevProj.sx, prevProj.sy);
          ctx.lineTo(curProj.sx, curProj.sy);
          ctx.stroke();
        }
        prevProj = curProj;
      }

      // Missile body & thruster flare
      var mTail = Mechanics.project3D(p.x, p.y, p.z, cx, horizonY, j, shakeX);
      var mHead = Mechanics.project3D(p.x, p.y, p.z + 0.42, cx, horizonY, j, shakeX);
      var mR = Mechanics.clamp(3.2 * mTail.sc, 1.4, 5.0);

      ctx.globalAlpha = 1;
      if (isLight) {
        ctx.strokeStyle = pal.fg;
        ctx.lineWidth = Math.max(2.4, mR * 1.45);
        ctx.beginPath();
        ctx.moveTo(mTail.sx, mTail.sy);
        ctx.lineTo(mHead.sx, mHead.sy);
        ctx.stroke();
      }
      ctx.strokeStyle = isLight ? pal.brightYellow : pal.brightFg;
      ctx.lineWidth = Math.max(1.5, mR * 0.95);
      ctx.beginPath();
      ctx.moveTo(mTail.sx, mTail.sy);
      ctx.lineTo(mHead.sx, mHead.sy);
      ctx.stroke();

      // Glowing nose diamond & fiery exhaust spark
      var flareR = mR * (0.85 + 0.35 * Math.sin(time * 48 + p.z * 3));
      ctx.fillStyle = _hudColor(pal, "red", "brightYellow");
      ctx.beginPath();
      ctx.arc(mTail.sx, mTail.sy, flareR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isLight ? pal.bg : pal.brightFg;
      ctx.fillRect(Math.round(mHead.sx - 1), Math.round(mHead.sy - 1), 2, 2);
    } else {
      // Vulcan plasma bolt (LV1/LV2 twin cyan, LV3 heavy center yellow overdrive)
      var p1 = Mechanics.project3D(p.x, p.y, p.z, cx, horizonY, j, shakeX);
      var p2 = Mechanics.project3D(
        p.x + (p.vx || 0) * 0.04,
        p.y + (p.vy || 0) * 0.04,
        p.z + (p.heavy ? 0.95 : 0.78),
        cx, horizonY, j, shakeX
      );
      var colKey = p.color || "brightCyan";
      var boltCol = isLight
        ? Mechanics.palColor(pal, colKey === "brightYellow" ? "orange" : "cyan")
        : Mechanics.palColor(pal, colKey);

      // Outer plasma glow
      ctx.globalAlpha = isLight ? 0.42 : 0.36;
      ctx.strokeStyle = boltCol;
      ctx.lineWidth = Math.max(2.2, (p.heavy ? 5.2 : 3.6) * p1.sc);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      // Main plasma core
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = boltCol;
      ctx.lineWidth = Math.max(1.4, (p.heavy ? 2.8 : 2.0) * p1.sc);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      // Hot filament
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = isLight ? pal.fg : pal.brightFg;
      ctx.lineWidth = Math.max(0.7, (p.heavy ? 1.2 : 0.85) * p1.sc);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      // LV3 center pulse diamond tip
      if (p.heavy) {
        var hr = Mechanics.clamp(3.6 * p2.sc, 1.8, 5.2);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = boltCol;
        ctx.beginPath();
        ctx.moveTo(p2.sx, p2.sy - hr);
        ctx.lineTo(p2.sx + hr, p2.sy);
        ctx.lineTo(p2.sx, p2.sy + hr);
        ctx.lineTo(p2.sx - hr, p2.sy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function renderReticle(ctx, cx, horizonY, shakeX, state, pal) {
  if (!state || !state.jet || state.phase === "gameover") return;
  var j = state.jet;
  var isLight = !!(pal && pal.isLight);
  var time = state.time || 0;
  var locks = j.locks || [];

  var hasLocked = false;
  for (var k = 0; k < locks.length; k++) {
    if (locks[k].locked) {
      hasLocked = true;
      break;
    }
  }

  var ret = Mechanics.project3D(j.x, j.y, RETICLE_Z, cx, horizonY, j, shakeX);
  var farRet = Mechanics.project3D(j.x, j.y, 7.6, cx, horizonY, j, shakeX);
  var hudCol = state.overclocked
    ? _hudColor(pal, "green", "brightGreen")
    : (hasLocked ? _hudColor(pal, "orange", "brightYellow") : _hudColor(pal, "green", "brightGreen"));
  var dimCol = _hudColor(pal, "cyan", "brightCyan");

  // 1. Subtle far-plane depth guide box
  ctx.globalAlpha = isLight ? 0.28 : 0.24;
  ctx.strokeStyle = dimCol;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(farRet.sx - 5, farRet.sy - 3.5, 10, 7);

  // 2. Main 2.5D targeting HUD reticle at z = 4.6
  var rw = 11;
  var rh = 7.5;
  var cr = 3.8;

  ctx.save();
  ctx.translate(ret.sx, ret.sy);

  // Crisp subtle shadow backing on light themes
  if (isLight) {
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-rw, -rh + cr); ctx.lineTo(-rw, -rh); ctx.lineTo(-rw + cr, -rh);
    ctx.moveTo(rw - cr, -rh);  ctx.lineTo(rw, -rh);  ctx.lineTo(rw, -rh + cr);
    ctx.moveTo(rw, rh - cr);   ctx.lineTo(rw, rh);   ctx.lineTo(rw - cr, rh);
    ctx.moveTo(-rw + cr, rh);  ctx.lineTo(-rw, rh);  ctx.lineTo(-rw, rh - cr);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = hudCol;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  // Corner brackets
  ctx.moveTo(-rw, -rh + cr); ctx.lineTo(-rw, -rh); ctx.lineTo(-rw + cr, -rh);
  ctx.moveTo(rw - cr, -rh);  ctx.lineTo(rw, -rh);  ctx.lineTo(rw, -rh + cr);
  ctx.moveTo(rw, rh - cr);   ctx.lineTo(rw, rh);   ctx.lineTo(rw - cr, rh);
  ctx.moveTo(-rw + cr, rh);  ctx.lineTo(-rw, rh);  ctx.lineTo(-rw, rh - cr);
  ctx.stroke();

  // Center pip
  ctx.fillStyle = hudCol;
  ctx.fillRect(-1, -1, 2, 2);

  // Pitch ladder & bank horizon ticks
  ctx.save();
  ctx.rotate(j.roll * 0.45);
  var pitchOff = Mechanics.clamp(j.pitch * 14, -5, 5);
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = hudCol;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  // Left & right horizon wings
  ctx.moveTo(-19, pitchOff); ctx.lineTo(-14, pitchOff);
  ctx.moveTo(14, pitchOff);  ctx.lineTo(19, pitchOff);
  // Upper & lower pitch ladder rungs
  ctx.moveTo(-5, -11 + pitchOff * 0.6); ctx.lineTo(-2.5, -11 + pitchOff * 0.6);
  ctx.moveTo(2.5, -11 + pitchOff * 0.6); ctx.lineTo(5, -11 + pitchOff * 0.6);
  ctx.moveTo(-5, 11 + pitchOff * 0.6);  ctx.lineTo(-2.5, 11 + pitchOff * 0.6);
  ctx.moveTo(2.5, 11 + pitchOff * 0.6); ctx.lineTo(5, 11 + pitchOff * 0.6);
  ctx.stroke();
  ctx.restore();

  // Diegetic missile salvo pips below reticle
  var pipSpan = (MAX_MISSILES - 1) * 4;
  var startX = -pipSpan * 0.5;
  for (var mp = 0; mp < MAX_MISSILES; mp++) {
    var ready = mp < (j.missiles || 0);
    ctx.globalAlpha = ready ? 0.88 : 0.22;
    ctx.fillStyle = ready ? _hudColor(pal, "orange", "brightYellow") : dimCol;
    ctx.fillRect(Math.round(startX + mp * 4 - 1), 11, 2, 2);
  }
  ctx.restore();

  // 3. Glowing LOCK-ON DIAMONDS around locking / locked enemies
  var lockMax = Mechanics.BALANCE.lockAcquireSec || 0.30;
  for (var li = 0; li < locks.length; li++) {
    var lk = locks[li];
    var lp = Mechanics.project3D(lk.x, lk.y, lk.z, cx, horizonY, j, shakeX);
    var prog = Mechanics.clamp((lk.lockT || 0) / lockMax, 0, 1);
    var baseR = Mechanics.clamp(13.5 * lp.sc, 7.5, 22);

    // Subtle targeting tether from reticle to locked target
    if (lk.locked) {
      ctx.globalAlpha = isLight ? 0.24 : 0.20;
      ctx.strokeStyle = lk.isBoss ? _hudColor(pal, "red", "brightRed") : _hudColor(pal, "orange", "brightYellow");
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(ret.sx, ret.sy);
      ctx.lineTo(lp.sx, lp.sy);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(lp.sx, lp.sy);

    if (lk.locked) {
      var pulse = 1 + 0.08 * Math.sin(time * 20 + li * 1.4);
      var r = baseR * pulse;
      var lockCol = lk.isBoss ? _hudColor(pal, "red", "brightRed") : _hudColor(pal, "orange", "brightYellow");

      // Outer glow halo diamond
      ctx.globalAlpha = isLight ? 0.30 : 0.36;
      ctx.strokeStyle = lockCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();

      // Crisp inner lock diamond + crosshair ticks
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = lockCol;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.moveTo(0, -r - 3); ctx.lineTo(0, -r + 2.5);
      ctx.moveTo(r + 3, 0);  ctx.lineTo(r - 2.5, 0);
      ctx.moveTo(0, r + 3);  ctx.lineTo(0, r - 2.5);
      ctx.moveTo(-r - 3, 0); ctx.lineTo(-r + 2.5, 0);
      ctx.stroke();

      if (lp.sc > 0.34) {
        ctx.font = "bold 5.5px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = isLight ? pal.bg : pal.darkerBg;
        ctx.fillText("LOCK", 1, -r - 3);
        ctx.fillStyle = lockCol;
        ctx.fillText("LOCK", 0, -r - 4);
        ctx.textAlign = "left";
      }
    } else {
      // Contracting acquisition diamond
      var acqR = baseR * (1.85 - 0.85 * prog);
      ctx.rotate((1 - prog) * 0.78);
      ctx.globalAlpha = 0.45 + 0.45 * prog;
      ctx.strokeStyle = dimCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -acqR);
      ctx.lineTo(acqR, 0);
      ctx.lineTo(0, acqR);
      ctx.lineTo(-acqR, 0);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.globalAlpha = 1;
}

function _drawJetSilhouette(ctx, pitchY) {
  ctx.beginPath();
  ctx.moveTo(0, -15 + pitchY * 0.4);
  ctx.lineTo(27, 8 + pitchY * 0.2);
  ctx.lineTo(15, 10 + pitchY * 0.2);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.lineTo(-15, 10 + pitchY * 0.2);
  ctx.lineTo(-27, 8 + pitchY * 0.2);
  ctx.closePath();
}

function renderJet(ctx, cx, horizonY, shakeX, state, pal) {
  if (!state || !state.jet) return;
  var j = state.jet;
  var isLight = !!(pal && pal.isLight);
  var time = state.time || 0;
  var bal = Mechanics.BALANCE;

  // 1. Afterburner radial speed lines during boost or Mach Overclock
  if (j.boostTimer > 0 || state.overclocked) {
    var lineCol = j.boostTimer > 0
      ? _hudColor(pal, "cyan", "brightCyan")
      : _hudColor(pal, "green", "brightGreen");
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = isLight ? 0.30 : 0.38;
    ctx.lineWidth = j.boostTimer > 0 ? 1.25 : 1.0;
    for (var sl = 0; sl < 14; sl++) {
      var ang = (sl / 14) * Math.PI * 2 + time * 0.65;
      var pulseLen = 12 * Math.sin(time * 18 + sl * 2.1);
      var rIn = 94 + pulseLen;
      var rOut = 235 + pulseLen;
      ctx.beginPath();
      ctx.moveTo(cx + shakeX + Math.cos(ang) * rIn, horizonY + Math.sin(ang) * (rIn * 0.58));
      ctx.lineTo(cx + shakeX + Math.cos(ang) * rOut, horizonY + Math.sin(ang) * (rOut * 0.58));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (state.phase === "gameover") return;

  var jp = Mechanics.project3D(j.x, j.y, 1.35, cx, horizonY, j, shakeX);
  var jx = jp.sx;
  var jy = Mechanics.clamp(jp.sy + 26, 56, Mechanics.WORLD_HEIGHT - 34);
  var pitchY = Mechanics.clamp((j.pitch || 0) * 6.5, -3.2, 3.2);
  var barrelFrac = j.barrelTimer > 0 ? (j.barrelTimer / bal.barrelDuration) : 0;
  var barrelAngle = barrelFrac > 0 ? (1 - barrelFrac) * Math.PI * 2 * (j.barrelDir || 1) : 0;
  var totalRoll = (j.roll || 0) + barrelAngle;
  var lv = Mechanics.clamp(j.weaponLv || 1, 1, Mechanics.MAX_WEAPON_LV);

  var shieldCol = _hudColor(pal, "cyan", "brightCyan");
  var wingStroke = isLight ? pal.fg : pal.brightCyan;
  var hullFill = isLight ? pal.lightBg : pal.brightFg;
  var hullOutline = isLight ? pal.fg : pal.darkerBg;
  var finCol = _hudColor(pal, "magenta", "brightMagenta");
  var boostCol = _hudColor(pal, "cyan", "brightCyan");
  var flameOuter = j.boostTimer > 0 ? boostCol : _hudColor(pal, "orange", "brightYellow");
  var flameCore = isLight ? pal.bg : pal.brightFg;

  // 2. Barrel-roll / boost phantom afterimages
  if (j.afterimage && j.afterimage.length > 0) {
    for (var ai = 0; ai < j.afterimage.length; ai++) {
      var ag = j.afterimage[ai];
      var ap = Mechanics.project3D(ag.x, ag.y, 1.35, cx, horizonY, j, shakeX);
      var ax = ap.sx;
      var ay = Mechanics.clamp(ap.sy + 26, 56, Mechanics.WORLD_HEIGHT - 34);
      var aFrac = Mechanics.clamp(ag.life / ag.maxLife, 0, 1);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ag.roll);
      ctx.globalAlpha = aFrac * (isLight ? 0.22 : 0.28);
      ctx.fillStyle = shieldCol;
      _drawJetSilhouette(ctx, pitchY);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 3. Main Vector-Pixel Fighter Jet
  ctx.save();
  ctx.translate(jx, jy);
  ctx.rotate(totalRoll);

  // Barrel-roll cyan deflection shield ring / invulnerability shimmer
  if (j.barrelTimer > 0) {
    ctx.globalAlpha = isLight ? 0.78 : 0.85;
    ctx.strokeStyle = shieldCol;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating deflection energy arcs
    var spin = time * 16;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = isLight ? pal.fg : pal.brightFg;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 28.5, spin, spin + 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 28.5, spin + Math.PI, spin + Math.PI + 1.15);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (j.invuln > 0) {
    ctx.globalAlpha = 0.56 + 0.34 * Math.sin(time * 28);
    ctx.strokeStyle = shieldCol;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Animated twin afterburner plasma cones (drawn beneath nozzles)
  var flickerA = Math.sin(time * 44) * 2.2;
  var flickerB = Math.cos(time * 52) * 2.0;
  var baseFlameH = j.boostTimer > 0 ? 17 : (state.overclocked ? 13 : 9.5);
  var leftFlameH = baseFlameH + flickerA;
  var rightFlameH = baseFlameH + flickerB;

  ctx.fillStyle = flameOuter;
  ctx.beginPath();
  ctx.moveTo(-7.2, 6.5);
  ctx.lineTo(-2.8, 6.5);
  ctx.lineTo(-5.0, 7.5 + leftFlameH);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(2.8, 6.5);
  ctx.lineTo(7.2, 6.5);
  ctx.lineTo(5.0, 7.5 + rightFlameH);
  ctx.closePath();
  ctx.fill();

  // Hot inner afterburner cores
  ctx.fillStyle = flameCore;
  ctx.beginPath();
  ctx.moveTo(-6.0, 6.5);
  ctx.lineTo(-4.0, 6.5);
  ctx.lineTo(-5.0, 6.5 + leftFlameH * 0.58);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(4.0, 6.5);
  ctx.lineTo(6.0, 6.5);
  ctx.lineTo(5.0, 6.5 + rightFlameH * 0.58);
  ctx.closePath();
  ctx.fill();

  // LV2 & LV3 wing cannon pods (mounted under swept wings)
  if (lv >= 2) {
    ctx.fillStyle = hullOutline;
    ctx.fillRect(-15.5, 0, 3.2, 8.5);
    ctx.fillRect(12.3, 0, 3.2, 8.5);
    ctx.fillStyle = shieldCol;
    ctx.fillRect(-14.9, -2.5, 2.0, 3.2);
    ctx.fillRect(12.9, -2.5, 2.0, 3.2);
  }
  if (lv >= 3) {
    // Heavy outer wingtip overdrive pylons + center yellow pulse emitter
    ctx.fillStyle = hullOutline;
    ctx.fillRect(-22.0, 3, 2.6, 7.2);
    ctx.fillRect(19.4, 3, 2.6, 7.2);
    ctx.fillStyle = _hudColor(pal, "orange", "brightYellow");
    ctx.fillRect(-21.5, 1, 1.6, 2.6);
    ctx.fillRect(19.9, 1, 1.6, 2.6);
    ctx.fillRect(-1.5, -18 + pitchY * 0.4, 3.0, 4.0);
  }

  // Swept delta wings
  ctx.fillStyle = pal.accent;
  _drawJetSilhouette(ctx, pitchY);
  ctx.fill();
  ctx.strokeStyle = wingStroke;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  // Inner wing trim chevron lines
  ctx.strokeStyle = isLight ? pal.bg : pal.lightBg;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-6, -3); ctx.lineTo(-19, 7 + pitchY * 0.2);
  ctx.moveTo(6, -3);  ctx.lineTo(19, 7 + pitchY * 0.2);
  ctx.stroke();

  // Wingtip navigation strobes
  var strobeOn = Math.sin(time * 12) > 0;
  ctx.fillStyle = strobeOn ? _hudColor(pal, "red", "brightRed") : pal.muted;
  ctx.fillRect(-27, 7 + pitchY * 0.2, 2, 2);
  ctx.fillStyle = strobeOn ? _hudColor(pal, "green", "brightGreen") : pal.muted;
  ctx.fillRect(25, 7 + pitchY * 0.2, 2, 2);

  // Central fuselage & nose cone
  ctx.fillStyle = hullFill;
  ctx.beginPath();
  ctx.moveTo(0, -17 + pitchY * 0.45);
  ctx.lineTo(5.8, 5.5);
  ctx.lineTo(3.5, 7.5);
  ctx.lineTo(-3.5, 7.5);
  ctx.lineTo(-5.8, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hullOutline;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Twin engine exhaust housings
  ctx.fillStyle = hullOutline;
  ctx.fillRect(-7.0, 5.2, 4.0, 2.2);
  ctx.fillRect(3.0, 5.2, 4.0, 2.2);

  // Cockpit canopy with angled glass glint
  ctx.fillStyle = shieldCol;
  ctx.beginPath();
  ctx.moveTo(0, -10.5 + pitchY * 0.35);
  ctx.lineTo(2.7, -4 + pitchY * 0.15);
  ctx.lineTo(2.0, -0.5);
  ctx.lineTo(-2.0, -0.5);
  ctx.lineTo(-2.7, -4 + pitchY * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hullOutline;
  ctx.lineWidth = 0.7;
  ctx.stroke();

  ctx.fillStyle = isLight ? pal.bg : pal.brightFg;
  ctx.fillRect(-0.8, -8.5 + pitchY * 0.3, 1.3, 3.8);

  // Twin canted vertical tail fins
  ctx.fillStyle = finCol;
  ctx.beginPath();
  ctx.moveTo(-7.2, -2.5);
  ctx.lineTo(-9.8, 7.5);
  ctx.lineTo(-6.2, 7.5);
  ctx.lineTo(-5.2, -1.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(7.2, -2.5);
  ctx.lineTo(9.8, 7.5);
  ctx.lineTo(6.2, 7.5);
  ctx.lineTo(5.2, -1.5);
  ctx.closePath();
  ctx.fill();

  if (isLight) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // Vulcan muzzle flashes
  if (j.muzzleFlash > 0) {
    var mfA = Mechanics.clamp(j.muzzleFlash / 0.075, 0, 1);
    var mX = lv === 1 ? 10 : (lv === 2 ? 13.8 : 14.5);
    var mY = lv === 1 ? -2 : -3.5;
    ctx.globalAlpha = mfA;
    ctx.fillStyle = shieldCol;
    ctx.fillRect(-mX - 1.5, mY - 3, 3, 6);
    ctx.fillRect(mX - 1.5, mY - 3, 3, 6);
    if (lv >= 3) {
      ctx.fillStyle = _hudColor(pal, "orange", "brightYellow");
      ctx.fillRect(-2, -21 + pitchY * 0.4, 4, 6);
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;

  // 4. Subtle barrel-roll recharge bar beneath jet (unrotated)
  if (j.barrelCd > 0) {
    var barW = 24;
    var barH = 2.5;
    var bx = Math.round(jx - barW * 0.5);
    var by = Math.round(jy + 21);
    var readyFrac = Mechanics.clamp(1 - j.barrelCd / bal.barrelCooldown, 0, 1);

    ctx.globalAlpha = 0.65;
    ctx.fillStyle = pal.darkerBg;
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = shieldCol;
    ctx.fillRect(bx, by, Math.round(barW * readyFrac), barH);
    ctx.globalAlpha = 1;
  }
}
