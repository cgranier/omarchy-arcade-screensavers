.pragma library
.import "mechanics.js" as Mechanics

// =============================================================================
// WAYLAND RACER 2.0 — Player Vehicle Physics, Pointer/Input, Apex Drift & Car
// Pure theme-adaptive Canvas2D (no hardcoded colors, no ellipse/roundRect,
// deterministic logic without non-seeded randomness).
// =============================================================================

var DRIFT_CURVE_MIN = 2.30;
var DRIFT_SPEED_MIN = 0.80;
var DRIFT_CHARGE_REQ = 0.86;
var DRIFT_TIME_REQ = 0.50;
var DRIFT_SCORE_BONUS = 200;
var DRIFT_TURBO_BONUS = 15;
var DRIFT_COOLDOWN_SEC = 1.5;
var TURBO_BURST_SEC = 0.35;
var TURBO_MIN_START = 12;
var FORK_MAX_WIDTH = 1.38;

function _ensureInput(state) {
  if (!state.input) {
    state.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      turbo: false,
      pointerActive: false,
      pointerX: 0,
      pointerY: 0.5,
      pointerPressed: false
    };
  } else {
    if (state.input.pointerActive === undefined) state.input.pointerActive = false;
    if (state.input.pointerX === undefined) state.input.pointerX = 0;
    if (state.input.pointerY === undefined) state.input.pointerY = 0.5;
    if (state.input.pointerPressed === undefined) state.input.pointerPressed = false;
  }
  return state.input;
}

function _rand(state) {
  if (state && state.rng && typeof state.rng.next === "function") {
    return state.rng.next();
  }
  var t = (state ? (state.time || 0) : 0) * 127.1 + (state ? (state.wheelPhase || 0) : 0) * 31.7;
  var s = Math.sin(t) * 43758.5453;
  return s - Math.floor(s);
}

function _triggerTurboBurst(state) {
  if (!state) return;
  if ((state.turbo || 0) >= TURBO_MIN_START) {
    state.turboBurstTimer = TURBO_BURST_SEC;
    Mechanics.emitSfx(state, "dash");
  }
}

function _awardApexDrift(state) {
  state.score = (state.score || 0) + DRIFT_SCORE_BONUS;
  state.turbo = Math.min(100, (state.turbo || 0) + DRIFT_TURBO_BONUS);
  if (state.telemetry) {
    state.telemetry.apexDrifts = (state.telemetry.apexDrifts || 0) + 1;
  }
  Mechanics.spawnPopup(state, 0, -24, "APEX DRIFT! +200", "brightYellow");
  Mechanics.emitSfx(state, "coin");
  Mechanics.spawnSparks(state, 0, -6, 0, -44, "brightYellow", 8);
  state.driftCharge = 0;
  state.driftTime = 0;
  state.driftDir = 0;
  state.driftCooldown = DRIFT_COOLDOWN_SEC;
}

// =============================================================================
// INPUT & OPTIONAL POINTER CONTROLS
// =============================================================================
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
  } else if (name === "up" || name === "rotCW") {
    inp.up = on;
  } else if (name === "down") {
    inp.down = on;
  } else if (name === "primary" || name === "secondary" || name === "hold") {
    var prev = !!inp.turbo;
    inp.turbo = on;
    if (on && !prev) {
      _triggerTurboBurst(state);
    }
  }
}

function setPointer(state, normX, normY, active, pressed) {
  if (!state) return;
  var inp = _ensureInput(state);
  var nx = Mechanics.clamp(Number(normX) || 0, 0, 1);
  var ny = Mechanics.clamp(Number(normY) || 0, 0, 1);
  var isActive = !!active;
  var isPressed = !!pressed;
  var prevPressed = !!inp.pointerPressed;

  inp.pointerActive = isActive;
  inp.pointerX = Mechanics.clamp(-1.15 + nx * 2.30, -1.15, 1.15);
  inp.pointerY = ny;
  inp.pointerPressed = isPressed;

  if (isPressed && !prevPressed) {
    _triggerTurboBurst(state);
  }
}

function clearInputs(state) {
  if (!state) return;
  var inp = _ensureInput(state);
  inp.left = false;
  inp.right = false;
  inp.up = false;
  inp.down = false;
  inp.turbo = false;
  inp.pointerActive = false;
  inp.pointerX = 0;
  inp.pointerY = 0.5;
  inp.pointerPressed = false;
}

// =============================================================================
// SILKY OUTRUN PHYSICS, SLIPSTREAM PULL & APEX DRIFT CHARGE
// =============================================================================
function stepVehicle(state, dt, seg, controls) {
  if (!state || !(dt > 0)) {
    return { offRoad: false, speedRatio: 0, roadWidthMult: 1, steerIn: 0, dPos: 0 };
  }

  var bal = Mechanics.BALANCE;
  var inp = _ensureInput(state);

  if (state.turboBurstTimer > 0) {
    state.turboBurstTimer = Math.max(0, state.turboBurstTimer - dt);
  } else if (state.turboBurstTimer === undefined) {
    state.turboBurstTimer = 0;
  }

  if (state.turbo === undefined) state.turbo = 65;
  if (state.speed === undefined) state.speed = bal.cruiseSpeed * 0.72;
  if (state.playerX === undefined) state.playerX = 0;
  if (state.steerVel === undefined) state.steerVel = 0;
  if (state.steerVisual === undefined) state.steerVisual = 0;
  if (state.driftCharge === undefined) state.driftCharge = 0;
  if (state.driftTime === undefined) state.driftTime = 0;
  if (state.driftCooldown === undefined) state.driftCooldown = 0;
  if (state.driftCooldown > 0) state.driftCooldown = Math.max(0, state.driftCooldown - dt);

  // Resolve steering, throttle, brake & turbo controls
  var steerIn = 0;
  var wantGas = false;
  var wantBrake = false;
  var wantTurbo = false;

  if (controls) {
    steerIn = Mechanics.clamp(Number(controls.steer) || 0, -1, 1);
    wantGas = !!controls.gas;
    wantBrake = !!controls.brake;
    wantTurbo = !!controls.turbo || state.turboBurstTimer > 0;
  } else {
    var keySteer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (keySteer !== 0) {
      steerIn = keySteer;
    } else if (inp.pointerActive) {
      var dx = inp.pointerX - state.playerX;
      steerIn = Math.abs(dx) < 0.015 ? 0 : Mechanics.clamp(dx * 2.8, -1, 1);
    }
    wantGas = !!inp.up;
    wantBrake = !!inp.down;
    wantTurbo = !!inp.turbo || !!inp.pointerPressed || state.turboBurstTimer > 0;
  }

  // Respect fork road widening (forkFactor in 0..1 widens up to 1.38x; also accepts direct 1..1.38)
  var rawFork = (seg && seg.forkFactor) ? Number(seg.forkFactor) : 0;
  var roadWidthMult = rawFork > 1.0
    ? Mechanics.clamp(rawFork, 1.0, FORK_MAX_WIDTH)
    : (1.0 + (FORK_MAX_WIDTH - 1.0) * Mechanics.clamp(rawFork, 0, 1.0));

  var offRoadLimit = 1.14 * roadWidthMult;
  var onRoadLimit = 1.05 * roadWidthMult;
  var maxLat = 1.60 * roadWidthMult;
  var offRoad = Math.abs(state.playerX) > offRoadLimit;

  // Turbo Overdrive state & meter
  var canTurbo = state.turbo > 0 && (state.isTurbo || state.turbo >= TURBO_MIN_START || state.turboBurstTimer > 0);
  state.isTurbo = wantTurbo && canTurbo && !wantBrake;
  if (state.isTurbo) {
    state.turbo = Math.max(0, state.turbo - bal.turboDrainRate * dt);
  } else if (!offRoad && Math.abs(state.playerX) <= onRoadLimit && state.speed > bal.cruiseSpeed * 0.65) {
    state.turbo = Math.min(100, state.turbo + bal.turboPassiveRate * dt);
  }

  state.isBraking = wantBrake && !state.isTurbo;

  // Longitudinal speed physics + slipstream drafting pull
  var slip = Mechanics.clamp(state.slipstream || 0, 0, 1);
  var slipPull = slip > 0.1 ? (bal.slipstreamBonus * slip) : 0;
  var targetSpeed = bal.cruiseSpeed + slipPull;
  var accelRate = 3200;

  if (state.isTurbo) {
    targetSpeed = bal.turboSpeed + slipPull;
    accelRate = 9200;
  } else if (state.isBraking) {
    targetSpeed = bal.minBrakeSpeed;
    accelRate = 7800;
  } else if (wantGas) {
    targetSpeed = bal.topSpeed + slipPull;
    accelRate = 4800 + (slip > 0.1 ? 1200 * slip : 0);
  } else {
    targetSpeed = bal.cruiseSpeed + slipPull;
    accelRate = 3200 + (slip > 0.1 ? 1400 * slip : 0);
  }

  if (offRoad && !state.isTurbo && targetSpeed > bal.offroadMax) {
    targetSpeed = bal.offroadMax;
    accelRate = 6400;
  }

  if (state.speed < targetSpeed) {
    state.speed = Math.min(targetSpeed, state.speed + accelRate * dt);
  } else if (state.speed > targetSpeed) {
    state.speed = Math.max(targetSpeed, state.speed - accelRate * dt);
  }

  // Silky progressive OutRun steering: responsive turn-in, snappy self-centering
  var speedRatio = state.speed / bal.topSpeed;
  var targetSteerVel = steerIn * bal.steerSpeed * (0.76 + 0.24 * Math.min(1.15, speedRatio));
  var steerResponse = Math.abs(steerIn) > 0.05 ? bal.steerTurnIn : bal.steerRelease;
  state.steerVel += (targetSteerVel - state.steerVel) * Math.min(1, steerResponse * dt);
  state.steerVisual += (steerIn - state.steerVisual) * Math.min(1, 13.0 * dt);

  // Balanced OutRun centrifugal pull with counter-steer grip assist
  var curve = seg ? (seg.curve || 0) : 0;
  var counterSteer = (curve * steerIn > 0) ? bal.counterSteerAssist : 1.0;
  var centrifugal = curve * bal.centrifugalStrength * speedRatio * speedRatio * counterSteer;
  state.playerX = Mechanics.clamp(state.playerX + (state.steerVel - centrifugal) * dt, -maxLat, maxLat);

  offRoad = Math.abs(state.playerX) > offRoadLimit;
  state.offRoad = offRoad;

  // Apex Drift Charge & Tire Sparks (rewards high-speed active apex carving!)
  var carving = Math.abs(curve) >= DRIFT_CURVE_MIN && speedRatio > DRIFT_SPEED_MIN && !offRoad && state.driftCooldown <= 0;
  var curveSign = curve >= 0 ? 1 : -1;

  if (carving) {
    if (state.driftDir && state.driftDir !== curveSign) {
      if (state.driftCharge >= DRIFT_CHARGE_REQ && state.driftTime >= DRIFT_TIME_REQ) {
        _awardApexDrift(state);
      } else {
        state.driftCharge = 0;
        state.driftTime = 0;
      }
    }

    state.isDrifting = true;
    state.driftDir = curveSign;
    state.driftTime += dt;

    var apexActive = (curve * state.playerX > 0.30) && (speedRatio > 0.82);
    var chargeRate = apexActive ? 1.82 : 0.22;
    state.driftCharge = Math.min(1.0, state.driftCharge + chargeRate * dt);
    state.turbo = Math.min(100, state.turbo + (apexActive ? bal.driftTurboRate : bal.driftTurboRate * 0.25) * dt);

    state._driftSparkAcc = (state._driftSparkAcc || 0) + dt;
    while (state._driftSparkAcc >= 0.045) {
      state._driftSparkAcc -= 0.045;
      var sparkSide = (curve > 0 || steerIn < 0) ? -1 : 1;
      var sparkCol = _rand(state) < 0.5 ? "brightYellow" : "orange";
      var sparkCount = state.driftCharge >= DRIFT_CHARGE_REQ ? 3 : 2;
      Mechanics.spawnSparks(state, sparkSide * 20, -4, sparkSide * 48, -32, sparkCol, sparkCount);
    }
  } else {
    state._driftSparkAcc = 0;
    if (!offRoad && state.driftCharge >= DRIFT_CHARGE_REQ && state.driftTime >= DRIFT_TIME_REQ) {
      _awardApexDrift(state);
    } else if (offRoad) {
      state.driftCharge = Math.max(0, state.driftCharge - 3.2 * dt);
      state.driftTime = 0;
      state.driftDir = 0;
    } else {
      state.driftCharge = Math.max(0, state.driftCharge - 1.8 * dt);
      if (state.driftCharge <= 0.01) {
        state.driftCharge = 0;
        state.driftTime = 0;
        state.driftDir = 0;
      }
    }
    state.isDrifting = false;
  }

  // Off-road gravel sparks
  if (offRoad && speedRatio > 0.35) {
    state._offroadSparkAcc = (state._offroadSparkAcc || 0) + dt;
    while (state._offroadSparkAcc >= 0.055) {
      state._offroadSparkAcc -= 0.055;
      var side = _rand(state) < 0.5 ? -20 : 20;
      var vx = (_rand(state) - 0.5) * 48;
      Mechanics.spawnSparks(state, side, -2, vx, -24, "orange", 2);
    }
  } else {
    state._offroadSparkAcc = 0;
  }

  return {
    offRoad: offRoad,
    speedRatio: speedRatio,
    roadWidthMult: roadWidthMult,
    steerIn: steerIn,
    dPos: state.speed * dt
  };
}

// =============================================================================
// HIGH-CRAFT REAR-VIEW PIXEL SPORTS CAR RENDERER
// =============================================================================
function renderPlayerCar(ctx, cx, baseY, state, pal, stageAccent) {
  if (!ctx || !state || !pal) return;

  var bal = Mechanics.BALANCE;
  var t = state.time || 0;
  var lean = Mechanics.clamp(state.steerVisual || 0, -1, 1);
  var driftCharge = Mechanics.clamp(state.driftCharge || 0, 0, 1);
  var slip = Mechanics.clamp(state.slipstream || 0, 0, 1);
  var isTurbo = !!state.isTurbo;
  var isBraking = !!state.isBraking;
  var isDrifting = !!state.isDrifting;
  var offRoad = !!state.offRoad;

  var bounce = offRoad
    ? Math.sin(t * 48) * 1.1
    : (isTurbo ? Math.sin(t * 36) * 0.45 : 0);

  var carY = Math.round(baseY + bounce);
  var bodyShift = lean * 4.5;
  var roofShift = lean * 8.0;
  var bx = Math.round(cx + bodyShift);
  var rx = Math.round(cx + roofShift);

  var outline = pal.isLight ? pal.brightFg : pal.darkerBg;
  var darkInk = pal.isLight ? pal.brightFg : pal.darkerBg;
  var hotCore = pal.isLight ? pal.bg : pal.brightFg;
  var bodyMain = pal.brightRed;
  var bodyShade = Mechanics.palColor(pal, "red");
  var accent = stageAccent || pal.accent || pal.brightCyan;

  var baseAlpha = 1.0;
  if ((state.invulnTimer || 0) > 0) {
    baseAlpha = 0.58 + 0.35 * Math.sin(t * 28);
  }

  ctx.save();
  ctx.globalAlpha = baseAlpha;

  // 1. Ground contact shadow (theme-adaptive darkerBg on dark / brightFg ink on light + globalAlpha)
  ctx.fillStyle = darkInk;
  ctx.globalAlpha = baseAlpha * 0.22;
  ctx.fillRect(Math.round(cx - 35 + bodyShift * 0.35), Math.round(baseY - 2), 70, 6);
  ctx.globalAlpha = baseAlpha * 0.42;
  ctx.fillRect(Math.round(cx - 32 + bodyShift * 0.4), Math.round(baseY - 3), 64, 6);
  ctx.globalAlpha = baseAlpha;

  // 2. Peeking outside front tire on sharp turns
  if (Math.abs(lean) > 0.22) {
    var frontTireX = lean < 0
      ? Math.round(cx - 31 + bodyShift * 0.6)
      : Math.round(cx + 25 + bodyShift * 0.6);
    ctx.fillStyle = darkInk;
    ctx.fillRect(frontTireX, carY - 12, 6, 8);
    ctx.fillStyle = pal.muted;
    ctx.fillRect(frontTireX + 1, carY - 10, 4, 1.5);
  }

  // 3. Wide Rear Tires with Animated Scrolling Treads
  var treadOff = Math.floor((state.wheelPhase || 0) * 6) % 4;
  if (treadOff < 0) treadOff += 4;
  var tireLx = Math.round(cx - 28 + bodyShift * 0.35);
  var tireRx = Math.round(cx + 15 + bodyShift * 0.35);
  var tireY = carY - 13;

  ctx.fillStyle = pal.darkerBg;
  ctx.fillRect(tireLx, tireY, 13, 13);
  ctx.fillRect(tireRx, tireY, 13, 13);
  if (pal.isLight) {
    ctx.fillStyle = pal.brightFg;
    ctx.globalAlpha = baseAlpha * 0.82;
    ctx.fillRect(tireLx + 1, tireY + 1, 11, 11);
    ctx.fillRect(tireRx + 1, tireY + 1, 11, 11);
    ctx.globalAlpha = baseAlpha;
  }

  ctx.fillStyle = pal.muted;
  for (var tr = 0; tr < 3; tr++) {
    var ty = tireY + ((tr * 4 + treadOff) % 11);
    ctx.fillRect(tireLx + 2, ty, 9, 1.5);
    ctx.fillRect(tireRx + 2, ty, 9, 1.5);
  }

  // Subtle Apex Drift tire heat glow at rear contact patches
  if (isDrifting || driftCharge > 0.2) {
    ctx.fillStyle = driftCharge >= DRIFT_CHARGE_REQ ? pal.brightYellow : Mechanics.palColor(pal, "orange");
    ctx.globalAlpha = baseAlpha * (0.28 + 0.42 * driftCharge);
    ctx.fillRect(tireLx + 1, carY - 2, 11, 2);
    ctx.fillRect(tireRx + 1, carY - 2, 11, 2);
    ctx.globalAlpha = baseAlpha;
  }

  // 4. Lower Rear Diffuser & Twin Exhaust Pipes
  ctx.fillStyle = darkInk;
  ctx.fillRect(bx - 21, carY - 10, 42, 7);
  ctx.fillStyle = pal.muted;
  ctx.fillRect(bx - 6, carY - 9, 1, 5);
  ctx.fillRect(bx, carY - 9, 1, 5);
  ctx.fillRect(bx + 5, carY - 9, 1, 5);
  // Twin metallic exhaust tips
  ctx.fillStyle = pal.muted;
  ctx.fillRect(bx - 14, carY - 7, 6, 3);
  ctx.fillRect(bx + 8, carY - 7, 6, 3);
  ctx.fillStyle = hotCore;
  ctx.globalAlpha = baseAlpha * 0.55;
  ctx.fillRect(bx - 13, carY - 7, 4, 1);
  ctx.fillRect(bx + 9, carY - 7, 4, 1);
  ctx.globalAlpha = baseAlpha;

  // 5. Multi-Layer Electric Blue/Cyan/BrightFg Turbo Overdrive Jets (or Cruise Pulses)
  if (isTurbo) {
    var flameL = 11 + (Math.floor(t * 42) % 7);
    // Outer electric blue plasma aura
    ctx.fillStyle = Mechanics.palColor(pal, "blue");
    ctx.globalAlpha = baseAlpha * 0.88;
    ctx.fillRect(bx - 15, carY - 5, 8, flameL);
    ctx.fillRect(bx + 7, carY - 5, 8, flameL);
    // Mid bright cyan jet plume
    ctx.fillStyle = pal.brightCyan;
    ctx.globalAlpha = baseAlpha;
    ctx.fillRect(bx - 14, carY - 5, 6, Math.round(flameL * 0.80));
    ctx.fillRect(bx + 8, carY - 5, 6, Math.round(flameL * 0.80));
    // Hot core center + Mach pulse ticks
    ctx.fillStyle = hotCore;
    ctx.fillRect(bx - 13, carY - 5, 4, Math.round(flameL * 0.46));
    ctx.fillRect(bx + 9, carY - 5, 4, Math.round(flameL * 0.46));
    ctx.fillStyle = pal.brightCyan;
    ctx.fillRect(bx - 13, carY - 4 + Math.round(flameL * 0.62), 4, 1.5);
    ctx.fillRect(bx + 9, carY - 4 + Math.round(flameL * 0.62), 4, 1.5);
  } else if ((state.speed || 0) > bal.cruiseSpeed * 0.9 && !isBraking && Math.floor(t * 24) % 2 === 0) {
    ctx.fillStyle = pal.brightYellow;
    ctx.fillRect(bx - 13, carY - 4, 4, 3);
    ctx.fillRect(bx + 9, carY - 4, 4, 3);
    ctx.fillStyle = hotCore;
    ctx.fillRect(bx - 12, carY - 4, 2, 1.5);
    ctx.fillRect(bx + 10, carY - 4, 2, 1.5);
  }

  // 6. Wide-Body OutRun / Testarossa Wedge Chassis
  ctx.fillStyle = bodyMain;
  ctx.beginPath();
  ctx.moveTo(bx - 27, carY - 9);
  ctx.lineTo(bx + 27, carY - 9);
  ctx.lineTo(bx + 24, carY - 20);
  ctx.lineTo(bx - 24, carY - 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Rear deck darker trim band, recessed taillight grille & subtle shoulder highlight
  ctx.fillStyle = bodyShade;
  ctx.fillRect(bx - 25, carY - 13, 50, 3);
  ctx.fillStyle = darkInk;
  ctx.fillRect(bx - 23, carY - 17, 46, 5);
  ctx.fillStyle = hotCore;
  ctx.globalAlpha = baseAlpha * 0.24;
  ctx.fillRect(bx - 22, carY - 19, 44, 1);
  ctx.globalAlpha = baseAlpha;

  // 7. Sloped Cabin & Tinted Rear Windshield (shifts further with roofShift)
  ctx.fillStyle = bodyMain;
  ctx.beginPath();
  ctx.moveTo(bx - 19, carY - 20);
  ctx.lineTo(bx + 19, carY - 20);
  ctx.lineTo(rx + 13, carY - 29);
  ctx.lineTo(rx - 13, carY - 29);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Tinted rear glass with synthwave cyan reflection streaks
  ctx.fillStyle = pal.isLight ? pal.fg : pal.darkerBg;
  ctx.beginPath();
  ctx.moveTo(bx - 14, carY - 20);
  ctx.lineTo(bx + 14, carY - 20);
  ctx.lineTo(rx + 10, carY - 27);
  ctx.lineTo(rx - 10, carY - 27);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.brightCyan;
  ctx.globalAlpha = baseAlpha * 0.55;
  ctx.fillRect(rx - 7, carY - 25, 5, 2);
  ctx.fillRect(rx - 4, carY - 23, 7, 1.5);
  ctx.fillRect(rx + 4, carY - 26, 3, 1);
  ctx.globalAlpha = baseAlpha;

  // 8. Wide Rear Wing Spoiler with Accent Edge (+ Apex Drift Charge Bar)
  ctx.fillStyle = darkInk;
  ctx.fillRect(bx - 19, carY - 21, 2, 3);
  ctx.fillRect(bx + 17, carY - 21, 2, 3);
  // Endplates
  ctx.fillStyle = bodyShade;
  ctx.fillRect(bx - 25, carY - 23, 2, 4);
  ctx.fillRect(bx + 23, carY - 23, 2, 4);
  // Main wing blade
  ctx.fillStyle = bodyMain;
  ctx.fillRect(bx - 24, carY - 22, 48, 3);
  ctx.fillStyle = isTurbo ? pal.brightCyan : accent;
  ctx.fillRect(bx - 24, carY - 22, 48, 1);

  if (driftCharge > 0.12) {
    var dW = Math.round(44 * driftCharge);
    ctx.fillStyle = driftCharge >= DRIFT_CHARGE_REQ ? pal.brightYellow : Mechanics.palColor(pal, "orange");
    ctx.globalAlpha = baseAlpha * (0.65 + 0.35 * driftCharge);
    ctx.fillRect(bx - Math.round(dW * 0.5), carY - 22, dW, 1.5);
    ctx.globalAlpha = baseAlpha;
  }

  // 9. Taillights & Glowing Brake Lights + Bloom
  ctx.fillStyle = pal.brightRed;
  ctx.fillRect(bx - 22, carY - 16, 9, 3.5);
  ctx.fillRect(bx + 13, carY - 16, 9, 3.5);
  ctx.fillStyle = pal.brightYellow;
  ctx.fillRect(bx - 12, carY - 16, 3, 3.5);
  ctx.fillRect(bx + 9, carY - 16, 3, 3.5);

  if (isBraking) {
    ctx.save();
    ctx.globalAlpha = baseAlpha * 0.52;
    ctx.fillStyle = pal.brightRed;
    ctx.beginPath();
    ctx.arc(bx - 17, carY - 14.5, 9, 0, Math.PI * 2);
    ctx.arc(bx + 17, carY - 14.5, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hotCore;
    ctx.globalAlpha = baseAlpha * 0.88;
    ctx.fillRect(bx - 20, carY - 15.5, 5, 1.5);
    ctx.fillRect(bx + 15, carY - 15.5, 5, 1.5);
    ctx.restore();
  }

  // 10. Omarchy Mini License Plate
  ctx.fillStyle = hotCore;
  ctx.fillRect(bx - 6, carY - 16, 12, 4);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(bx - 4, carY - 15, 8, 2);

  // 11. Slipstream Draft Visual: Translucent Cyan Airflow Streamers past Fenders & Spoiler
  if (slip > 0.25) {
    var slipStrength = Mechanics.clamp((slip - 0.25) / 0.75, 0, 1);
    var streamPhase = (t * 16) % 1;
    ctx.save();
    ctx.lineWidth = 1.4;
    for (var sideSign = -1; sideSign <= 1; sideSign += 2) {
      // Lower fender wind-ribbon
      var fx0 = bx + sideSign * 26;
      var fy0 = carY - 19 + streamPhase * 3;
      var fx1 = bx + sideSign * (33 + slipStrength * 5);
      var fy1 = carY - 4 + streamPhase * 5;
      ctx.strokeStyle = pal.brightCyan;
      ctx.globalAlpha = baseAlpha * (0.28 + 0.46 * slipStrength);
      ctx.beginPath();
      ctx.moveTo(fx0, fy0);
      ctx.lineTo(fx1, fy1);
      ctx.stroke();

      // Spoiler vortex streamer
      var sx0 = bx + sideSign * 23;
      var sy0 = carY - 23 + ((streamPhase + 0.5) % 1) * 2.5;
      var sx1 = bx + sideSign * (29 + slipStrength * 6);
      var sy1 = carY - 10 + ((streamPhase + 0.5) % 1) * 4;
      ctx.strokeStyle = pal.brightCyan;
      ctx.globalAlpha = baseAlpha * (0.22 + 0.42 * slipStrength);
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.stroke();

      // Crisp bright leading droplet tick along the slipstream
      ctx.fillStyle = hotCore;
      ctx.globalAlpha = baseAlpha * (0.45 * slipStrength);
      ctx.fillRect(Math.round(fx0 + (fx1 - fx0) * streamPhase), Math.round(fy0 + (fy1 - fy0) * streamPhase), 2, 2);
    }
    ctx.restore();
  }

  // 12. Translucent Invulnerability Shield Ring
  if ((state.invulnTimer || 0) > 0) {
    var pulseR = 31 + Math.sin(t * 20) * 1.5;
    ctx.strokeStyle = pal.brightCyan;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = baseAlpha * 0.55;
    ctx.beginPath();
    ctx.arc(bx, carY - 14, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hotCore;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = baseAlpha * 0.30;
    ctx.beginPath();
    ctx.arc(bx, carY - 14, pulseR - 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
