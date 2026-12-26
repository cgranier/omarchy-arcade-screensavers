// ================================================== camera, transition, flow
const cam = { mode: 0, x: 0, z: 0, pitch: 90, dist: 828, fov: 20, yaw: 0, roll: 0, shot: 0, shotT: 0, snap: true, drift: 0 };
// x/z: how far the camera follows the craft; tz: where it looks along the lane
const VIEWS = [{ name: "RAID", pitch: 28.5, dist: 232, fov: 56, tz: -12, fx: .34, fz: .06, roll: .02 }, { name: "CHASE", pitch: 20, dist: 150, fov: 62, tz: 26, fx: .82, fz: .62, roll: .10 }, { name: "OVERHEAD", pitch: 66, dist: 330, fov: 46, tz: -2, fx: .15, fz: 0, roll: 0 }];
const SHOTS = [[VIEWS[0], 11], [{ pitch: 16, dist: 160, fov: 60, tz: 12, fx: .85, fz: .8, roll: .10, yaw: 18 }, 8], [VIEWS[0], 10], [{ pitch: 12, dist: 205, fov: 50, tz: 4, fx: .8, fz: .7, roll: .06, yaw: -22 }, 8], [VIEWS[1], 9], [{ pitch: 44, dist: 270, fov: 50, tz: 4, fx: .3, fz: .2, roll: 0, yaw: 32 }, 8]];
function camWant() {
  const st = G.st; if (attract()) { const e = st.boss && st.boss.entering || st.phase === "sectorClear" ? bossView(st, VIEWS[0]) : null; if (e) return e; return SHOTS[cam.shot % SHOTS.length][0]; } const v = VIEWS[cam.mode], bv = bossView(st, v); if (bv) return bv; if ((st.phase === "bossWarn" || (st.boss && st.boss.entering)) && cam.mode !== 2) return Object.assign({}, v, { pitch: 17, dist: v.dist * .92, tz: v.tz - 18 }); return v;
}
// Low and wide while a boss makes its entrance or comes apart, higher for the fight
function bossView(st, v) {
  const b = st.boss; if (b && b.entering) { const f = sat(b.age / b.entryTime); return { pitch: 13 + f * 6, dist: 285 - f * 20, fov: 56, tz: -34, fx: .2, fz: .1, roll: 0, yaw: lerp(26, -12, f) }; }
  if (st.phase === "sectorClear" && G.wreck && flow.clr < 3.4) return { pitch: 15, dist: 270, fov: 56, tz: -30, fx: .2, fz: .1, roll: 0, yaw: -16 + flow.clr * 9 };
  return b && cam.mode === 0 ? Object.assign({}, v, { pitch: 22, dist: 240, fov: 57, tz: -26 }) : null;
}
function tickCam(dt) {
  const st = G.st, p = st.player; if (attract() && G.phase === "play") { cam.shotT += dt; if (cam.shotT > SHOTS[cam.shot % SHOTS.length][1]) { cam.shotT = 0; cam.shot++; } if (st.phase === "bossWarn" && cam.shotT > .1 && !cam.bw) { cam.bw = 1; cam.shot = 3; cam.shotT = 0; } if (st.phase === "playing") cam.bw = 0; }
  if (G.phase === "play") { const w = camWant(), k = cam.snap ? 1e3 : 2.0, wide = clamp(1.5 / camera.aspect, 1, 1.7); cam.snap = false; cam.pitch = damp(cam.pitch, w.pitch, k, dt); cam.dist = damp(cam.dist, w.dist * wide, k, dt); cam.fov = damp(cam.fov, w.fov, k, dt); cam.yaw = damp(cam.yaw, (w.yaw || 0), k * .7, dt); cam.x = damp(cam.x, wx(p.x) * (camera.aspect < .8 ? Math.max(.58, w.fx) : w.fx), 5, dt); cam.z = damp(cam.z, w.tz + (wz(p.y) - 85) * w.fz, 4, dt); cam.roll = damp(cam.roll, -p.bank * w.roll, 5, dt); }
  let sx = 0, sy = 0; if (st.shakeTime > 0 && G.phase !== "flat") { const m = st.shakeMag * .55 * Math.min(1, st.shakeTime / Math.max(.01, st.shakeMaxTime || .3)); sx = (Math.random() - .5) * m * 2; sy = (Math.random() - .5) * m * 2; } if (R.shake > 0 && G.phase === "play") { sx += (Math.random() - .5) * R.shake * 2; sy += (Math.random() - .5) * R.shake * 2; } setCam(sx, sy);
}
function setCam(sx, sy) { const a = cam.pitch * Math.PI / 180, b = cam.yaw * Math.PI / 180, h = Math.cos(a) * cam.dist; camera.position.set(cam.x + Math.sin(b) * h + sx, (cam.ty === undefined ? 8 : cam.ty) + Math.sin(a) * cam.dist + sy, cam.z + Math.cos(b) * h); camera.rotation.set(-a, b, cam.roll, "YXZ"); if (camera.fov !== cam.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); }

// ---- flat 2D game, then the page unfolds
const flat = document.getElementById("flat"), fctx = flat.getContext("2d"), I = { t: 0, len: 7, tr: -1, L: 5.4 }; let pageTex = null, page = null;
function startFlat(manual) { G.phase = "flat"; const st = G.st = Game.createGame({ manualMode: manual, initialStage: 0, initialSeed: 202612 + SEED % 9973 }); st.bestScore = G.best; Game.setThemeName(st, "", false); st.showAttractHint = !manual; I.t = 0; I.tr = -1; I.len = manual ? 6 : 7.5; }
// The 2D game fits its height; on a tall screen it is fitted to the width instead and centred
const FLAT_W = 250; function flatFit() { const s = Math.min(viewH / 292, viewW / FLAT_W), tall = viewW / viewH < FLAT_W / 292; return { tall, s, m: tall ? viewH / 292 / s : 1 }; }
function flatTouch(w, h) {   // a header that fits, and no keyboard help
  const s = h / 292, vw = w / s; fctx.save(); fctx.scale(s, s); fctx.fillStyle = pal.darkerBg;
  if (flatFit().tall) { fctx.fillRect(20, 0, vw - 20, 20); fctx.font = "bold 9px monospace"; fctx.fillStyle = pal.brightFg; fctx.fillText("SILICON RAID", 24, 14); fctx.textAlign = "right"; fctx.fillStyle = pal.brightYellow; fctx.fillText("SCORE " + G.st.score, vw - 8, 14); fctx.textAlign = "left"; fctx.fillStyle = pal.darkerBg; }
  fctx.fillRect(0, 292 - Mechanics.BOT_BAR_H, vw, Mechanics.BOT_BAR_H); fctx.restore();
}
function drawFlat() { const k = PHONE ? Math.min(2, devicePixelRatio || 1) : Math.min(1, 1600 / viewW), w = Math.round(viewW * k), h = Math.round(viewH * k); if (flat.width !== w || flat.height !== h) { flat.width = w; flat.height = h; if (pageTex) { pageTex.dispose(); } } const f = flatFit(); if (!f.tall) { Game.renderGame(fctx, w, h, G.st, pal); if (touchUi) flatTouch(w, h); return; } const fh = Math.round(h / f.m), y = Math.round((h - fh) / 2); fctx.fillStyle = pal.darkerBg; fctx.fillRect(0, 0, w, h); fctx.save(); fctx.translate(0, y); Game.renderGame(fctx, w, fh, G.st, pal); flatTouch(w, fh); fctx.restore(); }
function beginTransition() {
  if (I.tr >= 0) return; I.tr = 0; G.phase = "morph"; G.sector = G.st.sectorIdx; G.level = G.st.levelState.boardFeatures; applySector(G.sector); if (citySector !== G.sector || !G.built) { buildCity(G.sector, G.level); G.built = 1; } drawFlat(); pageTex = new THREE.CanvasTexture(flat); pageTex.generateMipmaps = false; pageTex.minFilter = THREE.LinearFilter; pageMat.uniforms.t.value = pageTex;
  const hh = I.hh = 146 * flatFit().m, hw = hh * camera.aspect, g = new THREE.PlaneGeometry(hw * 2, hh * 2); g.rotateX(-Math.PI / 2); g.translate(0, FH, -4); if (page) scene.remove(page); page = new THREE.Mesh(g, pageMat); page.frustumCulled = false; page.renderOrder = 30; scene.add(page); Object.assign(cam, { x: 0, z: -4, ty: FH, pitch: 90, yaw: 0, roll: 0, fov: 20, dist: hh / Math.tan(10 * Math.PI / 180) }); U.uCut.value = 400; U.uWave.value = 400; post.full = 0; music("riser"); sfx("riser"); morph(0);
}
const ez = (a, b, t) => smooth(a, b, t);
function morph(dt) {
  I.tr += dt; const t = I.tr, w = VIEWS[0], wide = clamp(1.5 / camera.aspect, 1, 1.7), a = ez(.15, 4.6, t), lift = Math.sin(Math.PI * sat(t / 4.6)); cam.fov = lerp(20, w.fov, a); const h0 = I.hh, h1 = w.dist * wide * Math.tan(w.fov * Math.PI / 360); cam.dist = lerp(h0, h1, a) * (1 + lift * .30) / Math.tan(cam.fov * Math.PI / 360); cam.pitch = lerp(90, w.pitch, ez(.1, 3.8, t)) - lift * 8; cam.yaw = Math.sin(Math.PI * ez(.2, 4.9, t)) * 26; cam.z = lerp(-4, w.tz, a); cam.ty = lerp(FH, 8, a); cam.x = lerp(0, wx(G.st.player.x) * w.fx, a); cam.roll = 0;
  const f = sat((t - 1.35) / 2.1), cut = lerp(I.hh + 10, -24 - I.hh, f * f * (3 - 2 * f) * .4 + f * .6); U.uCut.value = t < 3.45 ? cut : lerp(-24 - I.hh, -3800, Math.pow(sat((t - 3.45) / 1.2), 2)); U.uWave.value = Math.max(-1800, U.uCut.value); pageMat.uniforms.uCut.value = U.uCut.value; pageMat.uniforms.uEdge.value = ez(1.0, 1.5, t); page.visible = t < 3.6; backMat.uniforms.uVoid.value = 1 - ez(2.2, 4.4, t); post.full = ez(.2, 2.6, t);
  if (t > 1.3 && t - dt <= 1.3) { sfx("unfold"); } if (t > 3.45 && t - dt <= 3.45) { post.flash = .16; music("full"); sfx("drop"); ui.title(true); ui.mode("play"); ui.sector(); } if (t >= I.L) finishIntro();
}
function finishIntro() { if (G.phase === "play") return; if (I.tr < 0) beginTransition(); const skipped = I.tr < 3.4; I.tr = 99; G.phase = "play"; U.uCut.value = -4000; U.uWave.value = -1800; backMat.uniforms.uVoid.value = 0; post.full = 1; if (page) page.visible = false; cam.ty = 8; if (skipped) { cam.snap = true; music("full"); ui.mode("play"); ui.sector(); } G.st.player.invuln = Math.max(G.st.player.invuln, 1.2); I.card = 1.5; cam.shot = 0; cam.shotT = 0; if (ui.wantManual) ui.hint(controlsHint(), 6); }

// ---- sector changes: the old board sinks, the next one rises
const CLEAR_T = 4.6;   // a boss takes its time to die; the engine alone would move on after 2 s
const flow = { clr: 0, boom: 0, wave: 0, wt: 0, down: false, bombs: -1, emp: 0, oc: false, dead: 0, phase: "" };
function resetSim(idx, fresh) { const st = G.st, man = st.manualMode; G.phase = "reset"; seen.clear(); if (fresh) { Game.restartGame(st); if (idx) { Game.jumpToStage(st, idx); st.player.weaponLv = Math.min(3, idx + 1); } } else Game.jumpToStage(st, idx); st.manualMode = man; G.phase = "play"; flow.dead = 0; flow.slow = 0; ui.over(false); watch(st); newBoard(); }
function newBoard() { const st = G.st; U.uScroll.value = lastScroll = st.levelState.scrollY; seen.clear(); G.wreck = null; G.sector = st.sectorIdx; G.level = st.levelState.boardFeatures; R.chunks.length = 0; applySector(G.sector); buildCity(G.sector, G.level); flow.wave = 1; flow.wt = 0; flow.down = false; U.uWave.value = 440; post.flash = Math.max(post.flash, .22); post.flashCol.copy(U.uGlow.value).lerp(WHITE, .5); ui.sector(); ui.banner(Levels.getSector(G.sector).name, "SECTOR " + (G.sector + 1) + (st.loopNum > 1 ? "  LOOP " + st.loopNum : ""), "", 2.4); sfx("rise"); cam.shotT = 0; if (attract()) cam.shot = 0; }
function tickFlow(dt) {
  const st = G.st; if (flow.wave) { flow.wt += dt; const f = sat(flow.wt / 1.7); U.uWave.value = lerp(440, -1800, f * f * .6 + f * .4); if (f >= 1) { flow.wave = 0; U.uWave.value = -1800; } }
  if (st.phase !== flow.phase) { const was = flow.phase; flow.phase = st.phase; if (st.phase === "bossWarn") { ui.banner(Levels.getSector(st.sectorIdx).bossName, "WARNING", "warn", 2.6); } if (st.phase === "sectorClear") { G.slow = .3; G.slowT = .75; post.flash = .35; post.flashCol.copy(WHITE); flow.clr = 0; flow.boom = 0; sfx("roar"); } if (st.phase === "gameover") { const x = wx(st.player.x), z = wz(st.player.y); blast(x, FH, z, key("brightCyan"), 46, .9); derez(x, FH, z, key("brightCyan"), 70, 85, 14); G.slow = .4; G.slowT = .6; flow.dead = .001; saveBest(); } }
  if (st.phase === "sectorClear" && flow.clr > CLEAR_T - 1.15) { const f = sat((flow.clr - CLEAR_T + 1.15) / 1.05); post.warp = f * f * .8; U.uWave.value = lerp(-1800, 420, f * f); } else post.warp = damp(post.warp, 0, 4, dt);
  if (st.levelState.boardFeatures !== G.level) newBoard();
  if (flow.bombs >= 0 && st.player.bombs < flow.bombs && st.phase !== "gameover") { flow.emp = .001; U.uEmp.value.set(wx(st.player.x), wz(st.player.y), 1, 1); post.flash = .4; post.flashCol.copy(key("brightCyan")); blast(wx(st.player.x), FH, wz(st.player.y), key("brightCyan"), 70, .7); sfx("emp"); for (const p of R.caps) { const z = propZ(p); if (!p.dead && z > -360 && z < 140) R.pend.push({ t: Math.hypot(p.x - wx(st.player.x), z - wz(st.player.y)) / 620, f: () => popCap(p) }); } } flow.bombs = st.player.bombs;
  if (flow.emp > 0) { flow.emp += dt; U.uEmp.value.z = flow.emp * 620; U.uEmp.value.w = 1 - smooth(1.2, 3.6, flow.emp); if (flow.emp > 3.6) { flow.emp = 0; U.uEmp.value.z = -1; } }
  if (st.overclockTimer > 0 !== flow.oc) { flow.oc = st.overclockTimer > 0; if (flow.oc) { ui.banner("OVERCLOCK", "", "", 1.2); post.flash = .2; post.flashCol.copy(key("brightMagenta")); } document.body.classList.toggle("oc", flow.oc); }
  if (flow.dead && st.phase === "gameover" && ui.wantManual) { flow.dead += dt; if (flow.dead > 1.3 && !G.over) ui.over(true); }
  post.exposure = damp(post.exposure, st.overclockTimer > 0 ? 1.12 : 1, 3, dt); post.desat = damp(post.desat, st.phase === "gameover" ? .75 : 0, 3, dt);
}
// The engine's scroll wraps every 512 units but the city repeats every 2048
let lastScroll = 0; function tickScroll(st) { const s = st.levelState.scrollY; U.uScroll.value = (U.uScroll.value + (s - lastScroll + 512) % 512) % PERIOD; lastScroll = s; }
function tickGame(raw) {   // one rendered frame of simulation
  const st = G.st; let dt = raw; if (G.slowT > 0) { G.slowT -= raw; dt *= G.slow; } if (G.phase === "morph") dt *= .55 + .45 * smooth(3.4, 5, I.tr); if (st.phase === "sectorClear") { flow.clr += dt; st.phaseTimer = flow.clr < CLEAR_T ? Math.min(st.phaseTimer, 1.5) : 2.1; } const hold = st.phase === "gameover" && ui.wantManual && st.phaseTimer > 1.9;
  if (!hold) { Game.stepGame(st, dt); balanceStep(st); } if (G.phase === "flat") { I.t += raw; if (I.t > I.len && !ui.holdFlat) beginTransition(); return; }
  if (G.phase === "morph") { st.player.invuln = Math.max(st.player.invuln, .05); st.player.shields = Math.max(1, st.player.shields); drawFlat(); pageTex.needsUpdate = page.visible; morph(raw); }
  if (I.card > 0 && (I.card -= raw) <= 0) ui.title(false); U.uTime.value += dt; tickScroll(st); post.flash = Math.max(0, damp(post.flash, 0, 7, raw)); if (G.phase === "play") tickFlow(raw); tickCam(raw); drawState(dt); G.ticks++;
}
function saveBest() { G.best = Math.max(G.best, G.st ? G.st.score : 0, G.st ? G.st.bestScore : 0); try { localStorage.setItem(KEY + ":scores", JSON.stringify({ bestScore: G.best })); } catch (_) {} }
