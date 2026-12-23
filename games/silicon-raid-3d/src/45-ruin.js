// ============================================================ destruction
// Every component on the board can break. The CPU decides what gets hit; the
// vertex shader (RUIN) does the falling, so a whole street costs one attribute.
const props = [], pBuck = Array.from({ length: 32 }, () => []), R = { pend: [], stray: [], fires: [], chunks: [], caps: [], chain: 0, chainT: 0, count: 0, shake: 0, dirty: 0, baked: 0, stage: 0 };
const SMALL = new Set(["smd", "mlcc", "res", "chip", "xtal", "port", "head", "fet", "rotor", "cross", "wire", "toroid"]), TIPS = new Set(["dimm", "spread", "tower", "mono"]);
function clearProps() { props.length = 0; for (const b of pBuck) b.length = 0; R.pend.length = R.stray.length = R.fires.length = R.caps.length = 0; }
function addProp(k, i, x, z, w, h, d, o) {
  if (o.rot && Math.abs(Math.sin(o.rot)) > .7) [w, d] = [d, w]; const kind = k === "ihs" ? 4 : TIPS.has(k) && h > 14 || h > 1.15 * Math.min(w, d) && h > 30 ? 1 : SMALL.has(k) ? 2 : 3;
  const p = { k, i, x, z, w, h, d, kind, hp: kind === 2 ? 5 + w * .12 : kind === 1 ? 8 + h * .38 : 12 + h * .3, dead: false, cap: o.cap || 0, tint: o.tint || GREY, flash: 0 }; props.push(p); pBuck[Math.floor(z / 64) & 31].push(p); if (p.cap) R.caps.push(p); return p;
}
const propZ = (p) => (p.z + U.uScroll.value) % PERIOD - 1616, V0 = new THREE.Color(1, .42, .1);
// Volatile capacitors stand in the lane. Shoot one and it takes its surroundings with it.
function placeCaps(r) {
  const vc = new THREE.Color("#ff5a2a"); for (let i = 0; i < 20; i++) { let x = 0, z = 0; for (let t = 0; t < 12; t++) { x = r.range(-98, 98); z = i * PERIOD / 20 + r.range(0, 70); let ok = true; near(x, z - 1616 + U.uScroll.value, 13, () => { ok = false; }); if (ok) break; } put("can", x, 0, z, 17, 15.5, 17, { tint: vc, glow: 2, second: 1, cap: 1 }); }
}
function near(x, z, r, f) {   // calls f(prop, distance to its footprint) for standing parts; z is in the scrolled world
  const bz = z + 1616 - U.uScroll.value, a = Math.floor((bz - r - 100) / 64), b = Math.floor((bz + r + 100) / 64);
  for (let i = a; i <= b; i++) for (const p of pBuck[i & 31]) { if (p.dead) continue; let dz = Math.abs(((p.z - bz) % PERIOD + PERIOD * 1.5) % PERIOD - PERIOD / 2) - p.d / 2; const dx = Math.max(Math.abs(x - p.x) - p.w / 2, 0); if (dz < 0) dz = 0; if (dx > r || dz > r) continue; const d = Math.hypot(dx, dz); if (d <= r) f(p, d); }
}
function mark(p, a, delay, kind) { p.dead = true; R.dirty = Math.max(R.dirty, U.uTime.value + (delay || 0) + .75 + p.h * .008); const h = parts[p.k].A.iHit; h.setXYZW(p.i, U.uTime.value + (delay || 0), a, kind || p.kind, Math.random()); h.addUpdateRange(p.i * 4, 4); h.needsUpdate = true; }
function fell(p, a, depth, quiet) {
  if (p.dead) return; if (p.cap) return popCap(p, depth); const z = propZ(p), seen = z > -900 && z < 240; mark(p, a); R.count++; if (G.st && G.phase === "play") G.st.score += p.kind === 2 ? 5 : 25;
  if (p.k === "fan") near(p.x, z, 4, (q) => { if (q.k === "rotor") { mark(q, a, 0, 2); } }); if (!seen || quiet) return;
  if (p.kind === 1) { const T = .55 + p.h * .006; blast(p.x, p.h * .25, z, V0, 12 + p.w * .16, .4); derez(p.x, p.h * .5, z, p.tint, 5, 46, p.w * .5); R.pend.push({ t: T, f: () => land(p, a, depth) }); if (p.h > 40) sfx("tear"); }
  else if (p.kind === 3) { blast(p.x, p.h * .6, z, V0, 10 + p.w * .2, .4); derez(p.x, p.h, z, p.tint, 6, 70, p.w * .5); sfx("clear2"); if (p.w > 30) fire(p.x, p.z, p.w * .25); } else if (Math.random() < .3) derez(p.x, 4, z, p.tint, 2, 50, 5);
}
function land(p, a, depth) {   // the far end hits the ground, or the neighbour
  const z = propZ(p); if (z > 260) return; const l = p.h * .72, x1 = p.x + Math.cos(a) * l, z1 = z + Math.sin(a) * l; for (let i = 1; i <= 3; i++) derez(p.x + Math.cos(a) * l * i / 3, 3, z + Math.sin(a) * l * i / 3, i & 1 ? V0 : p.tint, 3, 60, p.w * .4); if (p.h > 60) { R.shake = Math.max(R.shake, 1.4); fire(p.x + Math.cos(a) * l * .5, p.z + Math.sin(a) * l * .5, 12); } sfx("crumble");
  if ((depth || 0) < 7) hurt(x1, z1, Math.max(12, p.w * .4), p.h * .95, a, (depth || 0) + 1);
}
function hurt(x, z, r, pow, dir, depth) { const l = []; near(x, z, r, (p, d) => l.push([p, d])); for (const [p, d] of l) { p.hp -= pow * (1 - d / r * .55); if (p.hp <= 0) fell(p, dir === undefined ? Math.atan2(propZ(p) - z + .01, p.x - x) + (Math.random() - .5) * .5 : dir + (Math.random() - .5) * .25, depth || 0); } }
function fire(x, bz, r) { if (R.fires.length > 14) R.fires.shift(); R.fires.push({ x, z: bz, r, t: 0, s: Math.random() * 9 }); }
function popCap(p, depth) {
  if (p.dead) return; const st = G.st, z = propZ(p), ax = p.x + AW / 2, ay = z + AH / 2, c = key("brightRed"); mark(p, 0, 0, 3); R.count++; if (z < -760 || z > 230) return;
  blast(p.x, 14, z, V0, 40, .62); blast(p.x, 18, z, c, 24, .4); derez(p.x, 12, z, V0, 26, 120, 16); fire(p.x, p.z, 8); sfx("boom"); R.shake = Math.max(R.shake, 1.6); hurt(p.x, z, 46, 40, undefined, depth || 0);
  R.chain = R.chainT > 0 ? R.chain + 1 : 1; R.chainT = .9; if (ay < -20 || ay > AH + 20 || st.phase === "gameover") return; Mechanics.spawnShockwave(st, ax, ay, 60, "orange", 2.4);
  let ate = 0; for (let i = st.eBullets.length - 1; i >= 0; i--) { const b = st.eBullets[i]; if (Math.hypot(b.x - ax, b.y - ay) < 56) { glow(wx(b.x), FH, wz(b.y), 12, WHITE, 2); st.eBullets.splice(i, 1); ate++; } } st.score += ate * 10;
  for (let i = st.enemies.length - 1; i >= 0; i--) { const e = st.enemies[i]; if (e && Math.hypot(e.x - ax, e.y - ay) < 48 + e.r) SR2D.EnemiesAir.damageAirEnemy(st, i, 34, { fromBomb: true, x: ax, y: ay }); }
  const hs = {}; for (let i = 0; i < 6; i++) if (!SR2D.EnemiesGround.damageGroundAt(st, ax, ay, 42, 34, hs).hit) break;
  if (st.boss && !st.boss.entering) { let best = null, bd = 74; for (const t of SR2D.Bosses.getBossTargets(st.boss)) { const d = Math.hypot(t.x - ax, t.y - ay) - t.r; if (d < bd) { bd = d; best = t; } } if (best) { SR2D.Bosses.damageBoss(st, 26, best.x, best.y, {}); Mechanics.spawnPopup(st, ax, ay, "DISCHARGE!", "brightYellow"); } }
  const pts = Mechanics.registerKillScore(st, { kind: "cap", pts: 120 * R.chain }, true); Mechanics.spawnPopup(st, ax, ay - 8, (R.chain > 1 ? "CHAIN ×" + R.chain + "  +" : "+") + pts, "orange");
  for (const q of R.caps) if (!q.dead) { const d = Math.hypot(q.x - p.x, propZ(q) - z); if (d < 92) R.pend.push({ t: .10 + d * .0016, f: () => popCap(q, 1) }); }
}
// Expanding wave that fells everything outward (boss deaths)
function shockCity(x, z, speed, reach) { let fx = 0; for (const p of props) { if (p.dead) continue; const pz = propZ(p); if (pz > 260 || pz < -1000) continue; const d = Math.hypot(p.x - x, pz - z); if (d > reach) continue; const t = d / speed; mark(p, Math.atan2(pz - z, p.x - x), t); if (p.h > 34 && fx < 26 && Math.random() < .22) { fx++; R.pend.push({ t: t + .1, f: () => { blast(p.x, p.h * .4, propZ(p), V0, 22, .5); derez(p.x, p.h * .5, propZ(p), p.tint, 6, 90, p.w * .5); } }); } } }

// Loose pieces of bosses: tumble, bounce, slide away with the board
const _cq = new Q4(), _cs = new V3(), _cp = new V3(), _cm = new M4(), _ca = new V3();
function chunk(k, m, tint, g, vx, vy, vz, r) { if (R.chunks.length > 46) R.chunks.shift(); const c = { k, p: new V3(), q: new Q4(), s: new V3(), v: new V3(vx, vy, vz), a: frng.dir(), w: 2 + frng() * 5, r: r || 10, t: 0, tint: tint.clone(), g: g.clone(), n: 0 }; m.decompose(c.p, c.q, c.s); R.chunks.push(c); }
function tickChunks(dt, sp) {
  for (let i = R.chunks.length - 1; i >= 0; i--) { const c = R.chunks[i]; c.t += dt; if (c.t > 7 || c.p.z > 300) { R.chunks.splice(i, 1); continue; } c.v.y -= 150 * dt; c.p.addScaledVector(c.v, dt); if (c.w > .02) { _cq.setFromAxisAngle(c.a, c.w * dt); c.q.premultiply(_cq); }
    if (c.p.y < c.r * .45) { c.p.y = c.r * .45; if (c.n++ < 3) { const hard = Math.abs(c.v.y); if (hard > 35) { blast(c.p.x, 5, c.p.z, V0, 8 + c.r, .35); derez(c.p.x, 4, c.p.z, c.g, 5, 60, c.r); hurt(c.p.x, c.p.z, c.r + 10, 50 + c.r * 2); sfx("crumble"); } c.v.y = hard * .36; c.v.x *= .6; c.v.z = lerp(c.v.z, sp, .4); c.w *= .5; } else { c.v.set(damp(c.v.x, 0, 5, dt), 0, damp(c.v.z, sp, 5, dt)); c.w = 0; } }
    const f = Math.min(1, (7 - c.t) * 1.5); _cm.compose(c.p, c.q, _cs.copy(c.s).multiplyScalar(f)); meshM(c.k, _cm, c.tint, c.g, 0, Math.max(0, 1 - c.t * .5)); shadow(c.p.x, c.p.y, c.p.z, c.r * 1.2, .8); if (c.t < 2.2 && c.p.y > c.r * .5) { glow(c.p.x, c.p.y, c.p.z, c.r * 1.1, V0, .8 * (1 - c.t / 2.2)); streak(c.p.x, c.p.y, c.p.z, c.p.x - c.v.x * .14, c.p.y - c.v.y * .14, c.p.z - c.v.z * .14, 1.4, V0, 1.1 * (1 - c.t / 2.2), 1, .3); }
  }
}
function tickRuin(dt) {
  const st = G.st, t = U.uTime.value, sp = Levels.getSector(st.sectorIdx).scrollSpeed * (st.phase === "boss" ? .55 : 1); if (G.phase !== "play") return; tickBake(t); if (R.chainT > 0) R.chainT -= dt;
  for (let i = R.pend.length - 1; i >= 0; i--) { const q = R.pend[i]; if ((q.t -= dt) <= 0) { R.pend.splice(i, 1); q.f(); } }
  const c = key("brightRed"); for (const p of R.caps) { const z = propZ(p); if (p.dead) { if (z > 330) { p.dead = false; p.hp = 14; R.dirty = Math.max(R.dirty, t + .1); const h = parts.can.A.iHit; h.setXYZW(p.i, 0, 0, 0, 0); h.addUpdateRange(p.i * 4, 4); h.needsUpdate = true; } continue; } if (z < -420 || z > 150) continue; p.flash = Math.max(0, p.flash - dt * 6);
    const k = .6 + .4 * Math.sin(t * 7 + p.i); ring(p.x, 1.4, z, 15 + k * 2, c, 1.1 + p.flash * 2, .8 * k, .12, 6); glow(p.x, 15, z, 13 + p.flash * 14, c, .5 * k + p.flash * 2); light(p.x, z, 34, 7, c, .5 * k + p.flash); }
  for (let i = st.pBullets.length - 1; i >= 0; i--) { const b = st.pBullets[i], x = wx(b.x), z = wz(b.y); let hit = false; for (const p of R.caps) if (!p.dead && Math.abs(p.x - x) < 11 && Math.abs(propZ(p) - z) < 12) { p.hp -= b.dmg; p.flash = 1; hit = true; if (p.hp <= 0) popCap(p); break; } if (hit) { st.pBullets.splice(i, 1); continue; } if ((b.x < -4 || b.x > AW + 4) && !b.out) { b.out = 1; R.stray.push({ x, z, vx: b.vx, vz: b.vy, d: b.dmg * 1.6, t: 0 }); } }
  // shots that leave the lane keep going until they find a building
  for (let i = R.stray.length - 1; i >= 0; i--) { const b = R.stray[i]; b.t += dt; b.x += b.vx * dt; b.z += b.vz * dt; let hit = null; near(b.x, b.z, 3, (p) => { if (p.h > 14) hit = p; }); if (hit) { hit.hp -= b.d; blast(b.x, FH, b.z, key("brightCyan"), 7, .2); if (hit.hp <= 0) fell(hit, Math.atan2(b.vz, b.vx), 0); } if (hit || b.t > 1.3) { R.stray.splice(i, 1); continue; } const v = Math.hypot(b.vx, b.vz); streak(b.x, FH, b.z, b.x - b.vx / v * 12, FH, b.z - b.vz / v * 12, 1.3, key("brightCyan"), 1.7, 1, 1.4, .2); }
  if (st.boss) for (const m of st.boss.beams) { const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1), n = Math.ceil(L / 22); for (let i = 0; i <= n; i++) hurt(wx(lerp(m.x1, m.x2, i / n)), wz(lerp(m.y1, m.y2, i / n)), m.width * .7 + 3, 90 * dt * 4); }
  for (let i = R.fires.length - 1; i >= 0; i--) { const f = R.fires[i]; f.t += dt; const z = (f.z + U.uScroll.value) % PERIOD - 1616, k = Math.min(1, (9 - f.t) * .5) * (.75 + .25 * Math.sin(t * 19 + f.s)); if (f.t > 9 || z > 240) { R.fires.splice(i, 1); continue; } if (z < -700) continue; glow(f.x, 6 + f.r * .4, z, f.r * 1.8 + 5, V0, 1.1 * k); light(f.x, z, 34 + f.r * 2, f.r, V0, .8 * k); for (let j = 0; j < 3; j++) { const u = (t * .7 + j / 3 + f.s) % 1, x = f.x + Math.sin(f.s + j * 2 + u * 5) * f.r * .6; streak(x, 4 + u * 46, z, x, 8 + u * 46, z - 1, .6 * (1 - u) + .15, V0, 2 * (1 - u) * k, 1, .3); } }
  tickChunks(dt, sp); if (R.shake > 0) R.shake = Math.max(0, R.shake - dt * 5);
}
