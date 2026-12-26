// ---------------------------------------------------- renderer + targets
const { Game, Mechanics, Levels } = SR2D, AW = Mechanics.ARENA_W, AH = Mechanics.ARENA_H;
const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54, 1.5, 4, 6000);
const LIN = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false }, HF = Object.assign({ type: THREE.HalfFloatType }, LIN);
const target = (w, h, o) => new THREE.WebGLRenderTarget(w, h, o);
const rtScene = target(4, 4, Object.assign({}, HF, { depthBuffer: true })), rtLdr = target(4, 4, LIN), rtAA = target(4, 4, LIN), rtB = [0, 1, 2, 3, 4].map(() => target(4, 4, HF)), rtRay = target(4, 4, HF);
const rtLit = target(64, 64, HF), rtRef = target(256, 256, Object.assign({}, HF, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
const rtTop = target(512, 1024, Object.assign({}, HF, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapT: THREE.RepeatWrapping })), rtShade = target(1280, 2048, Object.assign({}, HF, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapT: THREE.RepeatWrapping }));
const rtPat = [0, 1].map(() => target(2048, 2048, Object.assign({}, LIN, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }))), patM = [patMat(false), patMat(true)];
U.uLit.value = rtLit.texture; U.uRef.value = rtRef.texture; U.uTop.value = rtTop.texture; U.uShade.value = rtShade.texture;
// Phone screens are small in CSS pixels but very dense, so they get more of them
const PHONE = matchMedia("(pointer:coarse)").matches, DPR_MAX = PHONE ? 2 : 1.25, RES_MAX = PHONE ? Math.min(1.75, devicePixelRatio || 1) : 1;
let viewW = 2, viewH = 2, resScale = Number(launchParam("res")) || (PHONE ? 1.2 : .8); const RES_LOCK = !!launchParam("res");
function resize() { viewW = Math.max(2, innerWidth); viewH = Math.max(2, innerHeight); const d = Math.min(devicePixelRatio || 1, DPR_MAX); renderer.setPixelRatio(1); renderer.setSize(Math.round(viewW * d), Math.round(viewH * d), false); camera.aspect = viewW / viewH; camera.updateProjectionMatrix(); applyRes(); }
function applyRes() {
  const w = Math.max(64, Math.round(viewW * resScale)), h = Math.max(64, Math.round(viewH * resScale)); if (rtScene.width === w && rtScene.height === h) return;
  for (const r of [rtScene, rtLdr, rtAA]) r.setSize(w, h); let a = w, b = h; for (const r of rtB) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); r.setSize(a, b); } rtRay.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
}
function pass(m, t, clear) { fsMesh.material = m; renderer.setRenderTarget(t); if (clear) renderer.clear(); renderer.render(fsScene, fsCam); }

// ---------------------------------------------------------------- labels
const LABELS = ["NB82-OMA", "PCIe x16", "CLK 25.000", "DMA CTRL", "IRQ 09", "NVMe", "USB4", "PCH", "DDR5-6400", "ECC", "PMIC", "SPD HUB", "16Gb x8", "HYPRLAND", "BANK A2", "BANK B2", "R22", "1R0", "VRM PH1", "VRM PH2", "80A DrMOS", "PWM", "330uF 6V", "VCORE", "RING 0", "L3 $", "ALU", "MMU", "SIMD", "CORE 07", "O-MAZE", "KERNEL", "OMARCHY", "WAYLAND", "AXON-41", "BTRFS", "SYSTEMD", "PACMAN", "103", "472", "0R0", "1K5", "NEON", "TPM 2.0", "BIOS", "SOF-FW", "GPIO", "I2C"];
{ const c = document.createElement("canvas"); c.width = 1024; c.height = 1024; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 1024); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; LABELS.forEach((t, i) => { const cx = (i % 4) * 256 + 128, cy = Math.floor(i / 4) * 64 + 24; x.font = "700 " + Math.min(38, 400 / t.length) + "px monospace"; x.fillText(t, cx, cy); x.font = "500 15px monospace"; x.fillText((2600 + i * 7) + "  " + "ABCDEFGH"[i % 8] + (i * 37 % 90 + 10) + "K", cx, cy + 28); }); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; U.uLabels.value = t; }
const L = (s) => Math.max(0, LABELS.indexOf(s));

// ------------------------------------------------------------- component city
const cityM = cityMat(), rotorM = cityMat({ rotor: 1 }), bakeM = cityMat({ bake: 1 }); bakeM.blending = THREE.NoBlending;
const parts = {}, city = new THREE.Group(); scene.add(city);
for (const k in COMP) {
  const src = COMP[k](), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); const cap = COMP_CAP[k];
  const A = {}; for (const [n, s] of [["iPos", 4], ["iScl", 4], ["iCol", 4], ["iRot", 1], ["iHit", 4]]) { A[n] = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); g.setAttribute(n, A[n]); }
  g.instanceCount = 0; const m = new THREE.Mesh(g, k === "rotor" ? rotorM : cityM); m.frustumCulled = false; m.matrixAutoUpdate = false; city.add(m); parts[k] = { g, m, A, cap, n: 0 };
}
const floor = new THREE.Mesh(new THREE.BufferGeometry(), floorMat); floor.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-2600, 0, 440, 2600, 0, 440, 2600, 0, -3600, -2600, 0, 440, 2600, 0, -3600, -2600, 0, -3600], 3)); floor.frustumCulled = false; floor.renderOrder = 10; scene.add(floor);
const back = new THREE.Mesh(fsTri, backMat); back.frustumCulled = false; back.renderOrder = 20; scene.add(back);
let missed = 0;
// glow: 0 off, 1 dim, 2 bright; second: use the sector's second colour
function put(k, x, y, z, sx, sy, sz, o) { o = o || {}; const p = parts[k]; if (p.n >= p.cap) { missed++; return; } const i = p.n++, t = o.tint || GREY; p.A.iPos.setXYZW(i, x, y, ((z % PERIOD) + PERIOD) % PERIOD, o.seed === undefined ? srng() : o.seed); p.A.iScl.setXYZW(i, sx, sy, sz, o.lab || 0); p.A.iCol.setXYZW(i, t.r, t.g, t.b, (o.glow === undefined ? 1 : o.glow) + (o.second ? .75 : .25)); p.A.iRot.setX(i, o.rot || 0); p.A.iHit.setXYZW(i, 0, 0, 0, 0); addProp(k, i, x, ((z % PERIOD) + PERIOD) % PERIOD, sx, sy, sz, o); }
const GREY = new THREE.Color("#8d95a1");

const SECT = [
  { style: 0, mask: "#0c2f2b", blend: .45, sun: "#cfe4ff", sunK: 1.7, labs: ["NB82-OMA", "PCH", "DMA CTRL", "IRQ 09", "NVMe", "USB4", "OMARCHY", "BIOS"] },
  { style: 1, mask: "#0b2c1b", blend: .45, sun: "#d8ffe9", sunK: 1.5, labs: ["DDR5-6400", "PMIC", "SPD HUB", "ECC", "BANK A2", "HYPRLAND", "WAYLAND", "GPIO"] },
  { style: 2, mask: "#2a120c", blend: .5, sun: "#ffd2a0", sunK: 2.2, labs: ["PWM", "80A DrMOS", "VCORE", "VRM PH1", "VRM PH2", "NEON", "PACMAN", "I2C"] },
  { style: 3, mask: "#16102e", blend: .5, sun: "#d9ccff", sunK: 1.5, labs: ["RING 0", "L3 $", "ALU", "MMU", "SIMD", "CORE 07", "KERNEL", "O-MAZE"] },
];
const LANE = {   // the 2D game's own board features, rebuilt as parts at the same spots
  pcie_slot: (f, x, z) => put("slot", x, 0, z, f.w, 8, f.h, { tint: tints.b, glow: 2 }), xtal: (f, x, z) => put("xtal", x, 0, z, f.w, 5, f.h, { lab: L("CLK 25.000") }),
  ic_qfp: (f, x, z, i) => put("chip", x, 0, z, f.w, 5, f.h, { lab: L(["NB82-OMA", "PCIe x16", "DMA CTRL", "IRQ 09", "CLK 25.000", "USB4", "NVMe"][i % 7]) }), cap: (f, x, z) => put("can", x, 0, z, f.w, 9.5, f.h, { tint: tints.a, glow: 1 }),
  dimm_bank: (f, x, z) => put("dimm", x, 0, z, 13, 11, f.h, { tint: tints.b, glow: 2 }), spreader: (f, x, z) => put("spread", x, 0, z, f.w, 9, f.h, { tint: tints.a, glow: 1 }), ic_spd: (f, x, z, i) => put("chip", x, 0, z, f.w, 4, f.h, { lab: L(["DDR5-6400", "ECC", "PMIC", "SPD HUB", "BANK A2", "BANK B2"][i % 6]) }),
  choke: (f, x, z, i) => put("choke", x, 0, z, f.w, 9, f.h, { lab: L(["R22", "1R0", "VRM PH1", "VRM PH2"][i % 4]) }), mosfet_bank: (f, x, z) => put("fet", x, 0, z, f.w, 4, f.h, { lab: L("80A DrMOS") }),
  vrm_fan: (f, x, z) => { const s = srng(); put("fan", x, 0, z, f.w, 9, f.h, { glow: 2, seed: s }); put("rotor", x, 0, z, f.w * .92, 9, f.h * .92, { glow: 2, seed: s }); }, heatsink: (f, x, z) => put("sink", x, 0, z, f.w, 10, f.h, { tint: tints.a, glow: 1 }),
  reticle: (f, x, z, i) => put("die", x, 0, z, f.w, 6, f.h, { lab: L(["RING 0", "L3 $", "ALU", "MMU", "SIMD", "CORE 07"][i % 6]), glow: 1 }), hv_conduit: (f, x, z) => put("pipe", x, 0, z, f.w, 8, f.h, { tint: tints.b, glow: 2 }), crossbar: (f, x, z) => put("cross", x, 0, z, f.w, 8, f.h, { glow: 2, second: 1 }),
};
const tints = { a: new THREE.Color(), b: new THREE.Color(), c: new THREE.Color() };
let citySector = -1;
function buildCity(si, features) {
  citySector = si; missed = 0; clearProps(); for (const k in parts) parts[k].n = 0; const r = makeRng(5100 + si * 77), lab = SECT[si].labs; let li = 0; const nl = () => L(lab[li++ % lab.length]);
  const S = 8, GW = 160, GH = PERIOD / S, occ = new Uint8Array(GW * GH);
  const room = (x) => clamp(15 + Math.max(0, Math.abs(x) - 136) * .95, 15, 175);   // valley walls: never tall beside the playfield
  const fit = (x, z, w, d) => { const e = Math.abs(x) - w / 2; if (e < 133 || Math.abs(x) + w / 2 > 636) return false; const x0 = Math.floor((x - w / 2 + 640) / S), x1 = Math.floor((x + w / 2 + 640 - .01) / S), z0 = Math.floor((z - d / 2) / S), z1 = Math.floor((z + d / 2 - .01) / S); for (let i = z0; i <= z1; i++) for (let j = x0; j <= x1; j++) if (occ[((i % GH + GH) % GH) * GW + j]) return false; for (let i = z0; i <= z1; i++) for (let j = x0; j <= x1; j++) occ[((i % GH + GH) % GH) * GW + j] = 1; return true; };
  const each = (n, w, d, f, near, far) => { for (let i = 0, t = 0; i < n && t < n * 14; t++) { const s = r() < .5 ? -1 : 1, x = s * r.range(near || 134 + w / 2, far || 600), z = r() * PERIOD; if (fit(x, z, w, d)) { f(x, z, s); i++; } } };
  const row = (k, x, z, n, dx, dz, sx, sy, sz, o) => { for (let i = 0; i < n; i++) put(k, x + (i - (n - 1) / 2) * dx, 0, z + (i - (n - 1) / 2) * dz, sx, sy, sz, typeof o === "function" ? o(i) : o); };
  const chipCluster = (s) => (x, z) => { const h = Math.min(room(x), 9 + s * .08), sc = s * r.range(.86, 1); put(r() < .4 ? "bga" : "chip", x, 0, z, sc, h, sc, { lab: nl(), tint: tints.c, rot: r.int(0, 1) * Math.PI / 2 }); for (const q of [-1, 1]) row("mlcc", x, z + q * (s * .5 + 7), r.int(3, 5), 9, 0, 7, 3.2, 4); };
  if (si === 0) {
    each(4, 150, 150, (x, z) => put("ihs", x, 0, z, 140, 34, 140, { lab: L("OMARCHY") }), 270, 520); each(34, 104, 88, (x, z) => { const h = Math.min(room(x), r.range(70, 165)); put("tower", x, 0, z, 92, h, 78, { tint: r() < .45 ? tints.a : GREY, glow: 2, lab: nl() }); }, 205, 520);
    each(26, 176, 40, (x, z) => { for (const q of [-9, 9]) put("slot", x, 0, z + q, 164, 17, 14, { tint: tints.b, glow: 2, second: r() < .3 }); }); each(40, 72, 72, chipCluster(58)); each(26, 64, 40, (x, z) => put("sink", x, 0, z, 60, Math.min(room(x), 44), 36, { tint: r() < .5 ? tints.a : GREY, glow: 2 }), 0, 340);
    each(58, 72, 24, (x, z) => row("can", x, z, 4, 18, 0, 17, Math.min(room(x), r.range(26, 48)), 17, { tint: r() < .5 ? tints.a : GREY, glow: 2 }), 0, 420); each(16, 48, 40, (x, z) => put("port", x, 0, z, 42, 26, 36, { glow: 2, second: 1 })); each(20, 40, 24, (x, z) => put("xtal", x, 0, z, 34, 11, 15, { lab: L("CLK 25.000") }));
  } else if (si === 1) {   // canyon walls of memory running alongside the flight path
    for (const s of [-1, 1]) for (let b = 0; b < 4; b++) for (let i = 0; i < 10; i++) { const n = b === 1 ? 5 : 4; for (let j = 0; j < n; j++) { const x = s * ([160, 262, 392, 504][b] + j * 24), z = i * 204.8 + b * 60; if (r() < .08 || !fit(x, z, 16, 176)) continue; put("dimm", x, 0, z, 20, Math.min(room(x) + 22, 112), 184, { tint: (j + b) % 3 ? tints.a : tints.b, glow: 2, second: j % 2 }); } }
    each(26, 72, 72, chipCluster(56)); each(20, 24, 104, (x, z) => put("spread", x, 0, z, 20, Math.min(room(x), 52), 98, { tint: tints.b, glow: 2 })); each(44, 24, 72, (x, z) => row("can", x, z, 4, 0, 18, 16, Math.min(room(x), 30), 16, { tint: tints.b, glow: 2 })); each(3, 150, 150, (x, z) => put("ihs", x, 0, z, 136, 26, 136, { lab: L("OMARCHY") }), 500, 560);
  } else if (si === 2) {
    each(34, 40, 200, (x, z) => row("choke", x, z, 5, 0, 38, 34, Math.min(room(x), 34), 34, () => ({ lab: L(["R22", "1R0", "VRM PH1", "VRM PH2"][r.int(0, 3)]) })), 0, 460); each(38, 128, 96, (x, z) => put("tower", x, 0, z, 114, Math.min(room(x), r.range(80, 175)), 84, { tint: r() < .5 ? tints.c : GREY, glow: 2, lab: nl() }), 215, 560);
    each(34, 80, 80, (x, z) => { const s = srng(), h = Math.min(room(x), 34); put("fan", x, 0, z, 76, h, 76, { glow: 2, seed: s }); put("rotor", x, 0, z, 70, h, 70, { glow: 2, seed: s }); }, 0, 420); each(56, 88, 24, (x, z) => row("can", x, z, 4, 22, 0, 20, Math.min(room(x), r.range(30, 58)), 20, { tint: tints.a, glow: 2 }), 0, 420); each(30, 48, 48, (x, z) => put("toroid", x, 0, z, 46, 26, 46)); each(24, 96, 24, (x, z) => put("fet", x, 0, z, 90, 8, 20, { lab: L("80A DrMOS") }));
  } else {
    each(130, 72, 72, (x, z) => { const h = Math.min(room(x), r.range(30, 175)), w = r.range(42, 64); put("mono", x, 0, z, w, h, r.range(42, 64), { glow: 2, second: r() < .35 }); }, 176, 600); each(50, 72, 72, (x, z) => put("die", x, 0, z, 68, 12, 68, { lab: nl(), glow: 2, rot: r.int(0, 3) * Math.PI / 2 })); each(14, 152, 152, (x, z) => { put("die", x, 0, z, 144, 20, 144, { lab: nl(), glow: 2 }); put("mono", x, 10, z, 54, Math.min(room(x), 165), 54, { glow: 2, second: 1 }); }, 220, 560);
    each(30, 24, 104, (x, z) => put("pipe", x, 0, z, 20, 17, 100, { tint: tints.b, glow: 2 })); for (const s of [-1, 1]) for (let i = 0; i < 60; i++) put("wire", s * 156, 0, i * PERIOD / 60, 56, 34 + (i % 3) * 6, 46, { glow: 0 });
  }
  each(110, 40, 16, (x, z) => row("smd", x, z, 4, 9.5, 0, 8.6, 4, 5, () => ({ lab: L(["103", "472", "0R0", "1K5"][r.int(0, 3)]), rot: Math.PI / 2 })), 137, 380); each(110, 16, 40, (x, z) => row("mlcc", x, z, 4, 0, 8.8, 10, 5, 6), 137, 360); each(si === 3 ? 0 : 60, 32, 16, (x, z) => put("res", x, 0, z, 32, 11, 11, { tint: tints.b, rot: r() < .5 ? 0 : Math.PI }), 150, 400); each(si === 3 ? 0 : 24, 80, 16, (x, z) => put("head", x, 0, z, 72, 18, 13));
  for (let j = 0; j < 4; j++) features.forEach((f, i) => { const g = LANE[f.kind]; if (g) g(f, f.x + f.w / 2 - AW / 2, f.y + f.h / 2 + 1408 + 512 * j, i); });
  placeCaps(r);
  for (const k in parts) { const p = parts[k]; for (const a in p.A) p.A[a].clearUpdateRanges(); p.g.instanceCount = p.n; p.m.visible = p.n > 0; for (const a in p.A) p.A[a].needsUpdate = true; } bakeCity();
}
function bakeDepth() {   // height from above for occlusion, height along the light for shadows
  const s = U.uSun.value, vis = []; U.uShear.value.set(-s.x / s.y, -s.z / s.y); scene.traverse((o) => { if (o !== scene && o !== city && o.parent !== city && o.visible) { vis.push(o); o.visible = false; } }); for (const k in parts) parts[k].m.material = bakeM;
  for (const [t, sh] of [[rtTop, 0], [rtShade, 1]]) { t.texture.generateMipmaps = false; renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); [0, -PERIOD, PERIOD].forEach((z, i) => { bakeM.uniforms.uBakeZ.value = z; bakeM.uniforms.uBakeS.value.set(sh * U.uShear.value.x, sh * U.uShear.value.y); bakeM.uniformsNeedUpdate = true; if (i === 2) t.texture.generateMipmaps = !sh; renderer.render(scene, camera); }); }
  for (const k in parts) parts[k].m.material = k === "rotor" ? rotorM : cityM; for (const o of vis) o.visible = true; renderer.setRenderTarget(null);
}
// After damage: heights on one frame, then the visible strip of the floor's shadow layer on the next
function rebakeFloor() {
  const t = rtPat[1], a = ((-820 + 1616 - U.uScroll.value) % PERIOD + PERIOD) % PERIOD, L = 1060, px = (v) => Math.round(v / PERIOD * t.height); patM[1].uniformsNeedUpdate = true; t.scissorTest = true;
  const strips = a + L > PERIOD ? [[a, PERIOD - a], [0, a + L - PERIOD]] : [[a, L]]; strips.forEach(([z, l], i) => { t.texture.generateMipmaps = i === strips.length - 1; t.scissor.set(0, px(z), t.width, px(l) + 1); pass(patM[1], t); }); t.scissorTest = false; t.texture.generateMipmaps = true; renderer.setRenderTarget(null);
}
function tickBake(t) { if (R.stage === 1) { R.stage = 0; rebakeFloor(); } else if (R.dirty && t - R.baked > .5 && (t >= R.dirty || t - R.baked > 1.4)) { R.baked = t; R.stage = 1; if (t >= R.dirty) R.dirty = 0; bakeDepth(); } }
function bakeCity() {
  bakeDepth(); R.dirty = R.stage = 0; patM[0].uniforms.uW.value.set(...[[.95, 1.2], [.85, 1.3], [6.2, 1.5], [.7, .8]][citySector]); rtPat.forEach((t, i) => { patM[i].uniformsNeedUpdate = true; pass(patM[i], t); }); floorMat.uniforms.uP1.value = rtPat[0].texture; floorMat.uniforms.uP2.value = rtPat[1].texture; floorMat.uniforms.uW.value.set(...[[.95, 1.2], [.85, 1.3], [6.2, 1.5], [.7, .8]][citySector]); renderer.setRenderTarget(null);
}

// ----------------------------------------------------------------- theme
let pal = currentPal; const C = (h) => new THREE.Color(h); const colCache = new Map();
function vivid(h, s, l) { const c = C(h), o = {}; c.getHSL(o, THREE.SRGBColorSpace); return c.setHSL(o.h, Math.max(o.s, s), l, THREE.SRGBColorSpace); }
const key = (k) => { let c = colCache.get(k); if (!c) { c = vivid(Mechanics.palColor(pal, k) || pal.brightFg, .72, .58); if (/fg|Fg|muted/.test(k)) c = C(Mechanics.palColor(pal, k)); colCache.set(k, c); } return c; };
function applyTheme(p) { pal = p; colCache.clear(); if (typeof onThemeUi === "function") onThemeUi(p); applySector(Math.max(0, citySector)); if (citySector >= 0 && G.st) buildCity(citySector, G.st.levelState.boardFeatures); }
// Themes with few hues would paint several sectors alike, so later ones step away
function accentOf(si) {
  const h = (i) => { const o = {}; C(Mechanics.palColor(pal, Levels.getSector(i).accentKey)).getHSL(o, THREE.SRGBColorSpace); return o.h; }, used = [], step = [0, -.13, 0, .24]; let a = 0;
  for (let i = 0; i <= si; i++) { a = h(i); if (used.some((u) => { const d = Math.abs(u - a); return Math.min(d, 1 - d) < .085; })) a = (a + step[i] + 1) % 1; used.push(a); } return new THREE.Color().setHSL(a, .85, .56, THREE.SRGBColorSpace);
}
function applySector(si) {
  const e = SECT[si], s = Levels.getSector(si), hue = (k, a, b) => vivid(Mechanics.palColor(pal, k), a, b), g1 = accentOf(si), g2 = hue(s.warnKey, .85, .60), li = pal.isLight, bg = C(pal.bg), dk = C(pal.darkerBg); U.uStyle.value = e.style; U.uLight.value = li ? 1 : 0; U.uGlow.value.copy(g1); U.uGlow2.value.copy(g2);
  tints.a.copy(g1).lerp(C("#6a717c"), .45); tints.b.copy(hue(s.traceKey, .55, .46)); tints.c.copy(g2).lerp(C("#5a606b"), .5);
  if (!li) { U.uMask.value.copy(C(e.mask)).lerp(bg, e.blend).multiplyScalar(.80); U.uCopper.value.copy(U.uMask.value).lerp(g1, .22).multiplyScalar(1.9); U.uSilk.value.setRGB(.55, .58, .6); U.uSunC.value.copy(C(e.sun)).lerp(g1, .05).multiplyScalar(e.sunK * 2.3); U.uAmbU.value.copy(bg).lerp(g1, .10).multiplyScalar(2.2).addScalar(.035); U.uAmbD.value.copy(dk).lerp(g2, .06).multiplyScalar(.7); U.uFog.value.copy(dk).lerp(g1, .045).multiplyScalar(.75); U.uFogG.value.copy(g1).lerp(g2, si === 2 ? .3 : .12).multiplyScalar(.42); U.uZen.value.copy(dk).multiplyScalar(.45); U.uEm.value = 1; U.uFogD.value = .00098; }
  else { U.uMask.value.copy(bg).lerp(g1, .10).multiplyScalar(.62); U.uCopper.value.copy(g1).lerp(bg, .35).multiplyScalar(.5); U.uSilk.value.copy(C(pal.fg)); U.uSunC.value.set("#fff4e2").multiplyScalar(1.35); U.uAmbU.value.copy(bg).lerp(g1, .08).multiplyScalar(.62); U.uAmbD.value.copy(bg).multiplyScalar(.30); U.uFog.value.copy(bg).lerp(g1, .10).multiplyScalar(.70); U.uFogG.value.copy(g1).multiplyScalar(.10); U.uZen.value.copy(bg).multiplyScalar(.62); U.uEm.value = .75; U.uFogD.value = .00085; }
}

// ----------------------------------------------------------------- frame
const post = { warp: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), exposure: 1, desat: 0, full: 1 }, _vp = new M4(), _sp = new V3();
function renderFrame() {
  camera.updateMatrixWorld(); U.uCam.value.copy(camera.position); _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); backMat.uniforms.uInv.value.copy(_vp).invert(); flushDynamic();
  poolMat.uniforms.k.value.x = 1; poolPass(rtLit); poolMat.uniforms.k.value.x = 0; poolPass(rtRef);
  renderer.setRenderTarget(rtScene); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera);
  let src = rtScene; for (let i = 0; i < 5; i++) { downMat.uniforms.t.value = src.texture; downMat.uniforms.p.value.set(1 / src.width, 1 / src.height); downMat.uniforms.first.value = i ? 0 : 1; pass(downMat, rtB[i]); src = rtB[i]; }
  _sp.copy(camera.position).add(new V3(0, 200, -1000)).project(camera); const sx = _sp.x * .5 + .5, sy = _sp.y * .5 + .5, on = _sp.z < 1 ? smooth(1.5, .7, Math.max(Math.abs(_sp.x), Math.abs(_sp.y))) * post.full * (pal.isLight ? .25 : 1) : 0;
  if (on > .01) { rayMat.uniforms.t.value = rtB[1].texture; rayMat.uniforms.s.value.set(sx, sy); rayMat.uniforms.k.value = on * .5; pass(rayMat, rtRay); } else { renderer.setRenderTarget(rtRay); renderer.clear(); }
  for (let i = 4; i > 0; i--) { upMat.uniforms.t.value = rtB[i].texture; upMat.uniforms.p.value.set(1 / rtB[i].width, 1 / rtB[i].height); upMat.uniforms.k.value = .85; pass(upMat, rtB[i - 1]); }
  const c = compMat.uniforms; c.t.value = rtScene.texture; c.b.value = rtB[0].texture; c.r.value = rtRay.texture; c.rp.value.set(1.4 / rtRay.width, 1.4 / rtRay.height); c.exposure.value = post.exposure; c.warp.value = post.warp; c.flash.value.copy(post.flashCol).multiplyScalar(post.flash); c.time.value = U.uTime.value; c.vig.value = post.full * (pal.isLight ? .5 : 1); c.ab.value = .006 * post.full; c.bk.value = (pal.isLight ? .05 : .12) * post.full; c.aspect.value = camera.aspect; c.sun.value.set(0, 0, 0); c.desat.value = post.desat; pass(compMat, rtLdr);
  fxaaMat.uniforms.t.value = rtLdr.texture; fxaaMat.uniforms.p.value.set(1 / rtLdr.width, 1 / rtLdr.height); fxaaMat.uniforms.sharp.value = .12; pass(fxaaMat, rtAA); upscaleMat.uniforms.t.value = rtAA.texture; upscaleMat.uniforms.z.value.set(rtAA.width, rtAA.height); pass(upscaleMat, null);
}
