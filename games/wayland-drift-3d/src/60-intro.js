// ==================================================================== intro
// The actual Wayland Drift engine runs first. When it ends, its live state is
// rebuilt as flat vector geometry on y = 0 under a long lens that matches the
// 2D view exactly; the camera then dolly-zooms off the page into the third
// dimension while the polygons inflate into real rock.
const flat = document.getElementById("flat"), fctx = flat.getContext("2d", { alpha: false });
const I = { on: true, st: null, t: 0, tr: -1, dur: 5.2, len: 5.5, marks: [], lines: null, heading: 0 };
const TR = { morph: .55, swing: .35, swingD: 3.5, reveal: 2.15, revealD: 2.5 };
function flatPalette() { return pal; }
function startFlat(manual) { I.st = WD2D.createGame({ manualMode: manual, seed: SEED % 99991 + 1 }); I.st.waveBannerTimer = 1.4; WD2D.setThemeName(I.st, "", false); I.on = true; I.t = 0; I.tr = -1; I.wait = 0; I.over = false; I.titled = false; G.phase = "flat"; flat.style.display = "block"; flat.style.opacity = 1; ship.visible = false; }
function drawFlat(glitch) {
  const h = 584, w = Math.round(h * viewW / viewH); if (flat.width !== w || flat.height !== h) { flat.width = w; flat.height = h; } WD2D.renderGame(fctx, w, h, I.st, flatPalette());
  if (glitch > 0) { const n = Math.floor(glitch * 14); for (let i = 0; i < n; i++) { const y = Math.random() * h | 0, b = 3 + Math.random() * 26 | 0, dx = (Math.random() - .5) * 90 * glitch; fctx.drawImage(flat, 0, y, w, b, dx, y, w, b); } fctx.fillStyle = pal.brightCyan; for (let i = 0; i < n; i++) { fctx.globalAlpha = .5 * glitch; fctx.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 160, 2); } fctx.globalAlpha = 1; }
}
const lineMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uA: { value: 1 }, uH: { value: 1 }, uUp: { value: 0 } }, vertexShader: `attribute vec3 c;varying vec3 v;uniform float uUp;void main(){v=c;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position.x,position.y*uUp,position.z,1.);}`, fragmentShader: `varying vec3 v;uniform float uA,uH;void main(){gl_FragColor=vec4(v*uH,uA);}` });
function ribbon(P, Cc, pts, closed, w, col) { const n = pts.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, ex = dx / l * w / 2, ez = dz / l * w / 2, nx = -ez, nz = ex; const q = [[a[0] - ex + nx, a[1] - ez + nz], [a[0] - ex - nx, a[1] - ez - nz], [b[0] + ex - nx, b[1] + ez - nz], [b[0] + ex + nx, b[1] + ez + nz]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(q[k][0], 0, q[k][1]); Cc.push(col.r, col.g, col.b); } } }
function lineGroup(P, Cc) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("c", new THREE.Float32BufferAttribute(Cc, 3)); const m = new THREE.Mesh(g, lineMat); m.frustumCulled = false; m.renderOrder = 70; return m; }
// The 2D backdrop comes along too: its O-Maze extrudes into a stepped hologram and its stars lift off the page.
function wall(P, Cc, a, b, y0, y1, col) { for (const q of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) { P.push(q[0][0], q[1], q[0][1]); Cc.push(col.r, col.g, col.b); } }
function mazeMesh(angle) {
  const P = [], Cc = [], c = untone(pal.accent), dim = c.clone().multiplyScalar(.22);
  for (const [s, g, h, w] of [[44, 7, 20, 1.8], [26, 5, 44, 1.5], [10, 0, 76, 1.5]]) for (const [a, b] of [[[-s, -s], [s, -s]], [[s, -s], [s, -g]], [[s, g], [s, s]], [[s, s], [-s, s]], [[-s, s], [-s, g]], [[-s, -g], [-s, -s]]]) {
    ribbon(P, Cc, [a, b], false, w, c); const n = P.length; ribbon(P, Cc, [a, b], false, w * .7, c); for (let i = n + 1; i < P.length; i += 3) P[i] = h; wall(P, Cc, a, b, 0, h, dim);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / l * .8, ez = (b[1] - a[1]) / l * .8; for (const [q, k] of [[a, 1], [b, -1]]) wall(P, Cc, q, [q[0] + ex * k, q[1] + ez * k], 0, h, c);
  }
  const m = lineGroup(P, Cc); m.material = lineMat.clone(); m.rotation.y = -angle; return m;
}
function starMesh(list) {
  const P = [], Cc = []; for (const s of list) { const c = untone(s.accent ? pal.accent : pal.fg), h = (s.layer || 0) * 34 + srng() * 70, n = P.length, x = s.x + s.size / 2 - 240, z = s.y + s.size / 2 - 128; ribbon(P, Cc, [[x, z], [x + .01, z]], false, s.size, c); for (let i = n + 1; i < P.length; i += 3) P[i] = h; } const m = lineGroup(P, Cc); m.material = lineMat.clone(); return m;
}
const w2 = (x, y) => new V3(x - 240, 0, y - 128);

function beginTransition() {
  if (I.tr >= 0) return; const st = I.st; I.tr = 0; G.phase = "morph"; I.lines = new THREE.Group(); scene.add(I.lines); const key = (k) => untone(pal[k] || pal.brightFg);
  G.rocks = []; G.chunks = []; G.bolts = []; G.hunters = []; I.marks = [];
  for (const r of st.rocks.slice(0, 14)) { const kind = { standard: 0, armored: 1, crystal: 2, volatile: 3 }[r.kind] || 0, k = makeRock(w2(r.x, r.y), r.r * .94, kind, new V3(r.vx * .22, 0, r.vy * .22)); const P = [], Cc = []; ribbon(P, Cc, r.poly, true, 1.6, key(r.colorKey)); const m = lineGroup(P, Cc); m.rotation.y = -r.angle; m.position.copy(k.pos); I.lines.add(m); I.marks.push({ m, k }); }
  S.pos.copy(w2(st.ship.x, st.ship.y)); S.yaw = st.ship.angle; S.pitch = 0; S.vel.set(st.ship.vx * .3, 0, st.ship.vy * .3); basis(); S.roll = 0; const P = [], Cc = []; ribbon(P, Cc, [[9, 0], [-6.5, -6.2], [-3.4, 0], [-6.5, 6.2]], true, 1.5, key("brightCyan")); I.shipLine = lineGroup(P, Cc); I.shipLine.rotation.y = -S.yaw; I.shipLine.position.copy(S.pos); I.lines.add(I.shipLine);
  { const P = [], Cc = [], c = key("muted"); ribbon(P, Cc, [[-240, -128], [240, -128], [240, 128], [-240, 128]], true, 1.1, key("accent")); for (let x = -200; x <= 200; x += 40) ribbon(P, Cc, [[x, -128], [x, 128]], false, .35, c); for (let z = -88; z <= 112; z += 40) ribbon(P, Cc, [[-240, z], [240, z]], false, .35, c); I.grid = lineGroup(P, Cc); I.grid.material = lineMat.clone(); I.lines.add(I.grid); I.maze = mazeMesh(st.sector.coreAngle); I.stars = starMesh(st.sector.stars); I.lines.add(I.maze, I.stars); }
  applyEnv(0, S.yaw); backUniforms.uAim.value.copy(S.fwd); ship.visible = true; S.inv = 6; U.uFlat.value = .02; U.uOrigin.value.copy(S.pos); U.uReveal.value = 0; U.uWireAmt.value = 0; backUniforms.uSkyReveal.value = 0;
  // the rest of the belt waits outside the old play area, beyond what the flat view could see
  const keep = S.pos.clone(); const R0 = G.rocks.length; spawnField(ROCK_TARGET - R0, 380, WRAP * .5); for (const k of G.rocks.slice(R0)) k.late = true; S.pos.copy(keep); G.sector = 0; sfx("riser"); music("riser");
}
function introCamera(u) {   // u 0 = flat page, 1 = chase camera
  const el = lerp(Math.PI / 2, .272, u), h = tmp.set(0, 0, -1), a0 = -Math.PI / 2, yaw = a0 + angDiff(a0, S.yaw) * smooth(0, .85, u); h.set(Math.cos(yaw), 0, Math.sin(yaw)); const e2 = smooth(.0, 1, u), fov = lerp(7, 62, Math.pow(e2, 1.5)), frame = Math.exp(lerp(Math.log(292), Math.log(33.7), e2)), d = frame / 2 / Math.tan(fov * Math.PI / 360);
  const tgt = tmp2.set(0, 0, -4).lerp(tmp3.copy(S.pos).addScaledVector(h, 2), smooth(0, .75, u)); const dir = new V3().copy(h).multiplyScalar(-Math.cos(el)); dir.y = Math.sin(el); camera.position.copy(tgt).addScaledVector(dir, d); camera.up.copy(h).multiplyScalar(Math.sin(el)); camera.up.y = Math.cos(el); camera.lookAt(tgt); camera.fov = fov; camera.near = Math.max(.8, d * .3); camera.updateProjectionMatrix();
}
function finishIntro() {
  if (I.lines) { scene.remove(I.lines); I.lines.traverse((o) => o.geometry && o.geometry.dispose()); I.lines = null; } I.on = false; I.st = null; flat.style.display = "none"; U.uFlat.value = 1; U.uReveal.value = 1e5; U.uWireAmt.value = 0; backUniforms.uSkyReveal.value = 10; camera.near = .8; camera.updateProjectionMatrix(); G.phase = "play"; for (const k of G.rocks) k.late = false; S.inv = 2.5; G.manual = ui.wantManual; ship.visible = true;
  cam.p.copy(camera.position); cam.look.copy(S.pos).addScaledVector(S.fwd, 60); cam.fov = camera.fov; camSnap = false; cam.shotT = 9; G.kills = 0; if (!I.titled) ui.mode("play");
}
function skipIntro() { if (I.tr < 0) { beginTransition(); } else { finishIntro(); music("full"); ui.title(false); ui.mode("play"); beginSector(0, false); camSnap = true; } }
function tickIntro(raw) {
  I.t += raw; if (I.tr < 0) {
    if (I.st.manualMode) { WD2D.setInput(I.st, "left", IN.x < -.2); WD2D.setInput(I.st, "right", IN.x > .2); WD2D.setInput(I.st, "up", IN.thrust > .2 || IN.y > .2); WD2D.setInput(I.st, "down", IN.thrust < -.2); WD2D.setInput(I.st, "primary", IN.fire); if (IN.warp) { IN.warp = false; WD2D.setInput(I.st, "secondary", true); WD2D.setInput(I.st, "secondary", false); } }
    if (I.st.phase === "gameover") { WD2D.restartGame(I.st); } WD2D.stepGame(I.st, raw); for (const e of I.st.sfxQueue.splice(0)) blip(e.name); if (ui.holdFlat) I.t = Math.min(I.t, I.len - 3.2); const left = I.len - I.t; drawFlat(left < 1 ? Math.pow(1 - left, 2) * .9 * (Math.random() < .6 ? 1 : .2) : 0); const n = I.st.rocks.length, sx = I.st.ship.x, sy = I.st.ship.y; if (left <= 0 && I.st.phase === "playing" && (I.over || (n >= 3 && sx > 70 && sx < 410 && sy > 40 && sy < 216))) beginTransition(); else if (left < 0) { I.over = (I.wait = (I.wait || 0) + raw) > 7; I.t = I.len - .1; } return false;
  }
  I.tr += raw; const t = I.tr; U.uTime.value += raw; const sw = smooth(TR.swing, TR.swing + TR.swingD, t), u = sw; flat.style.opacity = 1 - smooth(0, .3, t); if (t > .32) flat.style.display = "none";
  const inf = smooth(.7, 2.6, t); U.uFlat.value = Math.max(.02, inf); U.uWireAmt.value = smooth(.5, 1.3, t) * .85; lineMat.uniforms.uA.value = 1 - smooth(1.5, 2.6, t); lineMat.uniforms.uH.value = 1 + 2.5 * smooth(.2, 1.2, t); I.grid.material.uniforms.uA.value = .55 * smooth(.1, .9, t) * (1 - smooth(3.0, 4.0, t));
  { const up = smooth(.45, 2.5, t), out = 1 - smooth(2.7, 3.5, t), a = I.maze.material.uniforms, b = I.stars.material.uniforms; a.uUp.value = b.uUp.value = up; a.uA.value = lerp(.24, .8, smooth(.2, 1.4, t)) * out; a.uH.value = 1 + 1.2 * smooth(.6, 1.6, t); b.uA.value = .6 * out; I.maze.rotation.y -= raw * lerp(.12, .9, up); }
  const rv = t - TR.reveal; U.uReveal.value = rv < 0 ? 0 : 2600 * Math.pow(rv / 1.6, 2.4) + rv * 34; backUniforms.uSkyReveal.value = rv < .6 ? 0 : 4 * Math.pow((rv - .6) / 1.7, 1.7); if (U.uReveal.value > 2400) U.uReveal.value = 1e5; if (backUniforms.uSkyReveal.value > 3.9) backUniforms.uSkyReveal.value = 10; if (rv > 0 && rv - raw <= 0) { post.flash = .03; post.flashCol.copy(U.uWire.value); G.shake = .8; sfx("drop"); music("full"); }
  post.flash = Math.max(0, post.flash - raw * .5); post.exposure = 1; const f = smooth(1.5, 4.4, t); S.vel.lerp(tmp.copy(S.fwd).multiplyScalar(92), 1 - Math.exp(-raw * 1.2)); S.pos.addScaledVector(S.vel, raw * f); U.uOrigin.value.copy(S.pos); S.thrust = f * .5; S.roll = Math.sin(smooth(1.2, 4.6, t) * Math.PI * 2) * .5; basis(); placeShip(); I.shipLine.position.copy(S.pos);
  for (const m of I.marks) m.m.position.copy(m.k.pos); updateRocks(raw); followSun(S.pos); introCamera(u); G.shake = Math.max(0, G.shake - raw); updateFlashes(raw); drawRocks(); moteMat.uniforms.uVel.value.copy(S.vel);
  if (t > 3.1 && !I.titled) { I.titled = true; ui.title(true); } if (t > I.dur) { finishIntro(); setTimeoutG(1.6, () => { ui.title(false); ui.mode("play"); beginSector(0, false); }); }
  return true;
}
