// ==================================================================== game
const WRAP = 1500, KIND = { rock: 0, metal: 1, ice: 2, volatile: 3 };
const TINTS = [["#8d8176", "#6f675f", "#9a8468", "#77706b"], ["#7d828c", "#8b8a86"], ["#b9d3e2", "#a7c4d6"], ["#5d5048", "#54463f"]].map((a) => a.map(C));
const G = {
  t: 0, phase: "flat", manual: false, sector: 0, loop: 0, kills: 0, goal: 7, score: 0, best: 0, combo: 0, comboT: 0, maxCombo: 0, shield: 100, overclock: 0,
  slow: 1, slowT: 0, shake: 0, jump: null, bannerT: 0, hunterT: 9, huntersLeft: 2, ionT: 5, over: 0, hurtT: 9, rocks: [], chunks: [], bolts: [], hunters: [], boss: null, arcs: [], graceT: 0,
};
const S = { pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, roll: 0, yr: 0, pr: 0, fwd: new V3(1, 0, 0), up: new V3(0, 1, 0), right: new V3(0, 0, 1), q: new Q4(), fireCd: 0, side: 1, warpCd: 0, inv: 0, thrust: 0, drift: 0, speed: 0, dead: false };
const IN = { x: 0, y: 0, thrust: 0, fire: false, warp: false, drift: false };
const tmp = new V3(), tmp2 = new V3(), tmp3 = new V3(), tq = new Q4(), X1 = new V3(1, 0, 0), UP = new V3(0, 1, 0);
const rand3 = (s) => new V3(rng() - .5, rng() - .5, rng() - .5).multiplyScalar(s * 2);

function basis() { const cp = Math.cos(S.pitch); S.fwd.set(cp * Math.cos(S.yaw), Math.sin(S.pitch), cp * Math.sin(S.yaw)); S.right.crossVectors(S.fwd, UP).normalize(); S.up.crossVectors(S.right, S.fwd); _m.makeBasis(S.fwd, S.up, S.right); S.q.setFromRotationMatrix(_m); }
function banner(a, b, sec, cls) { G.bannerT = sec || 2.4; ui.banner(a, b, cls); }
function popup(text, pos, cls) { ui.popup(text, pos, cls); }

function makeRock(pos, r, kind, vel) {
  const t = TINTS[kind], hp = kind === 1 ? 5 : kind === 2 ? 2 : 3;
  const k = { pos: pos.clone(), r, kind, vel: vel || rand3(7).setY((rng() - .5) * 4), q: new Q4().setFromAxisAngle(rng.dir(), rng() * 6), ax: rng.dir(), spin: rng.range(.04, .3) * 16 / r, shape: rng.int(0, SHAPES - 1), hp: Math.ceil(hp * (.6 + r / 40)), hurt: 0, seed: rng(), tint: t[rng.int(0, t.length - 1)].clone().multiplyScalar(rng.range(.85, 1.25)), grazed: 0 };
  k.max = k.hp; G.rocks.push(k); return k;
}
function pickKind() { const k = SECTORS[G.sector].kinds, v = rng(); return v < k[0] ? 0 : v < k[1] ? 1 : v < k[2] ? 2 : 3; }
function spawnField(n, minD, maxD) {
  for (let i = 0; i < n; i++) for (let tr = 0; tr < 12; tr++) {
    const a = rng() * 6.283, d = rng.range(minD, maxD), p = new V3(S.pos.x + Math.cos(a) * d, clamp(S.pos.y * .5 + (rng() + rng() - 1) * 150, -150, 170), S.pos.z + Math.sin(a) * d), r = 12 + 44 * Math.pow(rng(), 1.7);
    if (G.rocks.some((o) => o.pos.distanceTo(p) < o.r + r + 14)) continue; makeRock(p, r, pickKind()); break;
  }
}
const ROCK_TARGET = 42;

// ------------------------------------------------------------------ damage
function addScore(v, pos, label) { const m = 1 + Math.min(9, Math.floor(G.combo / 3)); G.score += v * m; if (pos) popup((label ? label + " " : "") + "+" + v * m, pos); if (G.score > G.best) { G.best = G.score; } }
function bumpCombo(n) { const was = G.combo; G.combo += n || 1; G.comboT = 5; G.maxCombo = Math.max(G.maxCombo, G.combo); if (Math.floor(G.combo / 12) > Math.floor(was / 12)) { G.overclock = 7; banner("OVERCLOCKED", "", 1.4); sfx("over"); } }
function shakeAt(p, amt) { G.shake = Math.min(1.6, G.shake + amt * clamp(1.4 - p.distanceTo(camera.position) / 420, 0, 1)); }

function burstFx(p, r, base, tint, hot) {
  const n = Math.round(10 + r * .7); for (let i = 0; i < n; i++) { const d = rng.dir(), s = rng.range(25, 150) * (.6 + r / 40); emit(0, p.x + d.x * r * .5, p.y + d.y * r * .5, p.z + d.z * r * .5, base.x + d.x * s, base.y + d.y * s, base.z + d.z * s, rng.range(.4, 1.5), rng.range(.10, .26), 9 * hot[0], 9 * hot[1], 9 * hot[2]); }
  const m = Math.round(5 + r * .16); for (let i = 0; i < m; i++) { const d = rng.dir(), s = r * rng.range(.4, 1.5); emit(1, p.x + d.x * r * .45, p.y + d.y * r * .45, p.z + d.z * r * .45, base.x + d.x * s, base.y + d.y * s, base.z + d.z * s, rng.range(1.8, 4.2), r * rng.range(.6, 1.1), tint.r * .8, tint.g * .8, tint.b * .8); }
  emit(2, p.x, p.y, p.z, base.x, base.y, base.z, .32, r * 2.6, 7 * hot[0], 7 * hot[1], 7 * hot[2]);
}
function shatter(k, hitP, dir, byPlayer) {
  const i = G.rocks.indexOf(k); if (i < 0) return; G.rocks.splice(i, 1); const hot = k.kind === 2 ? [.35, .8, 1.1] : [1, .42, .12], sh = shapes[k.shape]; const vol = k.kind === 3;
  for (const [pi, pc] of sh.pieces.entries()) {
    const off = pc.c.clone().multiplyScalar(k.r).applyQuaternion(k.q), p = k.pos.clone().add(off), out = off.clone().normalize(); const near = hitP ? 1 / (1 + p.distanceTo(hitP) / k.r) : .6;
    const v = k.vel.clone().addScaledVector(out, rng.range(5, 13) * (1 + near) * (vol ? 3.4 : 1)); if (dir) v.addScaledVector(dir, 15 * near); v.add(tmp.crossVectors(k.ax, off).multiplyScalar(k.spin));
    G.chunks.push({ pos: p, vel: v, q: k.q.clone(), ax: rng.dir(), spin: rng.range(.3, 2.1) * (vol ? 2 : 1), s: k.r, shape: k.shape, pi, rad: pc.rad * k.r, heat: k.kind === 2 ? .08 : .9, kind: k.kind === 3 ? 0 : k.kind, tint: k.tint, seed: k.seed, life: rng.range(8, 15), t: 0 });
  }
  if (G.chunks.length > 190) G.chunks.splice(0, G.chunks.length - 190);
  burstFx(k.pos, k.r, k.vel, k.tint, hot); flashLight(k.pos, hot[0], hot[1], hot[2], 900 + k.r * k.r * (vol ? 9 : 3.4), vol ? .8 : .5); emit(3, k.pos.x, k.pos.y, k.pos.z, 0, 0, 0, .8, k.r * (vol ? 5 : 2.8), hot[0] * 2.2, hot[1] * 2.2, hot[2] * 2.2);
  shakeAt(k.pos, vol ? .9 : k.r / 65); sfx(vol ? "boom" : "crack", k.pos, k.r);
  if (byPlayer) { const big = k.r >= 20; bumpCombo(big ? 2 : 1); addScore(Math.round((big ? 250 : 120) * (S.drift > .5 ? 2 : 1)), k.pos, S.drift > .5 ? "DRIFT KILL" : ""); if (!SECTORS[G.sector].boss && G.phase === "play") { G.kills++; if (G.kills >= G.goal && !G.jump) sectorClear(k.pos); } }
  if (vol) { const R = k.r * 4.2 + 30; for (const o of G.rocks.slice()) if (o.pos.distanceTo(k.pos) < R + o.r) { o.vel.addScaledVector(tmp.copy(o.pos).sub(k.pos).normalize(), 26); if (o.kind === 3) setTimeoutG(.16, () => shatter(o, null, null, byPlayer)); else hitRock(o, 3, o.pos, null, byPlayer); } for (const h of G.hunters.slice()) if (h.pos.distanceTo(k.pos) < R) killHunter(h); if (S.pos.distanceTo(k.pos) < R * .55) hurt(16, k.pos); }
}
const timers = []; function setTimeoutG(s, f) { timers.push({ t: s, f }); }
function hitRock(k, dmg, p, dir, byPlayer) {
  k.hp -= dmg; k.hurt = 1; if (dir) k.vel.addScaledVector(dir, 40 / k.r); if (k.hp <= 0) return shatter(k, p, dir, byPlayer);
  for (let i = 0; i < 7; i++) { const d = rng.dir().addScaledVector(tmp.copy(p).sub(k.pos).normalize(), 1.1); emit(0, p.x, p.y, p.z, d.x * 55, d.y * 55, d.z * 55, rng.range(.25, .7), .12, 9, 4.5, 1.4); } emit(1, p.x, p.y, p.z, 0, 0, 0, 1.1, 5, k.tint.r, k.tint.g, k.tint.b); sfx("tick", p);
}
function popChunk(c, i) { G.chunks.splice(i, 1); burstFx(c.pos, c.rad, c.vel, c.tint, c.kind === 2 ? [.3, .7, 1] : [1, .45, .15]); sfx("crack", c.pos, c.rad); }
function hurt(d, from) {
  if (S.inv > 0 || S.dead || G.phase !== "play" || G.jump) return; G.shield -= d; G.hurtT = 0; S.inv = .9; G.combo = 0; G.shake = 1.3; post.flash = .20; post.flashCol.setRGB(1, .18, .08); sfx("hurt"); if (from) S.vel.addScaledVector(tmp.copy(S.pos).sub(from).normalize(), 45);
  if (G.shield <= 0) { G.shield = 0; S.dead = true; G.over = .001; ship.visible = false; burstFx(S.pos, 20, S.vel, C("#999999"), [.6, .85, 1]); flashLight(S.pos, .7, .85, 1, 9000, 1.3); G.slow = .22; G.slowT = 1.3; sfx("boom", S.pos); saveBest(); }
}

// -------------------------------------------------------------------- bolts
function fireBolt(p, d, spd, enemy, col, dmg) { if (G.bolts.length < BCAP) G.bolts.push({ p: p.clone(), v: d.clone().multiplyScalar(spd), enemy, col, dmg: dmg || 1, t: 0 }); }
function aimPoint() {   // gentle aim assist with lead: small cone, wider up close
  let best = null, bs = .985; const con = (pos, r, vel, w) => { const d = pos.distanceTo(S.pos); if (d > 760) return; tmp3.copy(pos).addScaledVector(vel, d / 620).sub(S.pos); const l = tmp3.length(), c = tmp3.dot(S.fwd) / l, off = Math.acos(clamp(c, -1, 1)) - Math.atan(r / l); const s = Math.cos(Math.max(0, off)) + w; if (off < .115 && s > bs) { bs = s; best = { p: tmp3.clone().add(S.pos), r, d }; } };
  for (const h of G.hunters) con(h.pos, 6, h.vel, .012); for (const k of G.rocks) con(k.pos, k.r * .6, k.vel, 0);
  if (G.boss && !G.boss.dead) { const B = G.boss; if (B.nodes > 0) { for (const c of B.cells) if (c.node && c.alive) con(c.w, 12, tmp2.set(0, 0, 0), .01); } else con(B.pos, 18, tmp2.set(0, 0, 0), .02); }
  return best;
}
function updateBolts(dt) {
  for (let i = G.bolts.length - 1; i >= 0; i--) {
    const b = G.bolts[i]; b.t += dt; const st = tmp.copy(b.v).multiplyScalar(dt), L = st.length(); let dead = b.t > (b.enemy ? 5 : 1.35); const dir = st.clone().multiplyScalar(1 / L);
    const seg = (c, r) => { tmp2.copy(c).sub(b.p); const h = clamp(tmp2.dot(dir), 0, L); return tmp2.addScaledVector(dir, -h).lengthSq() < r * r; };
    if (!dead) for (const k of G.rocks) if (seg(k.pos, k.r * .93 + (b.enemy ? 0 : 1.6))) { const p = k.pos.clone().addScaledVector(dir, -k.r * .85); if (b.enemy) emit(2, b.p.x, b.p.y, b.p.z, 0, 0, 0, .25, 6, 5, 1, .4); else hitRock(k, b.dmg, p, dir, true); dead = true; break; }
    if (!dead && !b.enemy) for (let q = G.chunks.length - 1; q >= 0; q--) { const c = G.chunks[q]; if (c.t > .35 && seg(c.pos, c.rad + 1.4)) { addScore(40, null); G.comboT = Math.max(G.comboT, 3); popChunk(c, q); dead = true; break; } }
    if (!dead && !b.enemy) for (const h of G.hunters) if (seg(h.pos, 8)) { h.hp -= b.dmg; h.hurt = 1; emit(2, h.pos.x, h.pos.y, h.pos.z, 0, 0, 0, .2, 9, 5, 3, 1.5); if (h.hp <= 0) { killHunter(h); bumpCombo(3); addScore(500, h.pos, "HUNTER"); } dead = true; break; }
    if (!dead && !b.enemy && G.boss && !G.boss.dead) dead = hitBoss(b, dir, L);
    if (!dead && b.enemy && !S.dead && seg(S.pos, 5)) { hurt(13, null); dead = true; }
    b.p.addScaledVector(b.v, dt); if (dead) G.bolts.splice(i, 1);
  }
  const n = G.bolts.length; boltMesh.count = n; for (let i = 0; i < n; i++) { const b = G.bolts[i], d = tmp.copy(b.v).normalize(); tq.setFromUnitVectors(X1, d); _m.compose(b.p, tq, b.enemy ? _s.set(2.6, 1.15, 1.15) : _s.set(9, .3, .3)); boltMesh.setMatrixAt(i, _m); boltMesh.setColorAt(i, b.col); } if (n) { boltMesh.instanceMatrix.needsUpdate = true; boltMesh.instanceColor.needsUpdate = true; }
}
const enemyCol = new THREE.Color(16, 2.6, .8);

// ------------------------------------------------------------------ hunters
function spawnHunter() { if (G.hunters.length >= hunterMeshes.length) return; const a = S.yaw + rng.range(-.7, .7), p = S.pos.clone().add(new V3(Math.cos(a) * 480, rng.range(20, 90), Math.sin(a) * 480)); G.hunters.push({ pos: p, vel: new V3(), fwd: new V3(1, 0, 0), hp: 5 + G.loop * 2, t: rng() * 9, cd: 2.4, burst: 0, hurt: 0, roll: 0, mode: 0, mt: rng.range(6, 8), axis: new V3(Math.cos(a), .12, Math.sin(a)).normalize(), out: new V3() }); emit(2, p.x, p.y, p.z, 0, 0, 0, .6, 60, 6, 1, .5); sfx("warn"); }
function killHunter(h) { const i = G.hunters.indexOf(h); if (i < 0) return; G.hunters.splice(i, 1); burstFx(h.pos, 15, h.vel, C("#555555"), [1, .4, .1]); burstFx(h.pos, 9, h.vel, C("#333333"), [.8, .7, .5]); flashLight(h.pos, 1, .5, .2, 5000, .6); emit(3, h.pos.x, h.pos.y, h.pos.z, 0, 0, 0, .6, 40, 3, 1.4, .5); sfx("boom", h.pos); shakeAt(h.pos, .7); }
function updateHunters(dt) {
  for (const h of G.hunters) {
    h.t += dt; h.hurt = Math.max(0, h.hurt - dt * 6); // Attack: hold a fixed bearing so you can turn and face it. Break: dive past and loop out to a new bearing.
    h.mt -= dt; if (h.mt < 0) { h.mode ^= 1; if (h.mode) { h.mt = rng.range(2.2, 3); h.out.copy(S.pos).sub(h.pos).setY(0).normalize().multiplyScalar(300).add(rand3(90)); } else { h.mt = rng.range(5.5, 8); const a = S.yaw + rng.range(-.8, .8); h.axis.set(Math.cos(a), rng.range(-.08, .2), Math.sin(a)).normalize(); } }
    const want = tmp.copy(S.pos); if (h.mode) want.add(h.out); else want.addScaledVector(h.axis, 175).addScaledVector(tmp2.set(-h.axis.z, 0, h.axis.x), Math.sin(h.t * .8) * 34).addScaledVector(UP, Math.cos(h.t * 1.1) * 14); want.y = clamp(want.y, -110, 140); want.sub(h.pos); const d = want.length(); want.multiplyScalar(Math.min(d * 1.1, 230) / (d + .01));
    for (const k of G.rocks) { tmp2.copy(h.pos).sub(k.pos); const q = tmp2.length() - k.r; if (q < 45) want.addScaledVector(tmp2.normalize(), (45 - q) * 7); } h.vel.lerp(want, 1 - Math.exp(-1.7 * dt)); h.pos.addScaledVector(h.vel, dt);
    const to = tmp2.copy(S.pos).addScaledVector(S.vel, h.pos.distanceTo(S.pos) / 260 * .7).sub(h.pos).normalize(); h.fwd.lerp(to, 1 - Math.exp(-4 * dt)).normalize();
    h.cd -= dt; if (h.cd < 0 && !S.dead && !h.mode && h.pos.distanceTo(S.pos) > 45) { fireBolt(tmp3.copy(h.pos).addScaledVector(h.fwd, 9), h.fwd.clone().add(rand3(.018)).normalize(), 235 + G.loop * 25, true, enemyCol); flashLight(h.pos, 1, .2, .05, 500, .15); sfx("eshot", h.pos); h.burst = (h.burst + 1) % 3; h.cd = h.burst ? .17 : rng.range(2.1, 3.3); }
    if (h.pos.distanceTo(S.pos) < 9) { hurt(20, h.pos); h.hp = 0; } if (rng() < dt * 34) emit(2, h.pos.x - h.fwd.x * 6, h.pos.y - h.fwd.y * 6, h.pos.z - h.fwd.z * 6, 0, 0, 0, .5, 2.6, 2.4, .4, .12);
  }
  for (const h of G.hunters.slice()) if (h.hp <= 0) killHunter(h);
  hunterMeshes.forEach((m, i) => { const h = G.hunters[i]; m.visible = !!h; if (h) { m.position.copy(h.pos); tmp.crossVectors(h.fwd, UP).normalize(); tmp2.crossVectors(tmp, h.fwd); _m.makeBasis(h.fwd, tmp2, tmp); m.quaternion.setFromRotationMatrix(_m); m.rotateX(h.t * .9); } });
}

// --------------------------------------------------------------------- boss
function spawnBoss() {
  const pos = S.pos.clone().addScaledVector(tmp.set(S.fwd.x, 0, S.fwd.z).normalize(), 620); pos.y = 25; G.boss = { pos, yaw: S.yaw, q: new Q4(), nodes: 4, hp: 26 + G.loop * 14, max: 26 + G.loop * 14, cd: 3, t: 0, dead: false, hurt: 0, cells: bossCells.map((c) => ({ node: c.node, local: c.local, alive: true, hp: c.node ? 7 + G.loop * 3 : 4, w: c.local.clone().add(pos), heat: 0, hurt: 0, seed: rng(), cd: rng.range(2, 5), free: null })) };
  for (const k of G.rocks.slice()) if (k.pos.distanceTo(pos) < 190 + k.r) G.rocks.splice(G.rocks.indexOf(k), 1); bossMesh.visible = coreMesh.visible = true; sfx("warn");
}
function freeCell(c, B, kick) { c.alive = false; const o = tmp.copy(c.w).sub(B.pos); const l = o.length() || 1; c.free = { p: c.w.clone(), v: o.clone().multiplyScalar(kick * rng.range(.5, 1.3) / l).add(rand3(kick * .28)), q: B.q.clone(), ax: rng.dir(), spin: rng.range(.3, 1.6) }; c.heat = 1; }
function hitBoss(b, dir, L) {
  const B = G.boss; tq.copy(B.q).invert(); const steps = Math.max(1, Math.ceil(L / 6));
  for (let s = 0; s <= steps; s++) {
    const p = tmp2.copy(b.p).addScaledVector(dir, L * s / steps); if (B.nodes <= 0 && p.distanceTo(B.pos) < 19) { B.hp -= b.dmg; B.hurt = 1; emit(2, p.x, p.y, p.z, 0, 0, 0, .25, 12, 7, 4, 2); sfx("tick", p); if (B.hp <= 0) killBoss(); return true; }
    let q = B.cells.find((c) => c.node && c.alive && c.w.distanceTo(p) < CS * 1.05); if (!q) { const l = tmp3.copy(p).sub(B.pos).applyQuaternion(tq); if (Math.abs(l.x) > CS * .85) continue; const r = Math.round(5 - l.y / CS), c = Math.round(l.z / CS + 5), i = r < 0 || c < 0 || r > 10 || c > 10 ? undefined : cellAt.get(r * 11 + c); if (i === undefined) continue; q = B.cells[i]; if (!q.alive) continue; }
    const hp = p.clone(); q.hp -= b.dmg; q.hurt = 1; q.heat = Math.min(1, q.heat + .16); for (let e = 0; e < 6; e++) { const d = rng.dir().addScaledVector(dir, -1); emit(0, hp.x, hp.y, hp.z, d.x * 60, d.y * 60, d.z * 60, rng.range(.2, .7), .15, 9, 5, 2); } sfx("tick", hp);
    if (q.hp <= 0) { freeCell(q, B, 26); burstFx(q.w, q.node ? 30 : 14, tmp.set(0, 0, 0), C("#777777"), [1, .5, .16]); flashLight(q.w, 1, .5, .2, q.node ? 9000 : 2500, .7); shakeAt(q.w, .5); sfx("boom", q.w); bumpCombo(q.node ? 4 : 1); addScore(q.node ? 1200 : 90, q.w, q.node ? "NODE DOWN" : ""); if (q.node) G.shield = Math.min(100, G.shield + 15); if (q.node && --B.nodes === 0) { banner("SHIELD COLLAPSED", "SHOOT THE HEART", 2.6); for (const c of B.cells) if (c.alive && c.local.length() < CS * 3.3) freeCell(c, B, 70); flashLight(B.pos, 1, .6, .3, 16000, 1); emit(3, B.pos.x, B.pos.y, B.pos.z, 0, 0, 0, 1, 130, 4, 2.2, 1); shakeAt(B.pos, .9); sfx("over"); } } return true;
  } return false;
}
function killBoss() {
  const B = G.boss; B.dead = true; B.deadT = 0; G.slow = .16; G.slowT = 2.2; post.flash = .5; post.flashCol.setRGB(1, .93, .82); for (const c of B.cells) if (c.alive) freeCell(c, B, 75); addScore(8000, B.pos, "CORE DUMPED"); sfx("nova", B.pos); flashLight(B.pos, 1, .72, .4, 38000, 2.4); G.shake = 1.6;
  for (let i = 0; i < 4; i++) emit(3, B.pos.x, B.pos.y, B.pos.z, 0, 0, 0, 1.4 + i * .5, 260 + i * 130, 5, 3, 1.6); for (let i = 0; i < 190; i++) { const d = rng.dir(), s = rng.range(90, 420); emit(0, B.pos.x, B.pos.y, B.pos.z, d.x * s, d.y * s, d.z * s, rng.range(1.2, 3.5), .5, 12, 6, 2); } for (let i = 0; i < 34; i++) { const d = rng.dir().multiplyScalar(rng.range(30, 90)); emit(1, B.pos.x + d.x, B.pos.y + d.y, B.pos.z + d.z, d.x, d.y, d.z, rng.range(2, 4), rng.range(18, 40), .2, .17, .15); }
  for (const h of G.hunters.slice()) killHunter(h); for (const b of G.bolts) if (b.enemy) b.t = 99; setTimeoutG(4.6, () => sectorClear(B.pos, true));
}
function updateBoss(dt) {
  const B = G.boss; if (!B) { bossMesh.visible = coreMesh.visible = false; return; } B.t += dt; B.hurt = Math.max(0, B.hurt - dt * 6); if (!B.dead) { B.yaw += dt * .075; const d = tmp.copy(S.pos).sub(B.pos).setY(0).length(); B.v = damp(B.v || 0, d > 430 ? Math.min((d - 430) * .5, 260) : 0, 1.2, dt); if (B.v > .5) B.pos.addScaledVector(tmp, B.v * dt / d); }   // the Core follows, so the fight cannot be lost behind you
  B.q.setFromAxisAngle(UP, -B.yaw); const f = bossGeo.attributes.iFx.array;
  B.cells.forEach((c, i) => {
    c.hurt = Math.max(0, c.hurt - dt * 7); c.heat = Math.max(0, c.heat - dt * (c.free ? .13 : .25)); let s = 1; if (c.free) { const e = c.free; e.p.addScaledVector(e.v, dt); e.q.premultiply(tq.setFromAxisAngle(e.ax, e.spin * dt)); c.w.copy(e.p); _m.compose(e.p, e.q, _s.set(s, s, s)); } else { c.w.copy(c.local).applyQuaternion(B.q).add(B.pos); _m.compose(c.w, B.q, c.node ? _s.set(1.35, 1.25, 1.25) : _s.set(1, 1, 1)); }
    bossMesh.setMatrixAt(i, _m); f[i * 4] = c.heat; f[i * 4 + 1] = c.free ? 0 : c.node ? 1.5 + Math.sin(B.t * 5 + i) : .12 + .18 * Math.pow(.5 + .5 * Math.sin(B.t * 1.4 - (Math.abs(c.local.y) + Math.abs(c.local.z)) * .035), 3); f[i * 4 + 2] = c.hurt * .5; f[i * 4 + 3] = c.seed;
    if (c.node && c.alive && !S.dead && G.phase === "play") { c.cd -= dt; if (c.cd < 0 && c.w.distanceTo(S.pos) < 800) { c.cd = rng.range(2.3, 3.6) / (1 + G.loop * .2); const d = tmp.copy(S.pos).addScaledVector(S.vel, c.w.distanceTo(S.pos) / 210 * .6).sub(c.w).normalize().clone(); fireBolt(c.w.clone().addScaledVector(d, 24), d, 210, true, enemyCol); flashLight(c.w, 1, .3, .1, 1800, .3); sfx("eshot", c.w); } }
    if (c.alive && S.pos.distanceTo(c.w) < CS * .72 && !S.dead) { hurt(12, c.w); if (!c.node) { freeCell(c, B, 40); sfx("crack", c.w, 20); } S.vel.multiplyScalar(.7).addScaledVector(tmp.copy(S.pos).sub(c.w).normalize(), 45); }
  });
  bossMesh.instanceMatrix.needsUpdate = true; bossGeo.attributes.iFx.needsUpdate = true;
  if (!B.dead && B.nodes === 0) { B.cd -= dt; if (B.cd < 0 && B.pos.distanceTo(S.pos) < 800) { B.cd = 2.7; const a0 = rng() * 6; const to = tmp.copy(S.pos).sub(B.pos).normalize().clone(), r = new V3().crossVectors(to, UP).normalize(), u = new V3().crossVectors(r, to); for (let i = 0; i < 9; i++) { const a = a0 + i / 9 * 6.283, d = to.clone().addScaledVector(r, Math.cos(a) * .17).addScaledVector(u, Math.sin(a) * .17).normalize(); fireBolt(B.pos.clone().addScaledVector(d, 24), d, 190, true, enemyCol); } fireBolt(B.pos.clone().addScaledVector(to, 24), to, 190, true, enemyCol); sfx("eshot", B.pos); } }
  coreMesh.position.copy(B.pos); const o = B.nodes ? 9 : 17; coreMesh.scale.setScalar(B.dead ? Math.max(.001, 17 * (1 - B.t)) * 0 + .001 : o * (1 + .06 * Math.sin(B.t * 6))); coreMat.uniforms.uHurt.value = B.hurt; if (!B.dead) { U.uPL.value[3].set(B.pos.x, B.pos.y, B.pos.z, 2600); U.uPC.value[3].set(1, .55, .2); }
}

// --------------------------------------------------------------- ion storms
function bolt3(a, b, w, col, life) { const n = 13, d = b.clone().sub(a), L = d.length(), r = new V3().crossVectors(d, rng.dir()).normalize(), u = new V3().crossVectors(r, d).normalize(); let p = a.clone(); for (let i = 1; i <= n; i++) { const k = i / n, j = Math.sin(k * 3.14) * L * .085, q = a.clone().addScaledVector(d, k).addScaledVector(r, (rng() - .5) * 2 * j).addScaledVector(u, (rng() - .5) * 2 * j); const m = p.clone().add(q).multiplyScalar(.5), e = q.clone().sub(p); emit(4, m.x, m.y, m.z, e.x * 1.12, e.y * 1.12, e.z * 1.12, life, w, col[0], col[1], col[2]); p = q; } }
function updateIon(dt) {
  if (!SECTORS[G.sector].ion || G.jump) return; G.ionT -= dt;
  if (G.ionT < 0) { G.ionT = rng.range(2.4, 4.2); const c = G.rocks.filter((k) => { const d = k.pos.distanceTo(S.pos); return d > 60 && d < 430 && tmp.copy(k.pos).sub(S.pos).dot(S.fwd) > 0; }); if (c.length > 1) { const a = c[rng.int(0, c.length - 1)]; let b = null, bd = 1e9; for (const k of c) if (k !== a) { const d = k.pos.distanceTo(a.pos); if (d < bd) { bd = d; b = k; } } G.arcs.push({ a, b, t: 0, n: 0 }); sfx("charge", a.pos); } }
  for (let i = G.arcs.length - 1; i >= 0; i--) { const c = G.arcs[i]; c.t += dt; if (c.t < .95) { if (c.t > c.n * .07) { c.n++; bolt3(c.a.pos, c.b.pos, .16, [.5, 1.3, 2.4], .09); } c.a.hurt = c.b.hurt = Math.max(c.a.hurt, c.t * .25); } else { for (let q = 0; q < 3; q++) bolt3(c.a.pos, c.b.pos, q ? .5 : 1.3, q ? [2, 5, 9] : [9, 13, 18], .42 + q * .1); flashLight(tmp.copy(c.a.pos).lerp(c.b.pos, .5), .5, .75, 1, 14000, .45); U.uFlicker.value = 1; sfx("zap", c.a.pos); const ab = tmp.copy(c.b.pos).sub(c.a.pos), L = ab.length(); ab.multiplyScalar(1 / L); tmp2.copy(S.pos).sub(c.a.pos); const h = clamp(tmp2.dot(ab), 0, L); if (tmp2.addScaledVector(ab, -h).length() < 13) hurt(22, null); if (G.rocks.includes(c.a)) hitRock(c.a, 3, c.a.pos, null, false); if (G.rocks.includes(c.b)) hitRock(c.b, 3, c.b.pos, null, false); G.arcs.splice(i, 1); } }
}

// ------------------------------------------------------------- sector flow
function beginSector(i, field) {
  G.sector = i; G.kills = 0; G.goal = SECTORS[i].goal + G.loop * 2; G.huntersLeft = SECTORS[i].hunters + G.loop; G.hunterT = i ? 6 : 13; G.arcs = []; G.boss = null; if (field) { G.rocks = []; G.chunks = []; G.bolts = []; G.hunters = []; S.pos.set(0, 0, 0); applyEnv(i, S.yaw); S.pitch = 0; basis(); spawnField(ROCK_TARGET, 130, WRAP * .5); if (SECTORS[i].boss) spawnBoss(); }
  banner(SECTORS[i].name, SECTORS[i].sub, 3.6, "big"); ui.sector();
}
function sectorClear(pos, boss) { if (G.jump || S.dead) return; if (!boss) { G.slow = .3; G.slowT = 1.1; } addScore(1500 + G.sector * 500, null); G.shield = Math.min(100, G.shield + 35); banner("SECTOR CLEAR", "BLINK DRIVE SPOOLING", 2.4); sfx("clear"); G.jump = { t: -1.7, done: false }; }
function updateJump(dt) {
  const j = G.jump; if (!j) return; j.t += dt; if (j.t < 0) return; if (j.t < 1.5) { const k = j.t / 1.5; post.warp = k * k; S.vel.addScaledVector(S.fwd, dt * 900 * k); if (!j.s) { j.s = 1; sfx("jump"); } if (j.t > 1.35) { post.flash = Math.max(post.flash, (j.t - 1.35) / .15); post.flashCol.setRGB(.92, .97, 1); } }
  else { if (!j.done) { j.done = true; let n = G.sector + 1; if (n >= SECTORS.length) { n = 0; G.loop++; } S.vel.copy(S.fwd).multiplyScalar(260); beginSector(n, true); camSnap = true; } post.warp = Math.max(0, 1 - (j.t - 1.5) / .7); if (j.t > 2.4) { post.warp = 0; G.jump = null; } }
}
function newRun(sector) { timers.length = 0; ui.title(false); ui.mode("play"); Object.assign(G, { score: 0, combo: 0, maxCombo: 0, shield: 100, overclock: 0, loop: 0, over: 0, jump: null, phase: "play", slow: 1, slowT: 0 }); S.dead = false; S.inv = 2; ship.visible = true; S.vel.copy(S.fwd).multiplyScalar(80); post.warp = post.desat = 0; beginSector(sector || 0, true); camSnap = true; ui.over(false); }

// ------------------------------------------------------------- autopilot
const AI = { tgt: null, t: 0, away: false, side: 1, drift: 0, warp: 0 };
function autopilot(dt) {
  AI.t -= dt; const B = G.boss; let p = null;
  if (B && !B.dead) { if (B.nodes) { let bd = 1e9; for (const c of B.cells) if (c.node && c.alive) { const d = c.w.distanceTo(S.pos); if (d < bd) { bd = d; p = c.w; } } } else p = B.pos; } if (G.hunters.length && (!p || G.hunters[0].pos.distanceTo(S.pos) < 260)) p = G.hunters[0].pos;
  if (!p) { if (AI.t < 0 || !G.rocks.includes(AI.tgt)) { let bs = 1e9; AI.tgt = null; for (const k of G.rocks) { const d = tmp.copy(k.pos).sub(S.pos); const l = d.length(), a = Math.acos(clamp(d.dot(S.fwd) / l, -1, 1)); const s = l * (1 + a * 1.4) - k.r * 7 - (k.kind === 3 ? 90 : 0); if (l > k.r + 45 && s < bs) { bs = s; AI.tgt = k; } } AI.t = 5; } if (AI.tgt) p = AI.tgt.pos; }
  // Boss: straight attack runs, then break away past the emblem's face and turn back in
  const bossRun = B && !B.dead && (p === B.pos || !G.hunters.length || p !== G.hunters[0].pos); if (bossRun) { const nrm = tmp2.set(1, 0, 0).applyQuaternion(B.q), d = p.distanceTo(S.pos); if (AI.away) { if (B.pos.distanceTo(S.pos) > 400) AI.away = false; } else if (d < 165) { AI.away = true; AI.side = tmp.copy(S.pos).sub(B.pos).dot(nrm) < 0 ? -1 : 1; } if (AI.away) p = nrm.clone().multiplyScalar(AI.side * 520).add(B.pos).addScaledVector(UP, 40); }
  const want = p ? tmp3.copy(p).sub(S.pos) : tmp3.copy(S.fwd); const dist = want.length(); want.multiplyScalar(1 / dist); const aim = want.dot(S.fwd); const close = bossRun ? 60 : (AI.tgt ? AI.tgt.r + 85 : 90); if (dist < close && p) want.addScaledVector(S.right, .9).addScaledVector(UP, .4).normalize();
  for (const k of G.rocks) { tmp.copy(k.pos).sub(S.pos); const a = tmp.dot(S.fwd); if (a < 0 || a > 190) continue; tmp2.copy(tmp).addScaledVector(S.fwd, -a); const m = tmp2.length(), need = k.r + 17; if (m < need) { want.addScaledVector(tmp2.multiplyScalar(-1 / (m + .1)), (1 - a / 190) * 1.9 * (1 - m / need + .3)); } }
  want.normalize(); IN.x = clamp(angDiff(S.yaw, Math.atan2(want.z, want.x)) * 2.4, -1, 1); IN.y = clamp((Math.asin(clamp(want.y, -1, 1)) - S.pitch) * 2.4, -1, 1); IN.thrust = dist > close * 1.8 ? .85 : dist < close ? -.1 : .35; IN.fire = !(bossRun && AI.away) && aim > .975 && dist < (bossRun ? 720 : 520); AI.drift -= dt; if (AI.drift < -7 && aim > .9 && dist < 210) AI.drift = 1.7; IN.drift = AI.drift > 0; AI.warp -= dt; IN.warp = AI.warp < 0 && dist > 420 && aim > .97; if (bossRun && S.warpCd <= 0 && (AI.away || dist > 300)) for (const b of G.bolts) if (b.enemy && b.p.distanceTo(S.pos) < 55) { IN.warp = true; break; } if (IN.warp) AI.warp = 9;
}

// ------------------------------------------------------------------- flight
function updateShip(dt) {
  S.inv = Math.max(0, S.inv - dt); S.warpCd = Math.max(0, S.warpCd - dt); S.fireCd -= dt; G.overclock = Math.max(0, G.overclock - dt); if (S.dead) { S.vel.multiplyScalar(Math.exp(-dt)); S.pos.addScaledVector(S.vel, dt); return; }
  S.yr = damp(S.yr, IN.x * 1.75, 6, dt); S.pr = damp(S.pr, IN.y * 1.35, 6, dt); S.yaw += S.yr * dt; S.pitch = clamp(S.pitch + S.pr * dt, -1.15, 1.15); if (Math.abs(IN.y) < .05) S.pitch = damp(S.pitch, 0, .22, dt); basis(); S.roll = damp(S.roll, S.yr * .62, 5, dt);
  S.drift = damp(S.drift, IN.drift ? 1 : 0, 9, dt); S.thrust = damp(S.thrust, Math.max(0, .38 + IN.thrust * .62), 5, dt); const cr = IN.thrust > 0 ? 92 + 118 * IN.thrust : 92 + 74 * IN.thrust;
  if (S.drift < .5) S.vel.lerp(tmp.copy(S.fwd).multiplyScalar(cr), 1 - Math.exp(-2.3 * dt)); else S.vel.addScaledVector(S.fwd, Math.max(0, IN.thrust) * 95 * dt).multiplyScalar(Math.exp(-.12 * dt)); const e = SECTORS[G.sector]; if (e.pull) S.vel.addScaledVector(tmp.copy(backUniforms.uBH.value), e.pull * dt);
  // The belt is a slab: past its faces the nose is eased back towards the rocks
  { const over = S.pos.y > 150 ? S.pos.y - 150 : S.pos.y < -130 ? S.pos.y + 130 : 0; if (over && !G.jump) { const k = sat(Math.abs(over) / 70), away = -Math.sign(over) * .22 * k; if ((S.pitch - away) * over > 0) S.pitch = damp(S.pitch, away, 3.6 * k, dt); S.vel.y -= over * dt * 4; } } S.pos.addScaledVector(S.vel, dt); S.speed = S.vel.length();
  if (IN.warp && S.warpCd <= 0 && !G.jump) { const a = S.pos.clone(); S.warpCd = 1.9; S.inv = Math.max(S.inv, .55); let L = 105; for (; L > 25; L -= 10) { const q = tmp.copy(S.pos).addScaledVector(S.fwd, L); if (!G.rocks.some((k) => k.pos.distanceTo(q) < k.r + 11)) break; } S.pos.addScaledVector(S.fwd, L); const c = shipHull.material.uniforms.uGlow.value; for (let i = 0; i < 26; i++) { const p = a.clone().lerp(S.pos, rng()).add(rand3(5)); emit(0, p.x, p.y, p.z, S.fwd.x * 190, S.fwd.y * 190, S.fwd.z * 190, rng.range(.25, .7), .2, c.r * 7, c.g * 7, c.b * 7); } emit(3, a.x, a.y, a.z, 0, 0, 0, .5, 26, c.r * 4, c.g * 4, c.b * 4); emit(2, S.pos.x, S.pos.y, S.pos.z, 0, 0, 0, .22, 13, c.r * 1.6, c.g * 1.6, c.b * 1.6); post.warp = .5; G.shake += .25; sfx("warp"); } IN.warp = false; if (!G.jump) post.warp = Math.max(0, post.warp - dt * 1.7);
  if (IN.fire && S.fireCd <= 0 && !G.jump) { const oc = G.overclock > 0; S.fireCd = oc ? .062 : .112; S.side = -S.side; const m = S.pos.clone().addScaledVector(S.fwd, 4).addScaledVector(S.right, 3.9 * S.side).addScaledVector(S.up, -.4), A = aimPoint(), d = (A ? A.p : tmp.copy(S.pos).addScaledVector(S.fwd, 420)).clone().sub(m).normalize(); const c = shipHull.material.uniforms.uGlow.value; if (!boltCol.set) boltCol.set = 1; boltCol.v.setRGB(c.r * 9 + 3, c.g * 9 + 3, c.b * 9 + 3); fireBolt(m, d, 640, false, boltCol.v, 1); emit(2, m.x, m.y, m.z, S.vel.x, S.vel.y, S.vel.z, .07, 2.6, c.r * 6, c.g * 6, c.b * 6); flashLight(m, c.r, c.g, c.b, 170, .08); sfx("shot"); }
  G.graceT -= dt; for (const k of G.rocks) { const d = tmp.copy(S.pos).sub(k.pos).length(); if (d < k.r * .93 + 4) { const n = tmp.multiplyScalar(1 / d).clone(); hurt(Math.round(14 + clamp(S.speed / 12, 0, 16)), null); S.pos.copy(k.pos).addScaledVector(n, k.r * .93 + 5); const vn = S.vel.dot(n); if (vn < 0) S.vel.addScaledVector(n, -1.7 * vn); k.vel.addScaledVector(n, -20 * 20 / k.r); hitRock(k, 2, S.pos, null, false); break; } else if (d < k.r + 13 && G.graceT < 0 && S.speed > 100 && G.t - k.grazed > 4) { k.grazed = G.t; G.graceT = .35; bumpCombo(1); addScore(80, S.pos, S.drift > .5 ? "DRIFT GRAZE" : "GRAZE"); sfx("graze"); } }
  for (const c of G.chunks) if (c.t > .4 && c.rad > 3 && c.pos.distanceTo(S.pos) < c.rad + 3.5) { const n = tmp.copy(c.pos).sub(S.pos).normalize(); c.vel.addScaledVector(n, 50).addScaledVector(S.vel, .4); c.spin += 2; if (c.rad > 11 && c.t > 1.6) hurt(6, c.pos); }
}
const boltCol = { v: new THREE.Color() };
function placeShip() { ship.position.copy(S.pos); ship.quaternion.copy(S.q); ship.rotateX(S.roll); ship.rotateZ(S.pr * .10); flameMat.uniforms.uPow.value = S.thrust * (1 + (G.jump ? 1.4 : 0)) * (.94 + .06 * Math.sin(U.uTime.value * 70)); shipHull.material.uniforms.uHurt.value = S.inv > 0 && G.hurtT < 1 ? .25 * (Math.sin(G.t * 45) > 0) : 0; }

// ------------------------------------------------------------ rocks + chunks
const frustum = new THREE.Frustum(), sph = new THREE.Sphere();
function updateRocks(dt) {
  const e = SECTORS[G.sector], pull = e.pull ? tmp3.copy(backUniforms.uBH.value).multiplyScalar(e.pull * .5) : null, R = G.rocks;
  for (const k of R) { if (pull) { k.vel.addScaledVector(pull, dt); if (k.vel.lengthSq() > 2400) k.vel.multiplyScalar(.98); } k.pos.addScaledVector(k.vel, dt); k.q.premultiply(tq.setFromAxisAngle(k.ax, k.spin * dt)); k.hurt = Math.max(0, k.hurt - dt * 6); for (const a of ["x", "z"]) { const d = k.pos[a] - S.pos[a]; if (d > WRAP / 2) k.pos[a] -= WRAP; else if (d < -WRAP / 2) k.pos[a] += WRAP; } if (k.pos.y > 190) k.vel.y -= 5 * dt; if (k.pos.y < -160) k.vel.y += 5 * dt; }
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], dx = b.pos.x - a.pos.x, rr = (a.r + b.r) * .9; if (dx > rr || dx < -rr) continue; tmp.copy(b.pos).sub(a.pos); const d = tmp.length(); if (d > rr || d < .01) continue; tmp.multiplyScalar(1 / d); const ma = a.r ** 3, mb = b.r ** 3, v = tmp2.copy(b.vel).sub(a.vel).dot(tmp), sep = (rr - d) / (ma + mb); a.pos.addScaledVector(tmp, -sep * mb); b.pos.addScaledVector(tmp, sep * ma); if (v < 0) { const J = -1.5 * v / (1 / ma + 1 / mb); a.vel.addScaledVector(tmp, -J / ma); b.vel.addScaledVector(tmp, J / mb); if (v < -9) { const p = a.pos.clone().addScaledVector(tmp, a.r * .9); for (let q = 0; q < 8; q++) { const s = rng.dir(); emit(0, p.x, p.y, p.z, s.x * 30, s.y * 30, s.z * 30, .6, .13, 7, 3.4, 1); } emit(1, p.x, p.y, p.z, 0, 0, 0, 2, 9, a.tint.r, a.tint.g, a.tint.b); } } }
  for (let i = G.chunks.length - 1; i >= 0; i--) { const c = G.chunks[i]; c.t += dt; if (c.t > c.life) { G.chunks.splice(i, 1); continue; } if (pull) c.vel.addScaledVector(pull, dt); c.pos.addScaledVector(c.vel, dt); c.vel.multiplyScalar(1 - .10 * dt); c.q.premultiply(tq.setFromAxisAngle(c.ax, c.spin * dt)); c.heat *= Math.exp(-dt * .8); if (c.t < 1.4 && c.rad > 3 && rng() < dt * 5) emit(1, c.pos.x, c.pos.y, c.pos.z, c.vel.x * .3, c.vel.y * .3, c.vel.z * .3, 1.4, c.rad * .9, c.tint.r * .8, c.tint.g * .8, c.tint.b * .8); }
  if (G.phase === "play" && !G.jump && R.length < ROCK_TARGET && !G.boss?.dead) { spawnField(1, WRAP * .36, WRAP * .5); }
}
function drawRocks() {
  for (const m of rockMeshes) m.count = 0; frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const cam = camera.position;
  for (const k of G.rocks) { const d = k.pos.distanceTo(cam); sph.center.copy(k.pos); sph.radius = k.r * 1.3; if (!frustum.intersectsSphere(sph) && k.pos.distanceTo(S.pos) > 170 + k.r) continue; const f = G.phase === "play" ? 1 - smooth(.90, 1, Math.max(Math.abs(k.pos.x - S.pos.x), Math.abs(k.pos.z - S.pos.z)) / (WRAP / 2)) : 1; if (f <= .01) continue; const s = shapes[k.shape]; putRock(d / k.r < 13 ? s.hi : s.lo, k.pos, k.q, k.r * f, 0, k.kind, k.hurt * .16, k.seed, k.tint); }
  for (const c of G.chunks) { sph.center.copy(c.pos); sph.radius = c.rad * 2; if (!frustum.intersectsSphere(sph) && c.pos.distanceTo(S.pos) > 120) continue; const f = 1 - smooth(c.life - 1.6, c.life, c.t); putRock(shapes[c.shape].pieces[c.pi].mesh, c.pos, c.q, c.s * f, c.heat, c.kind, 0, c.seed, c.tint); }
}

// ------------------------------------------------------------------- camera
let camSnap = true, camMode = 0; const cam = { p: new V3(), look: new V3(), up: new V3(0, 1, 0), fov: 62, shot: 0, shotT: 0, anchor: new V3() };
function updateCamera(dt, rawDt) {
  const far = camMode === 1 ? 1.75 : 1; let wp, wl, k = 7.5, fov = 60 + clamp((S.speed - 90) / 120, 0, 1.2) * 13 + post.warp * 22;
  if (!G.manual && G.phase === "play" && !camSnap && !G.jump) { cam.shotT -= rawDt; if (cam.shotT < 0) { cam.shot = cam.shot === 0 ? rng.int(1, 3) : 0; cam.shotT = cam.shot === 0 ? rng.range(9, 14) : rng.range(5, 7); if (cam.shot === 2) cam.anchor.copy(S.pos).addScaledVector(S.fwd, 190).addScaledVector(S.right, rng() < .5 ? 24 : -24).addScaledVector(UP, rng.range(-7, 12)); if (cam.shot) camSnap = true; else camSnap = true; } } else cam.shot = 0;
  if (cam.shot === 1) { const a = U.uTime.value * .22; wp = S.pos.clone().add(new V3(Math.cos(a) * 34, 8 + Math.sin(a * .7) * 6, Math.sin(a) * 34)); wl = S.pos.clone().addScaledVector(S.fwd, 7); fov = 48; k = 30; }
  else if (cam.shot === 2) { wp = cam.anchor.clone(); wl = S.pos.clone(); fov = clamp(3600 / (wp.distanceTo(wl) + 20), 16, 62); k = 30; }
  else if (cam.shot === 3) { wp = S.pos.clone().addScaledVector(S.fwd, 27).addScaledVector(S.right, 12).addScaledVector(UP, 1.5); wl = S.pos.clone().addScaledVector(S.fwd, -12); fov = 56; k = 14; }
  else { const vd = tmp.copy(S.vel).normalize().lerp(S.fwd, 1 - S.drift * .35).normalize(); wp = S.pos.clone().addScaledVector(vd, -27 * far).addScaledVector(S.up, 7.6 * far).addScaledVector(S.right, S.yr * 2.2); wl = S.pos.clone().addScaledVector(S.fwd, 60).addScaledVector(S.up, 5); }
  if (camSnap) { cam.p.copy(wp); cam.look.copy(wl); cam.fov = fov; camSnap = false; } else { cam.p.addScaledVector(S.vel, dt * (cam.shot === 2 ? 0 : .94)); cam.p.lerp(wp, 1 - Math.exp(-k * dt)); cam.look.addScaledVector(S.vel, dt * .94); cam.look.lerp(wl, 1 - Math.exp(-11 * dt)); cam.fov = damp(cam.fov, fov, 5, rawDt); }
  for (const r of G.rocks) { const d = tmp.copy(cam.p).sub(r.pos).length(); if (d < r.r * 1.12 + 2) cam.p.copy(r.pos).addScaledVector(tmp.multiplyScalar(1 / d), r.r * 1.12 + 2); }
  if (G.boss) for (const c of G.boss.cells) if (c.alive || c.free) { const m = CS * 1.15, d = tmp.copy(cam.p).sub(c.w).length(); if (d < m && d > .01) cam.p.addScaledVector(tmp, (m - d) / d); }
  G.shake = Math.max(0, G.shake - rawDt * 1.9); const s = G.shake * G.shake, t = U.uTime.value; camera.position.copy(cam.p).add(tmp.set(Math.sin(t * 71), Math.sin(t * 83 + 1), Math.sin(t * 67 + 2)).multiplyScalar(s * .75)); camera.up.copy(UP).addScaledVector(S.right, cam.shot ? 0 : S.roll * .22).normalize(); camera.lookAt(cam.look); camera.rotateZ(Math.sin(t * 59) * s * .018); if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- game tick
function saveBest() { try { localStorage.setItem(KEY + ":scores", JSON.stringify({ bestScore: G.best })); } catch (_) {} }
function tickGame(raw) {
  if (G.slowT > 0) { G.slowT -= raw; if (G.slowT <= 0) G.slow = 1; } const dt = raw * G.slow; G.t += dt; G.hurtT += dt; U.uTime.value += dt; post.flash = Math.max(0, post.flash - raw * (post.flash > .5 ? 1.1 : 1.9)); U.uFlicker.value = Math.max(0, U.uFlicker.value - raw * 3.5); if (SECTORS[G.sector].ion && rng() < raw * .7) U.uFlicker.value = rng.range(.4, 1);
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const f = timers[i].f; timers.splice(i, 1); f(); }
  if (G.comboT > 0 && (G.comboT -= dt) <= 0) G.combo = 0; if (G.hurtT > 6 && !S.dead) G.shield = Math.min(100, G.shield + dt * 2.2); if (!G.manual) autopilot(dt); updateShip(dt); updateRocks(dt); updateHunters(dt); updateBoss(dt); updateIon(dt); updateBolts(dt); updateJump(raw);
  if (!G.jump && G.huntersLeft > 0 && G.hunters.length < (G.boss ? 1 : 2) + (G.loop ? 1 : 0) && !(G.boss && G.boss.dead) && (G.hunterT -= dt) < 0) { G.huntersLeft--; G.hunterT = rng.range(7, 13); spawnHunter(); }
  if (S.dead) { G.over += raw; post.desat = Math.min(.8, G.over * .5); if (G.over > 1.5 && G.over - raw <= 1.5) { if (G.manual) ui.over(true); } if (!G.manual && G.over > 4) newRun(0); }
  updateFlashes(dt); placeShip(); updateCamera(dt, raw); drawRocks(); followSun(S.pos, 1); moteMat.uniforms.uVel.value.copy(S.vel);
}
function followSun(p) { const q = 340 / 1024 * 8, c = tmp.set(Math.round(p.x / q) * q, Math.round(p.y / q) * q, Math.round(p.z / q) * q).addScaledVector(S.fwd, 60); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(U.uSunDir.value, 450); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); }
