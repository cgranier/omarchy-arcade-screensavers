// ================================================================== bosses
// Each boss is a hull plus a list of loose pieces. [mesh, x, y, z, rx, ry, rz, scale, when]
// "when" is the core health at which the piece is shot off, or the name of the
// weapon pod that takes it along.
const PLATES = {
  northbridge: [...rep(11, (i, t) => ["bfin", t * 110, 8, -40, 0, 0, -t * .5, .74 + .42 * Math.cos(t * 2.6), .16 + .8 * Math.abs(t) * 1.9]), ["slab", -40, 7, -14, 0, 0, .06, 1.05, "left_cannon"], ["slab", 40, 7, -14, 0, 0, -.06, 1.05, "right_cannon"], ["slab", 0, 8, -20, -.1, 0, 0, 1.05, .62], ["slab", -44, -1, 38, 1.15, .25, 0, .95, "left_cannon"], ["slab", 44, -1, 38, 1.15, -.25, 0, .95, "right_cannon"], ["slab", -64, 14, -26, 0, 0, .5, .8, .8], ["slab", 64, 14, -26, 0, 0, -.5, .8, .74], ["slab", -40, 8, 10, .3, 0, .1, .8, .5], ["slab", 40, 8, 10, .3, 0, -.1, .8, .44]],
  ddr5: [...rep(11, (i, t) => ["stick", Math.sin(t * 2.7) * 46, 4 + Math.cos(t * 2.7) * 18, -30 + (i % 2) * 4, -.08, 0, -t * 2.7, 1.02 - Math.abs(t) * .3, .14 + .84 * (1 - Math.abs(t) * 1.9)]), ["slab", -42, 7, 14, .12, 0, 0, .85, "left_pylon"], ["slab", 42, 7, 14, .12, 0, 0, .85, "right_pylon"], ["slab", -74, 14, 0, 0, Math.PI / 2, 0, .9, .7], ["slab", 74, 14, 0, 0, -Math.PI / 2, 0, .9, .6], ["slab", -22, -6, 34, 1.2, 0, 0, .8, .5], ["slab", 22, -6, 34, 1.2, 0, 0, .8, .4]],
  vrm: [["stack", -18, 4, -34, -.16, 0, .08, 1.25, .45], ["stack", 18, 4, -34, -.16, 0, -.08, 1.25, .3], ["stack", -50, 0, -30, -.16, 0, .22, 1, .75], ["stack", 50, 0, -30, -.16, 0, -.22, 1, .66], ...rep(8, (i, t) => ["bfin", Math.sign(t) * (62 + (Math.abs(t) * 8 - .5) * 8), -4, -30 - Math.abs(t) * 6, -.35, 0, -Math.sign(t) * (.35 + Math.abs(t) * .7), .8, .95 - Math.abs(t) * 1.1]), ["slab", -30, 6, 8, .2, .2, .1, .9, "left_turbine"], ["slab", 30, 6, 8, .2, -.2, -.1, .9, "right_turbine"], ["slab", -22, -4, 40, 1, .3, 0, .9, .55], ["slab", 22, -4, 40, 1, -.3, 0, .9, .5]],
  kernel_die: [...rep(10, (i, t) => ["obel", 0, 0, 0, 0, 0, 0, 1, .12 + .84 * (i + .5) / 10]), ["slab", -30, -12, 14, .7, .3, 0, .9, "left_warden"], ["slab", 30, -12, 14, .7, -.3, 0, .9, "right_warden"], ["slab", 0, -13, 18, .8, 0, 0, .8, "cipher_node"]],
};
const PRAD = { slab: 13, bfin: 20, stick: 22, stack: 16, obel: 20 }, POD = { left_cannon: [1.75, 0], left_pylon: [1.6, 0], left_turbine: [2.05, .5], left_warden: [1.55, 0], cipher_node: [1.35, .2] };
const BT = { northbridge: ["orange", "red"], ddr5: ["brightGreen", "cyan"], vrm: ["orange", "orange"], kernel_die: ["brightMagenta", "magenta"] };
const _root = new M4(), _lm = new M4(), _wm = new M4(), _bq = new Q4(), _bp = new V3(), _bs = new V3(), _be = new THREE.Euler(0, 0, 0, "YXZ"), _bo = new V3();
function piece(k, x, y, z, rx, ry, rz, s, tint, g, fl, gk) { _bq.setFromEuler(_be.set(rx, ry, rz)); if (typeof s === "number") _bs.set(s, s, s); else _bs.copy(s); _wm.multiplyMatrices(_root, _lm.compose(_bp.set(x, y, z), _bq, _bs)); if (k) meshM(k, _wm, tint, g, fl || 0, gk === undefined ? 1 : gk); return _wm; }
const worldOf = (x, y, z) => _bo.set(x, y, z).applyMatrix4(_root);
const pop01 = (t) => { const u = sat(t), q = u - 1; return u <= 0 ? 0 : 1 + 2.7 * q * q * q + 1.7 * q * q; };   // eases in with an overshoot
function bossState(b) { if (b.v) return b.v; const v = b.v = { off: new Set(), ev: new Set(), steps: [], lastX: b.x, walk: 0, pl: PLATES[b.type].map((p, i) => ({ p, i, m: new M4() })) }; return v; }
const once = (v, n, f) => { if (!v.ev.has(n)) { v.ev.add(n); f(); } };

// Where the hull is: entrance, fight and death all come down to one matrix
function bossPose(b, v, t, dead) {
  const e = b.entering ? b.age : 99, x = wx(b.x), z = wz(b.y), T0 = b.type; let y = FH + (T0 === "northbridge" ? 6 : T0 === "kernel_die" ? 8 + Math.sin(t * 1.3) * 3 : 2 + Math.sin(t * 1.7) * 1.5), rx = 0, rz = clamp((G.bossVx || 0) / 60, -1, 1) * -.12, ry = clamp((G.bossVx || 0) / 60, -1, 1) * .10, sy = 1;
  if (e < 90) {
    if (T0 === "northbridge") { const u = sat((e - .7) / 1.7), jerk = u > 0 && u < 1 ? Math.floor(u * 6) / 6 + smooth(0, .4, u * 6 % 1) / 6 : u; y += lerp(-112, 0, u < 1 ? jerk * jerk * .55 : 1) + (e > 2.4 ? Math.sin(sat((e - 2.4) / .55) * Math.PI) * 26 - (1 - sat((e - 2.4) / .22)) * 50 : 0); rz += Math.sin(e * 31) * .035 * (u > 0 && u < 1 ? 1 : 0); rx = -.22 * smooth(2.3, 2.6, e) * (1 - smooth(2.7, 3.4, e)); }
    else if (T0 === "ddr5") { y += lerp(-46, 0, pop01(e / .9)); }
    else if (T0 === "vrm") { const u = sat((e - .5) / .95); y += u < 1 ? lerp(330, -6, u * u) : -6 * (1 - smooth(1.45, 2.2, e)) + Math.sin((e - 1.45) * 16) * 5 * Math.exp(-(e - 1.45) * 4); rx = u < 1 ? .28 * (1 - u) : 0; }
    else { sy = Math.max(.01, smooth(.9, 2.3, e)); y += -16 * (1 - sy); ry += (1 - smooth(.9, 2.6, e)) * 2.4; }
  }
  if (T0 === "northbridge" && e > 90 && !dead) y += Math.abs(rz) * 62;
  if (dead) { const c = flow.clr; y -= smooth(.4, 2.3, c) * 13; rx += Math.sin(c * 23) * .02 * Math.min(1, c) + smooth(1, 2.3, c) * .10; rz += smooth(.6, 2.3, c) * .20 + Math.sin(c * 31) * .018; }
  _bq.setFromEuler(_be.set(rx, ry, rz)); _root.compose(_bp.set(x, y, z), _bq, _bs.set(1, sy, 1)); return { x, y, z, e, sy };
}
function shed(b, v, q, kick) { v.off.add(q.i); const w = q.m, x = w.elements[12], y = w.elements[13], z = w.elements[14], cx = wx(b.x), k = kick || 1, r = PRAD[q.p[0]] * q.p[7]; const side = Math.sign(x - cx) || (frng() < .5 ? -1 : 1); chunk(q.p[0], w, q.tint || GREY, U.uGlow.value, side * (30 + frng() * 60) * k + (x - cx) * .4, 50 + frng() * 60, (18 + frng() * 60) * k, r); const h = PRAD[q.p[0]] > 15 ? 22 : 0; blast(x, y + h, z, V0, 22, .45); derez(x, y + h, z, V0, 9, 80, 14); sfx("clack"); }

function entrance(b, v, P, t, dt) {   // set pieces that belong to the arrival only
  const e = b.age, c = U.uGlow.value, sp = Levels.getSector(b.sectorIdx).scrollSpeed * .55, st = G.st;
  if (b.type === "northbridge") {
    v.sock = (v.sock === undefined ? -2.4 * sp : v.sock) + sp * dt; if (P.z + v.sock < 300) { _root.makeTranslation(wx(AW / 2), 0, P.z + v.sock); piece("socket", 0, 0, 0, 0, 0, 0, 1, GREY, c, 0, e < 2.4 ? 1 + Math.sin(t * 40) * .5 : .25); }
    if (e > .6 && e < 2.5) { R.shake = Math.max(R.shake, 1.1); for (let i = 0; i < 5; i++) { const a = frng() * 6.28, sx = P.x + Math.cos(a) * 72, sz = P.z + Math.sin(a) * 46; jag(sx, 2, sz, P.x + Math.cos(a) * 60, 30 + frng() * 22, P.z + Math.sin(a) * 36, 4, 6, 1.1, key("brightCyan"), 2.4, i * 3); light(sx, sz, 44, 7, key("brightCyan"), 1.2); if (frng() < .4) derez(sx, 3, sz, key("brightYellow"), 1, 70, 6); } }
    if (e > .7) once(v, "tear", () => sfx("tear")); if (e > 2.4) once(v, "out", () => { sfx("slam"); sfx("roar"); post.flash = .25; post.flashCol.copy(c); R.shake = 5; blast(P.x, 16, P.z, c, 110, .8); derez(P.x, 8, P.z, key("brightYellow"), 60, 150, 120); hurt(P.x, P.z, 190, 90); Mechanics.spawnShockwave(st, b.x, b.y, 150, "brightCyan", 3); });
  } else if (b.type === "ddr5") { once(v, "rise", () => { sfx("rise"); R.shake = 2; hurt(P.x, P.z, 100, 40); }); if (e > 3.05) once(v, "out", () => { sfx("roar"); R.shake = 3; post.flash = .2; post.flashCol.copy(c); blast(P.x, 40, P.z, c, 90, .7); Mechanics.spawnShockwave(st, b.x, b.y, 130, "brightGreen", 3); }); }
  else if (b.type === "vrm") {
    if (e < 1.45) { const u = sat(e / 1.45); ring(P.x, 1.6, P.z, 40 + 60 * (1 - u), key("brightRed"), 2 * u + .3, .9, .06, 8); light(P.x, P.z, 160, 60, V0, u * 1.4); streak(P.x - 60, P.y + 30, P.z, P.x - 60, P.y + 150, P.z, 5, V0, 1.6, 1, .5); streak(P.x + 60, P.y + 30, P.z, P.x + 60, P.y + 150, P.z, 5, V0, 1.6, 1, .5); }
    else once(v, "out", () => { sfx("slam"); R.shake = 8; post.flash = .3; post.flashCol.copy(V0); blast(P.x, 6, P.z, V0, 130, .9); derez(P.x, 4, P.z, V0, 90, 170, 150); hurt(P.x, P.z, 230, 120); Mechanics.spawnShockwave(st, b.x, b.y, 180, "orange", 4); for (let i = 0; i < 5; i++) fire(P.x + (frng() - .5) * 190, (P.z + (frng() - .5) * 90 + 1616 - U.uScroll.value + PERIOD) % PERIOD, 9); }); if (e > 2.2) once(v, "roar", () => sfx("roar"));
  } else {
    if (e < 2.4) { for (let i = 0; i < 7; i++) { const a = t * 3 + i * .9, r = 120 * (1 - e / 2.6) + 8; streak(P.x + Math.cos(a) * r, 4 + i * 13 * e / 2.4, P.z - 20 + Math.sin(a) * r * .6, P.x + Math.cos(a - .5) * r, 2 + i * 13 * e / 2.4, P.z - 20 + Math.sin(a - .5) * r * .6, 1.4, c, 2, 1, 1); } light(P.x, P.z, 170, 40, c, .5 + e * .5); }
    once(v, "rise", () => { sfx("riser"); hurt(P.x, P.z, 110, 60); }); if (e > 2.75) once(v, "out", () => { sfx("roar"); R.shake = 3.5; post.flash = .3; post.flashCol.copy(c); blast(P.x, 34, P.z, c, 100, .8); Mechanics.spawnShockwave(st, b.x, b.y, 160, "brightMagenta", 3); });
  }
}

function drawBoss(st, t, dt) {
  if (st.boss) G.wreck = st.boss; const dead = !st.boss && st.phase === "sectorClear", b = st.boss || (dead ? G.wreck : null); if (!b) return; const v = bossState(b); if (dead && flow.boom) return bossGone(b, v);
  const P = bossPose(b, v, t, dead), acc = U.uGlow.value, [pk, ck] = BT[b.type], hp = clamp(b.coreHp / b.coreMaxHp, 0, 1), rage = b.phase === 3, live = b.parts.filter((p) => p.hp > 0), e = P.e, hx = P.x, tint = acc.clone().lerp(GREY, .62), hurtF = b.coreFlash > .06 && live.length === 0 ? 1 : 0, die = dead ? flow.clr : 0, pulse = dead ? .4 + 2.6 * frng() : rage ? 1.3 + .7 * Math.sin(t * 13) : .8 + .25 * Math.sin(t * 4);
  if (b.entering) { entrance(b, v, P, t, dt); bossPose(b, v, t, dead); } else if (v.sock !== undefined && P.z + v.sock < 300) { v.sock += Levels.getSector(b.sectorIdx).scrollSpeed * .55 * dt; _root.makeTranslation(wx(AW / 2), 0, P.z + v.sock); piece("socket", 0, 0, 0, 0, 0, 0, 1, GREY, acc, 0, .25); bossPose(b, v, t, dead); }
  const hot = rage || dead ? V0 : acc; piece("hull_" + b.type, 0, 0, 0, 0, 0, 0, 1, tint, hot, 0, pulse);
  const low = 1 - sat((P.y - 60) / 120); for (const [q, r] of [[0, 62], [-50, 46], [50, 46]]) shadow(hx + q, Math.max(0, P.y), P.z, r, .8 * low); light(hx, P.z + 26, 190, 50, hot, (.6 + .3 * pulse) * low);

  // legs: alternating tripods, planted while the body travels
  if (b.type === "northbridge") { v.walk += (1.3 + Math.abs(G.bossVx || 0) * .10) * dt * (e < 2.4 ? 5 : 2); for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, j = i % 3, ph = v.walk + (i % 2 ? Math.PI : 0) + j * .3, up = Math.max(0, Math.sin(ph)), grow = smooth(2.2, 2.6, e), cr = dead ? smooth(.5, 2.2, die) * .5 : 0; piece("bleg", s * 66, 0, (j - 1) * 34 - 4, 0, (s < 0 ? Math.PI : 0) + Math.cos(ph) * .22 * s - (j - 1) * .34 * s, up * .24 + (1 - grow) * -1.1 + cr, 1, GREY, hot, 0, 1.4); if (e > 90 && v.steps[i] && up === 0) { const w = worldOf(s * 95, 0, (j - 1) * 46); ring(w.x, 1.5, w.z, 12, acc, 1.6, .8, .2); derez(w.x, 2, w.z, GREY, 2, 40, 6); sfx("step"); R.shake = Math.max(R.shake, .5); hurt(w.x, w.z, 10, 12); } v.steps[i] = up > 0; } }

  // armour and other loose pieces
  const N = PLATES[b.type].length; let burn = 0; const smokes = [];
  for (const q of v.pl) {
    const [k, x, y, z, rx, ry, rz, s, when] = q.p; let gk = 1, m; q.tint = k === "slab" || k === "bfin" ? tint : GREY;
    if (k === "stick") { const w = (t * 1.6 - Math.abs(q.i - 5) * .16) % 1.6; gk = rage ? 1 + 2 * (Math.floor(t * 14 + q.i * 3) % 2) : .5 + 2.6 * Math.max(0, 1 - Math.abs(w - .3) * 4); }
    if (k === "obel") { const n = 10, a = t * (rage ? 1.0 : .42) + q.i / n * 6.2832, r = 92 * (.25 + .75 * smooth(1.6, 3, e)), lift = 8 + Math.sin(t * 1.1 + q.i * 1.9) * 9 - 90 * (1 - smooth(.3 + q.i * .08, 1.4 + q.i * .08, e)); if (v.off.has(q.i)) continue; m = piece(k, Math.cos(a) * r, 26 + lift, -26 + Math.sin(a) * r * .52, 0, -a * .4, Math.sin(a * 2) * .1, .8 + (q.i % 3) * .14, GREY, hot, 0, pulse * 1.2); q.m.copy(m); }
    else {
      if (v.off.has(q.i)) { if (e > 90 && burn < 7 && (q.i * 7) % 3 !== 1) { burn++; smokes.push([x, y + 3, z]); } continue; }
      let ax = x, ay = y, az = z, f = 1; if (e < 90 && b.type === "ddr5") { const at0 = k === "stick" ? .85 + q.i * .17 : 2.5 + (q.i - 11) * .08; f = sat((e - at0) / .34); if (f <= 0) continue; const s0 = (q.i % 2 ? 1 : -1), g = 1 - f * f; ax += s0 * 330 * g; ay += 60 * g; az += 40 * g; if (f >= 1) once(v, "k" + q.i, () => { const w = worldOf(x, y + 6, z); blast(w.x, w.y, w.z, acc, 24, .3); derez(w.x, w.y, w.z, acc, 5, 60, 10); sfx("clack"); R.shake = Math.max(R.shake, 1.3); }); else gk = 2.5; }
      m = piece(k, ax, ay, az, rx + (k === "stick" && f < 1 ? (1 - f) * 5 : 0), ry, rz, s, q.tint, hot, hurtF && (q.i % 4 === 0), gk * (dead ? pulse : 1)); q.m.copy(m); if (k === "stack" && e > 1.5) { const w = _bo.set(0, 46, 0).applyMatrix4(m); for (let j = 0; j < 3; j++) { const u = (t * 1.8 + j / 3 + q.i * .37) % 1; glow(w.x, w.y + u * 34, w.z - u * 16, (7 + u * 9) * s, V0, (rage ? 1.7 : .8) * (1 - u)); } }
    }
    if (e > 90 && !dead && (typeof when === "string" ? !live.some((p) => p.id === when) : hp < when)) shed(b, v, q); else if (dead && die > .25 + (q.i * 7 % N) / N * 1.9) shed(b, v, q, 1.6);
  }
  for (const s of smokes) { const w = worldOf(...s), f = .7 + .3 * Math.sin(t * 21 + s[0]); glow(w.x, w.y, w.z, 15 * f, V0, 1.1 * f); for (let j = 0; j < 2; j++) { const u = (t * .9 + j * .5 + s[0] * .1) % 1; streak(w.x + Math.sin(u * 6 + s[2]) * 4, w.y + u * 40, w.z, w.x + Math.sin(u * 6 + s[2]) * 4, w.y + u * 40 + 4, w.z - 2, .8 * (1 - u) + .2, V0, 2 * (1 - u), 1, .4); } }

  // weapon pods
  for (const p of b.parts) {
    const n = p.id.replace("right_", "left_"), [s, tilt] = POD[n], ap = smooth(2.0, 2.7, e), w0 = worldOf(p.ox, 2, p.oy), wx0 = w0.x, wy0 = w0.y, wz0 = w0.z;
    if (p.hp <= 0) { once(v, p.id, () => { chunk(n, piece(null, p.ox, 4, p.oy, 0, 0, 0, s), key(pk).clone().lerp(GREY, .4), V0, Math.sign(p.ox || frng() - .5) * (60 + frng() * 50), 95, 45, 20); blast(wx0, wy0, wz0, V0, 62, .7); derez(wx0, wy0, wz0, V0, 46, 130, 26); sfx("boom"); R.shake = 4; post.flash = .15; post.flashCol.copy(V0); }); const f = .7 + .3 * Math.sin(t * 17 + p.ox); glow(wx0, wy0, wz0, 24 * f, V0, 1.3); light(wx0, wz0, 70, 14, V0, .9); if (frng() < .2) derez(wx0, wy0, wz0, V0, 1, 60, 10); continue; }
    if (ap <= 0) continue; const c = key(p.id === "cipher_node" ? "brightRed" : pk), ch = p.chargeGlow > 0, g = ch ? key("brightYellow") : b.type === "ddr5" ? key("brightCyan") : c, tn = c.clone().lerp(GREY, .45); piece(n, p.ox, 2 - (1 - ap) * 20, p.oy, tilt, n === "left_warden" ? t * .8 * Math.sign(p.ox) : 0, 0, s * ap, tn, g, p.flash, ch ? 3 : 1.1); if (n === "left_turbine") { _lm.makeRotationFromEuler(_be.set(tilt, 0, 0)); _lm.setPosition(p.ox, 2, p.oy); _wm.multiplyMatrices(_root, _lm); _lm.makeRotationY(p.spin * (e < 90 ? sat((e - 2) / 1.2) : 1) * 1.6).scale(_bs.set(s * ap, s * ap, s * ap)).setPosition(0, 5, 0); _wm.multiply(_lm); meshM("blades", _wm, GREY, g, p.flash, 1); glow(wx0, wy0 + 6, wz0, 40, V0, ch ? 1.4 : .45); }
    if (b.type === "kernel_die") { const w = worldOf(0, 20, 0); jag(w.x, w.y, w.z, wx0, wy0 + 8, wz0, 8, 5, 1.2, key(p.id === "cipher_node" ? "brightRed" : "brightCyan"), 1.5, p.ox); } if (ch) glow(wx0, wy0, wz0 + 24, 32, g, 1.6); light(wx0, wz0 + 16, 80, 16, g, ch ? 1.6 : .6);
  }

  // the core
  const cy = b.type === "kernel_die" ? 24 : b.type === "northbridge" ? 16 : b.type === "vrm" ? 9 : 4, cz = b.type === "kernel_die" ? b.coreOy + 4 : b.coreOy, cc = key(rage ? "brightRed" : ck), on = b.type === "kernel_die" ? smooth(2.4, 2.9, e) : 1, pl = st.player, k = pulse * (.35 + b.phase * .2) * on; let rx = b.type === "northbridge" ? .5 : 0, ry = b.type === "ddr5" ? t * .7 : 0;
  if (b.type === "kernel_die") { const w = worldOf(0, cy, cz), dx = wx(pl.x) - w.x, dz = wz(pl.y) - w.z; ry = Math.atan2(dx, dz) * .8; rx = Math.atan2(w.y - FH, Math.hypot(dx, dz)) + .1; } if (dead) { rx += Math.sin(die * 30) * .1; ry += die * (b.type === "vrm" ? 9 : 1); }
  const guard = live.length > 0; piece("head_" + b.type, 0, cy, cz, rx, ry, 0, .55 + .45 * on, cc.clone().lerp(GREY, .3), rage ? key("brightYellow") : key(b.type === "vrm" ? "orange" : b.type === "kernel_die" ? "brightRed" : "brightCyan"), b.coreFlash, k); const w = worldOf(0, cy + 6, cz + 8), X = w.x, Y = w.y, Z = w.z;
  if (guard && e > 3) for (let i = 0; i < live.length; i++) ring(X, FH + 4 + i * 11, wz(b.y) + b.coreOy, 40 + i * 5 + Math.sin(t * 3 + i) * 1.5, key(["brightCyan", "brightMagenta", "brightRed"][i]), 1.3 + (b.coreFlash > 0 ? 2 : 0), .8, .04, 5); glow(X, Y, Z, 40 + b.phase * 8, cc, (.08 + .10 * b.phase) * pulse * on); light(X, Z + 20, 120, 24, cc, (.6 + .4 * b.phase) * on);

  if (dead) return dying(b, v, X, Y, Z, die, dt);
  for (const g of b.telegraphs) { const u = 1 - clamp(g.timer / Math.max(.01, g.maxTimer), 0, 1), c = key(g.colorKey), x0 = wx(g.x1), z0 = wz(g.y1), dx = Math.cos(g.angle), dz = Math.sin(g.angle), x1 = x0 + dx * g.length, z1 = z0 + dz * g.length, q = .55 + .45 * Math.sin(t * 28); streak(x0, FH, z0, x1, FH, z1, 1 + u * 1.3, c, (.9 + u * 1.8) * q, 1, u * 2); if (g.width >= 10) for (const s of [-.5, .5]) streak(x0 - dz * g.width * s, 2, z0 + dx * g.width * s, x1 - dz * g.width * s, 2, z1 + dx * g.width * s, .8, c, .5 + u * 1.2, 1, 0); ring(x0, FH, z0, 5 + (1 - u) * 26, c, 2, .9, .12); glow(x0, FH, z0, 10 + u * 26, c, u * 2); light(x0, z0, 70, 12, c, u * 1.6); }
  for (const m of b.beams) beam(wx(m.x1), wz(m.y1), wx(m.x2), wz(m.y2), m.width * .55, key(m.colorKey), clamp(m.timer / Math.max(.01, m.maxTimer) * 2.2, .25, 1));
}
// Death: it comes apart for two seconds, then the core goes and takes the district with it
function dying(b, v, x, y, z, c, dt) {
  const f = sat(c / 2.3), g = key("brightYellow"); R.shake = Math.max(R.shake, .6 + f * 2.4); if (frng() < dt * (7 + f * 16)) { const ex = x + (frng() - .5) * 150, ey = 12 + frng() * 60, ez = z - 14 + (frng() - .5) * 70; blast(ex, ey, ez, frng() < .5 ? V0 : g, 18 + frng() * 26, .45); derez(ex, ey, ez, V0, 6, 110, 14); sfx(frng() < .4 ? "boom" : "clear2"); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + c * (i % 2 ? .5 : -.4), on = sat((f - i * .09) * 5), L = (60 + 230 * f) * on; if (on <= 0) continue; streak(x, y, z, x + Math.cos(a) * L, y + (.25 + .5 * Math.abs(Math.sin(i * 1.7))) * L * .8, z + Math.sin(a) * L * .55, 2 + f * 5, i % 3 ? g : WHITE, 1.1 * on, 1, .8); } glow(x, y, z, 40 + 110 * f * f, WHITE, .5 + 2.4 * f * f); light(x, z, 200, 60, g, 1 + 2 * f);
  if (c >= 2.3) { flow.boom = 1; const st = G.st; sfx("slam"); sfx("bossko"); post.flash = 1.1; post.flashCol.copy(WHITE); R.shake = 10; G.slow = .35; G.slowT = .5; for (const q of v.pl) if (!v.off.has(q.i)) shed(b, v, q, 2); for (const [r, cc, l] of [[190, U.uGlow.value, 1.2], [130, V0, 1], [70, WHITE, .7]]) blast(x, 24, z, cc, r, l); derez(x, 26, z, U.uGlow.value, 190, 190, 110); derez(x, 26, z, V0, 170, 150, 80); shockCity(x, z, 430, 760); Mechanics.spawnShockwave(st, b.x, b.y, 230, "brightYellow", 5); Mechanics.spawnShockwave(st, b.x, b.y, 160, "brightCyan", 4); v.bx = x; v.bz = z; ui.banner("SECTOR CLEAR", "", "", 1.9); }
}
function bossGone(b, v) { const c = flow.clr - 2.3, x = v.bx, z = v.bz; if (c < 1.6) { const r = 430 * c, k = 1 - c / 1.6; ring(x, 6, z, r, U.uGlow.value, 3 * k, k, .05); ring(x, 14, z, r * .8, V0, 2 * k, k, .08); ring(x, FH, z, r * .5, WHITE, 1.4 * k, k, .03); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; light(clamp(x + Math.cos(a) * r, -190, 190), clamp(z + Math.sin(a) * r, -190, 190), 80, 20, V0, 1.4 * k); } glow(x, 20, z, 110 * k + 10, V0, 1.6 * k); } }
