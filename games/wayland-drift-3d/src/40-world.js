// ----------------------------------------------------------- renderer + targets
const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1.6, 0.8, 9000); camera.matrixAutoUpdate = true;
const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
const rtScene = new THREE.WebGLRenderTarget(4, 4, Object.assign({}, HF, { depthBuffer: true }));
const rtLdr = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }), rtAA = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
const rtB = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, HF)), rtRay = new THREE.WebGLRenderTarget(4, 4, HF);
let viewW = 2, viewH = 2, resScale = Number(launchParam("res")) || 0.8;
const RES_LOCK = !!launchParam("res");
function resize() {
  viewW = Math.max(2, innerWidth); viewH = Math.max(2, innerHeight); const dpr = Math.min(devicePixelRatio || 1, 1.25);
  renderer.setPixelRatio(1); renderer.setSize(Math.round(viewW * dpr), Math.round(viewH * dpr), false); applyRes(); camera.aspect = viewW / viewH; camera.updateProjectionMatrix();
}
function applyRes() {
  const w = Math.max(64, Math.round(viewW * resScale)), h = Math.max(64, Math.round(viewH * resScale)); if (rtScene.width === w && rtScene.height === h) return;
  rtScene.setSize(w, h); rtLdr.setSize(w, h); rtAA.setSize(w, h); let a = w, b = h; for (const r of rtB) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); r.setSize(a, b); } rtRay.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
}
function pass(m, target, clear) { fsMesh.material = m; renderer.setRenderTarget(target); if (clear) renderer.clear(); renderer.render(fsScene, fsCam); }

U.uRock.value = makeRockTexture(); U.uPanel.value = makePanelTexture(); U.uGrain.value = makeGrainTexture();

// ---------------------------------------------------------------- baked sky
const skyRT = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
const skyScene = new THREE.Scene(), skyCube = new THREE.CubeCamera(.1, 100, skyRT);
{ const m = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), skyBakeMat); m.frustumCulled = false; m.renderOrder = -1; skyScene.add(m);
  const N = 11000, P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N), gn = new V3(.35, .82, .45).normalize();
  for (let i = 0; i < N; i++) { const d = srng.dir(); if (i > N * .45) d.addScaledVector(gn, -d.dot(gn) * srng.range(.55, .97)).normalize(); d.toArray(P, i * 3); const m2 = Math.pow(srng(), 22), T = srng(), b = .03 + .30 * Math.pow(srng(), 3) + 4 * m2; C[i * 3] = b * (T < .3 ? 1.25 : .85); C[i * 3 + 1] = b * .97; C[i * 3 + 2] = b * (T < .3 ? .72 : 1.2); S[i] = 1.25 + m2 * 1.6; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("c", new THREE.BufferAttribute(C, 3)); g.setAttribute("s", new THREE.BufferAttribute(S, 1));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 c;attribute float s;varying vec3 v;void main(){v=c;gl_PointSize=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*9.,1.);}`, fragmentShader: `varying vec3 v;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(v*exp(-r*r*2.),1.);}` })); p.frustumCulled = false; skyScene.add(p); }
U.uSky.value = skyRT.texture;
const planetRT = new THREE.WebGLRenderTarget(2048, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false, type: THREE.HalfFloatType, anisotropy: 4 });
backUniforms.uPlanetTex.value = planetRT.texture;

const back = new THREE.Mesh(fsTri, backMat); back.frustumCulled = false; back.renderOrder = 50; scene.add(back);
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 900 }); scene.add(sun, sun.target);

// --------------------------------------------------------------- instancing
const CAP_ROCK = 48, CAP_PIECE = 14;
function instRock(geo, cap, shadow) {
  geo.setAttribute("iFx", new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("iTint", new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(geo, rockMat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = shadow; m.count = 0; m.visible = false; scene.add(m); return m;
}
const shapes = []; for (let i = 0; i < SHAPES; i++) { const s = buildRockShape(i); shapes.push({ hi: instRock(s.hi, CAP_ROCK, true), lo: instRock(s.lo, CAP_ROCK, false), pieces: s.pieces.map((p) => ({ mesh: instRock(p.geo, CAP_PIECE, true), c: p.c, rad: p.rad })) }); }
const rockMeshes = shapes.flatMap((s) => [s.hi, s.lo, ...s.pieces.map((p) => p.mesh)]);
const _m = new M4(), _s = new V3();
function putRock(mesh, pos, q, s, heat, kind, hurt, seed, tint) {
  const i = mesh.count; if (i >= mesh.instanceMatrix.count) return; _m.compose(pos, q, _s.set(s, s, s)); _m.toArray(mesh.instanceMatrix.array, i * 16);
  const f = mesh.geometry.attributes.iFx.array; f[i * 4] = heat; f[i * 4 + 1] = kind; f[i * 4 + 2] = hurt; f[i * 4 + 3] = seed; tint.toArray(mesh.geometry.attributes.iTint.array, i * 3); mesh.count = i + 1;
}
function flushRocks() { for (const m of rockMeshes) { m.visible = m.count > 0; if (!m.count) continue; for (const a of [m.instanceMatrix, m.geometry.attributes.iFx, m.geometry.attributes.iTint]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; } } }

function addPebbles(n, detail, size, thick, sheet, r0, r1) {
  const g = buildPebble(detail), P = new Float32Array(n * 4), S = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { P[i * 4] = srng(); P[i * 4 + 1] = sheet > -1 ? srng() : .5 + (srng() + srng() + srng() - 1.5) * .33; P[i * 4 + 2] = srng(); P[i * 4 + 3] = r0 + (r1 - r0) * Math.pow(srng(), 4); for (let k = 0; k < 4; k++) S[i * 4 + k] = srng(); }
  g.setAttribute("iP", new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute("iS", new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, pebbleMat(size, thick, sheet)); m.frustumCulled = false; scene.add(m); return m;
}
const pebbles = [addPebbles(1100, 2, 1300, 420, 0, .5, 7), addPebbles(1300, 1, 5200, 200, -330, 5, 42)];

// ---------------------------------------------------------------- particles
const PMAX = 1800, pGeo = new THREE.InstancedBufferGeometry(); pGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); pGeo.setIndex([0, 1, 2, 0, 2, 3]);
const pA = {}; for (const [k, n] of [["iPos", 3], ["iVel", 3], ["iCol", 3], ["iD", 4]]) { pA[k] = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * n), n).setUsage(THREE.DynamicDrawUsage); pGeo.setAttribute(k, pA[k]); }
pGeo.instanceCount = PMAX; const pMesh = new THREE.Mesh(pGeo, partMat); pMesh.frustumCulled = false; pMesh.renderOrder = 60; scene.add(pMesh);
let pHead = 0, pLo = 1e9, pHi = -1;
function emit(kind, x, y, z, vx, vy, vz, life, size, r, g, b) {
  const i = pHead; pHead = (pHead + 1) % PMAX; const a = pA.iPos.array, v = pA.iVel.array, c = pA.iCol.array, d = pA.iD.array;
  a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z; v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz; c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; d[i * 4] = U.uTime.value; d[i * 4 + 1] = life; d[i * 4 + 2] = size; d[i * 4 + 3] = kind; pLo = Math.min(pLo, i); pHi = Math.max(pHi, i);
}
function flushParticles() { if (pHi < 0) return; for (const k in pA) { const a = pA[k]; a.clearUpdateRanges(); a.addUpdateRange(pLo * a.itemSize, (pHi - pLo + 1) * a.itemSize); a.needsUpdate = true; } pLo = 1e9; pHi = -1; }
const mGeo = new THREE.InstancedBufferGeometry(); mGeo.setAttribute("position", pGeo.attributes.position); mGeo.setIndex(pGeo.index); { const a = new Float32Array(420 * 3); for (let i = 0; i < a.length; i++) a[i] = srng(); mGeo.setAttribute("iPos", new THREE.InstancedBufferAttribute(a, 3)); mGeo.instanceCount = 420; }
const motes = new THREE.Mesh(mGeo, moteMat); motes.frustumCulled = false; motes.renderOrder = 61; scene.add(motes);

// moving point lights for engines, muzzles and explosions
const flashes = []; function flashLight(p, r, g, b, power, life) { flashes.push({ p: p.clone(), c: new V3(r, g, b), w: power, t: 0, life }); if (flashes.length > 10) flashes.shift(); }
function updateFlashes(dt) {
  for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].t += dt) > flashes[i].life) flashes.splice(i, 1);
  const s = flashes.map((f) => ({ f, k: f.w * Math.pow(1 - f.t / f.life, 2) })).sort((a, b) => b.k - a.k);
  for (let i = 0; i < 4; i++) { const e = s[i]; if (e) { U.uPL.value[i].set(e.f.p.x, e.f.p.y, e.f.p.z, e.k); U.uPC.value[i].copy(e.f.c); } else U.uPL.value[i].w = 0; }
}

// -------------------------------------------------------------- ship + bolts
const ship = new THREE.Group(), shipHull = new THREE.Mesh(buildShipGeometry("#ffffff"), hullMat(false)); shipHull.castShadow = true; shipHull.frustumCulled = false; ship.add(shipHull); scene.add(ship);
const flames = [1, -1].map((s) => { const g = new THREE.CylinderGeometry(.5, .10, 13, 18, 10, true); g.rotateZ(-Math.PI / 2); g.translate(-6.5, 0, 0); const m = new THREE.Mesh(g, flameMat); m.position.set(-6.9, -.1, 1.95 * s); m.renderOrder = 62; m.frustumCulled = false; ship.add(m); return m; });
const hunterGeo = buildHunterGeometry(), hunterMat = hullMat(false); hunterMat.uniforms.uGlow.value = new THREE.Color(1, .10, .04);
const hunterMeshes = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(hunterGeo, hunterMat); m.visible = false; m.castShadow = true; m.scale.setScalar(1.25); scene.add(m); return m; });
const boltGeo = new THREE.SphereGeometry(1, 8, 6), BCAP = 90;
const boltMesh = new THREE.InstancedMesh(boltGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), BCAP); boltMesh.setColorAt(0, new THREE.Color(1, 1, 1)); boltMesh.frustumCulled = false; boltMesh.count = 0; scene.add(boltMesh);
// Ring-0 core: the Omarchy emblem as a derelict megastructure
const EMBLEM = ["AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A", "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"], CS = 21;
const bossCells = []; EMBLEM.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "A") bossCells.push({ r, c, node: (r === 0 || r === 10) && (c === 0 || c === 10), local: new V3(0, (5 - r) * CS, (c - 5) * CS) }); }));
const cellAt = new Map(bossCells.map((c, i) => [c.r * 11 + c.c, i]));
const bossGeo = mergeParts([paint(new THREE.BoxGeometry(CS * 1.5, CS * .97, CS * .97), "#a9aeb6", .55, .45), paint(box(0, 0, 0, CS * 1.56, CS * .05, CS * .98), "#ffffff", 1, 0, .30), paint(box(0, 0, 0, CS * 1.7, CS * .34, CS * .34), "#2c3037", .45, .85), paint(box(0, 0, 0, CS * 1.78, CS * .12, CS * .12), "#ffffff", 1, 0, .22), paint(box(0, CS * .34, CS * .28, CS * 1.64, CS * .16, CS * .28), "#6c727c", .5, .7), paint(box(0, -CS * .32, -CS * .22, CS * 1.64, CS * .14, CS * .36), "#575c66", .5, .7), paint(box(0, CS * .3, -CS * .36, CS * 1.6, CS * .3, CS * .07), "#474c55", .5, .8), paint(box(0, -CS * .3, CS * .36, CS * 1.6, CS * .3, CS * .07), "#474c55", .5, .8)]);
bossGeo.setAttribute("iFx", new THREE.InstancedBufferAttribute(new Float32Array(bossCells.length * 4), 4).setUsage(THREE.DynamicDrawUsage));
const bossMat = hullMat(true); bossMat.uniforms.uTex.value = .02; const bossMesh = new THREE.InstancedMesh(bossGeo, bossMat, bossCells.length); bossMesh.castShadow = true; bossMesh.frustumCulled = false; bossMesh.visible = false; scene.add(bossMesh);
const coreMat = mat({ uniforms: { uGlow: { value: new THREE.Color() }, uHurt: { value: 0 } }, vertexShader: `varying vec3 n,p,w;void main(){n=mat3(modelMatrix)*normal;p=position;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`, fragmentShader: `uniform sampler2D uGrain;uniform vec3 uGlow,uCam;uniform float uTime,uHurt;varying vec3 n,p,w;void main(){vec3 N=normalize(n);float f=max(dot(N,normalize(uCam-w)),0.);float a=texture2D(uGrain,p.xy*.35+uTime*.05).r*texture2D(uGrain,p.yz*.45-uTime*.07).g*4.;gl_FragColor=vec4(uGlow*(1.2+7.*pow(a,2.2))*(.35+f)+vec3(5.)*pow(1.-f,3.)*uGlow+uHurt*4.,1.);}` });
const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 6), coreMat); coreMesh.visible = false; scene.add(coreMesh);

// ------------------------------------------------------------- environments
const SECTORS = [
  { name: "DEBRIS BELT", ring: "#d9d0c4", sub: "BREAK THE MONOLITHS", goal: 8, sunAz: -1.12, sunEl: .30, plAz: .46, plY: -.05, R: 7600, sun: [3.5, 3.25, 2.95], vis: 1, amb: .013, dust: 1, den: .00036, kinds: [.74, .92, 1.0, 1.0], hunters: 2 },
  { name: "ION ECLIPSE", ring: "#9db6d8", sub: "LIGHTNING ARCS BETWEEN ROCKS", goal: 10, sunAz: .10, sunEl: .115, plAz: .06, plY: .0, R: 5200, sun: [1.5, 1.75, 2.2], vis: .5, amb: .022, dust: 1.3, den: .0006, kinds: [.45, .66, .94, 1.0], hunters: 4, ion: true },
  { name: "GRAVITY WELL", ring: "#b9a9a6", sub: "DON'T STOP THRUSTING", goal: 11, sunAz: 2.5, sunEl: .42, plAz: -1.7, plY: -.02, R: 3300, sun: [3.3, 2.8, 2.35], vis: 1, amb: .013, dust: .8, den: .0003, kinds: [.42, .56, .66, 1.0], hunters: 4, bh: [.34, .20, .062], pull: 15 },
  { name: "RING-0 CORE", ring: "#cdb49a", sub: "KILL THE FOUR NODES, THEN THE HEART", goal: 1, sunAz: -2.0, sunEl: .34, plAz: .95, plY: -.03, R: 6900, sun: [3.6, 3.0, 2.4], vis: 1, amb: .012, dust: 1.2, den: .0004, kinds: [.7, .85, .95, 1.0], hunters: 3, boss: true },
];
const dirAzEl = (az, el) => new V3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
let envIdx = 0, envYaw = 0, pal = currentPal; const planetOff = new V3();
const C = (h) => new THREE.Color(h);
function vivid(h, s, l) { const c = C(h), o = {}; c.getHSL(o); return c.setHSL(o.h, Math.max(o.s, s), l); }
function applyEnv(i, yaw) {
  envIdx = i; envYaw = yaw; const e = SECTORS[i]; dirAzEl(yaw + e.sunAz, e.sunEl).normalize(); U.uSunDir.value.copy(dirAzEl(yaw + e.sunAz, e.sunEl)); U.uSunCol.value.setRGB(...e.sun);
  const D = 17500; planetOff.copy(dirAzEl(yaw + e.plAz, 0)).multiplyScalar(D); planetOff.y = e.plY * D; backUniforms.uPlanetPos.value.copy(planetOff); backUniforms.uPlanetR.value = e.R; U.uPlanetDir.value.copy(planetOff).normalize();
  const acc = vivid(pal.accent, .45, .55), cy = vivid(pal.brightCyan, .4, .55); const lit = i === 1 ? .10 : 1;
  U.uPlanetCol.value.copy(C("#e8c39a")).lerp(acc, .35).multiplyScalar(.115 * lit * e.R / 7000); U.uAmb.value.copy(C("#5a6f9a")).lerp(cy, .3).multiplyScalar(e.amb * (i === 1 ? 2.4 : 1.5));
  U.uDustCol.value.copy(C("#c9ab8a")).lerp(acc, .4).multiplyScalar(.075 * e.dust * (e.sun[0] / 3)); U.uDustDen.value = e.den;
  if (i === 1) U.uDustCol.value.copy(C("#5c86b8")).lerp(cy, .4).multiplyScalar(.055);
  backUniforms.uRingCol.value.copy(C(e.ring)).lerp(acc, .12); backUniforms.uAtmo.value.copy(C("#8fb4ff")).lerp(cy, .5).multiplyScalar(i === 1 ? 1.5 : .62); backUniforms.uSunVis.value = e.vis;
  if (e.bh) { const d = dirAzEl(yaw + e.bh[0], e.bh[1]); backUniforms.uBH.value.set(d.x, d.y, d.z, e.bh[2]); const r = new V3().crossVectors(d, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(r, d); backUniforms.uBHn.value.copy(up).multiplyScalar(.965).addScaledVector(d, -.17).addScaledVector(r, .20).normalize(); } else backUniforms.uBH.value.w = 0;
}
function toneFwd(x) { const a = [.59719 * x[0] + .35458 * x[1] + .04823 * x[2], .076 * x[0] + .90834 * x[1] + .01566 * x[2], .0284 * x[0] + .13383 * x[1] + .83777 * x[2]].map((v) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081)); return [1.60475 * a[0] - .53108 * a[1] - .07367 * a[2], -.10208 * a[0] + 1.10813 * a[1] - .00605 * a[2], -.00327 * a[0] - .07276 * a[1] + 1.07602 * a[2]]; }
function untone(hex) { // linear value that the composite pass will turn back into this exact hex
  const n = parseInt(hex.slice(1), 16), t = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)), x = t.map((v) => v + .02);
  for (let i = 0; i < 400; i++) { const y = toneFwd(x); for (let k = 0; k < 3; k++) x[k] = clamp(x[k] + (t[k] - y[k]) * .5, 0, 30); } return new THREE.Color().setRGB(x[0] / .92, x[1] / .92, x[2] / .92, THREE.LinearSRGBColorSpace);
}
function applyTheme(p) {
  pal = p; const acc = vivid(p.accent, .5, .5), cy = vivid(p.brightCyan, .5, .5), mg = vivid(p.brightMagenta, .5, .5), rd = vivid(p.brightRed, .6, .5);
  skyBakeMat.uniforms.c1.value.copy(C("#2b5fae")).lerp(cy, .55); skyBakeMat.uniforms.c2.value.copy(C("#a03a5c")).lerp(acc, .6); skyBakeMat.uniforms.c3.value.copy(C("#5a3f9c")).lerp(mg, .6);
  planetBakeMat.uniforms.p1.value.copy(C("#7a4a33")).lerp(vivid(p.accent, .4, .30), .5); planetBakeMat.uniforms.p2.value.copy(C("#b98a63")).lerp(vivid(p.accent, .4, .52), .45); planetBakeMat.uniforms.p3.value.copy(C("#8fa3ad")).lerp(vivid(p.brightCyan, .25, .55), .5); planetBakeMat.uniforms.p4.value.copy(C("#f0e2cb")).lerp(vivid(p.accent, .5, .85), .3);
  skyCube.update(renderer, skyScene); pass(planetBakeMat, planetRT);
  U.uWire.value.copy(vivid(p.brightCyan, .3, p.isLight ? .38 : .6)); U.uFlatBg.value.copy(untone(p.darkerBg)); shipHull.material.uniforms.uGlow.value.copy(vivid(p.brightCyan, .75, .6)); flameMat.uniforms.uGlow.value.copy(vivid(p.brightCyan, .8, .55)); bossMat.uniforms.uGlow.value.copy(vivid(p.accent, .9, .5)); coreMat.uniforms.uGlow.value.copy(vivid(p.accent, .95, .5));
  const a = vivid(p.accent, .6, .5), cl = shipHull.geometry.attributes.aCol, mt = shipHull.geometry.attributes.aMat; if (!shipHull.mask) { shipHull.mask = new Uint8Array(cl.count); for (let i = 0; i < cl.count; i++) shipHull.mask[i] = cl.getX(i) > .999 && mt.getZ(i) === 0 ? 1 : 0; } for (let i = 0; i < cl.count; i++) if (shipHull.mask[i]) cl.setXYZ(i, a.r, a.g, a.b); cl.needsUpdate = true;
  applyEnv(envIdx, envYaw); if (typeof onThemeUi === "function") onThemeUi(p);
}

// ------------------------------------------------------------------- frame
const post = { warp: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), exposure: 1, desat: 0 }, _vp = new M4(), _sp = new V3();
function renderFrame() {
  camera.updateMatrixWorld(); U.uCam.value.copy(camera.position); _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); backUniforms.uInvVP.value.copy(_vp).invert();
  backUniforms.uPlanetPos.value.set(planetOff.x, planetOff.y - camera.position.y * .3, planetOff.z);
  U.uShadowMap.value = sun.shadow.map ? sun.shadow.map.texture : white1; U.uShadowMat.value = sun.shadow.matrix;
  flushRocks(); flushParticles(); renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
  let src = rtScene; for (let i = 0; i < 5; i++) { downMat.uniforms.t.value = src.texture; downMat.uniforms.p.value.set(1 / src.width, 1 / src.height); downMat.uniforms.first.value = i ? 0 : 1; pass(downMat, rtB[i]); src = rtB[i]; }
  _sp.copy(camera.position).addScaledVector(U.uSunDir.value, 5000).project(camera); const front = camera.getWorldDirection(new V3()).dot(U.uSunDir.value); const sx = _sp.x * .5 + .5, sy = _sp.y * .5 + .5; const on = front > .1 ? smooth(1.3, .45, Math.max(Math.abs(_sp.x), Math.abs(_sp.y)) * .75) * sat(U.uReveal.value / 3000) : 0;
  rayMat.uniforms.t.value = rtB[1].texture; rayMat.uniforms.s.value.set(sx, sy); rayMat.uniforms.k.value = on * .42; if (on > 0) pass(rayMat, rtRay); else { renderer.setRenderTarget(rtRay); renderer.clear(); }
  for (let i = 4; i > 0; i--) { upMat.uniforms.t.value = rtB[i].texture; upMat.uniforms.p.value.set(1 / rtB[i].width, 1 / rtB[i].height); upMat.uniforms.k.value = .85; pass(upMat, rtB[i - 1]); }
  const c = compMat.uniforms; c.t.value = rtScene.texture; c.b.value = rtB[0].texture; c.r.value = rtRay.texture; c.rp.value.set(1.4 / rtRay.width, 1.4 / rtRay.height); c.exposure.value = post.exposure; c.warp.value = post.warp; c.flash.value.copy(post.flashCol).multiplyScalar(post.flash); c.time.value = U.uTime.value; c.vig.value = sat(U.uReveal.value / 3000); c.ab.value = .005 * sat(U.uReveal.value / 3000); c.aspect.value = camera.aspect; c.sun.value.set(sx, sy, on * backUniforms.uSunVis.value * .8); c.desat.value = post.desat; pass(compMat, rtLdr);
  fxaaMat.uniforms.t.value = rtLdr.texture; fxaaMat.uniforms.p.value.set(1 / rtLdr.width, 1 / rtLdr.height); fxaaMat.uniforms.sharp.value = .12; pass(fxaaMat, rtAA); upscaleMat.uniforms.t.value = rtAA.texture; upscaleMat.uniforms.z.value.set(rtAA.width, rtAA.height); pass(upscaleMat, null);
}
